import SwiftUI
import WebKit

@main
struct PackagePortalApp: App {
    @State private var bar = UIColor(red: 43 / 255, green: 39 / 255, blue: 35 / 255, alpha: 1)

    var body: some Scene {
        WindowGroup {
            PortalView(bar: $bar)
                .ignoresSafeArea(.container, edges: [.bottom, .horizontal])
                .ignoresSafeArea(.keyboard) // the web view moves for the keyboard by itself
                .background(Color(bar))
                .preferredColorScheme(bar.isDark ? .dark : .light) // the status bar's text
        }
    }
}

private extension UIColor {
    var isDark: Bool {
        var white: CGFloat = 0
        getWhite(&white, alpha: nil)
        return white < 0.5
    }
}

/// The portal page, opened from the files inside the app.
struct PortalView: UIViewRepresentable {
    /// The page's theme color, for the strips the page does not cover.
    @Binding var bar: UIColor

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = BundleFiles.configuration()
        config.allowsInlineMediaPlayback = true
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        let bar = $bar
        context.coordinator.themeColor = view.observe(\.themeColor) { view, _ in
            MainActor.assumeIsolated {
                if let color = view.themeColor { bar.wrappedValue = color }
            }
        }
        #if DEBUG
        view.isInspectable = true
        #endif
        view.load(URLRequest(url: BundleFiles.home))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        // Keyboards and menus follow the page's own theme, not the iPad's setting.
        view.overrideUserInterfaceStyle = bar.isDark ? .dark : .light
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        var themeColor: NSKeyValueObservation?

        // The app shows only its own page. Any other address opens in Safari.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url, action.targetFrame?.isMainFrame ?? true,
                  url.scheme != BundleFiles.scheme else { return decisionHandler(.allow) }
            openOutside(url)
            decisionHandler(.cancel)
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url { openOutside(url) }
            return nil
        }

        // iPadOS can close the page's process in the background to free memory.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.load(URLRequest(url: BundleFiles.home))
        }

        private func openOutside(_ url: URL) {
            if ["https", "mailto", "tel"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
        }
    }
}
