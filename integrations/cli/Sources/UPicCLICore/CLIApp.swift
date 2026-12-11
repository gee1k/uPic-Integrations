import Foundation

public struct CLIOutput: Sendable {
    public let exitCode: Int32
    public let stdout: String
    public let stderr: String

    public init(exitCode: Int32, stdout: String = "", stderr: String = "") {
        self.exitCode = exitCode
        self.stdout = stdout
        self.stderr = stderr
    }
}

public enum UPicCLIApp {
    public static let version = "2.1.3"

    public static func run(
        arguments: [String],
        resolver: ConnectionResolver = ConnectionResolver()
    ) async -> CLIOutput {
        guard !arguments.isEmpty else {
            return CLIOutput(exitCode: 0, stdout: helpText())
        }

        // Extract global options (--url, --token, --json, --quiet)
        var urlOverride: String?
        var tokenOverride: String?
        var jsonOutput = false
        var quiet = false
        var remaining: [String] = []

        var i = 0
        while i < arguments.count {
            let arg = arguments[i]
            switch arg {
            case "--url":
                guard i + 1 < arguments.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --url\n") }
                urlOverride = arguments[i + 1]; i += 2
            case "--token":
                guard i + 1 < arguments.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --token\n") }
                tokenOverride = arguments[i + 1]; i += 2
            case "--json":
                jsonOutput = true; i += 1
            case "-q", "--quiet":
                quiet = true; i += 1
            case "-v", "--version":
                return CLIOutput(exitCode: 0, stdout: "upic \(version)\n")
            case "-h", "--help":
                return CLIOutput(exitCode: 0, stdout: helpText())
            default:
                remaining.append(arg); i += 1
            }
        }

        guard let first = remaining.first else {
            return CLIOutput(exitCode: 0, stdout: helpText())
        }

        let client = UPicLocalClient(resolver: resolver, urlOverride: urlOverride, tokenOverride: tokenOverride)

        // Legacy uPic 1.x compatibility: `upic -u <files...>`
        if first == "-u" || first == "--upload" {
            return await runUpload(args: Array(remaining.dropFirst()), client: client, jsonOutput: jsonOutput, quiet: quiet)
        }

        let subcommand = first
        let subArgs = Array(remaining.dropFirst())

        switch subcommand {
        case "upload":
            return await runUpload(args: subArgs, client: client, jsonOutput: jsonOutput, quiet: quiet)
        case "rehost":
            return await runRehost(args: subArgs, client: client, jsonOutput: jsonOutput, quiet: quiet)
        case "clipboard":
            return await runClipboard(args: subArgs, client: client, jsonOutput: jsonOutput, quiet: quiet)
        case "destinations", "targets":
            return await runSimpleTool(tool: "list_destinations", args: [:], client: client, jsonOutput: jsonOutput)
        case "status":
            return await runSimpleTool(tool: "get_status", args: [:], client: client, jsonOutput: jsonOutput)
        case "history":
            return await runHistory(args: subArgs, client: client, jsonOutput: jsonOutput)
        case "format":
            return await runFormat(args: subArgs, client: client, jsonOutput: jsonOutput)
        case "set-default":
            return await runSetDefault(args: subArgs, client: client, jsonOutput: jsonOutput)
        case "reupload":
            return await runReupload(args: subArgs, client: client, jsonOutput: jsonOutput)
        case "delete":
            return await runDelete(args: subArgs, client: client, jsonOutput: jsonOutput)
        case "login", "auth":
            return await runLogin(
                args: subArgs,
                urlOverride: urlOverride,
                tokenOverride: tokenOverride,
                jsonOutput: jsonOutput
            )
        case "mcp":
            let bridge = StdioMCPBridge(client: client)
            await bridge.runLoop()
            return CLIOutput(exitCode: 0)
        case "skill":
            return runSkill(args: subArgs)
        case "help":
            return CLIOutput(exitCode: 0, stdout: helpText())
        default:
            // If the first argument looks like an existing file path, treat as `upload`.
            if FileManager.default.fileExists(atPath: (first as NSString).expandingTildeInPath) {
                return await runUpload(args: remaining, client: client, jsonOutput: jsonOutput, quiet: quiet)
            }
            return CLIOutput(exitCode: 2, stderr: "Unknown command: \(subcommand)\nRun `upic --help` for usage.\n")
        }
    }

