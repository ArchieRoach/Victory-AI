// The iOS app hands the page a Clerk sign-in token that lasts about a minute
// (ios/VictoryAI/App/MainAppView.swift). A token that was already old when it arrived, or one
// left over while the app sat in the background, made requests fail with "Not authenticated".
// So: check how long a token has left before using it, and ask the app for a fresh one when
// it's close to running out (or after a 401).

export function secondsLeft(token, now = Date.now()) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = part + "=".repeat((4 - (part.length % 4)) % 4);
    const { exp } = JSON.parse(atob(padded));
    return typeof exp === "number" ? exp - now / 1000 : Infinity;
  } catch {
    return Infinity;
  }
}

export const needsFresh = (token, now = Date.now()) => !token || secondsLeft(token, now) < 15;

// Why the last ask failed, for the iOS "couldn't finish signing you in" screen:
// "no_bridge" (the page can't reach the app at all), "bridge_refused" (the app refused the page,
// e.g. a web address it doesn't recognise) or "app_no_token" (the app answered but has no session).
let lastNativeProblem = null;
export const nativeProblem = () => lastNativeProblem;

// Asks the app for a fresh token. Older app builds don't answer, which resolves to null.
export async function freshNativeToken() {
  try {
    const handler = typeof window !== "undefined" && window.webkit?.messageHandlers?.victoryAuth;
    if (!handler) { lastNativeProblem = "no_bridge"; return null; }
    const reply = await handler.postMessage({ action: "token" });
    const token = typeof reply?.token === "string" && reply.token ? reply.token : null;
    lastNativeProblem = token ? null : "app_no_token";
    return token;
  } catch {
    lastNativeProblem = "bridge_refused";
    return null;
  }
}

// Ends the iOS app's own Clerk session (the app then shows its sign-in screen). Resolves true
// when the app handled it; older builds that don't know the action resolve false.
export async function nativeSignOut() {
  try {
    const handler = typeof window !== "undefined" && window.webkit?.messageHandlers?.victoryAuth;
    if (!handler) return false;
    const reply = await handler.postMessage({ action: "signOut" });
    return !!reply?.ok;
  } catch {
    return false;
  }
}
