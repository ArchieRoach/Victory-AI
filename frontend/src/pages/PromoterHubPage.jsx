import { useNavigate } from "react-router-dom";
import { Radio, Tv, Store, Wallet, BadgeCheck, Share2, Palette, BookOpen } from "lucide-react";
import { useAuth } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { CoachHeader, CoachOption } from "@/components/CoachHeader";
import { StreamDestinations } from "@/components/StreamDestinations";
import { MerchFeeds } from "@/components/MerchFeeds";
import { FightTicketsEditor } from "@/components/FightTicketsEditor";
import { tx } from "@/i18n/tx";
import { PartnerBuddy } from "@/components/PartnerBuddy";
import { SocialNumbers } from "@/components/SocialNumbers";
import { LIVE_STREAMING } from "@/lib/features";

// The Promoter: streaming everywhere at once and selling merch, so fighters build an audience
// and earn from it (backend/promoter.py).
export default function PromoterHubPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const pro = user?.pro?.status === "verified";
  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="promoter-hub">
      <CoachHeader id="promoter" name={user?.team?.promoter?.name} avatarUrl={user?.team?.promoter?.avatar_url} />
      <main className="px-4 space-y-3 max-w-md mx-auto">
        {LIVE_STREAMING && <button type="button" onClick={() => navigate("/go-live")} data-testid="promoter-go-live"
          className="victory-btn-primary w-full flex items-center justify-center gap-2">
          <Radio className="w-5 h-5" /> {tx("ui.promoterHub.goLive", "Go live")}
        </button>}
        <FightTicketsEditor />
        <SocialNumbers promoterName={user?.team?.promoter?.name} />
        <CoachOption icon={Palette} tone="orange" testId="promoter-brand" onClick={() => navigate("/brand")}
          title={tx("ui.promoterHub.brand", "Brand studio")}
          line={tx("ui.promoterHub.brandLine", "Your logo and fight posters, ready for merch and your profile.")} />
        {LIVE_STREAMING && <StreamDestinations />}
        <p className="section-label pt-2">{tx("ui.promoterHub.shop", "Merch")}</p>
        {pro ? (
          <>
            <CoachOption icon={Store} tone="orange" testId="promoter-shop" onClick={() => navigate("/pro/dashboard")}
              title={tx("ui.promoterHub.yourShop", "Your shop")}
              line={tx("ui.promoterHub.yourShopLine", "List merch, see orders. You keep 100% of the item price and delivery.")} />
            <MerchFeeds />
          </>
        ) : (
          <CoachOption icon={BadgeCheck} tone="orange" testId="promoter-apply" onClick={() => navigate("/pro/apply")}
            title={tx("ui.promoterHub.becomePro", "Sell merch as a verified pro")}
            line={tx("ui.promoterHub.becomeProLine", "Pros get a Fighter Card and their own merch shop.")} />
        )}
        <p className="section-label pt-2">{tx("ui.promoterHub.more", "More")}</p>
        <CoachOption icon={BookOpen} tone="teal" testId="promoter-guides" onClick={() => navigate("/creators")}
          title={tx("ui.promoterHub.guides", "Guides for creators")}
          line={tx("ui.promoterHub.guidesLine", "Film better rounds, sell more merch, grow the right way.")} />
        {LIVE_STREAMING && <CoachOption icon={Wallet} tone="orange" testId="promoter-earnings" onClick={() => navigate("/dashboard")}
          title={tx("ui.promoterHub.earnings", "Your earnings")}
          line={tx("ui.promoterHub.earningsLine", "Gifts from your lives and your shop sales, in one place.")} />}
        <CoachOption icon={Share2} tone="teal" testId="promoter-share" onClick={() => navigate("/train")}
          title={tx("ui.promoterHub.share", "Clips for Reels and TikTok")}
          line={tx("ui.promoterHub.shareLine", "Finish a filmed round, then tap Share your round on the results.")} />
        {LIVE_STREAMING && <CoachOption icon={Tv} tone="teal" testId="promoter-watch" onClick={() => navigate("/live")}
          title={tx("ui.promoterHub.watch", "Watch who's live")}
          line={tx("ui.promoterHub.watchLine", "Fighters streaming right now.")} />}
        {/* Chat with this coach, at the bottom of their page. */}
        <PartnerBuddy coach="promoter" />
      </main>
      <BottomNav />
    </div>
  );
}
