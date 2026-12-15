import Foundation

/// Server and web-app addresses from Info.plist (set by CI from GitHub variables).
/// A badly pasted variable once put line breaks inside BACKEND_URL; `URL(string:)!` then crashed
/// the app on every launch after sign-in. So: strip all whitespace (not just at the ends), accept
/// only an https address with a host, and otherwise fall back to the live production address.
enum AppConfig {
    static let backendBase: URL = url(forKey: "BACKEND_URL",
                                      fallback: "https://victory-ai-backend-production.up.railway.app")
    static let webApp: URL = url(forKey: "WEB_APP_URL", fallback: "https://app.victoryai.co.uk")

    /// Our own web pages: the configured address, or any victoryai.co.uk address (an old address
    /// that redirects here must not lock the page out of the app's bridges).
    static func isOurs(host: String?) -> Bool {
        guard let host = host?.lowercased(), !host.isEmpty else { return false }
        return host == webApp.host?.lowercased() || host == "victoryai.co.uk" || host.hasSuffix(".victoryai.co.uk")
    }

    static func backend(_ path: String) -> URL {
        URL(string: backendBase.absoluteString + path) ?? backendBase
    }

    static func url(forKey key: String, fallback: String) -> URL {
        let raw = (Bundle.main.object(forInfoDictionaryKey: key) as? String) ?? ""
        return clean(raw) ?? URL(string: fallback)!
    }

    static func clean(_ raw: String) -> URL? {
        let joined = raw.components(separatedBy: .whitespacesAndNewlines).joined()
        let trimmed = joined.hasSuffix("/") ? String(joined.dropLast()) : joined
        guard let url = URL(string: trimmed), url.scheme == "https",
              let host = url.host, host.contains("."), !host.contains("=") else { return nil }
        return url
    }
}
