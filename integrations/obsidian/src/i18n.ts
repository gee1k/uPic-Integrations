import { getLanguage } from "obsidian";

export interface UPicStrings {
  settingsTitle: string;
  envHeading: string;
  envMacOSOnly: string;
  envCLIReady: (path: string) => string;
  envLocalServiceReady: string;
  envLocalServiceOptionalHint: string;
  envScriptReady: (path: string) => string;
  envScriptMissing: (path: string) => string;
  envShortcutReady: (name: string) => string;
  envShortcutMissing: (name: string) => string;
  envShortcutOptional: string;
  btnAddShortcut: string;
  btnRecheck: string;
  btnTestUpload: string;
  btnTesting: string;
  envActionsTitle: string;
  envActionsDesc: string;
  noticeShortcutOpened: string;
  noticeShortcutNotFound: string;
  noticeTestSuccess: (url: string) => string;
  noticeTestFailed: (reason: string) => string;
  behaviorHeading: string;
  settingUploadOnPaste: string;
  settingUploadOnPasteDesc: string;
  settingUploadOnDrop: string;
  settingUploadOnDropDesc: string;
  settingUploadNonImageFiles: string;
  settingUploadNonImageFilesDesc: string;
  settingDeleteLocal: string;
  settingDeleteLocalDesc: string;
  settingUseFilenameAsAlt: string;
  settingUseFilenameAsAltDesc: string;
  advancedHeading: string;
  settingDestinationName: string;
  settingDestinationNameDesc: string;
  settingDestinationNamePlaceholder: string;
  settingShortcutName: string;
  settingShortcutNameDesc: string;
  settingShortcutNamePlaceholder: string;
  settingIgnoredDomains: string;
  settingIgnoredDomainsDesc: string;
  settingIgnoredDomainsPlaceholder: string;
  settingScriptPath: string;
  settingScriptPathDesc: string;
  settingScriptPathPlaceholder: string;
  cmdUploadLocalImages: string;
  cmdRehostRemoteImages: string;
  menuUploadFileAndCopy: string;
  menuUploadImageHere: string;
  noticeMacOSOnly: string;
  noticeUploadingSingle: (name: string) => string;
  noticeUploadingMany: (count: number) => string;
  noticeUploadedCopied: (url: string) => string;
  noticeNoLocalImages: string;
  noticeNoRemoteImages: string;
  noticeLocalImagesDone: (uploaded: number, skipped: number) => string;
  noticeRemoteImagesDone: (uploaded: number, failed: number) => string;
  noticeUploadFailed: (reason: string) => string;
  placeholderUploading: (name: string) => string;
}

