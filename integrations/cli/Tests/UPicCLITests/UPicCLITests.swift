import Foundation
import Network
import Testing
@testable import UPicCLICore

/// Tiny in-process loopback HTTP test server simulating `uPic.app`.
private final class MockUPicServer: @unchecked Sendable {
    private let listener: NWListener
    private let queue = DispatchQueue(label: "upic.cli.test.server")
    var port: UInt16 = 0
    let expectedToken: String

    init(expectedToken: String) throws {
        self.expectedToken = expectedToken
        let params = NWParameters.tcp
        params.requiredLocalEndpoint = .hostPort(host: .ipv4(.loopback), port: .any)
        self.listener = try NWListener(using: params)

        let ready = DispatchSemaphore(value: 0)
        listener.stateUpdateHandler = { state in
            if case .ready = state {
                ready.signal()
            }
        }
        listener.newConnectionHandler = { [weak self] conn in
            self?.handle(conn)
        }
        listener.start(queue: queue)
        ready.wait()
        self.port = listener.port?.rawValue ?? 0
    }

    func stop() {
        listener.cancel()
    }

    private func handle(_ conn: NWConnection) {
        conn.start(queue: queue)
        readRequest(conn: conn, buffer: Data())
    }

    private func readRequest(conn: NWConnection, buffer: Data) {
        conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, _ in
            guard let self else { conn.cancel(); return }
            var next = buffer
            if let data { next.append(data) }
            let sep = Data([0x0D, 0x0A, 0x0D, 0x0A])
            if let range = next.range(of: sep) {
                let headerStr = String(decoding: next[..<range.lowerBound], as: UTF8.self)
                let lines = headerStr.components(separatedBy: "\r\n")
                var headers: [String: String] = [:]
                for line in lines.dropFirst() {
                    if let idx = line.firstIndex(of: ":") {
                        headers[line[..<idx].lowercased().trimmingCharacters(in: .whitespaces)] =
                            line[line.index(after: idx)...].trimmingCharacters(in: .whitespaces)
                    }
                }
                let contentLength = headers["content-length"].flatMap(Int.init) ?? 0
                let body = Data(next[range.upperBound...])
                if body.count >= contentLength || isComplete {
                    let parts = (lines.first ?? "").split(separator: " ")
                    let method = parts.first.map(String.init) ?? "GET"
                    let path = parts.count > 1 ? String(parts[1]) : "/"
                    let response = self.respond(method: method, path: path, headers: headers, body: body.prefix(contentLength))
                    conn.send(content: response, completion: .contentProcessed { _ in conn.cancel() })
                    return
                }
            }
            if isComplete { conn.cancel(); return }
            self.readRequest(conn: conn, buffer: next)
        }
    }

    private func respond(method: String, path: String, headers: [String: String], body: Data) -> Data {
        if method == "GET" && path == "/v1/health" {
            return httpJSON(200, ["ok": true, "app": "uPic"])
        }
        guard headers["authorization"] == "Bearer \(expectedToken)" else {
            return httpJSON(401, ["ok": false, "message": "Unauthorized"])
        }
        if method == "POST" && path == "/v1/upload" {
            let filename = headers["x-upic-filename"]?.removingPercentEncoding ?? "upload.bin"
            let format = headers["x-upic-format"] ?? "url"
            let url = "https://cdn.example.invalid/\(filename)"
            let formatted = format == "markdown" ? "![\(filename)](<\(url)>)" : url
            return httpJSON(200, [
                "ok": true,
                "summary": "\(filename): \(formatted)",
                "result": [
                    "destinationID": "dest-1",
                    "destinationName": "Blog R2",
                    "linkFormat": format,
                    "copiedToClipboard": false,
                    "succeededCount": 1,
                    "failedCount": 0,
                    "items": [[
                        "input": filename,
                        "filename": filename,
                        "status": "succeeded",
                        "url": url,
                        "formattedLink": formatted,
                        "uploadedByteCount": body.count
                    ]]
                ]
            ])
        }
        if method == "POST" && path == "/v1/tools/get_status" {
            return httpJSON(200, [
                "ok": true,
                "summary": "uPic 2.0.0 ready",
                "result": ["appVersion": "2.0.0", "canUpload": true]
            ])
        }
        if method == "POST" && path == "/mcp" {
            let json = (try? JSONSerialization.jsonObject(with: body) as? [String: Any]) ?? [:]
            let id = json["id"] ?? 1
            let rpcMethod = json["method"] as? String ?? ""
            if rpcMethod == "initialize" {
                return httpJSON(200, [
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": ["protocolVersion": "2025-11-25", "serverInfo": ["name": "uPic", "version": "2.0.0"]]
                ])
            }
            return httpJSON(200, ["jsonrpc": "2.0", "id": id, "result": [:]])
        }
        return httpJSON(404, ["ok": false])
    }

    private func httpJSON(_ status: Int, _ obj: Any) -> Data {
        let data = (try? JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys, .withoutEscapingSlashes])) ?? Data("{}".utf8)
        let header = "HTTP/1.1 \(status) OK\r\nContent-Type: application/json\r\nContent-Length: \(data.count)\r\nConnection: close\r\n\r\n"
        var out = Data(header.utf8)
        out.append(data)
        return out
    }
}

