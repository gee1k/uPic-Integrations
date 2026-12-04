# uPic for Alfred

<p align="center">
  <strong>English</strong> · <a href="README-cn.md">简体中文</a>
</p>

Official Alfred 5+ (including Alfred 6) workflow for **[uPic](https://upic.svend.cc)** on macOS.

## Included Triggers

| Trigger | Action |
| --- | --- |
| Keyword `uc` | Upload current clipboard image, file, or URL through uPic |
| Keyword `us` | Trigger your configured uPic screenshot capture & upload |
| Keyword `uu <url>` | Re-host a public `http(s)://` URL to your default uPic destination |
| File Action **Upload with uPic** | Upload one or more selected files in Finder/Alfred, copy URLs to clipboard, and post a notification |

## Installation

1. Download `uPic.alfredworkflow` from [Releases](https://github.com/gee1k/uPic-Integrations/releases).
2. Double-click `uPic.alfredworkflow` to import into Alfred.
3. For local file uploads (**Upload with uPic** File Action), add the bundled Shortcut in **uPic → Settings → Integrations**.
4. Optional: Open the workflow's **Configure Workflow…** panel in Alfred to pin a custom Apple Shortcut name.

## Build from Source

```sh
python3 integrations/alfred/build.py
python3 -m unittest integrations/alfred/test_workflow.py
```
