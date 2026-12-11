import { execFile } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const DEFAULT_UPIC_APP_PATH = "/Applications/uPic.app";
export const DEFAULT_SCRIPT_PATH = "/Applications/uPic.app/Contents/Resources/upic-upload.sh";
export const DEFAULT_SHORTCUT_CANDIDATES = ["Upload with uPic", "通过 uPic 上传"] as const;
export const DEFAULT_CONFIG_CONNECTION_PATH = path.join(os.homedir(), ".config/upic/connection.json");
export const DEFAULT_CONNECTION_PATH = path.join(
  os.homedir(),
  "Library/Group Containers/group.svend.uPic/Automation/connection.json"
);

export type UPicTransportMode = "cli" | "local-service" | "shortcuts" | "none";

export interface UPicUploadOptions {
  scriptPath?: string;
  shortcutName?: string;
  destinationName?: string;
  batch?: boolean;
  connectionFilePath?: string;
  cliPath?: string | null;
}

export interface UPicLocalServiceInfo {
  enabled: boolean;
  host: string;
  port: number;
  token: string;
}

export interface UPicEnvironmentStatus {
  isMacOS: boolean;
  cliPath: string | null;
  localServiceEnabled: boolean;
  localServiceReady: boolean;
  preferredTransport: UPicTransportMode;
  scriptPath: string;
  scriptExists: boolean;
  expectedShortcut: string;
  installedShortcut: string | null;
  shortcutExists: boolean;
  bundledShortcutPath: string | null;
}

const SAFE_PATH = [
  "/opt/homebrew/bin",
  "/usr/local/bin",
  path.join(os.homedir(), ".npm-global/bin"),
  path.join(os.homedir(), ".volta/bin"),
  path.join(os.homedir(), ".local/bin"),
  "/usr/bin",
  "/bin",
  "/usr/sbin",
  "/sbin",
].join(":");

function execEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: process.env.PATH ? `${process.env.PATH}:${SAFE_PATH}` : SAFE_PATH,
  };
}

export function resolveScriptPath(customPath?: string): string {
  const trimmed = customPath?.trim();
  if (trimmed) {
    if (trimmed.startsWith("~/")) {
      return path.join(os.homedir(), trimmed.slice(2));
    }
    return trimmed;
  }
  return DEFAULT_SCRIPT_PATH;
}

export function resolveUPicCLIPath(override?: string | null): string | null {
  if (override !== undefined) {
    if (!override) return null;
    return fs.existsSync(override) ? override : null;
  }
  const pathDirs = (execEnv().PATH || "").split(":").filter(Boolean);
  for (const dir of pathDirs) {
    const candidate = path.join(dir, "upic");
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // continue searching
    }
  }
  return null;
}

export function readLocalServiceDescriptor(
  connectionFilePath?: string
): UPicLocalServiceInfo | null {
  const candidates = connectionFilePath
    ? [connectionFilePath]
    : [DEFAULT_CONFIG_CONNECTION_PATH, DEFAULT_CONNECTION_PATH];
  for (const candidate of candidates) {
    try {
      const raw = fs.readFileSync(candidate, "utf8");
      const parsed = JSON.parse(raw) as Partial<UPicLocalServiceInfo>;
      if (typeof parsed.enabled !== "boolean") continue;
      if (!parsed.enabled || !parsed.token || !parsed.port) {
        return {
          enabled: false,
          host: parsed.host || "127.0.0.1",
          port: Number(parsed.port || 0),
          token: "",
        };
      }
      return {
        enabled: true,
        host: parsed.host || "127.0.0.1",
        port: Number(parsed.port),
        token: parsed.token,
      };
    } catch {
      continue;
    }
  }
  return null;
}

