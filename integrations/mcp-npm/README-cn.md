# `@upic/mcp`

零第三方依赖的 macOS **uPic** 命令行（`upic` CLI）与 `STDIO` MCP 桥接包。

## 全局安装（同时提供 `upic` CLI 与 `upic-mcp`）

```bash
npm install -g @upic/mcp
```

在 **uPic → 设置 → 集成 → AI 与 CLI** 中开启 **“启用本地服务”** 后即可在终端及 Obsidian / Raycast / Alfred / Typora 中优先走 CLI 高速上传：

```bash
upic upload ./shot.png --format markdown
upic destinations --json
upic mcp
```

## 在 Claude Code / Codex / Cursor / Claude Desktop 中通过 `npx` 免安装接入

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

`@upic/mcp` 会自动读取 uPic 的本机回环端口与访问密钥，在主应用未运行时静默唤醒，转发所有 MCP 工具/资源/提示模板，并为 `upload_files` 提供任意目录流式上传、部分失败保护与敏感凭据文件拦截。

## 开源协议

[MIT](../../LICENSE)
