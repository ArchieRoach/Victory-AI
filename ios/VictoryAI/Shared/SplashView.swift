import SwiftUI

/// Shown while AppRouter is re-validating the session on launch: the ring card girl from between
/// rounds holds up the belt (same wait screen as the web app's CornerLoader), so a slow sign-in
/// feels like fight night instead of a spinner flickering on and off. Nothing shows for the first
/// moment, so a quick launch stays a clean logo.
struct SplashView: View {
    @State private var showCard = false
    @State private var sway = false

    var body: some View {
        ZStack {
            Color(hex: "#12121A").ignoresSafeArea()
            if showCard {
                VStack(spacing: 16) {
                    GeometryReader { geo in
                        let w = geo.size.width
                        ZStack(alignment: .topLeading) {
                            Image("ring-card-girl")
                                .resizable()
                                .scaledToFit()
                            Image("victory-logo")
                                .resizable()
                                .scaledToFit()
                                .frame(width: w * 0.088, height: w * 0.071)
                                .offset(x: w * 0.462, y: w * 0.027)
                        }
                        .rotationEffect(.degrees(sway ? 1.5 : -1.5), anchor: UnitPoint(x: 0.5, y: 0.92))
                    }
                    .aspectRatio(1408.0 / 768.0, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                    .frame(maxWidth: 360)
                    Text("Getting your corner ready…")
                        .font(.subheadline)
                        .foregroundColor(Color(hex: "#8888A0"))
                }
                .padding(.horizontal, 24)
                .transition(.opacity)
            } else {
                Image("victory-logo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 100, height: 100)
            }
        }
        .task {
            try? await Task.sleep(nanoseconds: 600_000_000)
            withAnimation(.easeOut(duration: 0.3)) { showCard = true }
            withAnimation(.easeInOut(duration: 1.6).repeatForever(autoreverses: true)) { sway = true }
        }
    }
}
