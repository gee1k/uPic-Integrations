# uPic Obsidian 官方插件

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

**[uPic](https://upic.svend.cc)** 的官方 Obsidian 桌面端插件（macOS），支持粘贴、拖入及批量上传笔记图片到你的自有云存储。

> **开发与贡献说明**：本插件源码、单测与 Pull Request 统一维护于主仓库 **[gee1k/uPic-Integrations/integrations/obsidian](https://github.com/gee1k/uPic-Integrations/tree/main/integrations/obsidian)**；[gee1k/obsidian-upic](https://github.com/gee1k/obsidian-upic) 为专供 Obsidian 社区插件市场与 BRAT 的官方分发镜像仓。

## 核心功能

- **优先本地服务直连**：在 **uPic → 设置 → 集成 → AI 与 CLI** 开启本地服务后，自动通过 `127.0.0.1` 本地服务（或 `upic` 命令行）高速上传，无需配置快捷指令，并支持直接按名称指定上传目标。
- **开箱自动检测与快捷指令回退**：未开启本地服务时，自动检测 `/Applications/uPic.app/Contents/Resources/upic-upload.sh` 与 **通过 uPic 上传** / **Upload with uPic** 快捷指令状态，设置页内置 **“一键添加快捷指令”** 与 **“测试上传”**。
- **粘贴 / 拖入自动上传**：在笔记中粘贴剪贴板截图或拖入本地图片，自动交给 uPic 上传并替换为云端链接（可选支持拖入 PDF 等非图片文件）。
- **批量上传本地图片**：命令面板一键上传当前笔记中所有本地图片，同时支持标准 Markdown（`![](path)`）与 Obsidian 双链语法（`![[img.png|320]]`，自动保留图片尺寸），自动跳过代码块与行内代码。
- **转存网络图片**：命令面板一键把当前笔记中的外链图片转存至你的上传目标，支持配置忽略域名（如跳过你自己的 CDN 域名）。
- **右键菜单**：在文件列表中右键任意文件“通过 uPic 上传并复制链接”，或在编辑器中右键单张本地图片即时上传替换。
- **按笔记库指定上传目标**：在设置中为不同笔记库填写目标名称（CLI / 本地服务），或通过“指定快捷指令覆盖”强制当前笔记库走专用 Apple 快捷指令。

## 使用前提

- macOS 上已安装 **uPic 2.0+**（位于 `/Applications/uPic.app`）。
- 满足以下任一条件即可：
  - **推荐**：在 **uPic → 设置 → 集成 → AI 与 CLI** 开启 **本地服务**；
  - 或在 **uPic → 设置 → 集成 → 系统自动化**（或本插件设置页内）点击 **“一键添加快捷指令”**。

## 安装方式

### 方式一：Obsidian 社区插件市场（推荐）

1. 打开 **Obsidian → 设置 → 第三方插件 → 社区插件市场 → 浏览**。
2. 搜索 **`uPic`**，点击 **安装** 并 **启用**。
3. 进入 **设置 → uPic** 点击 **“测试上传”** 验证畅通。

### 方式二：通过 BRAT 抢先安装

1. 在 Obsidian 中安装社区插件 **BRAT**。
2. 点击 **Add Beta plugin**，输入 `gee1k/obsidian-upic`。
3. 在 **第三方插件** 中启用 **uPic**。

### 方式三：手动下载安装

1. 前往 [Releases](https://github.com/gee1k/obsidian-upic/releases/latest) 下载 `manifest.json`、`main.js`、`styles.css`。
2. 放入 `<你的笔记库>/.obsidian/plugins/upic/` 目录中。
3. 在 Obsidian 第三方插件页刷新并启用 **uPic**。

## 相关仓库

- Obsidian 官方插件分发仓：[gee1k/obsidian-upic](https://github.com/gee1k/obsidian-upic)
- uPic 全生态集成主仓库（CLI / MCP / Obsidian / Raycast / Alfred）：[gee1k/uPic-Integrations](https://github.com/gee1k/uPic-Integrations)

## 开源协议

[MIT](LICENSE)
