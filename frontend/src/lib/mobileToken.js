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

// Asks the app for a fresh token. Older app builds don't answer, which resolves to null.
export async function freshNativeToken() {
  try {
    const handler = typeof window !== "undefined" && window.webkit?.messageHandlers?.victoryAuth;
    if (!handler) return null;
    const reply = await handler.postMessage({ action: "token" });
    return typeof reply?.token === "string" && reply.token ? reply.token : null;
  } catch {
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
