import Foundation

public struct UPicConnectionDescriptor: Codable, Equatable, Sendable {
    public var version: Int?
    public var enabled: Bool
    public var host: String
    public var port: UInt16
    public var token: String?
    public var pid: Int32?

    public var baseURL: URL? {
        URL(string: "http://\(host):\(port)")
    }
}

public struct UPicResolvedConnection: Equatable, Sendable {
    public let baseURL: URL
    public let token: String
    public let source: String

    public init(baseURL: URL, token: String, source: String) {
        self.baseURL = baseURL
        self.token = token
        self.source = source
    }
}

public enum UPicCLIError: LocalizedError, Sendable {
    case notConfigured(String)
    case usage(String)
    case httpError(Int, String)
    case invalidResponse(String)
    case sensitivePathBlocked(String)
    case fileError(String)

    public var errorDescription: String? {
        switch self {
        case let .notConfigured(msg),
             let .usage(msg),
             let .invalidResponse(msg),
             let .sensitivePathBlocked(msg),
             let .fileError(msg):
            return msg
        case let .httpError(code, msg):
            return "HTTP \(code): \(msg)"
        }
    }
}

/// Discovers uPic's live loopback automation endpoint & Bearer token from CLI
/// overrides, environment variables, or uPic's App Group `connection.json`.
public struct ConnectionResolver: Sendable {
    public let environment: [String: String]
    public let candidateDescriptorPaths: [URL]
    public let wakeApp: @Sendable () -> Bool

    public init(
        environment: [String: String] = ProcessInfo.processInfo.environment,
        candidateDescriptorPaths: [URL]? = nil,
        wakeApp: @escaping @Sendable () -> Bool = ConnectionResolver.defaultWakeApp
    ) {
        self.environment = environment
        if let candidateDescriptorPaths {
            self.candidateDescriptorPaths = candidateDescriptorPaths
        } else {
            let home = FileManager.default.homeDirectoryForCurrentUser
            self.candidateDescriptorPaths = [
                home.appendingPathComponent(".config/upic/connection.json"),
                home.appendingPathComponent("Library/Group Containers/group.svend.uPic/Automation/connection.json")
            ]
        }
        self.wakeApp = wakeApp
    }

    public func resolve(urlOverride: String? = nil, tokenOverride: String? = nil) throws -> UPicResolvedConnection {
        let envURL = environment["UPIC_MCP_URL"] ?? environment["UPIC_API_URL"]
        let envToken = environment["UPIC_MCP_TOKEN"] ?? environment["UPIC_API_TOKEN"]

        if let rawURL = urlOverride ?? envURL, !rawURL.isEmpty,
           let token = tokenOverride ?? envToken, !token.isEmpty {
            let normalized = Self.normalizeBaseURL(rawURL)
            guard let base = URL(string: normalized) else {
                throw UPicCLIError.usage("Invalid uPic endpoint URL: \(rawURL)")
            }
            return UPicResolvedConnection(baseURL: base, token: token, source: urlOverride != nil ? "flag" : "env")
        }

        var sawPermissionError = false
        for descriptorURL in candidateDescriptorPaths {
            let data: Data
            do {
                data = try Data(contentsOf: descriptorURL)
            } catch {
                let nsError = error as NSError
                if (nsError.domain == NSCocoaErrorDomain && nsError.code == NSFileReadNoPermissionError)
                    || (nsError.domain == NSPOSIXErrorDomain && (nsError.code == EPERM || nsError.code == EACCES)) {
                    sawPermissionError = true
                }
                continue
            }
            guard let descriptor = try? JSONDecoder().decode(UPicConnectionDescriptor.self, from: data) else {
                continue
            }
            guard descriptor.enabled, let token = descriptor.token, !token.isEmpty, let base = descriptor.baseURL else {
                throw UPicCLIError.notConfigured(
                    "uPic Local Service is currently disabled. Open uPic → Settings → Integrations → AI & CLI and turn on “Local Service”."
                )
            }
            let effectiveBase = urlOverride.flatMap { URL(string: Self.normalizeBaseURL($0)) } ?? base
            let effectiveToken = tokenOverride?.isEmpty == false ? tokenOverride! : token
            return UPicResolvedConnection(baseURL: effectiveBase, token: effectiveToken, source: descriptorURL.path)
        }

        if sawPermissionError {
            throw UPicCLIError.notConfigured(
                "macOS App Data Privacy blocked reading uPic’s Group Container. Run `upic login --token <token>` once (copy token from uPic → Settings → Integrations → AI & CLI) to save ~/.config/upic/connection.json, or pass UPIC_MCP_URL & UPIC_MCP_TOKEN."
            )
        }

        throw UPicCLIError.notConfigured(
            "Unable to find a running uPic local service. Open uPic → Settings → Integrations → AI & CLI and enable “Local Service”, or run `upic login --token <token>`."
        )
    }

