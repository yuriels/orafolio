<?php
declare(strict_types=1);

/**
 * LINYAO 摄影集后台 · JSON API
 *
 *   GET  ?action=session       登录状态
 *   POST ?action=login         { password }
 *   POST ?action=logout
 *   GET  ?action=data          读取 site.json 与 blog.json（需登录）
 *   POST ?action=save          { data: {...}, blog: {...} }（需登录 + X-CSRF-Token；blog 可省略）
 *   POST ?action=upload        multipart: card, full（摄影作品，需登录 + X-CSRF-Token）
 *   POST ?action=upload-image  multipart: file（页面内容图片，需登录 + X-CSRF-Token）
 *   GET  ?action=pixora        读取外链图床设置（令牌打码，需登录）
 *   POST ?action=pixora-save   { enabled, driver, baseUrl, token, custom }（需登录 + X-CSRF-Token）
 *   POST ?action=pixora-test   { baseUrl, token }（Pixora 连接测试，需登录 + X-CSRF-Token）
 *   GET  ?action=github        读取 GitHub 同步偏好（令牌打码，需登录）
 *   POST ?action=github-save   { user?, includeForks?, overwrite?, token?, clearToken? }（需登录 + X-CSRF-Token）
 *   POST ?action=github-sync   { user, includeForks?, overwrite?, token? }（读取公开仓库并映射为项目字段，需登录 + X-CSRF-Token）
 *   POST ?action=update        multipart: zip（整站更新包，需登录 + X-CSRF-Token）
 *   POST ?action=delete-file   { path }（需登录 + X-CSRF-Token）
 *
 * 启用外链图床后，upload / upload-image 会先把图片上传到所选图床（Pixora 或自定义 HTTP 接口），
 * 再把返回的图片直链作为 path 返回（via: "pixora" / "custom"）；未启用时仍保存到本站 uploads/（via: "local"）。
 */

require __DIR__ . '/lib.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

$action = isset($_GET['action']) ? (string)$_GET['action'] : '';
$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));

if (!folio_is_installed()) {
    if ($action === 'session') {
        folio_json_out(['ok' => true, 'installed' => false, 'authed' => false]);
    }
    folio_fail('后台尚未安装，请先打开 admin/install.php 完成安装向导。', 403, ['installed' => false]);
}

folio_admin_session();
$cfg = folio_load_config();
$fingerprint = hash('sha256', (string)$cfg['password_hash']);
$authed = !empty($_SESSION['folio_auth']) && is_string($_SESSION['folio_auth']) && hash_equals($fingerprint, $_SESSION['folio_auth']);

if (empty($_SESSION['folio_csrf']) || !is_string($_SESSION['folio_csrf'])) {
    $_SESSION['folio_csrf'] = bin2hex(random_bytes(24));
}
$csrf = $_SESSION['folio_csrf'];

function folio_require_auth(bool $authed): void
{
    if (!$authed) {
        folio_fail('登录已过期，请重新登录。', 401);
    }
}

function folio_require_csrf(string $csrf): void
{
    $sent = isset($_SERVER['HTTP_X_CSRF_TOKEN']) ? (string)$_SERVER['HTTP_X_CSRF_TOKEN'] : '';
    if ($sent === '' || !hash_equals($csrf, $sent)) {
        folio_fail('请求校验失败（CSRF），请刷新页面后重试。', 419);
    }
}

/**
 * 处理单个上传文件字段，返回 ['ok' => bool, ...]。
 *
 * @return array<string, mixed>
 */
