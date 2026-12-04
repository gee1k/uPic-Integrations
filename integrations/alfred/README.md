# uPic for Alfred

<p align="center">
  <strong>English</strong> · <a href="README-cn.md">简体中文</a>
</p>

Official Alfred 5+ (including Alfred 6) workflow for **[uPic](https://upic.svend.cc)** on macOS.

## Usage

Upload clipboard images, files, or URLs via the `upicc` keyword. Capture a screenshot and upload via the `upics` keyword. Re-host a public HTTP/HTTPS URL via the `upicu` keyword.

Upload one or more selected files in Finder via the Universal Action **Upload with uPic**. Uploaded links are copied to your clipboard automatically.

All keywords (`upicc`, `upics`, `upicu`) and optional Apple Shortcut overrides can be customized in **Configure Workflow…**.

## Setup

- Install **uPic 2.0+** in `/Applications/uPic.app`.
- For local file uploads (**Upload with uPic** Universal Action), add the bundled Shortcut via **uPic → Settings → Integrations**.

## Installation

- **Alfred Gallery** (Recommended once listed): Install **uPic** directly from [alfred.app](https://alfred.app/).
- **Manual Install**: Download `uPic.alfredworkflow` from [GitHub Releases](https://github.com/gee1k/uPic-Integrations/releases) and double-click to import into Alfred.

## Build from Source

```sh
python3 integrations/alfred/build.py
python3 -m unittest integrations/alfred/test_workflow.py
```