    // MARK: - Subcommands

    private static func runUpload(
        args: [String],
        client: UPicLocalClient,
        jsonOutput: Bool,
        quiet: Bool
    ) async -> CLIOutput {
        var target: String?
        var format = "app_default"
        var template: String?
        var copy = false
        var allowSensitive = false
        var files: [String] = []

        var i = 0
        while i < args.count {
            let arg = args[i]
            switch arg {
            case "-t", "--target", "--destination":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                target = args[i + 1]; i += 2
            case "-f", "--format", "-o", "--output":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                format = normalizeFormat(args[i + 1]); i += 2
            case "--template":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --template\n") }
                template = args[i + 1]; i += 2
            case "-c", "--copy":
                copy = true; i += 1
            case "--allow-sensitive":
                allowSensitive = true; i += 1
            case "--":
                files.append(contentsOf: args[(i + 1)...]); i = args.count
            default:
                if arg.hasPrefix("-") {
                    return CLIOutput(exitCode: 2, stderr: "Unknown option for upload: \(arg)\n")
                }
                files.append(arg); i += 1
            }
        }

        guard !files.isEmpty else {
            return CLIOutput(exitCode: 2, stderr: "Usage: upic upload <file1> [file2 ...] [--target <name>] [--format url|markdown|html|custom]\n")
        }

        var items: [[String: Any]] = []
        var succeededLinks: [String] = []
        var errors: [String] = []
        var destinationID = ""
        var destinationName = target ?? ""
        var resolvedFormat = format

        for path in files {
            do {
                let (code, data) = try await client.uploadLocalFile(
                    path: path,
                    destination: target,
                    format: format,
                    customTemplate: template,
                    copyToClipboard: false,
                    allowSensitive: allowSensitive
                )
                let envelope = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
                let result = (envelope["result"] as? [String: Any]) ?? [:]
                if code == 200,
                   let batchItems = result["items"] as? [[String: Any]],
                   let first = batchItems.first {
                    if let dID = result["destinationID"] as? String { destinationID = dID }
                    if let dName = result["destinationName"] as? String { destinationName = dName }
                    if let lf = result["linkFormat"] as? String { resolvedFormat = lf }
                    items.append(first)
                    if (first["status"] as? String) == "succeeded",
                       let link = (first["formattedLink"] as? String) ?? (first["url"] as? String) {
                        succeededLinks.append(link)
                    } else {
                        errors.append("\(path): \((first["errorMessage"] as? String) ?? "upload failed")")
                    }
                } else {
                    let msg = (result["message"] as? String) ?? (envelope["summary"] as? String) ?? "HTTP \(code)"
                    items.append([
                        "input": path,
                        "filename": URL(fileURLWithPath: path).lastPathComponent,
                        "status": "failed",
                        "errorCode": (result["errorCode"] as? String) ?? "UPLOAD_FAILED",
                        "errorMessage": msg
                    ])
                    errors.append("\(path): \(msg)")
                }
            } catch {
                items.append([
                    "input": path,
                    "filename": URL(fileURLWithPath: path).lastPathComponent,
                    "status": "failed",
                    "errorCode": "CLIENT_ERROR",
                    "errorMessage": error.localizedDescription
                ])
                errors.append("\(path): \(error.localizedDescription)")
            }
        }

        var copied = false
        if copy && !succeededLinks.isEmpty {
            copied = copyToPasteboard(succeededLinks.joined(separator: "\n"))
        }

        let exitCode: Int32 = errors.isEmpty ? 0 : (succeededLinks.isEmpty ? 1 : 2)
        if jsonOutput {
            let payload: [String: Any] = [
                "ok": errors.isEmpty,
                "destinationID": destinationID,
                "destinationName": destinationName,
                "linkFormat": resolvedFormat,
                "copiedToClipboard": copied,
                "succeededCount": succeededLinks.count,
                "failedCount": errors.count,
                "items": items
            ]
            return CLIOutput(exitCode: exitCode, stdout: prettyJSON(payload) + "\n")
        }

        let out = succeededLinks.isEmpty ? "" : succeededLinks.joined(separator: "\n") + "\n"
        let err = (quiet || errors.isEmpty) ? "" : errors.map { "upic: error: \($0)" }.joined(separator: "\n") + "\n"
        return CLIOutput(exitCode: exitCode, stdout: out, stderr: err)
    }

