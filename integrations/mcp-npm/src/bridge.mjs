import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { spawnSync } from "node:child_process";
import readline from "node:readline";

const BLOCKED_DIRS = new Set([
  ".ssh", ".aws", ".gnupg", ".gpg", ".kube", ".docker",
  ".azure", ".gcloud", ".password-store", ".1password"
]);

const BLOCKED_LIBRARY_SUBPATHS = [
  "/library/keychains",
  "/library/cookies",
  "/library/mail",
  "/library/messages",
  "/library/safari"
];

const BLOCKED_NAMES = new Set([
  ".env", ".npmrc", ".netrc", ".pypirc", ".git-credentials", ".htpasswd",
  "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519", "authorized_keys", "known_hosts",
  "credentials", "credentials.json", "secrets.json", "secrets.yaml", "secrets.yml",
  "passwd", "shadow"
]);

const ALLOWED_ENV_NAMES = new Set([
  ".env.example", ".env.sample", ".env.template", ".env.dist"
]);

const BLOCKED_EXTS = new Set([
  "pem", "key", "p12", "pfx", "jks", "keystore", "kdbx",
  "keychain", "keychain-db", "mobileprovision", "provisionprofile", "ovpn"
]);

export function sensitivePathReason(rawPath) {
  const lower = String(rawPath || "").replace(/\\/g, "/").toLowerCase();
  const parts = lower.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  const base = parts[parts.length - 1];

  for (const segment of parts.slice(0, -1)) {
    if (BLOCKED_DIRS.has(segment)) {
      return `Blocked sensitive directory “${segment}” for security.`;
    }
  }
  if (BLOCKED_DIRS.has(base)) {
    return `Blocked sensitive path “${base}” for security.`;
  }
  for (const sub of BLOCKED_LIBRARY_SUBPATHS) {
    if (lower.includes(sub)) {
      return "Blocked macOS Keychain or private Library path for security.";
    }
  }
  if (BLOCKED_NAMES.has(base) || (base.startsWith(".env.") && !ALLOWED_ENV_NAMES.has(base))) {
    return `Blocked sensitive credential file “${base}” for security.`;
  }
  const dot = base.lastIndexOf(".");
  if (dot >= 0 && BLOCKED_EXTS.has(base.slice(dot + 1))) {
    return `Blocked key or certificate file “${base}” for security.`;
  }
  return null;
}

export function normalizeBaseURL(raw) {
  let trimmed = String(raw || "").trim();
  while (trimmed.endsWith("/")) trimmed = trimmed.slice(0, -1);
  if (trimmed.endsWith("/mcp")) trimmed = trimmed.slice(0, -4);
  return trimmed;
}

export function defaultDescriptorPaths() {
  const home = os.homedir();
  return [
    path.join(home, ".config/upic/connection.json"),
    path.join(home, "Library/Group Containers/group.svend.uPic/Automation/connection.json")
  ];
}

export function resolveConnection({ env = process.env, descriptorPaths = defaultDescriptorPaths() } = {}) {
  const envURL = env.UPIC_MCP_URL || env.UPIC_API_URL;
  const envToken = env.UPIC_MCP_TOKEN || env.UPIC_API_TOKEN;
  if (envURL && envToken) {
    return { baseURL: normalizeBaseURL(envURL), token: envToken, fromEnv: true };
  }
  let sawPermissionError = false;
  for (const filePath of descriptorPaths) {
    try {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw);
      if (!parsed.enabled || !parsed.token || !parsed.host || !parsed.port) {
        throw new Error("uPic Local Service is disabled. Enable it in uPic → Settings → Integrations → AI & CLI.");
      }
      return {
        baseURL: normalizeBaseURL(envURL || `http://${parsed.host}:${parsed.port}`),
        token: envToken || parsed.token,
        fromEnv: false
      };
    } catch (err) {
      if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) continue;
      if (err && (err.code === "EPERM" || err.code === "EACCES")) {
        sawPermissionError = true;
        continue;
      }
      throw err;
    }
  }
  if (sawPermissionError) {
    throw new Error(
      "macOS App Data Privacy blocked reading uPic’s Group Container. Run `upic login --token <token>` once (copy token from uPic → Settings → Integrations → AI & CLI) to save ~/.config/upic/connection.json, or set UPIC_MCP_URL and UPIC_MCP_TOKEN."
    );
  }
  throw new Error("Unable to find uPic local service. Open uPic → Settings → Integrations → AI & CLI and enable “Local Service”, or run `upic login --token <token>`.");
}

