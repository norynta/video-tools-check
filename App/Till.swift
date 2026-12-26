import StoreKit
import WebKit

/// Sells the one-time full version through the App Store. No server of ours and no account: Apple remembers who bought it, and the game asks
/// again each time it is opened, so a refund closes the full version. The page (web/kit/kit.ts, till) sends ready, buy or restore and gets JSON back.
@MainActor final class Till: NSObject, WKScriptMessageHandler {
  private let failed = "The payment did not go through. Please try again.", away = "The App Store is not reachable right now. Please try again."
  private let pending = "Your payment is waiting for approval. The full version opens by itself when it is approved."
  let sku: String
  weak var web: WKWebView?
  private var item: Product?, ready = false, watch: Task<Void, Never>?

  init(sku: String) {
    self.sku = sku
    super.init()
    // Purchases approved later, bought on another phone, or refunded while the game is open.
    watch = Task { [weak self] in for await r in Transaction.updates { if case .verified(let t) = r { await t.finish() }; await self?.look() } }
  }

  func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
    switch m.body as? String {
    case "ready": ready = true; Task { await look() }
    case "buy": Task { await buy() }
    case "restore": Task { await restore() }
    default: break
    }
  }

  /// Asks Apple who owns it and what it costs. The phone remembers the answer about owning, also without a connection.
  func look() async {
    guard ready else { return }
    say(["owned": await owned()])
    await price()
  }

  private func owned() async -> Bool {
    for await r in Transaction.currentEntitlements { if case .verified(let t) = r, t.productID == sku, t.revocationDate == nil { return true } }
    return false
  }

  private func price() async {
    if let p = try? await Product.products(for: [sku]).first { item = p; say(["price": p.displayPrice]) }
  }

  private func buy() async {
    if item == nil { await price() }
    guard let item else { say(["busy": false, "note": away]); return }
    do {
      switch try await pay(item) {
      case .success(.verified(let t)): await t.finish(); say(["busy": false, "owned": true, "note": ""])
      case .success(.unverified): say(["busy": false, "note": failed])
      case .pending: say(["busy": false, "note": pending])
      case .userCancelled: say(["busy": false, "note": ""])
      @unknown default: say(["busy": false, "note": failed])
      }
    } catch { say(["busy": false, "note": failed]) }
  }

  /// Names the window that the payment sheet belongs to. Without it iOS has to guess, and warns that the sheet may misbehave.
  private func pay(_ p: Product) async throws -> Product.PurchaseResult {
    if #available(iOS 17.0, *), let scene = web?.window?.windowScene { return try await p.purchase(confirmIn: scene) }
    return try await p.purchase()
  }

  private func restore() async {
    do { try await AppStore.sync() } catch StoreKitError.userCancelled { say(["busy": false, "note": ""]); return } catch { say(["busy": false, "note": away]); return }
    let yes = await owned()
    say(["busy": false, "owned": yes, "note": yes ? "" : "We found no purchase on this Apple account."])
  }

  private func say(_ d: [String: Any]) {
    guard let j = try? JSONSerialization.data(withJSONObject: d), let t = String(data: j, encoding: .utf8) else { return }
    web?.evaluateJavaScript("window.till&&window.till(\(t));0") { _, _ in }
  }
}