struct UPicCLITests {
    @Test func autoDiscoveryAndUploadAndStdioBridgeWorkEndToEnd() async throws {
        let tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("upic-cli-tests-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: tempDir) }

        let token = "upic_mcp_cli_test_secret"
        let server = try MockUPicServer(expectedToken: token)
        defer { server.stop() }

        let connFile = tempDir.appendingPathComponent("connection.json")
        let descriptor = UPicConnectionDescriptor(version: 1, enabled: true, host: "127.0.0.1", port: server.port, token: token, pid: 1)
        try JSONEncoder().encode(descriptor).write(to: connFile)

        let resolver = ConnectionResolver(
            environment: [:],
            candidateDescriptorPaths: [connFile],
            wakeApp: { false }
        )

        // 1. `upic status --json`
        let statusOut = await UPicCLIApp.run(arguments: ["status", "--json"], resolver: resolver)
        #expect(statusOut.exitCode == 0)
        #expect(statusOut.stdout.contains("\"appVersion\" : \"2.0.0\""))

        // 2. `upic upload` with mixed valid + missing + sensitive file preserves partial success!
        let goodFile = tempDir.appendingPathComponent("diagram.png")
        let envFile = tempDir.appendingPathComponent(".env")
        let payload = Data(repeating: 0x5A, count: 256 * 1024)
        try payload.write(to: goodFile)
        try Data("SECRET=1".utf8).write(to: envFile)

        let uploadOut = await UPicCLIApp.run(
            arguments: ["upload", goodFile.path, envFile.path, "--format", "markdown", "--json"],
            resolver: resolver
        )
        #expect(uploadOut.exitCode == 2) // partial failure exit code
        #expect(uploadOut.stdout.contains("![diagram.png]"))
        #expect(uploadOut.stdout.contains("\"uploadedByteCount\" : \(payload.count)"))
        #expect(uploadOut.stdout.contains("Blocked sensitive credential file"))

        // 3. Stdio MCP bridge handles `initialize` forwarding AND local file streaming for `upload_files`!
        let client = UPicLocalClient(resolver: resolver)
        let bridge = StdioMCPBridge(client: client)

        let initResp = await bridge.handleLine(Data("""
        {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}
        """.utf8))
        let initStr = String(decoding: try #require(initResp), as: UTF8.self)
        #expect(initStr.contains("2025-11-25"))

        let callLine = """
        {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"upload_files","arguments":{"paths":["\(goodFile.path)","\(envFile.path)"],"link_format":"url"}}}
        """
        let callResp = await bridge.handleLine(Data(callLine.utf8))
        let callJSON = try JSONSerialization.jsonObject(with: try #require(callResp)) as? [String: Any]
        let result = callJSON?["result"] as? [String: Any]
        #expect(result?["isError"] as? Bool == false)
        let structured = result?["structuredContent"] as? [String: Any]
        #expect(structured?["succeededCount"] as? Int == 1)
        #expect(structured?["failedCount"] as? Int == 1)
    }
}