const ZH_STRINGS: UPicStrings = {
  settingsTitle: "uPic 图片上传",
  envHeading: "环境状态",
  envMacOSOnly: "uPic 插件需要 macOS 环境（当前系统不受支持）。",
  envCLIReady: (path) => `已优先启用 upic CLI：${path}`,
  envLocalServiceReady: "已直连 uPic 本地服务（高速通道，无需快捷指令）",
  envLocalServiceOptionalHint: "未启用 uPic 本地服务；可在 uPic → 设置 → 集成 中开启，或使用下方 Apple 快捷指令。",
  envScriptReady: (path) => `已检测到上传脚本：${path}`,
  envScriptMissing: (path) => `未找到上传脚本（${path}），请先安装 uPic 2.0 或在下方指定脚本路径。`,
  envShortcutReady: (name) => `已检测到快捷指令：“${name}”`,
  envShortcutMissing: (name) => `未找到快捷指令“${name}”，请在 uPic → 设置 → 集成 开启本地服务，或点击下方一键添加快捷指令。`,
  envShortcutOptional: "Apple 快捷指令为可选备用方式（当前已使用 CLI / 本地服务）。",
  btnAddShortcut: "一键添加快捷指令",
  btnRecheck: "刷新检测",
  btnTestUpload: "测试上传",
  btnTesting: "上传测试中…",
  envActionsTitle: "配置与验证",
  envActionsDesc: "安装预置快捷指令或测试图片上传是否畅通。",
  noticeShortcutOpened: "已在“快捷指令”中打开，请点击“添加快捷指令”完成安装。",
  noticeShortcutNotFound: "未在 uPic.app 中找到内置快捷指令，请打开 uPic → 设置 → 集成 添加。",
  noticeTestSuccess: (url) => `uPic 测试上传成功：${url}`,
  noticeTestFailed: (reason) => `测试上传失败：${reason}`,
  behaviorHeading: "上传行为",
  settingUploadOnPaste: "粘贴图片时自动上传",
  settingUploadOnPasteDesc: "在笔记中粘贴剪贴板图片时，自动通过 uPic 上传并替换为云端链接。",
  settingUploadOnDrop: "拖入图片时自动上传",
  settingUploadOnDropDesc: "将本地图片拖入编辑器时，自动通过 uPic 上传并插入云端链接。",
  settingUploadNonImageFiles: "拖入非图片文件时也自动上传",
  settingUploadNonImageFilesDesc: "开启后，将 PDF、压缩包等其他文件拖入编辑器时也会通过 uPic 上传并插入链接。",
  settingDeleteLocal: "批量上传本地图片后删除原文件",
  settingDeleteLocalDesc: "运行“上传当前笔记中的所有本地图片”成功后，将已上传的本地图片移至废纸篓。",
  settingUseFilenameAsAlt: "使用文件名作为图片说明文字",
  settingUseFilenameAsAltDesc: "开启后插入 ![文件名](链接)，关闭时插入简洁的 ![](链接)。",
  advancedHeading: "高级与当前库配置",
  settingDestinationName: "指定上传目标（CLI / 本地服务）",
  settingDestinationNameDesc: "留空时使用 uPic 默认上传目标。开启 uPic 本地服务后可直接填写目标名称（例如“博客 R2”），若填写了下方“指定快捷指令覆盖”则会忽略此项。",
  settingDestinationNamePlaceholder: "留空则使用 uPic 默认目标",
  settingShortcutName: "指定快捷指令覆盖（可选）",
  settingShortcutNameDesc: "填写后会强制通过该 Apple 快捷指令上传，并跳过 CLI / 本地服务及上方目标名称；留空则优先使用 CLI / 本地服务（未开启时自动回退至“通过 uPic 上传”或“Upload with uPic”）。",
  settingShortcutNamePlaceholder: "留空则优先使用 CLI / 本地服务",
  settingIgnoredDomains: "转存网络图片时忽略的域名",
  settingIgnoredDomainsDesc: "每行或用逗号分隔一个域名（例如 r2.svend.cc），运行“转存当前笔记中的网络图片”时会跳过这些域名。",
  settingIgnoredDomainsPlaceholder: "r2.svend.cc\ncdn.example.com",
  settingScriptPath: "自定义上传脚本路径",
  settingScriptPathDesc: "留空时默认使用 /Applications/uPic.app/Contents/Resources/upic-upload.sh。",
  settingScriptPathPlaceholder: "/Applications/uPic.app/Contents/Resources/upic-upload.sh",
  cmdUploadLocalImages: "上传当前笔记中的所有本地图片",
  cmdRehostRemoteImages: "转存当前笔记中的网络图片",
  menuUploadFileAndCopy: "通过 uPic 上传并复制链接",
  menuUploadImageHere: "通过 uPic 上传此图片",
  noticeMacOSOnly: "uPic 插件目前仅支持 macOS 桌面端。",
  noticeUploadingSingle: (name) => `正在通过 uPic 上传 ${name}…`,
  noticeUploadingMany: (count) => `正在通过 uPic 上传 ${count} 个文件…`,
  noticeUploadedCopied: (url) => `已上传并复制链接：${url}`,
  noticeNoLocalImages: "当前笔记中没有可上传的本地图片。",
  noticeNoRemoteImages: "当前笔记中没有需要转存的网络图片。",
  noticeLocalImagesDone: (uploaded, skipped) =>
    skipped > 0
      ? `已上传 ${uploaded} 张本地图片，跳过 ${skipped} 项未找到或上传失败的图片。`
      : `已上传并替换 ${uploaded} 张本地图片。`,
  noticeRemoteImagesDone: (uploaded, failed) =>
    failed > 0
      ? `已转存 ${uploaded} 张网络图片，${failed} 张下载或上传失败。`
      : `已转存并替换 ${uploaded} 张网络图片。`,
  noticeUploadFailed: (reason) => `uPic 上传失败：${reason}`,
  placeholderUploading: (name) => `正在上传 ${name}…`,
};

