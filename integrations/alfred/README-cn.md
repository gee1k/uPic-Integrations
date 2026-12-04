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

所有关键词（`upicc`、`upics`、`upicu`）与自定义快捷指令均可在 Alfred 的 **Configure Workflow…** 面板中自由修改。

## 使用前提

- 已安装 **uPic 2.0+**（位于 `/Applications/uPic.app`）。
- 使用文件动作上传本地文件前，请在 **uPic → 设置 → 集成** 点击 **「一键添加快捷指令」**。

## 安装方式

- **Alfred Gallery**（上架后推荐）：在 [alfred.app](https://alfred.app/) 搜索 **uPic** 一键安装。
- **手动安装**：前往 [GitHub Releases](https://github.com/gee1k/uPic-Integrations/releases) 下载 `uPic.alfredworkflow` 并双击导入 Alfred。

## 从源码构建

```sh
python3 integrations/alfred/build.py
python3 -m unittest integrations/alfred/test_workflow.py
```