function folio_handle_upload(string $field, string $id, string $kind): array
{
    if (empty($_FILES[$field]) || !is_array($_FILES[$field])) {
        return ['ok' => false, 'error' => '没有收到文件：' . $field];
    }
    $f = $_FILES[$field];
    $err = (int)($f['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($err !== UPLOAD_ERR_OK) {
        $codes = [
            UPLOAD_ERR_INI_SIZE => '图片超过服务器上传限制（upload_max_filesize = ' . ini_get('upload_max_filesize') . '），请在 php.ini 里调大或换一张更小的图',
            UPLOAD_ERR_FORM_SIZE => '图片超过表单大小限制',
            UPLOAD_ERR_PARTIAL => '文件只上传了一部分，请重试',
            UPLOAD_ERR_NO_FILE => '没有选择文件',
            UPLOAD_ERR_NO_TMP_DIR => '服务器缺少临时目录',
            UPLOAD_ERR_CANT_WRITE => '服务器无法写入磁盘',
            UPLOAD_ERR_EXTENSION => '上传被 PHP 扩展中止',
        ];
        return ['ok' => false, 'error' => $codes[$err] ?? ('上传失败（错误码 ' . $err . '）')];
    }
    $tmp = (string)($f['tmp_name'] ?? '');
    if ($tmp === '' || !is_uploaded_file($tmp)) {
        return ['ok' => false, 'error' => '无效的上传文件'];
    }
    $size = (int)($f['size'] ?? 0);
    if ($size <= 0 || $size > LINYAO_MAX_UPLOAD_BYTES) {
        return ['ok' => false, 'error' => '单张图片需小于 12 MB'];
    }
    $info = @getimagesize($tmp);
    if (!$info || empty($info[2])) {
        return ['ok' => false, 'error' => '这不是有效的图片文件（仅支持 WebP / JPEG / PNG）'];
    }
    $map = [
        IMAGETYPE_WEBP => 'webp',
        IMAGETYPE_JPEG => 'jpg',
        IMAGETYPE_PNG => 'png',
    ];
    if (!isset($map[(int)$info[2]])) {
        return ['ok' => false, 'error' => '仅支持 WebP / JPEG / PNG 图片'];
    }
    $ext = $map[(int)$info[2]];
    $mimes = [IMAGETYPE_WEBP => 'image/webp', IMAGETYPE_JPEG => 'image/jpeg', IMAGETYPE_PNG => 'image/png'];
    $pcfg = folio_pixora_config();
    if (folio_pixora_active()) {
        $up = folio_storage_upload($tmp, 'work-' . $id . '-' . $kind . '.' . $ext, $mimes[(int)$info[2]]);
        if (empty($up['ok'])) {
            return ['ok' => false, 'error' => (string)($up['error'] ?? '上传到图床失败')];
        }
        if ($pcfg['driver'] === 'pixora') {
            folio_pixora_ledger_add((string)$up['url'], (int)($up['id'] ?? 0), $pcfg['base_url']);
        }
        return [
            'ok' => true,
            'path' => $up['url'],
            'width' => (int)($up['width'] ?? 0) > 0 ? (int)$up['width'] : (int)$info[0],
            'height' => (int)($up['height'] ?? 0) > 0 ? (int)$up['height'] : (int)$info[1],
            'bytes' => $size,
            'via' => (string)($up['via'] ?? ($pcfg['driver'] === 'custom' ? 'custom' : 'pixora')),
            'pixoraId' => (int)($up['id'] ?? 0),
        ];
    }
    $name = $id . '-' . $kind . '.' . $ext;
    $dest = folio_uploads_dir() . '/' . $name;
    if (!@move_uploaded_file($tmp, $dest)) {
        return ['ok' => false, 'error' => '无法保存图片，请检查 uploads/ 目录权限'];
    }
    @chmod($dest, 0644);
    return [
        'ok' => true,
        'path' => 'uploads/' . $name,
        'width' => (int)$info[0],
        'height' => (int)$info[1],
        'bytes' => $size,
        'via' => 'local',
    ];
}

/**
 * 页面内容图片（项目截图、头像、二维码等）：原样保存到 uploads/c-<随机>.<ext>，不裁切不压缩。
 *
 * @return array<string, mixed>
 */
function folio_handle_content_image(string $field): array
{
    if (empty($_FILES[$field]) || !is_array($_FILES[$field])) {
        return ['ok' => false, 'error' => '没有收到文件'];
    }
    $f = $_FILES[$field];
    $err = (int)($f['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($err !== UPLOAD_ERR_OK) {
        $codes = [
            UPLOAD_ERR_INI_SIZE => '图片超过服务器上传限制（upload_max_filesize = ' . ini_get('upload_max_filesize') . '），请压缩后再传或调大 php.ini',
            UPLOAD_ERR_FORM_SIZE => '图片超过表单大小限制',
            UPLOAD_ERR_PARTIAL => '文件只上传了一部分，请重试',
            UPLOAD_ERR_NO_FILE => '没有选择文件',
            UPLOAD_ERR_NO_TMP_DIR => '服务器缺少临时目录',
            UPLOAD_ERR_CANT_WRITE => '服务器无法写入磁盘',
            UPLOAD_ERR_EXTENSION => '上传被 PHP 扩展中止',
        ];
        return ['ok' => false, 'error' => $codes[$err] ?? ('上传失败（错误码 ' . $err . '）')];
    }
    $tmp = (string)($f['tmp_name'] ?? '');
    if ($tmp === '' || !is_uploaded_file($tmp)) {
        return ['ok' => false, 'error' => '无效的上传文件'];
    }
    $size = (int)($f['size'] ?? 0);
    if ($size <= 0 || $size > LINYAO_MAX_IMAGE_BYTES) {
        return ['ok' => false, 'error' => '单张图片需小于 6 MB'];
    }
    $info = @getimagesize($tmp);
    if (!$info || empty($info[2])) {
        return ['ok' => false, 'error' => '这不是有效的图片文件（仅支持 WebP / JPEG / PNG）'];
    }
    $map = [
        IMAGETYPE_WEBP => 'webp',
        IMAGETYPE_JPEG => 'jpg',
        IMAGETYPE_PNG => 'png',
    ];
    if (!isset($map[(int)$info[2]])) {
        return ['ok' => false, 'error' => '仅支持 WebP / JPEG / PNG 图片'];
    }
    $ext = $map[(int)$info[2]];
    $mimes = [IMAGETYPE_WEBP => 'image/webp', IMAGETYPE_JPEG => 'image/jpeg', IMAGETYPE_PNG => 'image/png'];
    $pcfg = folio_pixora_config();
    if (folio_pixora_active()) {
        $up = folio_storage_upload($tmp, 'content-' . bin2hex(random_bytes(5)) . '.' . $ext, $mimes[(int)$info[2]]);
        if (empty($up['ok'])) {
            return ['ok' => false, 'error' => (string)($up['error'] ?? '上传到图床失败')];
        }
        if ($pcfg['driver'] === 'pixora') {
            folio_pixora_ledger_add((string)$up['url'], (int)($up['id'] ?? 0), $pcfg['base_url']);
        }
        return [
            'ok' => true,
            'path' => $up['url'],
            'width' => (int)($up['width'] ?? 0) > 0 ? (int)$up['width'] : (int)$info[0],
            'height' => (int)($up['height'] ?? 0) > 0 ? (int)$up['height'] : (int)$info[1],
            'bytes' => $size,
            'via' => (string)($up['via'] ?? ($pcfg['driver'] === 'custom' ? 'custom' : 'pixora')),
        ];
    }
    $name = 'c-' . bin2hex(random_bytes(6)) . '.' . $ext;
    $dest = folio_uploads_dir() . '/' . $name;
    if (!@move_uploaded_file($tmp, $dest)) {
        return ['ok' => false, 'error' => '无法保存图片，请检查 uploads/ 目录权限'];
    }
    @chmod($dest, 0644);
    return [
        'ok' => true,
        'path' => 'uploads/' . $name,
        'width' => (int)$info[0],
        'height' => (int)$info[1],
        'bytes' => $size,
        'via' => 'local',
    ];
}

switch ($action) {
    case 'session':
        folio_json_out([
            'ok' => true,
            'installed' => true,
            'authed' => $authed,
            'csrf' => $authed ? $csrf : '',
            'version' => FOLIO_VERSION,
            'uploadMax' => ini_get('upload_max_filesize'),
            'postMax' => ini_get('post_max_size'),
        ]);
        break;

    case 'login':
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $clientIp = folio_login_client_ip();
        $wait = folio_login_throttle_wait($clientIp);
        if ($wait > 0) {
            folio_fail('尝试次数过多，请 ' . (int)ceil($wait / 60) . ' 分钟后再试。', 429);
        }
        $body = folio_read_json();
        $pw = isset($body['password']) && is_string($body['password']) ? $body['password'] : '';
        if ($pw === '' || !password_verify($pw, (string)$cfg['password_hash'])) {
            folio_login_throttle_fail($clientIp);
            folio_fail('密码不正确。', 401);
        }
        folio_login_throttle_clear($clientIp);
        session_regenerate_id(true);
        $_SESSION['folio_auth'] = $fingerprint;
        $_SESSION['folio_csrf'] = bin2hex(random_bytes(24));
        folio_json_out(['ok' => true, 'authed' => true, 'csrf' => $_SESSION['folio_csrf']]);
        break;

    case 'logout':
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        $cookie = session_get_cookie_params();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            setcookie(session_name(), '', [
                'expires' => time() - 42000,
                'path' => $cookie['path'],
                'secure' => (bool)$cookie['secure'],
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
        session_destroy();
        folio_json_out(['ok' => true]);
        break;

    case 'data':
        folio_require_auth($authed);
        folio_ensure_protection_files();
        $site = folio_read_site();
        $blog = folio_read_blog();
        folio_json_out(['ok' => true, 'data' => $site, 'blog' => $blog]);
        break;

    case 'save':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
        if ($len > LINYAO_MAX_UPLOAD_BYTES * 2) {
            folio_fail('提交的数据过大。', 413);
        }
        $body = folio_read_json();
        $in = isset($body['data']) && is_array($body['data']) ? $body['data'] : [];
        $clean = folio_sanitize_site($in);
        if (count($clean['works']) < 1) {
            folio_fail('至少需要保留 1 帧有效作品（请检查图片路径与必填项）。', 422);
        }
        $hasBlog = isset($body['blog']) && is_array($body['blog']);
        $blog = $hasBlog ? folio_sanitize_blog($body['blog']) : null;
        // 保存前记下旧数据，写完后用来清理不再被引用的 Pixora 图床旧图
        $oldSite = folio_read_site();
        $oldBlog = folio_read_blog();
        if (!folio_write_site($clean)) {
            folio_fail('写入 data/site.json 失败，请检查 data/ 目录写入权限。', 500);
        }
        if ($blog !== null && !folio_write_blog($blog)) {
            folio_fail('站点数据已保存，但写入 data/blog.json 失败，请检查 data/ 目录写入权限。', 500, ['data' => $clean]);
        }
        $newBlog = $blog !== null ? $blog : $oldBlog;
        $remoteRemoved = folio_pixora_cleanup($oldSite, $oldBlog, $clean, $newBlog);
        folio_json_out(['ok' => true, 'data' => $clean, 'blog' => $newBlog, 'remoteRemoved' => count($remoteRemoved)]);
        break;

    case 'upload':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
        if ($len > 0 && empty($_FILES) && empty($_POST)) {
            folio_fail('上传内容超过了服务器限制（post_max_size = ' . ini_get('post_max_size') . '），请在 php.ini 里调大，或者换一张更小的图。', 413);
        }
        if (!folio_pixora_active($cfg) && !folio_dir_writable(folio_uploads_dir())) {
            folio_fail('uploads/ 目录不可写，请检查目录权限。', 500);
        }
        $id = 'u-' . bin2hex(random_bytes(6));
        $card = folio_handle_upload('card', $id, 'card');
        if (empty($card['ok'])) {
            folio_fail((string)($card['error'] ?? '卡片图上传失败'), 422);
        }
        $full = folio_handle_upload('full', $id, 'full');
        if (empty($full['ok'])) {
            if (($card['via'] ?? '') === 'pixora') {
                // 大图上传失败：把刚传到 Pixora 的卡片图撤回，避免留下孤儿媒体
                $pcfg = folio_pixora_config($cfg);
                if (folio_pixora_delete_media($pcfg['base_url'], $pcfg['token'], (int)($card['pixoraId'] ?? 0))) {
                    $ledger = folio_pixora_ledger_load();
                    unset($ledger[(string)$card['path']]);
                    folio_pixora_ledger_save($ledger);
                }
            } elseif (($card['via'] ?? '') === 'custom') {
                // 自定义图床没有统一删除接口，卡片图只能留在图床里
            } else {
                @unlink(folio_root() . '/' . (string)$card['path']);
            }
            folio_fail((string)($full['error'] ?? '大图上传失败'), 422);
        }
        folio_json_out([
            'ok' => true,
            'id' => $id,
            'card' => $card['path'],
            'full' => $full['path'],
            'cw' => $card['width'],
            'ch' => $card['height'],
            'fw' => $full['width'],
            'fh' => $full['height'],
            'cardBytes' => $card['bytes'],
            'fullBytes' => $full['bytes'],
            'via' => (string)($card['via'] ?? 'local'),
        ]);
        break;

    case 'upload-image':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
        if ($len > 0 && empty($_FILES) && empty($_POST)) {
            folio_fail('上传内容超过了服务器限制（post_max_size = ' . ini_get('post_max_size') . '），请在 php.ini 里调大，或者换一张更小的图。', 413);
        }
        if (!folio_pixora_active($cfg) && !folio_dir_writable(folio_uploads_dir())) {
            folio_fail('uploads/ 目录不可写，请检查目录权限。', 500);
        }
        $img = folio_handle_content_image('file');
        if (empty($img['ok'])) {
            folio_fail((string)($img['error'] ?? '图片上传失败'), 422);
        }
        folio_json_out($img);
        break;

    case 'pixora':
        folio_require_auth($authed);
        folio_json_out(['ok' => true, 'storage' => folio_pixora_public($cfg)]);
        break;

    case 'pixora-save':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $body = folio_read_json();
        $cur = folio_pixora_config($cfg);
        $enabled = !empty($body['enabled']);
        $driver = isset($body['driver']) && $body['driver'] === 'custom' ? 'custom' : 'pixora';
        $sameDriver = $driver === $cur['driver'];
        $baseIn = isset($body['baseUrl']) && is_string($body['baseUrl']) ? trim($body['baseUrl']) : '';
        $base = $baseIn === '' ? '' : folio_pixora_clean_base($baseIn);
        if ($driver === 'pixora' && $baseIn !== '' && $base === null) {
            folio_fail('Pixora 站点地址格式不正确：请填写以 http:// 或 https:// 开头、指向公网主机的完整地址，例如 https://img.example.com（不支持 localhost 与内网地址）。', 422);
        }
        if ($driver === 'custom' && $baseIn !== '' && $base === null) {
            folio_fail('上传接口地址格式不正确：请填写以 http:// 或 https:// 开头、指向公网主机的完整接口地址，例如 https://img.example.com/api/upload（不支持 localhost 与内网地址）。', 422);
        }
        $tokenIn = isset($body['token']) && is_string($body['token']) ? trim($body['token']) : '';
        $clearToken = !empty($body['clearToken']);
        $token = $sameDriver ? $cur['token'] : '';
        // 同一驱动下更改地址时，不允许把已保存的令牌沿用到新的主机（防止令牌被发往其他域名）
        if ($sameDriver && $tokenIn === '' && !$clearToken && $token !== '' && $base !== null && $base !== '' && folio_pixora_origin($base) !== folio_pixora_origin($cur['base_url'])) {
            folio_fail($driver === 'custom' ? '更改上传接口地址时，请重新填写访问令牌（或勾选「清空已保存的令牌」）。' : '更改 Pixora 站点地址时，请重新填写接入令牌。', 422);
        }
        if ($tokenIn !== '') {
            if ($driver === 'pixora') {
                if (!folio_pixora_token_valid($tokenIn)) {
                    folio_fail('接入令牌格式不正确：应以 pxi_（接入令牌）或 pxr_（个人 API 令牌）开头，请检查是否复制完整。', 422);
                }
            } elseif (!folio_custom_token_valid($tokenIn)) {
                folio_fail('访问令牌格式不正确：不能包含空格、引号或控制字符，长度不超过 500。', 422);
            }
            $token = $tokenIn;
        }
        if ($clearToken) {
            $token = '';
        }
        if ($driver === 'pixora' && $enabled && ($base === null || $base === '')) {
            folio_fail('启用前请先填写 Pixora 站点地址。', 422);
        }
        if ($driver === 'pixora' && $enabled && $token === '') {
            folio_fail('启用前请先填写 Pixora 接入令牌（pxi_… 或 pxr_…）。', 422);
        }
        if ($driver === 'custom' && $enabled && ($base === null || $base === '')) {
            folio_fail('启用前请先填写上传接口地址。', 422);
        }
        $custom = ($sameDriver || $driver === 'pixora') ? $cur['custom'] : folio_pixora_default_custom();
        if ($driver === 'custom' && isset($body['custom']) && is_array($body['custom'])) {
            $cIn = $body['custom'];
            $field = isset($cIn['field']) && is_string($cIn['field']) ? trim($cIn['field']) : '';
            if ($field === '') {
                $field = 'file';
            }
            if (!preg_match('/^[A-Za-z0-9_.-]{1,40}$/', $field)) {
                folio_fail('文件字段名不合法：只能包含字母、数字、点、下划线与连字符，长度不超过 40。', 422);
            }
            $urlPath = isset($cIn['url_path']) && is_string($cIn['url_path']) ? trim($cIn['url_path']) : 'url';
            if ($urlPath !== '' && (strlen($urlPath) > 80 || strpos($urlPath, '..') !== false || !preg_match('/^[A-Za-z0-9_.\[\]-]+$/', $urlPath))) {
                folio_fail('图片地址路径不合法：只填 JSON 字段路径（如 data.links.url），纯文本接口留空；不能包含空格或特殊字符。', 422);
            }
            $headersRaw = isset($cIn['headers']) && is_string($cIn['headers']) ? trim(str_replace(["\r\n", "\r"], "\n", $cIn['headers'])) : '';
            if (strlen($headersRaw) > 4000) {
                folio_fail('附加请求头内容过长（最多 4000 字符）。', 422);
            }
            [$hParsed, $hErr] = folio_pixora_parse_headers($headersRaw);
            if ($hParsed === null) {
                folio_fail($hErr, 422);
            }
            $fieldsRaw = isset($cIn['fields']) && is_string($cIn['fields']) ? trim(str_replace(["\r\n", "\r"], "\n", $cIn['fields'])) : '';
            if (strlen($fieldsRaw) > 4000) {
                folio_fail('附加表单字段内容过长（最多 4000 字符）。', 422);
            }
            [$fParsed, $fErr] = folio_pixora_parse_fields($fieldsRaw);
            if ($fParsed === null) {
                folio_fail($fErr, 422);
            }
            $custom = ['field' => $field, 'headers' => $headersRaw, 'fields' => $fieldsRaw, 'url_path' => $urlPath];
        }
        $changed = $driver !== $cur['driver'] || (string)$base !== $cur['base_url'] || $token !== $cur['token'] || $custom !== $cur['custom'];
        $next = [
            'enabled' => $enabled,
            'driver' => $driver,
            'base_url' => (string)$base,
            'token' => $token,
            'custom' => $custom,
            'updated_at' => date('c'),
            'last_ok_at' => $changed ? '' : $cur['last_ok_at'],
        ];
        if (!folio_pixora_save_config($next)) {
            folio_fail('无法写入 data/config.php，请检查 data/ 目录写入权限。', 500);
        }
        folio_json_out(['ok' => true, 'storage' => folio_pixora_public()]);
        break;

    case 'pixora-test':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $body = folio_read_json();
        $cur = folio_pixora_config($cfg);
        if ($cur['driver'] === 'custom') {
            folio_fail('自定义图床接口不支持只读测试，请保存后上传一张图片验证。', 422);
        }
        $baseIn = isset($body['baseUrl']) && is_string($body['baseUrl']) ? trim($body['baseUrl']) : '';
        $base = $baseIn !== '' ? $baseIn : $cur['base_url'];
        $cleanBase = $base === '' ? null : folio_pixora_clean_base($base);
        if ($base === '' || $cleanBase === null) {
            folio_fail('Pixora 站点地址格式不正确：请填写以 http:// 或 https:// 开头、指向公网主机的完整地址（不支持 localhost 与内网地址）。', 422);
        }
        $base = $cleanBase;
        $tokenIn = isset($body['token']) && is_string($body['token']) ? trim($body['token']) : '';
        if ($tokenIn !== '' && !folio_pixora_token_valid($tokenIn)) {
            folio_fail('接入令牌格式不正确：应以 pxi_ 或 pxr_ 开头，请检查是否复制完整。', 422);
        }
        if ($tokenIn === '' && $cur['token'] !== '' && folio_pixora_origin($base) !== folio_pixora_origin($cur['base_url'])) {
            folio_fail('测试其他 Pixora 站点地址时，请同时填写接入令牌。', 422);
        }
        $token = $tokenIn !== '' ? $tokenIn : $cur['token'];
        $res = folio_pixora_test($base, $token);
        if (empty($res['ok'])) {
            folio_fail((string)($res['error'] ?? '连接失败'), 422);
        }
        // 测试通过且地址、令牌与已保存的一致：记下最近验证时间
        if ($cur['base_url'] !== '' && $cur['token'] !== '' && $cleanBase === $cur['base_url'] && $token === $cur['token']) {
            $cur['last_ok_at'] = date('c');
            folio_pixora_save_config($cur);
        }
        folio_json_out([
            'ok' => true,
            'result' => [
                'message' => (string)($res['message'] ?? '连接成功'),
                'total' => isset($res['total']) ? (int)$res['total'] : null,
                'kind' => (string)($res['kind'] ?? folio_pixora_token_kind($token)),
            ],
            'storage' => folio_pixora_public(),
        ]);
        break;

    case 'github':
        folio_require_auth($authed);
        folio_json_out(['ok' => true, 'github' => folio_github_public($cfg)]);
        break;

    case 'github-save':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $body = folio_read_json();
        $next = folio_github_config($cfg);
        if (array_key_exists('user', $body)) {
            $u = folio_github_clean_user(is_string($body['user']) ? $body['user'] : '');
            if ($u !== '' && !folio_github_user_valid($u)) {
                folio_fail('GitHub 用户名格式不正确：只能包含字母、数字与连字符（例如 linyao-example）。', 422);
            }
            $next['user'] = $u;
        }
        if (array_key_exists('includeForks', $body)) {
            $next['include_forks'] = !empty($body['includeForks']);
        }
        if (array_key_exists('overwrite', $body)) {
            $next['overwrite'] = !empty($body['overwrite']);
        }
        if (!empty($body['clearToken'])) {
            $next['token'] = '';
        }
        $tokenIn = isset($body['token']) && is_string($body['token']) ? trim($body['token']) : '';
        if ($tokenIn !== '') {
            if (!folio_github_token_valid($tokenIn)) {
                folio_fail('GitHub 令牌格式不正确：应为个人访问令牌（ghp_… / github_pat_…），请检查是否复制完整。', 422);
            }
            $next['token'] = $tokenIn;
        }
        $next['updated_at'] = date('c');
        if (!folio_github_save_config($next)) {
            folio_fail('无法写入 data/config.php，请检查 data/ 目录写入权限。', 500);
        }
        folio_json_out(['ok' => true, 'github' => folio_github_public()]);
        break;

    case 'github-sync':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $body = folio_read_json();
        $cur = folio_github_config($cfg);
        $userIn = isset($body['user']) && is_string($body['user']) ? folio_github_clean_user($body['user']) : '';
        $user = $userIn !== '' ? $userIn : $cur['user'];
        if ($user === '') {
            folio_fail('请先填写 GitHub 用户名（例如 linyao-example）。', 422);
        }
        if (!folio_github_user_valid($user)) {
            folio_fail('GitHub 用户名格式不正确：只能包含字母、数字与连字符（例如 linyao-example）。', 422);
        }
        $tokenIn = isset($body['token']) && is_string($body['token']) ? trim($body['token']) : '';
        if ($tokenIn !== '' && !folio_github_token_valid($tokenIn)) {
            folio_fail('GitHub 令牌格式不正确：应为个人访问令牌（ghp_… / github_pat_…），请检查是否复制完整。', 422);
        }
        $token = $tokenIn !== '' ? $tokenIn : $cur['token'];
        $includeForks = !empty($body['includeForks']);
        $overwrite = !empty($body['overwrite']);
        $res = folio_github_sync($user, $includeForks, $token);
        if (empty($res['ok'])) {
            folio_fail((string)($res['error'] ?? '从 GitHub 获取仓库失败'), 422);
        }
        // 同步成功：记住本次的偏好与令牌（令牌只在服务器端保存，不含明文返回）
        $next = $cur;
        $next['user'] = (string)($res['user']['login'] ?? $user);
        $next['include_forks'] = $includeForks;
        $next['overwrite'] = $overwrite;
        $next['token'] = $token;
        $next['updated_at'] = date('c');
        folio_github_save_config($next);
        folio_json_out(['ok' => true, 'result' => $res, 'github' => folio_github_public()]);
        break;

    case 'update':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        if (empty($_FILES['zip']) || !is_array($_FILES['zip'])) {
            $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
            if ($len > 0 && empty($_FILES) && empty($_POST)) {
                folio_fail('上传内容超过了服务器限制（post_max_size = ' . ini_get('post_max_size') . '）。请在宝塔 / php.ini 把 post_max_size 与 upload_max_filesize 调到 64M 后重试。', 413);
            }
            folio_fail('没有收到更新压缩包。', 422);
        }
        $f = $_FILES['zip'];
        $err = (int)($f['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($err !== UPLOAD_ERR_OK) {
            $codes = [
                UPLOAD_ERR_INI_SIZE => '更新包超过服务器上传限制（upload_max_filesize = ' . ini_get('upload_max_filesize') . '，post_max_size = ' . ini_get('post_max_size') . '）。请在宝塔 / php.ini 调到 64M 后重试。',
                UPLOAD_ERR_FORM_SIZE => '更新包超过表单大小限制。',
                UPLOAD_ERR_PARTIAL => '更新包只上传了一部分，请重试。',
                UPLOAD_ERR_NO_FILE => '没有选择更新包。',
                UPLOAD_ERR_NO_TMP_DIR => '服务器缺少临时目录。',
                UPLOAD_ERR_CANT_WRITE => '服务器无法写入磁盘，请检查临时目录权限。',
                UPLOAD_ERR_EXTENSION => '上传被 PHP 扩展中止。',
            ];
            folio_fail($codes[$err] ?? ('上传失败（错误码 ' . $err . '）'), 422);
        }
        $tmp = (string)($f['tmp_name'] ?? '');
        if ($tmp === '' || !is_uploaded_file($tmp)) {
            folio_fail('无效的上传文件。', 422);
        }
        $size = (int)($f['size'] ?? 0);
        if ($size <= 0) {
            folio_fail('压缩包是空的。', 422);
        }
        if ($size > LINYAO_MAX_UPDATE_BYTES) {
            folio_fail('更新包不能超过 64 MB。', 422);
        }
        $magic = (string)@file_get_contents($tmp, false, null, 0, 4);
        if (strpos($magic, 'PK') !== 0) {
            folio_fail('这不是有效的 ZIP 压缩包。', 422);
        }
        if (!folio_dir_writable(folio_data_dir())) {
            folio_fail('data/ 目录不可写，无法暂存更新文件。', 500);
        }
        $work = folio_data_dir() . '/tmp-update-' . bin2hex(random_bytes(5));
        $workDir = $work . '/pkg';
        if (!@mkdir($workDir, 0700, true)) {
            folio_fail('无法创建临时目录，请检查 data/ 目录权限。', 500);
        }
        try {
            $result = folio_zip_extract($tmp, $workDir);
        } catch (Throwable $e) {
            folio_rmdir($work);
            folio_fail('更新包无法使用：' . $e->getMessage(), 422);
        }
        $required = ['index.html', 'admin/lib.php', 'admin/api.php', 'admin/index.php', 'admin/admin.js', 'mailer.php'];
        $missing = [];
        foreach ($required as $req) {
            if (!is_file($workDir . '/' . $req)) {
                $missing[] = $req;
            }
        }
        if ($missing) {
            folio_rmdir($work);
            folio_fail('这不是完整的整站更新包，缺少：' . implode('、', $missing), 422);
        }
        $newVersion = folio_update_detect_version($workDir);
        $root = folio_root();

        // 写权限预检：只要有目标文件 / 目录写不进去，就在改动任何文件之前整体取消（避免只更新一半）
        $blocked = [];
        foreach ($result['files'] as $rel) {
            if (!folio_update_can_write($root, $rel)) {
                $blocked[] = $rel;
            }
        }
        if ($blocked) {
            folio_rmdir($work);
            folio_fail(folio_update_perm_message($root, $blocked, '站点文件没有写入权限，更新已取消（没有改动任何文件）'), 500, [
                'failed' => $blocked,
                'failedCount' => count($blocked),
                'blocked' => true,
                'updated' => 0,
                'version' => FOLIO_VERSION,
            ]);
        }

        // 覆盖前把将被替换的小文件（≤ 2 MB）备份到 data/backups/files-时间/，只保留最近 3 份
        $backupName = 'files-' . date('Ymd-His');
        $backupDir = folio_data_dir() . '/backups/' . $backupName;
        $backedUp = 0;
        foreach ($result['files'] as $rel) {
            $old = $root . '/' . $rel;
            if (is_file($old) && (int)@filesize($old) <= 2097152) {
                $dst = $backupDir . '/' . $rel;
                $d = dirname($dst);
                if ((is_dir($d) || @mkdir($d, 0755, true)) && @copy($old, $dst)) {
                    $backedUp++;
                }
            }
        }
        if ($backedUp === 0) {
            folio_rmdir($backupDir);
            $backupName = '';
        } else {
            $allBackups = glob(folio_data_dir() . '/backups/files-*');
            if (is_array($allBackups) && count($allBackups) > 3) {
                sort($allBackups);
                foreach (array_slice($allBackups, 0, count($allBackups) - 3) as $old) {
                    folio_rmdir($old);
                }
            }
        }

        // 覆盖程序与页面文件（data/、uploads/ 已在解压阶段跳过，不会触碰用户数据）
        $copied = 0;
        $bytes = 0;
        $failed = [];
        foreach ($result['files'] as $rel) {
            $src = $workDir . '/' . $rel;
            $dst = $root . '/' . $rel;
            if (folio_update_place($src, $dst)) {
                $copied++;
                $bytes += (int)@filesize($dst);
            } else {
                $failed[] = $rel;
            }
        }
        folio_rmdir($work);
        folio_ensure_protection_files();
        // 首次升级到带博客的版本时，把示例博客数据复制为 data/blog.json（不覆盖已有内容）；
        // 这里直接写文件：当前请求里加载的还是旧版 lib.php，不能依赖新版函数。
        if (!is_file($root . '/data/blog.json') && is_file($root . '/admin/blog-seed.json')) {
            @copy($root . '/admin/blog-seed.json', $root . '/data/blog.json');
        }
        // 旧版 data/.htaccess 只放行了 site.json，这里补上 blog.json（新版 lib 在后台下次加载数据时也会自动升级）
        $dataHt = $root . '/data/.htaccess';
        $oldHt = is_file($dataHt) ? (string)@file_get_contents($dataHt) : '';
        if (strpos($oldHt, '^(site|blog)') === false) {
            @file_put_contents(
                $dataHt,
                "# 只允许前台读取 site.json 与 blog.json；config.php、backups/ 与临时文件一律禁止外部访问\n"
                . "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n"
                . "<FilesMatch \"^(site|blog)\\.json$\">\n  <IfModule mod_authz_core.c>\n    Require all granted\n  </IfModule>\n  <IfModule !mod_authz_core.c>\n    Order allow,deny\n    Allow from all\n  </IfModule>\n</FilesMatch>\n"
            );
        }
        if (function_exists('opcache_reset')) {
            @opcache_reset();
        }
        clearstatcache();

        if ($failed) {
            folio_fail(folio_update_perm_message($root, $failed, '部分文件写入失败'), 500, [
                'updated' => $copied,
                'failed' => $failed,
                'failedCount' => count($failed),
                'version' => $newVersion !== '' ? $newVersion : FOLIO_VERSION,
            ]);
        }
        folio_json_out([
            'ok' => true,
            'fromVersion' => FOLIO_VERSION,
            'version' => $newVersion !== '' ? $newVersion : FOLIO_VERSION,
            'updated' => $copied,
            'bytes' => $bytes,
            'backup' => $backupName,
            'backedUp' => $backedUp,
            'skipped' => array_slice($result['skipped'], 0, 40),
            'skippedCount' => count($result['skipped']),
            'ignored' => array_slice($result['bad'], 0, 20),
            'ignoredCount' => count($result['bad']),
        ]);
        break;

    case 'delete-file':
        folio_require_auth($authed);
        folio_require_csrf($csrf);
        if ($method !== 'POST') {
            folio_fail('请求方式不正确', 405);
        }
        $body = folio_read_json();
        $rel = str_replace('\\', '/', is_scalar($body['path'] ?? null) ? (string)$body['path'] : '');
        if (!preg_match('#^uploads/[a-z0-9][a-z0-9_-]*\.(webp|jpg|jpeg|png)$#', $rel)) {
            folio_fail('只能删除 uploads/ 目录下由后台上传的图片。', 422);
        }
        $real = realpath(folio_root() . '/' . $rel);
        $dir = realpath(folio_uploads_dir());
        if ($real !== false && $dir !== false && strpos($real, $dir . DIRECTORY_SEPARATOR) === 0) {
            $ok = @unlink($real);
            folio_json_out(['ok' => $ok, 'deleted' => $ok ? $rel : null]);
        }
        folio_json_out(['ok' => true, 'deleted' => null]);
        break;

    default:
        folio_fail('未知操作。', 404);
}
