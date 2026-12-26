<p align="center"><img src="docs/brand-banner.png" alt="羽墨 Yumo — 落笔成云 · 本地优先的 Markdown 编辑器" width="100%"></p>

# 羽墨 Yumo

> **落笔成云** —— 一款本地优先、免费开源的 Markdown 桌面编辑器。

所见即所得写作、多文件夹侧栏、KaTeX 数学公式、代码高亮、七牛云对象存储同步（文档 + 图片）；解压即用，本地编辑完全离线。

![羽墨 Yumo 编辑器界面](docs/screenshot-editor.png)

## 为什么是羽墨

- **所见即所得**：标题、加粗/斜体、引用、列表、表格、任务列表、代码块高亮、行内与块级公式即时渲染，也支持一键切换源代码模式。
- **六套内置主题**：墨玉（默认）、素笺、报刊、夜幕、极简、素白，随窗口宽度自适应 860 / 1024 / 1200px 书写宽度。
- **多文件夹侧栏**：同时保留多个文件夹根目录，可单独折叠/展开、一键收起全部、右键移出；下次启动自动恢复。
- **七牛云对象存储（文档 + 图片）**：侧栏「云端」页签直接浏览、打开、新建、删除、保存云端文档；`Ctrl+S` 自动回传。断网时已缓存/正在编辑的云端文档会先保存到本机 `data/cloud-cache/`，联网后自动同步回七牛云；离线期间如果云端被另一台设备更新，本地版本会另存为「本地冲突」副本，不覆盖远端。配置同一个七牛云后，插入本地图片、粘贴截图、拖入图片都会自动上传到 `<前缀>/images/年/月/` 并插入公网图片链接；兼容七牛 Kodo（对象存储），配置走本地 `data/cloud.json`，密钥不上传。
- **默认 `.md` 关联**：安装版已登记 Windows 打开方式（`.md` / `.markdown`），可在「打开方式」中把羽墨设为默认 Markdown 编辑器；支持可选的右键菜单「用羽墨 Yumo 打开」。
- **导出**：带样式 HTML（内嵌 KaTeX 字体，单文件自包含）、PDF 与打印。
- **本地优先**：源码、文档、设置全部在本机；只有主动点击云端功能或外部链接时才联网。
- **完全开源**：MIT License，源码、构建脚本都在本仓库。

## 设计语言：Yumo Linear

![羽墨 Yumo 图标体系](docs/icon-system.png)

界面图标全部为手绘 SVG 线稿：20 px 网格、1.5 px 墨线、圆头圆角，墨绿 `currentColor` 跟随六套主题自动换色。文件夹、Markdown 文档、云端状态、对话框与编辑器工具栏共用同一套图标语言，不再使用 emoji 或字符图标；完整的「羽毛 + 墨滴」只保留在 App 图标与品牌图。

## 快速开始

### 方式一：下载即用（Windows 安装版 / 免安装版）

关注公众号，在后台回复关键词 **「羽墨」**，即可获取下载链接（百度网盘）。