const EN_STRINGS: UPicStrings = {
  settingsTitle: "uPic",
  envHeading: "Environment",
  envMacOSOnly: "The uPic plugin requires macOS (unsupported on this platform).",
  envCLIReady: (path) => `Using upic CLI: ${path}`,
  envLocalServiceReady: "Connected directly to uPic Local Service (fast path, no Shortcut required)",
  envLocalServiceOptionalHint: "uPic Local Service is off. Enable it in uPic → Settings → Integrations, or use the optional Apple Shortcut below.",
  envScriptReady: (path) => `Upload helper ready: ${path}`,
  envScriptMissing: (path) => `Upload helper not found (${path}). Install uPic 2.0 or set a custom script path below.`,
  envShortcutReady: (name) => `Apple Shortcut ready: “${name}”`,
  envShortcutMissing: (name) => `Apple Shortcut “${name}” not found. Enable Local Service in uPic → Settings → Integrations, or click Add shortcut below.`,
  envShortcutOptional: "Apple Shortcut is optional (currently using CLI / Local Service).",
  btnAddShortcut: "Add shortcut",
  btnRecheck: "Recheck",
  btnTestUpload: "Test upload",
  btnTesting: "Testing…",
  envActionsTitle: "Setup and verification",
  envActionsDesc: "Install the bundled Apple Shortcut or verify image uploads.",
  noticeShortcutOpened: "Opened in Shortcuts. Click “Add Shortcut” to finish setup.",
  noticeShortcutNotFound: "Bundled shortcut not found in uPic.app. Open uPic → Settings → Integrations to add it.",
  noticeTestSuccess: (url) => `uPic test upload succeeded: ${url}`,
  noticeTestFailed: (reason) => `Test upload failed: ${reason}`,
  behaviorHeading: "Upload behavior",
  settingUploadOnPaste: "Auto-upload pasted images",
  settingUploadOnPasteDesc: "Upload clipboard images through uPic automatically when pasting into a note.",
  settingUploadOnDrop: "Auto-upload dropped images",
  settingUploadOnDropDesc: "Upload local image files through uPic automatically when dragging them into the editor.",
  settingUploadNonImageFiles: "Auto-upload dropped non-image files",
  settingUploadNonImageFilesDesc: "Also upload PDFs, archives, and other files through uPic when dropped into the editor.",
  settingDeleteLocal: "Move local images to Trash after batch upload",
  settingDeleteLocalDesc: "After running “Upload all local images in current note”, move uploaded local attachments to Trash.",
  settingUseFilenameAsAlt: "Use filename as image alt text",
  settingUseFilenameAsAltDesc: "Insert ![filename](url) when enabled, or clean ![](url) when disabled.",
  advancedHeading: "Advanced",
  settingDestinationName: "Destination name (CLI / Local Service)",
  settingDestinationNameDesc: "Leave empty to use uPic’s default destination. Enter any destination name directly (for example “Blog R2”); ignored when Apple Shortcut override is set.",
  settingDestinationNamePlaceholder: "Use uPic default destination",
  settingShortcutName: "Apple Shortcut override (optional)",
  settingShortcutNameDesc: "When set, uploads run through this Apple Shortcut instead of CLI / Local Service and ignore Destination name. Leave empty to use CLI / Local Service (with automatic fallback to “Upload with uPic” / “通过 uPic 上传” when Local Service is off).",
  settingShortcutNamePlaceholder: "Leave empty for CLI / Local Service",
  settingIgnoredDomains: "Ignored domains when re-hosting remote images",
  settingIgnoredDomainsDesc: "One domain per line or comma-separated (for example r2.svend.cc). Matching URLs are skipped during remote image re-hosting.",
  settingIgnoredDomainsPlaceholder: "r2.svend.cc\ncdn.example.com",
  settingScriptPath: "Custom upload script path",
  settingScriptPathDesc: "Leave empty to use /Applications/uPic.app/Contents/Resources/upic-upload.sh.",
  settingScriptPathPlaceholder: "/Applications/uPic.app/Contents/Resources/upic-upload.sh",
  cmdUploadLocalImages: "Upload all local images in current note",
  cmdRehostRemoteImages: "Re-host remote images in current note",
  menuUploadFileAndCopy: "Upload with uPic (copy URL)",
  menuUploadImageHere: "Upload image with uPic",
  noticeMacOSOnly: "The uPic plugin is only supported on macOS.",
  noticeUploadingSingle: (name) => `Uploading ${name} with uPic…`,
  noticeUploadingMany: (count) =>
    count === 1 ? "Uploading 1 file with uPic…" : `Uploading ${count} files with uPic…`,
  noticeUploadedCopied: (url) => `Uploaded and copied: ${url}`,
  noticeNoLocalImages: "No local images found in the current note.",
  noticeNoRemoteImages: "No remote images to re-host in the current note.",
  noticeLocalImagesDone: (uploaded, skipped) => {
    const noun = uploaded === 1 ? "local image" : "local images";
    return skipped > 0
      ? `Uploaded ${uploaded} ${noun} (${skipped} skipped).`
      : `Uploaded and replaced ${uploaded} ${noun}.`;
  },
  noticeRemoteImagesDone: (uploaded, failed) => {
    const noun = uploaded === 1 ? "remote image" : "remote images";
    return failed > 0
      ? `Re-hosted ${uploaded} ${noun} (${failed} failed).`
      : `Re-hosted and replaced ${uploaded} ${noun}.`;
  },
  noticeUploadFailed: (reason) => `uPic upload failed: ${reason}`,
  placeholderUploading: (name) => `Uploading ${name}…`,
};

export function isChineseLocale(): boolean {
  try {
    return getLanguage().toLowerCase().startsWith("zh");
  } catch {
    return false;
  }
}

export function t(): UPicStrings {
  return isChineseLocale() ? ZH_STRINGS : EN_STRINGS;
}
