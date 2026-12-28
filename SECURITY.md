# 安全说明 · SECURITY

Folio Site 是一个纯 PHP 的个人站与后台模板。部署前请阅读下面的清单；发现问题欢迎通过仓库 Issue 私下反馈（请勿公开利用细节）。

## 部署清单（上线前逐项确认）

1. **安装后删除 `admin/install.php`**：只要它和缺失的 `data/config.php` 同时存在，任何访问者都能重新设置管理员密码。重设密码时临时上传，完成后立即删除。
2. **使用 HTTPS**：会话 Cookie 在 HTTPS 下自动带 `Secure`；后台登录密码不要在明文 HTTP 下提交。
3. **修改后台密码**：不要使用示例或弱密码；密码只保存在 `data/config.php`（由安装向导生成，权限 0640）。
4. **不要把敏感文件提交进仓库**：`.gitignore` 已忽略 `data/config.php`、`data/config.php.tmp-*`、`data/backups/`、`data/pixora-media.json`、`data/tmp-*` 与 `uploads/` 下的上传文件；打包发布前也请确认交付目录里没有这些文件。
5. **Nginx 用户**：Nginx 不读 `.htaccess`，请按 README「Nginx 配置」一节加入规则（默认拒绝整个 `/data/`，只放行 `site.json` 与 `blog.json`；屏蔽 `admin/seed.json`、`admin/blog-seed.json`；禁止 `uploads/` 下执行脚本）。
6. **后台入口**：可以为 `/admin/` 在 Nginx 上增加 IP 白名单、Basic Auth 或限速作为额外一层防护。
7. **修改占位信息**：默认身份、邮箱、域名、备案号、GitHub 账号与占位图片都是虚构示例，上线前替换为自己的内容；`mailer.php` 的 `$to`、`$fromDomain` 也要改成自己的邮箱与域名并配置 SPF / DKIM。
8. **图床地址与凭据**：Pixora 站点地址与自定义图床的上传接口地址都只接受能解析到公网 IP 的 `http(s)` 主机（拒绝 localhost、内网、回环、链路本地与保留地址），出站请求不跟随重定向；同一驱动下更改地址时必须重新填写令牌，旧令牌不会发往新主机。Pixora 令牌、自定义接口的访问令牌以及可能含密钥的附加请求头 / 附加表单字段都只保存在服务器端 `data/config.php`（权限 0640），仅已登录管理员可读取状态（令牌只显示打码值），部署时不要把它们提交进仓库。
9. **PHP 版本**：代码兼容 PHP 7.4，但推荐使用仍受安全维护的 PHP 8.1 或更高版本。

## 已内置的防护

- **登录**：`password_hash()` / `password_verify()`；会话 Cookie `HttpOnly` + `SameSite=Lax`（HTTPS 下 `Secure`）、`session.use_strict_mode`；登录成功后重新生成 Session ID 与 CSRF 令牌；**按 IP 持久化限速**（10 分钟内连续 5 次密码错误锁定 10 分钟，锁定期间返回 429，记录在 `data/tmp-login-throttle.json`）。
- **CSRF**：所有写操作要求登录会话 + `X-CSRF-Token`（`hash_equals` 常量时间比较）；没有 GET 写操作。
- **XSS**：前台与后台渲染统一转义；富文本只支持 `**高亮**`、换行与 `[文字](链接)`，链接拒绝 `javascript:` / `data:` / `vbscript:`；文章 Markdown 原始 HTML 仅放行 `https://` iframe 并附加 `sandbox`。
- **实时预览**：预览桥只在被嵌入（iframe）时启用，后台与前台都校验同源，消息 `targetOrigin` 固定为当前站点源。
- **上传**：服务端按实际字节上限与 `getimagesize()` 识别类型（WebP / JPEG / PNG），文件名由服务器随机生成；`uploads/.htaccess` 禁止脚本执行；`delete-file` 用正则 + `realpath()` 限定在 `uploads/` 内。
- **更新程序 ZIP**：纯 PHP 解析，拒绝 ZIP64 / 加密 / 分卷、`..`、绝对路径、Windows 非法文件名字符与尾随点 / 空格分段、保留设备名；跳过 `data/` 与 `uploads/`；deflate 条目必须声明真实大小并限制解压输出长度，解压总量受限，逐个校验 CRC；写入前先检查全部目标文件的可写权限，失败整体取消。
- **安装向导**：文件锁串行化 + 拿锁后复查安装状态，配置先写临时文件再原子 `rename`，避免半截配置导致安装向导重新开放。
- **联系表单 `mailer.php`**：去除邮件头注入字符、校验邮箱格式、主题 base64 单行编码；`From` 与信封发件人使用固定 `$fromDomain`（不取 Host 头）；校验 Origin / Referer 与本站同源；按 IP 限速（10 分钟 5 封、24 小时 20 封）。
- **出站请求**：HTTP 客户端禁止重定向、校验 TLS 证书与主机名、设置超时；GitHub 同步只访问 `https://api.github.com`（用户名白名单 + `rawurlencode`）。
- **随机占位图**：头像、项目截图、二维码与博客配图均为程序生成的示例图片，不含真实人像、界面截图或可扫描的二维码。
