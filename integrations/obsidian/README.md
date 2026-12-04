# uPic for Obsidian

<p align="center">
  <strong>English</strong> · <a href="README-cn.md">简体中文</a>
</p>

Official Obsidian desktop plugin for **[uPic](https://upic.svend.cc)** on macOS.

## Features

- **Zero-config detection**: Automatically locates `/Applications/uPic.app/Contents/Resources/upic-upload.sh` and checks whether the **Upload with uPic** / **通过 uPic 上传** Apple Shortcut is installed, with one-click **Add Shortcut** and **Test Upload** buttons inside Obsidian Settings.
- **Auto-upload on paste & drop**: Paste clipboard screenshots or drag local images directly into a note to upload via uPic and replace with cloud URLs.
- **Batch upload local images**: Convert all local Markdown (`![](path)`) and Wiki-link (`![[image.png|320]]`) images in the active note to cloud links while preserving Obsidian image sizing and ignoring code blocks.
- **Re-host remote images**: Download and re-upload external image URLs in the active note to your own storage, with a configurable ignored-domains list.
- **Context menus**: Right-click any file in Obsidian's File Explorer to upload & copy its URL, or right-click a local image link in the editor to upload it in place.
- **Per-vault destination override**: Point each Obsidian vault at a dedicated Apple Shortcut if you use different buckets for work vs. personal notes.

## Requirements

- macOS with **uPic 2.0+** installed in `/Applications/uPic.app`.
- The bundled **Upload with uPic** (or **通过 uPic 上传**) Shortcut added via **uPic → Settings → Integrations** (or directly from this plugin's settings tab).

## Installation

### Manual Install (GitHub Release)

1. Download `uPic-obsidian.zip` from the latest [Releases](https://github.com/gee1k/uPic-Integrations/releases).
2. Unzip it into `<YourVault>/.obsidian/plugins/upic/` (containing `manifest.json`, `main.js`, and `styles.css`).
3. Open **Obsidian → Settings → Community plugins**, reload plugins, and enable **uPic**.
4. Open **Settings → uPic** and click **Test Upload** to verify.

### Build from Source

```sh
cd integrations/obsidian
npm install
npm test
npm run build
```

Copy `manifest.json`, `main.js`, and `styles.css` into `<YourVault>/.obsidian/plugins/upic/`.