    private static func runRehost(
        args: [String],
        client: UPicLocalClient,
        jsonOutput: Bool,
        quiet: Bool
    ) async -> CLIOutput {
        var target: String?
        var format = "app_default"
        var template: String?
        var copy = false
        var urls: [String] = []

        var i = 0
        while i < args.count {
            let arg = args[i]
            switch arg {
            case "-t", "--target", "--destination":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                target = args[i + 1]; i += 2
            case "-f", "--format":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                format = normalizeFormat(args[i + 1]); i += 2
            case "--template":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --template\n") }
                template = args[i + 1]; i += 2
            case "-c", "--copy":
                copy = true; i += 1
            default:
                urls.append(arg); i += 1
            }
        }
        guard !urls.isEmpty else {
            return CLIOutput(exitCode: 2, stderr: "Usage: upic rehost <url1> [url2 ...] [--target <name>] [--format ...]\n")
        }

        var params: [String: Any] = ["urls": urls, "link_format": format, "copy_to_clipboard": copy]
        if let target { params["destination"] = target }
        if let template { params["custom_template"] = template }
        let result = await runSimpleTool(tool: "upload_remote_url", args: params, client: client, jsonOutput: jsonOutput)
        if quiet && !jsonOutput {
            return CLIOutput(exitCode: result.exitCode, stdout: result.stdout)
        }
        return result
    }

    private static func runClipboard(
        args: [String],
        client: UPicLocalClient,
        jsonOutput: Bool,
        quiet: Bool
    ) async -> CLIOutput {
        var target: String?
        var format = "app_default"
        var template: String?
        var copy = true

        var i = 0
        while i < args.count {
            let arg = args[i]
            switch arg {
            case "-t", "--target", "--destination":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                target = args[i + 1]; i += 2
            case "-f", "--format":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                format = normalizeFormat(args[i + 1]); i += 2
            case "--template":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --template\n") }
                template = args[i + 1]; i += 2
            case "--no-copy":
                copy = false; i += 1
            case "-c", "--copy":
                copy = true; i += 1
            default:
                return CLIOutput(exitCode: 2, stderr: "Unknown option for clipboard: \(arg)\n")
            }
        }
        var params: [String: Any] = ["link_format": format, "copy_to_clipboard": copy]
        if let target { params["destination"] = target }
        if let template { params["custom_template"] = template }
        let result = await runSimpleTool(tool: "upload_clipboard", args: params, client: client, jsonOutput: jsonOutput)
        if quiet && !jsonOutput {
            return CLIOutput(exitCode: result.exitCode, stdout: result.stdout)
        }
        return result
    }

    private static func runHistory(args: [String], client: UPicLocalClient, jsonOutput: Bool) async -> CLIOutput {
        var params: [String: Any] = [:]
        var i = 0
        while i < args.count {
            let arg = args[i]
            switch arg {
            case "-q", "--query":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                params["query"] = args[i + 1]; i += 2
            case "-t", "--target", "--destination":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                params["destination"] = args[i + 1]; i += 2
            case "--type":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --type\n") }
                params["file_type"] = args[i + 1]; i += 2
            case "--order":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --order\n") }
                params["order"] = args[i + 1]; i += 2
            case "-n", "--limit":
                guard i + 1 < args.count, let value = Int(args[i + 1]) else { return CLIOutput(exitCode: 2, stderr: "Invalid --limit\n") }
                params["limit"] = value; i += 2
            case "--offset":
                guard i + 1 < args.count, let value = Int(args[i + 1]) else { return CLIOutput(exitCode: 2, stderr: "Invalid --offset\n") }
                params["offset"] = value; i += 2
            default:
                params["query"] = arg; i += 1
            }
        }
        return await runSimpleTool(tool: "search_history", args: params, client: client, jsonOutput: jsonOutput)
    }