export function checkLocalServiceHealth(info: UPicLocalServiceInfo): Promise<boolean> {
  if (!info.enabled || !info.port || !info.token) return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    const req = http.request(
      {
        hostname: info.host || "127.0.0.1",
        port: info.port,
        path: "/v1/health",
        method: "GET",
        timeout: 1200,
      },
      (res) => {
        res.on("error", () => finish(false));
        res.resume();
        finish(res.statusCode === 200);
      }
    );
    req.on("error", () => finish(false));
    req.on("timeout", () => {
      req.destroy();
      finish(false);
    });
    req.end();
  });
}

export function buildCLICommandArgs(
  filePaths: string[],
  options: { destinationName?: string } = {}
): string[] {
  const args = ["upload", "--format", "url"];
  const dest = options.destinationName?.trim();
  if (dest) {
    args.push("--target", dest);
  }
  args.push("--", ...filePaths);
  return args;
}

export function buildUploadCommandArgs(
  scriptPath: string,
  filePaths: string[],
  options: { shortcutName?: string; destinationName?: string; batch?: boolean } = {}
): string[] {
  const args: string[] = [scriptPath];
  const shortcut = options.shortcutName?.trim();
  if (shortcut) {
    args.push("-s", shortcut);
  }
  const dest = options.destinationName?.trim();
  if (dest && !shortcut) {
    args.push("-t", dest);
  }
  if (options.batch && filePaths.length > 1) {
    args.push("--batch");
  }
  args.push("--", ...filePaths);
  return args;
}

export function parseUploadedURLs(stdout: string): string[] {
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^https?:\/\/\S+$/i.test(line));
}

