import { SignIn } from "@clerk/clerk-react";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { usePalette } from "@/hooks/useColorScheme";
import { SIGNIN_ERROR_KEY, useAuth } from "@/App";
import { Navigate } from "react-router-dom";
import { isNativeShell } from "@/lib/nativeShell";
import { freshNativeToken, nativeSignOut } from "@/lib/mobileToken";
import { CornerLoader } from "@/components/CornerLoader";
import { tx } from "@/i18n/tx";

function takeSignInError() {
  try {
    const code = sessionStorage.getItem(SIGNIN_ERROR_KEY);
    sessionStorage.removeItem(SIGNIN_ERROR_KEY);
    return code;
  } catch (e) {
    return null;
  }
}

export default function LoginPage() {
  const { t } = useTranslation();
  const p = usePalette();
  const [errorCode] = useState(takeSignInError);
  const { isAuthenticated, loading, user, authError } = useAuth();
  const [retrying, setRetrying] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  // Signed in already (web or the iOS app's token): this page has nothing to do.
  if (isAuthenticated) return <Navigate to={user?.onboarding_completed ? "/home" : "/onboarding"} replace />;
  // The iOS app signs people in on its own screen, so the web sign-in form never belongs here.
  // If the app's token was refused, say so and let them try again instead of a dead form.
  if (isNativeShell()) {
    if (loading || retrying) return <CornerLoader />;
    const retry = async () => {
      setRetrying(true);
      const token = await freshNativeToken();
      if (token) window.__setMobileAuthToken?.(token);
      setTimeout(() => setRetrying(false), 1500);
    };
    return (
      <div className="min-h-screen bg-victory-bg flex flex-col items-center justify-center p-6 text-center" data-testid="native-signin-problem">
        <h1 className="text-2xl font-heading font-extrabold text-victory-text">{tx("ui.loginPage.nativeTitle", "We couldn’t finish signing you in")}</h1>
        <p className="text-victory-muted mt-2 max-w-sm">{tx("ui.loginPage.nativeLine", "Check your connection and try again. If it keeps happening, close the app fully and open it again.")}</p>
        <button type="button" onClick={retry} className="victory-btn-primary w-auto px-8 mt-6">{tx("ui.loginPage.nativeRetry", "Try again")}</button>
        <button type="button" onClick={async () => { if (!(await nativeSignOut())) setSignOutFailed(true); }} className="victory-btn-ghost w-auto px-8 mt-3" data-testid="native-signout">
          {tx("ui.loginPage.nativeSignOut", "Sign out")}
        </button>
        {signOutFailed && <p className="text-victory-muted text-sm mt-3 max-w-sm">{tx("ui.loginPage.nativeUpdate", "This version of the app can’t sign out from here. Update it in TestFlight, then open it again.")}</p>}
        {authError && <p className="text-victory-muted text-xs mt-6 font-mono">{tx("ui.loginPage.nativeCode", "Code: {{code}}", { code: authError })}</p>}
      </div>
    );
  }
  return (
    <div className="min-h-screen bg-victory-bg flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <img src="/victory-logo.png" alt={tx("ui.loginPage.victoryAi", "Victory AI")} className="w-40 h-40 mx-auto mb-4 object-contain" />
          <h1 className="text-3xl font-heading font-extrabold text-victory-text">{tx("ui.loginPage.victoryAi", "Victory AI")}</h1>
          <p className="text-victory-muted mt-2">{t("login.subtitle")}</p>
          {errorCode && (
            <p role="alert" data-testid="signin-error" className="text-victory-text mt-4">
              {errorCode === "503" ? t("login.errorBusy") : t("login.errorRefused")}
            </p>
          )}
        </div>

        <SignIn
          routing="path"
          path="/login"
          afterSignInUrl="/home"
          afterSignUpUrl="/onboarding"
          appearance={{
            variables: {
              colorPrimary: p.lime,
              colorBackground: p.card,
              colorText: p.text,
              colorTextSecondary: p.muted,
              colorInputBackground: p.bg,
              colorInputText: p.text,
              // Clerk draws the Google button's text and outline from colorNeutral (black by
              // default), which vanishes on the dark card.
              colorNeutral: p.text,
              borderRadius: "0.5rem",
            },
            elements: {
              card: "shadow-none",
              headerTitle: "hidden",
              headerSubtitle: "hidden",
              // Let Clerk render each provider's own branded button — Sign in with
              // Apple in particular must keep Apple's required styling (Guideline 4.8).
              formButtonPrimary: "bg-victory-accent text-victory-bg hover:opacity-90",
              footerActionLink: "text-victory-accent",
              formFieldInput: "bg-victory-bg border-victory-border text-victory-text",
              dividerLine: "bg-victory-border",
              dividerText: "text-victory-muted",
            },
          }}
        />
      </div>
    </div>
  );
}
