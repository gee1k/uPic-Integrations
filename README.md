# uPic Integrations

<p align="center">
  <strong>English</strong> · <a href="README-cn.md">简体中文</a>
</p>

Official ecosystem integrations and extensions for **[uPic](https://upic.svend.cc)** on macOS.

## Integrations

| Tool | Directory | Distribution | Description |
| --- | --- | --- | --- |
| **upic CLI & STDIO MCP** | [`integrations/cli`](integrations/cli/README.md) | `brew install gee1k/tap/upic` / [gee1k/homebrew-tap](https://github.com/gee1k/homebrew-tap) | Native Swift single-binary CLI and `STDIO` MCP bridge (`upic upload` / `rehost` / `history` / `destinations` / `mcp`) with automatic connection discovery, arbitrary-path streaming upload, and background auto-wake. |
| **`@upic/mcp`** | [`integrations/mcp-npm`](integrations/mcp-npm/README.md) | [npm `@upic/mcp`](https://www.npmjs.com/package/@upic/mcp) · `npx -y @upic/mcp` (`v2.1.2`) | Zero-dependency Node.js `upic` CLI and `STDIO` MCP bridge for zero-install `npx` or global install. |
| **Agent Skill** | [`integrations/skill/SKILL.md`](integrations/skill/SKILL.md) | Releases / uPic Settings export | Official uPic Agent Skill for Claude Code, OpenAI Codex, Cursor, and Skill-compatible AI agents. |
| **Obsidian** | [`integrations/obsidian`](integrations/obsidian) | [gee1k/obsidian-upic](https://github.com/gee1k/obsidian-upic) (`1.1.1`) | Desktop plugin: auto-upload pasted/dropped images, right-click upload, batch-upload local note images, re-host remote images; prefers Local Service direct upload and per-vault destination routing. |
| **Raycast** | [`integrations/raycast`](integrations/raycast) | [Raycast Store](https://www.raycast.com/Svend/upic) / GitHub Releases (`v1.1.0`) | Native extension with 5 commands: Upload Selected Files (Finder), Upload Files, Upload Clipboard, Screenshot & Upload, and Re-Host Image URL, with Local Service direct upload and destination routing. |
| **Alfred** | [`integrations/alfred`](integrations/alfred) | [GitHub Releases](https://github.com/gee1k/uPic-Integrations/releases) (`v1.1.1`) | Download and double-click `uPic.alfredworkflow` (Alfred 5 & 6) with configurable keywords (`upicc`, `upics`, `upicu`), multi-file **Upload with uPic** Universal Action, Local Service direct upload, and `UPIC_DESTINATION`. |

Download packaged artifacts from [GitHub Releases](https://github.com/gee1k/uPic-Integrations/releases).

## Related Repositories

- **[gee1k/uPic](https://github.com/gee1k/uPic)** — Native macOS, iOS, and iPadOS app
- **[gee1k/uPic-Plugins](https://github.com/gee1k/uPic-Plugins)** — Official & community storage provider plugins (`.upicplugin`)
- **[upic.svend.cc](https://upic.svend.cc/en/)** — Official website and support docs

## License

[MIT](LICENSE)
