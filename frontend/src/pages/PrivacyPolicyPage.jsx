import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const Section = ({ title, children }) => (
  <div className="victory-card p-4 space-y-2">
    <h2 className="text-victory-text font-heading font-bold text-base">{title}</h2>
    <div className="text-victory-muted text-sm leading-relaxed space-y-2">{children}</div>
  </div>
);

export default function PrivacyPolicyPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-victory-bg">
      <div className="sticky top-0 z-10 material-header px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} aria-label="Go back" className="w-11 h-11 flex items-center justify-center touch-target text-victory-muted hover:text-victory-text">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-victory-text font-heading font-extrabold text-base leading-tight">Privacy Policy</h1>
          <p className="text-victory-muted text-xs">Last updated 20 December 2026</p>
        </div>
      </div>

      <div className="px-4 pb-20 max-w-lg mx-auto space-y-4 pt-6">

        <Section title="Who we are">
          <p>
            Victory AI ("we", "us") provides an AI-powered boxing training app. For the purposes of
            data protection law we are the data controller for the personal data described below.
            Contact us at <a href="mailto:privacy@victoryai.co.uk" className="text-victory-accent underline">privacy@victoryai.co.uk</a> for any
            privacy question or to exercise your rights.
          </p>
        </Section>

        <Section title="What we collect">
          <p><strong className="text-victory-text">Account data:</strong> email, name, and authentication identifiers (via Clerk).</p>
          <p><strong className="text-victory-text">Training data:</strong> session recordings, round videos, AI feedback scores, and your onboarding answers (including date of birth, to verify you meet our minimum age).</p>
          <p><strong className="text-victory-text">Live Coach:</strong> it watches your camera on your phone to time combo calls and spot guard and head movement. Those camera frames stay on your phone and are never uploaded; only the round's summary counts are saved to your account. A round video is uploaded only when you turn on recording.</p>
          <p><strong className="text-victory-text">Coach chats:</strong> what you type to your Fight Coach, S&amp;C Coach or Promoter is sent to Google Gemini to write the reply. Each coach keeps up to ten short notes from your chats (for example your goal or an upcoming fight) so it can pick up where you left off. It never keeps other people's names, schools, addresses or phone numbers. Tap "Forget our chats" under any coach to delete its notes; deleting your account deletes them all.</p>
          <p><strong className="text-victory-text">Content:</strong> posts, comments, live-stream chat messages, and gym/competition activity you choose to share.</p>
          <p><strong className="text-victory-text">Payment data:</strong> handled directly by Stripe — we never see or store your card details.</p>
          <p><strong className="text-victory-text">Device data:</strong> push-notification tokens and basic technical/log data (IP address, request metadata) for security and abuse prevention. We also record when you last opened the app, used only to time reminder notifications (see below) and never shown to other users.</p>
          <p><strong className="text-victory-text">Crash reports:</strong> if the app crashes, we automatically receive the error message, a technical stack trace, and the page you were on, so we can fix it — kept for 90 days, deleted automatically after.</p>
          <p><strong className="text-victory-text">Product analytics:</strong> we record which screens are used and a few key actions (e.g. starting a trial) to understand what's working, via PostHog. It's tied only to your app account ID — never your name or email — page addresses are stripped of anything identifying, and no analytics cookies are stored on your device. We don't use session recording.</p>
          <p><strong className="text-victory-text">Waitlist website (victoryai.co.uk):</strong> only if you tap Accept on its banner, your browser remembers which of our links brought you (the first and the latest, for 30 days) and an ID for that visit, and we record that you viewed the page and started signing up. It's used only to see which posts, creators and adverts work. No cookies are used, no IP address is stored, and nothing is sold or used for advertising. Tap No thanks and nothing is remembered; change your mind any time with Cookie settings at the bottom of the site. If you join the waitlist, the link of the page you joined from is saved with your entry.</p>
          <p><strong className="text-victory-text">City (optional):</strong> if you add your city in Profile settings, it's used only to show you gyms in the same city. It's a city name you type yourself — we never request device location or store precise coordinates — and it's never shown to other users.</p>
          <p><strong className="text-victory-text">Contact sync (optional):</strong> if you use "Find friends from your contacts", your device's contact picker lets you choose which contacts to check — we only ever receive an irreversible SHA-256 hash of each selected email, never the real email address, name, or any other contact detail. Non-matching hashes are discarded immediately and never stored.</p>
        </Section>

        <Section title="Why we process it, and our legal basis">
          <p><strong className="text-victory-text">Contract (Art. 6(1)(b)):</strong> core app functionality — training sessions, AI feedback, social features, subscriptions.</p>
          <p><strong className="text-victory-text">Legitimate interests (Art. 6(1)(f)):</strong> content moderation, fraud/abuse prevention, service security, crash diagnostics, and privacy-preserving product analytics (no cookies, no cross-site tracking, pseudonymous) to improve the app.</p>
          <p><strong className="text-victory-text">Consent (Art. 6(1)(a)):</strong> push notifications — including reminders if you've been away a few days or your trial is ending soon, always based on your own real activity, never a scheduled blast to everyone — which you can withdraw any time in Profile settings; and contact sync, which only ever runs when you tap "Find" and pick contacts yourself — nothing is checked automatically or in the background.</p>
        </Section>

        <Section title="Who we share it with">
          <p>We use the following processors to run the service. Each only receives the data it needs to perform its function:</p>
          <p>Clerk (authentication), Stripe (payments on the web), Apple and RevenueCat (subscriptions bought in the iPhone app — RevenueCat receives your app account ID and purchase records, never your card details), Cloudflare (photo and video storage), FrameWorks (live streaming, stream recordings and highlight clips), Google Gemini (scores your filmed rounds — it receives the round video), ElevenLabs (voice/TTS feedback), OpenAI (AI training feedback and content moderation), Resend (transactional email), MongoDB Atlas (database hosting), Featurebase (feedback &amp; support — your name and email, so any feedback, votes, or messages you send there are attributed to your real account rather than showing up anonymous), PostHog (product analytics — receives only a pseudonymous account ID and in-app events, no name or email).</p>
          <p>Most of these providers are based in the United States. Transfers rely on the EU-US Data Privacy Framework and/or Standard Contractual Clauses as the transfer safeguard.</p>
          <p>We do not sell your personal data.</p>
        </Section>

        <Section title="How long we keep it">
          <p>Training history is kept for as long as your account is active — it's the record of your own progress. Ephemeral data is deleted automatically: the small scoring copy of a filmed round (kept on our own servers only so it can be scored again) after 3 days, live-stream chat after 90 days, notifications after 180 days, unconverted waitlist entries after 12 months, and moderation reports after 2 years. Deleting your account (below) removes your profile, content, and session history immediately.</p>
        </Section>

        <Section title="Your rights">
          <p>Under GDPR/UK GDPR Art. 15-22 you can:</p>
          <p>• <strong className="text-victory-text">Access &amp; export</strong> your data — use "Download my data" in Profile settings.</p>
          <p>• <strong className="text-victory-text">Correct</strong> your data — edit your profile directly in the app.</p>
          <p>• <strong className="text-victory-text">Delete</strong> your account and personal data — use "Delete Account" in Profile settings.</p>
          <p>• <strong className="text-victory-text">Object or withdraw consent</strong> — contact us using the details above.</p>
          <p>• <strong className="text-victory-text">Complain</strong> to your local data protection supervisory authority if you believe we've mishandled your data.</p>
        </Section>

        <Section title="Children">
          <p>Victory AI is not intended for anyone under 13. We verify this during onboarding.</p>
        </Section>

        <Section title="Changes">
          <p>We'll update this page if how we handle your data changes, and update the date at the top.</p>
        </Section>

      </div>
    </div>
  );
}