function defaultWakeApp() {
  if (process.platform !== "darwin") return false;
  const byBundle = spawnSync("/usr/bin/open", ["-g", "-j", "-b", "com.svend.uPic.macos", "--args", "--background-service"], {
    stdio: "ignore"
  });
  if (byBundle.status === 0) return true;
  const res = spawnSync("/usr/bin/open", ["-g", "-j", "-a", "uPic", "--args", "--background-service"], {
    stdio: "ignore"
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

export function createStdioBridge({
  env = process.env,
  descriptorPaths = defaultDescriptorPaths(),
  wakeApp = defaultWakeApp,
  fetchImpl = globalThis.fetch,
  wakeTimeoutMs = 5000,
  input = process.stdin,
  output = process.stdout
} = {}) {
  async function ensureReady() {
    try {
      const conn = resolveConnection({ env, descriptorPaths });
      if (await isHealthy(conn.baseURL, fetchImpl)) return conn;
    } catch {
      // fall through to wake attempt
    }

    if (!env.UPIC_MCP_URL && !env.UPIC_API_URL && wakeApp()) {
      const deadline = Date.now() + wakeTimeoutMs;
      while (Date.now() < deadline) {
        try {
          const conn = resolveConnection({ env, descriptorPaths });
          if (await isHealthy(conn.baseURL, fetchImpl)) return conn;
        } catch {
          // keep polling briefly
        }
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    const conn = resolveConnection({ env, descriptorPaths });
    if (!(await isHealthy(conn.baseURL, fetchImpl))) {
      throw new Error(`Could not connect to uPic at ${conn.baseURL}. Ensure uPic is running and Local MCP & CLI Service is enabled.`);
    }
    return conn;
  }

  async function handleBridgedUploadFiles(id, args) {
    let paths = [];
    if (Array.isArray(args.paths)) {
      paths = args.paths.filter((p) => typeof p === "string");
    } else if (Array.isArray(args.files)) {
      paths = args.files
        .map((f) => (typeof f === "string" ? f : f?.path))
        .filter((p) => typeof p === "string");
    } else if (typeof args.path === "string") {
      paths = [args.path];
    }

    if (paths.length === 0) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: "Provide at least one local file path in paths." }],
          structuredContent: { ok: false, errorCode: "INVALID_ARGUMENT", message: "Provide at least one local file path in paths." },
          isError: true
        }
      };
    }

    const destination = typeof args.destination === "string" ? args.destination : "";
    const format = typeof args.link_format === "string" ? args.link_format : "app_default";
    const template = typeof args.custom_template === "string" ? args.custom_template : "";
    const copy = Boolean(args.copy_to_clipboard);

    let conn;
    try {
      conn = await ensureReady();
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: err.message }],
          structuredContent: { ok: false, errorCode: "SERVICE_UNAVAILABLE", message: err.message },
          isError: true
        }
      };
    }

    const items = [];
    const lines = [];
    let destinationID = "";
    let destinationName = destination;
    let resolvedFormat = format;
    let succeededCount = 0;
    let failedCount = 0;

    for (const rawPath of paths) {
      const expanded = rawPath.startsWith("~/") ? path.join(os.homedir(), rawPath.slice(2)) : rawPath;
      const absPath = path.resolve(expanded);
      const filename = path.basename(absPath);

      const blocked = sensitivePathReason(absPath);
      if (blocked) {
        failedCount++;
        items.push({ input: rawPath, filename, status: "failed", errorCode: "SENSITIVE_PATH_BLOCKED", errorMessage: blocked });
        lines.push(`${filename}: FAILED (SENSITIVE_PATH_BLOCKED) ${blocked}`);
        continue;
      }

      let realPath;
      let fileSize;
      try {
        realPath = fs.realpathSync(absPath);
        const realBlocked = sensitivePathReason(realPath);
        if (realBlocked) {
          failedCount++;
          items.push({ input: rawPath, filename, status: "failed", errorCode: "SENSITIVE_PATH_BLOCKED", errorMessage: realBlocked });
          lines.push(`${filename}: FAILED (SENSITIVE_PATH_BLOCKED) ${realBlocked}`);
          continue;
        }
        const stat = fs.statSync(realPath);
        if (!stat.isFile()) {
          throw new Error("Path is not a regular file.");
        }
        fs.accessSync(realPath, fs.constants.R_OK);
        fileSize = stat.size;
      } catch (err) {
        failedCount++;
        items.push({ input: rawPath, filename, status: "failed", errorCode: "FILE_ERROR", errorMessage: err.message });
        lines.push(`${filename}: FAILED ${err.message}`);
        continue;
      }

      const headers = {
        Authorization: `Bearer ${conn.token}`,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(fileSize),
        "X-UPic-Client": "upic-mcp-npm",
        "X-UPic-Filename": encodeURIComponent(filename),
        "X-UPic-Source-Path": encodeURIComponent(absPath),
        "X-UPic-Format": format
      };
      if (destination) headers["X-UPic-Destination"] = encodeURIComponent(destination);
      if (template) headers["X-UPic-Template"] = encodeURIComponent(template);

      const fileStream = fileSize > 0 ? fs.createReadStream(realPath) : null;
      try {
        const res = await fetchImpl(`${conn.baseURL}/v1/upload`, {
          method: "POST",
          headers,
          body: fileStream ? Readable.toWeb(fileStream) : new Uint8Array(0),
          ...(fileStream ? { duplex: "half" } : {})
        });
        const envelope = await res.json().catch(() => ({}));
        const result = envelope.result || {};
        if (res.ok && Array.isArray(result.items) && result.items.length > 0) {
          const item = result.items[0];
          if (result.destinationID) destinationID = result.destinationID;
          if (result.destinationName) destinationName = result.destinationName;
          if (result.linkFormat) resolvedFormat = result.linkFormat;
          items.push(item);
          if (item.status === "succeeded") {
            succeededCount++;
            lines.push(`${filename}: ${item.formattedLink || item.url || ""}`);
          } else {
            failedCount++;
            lines.push(`${filename}: FAILED ${item.errorMessage || "Upload failed"}`);
          }
        } else {
          failedCount++;
          const errCode = result.errorCode || "UPLOAD_FAILED";
          const msg = result.message || envelope.summary || `HTTP ${res.status}`;
          items.push({ input: rawPath, filename, status: "failed", errorCode: errCode, errorMessage: msg });
          lines.push(`${filename}: FAILED (${errCode}) ${msg}`);
        }
      } catch (err) {
        failedCount++;
        items.push({ input: rawPath, filename, status: "failed", errorCode: "UPLOAD_FAILED", errorMessage: err.message });
        lines.push(`${filename}: FAILED ${err.message}`);
      } finally {
        if (fileStream && !fileStream.destroyed) {
          fileStream.destroy();
        }
      }
    }

    let copiedToClipboard = false;
    if (copy && process.platform === "darwin") {
      const links = items.filter((i) => i.status === "succeeded").map((i) => i.formattedLink || i.url).filter(Boolean);
      if (links.length > 0) {
        const pb = spawnSync("/usr/bin/pbcopy", [], { input: links.join("\n"), encoding: "utf8" });
        copiedToClipboard = pb.status === 0;
      }
    }

    return {
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          destinationID,
          destinationName,
          linkFormat: resolvedFormat,
          copiedToClipboard,
          succeededCount,
          failedCount,
          items
        },
        isError: succeededCount === 0 && failedCount > 0
      }
    };
  }

  async function handleLine(line) {
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      return { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: invalid JSON" } };
    }

    const method = parsed.method || "";
    if (method.startsWith("notifications/")) {
      try {
        const conn = await ensureReady();
        await fetchImpl(`${conn.baseURL}/mcp`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${conn.token}`,
            "Content-Type": "application/json",
            "X-UPic-Client": "upic-mcp-npm"
          },
          body: line
        });
      } catch {
        // notifications must never emit errors on stdout
      }
      return null;
    }

    if (method === "tools/call" && parsed.params?.name === "upload_files") {
      return await handleBridgedUploadFiles(parsed.id ?? null, parsed.params.arguments || {});
    }

    try {
      const conn = await ensureReady();
      const res = await fetchImpl(`${conn.baseURL}/mcp`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${conn.token}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "X-UPic-Client": "upic-mcp-npm"
        },
        body: line
      });
      if (res.status === 202) return null;
      const text = await res.text();
      if (!text.trim()) return null;
      if (res.ok) return JSON.parse(text);
      return {
        jsonrpc: "2.0",
        id: parsed.id ?? null,
        error: { code: -32000, message: `uPic returned HTTP ${res.status}: ${text}` }
      };
    } catch (err) {
      if (parsed.id === undefined) return null;
      return {
        jsonrpc: "2.0",
        id: parsed.id,
        error: { code: -32000, message: err.message }
      };
    }
  }

  function start() {
    return new Promise((resolve) => {
      const rl = readline.createInterface({ input, crlfDelay: Infinity });
      let chain = Promise.resolve();
      rl.on("line", (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        chain = chain
          .then(() => handleLine(trimmed))
          .then((response) => {
            if (response !== null) {
              output.write(JSON.stringify(response) + "\n");
            }
          })
          .catch(() => {});
      });
      rl.on("close", () => {
        chain.finally(() => resolve());
      });
    });
  }

  return { handleLine, start };
}
