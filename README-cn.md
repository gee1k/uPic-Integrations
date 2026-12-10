# uPic Integrations

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

**[uPic](https://upic.svend.cc)** 的官方生态集成与第三方应用扩展集合（macOS）。

## 集成列表

| 工具 | 目录 | 分发渠道 | 说明 |
| --- | --- | --- | --- |
| **upic CLI & STDIO MCP** | [`integrations/cli`](integrations/cli/README-cn.md) | `brew install gee1k/tap/upic` / [gee1k/homebrew-tap](https://github.com/gee1k/homebrew-tap) | 原生 Swift 命令行工具与标准 `STDIO` MCP 桥接器（`upic upload` / `rehost` / `history` / `destinations` / `mcp`），自动发现 uPic 本地服务、支持任意目录流式上传与后台静默唤醒。 |
| **`@upic/mcp`** | [`integrations/mcp-npm`](integrations/mcp-npm/README-cn.md) | [npm `@upic/mcp`](https://www.npmjs.com/package/@upic/mcp) · `npx -y @upic/mcp`（`v2.1.0`） | 零依赖 Node.js `upic` CLI 与 `STDIO` MCP 桥接包，免安装或全局安装均可直接接入。 |
| **Agent Skill** | [`integrations/skill/SKILL.md`](integrations/skill/SKILL.md) | 随 Releases / uPic 设置导出 | 面向 Claude Code、Codex、Cursor 等 AI Coding Agent 的官方 uPic 工作流指南。 |
| **Obsidian** | [`integrations/obsidian`](integrations/obsidian/README-cn.md) | [gee1k/obsidian-upic](https://github.com/gee1k/obsidian-upic)（`1.1.0`） | 官方桌面端插件：粘贴/拖入自动上传、右键上传、批量上传与转存网络图片；优先通过本地服务直连并支持按笔记库指定上传目标。 |
| **Raycast** | [`integrations/raycast`](integrations/raycast/README-cn.md) | [Raycast Store](https://www.raycast.com/Svend/upic) / GitHub Releases（`v1.1.0`） | 官方扩展，内置 5 项命令：访达选中文件、本地选图、剪贴板、截图与网络转存，支持本地服务直连与按名称指定上传目标。 |
| **Alfred** | [`integrations/alfred`](integrations/alfred/README-cn.md) | [GitHub Releases](https://github.com/gee1k/uPic-Integrations/releases)（`v1.1.0`） | 下载双击即装的 `uPic.alfredworkflow`（兼容 Alfred 5 / 6）：内置关键词 `upicc`、`upics`、`upicu` 与多文件 **Upload with uPic** 文件动作，支持本地服务直连与 `UPIC_DESTINATION`。 |

打包产物可直接前往 [GitHub Releases](https://github.com/gee1k/uPic-Integrations/releases) 下载。

## 相关仓库

- **[gee1k/uPic](https://github.com/gee1k/uPic)** — uPic 主应用（macOS / iOS / iPadOS）
- **[gee1k/uPic-Plugins](https://github.com/gee1k/uPic-Plugins)** — 官方与第三方图床插件（`.upicplugin`）
- **[upic.svend.cc](https://upic.svend.cc/)** — 官方网站与使用支持

## 开源协议

[MIT](LICENSE)
