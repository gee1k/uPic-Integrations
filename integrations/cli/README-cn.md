# upic 伴侣 CLI 与 STDIO MCP 桥接器

面向 **uPic 2.x** 的原生 macOS 命令行工具与 `STDIO` MCP 桥接器。

- **零密钥、零绕过**：所有云存储凭据、图片压缩转码、去位置信息、命名规则、iCloud 历史同步与 Pro 权益校验均留在 `uPic.app` 主应用内。
- **自动发现与静默唤醒**：自动读取 uPic 的本机连接配置（`~/Library/Group Containers/group.svend.uPic/Automation/connection.json`），主应用未运行时自动后台静默唤醒。
- **任意工作目录直传**：在调用端读取本地文件并流式发送给 `uPic.app`，同时内置敏感凭据文件保护。
- **标准 `STDIO` MCP 桥接（`upic mcp`）**：一键兼容 Claude Code、Codex、Cursor、Claude Desktop 等支持 `STDIO` 的客户端，并自动逐文件流式处理 `upload_files`（部分失败保留成功链接）。

## 快速开始

1. 在 **uPic → 设置 → 集成 → AI 与 CLI** 中开启 **“启用本地服务”**。
2. 安装 `upic`：

```bash
# Homebrew（推荐，原生二进制，无需 Node.js）
brew install gee1k/tap/upic

# 或通过 npm 安装
npm install -g @upic/mcp
```

如需从源码本地编译：

```bash
swift build -c release
cp .build/release/upic /usr/local/bin/upic
```

3. 常用命令：

```bash
upic status --json
upic destinations --json
upic upload ./shot1.png ./shot2.png --target "博客 R2" --format markdown --json
upic rehost "https://example.com/pic.png" --format url --json
upic history --query "架构图" --type images --limit 10 --json
upic mcp
```