export function resolveBundledShortcutPath(isChinese: boolean): string | null {
  const names = isChinese
    ? ["通过 uPic 上传.shortcut", "Upload with uPic.shortcut"]
    : ["Upload with uPic.shortcut", "通过 uPic 上传.shortcut"];
  for (const name of names) {
    const candidate = path.join(DEFAULT_UPIC_APP_PATH, "Contents", "Resources", name);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export async function listInstalledShortcuts(): Promise<string[]> {
  if (process.platform !== "darwin") return [];
  try {
    const { stdout } = await execFileAsync("/usr/bin/shortcuts", ["list"], {
      env: execEnv(),
      timeout: 10_000,
    });
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  } catch {
    return [];
  }
}

export async function detectUPicEnvironment(
  options: {
    scriptPath?: string;
    shortcutName?: string;
    isChinese?: boolean;
    connectionFilePath?: string;
    cliPath?: string | null;
  } = {}
): Promise<UPicEnvironmentStatus> {
  const isMacOS = process.platform === "darwin";
  const scriptPath = resolveScriptPath(options.scriptPath);
  const scriptExists = isMacOS && fs.existsSync(scriptPath);
  const customShortcut = options.shortcutName?.trim() || "";
  const isChinese = options.isChinese ?? false;
  const expectedShortcut = customShortcut || (isChinese ? "通过 uPic 上传" : "Upload with uPic");

  const cliPath = isMacOS ? resolveUPicCLIPath(options.cliPath) : null;
  const descriptor = isMacOS ? readLocalServiceDescriptor(options.connectionFilePath) : null;
  const localServiceEnabled = descriptor?.enabled === true;
  const localServiceReady = descriptor ? await checkLocalServiceHealth(descriptor) : false;

  let installedShortcut: string | null = null;
  if (isMacOS) {
    const installed = await listInstalledShortcuts();
    if (customShortcut) {
      if (installed.includes(customShortcut)) {
        installedShortcut = customShortcut;
      }
    } else {
      for (const candidate of DEFAULT_SHORTCUT_CANDIDATES) {
        if (installed.includes(candidate)) {
          installedShortcut = candidate;
          break;
        }
      }
    }
  }

  let preferredTransport: UPicTransportMode = "none";
  if (customShortcut) {
    preferredTransport = scriptExists && installedShortcut ? "shortcuts" : "none";
  } else if (cliPath && localServiceEnabled) {
    preferredTransport = "cli";
  } else if (localServiceReady) {
    preferredTransport = "local-service";
  } else if (scriptExists && installedShortcut) {
    preferredTransport = "shortcuts";
  }

  return {
    isMacOS,
    cliPath,
    localServiceEnabled,
    localServiceReady,
    preferredTransport,
    scriptPath,
    scriptExists,
    expectedShortcut,
    installedShortcut,
    shortcutExists: installedShortcut !== null,
    bundledShortcutPath: isMacOS ? resolveBundledShortcutPath(isChinese) : null,
  };
}

export async function openBundledShortcut(isChinese: boolean): Promise<boolean> {
  if (process.platform !== "darwin") return false;
  const shortcutPath = resolveBundledShortcutPath(isChinese);
  if (!shortcutPath) return false;
  await execFileAsync("/usr/bin/open", [shortcutPath], {
    env: execEnv(),
    timeout: 10_000,
  });
  return true;
}

async function uploadSingleFileViaLocalService(
  filePath: string,
  service: UPicLocalServiceInfo,
  destinationName?: string
): Promise<string> {
  const stat = await fs.promises.stat(filePath);
  if (!stat.isFile()) {
    throw new Error(`Not a regular file: ${filePath}`);
  }
  const filename = path.basename(filePath);
  const headers: Record<string, string | number> = {
    Authorization: `Bearer ${service.token}`,
    "Content-Type": "application/octet-stream",
    "Content-Length": stat.size,
    "X-UPic-Client": "obsidian-upic",
    "X-UPic-Filename": encodeURIComponent(filename),
    "X-UPic-Source-Path": encodeURIComponent(filePath),
    "X-UPic-Format": "url",
  };
  const dest = destinationName?.trim();
  if (dest) {
    headers["X-UPic-Destination"] = encodeURIComponent(dest);
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let fileStream: fs.ReadStream | null = null;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      fileStream?.destroy();
      reject(err);
    };
    const succeed = (url: string) => {
      if (settled) return;
      settled = true;
      resolve(url);
    };

    const req = http.request(
      {
        hostname: service.host || "127.0.0.1",
        port: service.port,
        path: "/v1/upload",
        method: "POST",
        headers,
        timeout: 120_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("error", (err) => fail(err));
        res.on("aborted", () => {
          fail(new Error("uPic local service interrupted the upload response."));
        });
        res.on("close", () => {
          if (!settled && !res.complete) {
            fail(new Error("uPic local service closed the connection before completing the response."));
          }
        });
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          try {
            const envelope = JSON.parse(text) as {
              ok?: boolean;
              summary?: string;
              result?: {
                message?: string;
                items?: Array<{ status?: string; url?: string; formattedLink?: string; errorMessage?: string }>;
              };
            };
            const first = envelope.result?.items?.[0];
            if (res.statusCode === 200 && first?.status === "succeeded" && (first.url || first.formattedLink)) {
              succeed(first.url || first.formattedLink || "");
              return;
            }
            fail(
              new Error(
                first?.errorMessage ||
                  envelope.result?.message ||
                  envelope.summary ||
                  `uPic local service returned HTTP ${res.statusCode}`
              )
            );
          } catch {
            fail(new Error(text || `uPic local service returned HTTP ${res.statusCode}`));
          }
        });
      }
    );
    req.on("error", (err) => fail(err));
    req.on("timeout", () => {
      const timeoutErr = new Error("uPic local service upload timed out.");
      req.destroy(timeoutErr);
      fail(timeoutErr);
    });

    fileStream = fs.createReadStream(filePath);
    fileStream.on("error", (err) => {
      req.destroy(err);
      fail(err);
    });
    fileStream.pipe(req);
  });
}

