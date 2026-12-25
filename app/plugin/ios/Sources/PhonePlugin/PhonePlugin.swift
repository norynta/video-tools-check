import Capacitor
import CryptoKit
import Foundation
import OrtBridge
import Photos

@objc(PhonePlugin)
public class PhonePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PhonePlugin"
    public let jsName = "Phone"
    public let pluginMethods: [CAPPluginMethod] = ["open", "run", "text", "saveMedia"].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }
    private var models: [String: PhoneModel] = [:]
    private let work = DispatchQueue(label: "phone.models", qos: .userInitiated)

    // Files stay in Application Support and are left out of the iCloud backup, because they can be loaded again.
    private func place(_ url: URL) throws -> URL {
        var dir = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("models", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var v = URLResourceValues(); v.isExcludedFromBackup = true; try? dir.setResourceValues(v)
        let name = SHA256.hash(data: Data(url.absoluteString.utf8)).prefix(12).map { String(format: "%02x", $0) }.joined()
        return dir.appendingPathComponent(name)
    }
    private func fetch(_ link: String) async throws -> URL {
        guard let url = URL(string: link), url.scheme == "https", url.host == "huggingface.co" else { throw NSError(domain: "Phone", code: 2, userInfo: [NSLocalizedDescriptionKey: "This address is not allowed."]) }
        let to = try place(url); if FileManager.default.fileExists(atPath: to.path) { return to }
        let loader = Loader { [weak self] a, b in self?.notifyListeners("progress", data: ["file": link, "loaded": a, "total": b]) }
        let got = try await loader.load(url); try? FileManager.default.removeItem(at: to); try FileManager.default.moveItem(at: got, to: to); return to
    }
    @objc func open(_ call: CAPPluginCall) {
        guard let link = call.getString("url") else { return call.reject("url is missing") }
        Task { do { let file = try await fetch(link); work.async { do { if self.models[link] == nil { self.models[link] = try PhoneModel(path: file.path) }; call.resolve(["id": link]) } catch { try? FileManager.default.removeItem(at: file); call.reject(error.localizedDescription) } } } catch { call.reject("fetch " + error.localizedDescription) } }
    }
    @objc func text(_ call: CAPPluginCall) {
        guard let link = call.getString("url") else { return call.reject("url is missing") }
        Task { do { call.resolve(["text": try String(contentsOf: try await fetch(link), encoding: .utf8)]) } catch { call.reject("fetch " + error.localizedDescription) } }
    }
    @objc func run(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let list = call.getArray("inputs") as? [[String: Any]] else { return call.reject("inputs are missing") }
        work.async {
            guard let m = self.models[id] else { return call.reject("The model is not open.") }
            do {
                let ins: [[String: Any]] = list.map { x in var y = x; y["data"] = Data(base64Encoded: x["data"] as? String ?? "") ?? Data(); return y }
                let outs = try m.run(ins).map { o -> [String: Any] in ["name": o["name"] as Any, "dims": o["dims"] as Any, "data": (o["data"] as? Data ?? Data()).base64EncodedString()] }
                call.resolve(["outputs": outs])
            } catch { call.reject(error.localizedDescription) }
        }
    }
    @objc func saveMedia(_ call: CAPPluginCall) {
        guard let path = call.getString("path"), let url = URL(string: path), let mime = call.getString("mime") else { return call.reject("path is missing") }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { s in
            guard s == .authorized || s == .limited else { return call.reject("Allow Photos for this app in Settings first.") }
            PHPhotoLibrary.shared().performChanges({ if mime.hasPrefix("video") { PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url) } else { PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: url) } }) { ok, e in ok ? call.resolve() : call.reject(e?.localizedDescription ?? "Photos did not accept this file.") }
        }
    }
}

private final class Loader: NSObject, URLSessionDownloadDelegate {
    private let step: (Int64, Int64) -> Void
    private var done: CheckedContinuation<URL, Error>?
    init(step: @escaping (Int64, Int64) -> Void) { self.step = step }
    func load(_ url: URL) async throws -> URL {
        let s = URLSession(configuration: .default, delegate: self, delegateQueue: nil); defer { s.finishTasksAndInvalidate() }
        return try await withCheckedThrowingContinuation { c in done = c; s.downloadTask(with: url).resume() }
    }
    func urlSession(_ s: URLSession, downloadTask t: URLSessionDownloadTask, didWriteData d: Int64, totalBytesWritten a: Int64, totalBytesExpectedToWrite b: Int64) { step(a, max(a, b)) }
    func urlSession(_ s: URLSession, downloadTask t: URLSessionDownloadTask, didFinishDownloadingTo at: URL) {
        let code = (t.response as? HTTPURLResponse)?.statusCode ?? 0
        guard code == 200 else { done?.resume(throwing: NSError(domain: "Phone", code: code, userInfo: [NSLocalizedDescriptionKey: "\(code)"])); done = nil; return }
        let to = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        do { try FileManager.default.moveItem(at: at, to: to); done?.resume(returning: to) } catch { done?.resume(throwing: error) }; done = nil
    }
    func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError e: Error?) { if let e { done?.resume(throwing: e); done = nil } }
}