- **安装版**：运行 `Yumo-Setup-1.0.2.exe`，按向导安装。当前用户安装、无需管理员权限，默认目录 `%LOCALAPPDATA%\Programs\Yumo`（可改）；用户数据保存在 `%APPDATA%\Yumo\data`。安装时可勾选「在 Markdown 文件的右键菜单中添加“用羽墨 Yumo 打开”」（默认勾选），安装后也可在「偏好设置 → 通用」随时启停；安装版同时登记了 Windows「打开方式」（`.md` / `.markdown`），不会静默改系统默认打开方式（Windows 11 的右键菜单需在「显示更多选项」中查看）。
- **免安装版**：解压整个文件夹后双击 `Yumo.exe` 即可使用，无需安装环境；数据保存在程序目录旁的 `data\`（以目录里的 `portable` 标记文件区分）。

### 方式二：从源码构建（Windows）

环境要求：Node.js 18+、PowerShell 7（或 Windows PowerShell 5.1）、Windows 10/11；制作安装包另需 Inno Setup 6（`ISCC.exe` 在 PATH 或默认安装目录，也可用环境变量 `ISCC_EXE` 指定）。

```powershell
git clone https://github.com/zzall/yumo-markdown.git
cd yumo-markdown
npm install
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build.ps1
# 可选：生成安装包 + 免安装 zip（输出到 release\）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-installer.ps1
```

免安装版产物位于 `dist\Yumo.exe`，双击即可运行；安装包与免安装 zip 位于 `release\`。

`scripts\build.ps1` 会完成：复制 Electron 31.7.7 运行时 → 重命名为 `Yumo.exe` → 复制 `app/` 源码 → 从 npm 依赖组装离线 `vendor/`（Vditor、KaTeX、highlight.js、markdown-it）→ 附上第三方许可证 → 用 `rcedit` 写入羽墨图标与版本信息（版本号取自 `app/package.json`）→ 写入 `portable` 标记与使用说明。

`scripts\build-installer.ps1` 调用 Inno Setup 6 编译 `installer\yumo.iss`（当前用户安装、默认勾选右键菜单任务、登记打开方式、卸载只清理羽墨自有注册表键并保留用户数据），并打包免安装 zip。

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
7. **离线缓存与自动同步**：已配置七牛云后，打开过的云端文档会自动缓存到本机 `data/cloud-cache/cache.json`。断网时：
   - 云端页签显示「离线缓存」，已缓存文档可正常打开、编辑；保存（`Ctrl+S` / 保存当前 / 另存到云端 / 新建云文档）会先落到本地缓存，列表与状态栏显示「待同步」。
   - 未缓存的云端文档离线时无法打开，会提示联网后再试，不影响当前正在编辑的文档。
   - 未同步的文档在恢复联网后会自动上传（切回网络、系统联网事件或后台轮询均可触发），退出应用后队列也会保留，下次联网启动继续同步。
   - 冲突保护：离线期间如果同一篇文档在云端被其他设备修改，同步时不会覆盖远端，本地版本会另存为 `原名 (本地冲突 年月日-时分).md` 冲突副本并自动上传，当前窗口自动切到该副本；如果云端原文件已被删除，本地版本会重新上传回原文件名。
   - 缓存只保存云端 Markdown 文档；离线时插入本地图片仍走原有本地路径，粘贴/拖入并上传七牛云图片需要联网。

> 安全提醒：`data/cloud.json`、`data/settings.json`、`data/userData/`、`data/cloud-cache/` 是运行时个人数据，已被 `.gitignore` 排除，**不要提交或分享**。也可以通过环境变量 `QINIU_ACCESS_KEY`、`QINIU_SECRET_KEY`、`QINIU_BUCKET`、`QINIU_DOMAIN`、`QINIU_UPLOAD_HOST` 注入配置。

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
│  ├─ integration.js       # Windows 资源管理器集成：右键菜单与打开方式登记（仅 HKCU 自有键）
│  ├─ preload.js           # 安全桥接 API
│  ├─ renderer/            # 界面：index.html / app.js / styles.css / export.css / vditor-yumo-icons.js
│  └─ assets/              # 羽墨原创图标
├─ installer/yumo.iss      # Inno Setup 6 安装包脚本（当前用户安装）
├─ scripts/build.ps1       # Windows 一键构建脚本（免安装版 dist\）
├─ scripts/build-installer.ps1 # 生成安装包与免安装 zip（release\）
├─ scripts/patch-exe.js    # 写入 exe 图标与版本信息
├─ docs/                   # 品牌图与功能截图
├─ LICENSE                 # MIT
└─ NOTICE.md               # 第三方依赖与商标声明
```

## 开源协议

本项目源码基于 [MIT License](LICENSE) 开源，欢迎 Issue / PR。

本项目是独立实现的 Markdown 编辑器，与 Typora 官方无关；“Typora” 商标归其权利人所有。本项目不包含任何第三方软件的程序二进制、专有字体及原始图标，品牌名称与图标均为原创。请支持正版软件。