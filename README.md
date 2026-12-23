<p align="center"><img src="docs/brand-banner.png" alt="羽墨 Yumo — 落笔成云 · 本地优先的 Markdown 编辑器" width="100%"></p>

# 羽墨 Yumo

> **落笔成云** —— 一款本地优先、免费开源的 Markdown 桌面编辑器。

所见即所得写作、多文件夹侧栏、KaTeX 数学公式、代码高亮、七牛云对象存储同步（文档 + 图片）；解压即用，本地编辑完全离线。

![羽墨 Yumo 编辑器界面](docs/screenshot-editor.png)

## 为什么是羽墨

- **所见即所得**：标题、加粗/斜体、引用、列表、表格、任务列表、代码块高亮、行内与块级公式即时渲染，也支持一键切换源代码模式。
- **六套内置主题**：墨玉（默认）、素笺、报刊、夜幕、极简、素白，随窗口宽度自适应 860 / 1024 / 1200px 书写宽度。
- **多文件夹侧栏**：同时保留多个文件夹根目录，可单独折叠/展开、一键收起全部、右键移出；下次启动自动恢复。
- **七牛云对象存储（文档 + 图片）**：侧栏「云端」页签直接浏览、打开、新建、删除、保存云端文档；`Ctrl+S` 自动回传。配置同一个七牛云后，插入本地图片、粘贴截图、拖入图片都会自动上传到 `<前缀>/images/年/月/` 并插入公网图片链接；兼容七牛 Kodo（对象存储），配置走本地 `data/cloud.json`，密钥不上传。
- **默认 `.md` 关联**：可把羽墨设为系统默认 Markdown 打开程序。
- **导出**：带样式 HTML（内嵌 KaTeX 字体，单文件自包含）、PDF 与打印。
- **本地优先**：源码、文档、设置全部在本机；只有主动点击云端功能或外部链接时才联网。
- **完全开源**：MIT License，源码、构建脚本都在本仓库。

## 快速开始

### 方式一：下载即用（Windows 免安装包）

关注公众号，在后台回复关键词 **「羽墨」**，即可获取免安装压缩包（百度网盘）下载链接。

解压整个文件夹后双击 `Yumo.exe` 即可使用，无需安装环境。

### 方式二：从源码构建（Windows）

环境要求：Node.js 18+、PowerShell 7（或 Windows PowerShell 5.1）、Windows 10/11。

```powershell
git clone https://github.com/zzall/yumo-markdown.git
cd yumo-markdown
npm install
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build.ps1
```

构建产物位于 `dist\Yumo.exe`，双击即可运行。

`scripts\build.ps1` 会完成：复制 Electron 31.7.7 运行时 → 重命名为 `Yumo.exe` → 复制 `app/` 源码 → 从 npm 依赖组装离线 `vendor/`（Vditor、KaTeX、highlight.js、markdown-it）→ 附上第三方许可证 → 用 `rcedit` 写入羽墨图标与版本信息。

## 云端存储配置

1. 打开应用，点击菜单 **文件 → 云端存储设置…**。
2. 填写自己的七牛云参数：

   | 字段 | 说明 |
   | --- | --- |
   | AccessKey / SecretKey | 七牛云密钥（只保存在本机 `data/cloud.json`） |
   | Bucket | 存储桶名称 |
   | 空间域名 | 绑定的 CDN / 源站域名，例如 `https://cdn.example.com` |
   | 云端目录前缀 | 默认 `yumo-cloud/` |
   | 上传区域 Host | 例如 `up-z2.qiniup.com` |
   | 私有空间 | 私有桶请勾选，访问链接会自动签名 |

3. 点击 **测试连接**，成功后保存。
4. 在左侧切到 **云端** 页签，即可 **新建云文档 / 保存当前 / 刷新 / 删除**；打开云端文档后按 `Ctrl+S` 直接回传。
5. 同一份配置直接用于图片：在「格式 → 图像 → 插入图片…」选图，或直接粘贴截图 / 拖入图片文件，应用会自动上传到 `<前缀>/images/年/月/` 并插入图片链接。默认在已配置七牛云时走云端；可在 **偏好设置 → 图像 → 插入本地图片时** 切回复制到 `./assets` 或使用原始路径。
6. 如需在其他网站引用图片，请在七牛云空间设置里把对应域名加入 Referer 白名单；应用内已使用 `no-referrer`，不会因为本地 `127.0.0.1` 来源被拦截。私有桶的图片链接会按有效期签名，公开分享建议使用公共读空间。

> 安全提醒：`data/cloud.json`、`data/settings.json`、`data/userData/` 是运行时个人数据，已被 `.gitignore` 排除，**不要提交或分享**。也可以通过环境变量 `QINIU_ACCESS_KEY`、`QINIU_SECRET_KEY`、`QINIU_BUCKET`、`QINIU_DOMAIN`、`QINIU_UPLOAD_HOST` 注入配置。

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl+N` / `Ctrl+O` / `Ctrl+S` | 新建 / 打开 / 保存 |
| `Ctrl+Shift+S` | 另存为 |
| `Ctrl+E` | 切换源代码模式 |
| `Ctrl+B` / `Ctrl+I` | 加粗 / 斜体 |
| `Ctrl+F` / `Ctrl+H` | 查找 / 替换 |
| `Ctrl+Shift+L` | 切换侧栏 |
| `Ctrl+,` | 偏好设置 |

## 目录结构

```text
yumo-markdown/
├─ app/                    # Electron 应用源码
│  ├─ main.js              # 主进程：窗口、文件系统、本地服务、七牛云接口
│  ├─ preload.js           # 安全桥接 API
│  ├─ renderer/            # 界面：index.html / app.js / styles.css / export.css
│  └─ assets/              # 羽墨原创图标
├─ scripts/build.ps1       # Windows 一键构建脚本
├─ scripts/patch-exe.js    # 写入 exe 图标与版本信息
├─ docs/                   # 品牌图与功能截图
├─ LICENSE                 # MIT
└─ NOTICE.md               # 第三方依赖与商标声明
```

## 开源协议

本项目源码基于 [MIT License](LICENSE) 开源，欢迎 Issue / PR。

本项目是独立实现的 Markdown 编辑器，与 Typora 官方无关；“Typora” 商标归其权利人所有。本项目不包含任何第三方软件的程序二进制、专有字体及原始图标，品牌名称与图标均为原创。请支持正版软件。