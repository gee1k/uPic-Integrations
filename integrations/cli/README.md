# upic CLI & STDIO MCP Bridge

Native macOS companion CLI and `STDIO` MCP bridge for **uPic 2.x**.

- **Zero storage secrets stored in CLI**: All provider credentials, image compression/WebP/AVIF conversion, EXIF stripping, naming rules, iCloud sync, and Pro entitlements remain inside `uPic.app`.
- **Auto-discovery & auto-wake**: Automatically discovers uPic’s live loopback connection descriptor (`~/Library/Group Containers/group.svend.uPic/Automation/connection.json`) and silently launches `uPic.app` in background mode if closed.
- **Any-folder uploads**: Reads local files in your shell/agent process and streams bytes directly to `uPic.app` while enforcing a built-in sensitive credential blocklist.
- **Full `STDIO` MCP bridge (`upic mcp`)**: Drop-in support for Claude Code, Codex, Cursor, Claude Desktop, and any `STDIO` MCP client, transparently streaming `upload_files` with per-file partial-failure recovery.

## Quick Start

1. Open **uPic → Settings → Integrations → AI & CLI** and enable **Local Service**.
2. Install `upic`:

```bash
# Homebrew (recommended, native binary, no Node.js required)
brew install gee1k/tap/upic

# Or install via npm
npm install -g @upic/mcp
```

To build from source locally:

```bash
swift build -c release
cp .build/release/upic /usr/local/bin/upic
```

3. Use directly from terminal or AI coding agents:

```bash
upic status --json
upic destinations --json
upic upload ./shot1.png ./shot2.png --target "Blog R2" --format markdown --json
upic rehost "https://example.com/pic.png" --format url --json
upic history --query "diagram" --type images --limit 10 --json
upic mcp
```
