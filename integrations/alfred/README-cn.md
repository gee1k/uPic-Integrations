# uPic Alfred 官方工作流

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

**[uPic](https://upic.svend.cc)** 的官方 Alfred 5+（兼容 Alfred 6）工作流（macOS），双击即可导入，无需手动连线配置。

## 内置触发器

| 触发方式 | 功能 |
| --- | --- |
| 关键词 `uc` | 上传剪贴板中的图片、文件或链接 |
| 关键词 `us` | 触发你在 uPic 中配置的截图并上传 |
| 关键词 `uu <链接>` | 下载并转存公开 HTTP/HTTPS 图片或文件链接 |
| 文件动作 **Upload with uPic** | 上传在访达/Alfred 中选中的一个或多个文件，自动复制链接并弹出系统通知 |

## 安装方式

1. 前往 [Releases](https://github.com/gee1k/uPic-Integrations/releases) 下载最新的 `uPic.alfredworkflow`。
2. 双击 `uPic.alfredworkflow` 导入 Alfred。
3. 使用文件动作上传本地文件前，请在 **uPic → 设置 → 集成** 点击 **「一键添加快捷指令」**。
4. 可选：在 Alfred 工作流配置面板（**Configure Workflow…**）中指定自定义快捷指令名称以固定目标图床。

## 从源码构建

```sh
python3 integrations/alfred/build.py
python3 -m unittest integrations/alfred/test_workflow.py
```
