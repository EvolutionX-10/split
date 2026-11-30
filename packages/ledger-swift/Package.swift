// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "SplitLedger",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [.library(name: "SplitLedger", targets: ["SplitLedger"])],
    targets: [
        .target(name: "SplitLedger"),
        .testTarget(name: "SplitLedgerTests", dependencies: ["SplitLedger"]),
    ]
)