    private static func runFormat(args: [String], client: UPicLocalClient, jsonOutput: Bool) async -> CLIOutput {
        var urls: [String] = []
        var recordIDs: [String] = []
        var format = "app_default"
        var template: String?
        var target: String?

        var i = 0
        while i < args.count {
            let arg = args[i]
            switch arg {
            case "--url":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --url\n") }
                urls.append(args[i + 1]); i += 2
            case "--record":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --record\n") }
                recordIDs.append(args[i + 1]); i += 2
            case "-f", "--format":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                format = normalizeFormat(args[i + 1]); i += 2
            case "--template":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --template\n") }
                template = args[i + 1]; i += 2
            case "-t", "--target", "--destination":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                target = args[i + 1]; i += 2
            default:
                urls.append(arg); i += 1
            }
        }
        var params: [String: Any] = ["link_format": format]
        if !urls.isEmpty { params["urls"] = urls }
        if !recordIDs.isEmpty { params["record_ids"] = recordIDs }
        if let template { params["custom_template"] = template }
        if let target { params["destination"] = target }
        return await runSimpleTool(tool: "format_links", args: params, client: client, jsonOutput: jsonOutput)
    }

    private static func runSetDefault(args: [String], client: UPicLocalClient, jsonOutput: Bool) async -> CLIOutput {
        var params: [String: Any] = [:]
        var i = 0
        while i < args.count {
            let arg = args[i]
            switch arg {
            case "-t", "--target", "--destination":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                params["destination"] = args[i + 1]; i += 2
            case "-f", "--format":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                params["default_link_format"] = normalizeFormat(args[i + 1]); i += 2
            default:
                params["destination"] = arg; i += 1
            }
        }
        return await runSimpleTool(tool: "set_default_destination", args: params, client: client, jsonOutput: jsonOutput)
    }

    private static func runReupload(args: [String], client: UPicLocalClient, jsonOutput: Bool) async -> CLIOutput {
        var recordID: String?
        var target: String?
        var format = "app_default"
        var copy = false
        var i = 0
        while i < args.count {
            let arg = args[i]
            switch arg {
            case "-t", "--target", "--destination":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                target = args[i + 1]; i += 2
            case "-f", "--format":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for \(arg)\n") }
                format = normalizeFormat(args[i + 1]); i += 2
            case "-c", "--copy":
                copy = true; i += 1
            default:
                recordID = arg; i += 1
            }
        }
        guard let recordID, let target else {
            return CLIOutput(exitCode: 2, stderr: "Usage: upic reupload <record-id> --target <destination>\n")
        }
        return await runSimpleTool(
            tool: "reupload_record",
            args: ["record_id": recordID, "destination": target, "link_format": format, "copy_to_clipboard": copy],
            client: client,
            jsonOutput: jsonOutput
        )
    }

    private static func runDelete(args: [String], client: UPicLocalClient, jsonOutput: Bool) async -> CLIOutput {
        var recordID: String?
        var remote = false
        for arg in args {
            if arg == "--remote" { remote = true }
            else { recordID = arg }
        }
        guard let recordID else {
            return CLIOutput(exitCode: 2, stderr: "Usage: upic delete <record-id> [--remote]\n")
        }
        return await runSimpleTool(
            tool: "delete_history_record",
            args: ["record_id": recordID, "also_delete_remote": remote],
            client: client,
            jsonOutput: jsonOutput
        )
    }

    private static func runSimpleTool(
        tool: String,
        args: [String: Any],
        client: UPicLocalClient,
        jsonOutput: Bool
    ) async -> CLIOutput {
        do {
            let (code, data) = try await client.callTool(name: tool, arguments: args)
            let envelope = (try? JSONSerialization.jsonObject(with: data) as? [String: Any]) ?? [:]
            let ok = (envelope["ok"] as? Bool) ?? (code == 200)
            let summary = (envelope["summary"] as? String) ?? String(decoding: data, as: UTF8.self)
            let result = envelope["result"] ?? envelope

            if jsonOutput {
                return CLIOutput(exitCode: ok ? 0 : 1, stdout: prettyJSON(result) + "\n")
            }
            return ok
                ? CLIOutput(exitCode: 0, stdout: summary + "\n")
                : CLIOutput(exitCode: 1, stderr: "upic: error: \(summary)\n")
        } catch {
            if jsonOutput {
                return CLIOutput(exitCode: 1, stdout: prettyJSON(["ok": false, "message": error.localizedDescription]) + "\n")
            }
            return CLIOutput(exitCode: 1, stderr: "upic: error: \(error.localizedDescription)\n")
        }
    }