export async function uploadFilesWithUPic(
  filePaths: string[],
  options: UPicUploadOptions = {}
): Promise<string[]> {
  if (process.platform !== "darwin") {
    throw new Error("uPic requires macOS.");
  }
  if (filePaths.length === 0) {
    return [];
  }

  const customShortcut = options.shortcutName?.trim() || "";

  // Priority 1 & 2 (when user did not explicitly pin a legacy Apple Shortcut):
  // Prefer installed `upic` CLI (Homebrew or npm) or direct uPic Local Service.
  if (!customShortcut) {
    const descriptor = readLocalServiceDescriptor(options.connectionFilePath);
    const cliPath = resolveUPicCLIPath(options.cliPath);

    if (cliPath && descriptor?.enabled) {
      const args = buildCLICommandArgs(filePaths, { destinationName: options.destinationName });
      try {
        const { stdout, stderr } = await execFileAsync(cliPath, args, {
          env: execEnv(),
          timeout: 120_000,
          maxBuffer: 4 * 1024 * 1024,
        });
        const urls = parseUploadedURLs(stdout);
        if (urls.length === filePaths.length) {
          return urls;
        }
        throw new Error(stderr.trim() || stdout.trim() || "upic CLI returned no URL.");
      } catch (err: unknown) {
        if (err && typeof err === "object" && "stderr" in err) {
          const stderrText = String((err as { stderr?: unknown }).stderr || "").trim();
          if (stderrText) throw new Error(stderrText);
        }
        throw err instanceof Error ? err : new Error(String(err));
      }
    }

    if (descriptor?.enabled && (await checkLocalServiceHealth(descriptor))) {
      const urls: string[] = [];
      for (const filePath of filePaths) {
        urls.push(await uploadSingleFileViaLocalService(filePath, descriptor, options.destinationName));
      }
      return urls;
    }
  }

  // Fallback: bundled upic-upload.sh + Apple Shortcuts
  const scriptPath = resolveScriptPath(options.scriptPath);
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Upload helper not found at ${scriptPath}.`);
  }

  const args = buildUploadCommandArgs(scriptPath, filePaths, {
    shortcutName: options.shortcutName,
    destinationName: options.destinationName,
    batch: options.batch,
  });

  try {
    const { stdout, stderr } = await execFileAsync("/bin/bash", args, {
      env: execEnv(),
      timeout: 120_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    const urls = parseUploadedURLs(stdout);
    if (urls.length !== filePaths.length) {
      const detail = stderr.trim() || stdout.trim() || "No URL returned.";
      throw new Error(detail);
    }
    return urls;
  } catch (err: unknown) {
    if (err && typeof err === "object" && "stderr" in err) {
      const stderrText = String((err as { stderr?: unknown }).stderr || "").trim();
      if (stderrText) {
        throw new Error(stderrText);
      }
    }
    throw err instanceof Error ? err : new Error(String(err));
  }
}

export function sanitizeFilename(name: string, fallbackExt = "png"): string {
  const base = Array.from(path.basename(name))
    .map((ch) => (ch.charCodeAt(0) < 0x20 || /[\\/:*?"<>|]/.test(ch) ? "_" : ch))
    .join("")
    .trim();
  if (!base || base === "." || base === "..") {
    return `upic-${Date.now()}.${fallbackExt}`;
  }
  return base;
}

export async function uploadBufferWithUPic(
  data: Uint8Array,
  filename: string,
  options: UPicUploadOptions = {}
): Promise<string> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "obsidian-upic-"));
  try {
    fs.chmodSync(tempDir, 0o700);
    const filePath = path.join(tempDir, sanitizeFilename(filename));
    fs.writeFileSync(filePath, data);
    const urls = await uploadFilesWithUPic([filePath], options);
    if (urls.length === 0) {
      throw new Error("uPic returned no URL.");
    }
    return urls[0];
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

const TEST_PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

export async function runTestUpload(options: UPicUploadOptions = {}): Promise<string> {
  return uploadBufferWithUPic(TEST_PNG_1X1, "upic-obsidian-test.png", options);
}
