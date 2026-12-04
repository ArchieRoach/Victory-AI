import { useEffect, useRef, useState, useCallback } from "react";
import { Send, Zap, Gift, Smile } from "lucide-react";
import axios from "axios";
import { API } from "@/App";
import { useAuth as useClerkHook } from "@clerk/clerk-react";
import { tx } from "@/i18n/tx";

const _SAFE_IMG_PREFIXES = [
  "https://res.cloudinary.com/",
  "https://img.clerk.com/",
  "https://images.unsplash.com/",
  "https://lh3.googleusercontent.com/",
  "https://uploadthing.com/",
];
// Our own media storage (backend/media.py): the custom domain or Cloudflare R2's public address.
const OUR_MEDIA = /^https:\/\/(media\.victoryai\.co\.uk|pub-[0-9a-f]+\.r2\.dev)\//;
const isSafeImageUrl = (url) =>
  typeof url === "string" && (OUR_MEDIA.test(url) || _SAFE_IMG_PREFIXES.some((p) => url.startsWith(p)));

const WS_BASE = (process.env.REACT_APP_BACKEND_URL || "http://localhost:8000")
  .replace(/^https/, "wss")
  .replace(/^http/, "ws");

const PING_INTERVAL = 25000;

// Badge shown next to username based on lifetime gifts
const GIFTER_BADGE = (lifetimeGifts = 0) => {
  if (lifetimeGifts >= 50) return "💎";
  if (lifetimeGifts >= 10) return "🏆";
  if (lifetimeGifts >=  5) return "🥈";
  if (lifetimeGifts >=  1) return "🎁";
  return null;
};

function TipMessage({ msg }) {
  return (
    <div className="flex gap-2 items-start px-2 py-1.5 rounded-lg bg-victory-lime/10 border border-victory-lime/20">
      <span className="text-lg flex-shrink-0">{msg.punch_emoji || "⚡"}</span>
      <div className="min-w-0">
        <span className="text-victory-lime text-xs font-extrabold">{msg.user_name}</span>
        <span className="text-victory-muted text-xs ml-1.5 font-mono">+{msg.amount?.toLocaleString()} {tx("ui.liveChat.tokens", "tokens")}</span>
        {msg.message && <p className="text-victory-text text-xs mt-0.5 break-words">"{msg.message}"</p>}
        {msg.punch_action && <p className="text-victory-lime text-[10px] mt-0.5 opacity-70">{msg.punch_action}</p>}
      </div>
    </div>
  );
}

function GiftSubMessage({ msg }) {
  return (
    <div className="flex gap-2 items-center px-2 py-1.5 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
      <span className="text-lg">🎁</span>
      <p className="text-yellow-300 text-xs font-bold">
        {msg.user_name} {tx("ui.liveChat.gifted", "gifted")} <strong>{msg.count}</strong> {tx("ui.liveChat.sub", "sub")}{msg.count > 1 ? "s" : ""} {tx("ui.liveChat.toTheCommunity", "to the community!")}
      </p>
    </div>
  );
}

// Renders :EMOTEID: tokens as inline emote images
function ChatText({ text, emoteMap }) {
  if (!emoteMap || Object.keys(emoteMap).length === 0) return <span className="text-victory-text text-xs break-words">{text}</span>;
  const parts = text.split(/(:\w+:)/g);
  return (
    <span className="text-victory-text text-xs break-words">
      {parts.map((part, i) => {
        const match = part.match(/^:(\w+):$/);
        if (match && emoteMap[match[1]] && isSafeImageUrl(emoteMap[match[1]])) {
          return <img key={i} src={emoteMap[match[1]]} alt={part} title={part} className="inline-block w-5 h-5 rounded align-middle mx-0.5 object-cover" loading="lazy" />;
        }
        return part;
      })}
    </span>
  );
}

