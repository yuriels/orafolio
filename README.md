# Orafolio

开源的个人站模板：个人主页 × 摄影集 × 博客 × 项目，自带原生 PHP 后台。零构建、不依赖数据库。

## 页面预览

![Orafolio 首页：两行大标题与右侧「电量」点阵小机关](docs/preview-home.webp)

首页首屏（默认演示数据，1440px 桌面视口）：左侧是两行大标题、导语与入口按钮，右侧是由方形点阵组成的「电」字小机关——点「切到省电」或画面，点阵会滑落到面板底部；点「充满电」恢复。向下依次是滚动字带、关于、精选项目、摄影取景框、技能条、博客、数字统计、关注与联系区；也可以在后台把首页切换为一屏聚合卡片墙。

## 特性

- **10 个页面**：首页、博客、文章、摄影、项目、技能、关于、关注、联系、二维码。
- **首页**：两行大标题、电量点阵小机关、滚动字带、关于、精选项目、摄影取景框、技能条、博客区、数字统计、关注、联系与页脚；可在后台一键切换为**聚合模式**（一屏 bento 卡片墙 + 卡片点击展开动效）。
- **摄影**：取景框、20 帧演示作品、分类筛选、错落网格与灯箱；专题「向北的公路」带路线图、规格表与横向画廊。
- **博客**：分类筛选、关键词搜索、置顶特写、文章网格；文章页支持 Markdown（标题、代码块、表格、列表、引用、图片、iframe 嵌入）、上下篇与相关文章。
- **后台**：原生 PHP CMS，带引导安装向导、实时预览（可拖拽调宽）、浅色 / 深色后台主题、图床设置、GitHub 项目同步与 zip 拖拽更新。
- **零依赖**：原生 HTML / CSS / JS，字体与图片本地自托管；不需要 Node、数据库、Composer、GD 或 ImageMagick。

## 快速开始

### 只看前台

任意静态服务器，或：

```powershell
php -S 127.0.0.1:8161 -t orafolio
```

打开 <http://127.0.0.1:8161/>。读取不到 `data/site.json` 时会使用 `assets/js/main.js` 内置的默认数据。

### 启用后台

环境要求：PHP 7.4+（推荐 8.1+），`data/` 与 `uploads/` 可写，`upload_max_filesize ≥ 4M`、`post_max_size ≥ 8M`（内容图片单张上限 6 MB，建议 8M 以上）。

1. 把 `orafolio/` 上传到站点根目录（宝塔环境下将 `data/` 与 `uploads/` 的所有者设为 `www`、权限设为 `755`）。
2. 打开 `https://你的域名/admin/`，按安装向导设置管理员密码（至少 8 位）。
3. 安装完成后删除 `admin/install.php`。

本地连后台试跑：

```powershell
php -d upload_max_filesize=16M -d post_max_size=24M -S 127.0.0.1:8161 -t orafolio
```

访问 <http://127.0.0.1:8161/admin/> 跟随向导即可。忘记密码时：删除 `data/config.php`，重新上传并访问 `admin/install.php` 重设密码（已发布内容不受影响）。

### Nginx 配置

Apache 已随仓库自带 `.htaccess`；Nginx 请在 `server { ... }` 中加入：

```nginx
location = /data/site.json { allow all; }
location = /data/blog.json { allow all; }
location ^~ /data/ { deny all; }
location = /admin/seed.json { return 404; }
location = /admin/blog-seed.json { return 404; }
location ~* ^/uploads/.*\.(php|phtml|phar|php[0-9])$ { return 403; }
```

## 目录结构

```
orafolio/
├─ index.html / blog.html / article.html / photo.html / works.html
├─ service.html / about.html / followme.html / contact.html / qrcode.html
├─ mailer.php                 留言表单处理
├─ data/
│  ├─ site.json               站点内容与摄影数据
│  ├─ blog.json               博客分类与文章
│  └─ .htaccess
├─ uploads/                   后台上传的图片
├─ admin/
│  ├─ install.php             安装向导
│  ├─ index.php               后台界面
│  ├─ api.php / lib.php       接口与公共函数
│  ├─ admin.css / admin.js    后台样式与逻辑
│  └─ seed.json / blog-seed.json  默认数据
├─ assets/
│  ├─ css/style.css           前台样式
│  ├─ js/main.js              前台逻辑与内置默认数据
│  ├─ fonts/                  自托管字体
│  └─ images/                 头像、项目截图、二维码、frames/ 摄影图、blog/ 配图
├─ LICENSE / SECURITY.md / README.md / .gitignore
```

## 后台

左侧栏 5 个主分类 + 系统设置，共 21 个栏目；修改先保存在草稿里，点「保存更改」才写入数据文件并同步全站。

| 分类 | 栏目 |
| --- | --- |
| 页面文案 PAGES | 首页、摄影页、项目页、技能页、关于页、关注页、联系页 |
| 内容数据 DATA | 项目作品（支持从 GitHub 同步公开仓库）、技能列表、社交平台 |
| 摄影作品 PHOTO | 作品、取景框、专题 |
| 博客 JOURNAL | 文章、分类与设置 |
| 布局与导航 LAYOUT | 页面板块（排序与显隐）、导航栏 |
| 系统设置 SYSTEM | 站点设置、外观主题、图床设置、更新程序 |

