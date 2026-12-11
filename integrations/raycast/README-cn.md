# uPic Raycast 官方扩展

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

**[uPic](https://upic.svend.cc)** 的官方 Raycast 扩展（macOS）。

## 内置命令

| 命令 | 说明 |
| --- | --- |
| **Upload Selected Files** | 一键上传当前访达（Finder）中选中的一个或多个文件，并将返回的链接复制到剪贴板。 |
| **Upload Files** | 弹出文件选择器上传本机文件，支持临时切换链接格式（`URL` / `Markdown`）、按名称指定上传目标或通过快捷指令覆盖上传通道。 |
| **Upload Clipboard** | 后台静默触发 `upic://upload-clipboard` 上传剪贴板内容。 |
| **Screenshot & Upload** | 自动收起 Raycast 并触发 `upic://screenshot` 调用你在 uPic 中配置的截图方式。 |
| **Re-Host Image URL** | 自动读取剪贴板中的 HTTP/HTTPS 链接，可选按名称指定上传目标并触发 `upic://upload-url` 转存。 |

## 使用前提

- macOS 上已安装 **uPic 2.0+**（位于 `/Applications/uPic.app`）。
- **推荐**：在 **uPic → 设置 → 集成 → AI 与 CLI** 开启 **“启用本地服务”**，开启后直接上传本地文件并支持按名称指定上传目标，无需安装快捷指令。
- **可选回退 / 覆盖**：未开启本地服务时，在 **uPic → 设置 → 集成 → 系统自动化** 点击 **“一键添加快捷指令”**；若在偏好设置或表单中填写了 **Apple Shortcut Override**，则会强制走该快捷指令并跳过 CLI / 本地服务（同时忽略 **Destination Name**）。

## 安装方式

### 方式一：Raycast Store（推荐）

打开 Raycast → **Store**，搜索 **`uPic`** 一键安装。

### 方式二：本机导入运行

```sh
cd integrations/raycast
npm install
npm run dev
```
