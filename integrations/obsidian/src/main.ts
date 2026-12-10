import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  Editor,
  FileSystemAdapter,
  MarkdownFileInfo,
  MarkdownView,
  Notice,
  Plugin,
  TFile,
  requestUrl,
} from "obsidian";
import { t } from "./i18n";
import {
  applyReplacements,
  extractLocalImages,
  extractRemoteImages,
  formatMarkdownImage,
  formatMarkdownLink,
  isImagePath,
  parseDomainList,
  type LocalImageMatch,
  type TextReplacement,
} from "./markdown";
import { DEFAULT_SETTINGS, UPicSettingTab, type UPicPluginSettings } from "./settings";
import {
  sanitizeFilename,
  uploadBufferWithUPic,
  uploadFilesWithUPic,
} from "./uploader";

interface ElectronFile extends File {
  path?: string;
}

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "image/bmp": "bmp",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/tiff": "tiff",
};

function inferFilenameFromFile(file: File): string {
  const mimeExt = MIME_TO_EXT[file.type.toLowerCase()] || "png";
  const rawName = (file.name || "").trim();
  if (!rawName || rawName.toLowerCase() === "image.png") {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    return `paste-${stamp}.${mimeExt}`;
  }
  return rawName;
}

function isImageFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith("image/")) return true;
  return isImagePath(file.name);
}

function inferRemoteFilename(urlString: string, contentType?: string): string {
  const mimeKey = (contentType || "").split(";")[0].trim().toLowerCase();
  const mimeExt = MIME_TO_EXT[mimeKey];
  try {
    const parsed = new URL(urlString);
    const base = path.basename(parsed.pathname);
    if (base && base.includes(".")) {
      return sanitizeFilename(decodeURIComponent(base), mimeExt || "png");
    }
    const stem = base ? sanitizeFilename(decodeURIComponent(base)) : `remote-${Date.now()}`;
    return `${stem}.${mimeExt || "png"}`;
  } catch {
    return `remote-${Date.now()}.${mimeExt || "png"}`;
  }
}

export default class UPicPlugin extends Plugin {
  settings: UPicPluginSettings = { ...DEFAULT_SETTINGS };

