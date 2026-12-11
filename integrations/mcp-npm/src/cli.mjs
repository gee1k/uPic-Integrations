import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { spawnSync } from "node:child_process";
import {
  createStdioBridge,
  defaultDescriptorPaths,
  normalizeBaseURL,
  resolveConnection,
  sensitivePathReason,
} from "./bridge.mjs";

const VERSION = "2.1.3";

function normalizeFormat(raw) {
  switch (String(raw || "").toLowerCase()) {
    case "raw":
    case "url":
      return "url";
    case "md":
    case "markdown":
      return "markdown";
    case "html":
      return "html";
    case "custom":
      return "custom";
    default:
      return "app_default";
  }
}

function defaultWakeApp() {
  if (process.platform !== "darwin") return false;
  const byBundle = spawnSync("/usr/bin/open", ["-g", "-j", "-b", "com.svend.uPic.macos", "--args", "--background-service"], {
    stdio: "ignore",
  });
  if (byBundle.status === 0) return true;
  const res = spawnSync("/usr/bin/open", ["-g", "-j", "-a", "uPic", "--args", "--background-service"], {
    stdio: "ignore",
  });
  return res.status === 0;
}

async function isHealthy(baseURL, fetchImpl) {
  try {
    const res = await fetchImpl(`${baseURL}/v1/health`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

export async function runCLI(
  argv,
  {
    env = process.env,
    descriptorPaths = defaultDescriptorPaths(),
    wakeApp = defaultWakeApp,
    fetchImpl = globalThis.fetch,
    wakeTimeoutMs = 5000,
    defaultToMCP = false,
  } = {}
) {
  if ((!argv || argv.length === 0) && !defaultToMCP) {
    return { exitCode: 0, stdout: helpText(), stderr: "" };
  }

  let urlOverride = null;
  let tokenOverride = null;
  let jsonOutput = false;
  let quiet = false;
  const remaining = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--url" && i + 1 < argv.length) {
      urlOverride = argv[++i];
    } else if (arg === "--token" && i + 1 < argv.length) {
      tokenOverride = argv[++i];
    } else if (arg === "--json") {
      jsonOutput = true;
    } else if (arg === "-q" || arg === "--quiet") {
      quiet = true;
    } else if (arg === "-v" || arg === "--version") {
      return { exitCode: 0, stdout: `upic ${VERSION} (npm)\n`, stderr: "" };
    } else if (arg === "-h" || arg === "--help") {
      return { exitCode: 0, stdout: helpText(), stderr: "" };
    } else {
      remaining.push(arg);
    }
  }

  if (remaining.length === 0) {
    if (defaultToMCP) {
      remaining.push("mcp");
    } else {
      return { exitCode: 0, stdout: helpText(), stderr: "" };
    }
  }

  const effectiveEnv = {
    ...env,
    ...(urlOverride ? { UPIC_MCP_URL: normalizeBaseURL(urlOverride) } : {}),
    ...(tokenOverride ? { UPIC_MCP_TOKEN: tokenOverride } : {}),
  };

  async function ensureReady() {
    try {
      const conn = resolveConnection({ env: effectiveEnv, descriptorPaths });
      if (await isHealthy(conn.baseURL, fetchImpl)) return conn;
    } catch {
      // fall through to wake
    }

    if (!urlOverride && !env.UPIC_MCP_URL && !env.UPIC_API_URL && wakeApp()) {
      const deadline = Date.now() + wakeTimeoutMs;
      while (Date.now() < deadline) {
        try {
          const conn = resolveConnection({ env: effectiveEnv, descriptorPaths });
          if (await isHealthy(conn.baseURL, fetchImpl)) return conn;
        } catch {
          // retry briefly
        }
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    const conn = resolveConnection({ env: effectiveEnv, descriptorPaths });
    if (!(await isHealthy(conn.baseURL, fetchImpl))) {
      throw new Error(`Could not connect to uPic at ${conn.baseURL}. Open uPic → Settings → Integrations and enable “Local Service”.`);
    }
    return conn;
  }

  async function callSimpleTool(tool, args) {
    try {
      const conn = await ensureReady();
      const res = await fetchImpl(`${conn.baseURL}/v1/tools/${tool}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${conn.token}`,
          "Content-Type": "application/json",
          "X-UPic-Client": "upic-cli-npm",
        },
        body: JSON.stringify(args),
      });
      const envelope = await res.json().catch(() => ({}));
      const ok = envelope.ok ?? res.ok;
      const summary = envelope.summary ?? JSON.stringify(envelope);
      const result = envelope.result ?? envelope;
      if (jsonOutput) {
        return { exitCode: ok ? 0 : 1, stdout: JSON.stringify(result, null, 2) + "\n", stderr: "" };
      }
      return ok
        ? { exitCode: 0, stdout: summary + "\n", stderr: "" }
        : { exitCode: 1, stdout: "", stderr: `upic: error: ${summary}\n` };
    } catch (err) {
      if (jsonOutput) {
        return { exitCode: 1, stdout: JSON.stringify({ ok: false, message: err.message }, null, 2) + "\n", stderr: "" };
      }
      return { exitCode: 1, stdout: "", stderr: `upic: error: ${err.message}\n` };
    }
  }

  async function runUpload(subArgs) {
    let target = "";
    let format = "app_default";
    let template = "";
    let copy = false;
    let allowSensitive = false;
    const files = [];

    for (let i = 0; i < subArgs.length; i++) {
      const a = subArgs[i];
      if ((a === "-t" || a === "--target" || a === "--destination") && i + 1 < subArgs.length) {
        target = subArgs[++i];
      } else if ((a === "-f" || a === "--format" || a === "-o" || a === "--output") && i + 1 < subArgs.length) {
        format = normalizeFormat(subArgs[++i]);
      } else if (a === "--template" && i + 1 < subArgs.length) {
        template = subArgs[++i];
      } else if (a === "-c" || a === "--copy") {
        copy = true;
      } else if (a === "--allow-sensitive") {
        allowSensitive = true;
      } else if (a === "--") {
        files.push(...subArgs.slice(i + 1));
        break;
      } else if (a.startsWith("-")) {
        return { exitCode: 2, stdout: "", stderr: `Unknown option for upload: ${a}\n` };
      } else {
        files.push(a);
      }
    }

    if (files.length === 0) {
      return { exitCode: 2, stdout: "", stderr: "Usage: upic upload <file1> [file2 ...] [-t <destination>] [-f url|markdown|html|custom]\n" };
    }

    let conn;
    try {
      conn = await ensureReady();
    } catch (err) {
      if (jsonOutput) {
        return { exitCode: 1, stdout: JSON.stringify({ ok: false, message: err.message }, null, 2) + "\n", stderr: "" };
      }
      return { exitCode: 1, stdout: "", stderr: `upic: error: ${err.message}\n` };
    }

    const items = [];
    const links = [];
    const errors = [];
    let destinationID = "";
    let destinationName = target;
    let resolvedFormat = format;

    for (const rawPath of files) {
      const expanded = rawPath.startsWith("~/") ? path.join(os.homedir(), rawPath.slice(2)) : rawPath;
      const absPath = path.resolve(expanded);
      const filename = path.basename(absPath);

      if (!allowSensitive) {
        const blocked = sensitivePathReason(absPath);
        if (blocked) {
          items.push({ input: rawPath, filename, status: "failed", errorCode: "SENSITIVE_PATH_BLOCKED", errorMessage: blocked });
          errors.push(`${rawPath}: ${blocked}`);
          continue;
        }
      }

      let realPath;
      let fileSize;
      try {
        realPath = fs.realpathSync(absPath);
        if (!allowSensitive) {
          const blocked = sensitivePathReason(realPath);
          if (blocked) {
            items.push({ input: rawPath, filename, status: "failed", errorCode: "SENSITIVE_PATH_BLOCKED", errorMessage: blocked });
            errors.push(`${rawPath}: ${blocked}`);
            continue;
          }
        }
        const stat = fs.statSync(realPath);
        if (!stat.isFile()) throw new Error("Path is not a regular file.");
        fs.accessSync(realPath, fs.constants.R_OK);
        fileSize = stat.size;
      } catch (err) {
        items.push({ input: rawPath, filename, status: "failed", errorCode: "FILE_ERROR", errorMessage: err.message });
        errors.push(`${rawPath}: ${err.message}`);
        continue;
      }

      const headers = {
        Authorization: `Bearer ${conn.token}`,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(fileSize),
        "X-UPic-Client": "upic-cli-npm",
        "X-UPic-Filename": encodeURIComponent(filename),
        "X-UPic-Source-Path": encodeURIComponent(absPath),
        "X-UPic-Format": format,
      };
      if (target) headers["X-UPic-Destination"] = encodeURIComponent(target);
      if (template) headers["X-UPic-Template"] = encodeURIComponent(template);
      if (allowSensitive) headers["X-UPic-Allow-Sensitive"] = "true";

      const fileStream = fileSize > 0 ? fs.createReadStream(realPath) : null;
      try {
        const res = await fetchImpl(`${conn.baseURL}/v1/upload`, {
          method: "POST",
          headers,
          body: fileStream ? Readable.toWeb(fileStream) : new Uint8Array(0),
          ...(fileStream ? { duplex: "half" } : {}),
        });
        const envelope = await res.json().catch(() => ({}));
        const result = envelope.result || {};
        if (res.ok && Array.isArray(result.items) && result.items.length > 0) {
          const item = result.items[0];
          if (result.destinationID) destinationID = result.destinationID;
          if (result.destinationName) destinationName = result.destinationName;
          if (result.linkFormat) resolvedFormat = result.linkFormat;
          items.push(item);
          if (item.status === "succeeded" && (item.formattedLink || item.url)) {
            links.push(item.formattedLink || item.url);
          } else {
            errors.push(`${rawPath}: ${item.errorMessage || "Upload failed"}`);
          }
        } else {
          const msg = result.message || envelope.summary || `HTTP ${res.status}`;
          items.push({ input: rawPath, filename, status: "failed", errorCode: result.errorCode || "UPLOAD_FAILED", errorMessage: msg });
          errors.push(`${rawPath}: ${msg}`);
        }
      } catch (err) {
        items.push({ input: rawPath, filename, status: "failed", errorCode: "UPLOAD_FAILED", errorMessage: err.message });
        errors.push(`${rawPath}: ${err.message}`);
      } finally {
        if (fileStream && !fileStream.destroyed) {
          fileStream.destroy();
        }
      }
    }

    let copiedToClipboard = false;
    if (copy && links.length > 0 && process.platform === "darwin") {
      const pb = spawnSync("/usr/bin/pbcopy", [], { input: links.join("\n"), encoding: "utf8" });
      copiedToClipboard = pb.status === 0;
    }

    const exitCode = errors.length === 0 ? 0 : links.length === 0 ? 1 : 2;
    if (jsonOutput) {
      return {
        exitCode,
        stdout: JSON.stringify({
          ok: errors.length === 0,
          destinationID,
          destinationName,
          linkFormat: resolvedFormat,
          copiedToClipboard,
          succeededCount: links.length,
          failedCount: errors.length,
          items,
        }, null, 2) + "\n",
        stderr: "",
      };
    }

    return {
      exitCode,
      stdout: links.length > 0 ? links.join("\n") + "\n" : "",
      stderr: quiet || errors.length === 0 ? "" : errors.map((e) => `upic: error: ${e}`).join("\n") + "\n",
    };
  }

  const first = remaining[0];
  const subArgs = remaining.slice(1);

  if (first === "-u" || first === "--upload" || first === "upload") {
    return await runUpload(subArgs);
  }
  if (first === "mcp") {
    const bridge = createStdioBridge({ env: effectiveEnv, descriptorPaths, wakeApp, fetchImpl, wakeTimeoutMs });
    await bridge.start();
    return { exitCode: 0, stdout: "", stderr: "" };
  }
  if (first === "status") {
    return await callSimpleTool("get_status", {});
  }
  if (first === "destinations" || first === "targets") {
    return await callSimpleTool("list_destinations", {});
  }
  if (first === "rehost") {
    let target = "";
    let format = "app_default";
    let copy = false;
    const urls = [];
    for (let i = 0; i < subArgs.length; i++) {
      const a = subArgs[i];
      if ((a === "-t" || a === "--target" || a === "--destination") && i + 1 < subArgs.length) target = subArgs[++i];
      else if ((a === "-f" || a === "--format") && i + 1 < subArgs.length) format = normalizeFormat(subArgs[++i]);
      else if (a === "-c" || a === "--copy") copy = true;
      else urls.push(a);
    }
    return await callSimpleTool("upload_remote_url", {
      urls,
      link_format: format,
      copy_to_clipboard: copy,
      ...(target ? { destination: target } : {}),
    });
  }
  if (first === "clipboard") {
    let target = "";
    let format = "app_default";
    let copy = true;
    for (let i = 0; i < subArgs.length; i++) {
      const a = subArgs[i];
      if ((a === "-t" || a === "--target" || a === "--destination") && i + 1 < subArgs.length) target = subArgs[++i];
      else if ((a === "-f" || a === "--format") && i + 1 < subArgs.length) format = normalizeFormat(subArgs[++i]);
      else if (a === "--no-copy") copy = false;
    }
    return await callSimpleTool("upload_clipboard", {
      link_format: format,
      copy_to_clipboard: copy,
      ...(target ? { destination: target } : {}),
    });
  }
  if (first === "history") {
    const params = {};
    for (let i = 0; i < subArgs.length; i++) {
      const a = subArgs[i];
      if ((a === "-q" || a === "--query") && i + 1 < subArgs.length) params.query = subArgs[++i];
      else if ((a === "-t" || a === "--target" || a === "--destination") && i + 1 < subArgs.length) params.destination = subArgs[++i];
      else if (a === "--type" && i + 1 < subArgs.length) params.file_type = subArgs[++i];
      else if ((a === "-n" || a === "--limit") && i + 1 < subArgs.length) params.limit = Number(subArgs[++i]);
      else params.query = a;
    }
    return await callSimpleTool("search_history", params);
  }
  if (first === "login" || first === "auth") {
    let rawURL = urlOverride || "";
    let token = tokenOverride || "";
    let port = 27419;
    let host = "127.0.0.1";
    let configPath = "";

    for (let i = 0; i < subArgs.length; i++) {
      const a = subArgs[i];
      if (a === "--url" && i + 1 < subArgs.length) rawURL = subArgs[++i];
      else if (a === "--token" && i + 1 < subArgs.length) token = subArgs[++i];
      else if (a === "--port" && i + 1 < subArgs.length) port = Number(subArgs[++i]);
      else if (a === "--config" && i + 1 < subArgs.length) configPath = subArgs[++i];
      else if (!token && !a.startsWith("-")) token = a;
      else return { exitCode: 2, stdout: "", stderr: `Unknown option for login: ${a}\n` };
    }

    token = token.trim();
    if (!token) {
      return {
        exitCode: 2,
        stdout: "",
        stderr: "Usage: upic login --token <upic_mcp_...> [--url http://127.0.0.1:27419 | --port 27419]\n",
      };
    }

    if (rawURL) {
      try {
        const parsed = new URL(normalizeBaseURL(rawURL));
        host = parsed.hostname || "127.0.0.1";
        if (parsed.port) port = Number(parsed.port);
      } catch {
        return { exitCode: 2, stdout: "", stderr: `Invalid URL: ${rawURL}\n` };
      }
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { exitCode: 2, stdout: "", stderr: "Invalid port number.\n" };
    }

    const endpoint = `http://${host}:${port}`;
    try {
      const res = await fetchImpl(`${endpoint}/v1/tools/get_status`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "X-UPic-Client": "upic-cli-npm",
        },
        body: "{}",
      });
      if (!res.ok) {
        return { exitCode: 1, stdout: "", stderr: `upic login failed to verify ${endpoint}: HTTP ${res.status}\n` };
      }
    } catch (err) {
      return { exitCode: 1, stdout: "", stderr: `upic login failed to verify ${endpoint}: ${err.message}\n` };
    }

    const targetPath = configPath
      ? (configPath.startsWith("~/") ? path.join(os.homedir(), configPath.slice(2)) : configPath)
      : path.join(os.homedir(), ".config/upic/connection.json");
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(
      targetPath,
      JSON.stringify({ version: 1, enabled: true, host, port, token }, null, 2) + "\n",
      { mode: 0o600 }
    );
    fs.chmodSync(targetPath, 0o600);
    if (jsonOutput) {
      return { exitCode: 0, stdout: JSON.stringify({ ok: true, endpoint, configPath: targetPath }, null, 2) + "\n", stderr: "" };
    }
    return { exitCode: 0, stdout: `Saved verified uPic connection to ${targetPath} (${endpoint}).\n`, stderr: "" };
  }
  if (first === "help") {
    return { exitCode: 0, stdout: helpText(), stderr: "" };
  }
  const maybeFile = first.startsWith("~/") ? path.join(os.homedir(), first.slice(2)) : first;
  if (fs.existsSync(maybeFile)) {
    return await runUpload(remaining);
  }
  return { exitCode: 2, stdout: "", stderr: `Unknown command: ${first}\nRun \`upic --help\` for usage.\n` };
}

export function helpText() {
  return [
    `upic ${VERSION} (npm) — Companion CLI & STDIO MCP bridge for uPic (macOS)`,
    "",
    "USAGE:",
    "  upic login --token <token> [--port 27419] [--url <endpoint>]",
    "  upic upload <file...> [-t <destination>] [-f url|markdown|html|custom] [--copy] [--json]",
    "  upic rehost <url...>  [-t <destination>] [-f ...] [--copy] [--json]",
    "  upic clipboard        [-t <destination>] [-f ...] [--no-copy] [--json]",
    "  upic destinations     [--json]",
    "  upic history          [-q <query>] [-t <destination>] [--type all|images|videos|files] [-n <limit>] [--json]",
    "  upic status           [--json]",
    "  upic mcp              Start a standard STDIO MCP server bridged to uPic.app",
    "",
  ].join("\n");
}
