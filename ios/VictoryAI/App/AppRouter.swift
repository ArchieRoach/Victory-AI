import SwiftUI
import ClerkKit
import WidgetKit

/// Global navigation state machine.
/// Owned by AppRootView; passed down to screens that need to trigger transitions.
@MainActor
final class AppRouter: ObservableObject {

    enum AppState: Equatable {
        case loading
        case signIn
        case app
        case paywall(reason: String)
        case lapsed
        case networkError(message: String)

        static func == (lhs: AppState, rhs: AppState) -> Bool {
            switch (lhs, rhs) {
            case (.loading, .loading), (.signIn, .signIn), (.app, .app), (.lapsed, .lapsed):
                return true
            case (.paywall(let a), .paywall(let b)):
                return a == b
            case (.networkError(let a), .networkError(let b)):
                return a == b
            default:
                return false
            }
        }
    }

    @Published var appState: AppState = .loading

    // MARK: - Actions

    /// Re-validates the current Clerk session against the Railway backend.
    /// Safe to call on every app launch and after sign-in.
    func validate() async {
        if let userId = Clerk.shared.user?.id {
            await StoreManager.shared.logIn(userId: userId)
        }
        do {
            let result = try await AuthService.shared.validateAccess()
            appState = result.accessGranted ? .app : stateForReason(result.reason)
            if result.accessGranted {
                await PushNotificationManager.shared.resume()
            }
        } catch AuthError.noSession, AuthError.tokenFetchFailed {
            appState = .signIn
        } catch AuthError.serverError(let code, _) where code == 401 {
            appState = .signIn
        } catch AuthError.networkError(let underlying) {
            appState = .networkError(message: underlying.localizedDescription)
        } catch {
            appState = .networkError(message: error.localizedDescription)
        }
    }

    func signOut() async {
        // Unregister push while the session is still valid (it authenticates the call), but a
        // slow network or a stalled RevenueCat call must never leave someone stuck signed in:
        // the clean-up gets 3 seconds at most, then sign-in shows regardless.
        await Self.atMost(seconds: 3) {
            await PushNotificationManager.shared.disable()
            await StoreManager.shared.logOut()
        }
        try? await Clerk.shared.auth.signOut()
        // The next person to sign in on this phone shouldn't see this fighter's week.
        WidgetSnapshot.clear()
        WidgetCenter.shared.reloadAllTimelines()
        appState = .signIn
    }

    // MARK: - Private

    /// Runs `work`, but returns after `seconds` even if it hasn't finished (it keeps going).
    private static func atMost(seconds: Double, _ work: @escaping @MainActor () async -> Void) async {
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
            let once = Once()
            Task { @MainActor in
                await work()
                once.run { done.resume() }
            }
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
                once.run { done.resume() }
            }
        }
    }

    private func stateForReason(_ reason: String?) -> AppState {
        switch reason {
        case "subscription_lapsed", "subscription_inactive":
            return .lapsed
        default:
            return .paywall(reason: reason ?? "no_subscription")
        }
    }
}

/// Lets exactly one of two racing tasks finish a continuation.
private final class Once: @unchecked Sendable {
    private let lock = NSLock()
    private var fired = false

    func run(_ body: () -> Void) {
        lock.lock()
        let first = !fired
        fired = true
        lock.unlock()
        if first { body() }
    }
}
