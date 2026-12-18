import SwiftUI
import AuthenticationServices
import ClerkKit

/// Sign-in screen. Routing after successful sign-in is handled by AppRouter,
/// not this view — so no NavigationStack or navigationDestination here.
struct SignInView: View {
    let router: AppRouter

    @StateObject private var viewModel: SignInViewModel
    @State private var emailAddress = ""
    @State private var password = ""
    @State private var errorMessage: String?
    // New people sign up here too: email and password, then a 6-digit code from their inbox.
    @State private var creating = false
    @State private var pendingSignUp: SignUp?
    @State private var code = ""

    init(router: AppRouter) {
        self.router = router
        _viewModel = StateObject(wrappedValue: SignInViewModel(router: router))
    }

    var body: some View {
        ZStack {
            Color(hex: "#12121A").ignoresSafeArea()

            ScrollView {
                VStack(spacing: 24) {
                    Spacer().frame(height: 60)

                    Image("victory-logo")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 100, height: 100)

                    Text("Victory AI")
                        .font(.largeTitle.bold())
                        .foregroundColor(.white)

                    Text(pendingSignUp != nil ? "We sent a 6-digit code to \(emailAddress)"
                         : creating ? "Create your account" : "Sign in to continue your training")
                        .font(.subheadline)
                        .foregroundColor(Color(hex: "#8888A0"))
                        .multilineTextAlignment(.center)

                    if pendingSignUp != nil {
                        TextField("6-digit code", text: $code)
                            .keyboardType(.numberPad)
                            .textContentType(.oneTimeCode)
                            .textFieldStyle(VictoryFieldStyle())
                    } else {
                        VStack(spacing: 12) {
                            TextField("Email", text: $emailAddress)
                                .keyboardType(.emailAddress)
                                .autocapitalization(.none)
                                .disableAutocorrection(true)
                                .textContentType(.emailAddress)
                                .textFieldStyle(VictoryFieldStyle())

                            SecureField(creating ? "Choose a password (8+ characters)" : "Password", text: $password)
                                .textContentType(creating ? .newPassword : .password)
                                .textFieldStyle(VictoryFieldStyle())
                        }
                    }

                    if let error = errorMessage {
                        Text(error)
                            .font(.caption)
                            .foregroundColor(.red)
                            .multilineTextAlignment(.center)
                    }

                    Button {
                        Task {
                            if pendingSignUp != nil { await verifyCode() }
                            else if creating { await createAccount() }
                            else { await signIn() }
                        }
                    } label: {
                        ZStack {
                            if viewModel.isLoading {
                                ProgressView().tint(Color(hex: "#12121A"))
                            } else {
                                Text(pendingSignUp != nil ? "Verify" : creating ? "Create account" : "Sign In")
                                    .font(.headline)
                                    .foregroundColor(Color(hex: "#12121A"))
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 52)
                        .background(Color(hex: "#E8FF47"))
                        .cornerRadius(14)
                    }
                    .disabled(viewModel.isLoading)

                    Button {
                        errorMessage = nil
                        if pendingSignUp != nil { pendingSignUp = nil; code = "" } else { creating.toggle() }
                    } label: {
                        Text(pendingSignUp != nil ? "Use a different email"
                             : creating ? "Already have an account? Sign in" : "New here? Create an account")
                            .font(.subheadline.weight(.semibold))
                            .foregroundColor(Color(hex: "#E8FF47"))
                            .frame(minHeight: 44)
                    }

                    // Sign in with Apple must be offered (and at least as prominent
                    // as other social options) whenever any third-party login is —
                    // App Store Review Guideline 4.8. Apple button goes first.
                    VStack(spacing: 10) {
                        SocialSignInButton(provider: .apple) {
                            Task { await signInWith(.apple) }
                        }
                        SocialSignInButton(provider: .google) {
                            Task { await signInWith(.google) }
                        }
                    }

                    Spacer().frame(height: 40)
                }
                .padding(.horizontal, 24)
            }
        }
    }

    // MARK: - Private

    private func signIn() async {
        errorMessage = nil
        do {
            let result = try await Clerk.shared.auth.signInWithPassword(identifier: emailAddress, password: password)
            if result.status == .complete {
                await viewModel.handleSignInComplete()
            } else {
                errorMessage = "This account needs an extra verification step. Sign in on the web to finish setting it up."
            }
        } catch {
            errorMessage = Self.plain(error)
        }
    }