- **实时预览**：右侧预览栏可拖动调宽，草稿修改即时显示在对应页面上；写文章时右侧直接预览文章页。
- **外观主题**：后台支持浅色「冷纸」/ 深色「墨夜」/ 跟随系统三档，记在浏览器本地。
- **聚合模式**：首页可切换为一屏卡片墙（关于、作品、摄影、博客、技能、关注、数字、GitHub），点击卡片播放展开动效进入对应页面。
- **更新程序**：系统设置 → 更新程序，上传站点 zip 即可覆盖程序与页面文件；`data/` 与 `uploads/` 不会被覆盖，覆盖前自动备份到 `data/backups/`。
- **备份**：每次保存会把旧的 `site.json` / `blog.json` 备份到 `data/backups/`（各保留最近 10 份）。

## 图床

后台「系统设置 → 图床设置」支持两类外链图床，启用后后台上传的图片（页面内容图片、文章封面、摄影作品卡片图与大图）由服务器转发到图床，直链写入站点数据；关闭时保存在本站 `uploads/`。也可以直接在图片字段粘贴任意 `https://` 图片直链。

### Pixora 图床（推荐）

[Pixora](https://github.com/yuriels/pixora) 是一个开源的轻量多用户图床（原生 PHP + SQLite，支持 OSS / COS / 七牛 / 又拍云 / S3 兼容存储，带接入令牌、单点登录与自动更新）。

- 站点地址填根地址（如 `https://img.example.com`）或完整接口地址（`…/api/v1/media`）。
- 接入令牌支持 `pxi_`（推荐：可上传、读列表、删除，保存更改时自动清理旧图）与 `pxr_`（仅上传）。
- 「测试连接」可只读验证站点与令牌。

### 自定义图床接口

适合任何接受 `POST multipart/form-data` 上传的 HTTP 图床（Lsky Pro、Chevereto、EasyImage、Cloudflare ImgBed、自建接口等）：

- **上传接口地址**：完整的 `http(s)` 公网 URL。
- **访问令牌（可选）**：填写后以 `Authorization: Bearer <令牌>` 发送。
- **文件字段名**：默认 `file`。
- **图片地址路径**：从返回 JSON 中取直链的路径，如 `url`、`data.url`、`data.links.url`、`list[0].src`；纯文本直链接口留空。
- **附加请求头 / 附加表单字段**：每行一个，分别用 `名称: 值` 与 `字段名=值` 填写（如 `X-API-Key`、`token=`、`strategy_id=`）。

示例（Lsky Pro）：上传接口 `https://你的域名/api/v1/upload`、文件字段 `file`、地址路径 `data.links.url`、访问令牌填 API Token。自定义接口不自动删除远程旧图，可在图床后台手动清理。

## 自定义内容

- **在后台修改**：各页文案、项目、技能、社交平台、摄影作品与专题、博客文章与分类、品牌与页脚、备案信息、导航与板块顺序。
- **手动修改**：各页 `<title>`、`<meta name="description">` 与 `assets/favicon.svg`。
- **留言表单**：把 `mailer.php` 的 `$to`（收件地址）与 `$fromDomain`（发件域名）改成自己的，并配置 SPF / DKIM。
- **默认内容**：仓库自带演示数据（示例身份「林爻 / Lin Yao」、`example.com` 邮箱、`linyao-example` GitHub 账号、示例备案号、演示项目与摄影作品、占位图片与字体等）。正式上线前在后台替换为你自己的信息与图片，并把演示文章删除或改写。

## 数据文件

- `data/site.json`：站点内容与摄影数据（`works` / `viewfinder` / `journey` / `layout` / `nav` 等），字段结构可参考 `admin/seed.json` 与 `assets/js/main.js` 的 `DEFAULT_DATA`。
- `data/blog.json`：博客页文案、分类与文章（Markdown 正文），示例数据见 `admin/blog-seed.json`。
- `data/config.php`：安装时生成，保存管理员密码哈希、图床配置与 GitHub 同步偏好（不进仓库，不对外返回）。
- 也可以直接用文本编辑器改 JSON，刷新即生效；文件缺失时前台回退到内置默认数据。

## 视觉与素材

- **配色**：冷纸 `#F3F4F8`、墨蓝 `#0E102E`、紫 `#5B4BF5`、青 `#17B3C8`、珊瑚 `#FF6A3D`、氦黄 `#FFD447`；零圆角、零渐变、零软阴影，1px 细线分层。
- **字体**（SIL Open Font License，本地自托管）：得意黑 SmileySans、Space Grotesk、JetBrains Mono。
- **摄影图**：`assets/images/frames/` 的 20 帧演示图为 [Unsplash](https://unsplash.com/license) 占位素材。
- **占位图**：头像、项目截图、二维码与博客配图为程序生成的演示占位图（二维码占位图不可扫描）；备案图标为通用图标。
- **版式参考**：摄影版式的取景框 HUD 与画册网格思路参考了 [aaronbrimhall.com](https://www.aaronbrimhall.com/) 与 [vivmgmt.com](https://vivmgmt.com/)。

## 兼容性

现代浏览器近两年版本（Chrome / Edge / Safari / Firefox）；支持键盘操作、读屏标签与 `prefers-reduced-motion`。后台需要 PHP 7.4+，更新功能只依赖 `zlib`。

## 安全

部署与安全说明见 [SECURITY.md](SECURITY.md)。

## License

[MIT](LICENSE)