export default function LiveChat({ streamId, streamOwnerId, user, className = "", onTipEvent, onGiftEvent, onTipClick, onGiftClick, hypeSendRef, onHypeBurst, onHighlight }) {
  const { getToken } = useClerkHook();
  const [messages,    setMessages]    = useState([]);
  const [input,       setInput]       = useState("");
  const [connected,   setConnected]   = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [gifterMap,   setGifterMap]   = useState({});
  // Emote picker
  const [showEmotes,  setShowEmotes]  = useState(false);
  const [unlockedEmotes, setUnlockedEmotes] = useState([]);
  // emoteMap: emote_id → image_url for rendering in chat
  const [emoteMap,    setEmoteMap]    = useState({});

  const wsRef        = useRef(null);
  const pingRef      = useRef(null);
  const bottomRef    = useRef(null);
  const reconnectRef = useRef(null);
  const deadRef      = useRef(false);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const connect = useCallback(async () => {
    if (deadRef.current) return;
    let token = "";
    try { token = (await getToken()) || ""; } catch {}
    if (!token) {
      // Retry shortly if token not ready yet (Clerk may still be initialising)
      if (!deadRef.current) reconnectRef.current = setTimeout(connect, 2000);
      return;
    }
    const ws = new WebSocket(`${WS_BASE}/api/ws/chat/${streamId}`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "auth", token }));
      setConnected(true);
      pingRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "ping" }));
      }, PING_INTERVAL);
    };

    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);

        if (data.type === "history") {
          setMessages(data.messages || []);
        } else if (data.type === "message") {
          setMessages((prev) => [...prev.slice(-199), data]);
          scrollToBottom();
        } else if (data.type === "viewer_count") {
          setViewerCount(data.count);
        } else if (data.type === "tip") {
          setMessages((prev) => [...prev.slice(-199), { ...data, _isTip: true, _localId: `tip-${data.tip_id || Date.now() + Math.random()}` }]);
          scrollToBottom();
          onTipEvent?.(data);
        } else if (data.type === "gift_sub") {
          setMessages((prev) => [...prev.slice(-199), { ...data, _isGift: true, _localId: `gift-${Date.now()}-${Math.random()}` }]);
          scrollToBottom();
          // Update local gifter badge count for this user
          setGifterMap((prev) => ({
            ...prev,
            [data.user_id]: (prev[data.user_id] || 0) + (data.count || 1),
          }));
          onGiftEvent?.(data);
        } else if (data.type === "hype_burst") {
          onHypeBurst?.(data);
        } else if (data.type === "highlight") {
          onHighlight?.(data);
        }
      } catch {}
    };

    ws.onclose = () => {
      setConnected(false);
      clearInterval(pingRef.current);
      if (!deadRef.current) reconnectRef.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => ws.close();
  }, [streamId, scrollToBottom, onTipEvent, onGiftEvent, onHypeBurst, onHighlight]);

  useEffect(() => {
    if (!hypeSendRef) return;
    hypeSendRef.current = () => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify({ type: "hype" }));
      return true;
    };
    return () => { hypeSendRef.current = null; };
  }, [hypeSendRef]);

  useEffect(() => {
    deadRef.current = false;
    connect();
    return () => {
      deadRef.current = true;
      clearInterval(pingRef.current);
      clearTimeout(reconnectRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  // Load unlocked emotes for the current viewer
  useEffect(() => {
    if (!streamOwnerId) return;
    const load = async () => {
      try {
        const res = await axios.get(`${API}/emotes/unlocked`, { params: { stream_owner_id: streamOwnerId } });
        const emotes = res.data || [];
        setUnlockedEmotes(emotes);
        const map = {};
        emotes.forEach((e) => { map[e.emote_id] = e.image_url; });
        setEmoteMap(map);
      } catch {}
    };
    load();
  }, [streamOwnerId]);

  useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);

  const send = (overrideText) => {
    const text = (overrideText ?? input).trim();
    if (!text || !connected || !wsRef.current) return;
    wsRef.current.send(JSON.stringify({ type: "message", message: text }));
    if (!overrideText) setInput("");
  };

  const sendEmote = (emote) => {
    setShowEmotes(false);
    send(`:${emote.emote_id}:`);
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  };

  return (
    <div className={`flex flex-col bg-victory-card border border-victory-border rounded-xl overflow-hidden ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-victory-border">
        <span className="text-victory-text text-sm font-semibold">{tx("ui.liveChat.liveChat", "Live Chat")}</span>
        <div className="flex items-center gap-2">
          <span className="text-victory-muted text-xs">{viewerCount} {tx("ui.liveChat.watching", "watching")}</span>
          <span className={`w-2 h-2 rounded-full ${connected ? "bg-victory-lime" : "bg-victory-muted"}`} />
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-0" style={{ maxHeight: "320px" }}>
        {messages.length === 0 && (
          <p className="text-victory-muted text-xs text-center py-4">
            {connected ? tx("ui.liveChat.noMessagesYetSay", "No messages yet — say hi!") : tx("ui.liveChat.connectingToChat", "Connecting to chat...")}
          </p>
        )}
        {messages.map((msg, i) => {
          if (msg._isTip)  return <TipMessage    key={msg._localId || msg.tip_id || i}  msg={msg} />;
          if (msg._isGift) return <GiftSubMessage key={msg._localId || i}               msg={msg} />;

          const badge = GIFTER_BADGE(gifterMap[msg.user_id]);
          return (
            <div key={msg.message_id || i} className="flex gap-2 items-start">
              {msg.user_avatar && isSafeImageUrl(msg.user_avatar) ? (
                <img src={msg.user_avatar} alt={msg.user_name} className="w-6 h-6 rounded-full object-cover flex-shrink-0 mt-0.5" onError={(e) => { e.target.style.display = "none"; }} />
              ) : (
                <div className="w-6 h-6 rounded-full bg-victory-lime/20 flex items-center justify-center text-victory-lime text-[10px] font-bold flex-shrink-0 mt-0.5">
                  {(msg.user_name || "F")[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <span className="text-victory-lime text-xs font-semibold mr-1">{msg.user_name}</span>
                {badge && <span className="text-xs mr-1">{badge}</span>}
                <ChatText text={msg.message} emoteMap={emoteMap} />
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Emote picker popover */}
      {showEmotes && (
        <div className="border-t border-victory-border bg-victory-bg p-2">
          {unlockedEmotes.length === 0 ? (
            <p className="text-victory-muted text-xs text-center py-2">{tx("ui.liveChat.noEmotesUnlockedYet", "No emotes unlocked yet")}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {unlockedEmotes.filter((e) => isSafeImageUrl(e.image_url)).map((e) => (
                <button
                  key={e.emote_id}
                  onClick={() => sendEmote(e)}
                  title={`:${e.name}:`}
                  aria-label={`Send ${e.name} emote`}
                  className="w-11 h-11 touch-target rounded-lg hover:bg-victory-lime/10 transition-colors p-0.5"
                >
                  <img src={e.image_url} alt={e.name} className="w-full h-full rounded object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input row */}
      <div className="flex gap-1.5 p-2 border-t border-victory-border">
        {/* Tip button */}
        <button
          onClick={onTipClick}
          title={tx("ui.liveChat.sendTokens", "Send tokens")}
          aria-label={tx("ui.liveChat.sendTokens", "Send tokens")}
          className="w-11 h-11 touch-target flex items-center justify-center rounded-lg border border-victory-lime/40 text-victory-lime hover:bg-victory-lime/10 transition-colors flex-shrink-0"
        >
          <Zap className="w-4 h-4" />
        </button>

        {/* Gift sub button */}
        <button
          onClick={onGiftClick}
          title={tx("ui.liveChat.giftASubscription", "Gift a subscription")}
          aria-label={tx("ui.liveChat.giftASubscription", "Gift a subscription")}
          className="w-11 h-11 touch-target flex items-center justify-center rounded-lg border border-victory-border text-victory-muted hover:border-victory-lime/40 hover:text-victory-lime transition-colors flex-shrink-0"
        >
          <Gift className="w-4 h-4" />
        </button>

        {/* Emote picker toggle */}
        {streamOwnerId && (
          <button
            onClick={() => setShowEmotes((v) => !v)}
            title={tx("ui.liveChat.emotes", "Emotes")}
            aria-label={tx("ui.liveChat.toggleEmotePicker", "Toggle emote picker")}
            aria-pressed={showEmotes}
            className={`w-11 h-11 touch-target flex items-center justify-center rounded-lg border transition-colors flex-shrink-0 ${
              showEmotes ? "border-victory-lime text-victory-lime bg-victory-lime/10" : "border-victory-border text-victory-muted hover:border-victory-lime/40 hover:text-victory-lime"
            }`}
          >
            <Smile className="w-4 h-4" />
          </button>
        )}

        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder={connected ? tx("ui.liveChat.sendAMessage", "Send a message...") : tx("ui.liveChat.connecting", "Connecting...")}
          disabled={!connected}
          maxLength={500}
          className="flex-1 bg-victory-bg border border-victory-border rounded-lg px-3 py-2 text-victory-text text-sm placeholder:text-victory-muted focus:outline-none focus:border-victory-lime disabled:opacity-40"
        />
        <button
          onClick={() => send()}
          disabled={!connected || !input.trim()}
          aria-label={tx("ui.liveChat.sendMessage", "Send message")}
          className="w-11 h-11 touch-target flex items-center justify-center rounded-lg bg-victory-lime text-victory-bg disabled:opacity-40 transition-opacity flex-shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
