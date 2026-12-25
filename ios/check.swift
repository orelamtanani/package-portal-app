// Opens the portal through the app's own file server and checks that the page works there. Runs on a Mac:
//   swiftc -parse-as-library ios/PackagePortal/BundleFiles.swift ios/check.swift -o /tmp/check && /tmp/check .
import AppKit
import WebKit

@main
struct Check {
    @MainActor static func main() async throws {
        _ = NSApplication.shared
        let root = URL(fileURLWithPath: CommandLine.arguments[1])
        let view = WKWebView(frame: .init(x: 0, y: 0, width: 1180, height: 820), configuration: BundleFiles.configuration(root: root))
        view.load(URLRequest(url: BundleFiles.home))
        let js = """
        const until = async f => { for (let i = 0; i < 100; i++) { try { if (f()) return true; } catch (e) {} await new Promise(r => setTimeout(r, 100)); } return false; };
        const out = {};
        out.signInShown = await until(() => !document.querySelector('#gate').hidden && Auth.store.sb);
        out.inApp = window.PORTAL_APP === true && SITE.startsWith('https://');
        out.secure = window.isSecureContext && !!crypto.subtle && !!crypto.randomUUID();
        out.fonts = (await document.fonts.load('16px Outfit')).length > 0;
        out.noInstallTip = !document.querySelector('#pwa-tip').classList.contains('on');
        const bar = document.querySelector('meta[name="theme-color"]'), dark = bar.content;
        document.querySelector('#gate').hidden = true; barColor();
        out.barFollowsPage = dark !== bar.content && /^rgb/.test(dark) && /^rgb/.test(bar.content);
        document.querySelector('#gate').hidden = false; barColor();
        await Keep.set('t', new Blob(['ok'], { type: 'image/jpeg' }));
        out.keepsPhotos = await (await Keep.get('t')).text() === 'ok';
        await Keep.del('t');
        const e = await Cloud.signIn('nobody@example.com', 'not-a-real-password').then(() => null, e => e.message);
        out.reachesAccounts = e === 'Wrong email or password.';
        return JSON.stringify(out);
        """
        try await Task.sleep(for: .seconds(3))
        let text = try await view.callAsyncJavaScript(js, contentWorld: .page) as! String
        print(text)
        let result = try JSONSerialization.jsonObject(with: Data(text.utf8)) as! [String: Bool]
        exit(result.values.allSatisfy { $0 } ? 0 : 1)
    }
}