    public static func normalizeBaseURL(_ raw: String) -> String {
        var trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while trimmed.hasSuffix("/") { trimmed.removeLast() }
        if trimmed.hasSuffix("/mcp") {
            trimmed = String(trimmed.dropLast(4))
        }
        return trimmed
    }

    public static func defaultWakeApp() -> Bool {
        for args in [
            ["-g", "-j", "-b", "com.svend.uPic.macos", "--args", "--background-service"],
            ["-g", "-j", "-a", "uPic", "--args", "--background-service"]
        ] {
            let process = Process()
            process.executableURL = URL(fileURLWithPath: "/usr/bin/open")
            process.arguments = args
            process.standardOutput = FileHandle.nullDevice
            process.standardError = FileHandle.nullDevice
            do {
                try process.run()
                process.waitUntilExit()
                if process.terminationStatus == 0 { return true }
            } catch {
                continue
            }
        }
        return false
    }
}

/// Client-side sensitive path check mirroring uPic's server-side guard.
public enum CLISensitivePathGuard {
    private static let blockedDirs: Set<String> = [
        ".ssh", ".aws", ".gnupg", ".gpg", ".kube", ".docker", ".azure", ".gcloud", ".password-store", ".1password"
    ]
    private static let blockedLibrarySubpaths = [
        "/library/keychains", "/library/cookies", "/library/mail", "/library/messages", "/library/safari"
    ]
    private static let blockedNames: Set<String> = [
        ".env", ".npmrc", ".netrc", ".pypirc", ".git-credentials", ".htpasswd",
        "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519", "authorized_keys", "known_hosts",
        "credentials", "credentials.json", "secrets.json", "secrets.yaml", "secrets.yml", "passwd", "shadow"
    ]
    private static let allowedEnvNames: Set<String> = [
        ".env.example", ".env.sample", ".env.template", ".env.dist"
    ]
    private static let blockedExts: Set<String> = [
        "pem", "key", "p12", "pfx", "jks", "keystore", "kdbx", "keychain", "keychain-db", "mobileprovision", "provisionprofile", "ovpn"
    ]

    public static func blockedReason(for path: String) -> String? {
        let lower = path.replacingOccurrences(of: "\\", with: "/").lowercased()
        let parts = lower.split(separator: "/", omittingEmptySubsequences: true).map(String.init)
        guard let base = parts.last else { return nil }
        for dir in parts.dropLast() where blockedDirs.contains(dir) {
            return "Blocked sensitive directory “\(dir)” for security."
        }
        if blockedDirs.contains(base) {
            return "Blocked sensitive path “\(base)” for security."
        }
        for sub in blockedLibrarySubpaths where lower.contains(sub) {
            return "Blocked macOS Keychain or private Library path for security."
        }
        if blockedNames.contains(base) || (base.hasPrefix(".env.") && !allowedEnvNames.contains(base)) {
            return "Blocked sensitive credential file “\(base)” for security."
        }
        if let dot = base.lastIndex(of: ".") {
            let ext = String(base[base.index(after: dot)...])
            if blockedExts.contains(ext) {
                return "Blocked key or certificate file “\(base)” for security."
            }
        }
        return nil
    }
}
