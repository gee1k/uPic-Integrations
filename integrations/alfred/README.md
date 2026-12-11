# uPic for Alfred

<p align="center">
  <strong>English</strong> · <a href="README-cn.md">简体中文</a>
</p>

Official Alfred 5+ (including Alfred 6) workflow for **[uPic](https://upic.svend.cc)** on macOS.

## Usage

Upload clipboard images, files, or URLs via the `upicc` keyword. Capture a screenshot and upload via the `upics` keyword. Re-host a public HTTP/HTTPS URL via the `upicu` keyword.

Upload one or more selected files in Finder via the Universal Action **Upload with uPic**. Uploaded links are copied to your clipboard automatically.

All keywords (`upicc`, `upics`, `upicu`), optional destination targeting (`UPIC_DESTINATION`), and optional Apple Shortcut override (`UPIC_SHORTCUT_NAME`, which forces file uploads through that Shortcut instead of CLI / Local Service) can be customized in **Configure Workflow…**.

## Setup

- Install **uPic 2.0+** in `/Applications/uPic.app`.
- **Recommended**: Enable **Local Service** in **uPic → Settings → Integrations → AI & CLI** for direct uploads and destination targeting (`UPIC_DESTINATION`) with no Apple Shortcut required.
- **Optional fallback**: When Local Service is off, add the bundled Shortcut via **uPic → Settings → Integrations → System Automation**.

## Installation

1. Download `uPic.alfredworkflow` from [GitHub Releases](https://github.com/gee1k/uPic-Integrations/releases).
2. Double-click `uPic.alfredworkflow` to import into Alfred.

## Build from Source

```sh
python3 integrations/alfred/build.py
python3 -m unittest integrations/alfred/test_workflow.py
```
