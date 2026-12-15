import WebKit
import SwiftUI
import RevenueCat
import RevenueCatUI
import StoreKit
import WidgetKit
import AVFoundation

/// Message handlers the web app calls during training (frontend/src/lib/nativeBridge.js
/// and frontend/src/hooks/useLiveCoach.js). Like PushBridge, they only answer the main
/// frame of our own site.
class OriginCheckedBridge: NSObject, WKScriptMessageHandlerWithReply {
    private let allowedHost: String?

    init(allowedHost: String?) {
        self.allowedHost = allowedHost
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage,
        replyHandler: @escaping (Any?, String?) -> Void
    ) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.host == allowedHost || AppConfig.isOurs(host: message.frameInfo.securityOrigin.host),
              let body = message.body as? [String: Any],
              let action = body["action"] as? String else {
            replyHandler(nil, "rejected")
            return
        }
        handle(action: action, body: body, webView: message.webView, reply: replyHandler)
    }

    func handle(action: String, body: [String: Any], webView: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        reply(nil, nil)
    }
}

/// `victoryMotion`: start/stop AirPods head tracking for the Live Coach.
final class MotionBridge: OriginCheckedBridge {
    static let name = "victoryMotion"

    override func handle(action: String, body: [String: Any], webView: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        Task { @MainActor [weak webView] in
            let tracker = HeadMotionTracker.shared
            if action == "start" {
                tracker.onMove = { [weak webView] in
                    webView?.evaluateJavaScript("window.__victoryHeadMove && window.__victoryHeadMove();")
                }
                reply(["available": tracker.start()], nil)
            } else {
                tracker.stop()
                reply(["available": false], nil)
            }
        }
    }
}

/// `victoryRound`: mirror the round clock to a Live Activity.
final class RoundBridge: OriginCheckedBridge {
    static let name = "victoryRound"

    override func handle(action: String, body: [String: Any], webView: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        let number = (body["round"] as? NSNumber)?.intValue ?? 1
        let total = (body["total"] as? NSNumber)?.intValue ?? number
        let resting = body["resting"] as? Bool ?? false
        let endsAtMs = (body["ends_at"] as? NSNumber)?.doubleValue ?? 0
        let secondsLeft = (body["seconds_left"] as? NSNumber)?.intValue ?? 0
        Task { @MainActor in
            let controller = LiveActivityController.shared
            if action == "end" {
                await controller.endRound()
            } else {
                await controller.updateRound(
                    number: number, total: total, resting: resting,
                    endsAt: Date(timeIntervalSince1970: endsAtMs / 1000),
                    paused: action == "pause", secondsLeft: secondsLeft
                )
            }
            reply(nil, nil)
        }
    }
}

/// `victoryStore`: opens RevenueCat's Customer Center (manage or cancel an App Store
/// subscription, request a refund, restore) from the web app's Billing page, or the App Store
/// paywall ("paywall") from any "Upgrade to Pro" button inside the app (Guideline 3.1.1), and
/// Apple's rating sheet ("review") straight after a real win (frontend/src/lib/ratingPrompt.js).
final class StoreBridge: OriginCheckedBridge {
    static let name = "victoryStore"

    override func handle(action: String, body: [String: Any], webView: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        Task { @MainActor in
            if action == "review" {
                // Apple decides whether the rating sheet actually shows (3 times a year at most).
                if let scene = webView?.window?.windowScene { AppStore.requestReview(in: scene) }
                reply(nil, nil)
                return
            }
            // Our own paywall page (frontend PaywallPage) asks for Apple's live prices, then buys or
            // restores through here, so prices are always what Apple will charge.
            if ["offerings", "purchase", "restore"].contains(action) {
                guard StoreManager.shared.isConfigured else {
                    reply(["available": false], nil)
                    return
                }
                switch action {
                case "offerings": reply(await StoreManager.shared.offeringsPayload(), nil)
                case "purchase": reply(await self.purchase(body["package"] as? String, webView: webView), nil)
                default: reply(await self.restore(webView: webView), nil)
                }
                return
            }
            guard ["customerCenter", "paywall"].contains(action), StoreManager.shared.isConfigured,
                  var top = webView?.window?.rootViewController else {
                reply(["shown": false], nil)
                return
            }
            while let presented = top.presentedViewController { top = presented }
            if action == "paywall" {
                top.present(UIHostingController(rootView: WebPaywallSheet(webView: webView)), animated: true)
            } else {
                top.present(UIHostingController(rootView: CustomerCenterView()), animated: true)
            }
            reply(["shown": true], nil)
        }
    }

    @MainActor
    private func purchase(_ packageID: String?, webView: WKWebView?) async -> [String: Any] {
        do {
            let result = try await StoreManager.shared.purchase(packageID: packageID ?? "")
            if result.cancelled { return ["available": true, "cancelled": true, "pro": false] }
            if StoreManager.shared.isPro { await AuthService.shared.syncPurchases() }
            return ["available": true, "cancelled": false, "pro": StoreManager.shared.isPro]
        } catch {
            return ["available": true, "cancelled": false, "pro": false, "error": error.localizedDescription]
        }
    }

