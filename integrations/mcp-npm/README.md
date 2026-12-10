# `@upic/mcp`

Zero-dependency `upic` CLI and `STDIO` MCP bridge for **uPic** on macOS.

## Install Globally (provides both `upic` CLI and `upic-mcp`)

```bash
npm install -g @upic/mcp
```

Enable **uPic → Settings → Integrations → AI & CLI → Local Service**, then use directly from Terminal, Obsidian, Raycast, Alfred, Typora, or AI clients:

```bash
upic upload ./shot.png --format markdown
upic destinations --json
upic mcp
```

## Zero-Install MCP via `npx` (Claude Code / Codex / Cursor / Claude Desktop)

```json
{
  "mcpServers": {
    "upic": {
      "command": "npx",
      "args": ["-y", "@upic/mcp"]
    }
  }
}
```

`@upic/mcp` automatically discovers uPic’s local loopback port and token, silently launches uPic in background mode when needed, forwards all MCP tools/resources/prompts, and streams local files for `upload_files` with per-file error recovery and sensitive-file protection.

## License

[MIT](../../LICENSE)