    private func createAccount() async {
        errorMessage = nil
        viewModel.isLoading = true
        defer { viewModel.isLoading = false }
        do {
            let signUp = try await Clerk.shared.auth.signUp(emailAddress: emailAddress.trimmingCharacters(in: .whitespaces), password: password)
            pendingSignUp = try await signUp.sendEmailCode()
        } catch {
            errorMessage = Self.plain(error)
        }
    }

    private func verifyCode() async {
        guard let signUp = pendingSignUp else { return }
        errorMessage = nil
        viewModel.isLoading = true
        do {
            let done = try await signUp.verifyEmailCode(code.trimmingCharacters(in: .whitespaces))
            viewModel.isLoading = false
            guard done.status == .complete else {
                errorMessage = "Almost there, but your account needs one more step. Try again in a minute."
                return
            }
            if !ClerkSession.isSignedIn, let sessionId = done.createdSessionId {
                try? await Clerk.shared.auth.setActive(sessionId: sessionId)
            }
            await viewModel.handleSignInComplete()
        } catch {
            viewModel.isLoading = false
            errorMessage = Self.plain(error)
        }
    }

    /// Clerk's messages are written for developers; say what to do instead.
    private static func plain(_ error: Error) -> String {
        let text = error.localizedDescription
        let lower = text.lowercased()
        if lower.contains("verification strategy") {
            return "This account signs in with Google or Apple. Use one of those buttons below."
        }
        if lower.contains("taken") || lower.contains("already exists") {
            return "There's already an account with this email. Sign in instead."
        }
        if lower.contains("pwned") || lower.contains("data breach") {
            return "That password has shown up in a data leak elsewhere. Pick a different one."
        }
        return text
    }

    private func signInWith(_ provider: SocialProvider) async {
        errorMessage = nil
        do {
            switch provider {
            case .apple:
                // Native ASAuthorization flow (ID token), not a web redirect.
                try await Clerk.shared.auth.signInWithApple()
            case .google:
                try await Clerk.shared.auth.signInWithOAuth(provider: .google)
            }
            // The transfer flow can finish as a sign-up for new users; either way a session exists.
            if ClerkSession.isSignedIn {
                await viewModel.handleSignInComplete()
            }
        } catch let error as ASAuthorizationError where error.code == .canceled {
            return
        } catch let error as ASWebAuthenticationSessionError where error.code == .canceledLogin {
            return
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}

// MARK: - Supporting views

enum SocialProvider {
    case apple, google
}

struct SocialSignInButton: View {
    let provider: SocialProvider
    let action: () -> Void

    private var isApple: Bool { provider == .apple }

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if isApple {
                    Image(systemName: "apple.logo")
                        .font(.system(size: 17, weight: .medium))
                } else {
                    Image("ic_google")
                        .resizable()
                        .frame(width: 18, height: 18)
                }
                Text(isApple ? "Sign in with Apple" : "Continue with Google")
                    .font(.subheadline.weight(.semibold))
            }
            .foregroundColor(isApple ? .black : .white)
            .frame(maxWidth: .infinity)
            .frame(height: 48)
            .modifier(SocialButtonSurface(isApple: isApple))
        }
    }
}

/// Apple's button stays solid white (Apple's sign-in guidelines); Google's sits on Liquid Glass.
private struct SocialButtonSurface: ViewModifier {
    let isApple: Bool

    @ViewBuilder
    func body(content: Content) -> some View {
        if isApple {
            content
                .background(Color.white, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        } else {
            content
                .glassSurface(cornerRadius: 12, interactive: true)
        }
    }
}

struct VictoryFieldStyle: TextFieldStyle {
    func _body(configuration: TextField<Self._Label>) -> some View {
        configuration
            .padding(14)
            .background(Color(hex: "#0A0A0F"))
            .cornerRadius(10)
            .foregroundColor(.white)
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color(hex: "#2A2A3A")))
    }
}

extension Color {
    init(hex: String) {
        let hex = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: hex).scanHexInt64(&int)
        let r = Double((int >> 16) & 0xFF) / 255
        let g = Double((int >> 8)  & 0xFF) / 255
        let b = Double(int         & 0xFF) / 255
        self.init(red: r, green: g, blue: b)
    }
}