    @MainActor
    private func restore(webView: WKWebView?) async -> [String: Any] {
        do {
            _ = try await StoreManager.shared.restore()
            await AuthService.shared.syncPurchases()
            return ["available": true, "pro": StoreManager.shared.isPro]
        } catch {
            return ["available": true, "pro": false, "error": error.localizedDescription]
        }
    }
}

/// `victoryWidget`: the web app hands over this week's progress (frontend/src/lib/widgetSync.js)
/// for the home screen widget, which can't sign in or fetch anything itself.
final class WidgetBridge: OriginCheckedBridge {
    static let name = "victoryWidget"

    override func handle(action: String, body: [String: Any], webView: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        guard action == "update" else {
            reply(nil, nil)
            return
        }
        func int(_ key: String) -> Int? { (body[key] as? NSNumber)?.intValue }
        let now = Date()
        let snapshot = WidgetSnapshot(
            weekDays: max(0, int("week_days") ?? 0),
            weekGoal: max(1, int("week_goal") ?? 3),
            streakWeeks: max(0, int("streak_weeks") ?? 0),
            trainedOn: (body["trained_today"] as? Bool) == true ? WidgetSnapshot.day(now) : nil,
            rank: body["rank"] as? String,
            points: int("points"),
            nextRank: body["next_rank"] as? String,
            nextAt: int("next_at"),
            weekStart: WidgetSnapshot.day(WidgetSnapshot.monday(of: now)),
            savedAt: now
        )
        snapshot.save()
        WidgetCenter.shared.reloadAllTimelines()
        reply(["saved": true], nil)
    }
}

/// `victoryAudio`: tells the page whether the coach will play through earbuds or a Bluetooth
/// speaker, so the "connect earbuds" tip only shows when the phone speaker is in use. iOS already
/// sends the app's audio to the connected device, so nothing needs re-routing.
final class AudioRouteBridge: OriginCheckedBridge {
    static let name = "victoryAudio"

    override func handle(action: String, body: [String: Any], webView: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        let wireless: Set<AVAudioSession.Port> = [.bluetoothA2DP, .bluetoothLE, .bluetoothHFP, .headphones, .airPlay, .carAudio]
        let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
        let connected = outputs.contains { wireless.contains($0.portType) }
        reply(["bluetooth": connected, "name": outputs.first?.portName ?? ""], nil)
    }
}

/// `victoryAuth`: a fresh Clerk token on demand (frontend/src/lib/mobileToken.js), used when the
/// page's token is about to run out or a request came back 401.
final class AuthBridge: OriginCheckedBridge {
    static let name = "victoryAuth"

    static let signOutRequested = Notification.Name("victorySignOutRequested")

    override func handle(action: String, body: [String: Any], webView: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        // Signing out on the web page has to end the app's own Clerk session too, or the app
        // reopens signed in and the person can never get back to sign-in or sign-up.
        if action == "signOut" {
            Task { @MainActor in NotificationCenter.default.post(name: Self.signOutRequested, object: nil) }
            reply(["ok": true], nil)
            return
        }
        guard action == "token" else {
            reply(nil, nil)
            return
        }
        Task { @MainActor in
            if let token = await ClerkSession.token() {
                reply(["token": token], nil)
            } else {
                // No session left at all: show the app's own sign-in screen rather than leaving
                // the page stuck. (Signed in but no token right now = a network blip; just retry.)
                if !ClerkSession.isSignedIn {
                    NotificationCenter.default.post(name: Self.signOutRequested, object: nil)
                }
                reply(["token": NSNull(), "signedIn": ClerkSession.isSignedIn], nil)
            }
        }
    }
}

/// `victoryHaptic`: Taptic Engine feedback for meaningful moments only (a real win, a sheet
/// snapping shut, a problem). frontend/src/lib/haptics.js decides when.
final class HapticBridge: OriginCheckedBridge {
    static let name = "victoryHaptic"

    override func handle(action: String, body: [String: Any], webView: WKWebView?, reply: @escaping (Any?, String?) -> Void) {
        Task { @MainActor in
            switch action {
            case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
            case "snap": UIImpactFeedbackGenerator(style: .light).impactOccurred()
            default: UISelectionFeedbackGenerator().selectionChanged()
            }
            reply(nil, nil)
        }
    }
}

/// The App Store paywall opened from inside the web app. After a purchase or restore the
/// server re-reads RevenueCat, then the page reloads so Pro features switch on straight away.
private struct WebPaywallSheet: View {
    weak var webView: WKWebView?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        RevenueCatUI.PaywallView(displayCloseButton: true)
            .onPurchaseCompleted { info in finish(info) }
            .onRestoreCompleted { info in finish(info) }
    }

    private func finish(_ info: RevenueCat.CustomerInfo) {
        Task { @MainActor in
            StoreManager.shared.apply(info)
            if StoreManager.shared.isPro {
                await AuthService.shared.syncPurchases()
                webView?.reload()
            }
            dismiss()
        }
    }
}
