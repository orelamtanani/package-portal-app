import SwiftUI
import WebKit

@main
struct PackagePortalApp: App {
    var body: some Scene {
        WindowGroup {
            PortalView()
                .ignoresSafeArea(.container, edges: [.bottom, .horizontal])
                .ignoresSafeArea(.keyboard) // the web view moves for the keyboard by itself
                .background(Color(red: 233 / 255, green: 228 / 255, blue: 220 / 255))
                .preferredColorScheme(.light)
        }
    }
}

/// The portal page, opened from the files inside the app.
struct PortalView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = BundleFiles.configuration()
        config.allowsInlineMediaPlayback = true
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .clear
        #if DEBUG
        view.isInspectable = true
        #endif
        view.load(URLRequest(url: BundleFiles.home))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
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