  async onload(): Promise<void> {
    await this.loadSettings();

    this.addSettingTab(new UPicSettingTab(this.app, this));

    // 1. Paste image auto-upload
    this.registerEvent(
      this.app.workspace.on("editor-paste", (evt: ClipboardEvent, editor: Editor) => {
        if (!this.settings.uploadOnPaste || evt.defaultPrevented) return;
        const files = Array.from(evt.clipboardData?.files ?? []);
        if (files.length === 0) return;

        // Only intercept when every pasted file is an image (preserve normal text/HTML paste)
        if (!files.every((f) => isImageFile(f))) return;

        evt.preventDefault();
        void this.uploadDroppedOrPastedFiles(files, editor);
      })
    );

    // 2. Drag & drop auto-upload
    this.registerEvent(
      this.app.workspace.on("editor-drop", (evt: DragEvent, editor: Editor) => {
        if (!this.settings.uploadOnDrop || evt.defaultPrevented) return;
        const files = Array.from(evt.dataTransfer?.files ?? []);
        if (files.length === 0) return;

        const eligible = this.settings.uploadNonImageFiles
          ? files
          : files.filter((f) => isImageFile(f));
        if (eligible.length !== files.length) return;

        evt.preventDefault();
        void this.uploadDroppedOrPastedFiles(eligible, editor);
      })
    );

    // 3. File Explorer right-click menu
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (!(file instanceof TFile)) return;
        menu.addItem((item) => {
          item
            .setTitle(t().menuUploadFileAndCopy)
            .setIcon("upload-cloud")
            .onClick(() => {
              void this.uploadVaultFileAndCopy(file);
            });
        });
      })
    );

    // 4. Editor right-click menu on a local image link
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor: Editor, info: MarkdownView | MarkdownFileInfo) => {
        const sourceFile = info.file;
        if (!sourceFile) return;
        const cursor = editor.getCursor();
        const lineText = editor.getLine(cursor.line);
        const lineMatches = extractLocalImages(lineText);
        const matchAtCursor = lineMatches.find(
          (m) => cursor.ch >= m.start && cursor.ch <= m.end
        ) ?? (lineMatches.length === 1 ? lineMatches[0] : null);
        if (!matchAtCursor) return;

        menu.addItem((item) => {
          item
            .setTitle(t().menuUploadImageHere)
            .setIcon("upload-cloud")
            .onClick(() => {
              void this.uploadSingleLocalMatchOnLine(editor, sourceFile, cursor.line, matchAtCursor);
            });
        });
      })
    );

    // 5. Command: Upload all local images in active note
    this.addCommand({
      id: "upload-local-images",
      name: t().cmdUploadLocalImages,
      editorCallback: (editor: Editor, info: MarkdownView | MarkdownFileInfo) => {
        const sourceFile = info.file;
        if (!sourceFile) return;
        void this.uploadAllLocalImages(editor, sourceFile);
      },
    });

    // 6. Command: Re-host remote images in active note
    this.addCommand({
      id: "rehost-remote-images",
      name: t().cmdRehostRemoteImages,
      editorCallback: (editor: Editor) => {
        void this.rehostAllRemoteImages(editor);
      },
    });
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<UPicPluginSettings> | null;
    this.settings = { ...DEFAULT_SETTINGS, ...(loaded ?? {}) };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private get uploadOptions() {
    return {
      scriptPath: this.settings.scriptPath,
      shortcutName: this.settings.shortcutName,
      destinationName: this.settings.destinationName,
    };
  }

  private resolveAbsolutePath(tfile: TFile): string | null {
    const adapter = this.app.vault.adapter;
    if (adapter instanceof FileSystemAdapter) {
      return adapter.getFullPath(tfile.path);
    }
    return null;
  }

  private resolveLocalTarget(match: LocalImageMatch, sourcePath: string): {
    absolutePath: string;
    vaultFile: TFile | null;
  } | null {
    // 1. Try Obsidian's metadataCache resolution (handles wiki-links, attachment folders, relative paths)
    const linked = this.app.metadataCache.getFirstLinkpathDest(match.target, sourcePath);
    if (linked instanceof TFile) {
      const fullPath = this.resolveAbsolutePath(linked);
      if (fullPath && fs.existsSync(fullPath)) {
        return { absolutePath: fullPath, vaultFile: linked };
      }
    }

    // 2. Fallback: direct filesystem resolution relative to active note or absolute path
    const adapter = this.app.vault.adapter;
    if (adapter instanceof FileSystemAdapter) {
      const candidate = path.isAbsolute(match.target)
        ? match.target
        : path.resolve(path.dirname(adapter.getFullPath(sourcePath)), match.target);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return { absolutePath: candidate, vaultFile: null };
      }
    }

    return null;
  }

  private replacePlaceholder(editor: Editor, placeholder: string, replacement: string): void {
    const content = editor.getValue();
    const index = content.indexOf(placeholder);
    if (index === -1) {
      if (replacement) {
        editor.replaceSelection(replacement);
      }
      return;
    }
    const from = editor.offsetToPos(index);
    const to = editor.offsetToPos(index + placeholder.length);
    editor.replaceRange(replacement, from, to);
  }

  private async uploadDroppedOrPastedFiles(files: File[], editor: Editor): Promise<void> {
    const strings = t();
    if (process.platform !== "darwin") {
      new Notice(strings.noticeMacOSOnly);
      return;
    }

    const token = Math.random().toString(36).slice(2, 8);
    const label = files.length === 1 ? inferFilenameFromFile(files[0]) : `${files.length} files`;
    const placeholder = `![${strings.placeholderUploading(label)}](#upic-${token})`;
    editor.replaceSelection(placeholder);

    const notice = new Notice(
      files.length === 1 ? strings.noticeUploadingSingle(label) : strings.noticeUploadingMany(files.length),
      0
    );

    try {
      const outputs: string[] = [];
      for (const rawFile of files) {
        const ef = rawFile as ElectronFile;
        const filename = inferFilenameFromFile(rawFile);
        let url: string;
        if (ef.path && fs.existsSync(ef.path) && fs.statSync(ef.path).isFile()) {
          const urls = await uploadFilesWithUPic([ef.path], this.uploadOptions);
          url = urls[0];
        } else {
          const buffer = new Uint8Array(await rawFile.arrayBuffer());
          url = await uploadBufferWithUPic(buffer, filename, this.uploadOptions);
        }

        const alt = this.settings.useFilenameAsAlt ? path.parse(filename).name : "";
        outputs.push(
          isImageFile(rawFile) ? formatMarkdownImage(alt, url) : formatMarkdownLink(filename, url)
        );
      }

      this.replacePlaceholder(editor, placeholder, outputs.join("\n"));
    } catch (err) {
      this.replacePlaceholder(editor, placeholder, "");
      const message = err instanceof Error ? err.message : String(err);
      new Notice(strings.noticeUploadFailed(message), 8000);
    } finally {
      notice.hide();
    }
  }

  private async uploadVaultFileAndCopy(file: TFile): Promise<void> {
    const strings = t();
    if (process.platform !== "darwin") {
      new Notice(strings.noticeMacOSOnly);
      return;
    }

    const fullPath = this.resolveAbsolutePath(file);
    if (!fullPath) return;

    const notice = new Notice(strings.noticeUploadingSingle(file.name), 0);
    try {
      const [url] = await uploadFilesWithUPic([fullPath], this.uploadOptions);
      await navigator.clipboard.writeText(url);
      new Notice(strings.noticeUploadedCopied(url), 5000);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      new Notice(strings.noticeUploadFailed(message), 8000);
    } finally {
      notice.hide();
    }
  }

  private async uploadSingleLocalMatchOnLine(
    editor: Editor,
    sourceFile: TFile,
    lineNumber: number,
    match: LocalImageMatch
  ): Promise<void> {
    const strings = t();
    if (process.platform !== "darwin") {
      new Notice(strings.noticeMacOSOnly);
      return;
    }
    const resolved = this.resolveLocalTarget(match, sourceFile.path);
    if (!resolved) {
      new Notice(strings.noticeUploadFailed(`File not found: ${match.target}`), 6000);
      return;
    }

    const notice = new Notice(strings.noticeUploadingSingle(path.basename(resolved.absolutePath)), 0);
    try {
      const [url] = await uploadFilesWithUPic([resolved.absolutePath], this.uploadOptions);
      const currentLine = editor.getLine(lineNumber);
      const idx = currentLine.indexOf(match.raw);
      if (idx !== -1) {
        const alt = match.alt || (this.settings.useFilenameAsAlt ? path.parse(resolved.absolutePath).name : "");
        const replacement = formatMarkdownImage(alt, url, match.aliasOrSize);
        editor.replaceRange(
          replacement,
          { line: lineNumber, ch: idx },
          { line: lineNumber, ch: idx + match.raw.length }
        );
      }
      if (this.settings.deleteLocalAfterUpload && resolved.vaultFile) {
        await this.app.fileManager.trashFile(resolved.vaultFile);
      }
      new Notice(strings.noticeLocalImagesDone(1, 0), 4000);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      new Notice(strings.noticeUploadFailed(message), 8000);
    } finally {
      notice.hide();
    }
  }

  private async uploadAllLocalImages(editor: Editor, sourceFile: TFile): Promise<void> {
    const strings = t();
    if (process.platform !== "darwin") {
      new Notice(strings.noticeMacOSOnly);
      return;
    }

    const content = editor.getValue();
    const matches = extractLocalImages(content);
    if (matches.length === 0) {
      new Notice(strings.noticeNoLocalImages);
      return;
    }

    const resolvedItems = matches.map((match) => ({
      match,
      resolved: this.resolveLocalTarget(match, sourceFile.path),
    }));

    const uniquePaths = Array.from(
      new Set(
        resolvedItems
          .map((item) => item.resolved?.absolutePath)
          .filter((p): p is string => Boolean(p))
      )
    );

    if (uniquePaths.length === 0) {
      new Notice(strings.noticeNoLocalImages);
      return;
    }

    const notice = new Notice(strings.noticeUploadingMany(uniquePaths.length), 0);
    const uploadedByPath = new Map<string, string>();
    let failedCount = resolvedItems.filter((item) => !item.resolved).length;

    try {
      for (const filePath of uniquePaths) {
        try {
          const [url] = await uploadFilesWithUPic([filePath], this.uploadOptions);
          uploadedByPath.set(filePath, url);
        } catch {
          failedCount += 1;
        }
      }

      const replacements: TextReplacement[] = [];
      const filesToTrash = new Map<string, TFile>();
      let replacedCount = 0;

      for (const { match, resolved } of resolvedItems) {
        if (!resolved) continue;
        const url = uploadedByPath.get(resolved.absolutePath);
        if (!url) continue;

        const alt = match.alt || (this.settings.useFilenameAsAlt ? path.parse(resolved.absolutePath).name : "");
        replacements.push({
          start: match.start,
          end: match.end,
          replacement: formatMarkdownImage(alt, url, match.aliasOrSize),
        });
        replacedCount += 1;
        if (resolved.vaultFile) {
          filesToTrash.set(resolved.vaultFile.path, resolved.vaultFile);
        }
      }

      if (replacements.length > 0 && editor.getValue() === content) {
        editor.setValue(applyReplacements(content, replacements));
      } else if (replacements.length > 0) {
        // Fallback if editor text changed slightly during upload: replace by raw occurrence safely
        let updated = editor.getValue();
        for (const item of replacements) {
          const originalRaw = content.slice(item.start, item.end);
          const pos = updated.indexOf(originalRaw);
          if (pos !== -1) {
            updated = updated.slice(0, pos) + item.replacement + updated.slice(pos + originalRaw.length);
          }
        }
        editor.setValue(updated);
      }

      if (this.settings.deleteLocalAfterUpload) {
        for (const vaultFile of filesToTrash.values()) {
          await this.app.fileManager.trashFile(vaultFile);
        }
      }

      new Notice(strings.noticeLocalImagesDone(replacedCount, failedCount), 5000);
    } finally {
      notice.hide();
    }
  }

  private async rehostAllRemoteImages(editor: Editor): Promise<void> {
    const strings = t();
    if (process.platform !== "darwin") {
      new Notice(strings.noticeMacOSOnly);
      return;
    }

    const content = editor.getValue();
    const ignored = parseDomainList(this.settings.ignoredDomains);
    const matches = extractRemoteImages(content, ignored);
    if (matches.length === 0) {
      new Notice(strings.noticeNoRemoteImages);
      return;
    }

    const uniqueUrls = Array.from(new Set(matches.map((m) => m.url)));
    const notice = new Notice(strings.noticeUploadingMany(uniqueUrls.length), 0);
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "obsidian-upic-remote-"));
    const uploadedByUrl = new Map<string, string>();
    let failedCount = 0;

    try {
      fs.chmodSync(tempDir, 0o700);
      for (const remoteUrl of uniqueUrls) {
        try {
          const response = await requestUrl({ url: remoteUrl, method: "GET" });
          const contentType = response.headers["content-type"] || response.headers["Content-Type"];
          const filename = inferRemoteFilename(remoteUrl, contentType);
          const localPath = path.join(tempDir, `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${filename}`);
          fs.writeFileSync(localPath, Buffer.from(response.arrayBuffer));
          const [uploaded] = await uploadFilesWithUPic([localPath], this.uploadOptions);
          uploadedByUrl.set(remoteUrl, uploaded);
        } catch {
          failedCount += 1;
        }
      }

      const replacements: TextReplacement[] = [];
      let replacedCount = 0;
      for (const match of matches) {
        const uploaded = uploadedByUrl.get(match.url);
        if (!uploaded) continue;
        replacements.push({
          start: match.start,
          end: match.end,
          replacement: formatMarkdownImage(match.alt, uploaded),
        });
        replacedCount += 1;
      }

      if (replacements.length > 0 && editor.getValue() === content) {
        editor.setValue(applyReplacements(content, replacements));
      } else if (replacements.length > 0) {
        let updated = editor.getValue();
        for (const item of replacements) {
          const originalRaw = content.slice(item.start, item.end);
          const pos = updated.indexOf(originalRaw);
          if (pos !== -1) {
            updated = updated.slice(0, pos) + item.replacement + updated.slice(pos + originalRaw.length);
          }
        }
        editor.setValue(updated);
      }

      new Notice(strings.noticeRemoteImagesDone(replacedCount, failedCount), 5000);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
      notice.hide();
    }
  }
}