    private static func runSkill(args: [String]) -> CLIOutput {
        let content = officialSkillMarkdown
        if args.count >= 2 && args[0] == "--install" {
            let dir = URL(fileURLWithPath: (args[1] as NSString).expandingTildeInPath, isDirectory: true)
            let target = dir.appendingPathComponent("SKILL.md")
            do {
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                try Data(content.utf8).write(to: target, options: .atomic)
                return CLIOutput(exitCode: 0, stdout: "Installed SKILL.md to \(target.path)\n")
            } catch {
                return CLIOutput(exitCode: 1, stderr: "upic: error: \(error.localizedDescription)\n")
            }
        }
        return CLIOutput(exitCode: 0, stdout: content + "\n")
    }

    private static func normalizeFormat(_ raw: String) -> String {
        switch raw.lowercased() {
        case "raw", "url": "url"
        case "md", "markdown": "markdown"
        case "html": "html"
        case "custom": "custom"
        default: "app_default"
        }
    }

    private static func runLogin(
        args: [String],
        urlOverride: String?,
        tokenOverride: String?,
        jsonOutput: Bool
    ) async -> CLIOutput {
        var rawURL = urlOverride
        var token = tokenOverride
        var port: UInt16 = 27419
        var host = "127.0.0.1"
        var configPath: String?

        var i = 0
        while i < args.count {
            let arg = args[i]
            switch arg {
            case "--url":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --url\n") }
                rawURL = args[i + 1]; i += 2
            case "--token":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --token\n") }
                token = args[i + 1]; i += 2
            case "--port":
                guard i + 1 < args.count, let parsed = UInt16(args[i + 1]) else {
                    return CLIOutput(exitCode: 2, stderr: "Invalid value for --port\n")
                }
                port = parsed; i += 2
            case "--config":
                guard i + 1 < args.count else { return CLIOutput(exitCode: 2, stderr: "Missing value for --config\n") }
                configPath = args[i + 1]; i += 2
            default:
                if token == nil, !arg.hasPrefix("-") {
                    token = arg; i += 1
                } else {
                    return CLIOutput(exitCode: 2, stderr: "Unknown option for login: \(arg)\n")
                }
            }
        }

        guard let finalToken = token?.trimmingCharacters(in: .whitespacesAndNewlines), !finalToken.isEmpty else {
            return CLIOutput(
                exitCode: 2,
                stderr: "Usage: upic login --token <upic_mcp_...> [--url http://127.0.0.1:27419 | --port 27419]\n"
            )
        }

        if let rawURL, !rawURL.isEmpty {
            let normalized = ConnectionResolver.normalizeBaseURL(rawURL)
            guard let parsed = URL(string: normalized), let parsedHost = parsed.host else {
                return CLIOutput(exitCode: 2, stderr: "Invalid URL: \(rawURL)\n")
            }
            host = parsedHost
            if let parsedPort = parsed.port {
                port = UInt16(parsedPort)
            }
        }

        let endpoint = "http://\(host):\(port)"
        let probeClient = UPicLocalClient(
            resolver: ConnectionResolver(),
            urlOverride: endpoint,
            tokenOverride: finalToken
        )
        do {
            let (statusCode, _) = try await probeClient.callTool(name: "get_status", arguments: [:])
            guard (200...299).contains(statusCode) else {
                return CLIOutput(exitCode: 1, stderr: "upic login failed to verify \(endpoint): HTTP \(statusCode)\n")
            }
        } catch {
            return CLIOutput(exitCode: 1, stderr: "upic login failed to verify \(endpoint): \(error.localizedDescription)\n")
        }

        let targetURL: URL
        if let configPath, !configPath.isEmpty {
            targetURL = URL(fileURLWithPath: (configPath as NSString).expandingTildeInPath)
        } else {
            targetURL = FileManager.default.homeDirectoryForCurrentUser
                .appendingPathComponent(".config/upic/connection.json")
        }

        do {
            try FileManager.default.createDirectory(
                at: targetURL.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            let descriptor = UPicConnectionDescriptor(
                version: 1,
                enabled: true,
                host: host,
                port: port,
                token: finalToken,
                pid: nil
            )
            let encoder = JSONEncoder()
            encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
            let data = try encoder.encode(descriptor)
            try data.write(to: targetURL, options: .atomic)
            try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: targetURL.path)
            if jsonOutput {
                return CLIOutput(exitCode: 0, stdout: prettyJSON(["ok": true, "endpoint": endpoint, "configPath": targetURL.path]) + "\n")
            }
            return CLIOutput(exitCode: 0, stdout: "Saved verified uPic connection to \(targetURL.path) (\(endpoint)).\n")
        } catch {
            return CLIOutput(exitCode: 1, stderr: "Failed to save \(targetURL.path): \(error.localizedDescription)\n")
        }
    }

