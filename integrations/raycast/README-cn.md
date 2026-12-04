# uPic Raycast 官方扩展

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

**[uPic](https://upic.svend.cc)** 的官方 Raycast 扩展（macOS）。

## 内置命令

| 命令 | 说明 |
| --- | --- |
| **Upload Selected Files** | 一键上传当前访达（Finder）中选中的一个或多个文件，并将返回的链接复制到剪贴板。 |
| **Upload Files** | 弹出文件选择器上传本机文件，支持临时切换链接格式（`URL` / `Markdown`）或指定不同快捷指令目标。 |
| **Upload Clipboard** | 后台静默触发 `upic://upload-clipboard` 上传剪贴板内容。 |
| **Screenshot & Upload** | 自动收起 Raycast 并触发 `upic://screenshot` 调用你在 uPic 中配置的截图方式。 |
| **Re-host Image URL** | 自动读取剪贴板中的 HTTP/HTTPS 链接，可选指定目标图床名称并触发 `upic://upload-url` 转存。 |

## 使用前提

- macOS 上已安装 **uPic 2.0+**（位于 `/Applications/uPic.app`）。
- 使用本地文件上传命令前，请在 **uPic → 设置 → 集成** 点击 **「一键添加快捷指令」**。

## 安装使用

```sh
cd integrations/raycast
npm install
npm run dev
```

或在 Raycast 中运行 **Import Extension**，选择本项目的 `integrations/raycast` 目录导入即可。
