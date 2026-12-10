---
name: upic
description: Upload local images, generated diagrams/SVG/PNG assets, or remote URLs to the user's configured cloud storage via uPic, search upload history to reuse existing links, and format Markdown/HTML links without touching storage credentials.
---

# uPic Media & File Publishing Skill

Use uPic whenever the user wants to upload images or files to their own cloud storage (S3 / R2 / OSS / COS / Qiniu / GitHub / WebDAV / Imgur / Lsky / S.EE / Custom HTTP), replace local Markdown image paths with hosted URLs, re-host external images, or find previously uploaded links.

## Core Principles

1. **Never ask for or inspect cloud storage credentials.** All provider keys, compression rules, WebP/AVIF conversion, EXIF stripping, naming rules, and CDN suffixes are handled natively inside uPic.
2. **Check before re-uploading when appropriate.** When editing an existing article, call `search_history` (or `upic history --query <name> --json`) first if an asset may already have been uploaded.
3. **Preserve user Markdown semantics.** When replacing local image paths in Markdown, request `link_format: "url"` so you can preserve the author's original `![alt text](...)` and titles verbatim.
4. **Handle partial batch failures gracefully.** `upload_files` and `upload_remote_url` return per-item results in input order. Always apply succeeded links and report only the failed item(s) for retry.
5. **Never upload secrets.** Do not attempt to upload `.env`, SSH keys, certificates, or keychains.

## Using via MCP (Preferred when connected)

- Inspect available targets: `list_destinations`
- Check readiness / Pro status / default destination: `get_status`
- Upload local files: `upload_files({ paths: [...], destination?: "...", link_format: "url" })`
- Upload AI-generated SVG/PNG/text without touching disk permissions: `upload_content({ filename: "diagram.svg", content_text: "<svg...>" })` or `content_base64`
- Re-host external links: `upload_remote_url({ urls: [...], destination?: "...", link_format: "url" })`
- Search history (including iPhone/iPad uploads synced via iCloud): `search_history({ query: "...", file_type: "images" })`
- Migrate an old record to another destination: `reupload_record({ record_id: "...", destination: "..." })`

## Using via `upic` CLI (Zero-overhead fallback for coding agents)

```bash
# Inspect status & destinations
upic status --json
upic destinations --json

# Upload one or more local files (streams directly to uPic, works in any folder)
upic upload ./assets/shot1.png ./assets/shot2.png --target "Blog R2" --format url --json

# Re-host remote image URLs
upic rehost "https://example.com/pic.png" --format markdown --json

# Search history for reusable links
upic history --query "diagram" --type images --limit 10 --json
```
