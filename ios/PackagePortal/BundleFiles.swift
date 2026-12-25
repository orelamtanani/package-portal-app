import UniformTypeIdentifiers
import WebKit

/// Serves the portal's files from inside the app at app://localhost/, so it opens without internet.
/// The "localhost" host matters: browsers give it the secure features the page needs (crypto, storage).
final class BundleFiles: NSObject, WKURLSchemeHandler {
    static let scheme = "app"
    static let home = URL(string: "app://localhost/index.html")!

    private let root: URL
    init(root: URL) { self.root = root.standardizedFileURL }

    static func configuration(root: URL = Bundle.main.resourceURL!) -> WKWebViewConfiguration {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleFiles(root: root), forURLScheme: scheme)
        config.userContentController.addUserScript(
            WKUserScript(source: "window.PORTAL_APP = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        return config
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": type.hasPrefix("text/") ? type + "; charset=utf-8" : type,
            "Content-Length": String(data.count),
        ])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
