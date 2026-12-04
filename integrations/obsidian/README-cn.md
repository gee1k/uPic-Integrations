# uPic Obsidian 官方插件

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

**[uPic](https://upic.svend.cc)** 的官方 Obsidian 桌面端插件（macOS）。

## 核心功能

- **开箱自动检测**：自动识别 `/Applications/uPic.app/Contents/Resources/upic-upload.sh` 与 **通过 uPic 上传** / **Upload with uPic** 快捷指令状态，设置页内置 **「一键添加快捷指令」** 与 **「测试上传」**。
- **粘贴 / 拖入自动上传**：在笔记中粘贴剪贴板截图或拖入本地图片，自动交给 uPic 上传并替换为云端链接（可选支持拖入 PDF 等非图片文件）。
- **批量上传本地图片**：命令面板一键上传当前笔记中所有本地图片，同时支持标准 Markdown（`![](path)`）与 Obsidian 双链语法（`![[img.png|320]]`，自动保留图片尺寸），自动跳过代码块与行内代码。
- **转存网络图片**：命令面板一键把当前笔记中的外链图片转存至你自己的图床，支持配置忽略域名（如跳过你自己的 CDN 域名）。
- **右键菜单**：在文件列表中右键任意文件「通过 uPic 上传并复制链接」，或在编辑器中右键单张本地图片即时上传替换。
- **按笔记库指定图床**：在设置中为不同笔记库填写不同快捷指令名称，轻松区分博客、工作与个人图床。

## 使用前提

- macOS 上已安装 **uPic 2.0+**（位于 `/Applications/uPic.app`）。
- 已通过 **uPic → 设置 → 集成**（或本插件设置页内的「一键添加快捷指令」）添加预置快捷指令。

## 安装方式

### 从 GitHub Release 安装

1. 前往 [Releases](https://github.com/gee1k/uPic-Integrations/releases) 下载最新的 `uPic-obsidian.zip`。
2. 解压至你的笔记库插件目录：`<你的笔记库>/.obsidian/plugins/upic/`（确保目录内直接包含 `manifest.json`、`main.js`、`styles.css`）。
3. 打开 **Obsidian → 设置 → 第三方插件**，刷新列表并启用 **uPic**。
4. 进入 **设置 → uPic** 点击 **「测试上传」** 确认畅通。

### 从源码构建

```sh
cd integrations/obsidian
npm install
npm test
npm run build
```

将生成的 `manifest.json`、`main.js`、`styles.css` 复制到 `<你的笔记库>/.obsidian/plugins/upic/` 即可。
