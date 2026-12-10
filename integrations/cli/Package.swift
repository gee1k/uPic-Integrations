// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "UPicCLI",
    platforms: [.macOS(.v14)],
    products: [
        .executable(name: "upic", targets: ["upic"]),
        .library(name: "UPicCLICore", targets: ["UPicCLICore"])
    ],
    targets: [
        .target(name: "UPicCLICore"),
        .executableTarget(name: "upic", dependencies: ["UPicCLICore"]),
        .testTarget(name: "UPicCLITests", dependencies: ["UPicCLICore"])
    ]
)
