import Foundation

/// Newline-delimited JSON-RPC 2.0 stdio MCP server that bridges to uPic.app's
/// native loopback service. Transparently streams local file bytes for
/// `upload_files` so any file readable by the caller works seamlessly outside
/// the Mac App Store sandbox while preserving per-file partial batch results.
public struct StdioMCPBridge: Sendable {
    public let client: UPicLocalClient

    public init(client: UPicLocalClient) {
        self.client = client
    }

    public func runLoop(
        input: FileHandle = .standardInput,
        output: FileHandle = .standardOutput,
        stderr: FileHandle = .standardError
    ) async {
        var buffer = Data()
        while true {
            let chunk = input.availableData
            if chunk.isEmpty { break }
            buffer.append(chunk)
            while let newlineIndex = buffer.firstIndex(of: 0x0A) {
                let lineData = buffer[..<newlineIndex]
                buffer.removeSubrange(...newlineIndex)
                let trimmed = String(decoding: lineData, as: UTF8.self)
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                guard !trimmed.isEmpty else { continue }
                if let responseData = await handleLine(Data(trimmed.utf8)) {
                    var framed = responseData
                    framed.append(0x0A)
                    output.write(framed)
                }
            }
        }
        _ = stderr
    }

    /// Processes a single JSON-RPC 2.0 line and returns serialized JSON response
    /// bytes, or `nil` for notifications.
    public func handleLine(_ lineData: Data) async -> Data? {
        guard let parsed = try? JSONSerialization.jsonObject(with: lineData) as? [String: Any] else {
            return serializeError(id: NSNull(), code: -32700, message: "Parse error: invalid JSON")
        }

        let id = parsed["id"]
        let method = parsed["method"] as? String ?? ""
        if method.hasPrefix("notifications/") {
            // Forward silently when server is already up; never emit stdout output.
            _ = try? await client.forwardMCP(jsonBody: lineData)
            return nil
        }

        // Intercept `tools/call` for `upload_files` so local paths are streamed
        // from this unsandboxed client directly into uPic.app's native upload engine!
        if method == "tools/call",
           let params = parsed["params"] as? [String: Any],
           let toolName = params["name"] as? String,
           toolName == "upload_files" {
            let args = params["arguments"] as? [String: Any] ?? [:]
            return await handleBridgedUploadFiles(id: id ?? NSNull(), arguments: args)
        }

        do {
            let (statusCode, data) = try await client.forwardMCP(jsonBody: lineData)
            if statusCode == 202 || data.isEmpty {
                return nil
            }
            if statusCode == 200 {
                return data
            }
            let detail = String(decoding: data, as: UTF8.self)
            return serializeError(id: id ?? NSNull(), code: -32000, message: "uPic returned HTTP \(statusCode): \(detail)")
        } catch {
            guard id != nil else { return nil }
            return serializeError(id: id!, code: -32000, message: error.localizedDescription)
        }
    }

