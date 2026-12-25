import StoreKitTest
import WebKit
import XCTest
@testable import Game

/// Buys and refunds in Apple's own test store, through the real page.
@MainActor final class TillTests: XCTestCase {
  private var web: WKWebView { Game.shared.web }
  private func js(_ s: String) async -> String { (try? await web.evaluateJavaScript("String(\(s))")) as? String ?? "" }
  private func wait(_ what: String, _ s: String, _ want: (String) -> Bool) async -> Bool {
    var last = ""
    for _ in 0..<60 { last = await js(s); if want(last) { return true }; try? await Task.sleep(nanoseconds: 500_000_000) }
    XCTFail("\(what): the page says \"\(last)\""); return false
  }

  func testBuyAndRefund() async throws {
    let shop = try SKTestSession(configurationFileNamed: "Till")
    shop.resetToDefaultState(); shop.disableDialogs = true; shop.clearTransactions()
    guard await wait("the game draws", "document.querySelectorAll('#app button').length", { (Int($0) ?? 0) > 3 }) else { return }
    await Game.shared.till.look()
    guard await wait("the store price shows", "document.getElementById('shop').innerText", { $0.contains("Get the full version for $4.99") }) else { return }
    _ = await js("[...document.querySelectorAll('#shop button')].find(b=>/^Get the full/.test(b.textContent)).click()")
    guard await wait("the purchase opens the full version", "document.getElementById('shop').innerText", { $0.contains("Full version is open") }) else { return }
    let paid = try XCTUnwrap(shop.allTransactions().first)
    XCTAssertEqual(paid.productIdentifier, Game.shared.till.sku)
    try shop.refundTransaction(identifier: paid.identifier)
    _ = await wait("a refund closes it", "document.getElementById('shop').innerText", { $0.contains("Get the full version") })
  }
}
