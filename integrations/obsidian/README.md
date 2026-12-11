# uPic for Obsidian

<p align="center">
  <strong>English</strong> · <a href="README-cn.md">简体中文</a>
</p>

Official Obsidian desktop plugin for **[uPic](https://upic.svend.cc)** on macOS. Upload pasted, dropped, or local note images directly to your own cloud storage through uPic.

> **Source & Contributions**: Source code, unit tests, and pull requests are maintained in the main monorepo **[gee1k/uPic-Integrations/integrations/obsidian](https://github.com/gee1k/uPic-Integrations/tree/main/integrations/obsidian)**. [gee1k/obsidian-upic](https://github.com/gee1k/obsidian-upic) is the official distribution repository for Obsidian Community Plugins and BRAT.

## Features

- **Fast Local Service direct uploads**: When **Local Service** is enabled in **uPic → Settings → Integrations → AI & CLI**, uploads stream directly over `127.0.0.1` (or via the `upic` CLI) with destination targeting by name and no Shortcuts setup required.
- **Zero-config Shortcuts fallback**: When Local Service is off, automatically detects `/Applications/uPic.app/Contents/Resources/upic-upload.sh` and the **Upload with uPic** / **通过 uPic 上传** Apple Shortcut, with one-click **Add shortcut** and **Test upload** buttons in settings.
- **Auto-upload on paste & drop**: Paste clipboard screenshots or drag local images directly into a note to upload via uPic and replace with cloud URLs.
- **Batch upload local images**: Convert all local Markdown (`![](path)`) and Wiki-link (`![[image.png|320]]`) images in the active note to cloud URLs while preserving Obsidian image sizing and ignoring code blocks.
- **Re-host remote images**: Download and re-upload external image URLs in the active note to your own storage, with a configurable ignored-domains list.
- **Context menus**: Right-click any file in File Explorer to upload and copy its URL, or right-click a local image link in the editor to upload it in place.
- **Per-vault destination override**: Target a specific uPic destination by name (with CLI / Local Service), or set **Apple Shortcut override** to force uploads through a dedicated Shortcut for that vault.

## Requirements

- macOS with **uPic 2.0+** installed in `/Applications/uPic.app`.
- Either:
  - **Recommended**: Enable **Local Service** in **uPic → Settings → Integrations → AI & CLI**; or
  - Add the bundled **Upload with uPic** (or **通过 uPic 上传**) Shortcut via **uPic → Settings → Integrations → System Automation** (or directly from this plugin’s settings tab).

## Installation

### Option 1: Obsidian Community Plugins (Recommended)

1. Open **Obsidian → Settings → Community plugins → Browse**.
2. Search for **uPic**, then click **Install** and **Enable**.
3. Open **Settings → uPic** and click **Test upload** to verify.

### Option 2: BRAT (Beta / Early Access)

1. Install the **BRAT** community plugin in Obsidian.
2. Click **Add Beta plugin** and enter `gee1k/obsidian-upic`.
3. Enable **uPic** under **Community plugins**.

### Option 3: Manual Install

1. Download `manifest.json`, `main.js`, and `styles.css` from the latest [GitHub Release](https://github.com/gee1k/obsidian-upic/releases/latest).
2. Place them in `<YourVault>/.obsidian/plugins/upic/`.
3. Reload **Community plugins** in Obsidian and enable **uPic**.

## Source & Ecosystem

- Official Obsidian release repository: [gee1k/obsidian-upic](https://github.com/gee1k/obsidian-upic)
- Monorepo for all uPic integrations (CLI, MCP, Obsidian, Raycast, Alfred): [gee1k/uPic-Integrations](https://github.com/gee1k/uPic-Integrations)

## License

[MIT](LICENSE)
