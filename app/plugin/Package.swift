// swift-tools-version: 5.9
import PackageDescription
// Frameworks/onnxruntime.xcframework comes from Microsoft's NuGet package; scripts/native.mjs fetches it and checks its hash.
let package = Package(
    name: "NoryntaPhone",
    platforms: [.iOS(.v16)],
    products: [.library(name: "NoryntaPhone", targets: ["PhonePlugin"])],
    dependencies: [.package(url: "https://github.com/ionic-team/capacitor.git", from: "9.0.0")],
    targets: [
        .binaryTarget(name: "onnxruntime", path: "ios/Frameworks/onnxruntime.xcframework"),
        .target(name: "OrtBridge", dependencies: ["onnxruntime"], path: "ios/Sources/OrtBridge", linkerSettings: [.linkedLibrary("c++"), .linkedLibrary("sqlite3"), .linkedLibrary("z"), .linkedFramework("Foundation"), .linkedFramework("CoreML")]),
        .target(name: "PhonePlugin", dependencies: ["OrtBridge", .product(name: "Capacitor", package: "capacitor")], path: "ios/Sources/PhonePlugin")
    ],
    cxxLanguageStandard: .cxx17
)