    private func handleBridgedUploadFiles(id: Any, arguments: [String: Any]) async -> Data? {
        var paths: [String] = []
        if let arr = arguments["paths"] as? [String] {
            paths = arr
        } else if let arr = arguments["files"] as? [Any] {
            for item in arr {
                if let str = item as? String {
                    paths.append(str)
                } else if let dict = item as? [String: Any], let p = dict["path"] as? String {
                    paths.append(p)
                }
            }
        } else if let single = arguments["path"] as? String {
            paths = [single]
        }

        guard !paths.isEmpty else {
            return serializeToolResult(
                id: id,
                isError: true,
                text: "Provide at least one local file path in paths.",
                structured: ["ok": false, "errorCode": "INVALID_ARGUMENT", "message": "Provide at least one local file path in paths."]
            )
        }

        let destination = arguments["destination"] as? String
        let format = (arguments["link_format"] as? String) ?? "app_default"
        let customTemplate = arguments["custom_template"] as? String
        let copyToClipboard = (arguments["copy_to_clipboard"] as? Bool) ?? false

        var resultItems: [[String: Any]] = []
        var destinationID = ""
        var destinationName = destination ?? ""
        var resolvedFormat = format
        var succeededCount = 0
        var failedCount = 0
        var summaryLines: [String] = []

        for path in paths {
            let fallbackName = URL(fileURLWithPath: path).lastPathComponent
            do {
                let (code, data) = try await client.uploadLocalFile(
                    path: path,
                    destination: destination,
                    format: format,
                    customTemplate: customTemplate,
                    copyToClipboard: false,
                    allowSensitive: false,
                    clientName: "upic-mcp-stdio"
                )
                let envelope = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
                let result = (envelope["result"] as? [String: Any]) ?? [:]

                if code == 200,
                   let items = result["items"] as? [[String: Any]],
                   let first = items.first {
                    if let dID = result["destinationID"] as? String, !dID.isEmpty { destinationID = dID }
                    if let dName = result["destinationName"] as? String, !dName.isEmpty { destinationName = dName }
                    if let lf = result["linkFormat"] as? String, !lf.isEmpty { resolvedFormat = lf }
                    resultItems.append(first)
                    if (first["status"] as? String) == "succeeded" {
                        succeededCount += 1
                        let link = (first["formattedLink"] as? String) ?? (first["url"] as? String) ?? ""
                        summaryLines.append("\(fallbackName): \(link)")
                    } else {
                        failedCount += 1
                        let msg = (first["errorMessage"] as? String) ?? "Upload failed"
                        summaryLines.append("\(fallbackName): FAILED \(msg)")
                    }
                } else {
                    failedCount += 1
                    let errCode = (result["errorCode"] as? String) ?? "UPLOAD_FAILED"
                    let msg = (result["message"] as? String) ?? (envelope["summary"] as? String) ?? "HTTP \(code)"
                    resultItems.append([
                        "input": path,
                        "filename": fallbackName,
                        "status": "failed",
                        "errorCode": errCode,
                        "errorMessage": msg
                    ])
                    summaryLines.append("\(fallbackName): FAILED (\(errCode)) \(msg)")
                }
            } catch let error as UPicCLIError {
                failedCount += 1
                let errCode: String = switch error {
                case .sensitivePathBlocked: "SENSITIVE_PATH_BLOCKED"
                case .notConfigured: "SERVICE_UNAVAILABLE"
                default: "FILE_ERROR"
                }
                let msg = error.localizedDescription
                resultItems.append([
                    "input": path,
                    "filename": fallbackName,
                    "status": "failed",
                    "errorCode": errCode,
                    "errorMessage": msg
                ])
                summaryLines.append("\(fallbackName): FAILED (\(errCode)) \(msg)")
            } catch {
                failedCount += 1
                resultItems.append([
                    "input": path,
                    "filename": fallbackName,
                    "status": "failed",
                    "errorCode": "UPLOAD_FAILED",
                    "errorMessage": error.localizedDescription
                ])
                summaryLines.append("\(fallbackName): FAILED \(error.localizedDescription)")
            }
        }

        var copied = false
        if copyToClipboard {
            let links = resultItems.compactMap { item -> String? in
                guard (item["status"] as? String) == "succeeded" else { return nil }
                return (item["formattedLink"] as? String) ?? (item["url"] as? String)
            }
            if !links.isEmpty {
                copied = copyToPasteboard(links.joined(separator: "\n"))
            }
        }

        let structured: [String: Any] = [
            "destinationID": destinationID,
            "destinationName": destinationName,
            "linkFormat": resolvedFormat,
            "copiedToClipboard": copied,
            "succeededCount": succeededCount,
            "failedCount": failedCount,
            "items": resultItems
        ]
        return serializeToolResult(
            id: id,
            isError: succeededCount == 0 && failedCount > 0,
            text: summaryLines.joined(separator: "\n"),
            structured: structured
        )
    }

    private func copyToPasteboard(_ text: String) -> Bool {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/pbcopy")
        let pipe = Pipe()
        process.standardInput = pipe
        do {
            try process.run()
            pipe.fileHandleForWriting.write(Data(text.utf8))
            try? pipe.fileHandleForWriting.close()
            process.waitUntilExit()
            return process.terminationStatus == 0
        } catch {
            return false
        }
    }

    private func serializeToolResult(id: Any, isError: Bool, text: String, structured: [String: Any]) -> Data? {
        let payload: [String: Any] = [
            "jsonrpc": "2.0",
            "id": id,
            "result": [
                "content": [["type": "text", "text": text]],
                "structuredContent": structured,
                "isError": isError
            ]
        ]
        return try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys, .withoutEscapingSlashes])
    }

    private func serializeError(id: Any, code: Int, message: String) -> Data? {
        let payload: [String: Any] = [
            "jsonrpc": "2.0",
            "id": id,
            "error": ["code": code, "message": message]
        ]
        return try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys, .withoutEscapingSlashes])
    }
}
