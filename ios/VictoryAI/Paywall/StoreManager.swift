import Foundation
import RevenueCat

/// App Store purchases through RevenueCat. Apple rule 3.1.1 means Pro bought inside the app
/// must use in-app purchase, so this is the only way to buy here (Stripe stays on the web).
///
/// The RevenueCat app user id is our backend user id (the Clerk id), so the server looks the
/// purchase up itself and the app never tells the server "I'm Pro". `isPro` here is only for
/// instant UI feedback; access is always decided by the backend's /auth/validate.
@MainActor
final class StoreManager: ObservableObject {
    static let shared = StoreManager()

    /// Must match the entitlement identifier in the RevenueCat dashboard (and the server's
    /// REVENUECAT_ENTITLEMENT).
    static let entitlementID = "victory_ai_pro"

    @Published private(set) var customerInfo: CustomerInfo?
    @Published private(set) var isPro = false
    private(set) var isConfigured = false
    private var infoTask: Task<Void, Never>?

    /// REVENUECAT_API_KEY comes from Info.plist (GitHub variable REVENUECAT_IOS_API_KEY):
    /// `test_…` is the RevenueCat Test Store (works before the App Store is set up; never ship
    /// it to the App Store), `appl_…` is the real App Store key. Empty = purchases off and the
    /// paywall falls back to restore-only.
    func configureIfNeeded() {
        guard !isConfigured else { return }
        let key = (Bundle.main.object(forInfoDictionaryKey: "REVENUECAT_API_KEY") as? String ?? "")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        guard key.hasPrefix("appl_") || key.hasPrefix("test_") else { return }
        #if DEBUG
        Purchases.logLevel = .debug
        #else
        Purchases.logLevel = .warn
        #endif
        Purchases.configure(withAPIKey: key)
        isConfigured = true
        // Every change (purchase, renewal, expiry, restore, another device) arrives here.
        infoTask = Task { [weak self] in
            for await info in Purchases.shared.customerInfoStream {
                self?.apply(info)
            }
        }
    }

    func logIn(userId: String) async {
        guard isConfigured else { return }
        do {
            let (info, _) = try await Purchases.shared.logIn(userId)
            apply(info)
        } catch {
            print("[RevenueCat] logIn failed: \(error.localizedDescription)")
        }
    }

    func logOut() async {
        guard isConfigured, !Purchases.shared.isAnonymous else { return }
        _ = try? await Purchases.shared.logOut()
        customerInfo = nil
        isPro = false
    }

    @discardableResult
    func refreshCustomerInfo() async -> CustomerInfo? {
        guard isConfigured else { return nil }
        do {
            let info = try await Purchases.shared.customerInfo()
            apply(info)
            return info
        } catch {
            print("[RevenueCat] customerInfo failed: \(error.localizedDescription)")
            return nil
        }
    }

    /// Restores App Store purchases made on this Apple ID (required by App Review).
    func restore() async throws -> CustomerInfo {
        let info = try await Purchases.shared.restorePurchases()
        apply(info)
        return info
    }

    /// The current offering's plans with Apple's own price text, for the web paywall page.
    func offeringsPayload() async -> [String: Any] {
        guard isConfigured else { return ["available": false] }
        do {
            guard let offering = try await Purchases.shared.offerings().current else {
                return ["available": true, "packages": [[String: Any]]()]
            }
            var packages: [[String: Any]] = []
            for package in offering.availablePackages {
                let product = package.storeProduct
                var item: [String: Any] = [
                    "id": package.identifier,
                    "plan": Self.planName(package.packageType),
                    "price": NSDecimalNumber(decimal: product.price).doubleValue,
                    "price_string": product.localizedPriceString,
                    "currency": product.currencyCode ?? "",
                ]
                if let period = product.subscriptionPeriod {
                    item["period_unit"] = Self.unitName(period.unit)
                    item["period_value"] = period.value
                }
                if let intro = product.introductoryDiscount, intro.paymentMode == .freeTrial {
                    let status = await Purchases.shared.checkTrialOrIntroDiscountEligibility(product: product)
                    if status != .ineligible {
                        item["trial_unit"] = Self.unitName(intro.subscriptionPeriod.unit)
                        item["trial_value"] = intro.subscriptionPeriod.value
                    }
                }
                packages.append(item)
            }
            return ["available": true, "packages": packages]
        } catch {
            return ["available": true, "packages": [[String: Any]](), "error": error.localizedDescription]
        }
    }

    func purchase(packageID: String) async throws -> (cancelled: Bool, pro: Bool) {
        guard let package = try await Purchases.shared.offerings().current?.availablePackages
            .first(where: { $0.identifier == packageID }) else {
            throw NSError(domain: "VictoryStore", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "That plan isn't available right now."])
        }
        let result = try await Purchases.shared.purchase(package: package)
        apply(result.customerInfo)
        return (result.userCancelled, isPro)
    }

    private static func planName(_ type: PackageType) -> String {
        switch type {
        case .annual: return "annual"
        case .monthly: return "monthly"
        case .lifetime: return "lifetime"
        case .weekly: return "weekly"
        case .sixMonth: return "six_month"
        case .threeMonth: return "three_month"
        case .twoMonth: return "two_month"
        default: return "custom"
        }
    }

    private static func unitName(_ unit: SubscriptionPeriod.Unit) -> String {
        switch unit {
        case .day: return "day"
        case .week: return "week"
        case .month: return "month"
        case .year: return "year"
        @unknown default: return "month"
        }
    }

    func apply(_ info: CustomerInfo) {
        customerInfo = info
        isPro = info.entitlements[Self.entitlementID]?.isActive == true
    }
}
