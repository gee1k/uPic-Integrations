import { execFile } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const DEFAULT_UPIC_APP_PATH = "/Applications/uPic.app";
export const DEFAULT_SCRIPT_PATH = "/Applications/uPic.app/Contents/Resources/upic-upload.sh";
export const DEFAULT_SHORTCUT_CANDIDATES = ["Upload with uPic", "通过 uPic 上传"] as const;

export interface UPicUploadOptions {
  scriptPath?: string;
  shortcutName?: string;
  batch?: boolean;
}

export interface UPicEnvironmentStatus {
  isMacOS: boolean;
  scriptPath: string;
  scriptExists: boolean;
  expectedShortcut: string;
  installedShortcut: string | null;
  shortcutExists: boolean;
  bundledShortcutPath: string | null;
}

const SAFE_PATH = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin";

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

export function buildUploadCommandArgs(
  scriptPath: string,
  filePaths: string[],
  options: { shortcutName?: string; batch?: boolean } = {}
): string[] {
  const args: string[] = [scriptPath];
  const shortcut = options.shortcutName?.trim();
  if (shortcut) {
    args.push("-s", shortcut);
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
  options: { scriptPath?: string; shortcutName?: string; isChinese?: boolean } = {}
): Promise<UPicEnvironmentStatus> {
  const isMacOS = process.platform === "darwin";
  const scriptPath = resolveScriptPath(options.scriptPath);
  const scriptExists = isMacOS && fs.existsSync(scriptPath);
  const customShortcut = options.shortcutName?.trim() || "";
  const isChinese = options.isChinese ?? false;
  const expectedShortcut = customShortcut || (isChinese ? "通过 uPic 上传" : "Upload with uPic");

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

  return {
    isMacOS,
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

  const scriptPath = resolveScriptPath(options.scriptPath);
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Upload helper not found at ${scriptPath}.`);
  }

  const args = buildUploadCommandArgs(scriptPath, filePaths, {
    shortcutName: options.shortcutName,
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
