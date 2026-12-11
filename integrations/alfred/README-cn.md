# uPic Alfred 官方工作流

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

**[uPic](https://upic.svend.cc)** 的官方 Alfred 5+（兼容 Alfred 6）工作流（macOS），双击即可导入，无需手动连线配置。

## 使用方法

- 输入关键词 `upicc`：上传剪贴板中的图片、文件或链接。
- 输入关键词 `upics`：触发 uPic 截图并上传。
- 输入关键词 `upicu <链接>`：下载并转存公开 HTTP/HTTPS 链接。
- 文件 Universal Action **Upload with uPic**：多选访达文件一键上传，自动复制链接并弹出系统通知。

所有关键词（`upicc`、`upics`、`upicu`）、可选目标名称（`UPIC_DESTINATION`）与可选快捷指令覆盖（`UPIC_SHORTCUT_NAME`，填写后文件上传将强制走该快捷指令并忽略 `UPIC_DESTINATION`）均可在 Alfred 的 **Configure Workflow…** 面板中自由修改。

## 使用前提

- 已安装 **uPic 2.0+**（位于 `/Applications/uPic.app`）。
- **推荐**：在 **uPic → 设置 → 集成 → AI 与 CLI** 开启 **“启用本地服务”**，开启后文件动作与网络转存自动优先走本地服务直连，并支持通过 `UPIC_DESTINATION` 按名称指定上传目标，无需快捷指令。
- **可选回退**：未开启本地服务时，在 **uPic → 设置 → 集成 → 系统自动化** 点击 **“一键添加快捷指令”**。

## 安装方式

1. 前往 [GitHub Releases](https://github.com/gee1k/uPic-Integrations/releases) 下载 `uPic.alfredworkflow`。
2. 双击 `uPic.alfredworkflow` 导入 Alfred 即可使用。

## 从源码构建

```sh
python3 integrations/alfred/build.py
python3 -m unittest integrations/alfred/test_workflow.py
```