    private static func prettyJSON(_ object: Any) -> String {
        guard JSONSerialization.isValidJSONObject(object),
              let data = try? JSONSerialization.data(withJSONObject: object, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]) else {
            return "{}"
        }
        return String(decoding: data, as: UTF8.self)
    }

    private static func copyToPasteboard(_ text: String) -> Bool {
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

    public static func helpText() -> String {
        """
        upic \(version) — Companion CLI & STDIO MCP bridge for uPic (macOS)

        USAGE:
          upic login --token <token> [--port 27419] [--url <endpoint>]
          upic upload <file...> [-t <destination>] [-f url|markdown|html|custom] [--copy] [--json]
          upic rehost <url...>  [-t <destination>] [-f ...] [--copy] [--json]
          upic clipboard        [-t <destination>] [-f ...] [--no-copy] [--json]
          upic destinations     [--json]
          upic history          [-q <query>] [-t <destination>] [--type all|images|videos|files] [-n <limit>] [--json]
          upic format           [--url <url>...] [--record <id>...] [-f ...] [--json]
          upic set-default      [-t <destination>] [-f url|markdown|html|custom] [--json]
          upic reupload <id>    -t <destination> [-f ...] [--copy] [--json]
          upic delete <id>      [--remote] [--json]
          upic status           [--json]
          upic mcp              Start a standard STDIO MCP server bridged to uPic.app
          upic skill            Print official SKILL.md (or --install <dir>)

        GLOBAL OPTIONS:
          --url <http://127.0.0.1:PORT>   Override auto-discovered uPic endpoint
          --token <upic_mcp_...>          Override auto-discovered Bearer token
          --json                          Output structured JSON
          -q, --quiet                     Suppress non-fatal stderr output
          -v, --version                   Show CLI version
          -h, --help                      Show this help message
        """
    }

    public static let officialSkillMarkdown = """
    ---
    name: upic
    description: Upload local images, generated diagrams/SVG/PNG assets, or remote URLs to the user's configured cloud storage via uPic, search upload history to reuse existing links, and format Markdown/HTML links without touching storage credentials.
    ---

    # uPic Media & File Publishing Skill

    Use uPic whenever the user wants to upload images or files to their own cloud storage (S3 / R2 / OSS / COS / Qiniu / GitHub / WebDAV / Imgur / Lsky / S.EE / Custom HTTP), replace local Markdown image paths with hosted URLs, re-host external images, or find previously uploaded links.

    ## Core Principles

    1. **Never ask for or inspect cloud storage credentials.** All provider keys, compression rules, WebP/AVIF conversion, EXIF stripping, naming rules, and CDN suffixes are handled natively inside uPic.
    2. **Check before re-uploading when appropriate.** Call `search_history` (or `upic history --query <name> --json`) first if an asset may already have been uploaded.
    3. **Preserve Markdown alt text.** Request `link_format: "url"` when updating Markdown image targets so existing `![alt](...)` descriptions stay intact.
    4. **Preserve partial batch successes.** Both MCP and `upic upload --json` return per-file results in input order; keep succeeded URLs and retry only failed files.
    5. **Never upload secrets.** Do not upload `.env`, SSH keys, certificates, or keychains.

    ## CLI Commands

    ```bash
    upic status --json
    upic destinations --json
    upic upload ./assets/shot1.png ./assets/shot2.png --target "Blog R2" --format url --json
    upic rehost "https://example.com/pic.png" --format markdown --json
    upic history --query "diagram" --type images --limit 10 --json
    ```
    """
}
