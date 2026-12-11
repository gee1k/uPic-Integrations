import Foundation

public struct UPicLocalClient: Sendable {
    public let resolver: ConnectionResolver
    public let urlOverride: String?
    public let tokenOverride: String?
    public let session: URLSession
    public let wakeTimeoutSeconds: Double

    public init(
        resolver: ConnectionResolver = ConnectionResolver(),
        urlOverride: String? = nil,
        tokenOverride: String? = nil,
        session: URLSession = .shared,
        wakeTimeoutSeconds: Double = 5.0
    ) {
        self.resolver = resolver
        self.urlOverride = urlOverride
        self.tokenOverride = tokenOverride
        self.session = session
        self.wakeTimeoutSeconds = wakeTimeoutSeconds
    }

    public func ensureReadyConnection() async throws -> UPicResolvedConnection {
        if let existing = try? resolver.resolve(urlOverride: urlOverride, tokenOverride: tokenOverride),
           await isHealthy(baseURL: existing.baseURL) {
            return existing
        }

        // If user explicitly provided a custom URL, do not attempt to launch local uPic.app.
        if urlOverride == nil && resolver.environment["UPIC_MCP_URL"] == nil && resolver.environment["UPIC_API_URL"] == nil {
            if resolver.wakeApp() {
                let deadline = Date().addingTimeInterval(wakeTimeoutSeconds)
                while Date() < deadline {
                    if let conn = try? resolver.resolve(urlOverride: urlOverride, tokenOverride: tokenOverride),
                       await isHealthy(baseURL: conn.baseURL) {
                        return conn
                    }
                    try? await Task.sleep(for: .milliseconds(200))
                }
            }
        }

        let resolved = try resolver.resolve(urlOverride: urlOverride, tokenOverride: tokenOverride)
        guard await isHealthy(baseURL: resolved.baseURL) else {
            throw UPicCLIError.notConfigured(
                "Could not connect to uPic at \(resolved.baseURL.absoluteString). Make sure uPic is running and “Local Service” is enabled in Settings → Integrations."
            )
        }
        return resolved
    }

    public func isHealthy(baseURL: URL) async -> Bool {
        var req = URLRequest(url: baseURL.appendingPathComponent("v1/health"))
        req.timeoutInterval = 1.5
        do {
            let (_, resp) = try await session.data(for: req)
            return (resp as? HTTPURLResponse)?.statusCode == 200
        } catch {
            return false
        }
    }

    public func callTool(
        name: String,
        arguments: [String: Any],
        clientName: String = "upic-cli"
    ) async throws -> (statusCode: Int, data: Data) {
        let conn = try await ensureReadyConnection()
        var req = URLRequest(url: conn.baseURL.appendingPathComponent("v1/tools/\(name)"))
        req.httpMethod = "POST"
        req.timeoutInterval = 180
        req.setValue("Bearer \(conn.token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(clientName, forHTTPHeaderField: "X-UPic-Client")
        req.httpBody = try JSONSerialization.data(withJSONObject: arguments, options: [])

        let (data, resp) = try await session.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        return (code, data)
    }

    public func uploadLocalFile(
        path: String,
        destination: String? = nil,
        format: String = "app_default",
        customTemplate: String? = nil,
        copyToClipboard: Bool = false,
        allowSensitive: Bool = false,
        clientName: String = "upic-cli"
    ) async throws -> (statusCode: Int, data: Data) {
        let expanded = (path as NSString).expandingTildeInPath
        let fileURL = URL(fileURLWithPath: expanded).standardizedFileURL
        let resolvedURL = fileURL.resolvingSymlinksInPath()

        if !allowSensitive {
            if let reason = CLISensitivePathGuard.blockedReason(for: fileURL.path) {
                throw UPicCLIError.sensitivePathBlocked(reason)
            }
            if let reason = CLISensitivePathGuard.blockedReason(for: resolvedURL.path) {
                throw UPicCLIError.sensitivePathBlocked(reason)
            }
        }

        var isDirectory: ObjCBool = false
        guard FileManager.default.fileExists(atPath: resolvedURL.path, isDirectory: &isDirectory) else {
            throw UPicCLIError.fileError("File not found: \(path)")
        }
        guard !isDirectory.boolValue else {
            throw UPicCLIError.fileError("Path is a directory, not a regular file: \(path)")
        }

        guard FileManager.default.isReadableFile(atPath: resolvedURL.path) else {
            throw UPicCLIError.fileError("Failed to read file “\(path)”: permission denied.")
        }
        let fileSize: NSNumber?
        do {
            let attrs = try FileManager.default.attributesOfItem(atPath: resolvedURL.path)
            fileSize = attrs[.size] as? NSNumber
        } catch {
            throw UPicCLIError.fileError("Failed to read file “\(path)”: \(error.localizedDescription)")
        }

        let conn = try await ensureReadyConnection()
        var req = URLRequest(url: conn.baseURL.appendingPathComponent("v1/upload"))
        req.httpMethod = "POST"
        req.timeoutInterval = 300
        req.setValue("Bearer \(conn.token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
        if let fileSize {
            req.setValue(fileSize.stringValue, forHTTPHeaderField: "Content-Length")
        }
        req.setValue(clientName, forHTTPHeaderField: "X-UPic-Client")
        req.setValue(percentEncodeHeader(fileURL.lastPathComponent), forHTTPHeaderField: "X-UPic-Filename")
        req.setValue(percentEncodeHeader(fileURL.path), forHTTPHeaderField: "X-UPic-Source-Path")
        req.setValue(format, forHTTPHeaderField: "X-UPic-Format")
        if let destination, !destination.isEmpty {
            req.setValue(percentEncodeHeader(destination), forHTTPHeaderField: "X-UPic-Destination")
        }
        if let customTemplate, !customTemplate.isEmpty {
            req.setValue(percentEncodeHeader(customTemplate), forHTTPHeaderField: "X-UPic-Template")
        }
        if copyToClipboard {
            req.setValue("true", forHTTPHeaderField: "X-UPic-Copy")
        }
        if allowSensitive {
            req.setValue("true", forHTTPHeaderField: "X-UPic-Allow-Sensitive")
        }

        let (data, resp) = try await session.upload(for: req, fromFile: resolvedURL)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        return (code, data)
    }

    public func forwardMCP(jsonBody: Data, clientName: String = "upic-mcp-stdio") async throws -> (statusCode: Int, data: Data) {
        let conn = try await ensureReadyConnection()
        var req = URLRequest(url: conn.baseURL.appendingPathComponent("mcp"))
        req.httpMethod = "POST"
        req.timeoutInterval = 300
        req.setValue("Bearer \(conn.token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json, text/event-stream", forHTTPHeaderField: "Accept")
        req.setValue(clientName, forHTTPHeaderField: "X-UPic-Client")
        req.httpBody = jsonBody

        let (data, resp) = try await session.data(for: req)
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        return (code, data)
    }

    private func percentEncodeHeader(_ value: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._~")
        return value.addingPercentEncoding(withAllowedCharacters: allowed) ?? value
    }
}
