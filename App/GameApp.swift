import StoreKit
import SwiftUI
import WebKit

/// Shows the game's own pages from inside the app. Any other address opens in the phone's browser or mail app.
@main struct GameApp: App {
  @Environment(\.scenePhase) private var phase
  var body: some Scene {
    WindowGroup { Screen().background(Color("Back")).onChange(of: phase) { now in if now == .active { Task { await Game.shared.till.look() } } } }
  }
}

private struct Screen: UIViewRepresentable {
  func makeUIView(context: Context) -> WKWebView { Game.shared.web }
  func updateUIView(_ view: WKWebView, context: Context) {}
}

@MainActor final class Game: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  static let shared = Game()
  static let home = "game://app/"
  let slug = Bundle.main.object(forInfoDictionaryKey: "GameSlug") as! String
  let web: WKWebView
  let till: Till

  private override init() {
    let c = WKWebViewConfiguration()
    c.setURLSchemeHandler(Files(), forURLScheme: "game")
    c.mediaTypesRequiringUserActionForPlayback = []
    // A page inside an app has no share sheet of its own, so ours opens.
    c.userContentController.addUserScript(WKUserScript(source: "navigator.share = d => { webkit.messageHandlers.share.postMessage(String(d.text ?? '')); return Promise.resolve(); };", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = WKWebView(frame: .zero, configuration: c)
    till = Till(sku: slug + "_full")
    super.init()
    till.web = web
    // Only our own pages ever load in here, so only they can reach the till.
    c.userContentController.add(till, name: "till")
    c.userContentController.add(self, name: "share")
    web.navigationDelegate = self
    web.isOpaque = false
    web.backgroundColor = UIColor(named: "Back")
    web.scrollView.backgroundColor = UIColor(named: "Back")
    web.load(URLRequest(url: URL(string: Game.home + slug + "/index.html")!))
  }

  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
    guard let u = action.request.url else { return .cancel }
    if u.absoluteString.hasPrefix(Game.home) { return .allow }
    if ["https", "mailto"].contains(u.scheme ?? "") { await UIApplication.shared.open(u) }
    return .cancel
  }

  /// iOS may stop the page to save memory. Progress is saved, so load it again.
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
    guard let text = m.body as? String, let top = web.window?.rootViewController else { return }
    let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
    sheet.popoverPresentationController?.sourceView = web
    sheet.popoverPresentationController?.sourceRect = CGRect(x: web.bounds.midX, y: web.bounds.midY, width: 1, height: 1)
    top.present(sheet, animated: true)
  }
}

/// Serves the files of the folder "www" in the app.
private final class Files: NSObject, WKURLSchemeHandler {
  private let types = ["html": "text/html", "js": "text/javascript", "svg": "image/svg+xml", "png": "image/png"]
  func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
    let u = task.request.url!, root = Bundle.main.resourceURL!.appendingPathComponent("www").standardizedFileURL, f = root.appendingPathComponent(u.path).standardizedFileURL
    guard f.path.hasPrefix(root.path + "/"), let type = types[f.pathExtension], let d = try? Data(contentsOf: f) else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
    task.didReceive(HTTPURLResponse(url: u, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": type + (type.hasPrefix("text") ? "; charset=utf-8" : ""), "Content-Length": "\(d.count)"])!)
    task.didReceive(d)
    task.didFinish()
  }
  func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
