<?php
declare(strict_types=1);

/**
 * LINYAO 个人站 × 摄影集后台 · 公共函数
 * 只依赖 PHP 自带扩展（json / session），不需要数据库，也不需要 GD 或 fileinfo。
 * 兼容 PHP 7.4 及以上。
 *
 * 数据结构（data/site.json，version 2）：
 *   - 摄影数据：works / viewfinder / journey（与 v1 相同）
 *   - 页面内容：site / home / projects / projectsPage / skills / servicePage / stats /
 *               social / followPage / aboutPage / contactPage / qrcodePage / photoPage
 *   - 布局：layout（每个页面板块的先后顺序 order 与隐藏列表 hidden）/ nav（主导航栏目顺序）
 *   旧版 site.json（只有摄影数据）读取时会自动用 admin/seed.json 补齐页面内容的默认值。
 *
 * 博客数据单独存放在 data/blog.json（version 1）：page（博客页文案）/ categories / posts（Markdown 正文）。
 * 缺失时从 admin/blog-seed.json 复制；备份在 data/backups/blog-*.json。
 */

const FOLIO_VERSION = '3.1.0';
const LINYAO_MAX_WORKS = 120;
const LINYAO_MAX_UPLOAD_BYTES = 12582912; // 12 MB / 张（摄影作品）
const LINYAO_MAX_IMAGE_BYTES = 6291456;   // 6 MB / 张（页面内容图片）
const LINYAO_MAX_UPDATE_BYTES = 67108864; // 64 MB（更新压缩包）
const LINYAO_UPDATE_MAX_TOTAL = 268435456; // 解压后总大小上限 256 MB
const LINYAO_UPDATE_MAX_FILE = 83886080;   // 解压后单文件上限 80 MB
const LINYAO_UPDATE_MAX_ENTRIES = 5000;    // 压缩包内条目数上限

/* --------------------------------------------------------------------------
   路径
   -------------------------------------------------------------------------- */
function folio_root(): string
{
    return dirname(__DIR__);
}

function folio_data_dir(): string
{
    return folio_root() . '/data';
}

function folio_uploads_dir(): string
{
    return folio_root() . '/uploads';
}

function folio_config_path(): string
{
    return folio_data_dir() . '/config.php';
}

function folio_site_path(): string
{
    return folio_data_dir() . '/site.json';
}

function folio_seed_path(): string
{
    return __DIR__ . '/seed.json';
}

function folio_blog_path(): string
{
    return folio_data_dir() . '/blog.json';
}

function folio_blog_seed_path(): string
{
    return __DIR__ . '/blog-seed.json';
}

/* --------------------------------------------------------------------------
   安装状态与配置
   -------------------------------------------------------------------------- */
function folio_load_config(): ?array
{
    $path = folio_config_path();
    if (!is_file($path)) {
        return null;
    }
    $cfg = @include $path;
    if (!is_array($cfg) || empty($cfg['installed']) || empty($cfg['password_hash'])) {
        return null;
    }
    return $cfg;
}

function folio_is_installed(): bool
{
    return folio_load_config() !== null;
}

function folio_is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') {
        return true;
    }
    if (isset($_SERVER['SERVER_PORT']) && (string)$_SERVER['SERVER_PORT'] === '443') {
        return true;
    }
    if (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https') {
        return true;
    }
    return false;
}

/* --------------------------------------------------------------------------
   外链图床（v3.1.0 起支持任意 HTTP 图床；Pixora 为内置推荐驱动）
   配置保存在 data/config.php 的 pixora 字段：
     enabled / driver（pixora | custom）/ base_url / token /
     custom{field, headers, fields, url_path} / updated_at / last_ok_at
   - driver=pixora：base_url 为 Pixora 站点地址或完整接口地址，token 为 pxi_ / pxr_ 令牌；
   - driver=custom：base_url 为完整上传接口地址（POST multipart/form-data），token 可选
     （填写后按 Authorization: Bearer 发送），custom 里可配置文件字段名、附加请求头、
     附加表单字段，以及返回 JSON 中图片地址的路径（留空表示响应正文就是直链）。
   令牌与附加请求头 / 表单字段只保存在服务器端，不会写进 site.json / blog.json，也不返回给前台。
   通过本站上传到 Pixora 的媒体记录在 data/pixora-media.json（url → { id, base, at }），
   用于在保存更改时清理不再被引用的旧图（仅 Pixora 的 pxi_ 接入令牌有删除权限；自定义图床不自动删除）。
   -------------------------------------------------------------------------- */
function folio_pixora_ledger_path(): string
{
    return folio_data_dir() . '/pixora-media.json';
}

/** 自定义图床的默认附加配置。 */
function folio_pixora_default_custom(): array
{
    return ['field' => 'file', 'headers' => '', 'fields' => '', 'url_path' => 'url'];
}

/**
 * 读取图床配置（缺省字段自动补齐；旧版只有 enabled / base_url / token 的配置视为 Pixora 驱动）。
 *
 * @param array<string, mixed>|null $cfg
 * @return array{enabled:bool, driver:string, base_url:string, token:string, custom:array{field:string, headers:string, fields:string, url_path:string}, updated_at:string, last_ok_at:string}
 */
function folio_pixora_config(?array $cfg = null): array
{
    if ($cfg === null) {
        $cfg = folio_load_config();
    }
    $p = is_array($cfg) && isset($cfg['pixora']) && is_array($cfg['pixora']) ? $cfg['pixora'] : [];
    $c = isset($p['custom']) && is_array($p['custom']) ? $p['custom'] : [];
    $def = folio_pixora_default_custom();
    $custom = [
        'field' => isset($c['field']) && is_string($c['field']) && $c['field'] !== '' ? $c['field'] : $def['field'],
        'headers' => isset($c['headers']) && is_string($c['headers']) ? $c['headers'] : '',
        'fields' => isset($c['fields']) && is_string($c['fields']) ? $c['fields'] : '',
        'url_path' => isset($c['url_path']) && is_string($c['url_path']) ? $c['url_path'] : $def['url_path'],
    ];
    return [
        'enabled' => !empty($p['enabled']),
        'driver' => isset($p['driver']) && $p['driver'] === 'custom' ? 'custom' : 'pixora',
        'base_url' => isset($p['base_url']) && is_string($p['base_url']) ? trim($p['base_url']) : '',
        'token' => isset($p['token']) && is_string($p['token']) ? trim($p['token']) : '',
        'custom' => $custom,
        'updated_at' => isset($p['updated_at']) && is_string($p['updated_at']) ? $p['updated_at'] : '',
        'last_ok_at' => isset($p['last_ok_at']) && is_string($p['last_ok_at']) ? $p['last_ok_at'] : '',
    ];
}

function folio_pixora_token_kind(string $token): string
{
    if (strpos($token, 'pxi_') === 0) {
        return 'pxi';
    }
    if (strpos($token, 'pxr_') === 0) {
        return 'pxr';
    }
    return '';
}

function folio_pixora_token_valid(string $token): bool
{
    return (bool)preg_match('/^(?:pxi|pxr)_[A-Za-z0-9_-]{8,}$/', $token);
}

/** 把令牌打码成 pxi_abc…wxyz 供后台界面显示。 */
function folio_pixora_mask(string $token): string
{
    if ($token === '') {
        return '';
    }
    if (strlen($token) < 16) {
        return '••••';
    }
    return substr($token, 0, 7) . '…' . substr($token, -4);
}

/**
 * 判断主机名是否解析到公网地址：拒绝 localhost / 内网 / 回环 / 链路本地 / 保留地址，
 * 也拒绝无法解析的主机，避免图床地址被用来探测服务器所在内网（SSRF）。
 */
function folio_host_is_public(string $host): bool
{
    $host = strtolower(trim($host, '[]'));
    if ($host === '' || $host === 'localhost' || substr($host, -10) === '.localhost' || substr($host, -6) === '.local' || substr($host, -9) === '.internal' || substr($host, -6) === '.localdomain') {
        return false;
    }
    $ips = [];
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        $ips[] = $host;
    } else {
        $v4 = @gethostbynamel($host);
        if (is_array($v4)) {
            $ips = array_merge($ips, $v4);
        }
        if (function_exists('dns_get_record')) {
            $v6 = @dns_get_record($host, DNS_AAAA);
            if (is_array($v6)) {
                foreach ($v6 as $r) {
                    if (!empty($r['ipv6'])) {
                        $ips[] = (string)$r['ipv6'];
                    }
                }
            }
        }
    }
    if (!$ips) {
        return false;
    }
    foreach ($ips as $ip) {
        $ok = filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
        if ($ok === false) {
            return false;
        }
    }
    return true;
}

/** 规范化站点地址（http/https、无账号信息、无空白、必须指向公网主机），非法返回 null。 */
function folio_pixora_clean_base(string $base): ?string
{
    $base = trim($base);
    if ($base === '' || strlen($base) > 300 || preg_match('/[\s\x00-\x1f"\'<>\\\\]/', $base)) {
        return null;
    }
    if (!preg_match('~^https?://~i', $base)) {
        return null;
    }
    $parts = parse_url($base);
    if (!is_array($parts) || empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])) {
        return null;
    }
    if (!preg_match('~^[A-Za-z0-9.-]+$|^\[[0-9A-Fa-f:]+\]$~', (string)$parts['host'])) {
        return null;
    }
    if (!folio_host_is_public((string)$parts['host'])) {
        return null;
    }
    return rtrim($base, '/');
}

/** 站点根地址的源（scheme://host[:port]），用于判断本地记录是否属于当前 Pixora 站点。 */
function folio_pixora_origin(string $base): string
{
    $parts = parse_url(trim($base));
    if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
        return '';
    }
    $origin = strtolower((string)$parts['scheme']) . '://' . strtolower((string)$parts['host']);
    if (!empty($parts['port'])) {
        $origin .= ':' . (int)$parts['port'];
    }
    return $origin;
}

/**
 * 由站点地址推导媒体接口（同一地址：POST 上传 / GET 列表 / DELETE {接口}/{id}）。
 * 支持站点根地址、完整接口地址（…/api/v1/media 或 …/api/v1/upload）与兼容链接（index.php?r=…）。
 */
function folio_pixora_endpoint(string $base): string
{
    $base = rtrim(trim($base), '/');
    if ($base === '') {
        return '';
    }
    if (preg_match('~/(?:api/v1/(?:media|upload))$~i', $base)) {
        return $base;
    }
    if (preg_match('~[?&]r=(?:%2F|/)api(?:%2F|/)v1(?:%2F|/)(?:media|upload)$~i', $base)) {
        return $base;
    }
    return $base . '/api/v1/media';
}

/** 启用开关打开、地址与必填项齐全时才算生效（Pixora 还要求令牌格式正确；自定义图床令牌可选）。 */
function folio_pixora_active(?array $cfg = null): bool
{
    $p = folio_pixora_config($cfg);
    if (!$p['enabled'] || $p['base_url'] === '') {
        return false;
    }
    if ($p['driver'] === 'custom') {
        return (bool)preg_match('~^https?://~i', $p['base_url']);
    }
    return folio_pixora_token_valid($p['token']);
}

/** 自定义图床的访问令牌（可选）：非空时只能是可打印 ASCII，不含空白与控制字符。 */
function folio_custom_token_valid(string $token): bool
{
    return $token === '' || (strlen($token) <= 500 && (bool)preg_match('/^[\x21-\x7e]+$/', $token));
}

/**
 * 解析自定义图床的附加请求头文本（每行 Name: Value）。
 *
 * @return array{0: array<string, string>|null, 1: string}
 */
function folio_pixora_parse_headers(string $raw): array
{
    $out = [];
    foreach (preg_split('/\r\n|\r|\n/', $raw) ?: [] as $line) {
        $line = trim((string)$line);
        if ($line === '' || $line[0] === '#') {
            continue;
        }
        $pos = strpos($line, ':');
        if ($pos === false) {
            return [null, '附加请求头格式不正确：每行应为「名称: 值」，例如 X-API-Key: 你的密钥。'];
        }
        $name = trim(substr($line, 0, $pos));
        $value = trim(substr($line, $pos + 1));
        if (!preg_match('/^[A-Za-z0-9!#$%&\'*+.^_`|~-]{1,64}$/', $name)) {
            return [null, '附加请求头的名称不合法：' . folio_text($name, 40)];
        }
        $lname = strtolower($name);
        if (in_array($lname, ['host', 'content-length', 'content-type', 'transfer-encoding', 'connection', 'authorization', 'proxy-authorization', 'upgrade', 'expect'], true)) {
            return [null, '附加请求头不能包含 ' . $name . '（Content-Type 由系统设置，Authorization 请使用上方的访问令牌字段）。'];
        }
        if ($value === '' || strlen($value) > 1000 || preg_match('/[\x00-\x08\x0a-\x1f\x7f]/', $value)) {
            return [null, '附加请求头「' . $name . '」的值不合法（不能为空、超过 1000 字符或包含换行 / 控制字符）。'];
        }
        if (count($out) >= 16) {
            return [null, '附加请求头最多 16 行。'];
        }
        $out[$name] = $value;
    }
    return [$out, ''];
}

/**
 * 解析自定义图床的附加表单字段文本（每行 key=value）。
 *
 * @return array{0: array<string, string>|null, 1: string}
 */
function folio_pixora_parse_fields(string $raw): array
{
    $out = [];
    foreach (preg_split('/\r\n|\r|\n/', $raw) ?: [] as $line) {
        $line = trim((string)$line);
        if ($line === '' || $line[0] === '#') {
            continue;
        }
        if (strpos($line, '=') === false) {
            return [null, '附加表单字段格式不正确：每行应为「字段名=值」，例如 token=你的密钥。'];
        }
        [$k, $v] = explode('=', $line, 2);
        $k = trim($k);
        $v = trim($v);
        if (!preg_match('/^[A-Za-z0-9_.\[\]-]{1,64}$/', $k)) {
            return [null, '附加表单字段的名称不合法：' . folio_text($k, 40)];
        }
        if (strlen($v) > 2000 || preg_match('/[\x00-\x1f\x7f]/', $v)) {
            return [null, '附加表单字段「' . $k . '」的值不合法（不能超过 2000 字符或包含换行 / 控制字符）。'];
        }
        if (count($out) >= 20) {
            return [null, '附加表单字段最多 20 行。'];
        }
        $out[$k] = $v;
    }
    return [$out, ''];
}

/** 按点路径读取 JSON 中的标量值，支持数组下标（如 data.links.url、data.0.url 或 data[0].url）。 */
function folio_json_path_value($data, string $path): ?string
{
    $path = trim($path);
    if ($path === '') {
        return null;
    }
    $cur = $data;
    foreach (explode('.', $path) as $seg) {
        if ($seg === '') {
            continue;
        }
        if (preg_match('/^(.*)\[(\d+)\]$/', $seg, $m)) {
            if ($m[1] !== '') {
                if (!is_array($cur) || !array_key_exists($m[1], $cur)) {
                    return null;
                }
                $cur = $cur[$m[1]];
            }
            $idx = (int)$m[2];
            if (!is_array($cur) || !array_key_exists($idx, $cur)) {
                return null;
            }
            $cur = $cur[$idx];
        } elseif (is_array($cur) && array_key_exists($seg, $cur)) {
            $cur = $cur[$seg];
        } else {
            return null;
        }
    }
    return is_string($cur) ? $cur : null;
}

/**
 * 返回给后台界面的图床状态（不含令牌明文）。
 *
 * @param array<string, mixed>|null $cfg
 * @return array<string, mixed>
 */
function folio_pixora_public(?array $cfg = null): array
{
    $p = folio_pixora_config($cfg);
    $ledger = folio_pixora_ledger_load();
    $http = function_exists('curl_init') ? 'curl' : ((bool)filter_var(ini_get('allow_url_fopen'), FILTER_VALIDATE_BOOLEAN) ? 'stream' : '');
    $driver = $p['driver'];
    return [
        'driver' => $driver,
        'enabled' => $p['enabled'],
        'baseUrl' => $p['base_url'],
        'endpoint' => ($driver === 'pixora' && $p['base_url'] !== '') ? folio_pixora_endpoint($p['base_url']) : $p['base_url'],
        'tokenSet' => $p['token'] !== '',
        'tokenMasked' => folio_pixora_mask($p['token']),
        'tokenKind' => $driver === 'pixora' ? folio_pixora_token_kind($p['token']) : ($p['token'] !== '' ? 'bearer' : ''),
        'custom' => $p['custom'],
        'active' => folio_pixora_active($cfg),
        'updatedAt' => $p['updated_at'],
        'lastOkAt' => $p['last_ok_at'],
        'mediaCount' => count($ledger),
        'http' => $http,
        'maxUpload' => LINYAO_MAX_UPLOAD_BYTES,
        'maxImage' => LINYAO_MAX_IMAGE_BYTES,
    ];
}

/**
 * 把 pixora 设置写回 data/config.php（保留管理员密码等其它字段）。
 *
 * @param array<string, mixed> $pixora
 */
function folio_pixora_save_config(array $pixora): bool
{
    $cfg = folio_load_config();
    if ($cfg === null) {
        return false;
    }
    $cfg['pixora'] = $pixora;
    $php = "<?php\n"
        . "// LINYAO 后台配置（由安装向导生成）。\n"
        . "// 忘记密码时：在服务器上删除本文件，再重新打开 admin/install.php 重设密码（不影响已发布的内容）；\n"
        . "// 建议安装完成后删除 admin/install.php，重设密码时再临时上传。\n"
        . "return " . var_export($cfg, true) . ";\n";
    $path = folio_config_path();
    $tmp = $path . '.tmp-' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $php, LOCK_EX) !== false) {
        @chmod($tmp, 0640);
        if (@rename($tmp, $path)) {
            if (function_exists('opcache_invalidate')) {
                @opcache_invalidate($path, true);
            }
            return true;
        }
        @unlink($tmp);
    }
    // Windows 下目标文件被占用时 rename 可能失败，退回原地写入
    $ok = @file_put_contents($path, $php, LOCK_EX) !== false;
    if ($ok) {
        @chmod($path, 0640);
        if (function_exists('opcache_invalidate')) {
            @opcache_invalidate($path, true);
        }
    }
    return $ok;
}

/**
 * @return array<string, array{id:int, base:string, at:string}>
 */
function folio_pixora_ledger_load(): array
{
    $path = folio_pixora_ledger_path();
    $raw = is_file($path) ? @file_get_contents($path) : '';
    $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    $out = [];
    if (is_array($data)) {
        foreach ($data as $url => $entry) {
            if (!is_string($url) || !is_array($entry)) {
                continue;
            }
            $id = (int)($entry['id'] ?? 0);
            if ($id <= 0 || !folio_safe_remote_image_url($url)) {
                continue;
            }
            $out[$url] = [
                'id' => $id,
                'base' => isset($entry['base']) && is_string($entry['base']) ? $entry['base'] : '',
                'at' => isset($entry['at']) && is_string($entry['at']) ? $entry['at'] : '',
            ];
        }
    }
    return $out;
}

/**
 * @param array<string, array{id:int, base:string, at:string}> $ledger
 */
function folio_pixora_ledger_save(array $ledger): void
{
    if (count($ledger) > 1000) {
        $ledger = array_slice($ledger, -1000, null, true);
    }
    $json = json_encode((object)$ledger, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if (is_string($json)) {
        @file_put_contents(folio_pixora_ledger_path(), $json . "\n", LOCK_EX);
    }
}

function folio_pixora_ledger_add(string $url, int $id, string $base): void
{
    if ($id <= 0 || !folio_safe_remote_image_url($url)) {
        return;
    }
    $ledger = folio_pixora_ledger_load();
    $ledger[$url] = ['id' => $id, 'base' => folio_pixora_origin($base), 'at' => date('c')];
    folio_pixora_ledger_save($ledger);
}

/**
 * 最小 HTTP 客户端：优先 cURL，其次 allow_url_fopen 流上下文（PHP 7.4+）。
 *
 * @param string[] $headers
 * @return array{ok:bool, status:int, body:string, error:string}
 */
function folio_http_request(string $method, string $url, array $headers = [], ?string $body = null, int $timeout = 20): array
{
    $method = strtoupper($method);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch === false) {
            return ['ok' => false, 'status' => 0, 'body' => '', 'error' => '无法初始化 HTTP 客户端'];
        }
        $opts = [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => min(8, $timeout),
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
        ];
        if ($body !== null) {
            $opts[CURLOPT_POSTFIELDS] = $body;
        }
        curl_setopt_array($ch, $opts);
        $res = curl_exec($ch);
        $err = $res === false ? (string)curl_error($ch) : '';
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ['ok' => $res !== false, 'status' => $status, 'body' => is_string($res) ? $res : '', 'error' => $err];
    }
    if (!filter_var(ini_get('allow_url_fopen'), FILTER_VALIDATE_BOOLEAN)) {
        return ['ok' => false, 'status' => 0, 'body' => '', 'error' => '服务器未启用 PHP cURL 或 allow_url_fopen，无法连接外部接口'];
    }
    $ctx = stream_context_create([
        'http' => [
            'method' => $method,
            'header' => implode("\r\n", $headers),
            'content' => $body === null ? '' : $body,
            'timeout' => $timeout,
            'ignore_errors' => true,
            'follow_location' => 0,
            'max_redirects' => 0,
            'protocol_version' => 1.1,
        ],
        'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
    ]);
    $res = @file_get_contents($url, false, $ctx);
    $status = 0;
    if (isset($http_response_header) && is_array($http_response_header)) {
        foreach ($http_response_header as $h) {
            if (is_string($h) && preg_match('~^HTTP/\S+\s+(\d{3})~', $h, $m)) {
                $status = (int)$m[1];
            }
        }
    }
    return [
        'ok' => $res !== false,
        'status' => $status,
        'body' => is_string($res) ? $res : '',
        'error' => $res === false ? '网络请求失败（无法连接或证书校验失败）' : '',
    ];
}

/**
 * 通过 Pixora 接入接口上传一张本地临时图片（POST 媒体接口，字段 file，Authorization: Bearer）。
 *
 * @return array{ok:bool, error?:string, status?:int, url?:string, thumb?:string, id?:int, width?:int, height?:int, bytes?:int}
 */
function folio_pixora_upload(string $baseUrl, string $token, string $filePath, string $filename, string $mime, int $timeout = 30): array
{
    $endpoint = folio_pixora_endpoint($baseUrl);
    if ($endpoint === '') {
        return ['ok' => false, 'error' => '尚未填写 Pixora 站点地址'];
    }
    $data = is_file($filePath) && is_readable($filePath) ? @file_get_contents($filePath) : false;
    if ($data === false) {
        return ['ok' => false, 'error' => '待上传的图片文件不可读'];
    }
    $safeName = preg_replace('/[^A-Za-z0-9._-]/', '_', $filename);
    if (!is_string($safeName) || $safeName === '') {
        $safeName = 'image';
    }
    $boundary = '----FolioMail' . bin2hex(random_bytes(12));
    $body = "--{$boundary}\r\n"
        . 'Content-Disposition: form-data; name="file"; filename="' . $safeName . "\"\r\n"
        . 'Content-Type: ' . $mime . "\r\n\r\n"
        . $data . "\r\n"
        . "--{$boundary}--\r\n";
    $res = folio_http_request('POST', $endpoint, [
        'Authorization: Bearer ' . $token,
        'Accept: application/json',
        'Content-Type: multipart/form-data; boundary=' . $boundary,
        'Content-Length: ' . strlen($body),
    ], $body, $timeout);
    if (!$res['ok']) {
        return ['ok' => false, 'error' => '无法连接到 Pixora：' . ($res['error'] !== '' ? $res['error'] : '网络错误')];
    }
    $status = (int)$res['status'];
    $payload = json_decode($res['body'], true);
    if (!is_array($payload) || $status < 200 || $status >= 300 || empty($payload['ok']) || !isset($payload['data']) || !is_array($payload['data'])) {
        $msg = is_array($payload) && isset($payload['error']) ? (string)$payload['error'] : ('HTTP ' . $status);
        return ['ok' => false, 'status' => $status, 'error' => 'Pixora 返回错误：' . $msg];
    }
    $d = $payload['data'];
    $url = isset($d['url']) && is_string($d['url']) ? trim($d['url']) : '';
    $safeUrl = folio_safe_remote_image_url($url);
    if ($safeUrl === null) {
        return ['ok' => false, 'status' => $status, 'error' => 'Pixora 返回的图片地址无效'];
    }
    return [
        'ok' => true,
        'status' => $status,
        'url' => $safeUrl,
        'thumb' => isset($d['thumb_url']) && is_string($d['thumb_url']) ? $d['thumb_url'] : '',
        'id' => isset($d['id']) ? (int)$d['id'] : 0,
        'width' => isset($d['width']) ? (int)$d['width'] : 0,
        'height' => isset($d['height']) ? (int)$d['height'] : 0,
        'bytes' => isset($d['size']) ? (int)$d['size'] : 0,
    ];
}

/**
 * 上传一张本地临时图片到自定义 HTTP 图床接口（POST multipart/form-data，任意兼容接口）。
 * 支持自定义文件字段名、附加表单字段、附加请求头、可选 Bearer 令牌，以及从 JSON 路径或纯文本响应里取图片直链。
 *
 * @param array<string, mixed> $cfg folio_pixora_config() 的返回值（driver=custom）
 * @return array{ok:bool, error?:string, status?:int, url?:string, id?:int, via?:string}
 */
function folio_custom_upload(array $cfg, string $filePath, string $filename, string $mime, int $timeout = 30): array
{
    $endpoint = folio_pixora_clean_base((string)($cfg['base_url'] ?? ''));
    if ($endpoint === null) {
        return ['ok' => false, 'error' => '尚未填写有效的上传接口地址（需为 http/https 公网地址）'];
    }
    $data = is_file($filePath) && is_readable($filePath) ? @file_get_contents($filePath) : false;
    if ($data === false) {
        return ['ok' => false, 'error' => '待上传的图片文件不可读'];
    }
    $safeName = preg_replace('/[^A-Za-z0-9._-]/', '_', $filename);
    if (!is_string($safeName) || $safeName === '') {
        $safeName = 'image';
    }
    $custom = is_array($cfg['custom'] ?? null) ? $cfg['custom'] : folio_pixora_default_custom();
    $field = (string)($custom['field'] ?? 'file');
    [$extraFields] = folio_pixora_parse_fields((string)($custom['fields'] ?? ''));
    [$extraHeaders] = folio_pixora_parse_headers((string)($custom['headers'] ?? ''));
    $extraFields = is_array($extraFields) ? $extraFields : [];
    $extraHeaders = is_array($extraHeaders) ? $extraHeaders : [];

    $boundary = '----FolioBed' . bin2hex(random_bytes(12));
    $body = '';
    foreach ($extraFields as $k => $v) {
        $body .= "--{$boundary}\r\n"
            . 'Content-Disposition: form-data; name="' . $k . "\"\r\n\r\n"
            . $v . "\r\n";
    }
    $body .= "--{$boundary}\r\n"
        . 'Content-Disposition: form-data; name="' . $field . '"; filename="' . $safeName . "\"\r\n"
        . 'Content-Type: ' . $mime . "\r\n\r\n"
        . $data . "\r\n"
        . "--{$boundary}--\r\n";

    $hasAccept = false;
    foreach (array_keys($extraHeaders) as $hn) {
        if (strtolower((string)$hn) === 'accept') {
            $hasAccept = true;
        }
    }
    $headers = [];
    if (!$hasAccept) {
        $headers[] = 'Accept: application/json, text/plain, */*';
    }
    $token = (string)($cfg['token'] ?? '');
    if ($token !== '') {
        $headers[] = 'Authorization: Bearer ' . $token;
    }
    foreach ($extraHeaders as $hn => $hv) {
        $headers[] = $hn . ': ' . $hv;
    }
    $headers[] = 'Content-Type: multipart/form-data; boundary=' . $boundary;
    $headers[] = 'Content-Length: ' . strlen($body);

    $res = folio_http_request('POST', $endpoint, $headers, $body, $timeout);
    if (!$res['ok']) {
        return ['ok' => false, 'error' => '无法连接到图床：' . ($res['error'] !== '' ? $res['error'] : '网络错误')];
    }
    $status = (int)$res['status'];
    $raw = (string)$res['body'];
    $payload = json_decode($raw, true);
    $upstreamMsg = '';
    if (is_array($payload)) {
        foreach (['message', 'msg', 'error', 'reason', 'detail'] as $k) {
            if (isset($payload[$k]) && is_string($payload[$k]) && $payload[$k] !== '') {
                $upstreamMsg = folio_text($payload[$k], 160);
                break;
            }
        }
    }
    if ($status < 200 || $status >= 300) {
        return ['ok' => false, 'status' => $status, 'error' => '图床返回错误（HTTP ' . $status . '）' . ($upstreamMsg !== '' ? '：' . $upstreamMsg : '')];
    }
    $urlPath = trim((string)($custom['url_path'] ?? ''));
    if ($urlPath !== '') {
        if (!is_array($payload)) {
            return ['ok' => false, 'status' => $status, 'error' => '图床返回的不是 JSON（HTTP ' . $status . '）；如果接口直接返回图片直链，请把「图片地址路径」留空。'];
        }
        $url = folio_json_path_value($payload, $urlPath);
        if ($url === null || trim($url) === '') {
            return ['ok' => false, 'status' => $status, 'error' => '在图床返回的 JSON 中找不到图片地址（路径：' . $urlPath . '）' . ($upstreamMsg !== '' ? '：' . $upstreamMsg : '') . '；请检查「图片地址路径」设置。'];
        }
    } else {
        $plain = trim($raw);
        // 有些接口即使配置为纯文本也会返回带引号的直链
        $url = $plain;
    }
    $url = trim($url, " \t\n\r\0\x0B\"'");
    if (strpos($url, '//') === 0) {
        $url = (string)(parse_url($endpoint, PHP_URL_SCHEME) ?: 'https') . ':' . $url;
    } elseif ($url !== '' && $url[0] === '/') {
        $url = folio_pixora_origin($endpoint) . $url;
    }
    $safeUrl = folio_safe_remote_image_url($url);
    if ($safeUrl === null) {
        return ['ok' => false, 'status' => $status, 'error' => '图床返回的图片地址无效：' . folio_text($url, 120)];
    }
    return ['ok' => true, 'status' => $status, 'url' => $safeUrl, 'id' => 0, 'via' => 'custom'];
}

/**
 * 按当前图床配置上传图片（driver=pixora 走 Pixora 接口，driver=custom 走通用 HTTP 接口）。
 *
 * @return array{ok:bool, error?:string, status?:int, url?:string, thumb?:string, id?:int, width?:int, height?:int, bytes?:int, via?:string}
 */
function folio_storage_upload(string $filePath, string $filename, string $mime, int $timeout = 30): array
{
    $p = folio_pixora_config();
    if ($p['driver'] === 'custom') {
        return folio_custom_upload($p, $filePath, $filename, $mime, $timeout);
    }
    $res = folio_pixora_upload($p['base_url'], $p['token'], $filePath, $filename, $mime, $timeout);
    if (!empty($res['ok'])) {
        $res['via'] = 'pixora';
    }
    return $res;
}

/** 删除 Pixora 媒体（DELETE {媒体接口}/{id}），成功或已不存在（404）返回 true。 */
function folio_pixora_delete_media(string $baseUrl, string $token, int $id, int $timeout = 15): bool
{
    if ($id <= 0) {
        return false;
    }
    $endpoint = folio_pixora_endpoint($baseUrl);
    if ($endpoint === '') {
        return false;
    }
    $res = folio_http_request('DELETE', $endpoint . '/' . $id, [
        'Authorization: Bearer ' . $token,
        'Accept: application/json',
    ], null, $timeout);
    return $res['ok'] && in_array((int)$res['status'], [200, 404], true);
}

/**
 * 测试 Pixora 连接与令牌：pxi_ 接入令牌调用媒体列表确认；pxr_ 令牌只能上传，只确认站点接口可达。
 *
 * @return array{ok:bool, error?:string, message?:string, total?:int, kind?:string, status?:int}
 */
function folio_pixora_test(string $baseUrl, string $token): array
{
    $base = folio_pixora_clean_base($baseUrl);
    if ($base === null) {
        return ['ok' => false, 'error' => '请填写有效的 Pixora 站点地址（以 http:// 或 https:// 开头，例如 https://img.example.com）。'];
    }
    $endpoint = folio_pixora_endpoint($base);
    $kind = folio_pixora_token_kind($token);
    if ($kind === '') {
        return ['ok' => false, 'error' => '请填写 Pixora 接入令牌（以 pxi_ 或 pxr_ 开头）。'];
    }
    if ($kind === 'pxi') {
        if (!folio_pixora_token_valid($token)) {
            return ['ok' => false, 'error' => '接入令牌格式不正确：pxi_ 后面的字符太少，请检查是否复制完整。'];
        }
        $url = $endpoint . (strpos($endpoint, '?') === false ? '?' : '&') . 'per_page=1';
        $res = folio_http_request('GET', $url, ['Authorization: Bearer ' . $token, 'Accept: application/json'], null, 15);
        if (!$res['ok']) {
            return ['ok' => false, 'error' => '无法连接到 Pixora：' . ($res['error'] !== '' ? $res['error'] : '网络错误') . '（请检查站点地址与服务器网络）'];
        }
        $status = (int)$res['status'];
        $payload = json_decode($res['body'], true);
        if (!is_array($payload)) {
            return ['ok' => false, 'status' => $status, 'error' => '站点返回的不是 Pixora 接口数据（HTTP ' . $status . '），请检查站点地址。'];
        }
        if ($status === 200 && !empty($payload['ok'])) {
            $total = isset($payload['data']['total']) ? (int)$payload['data']['total'] : 0;
            return ['ok' => true, 'total' => $total, 'kind' => 'pxi', 'message' => '连接成功：接入令牌有效，该接入站点在 Pixora 已有 ' . $total . ' 张图片。'];
        }
        $msg = isset($payload['error']) ? (string)$payload['error'] : ('HTTP ' . $status);
        return ['ok' => false, 'status' => $status, 'error' => 'Pixora 拒绝了请求：' . $msg];
    }
    // pxr_ 个人 API 令牌：只能上传，不带令牌访问一次接口确认站点可达
    $res = folio_http_request('GET', $endpoint, ['Accept: application/json'], null, 15);
    if (!$res['ok']) {
        return ['ok' => false, 'error' => '无法连接到 Pixora：' . ($res['error'] !== '' ? $res['error'] : '网络错误') . '（请检查站点地址与服务器网络）'];
    }
    $payload = json_decode($res['body'], true);
    if (!is_array($payload) || !array_key_exists('ok', $payload)) {
        return ['ok' => false, 'status' => (int)$res['status'], 'error' => '站点返回的不是 Pixora 接口（HTTP ' . (int)$res['status'] . '），请检查站点地址。'];
    }
    return [
        'ok' => true,
        'total' => -1,
        'kind' => 'pxr',
        'message' => '站点可访问：pxr_ 个人 API 令牌只能上传、不能读取媒体列表，无法只读校验，请在保存后首次上传时确认。推荐改用 Pixora「接入系统」为本站创建的 pxi_ 接入令牌。',
    ];
}

/**
 * 递归收集数据里的 http(s) 图片直链（用于清理不再被引用的 Pixora 媒体）。
 *
 * @param mixed $node
 * @param array<string, bool> $set
 */
function folio_pixora_collect_urls($node, array &$set): void
{
    if (is_string($node)) {
        if (preg_match('~^https?://~i', $node)) {
            $set[$node] = true;
        }
        return;
    }
    if (is_array($node)) {
        foreach ($node as $v) {
            folio_pixora_collect_urls($v, $set);
        }
    }
}

/**
 * 保存更改后清理不再被引用的 Pixora 媒体（只处理当前 pxi_ 接入令牌、当前站点下由本站上传并记录在清单里的直链）。
 *
 * @param array<string, mixed> $oldSite
 * @param array<string, mixed> $oldBlog
 * @param array<string, mixed> $newSite
 * @param array<string, mixed> $newBlog
 * @return string[] 已从 Pixora 删除的图片直链
 */
function folio_pixora_cleanup(array $oldSite, array $oldBlog, array $newSite, array $newBlog): array
{
    $cfg = folio_pixora_config();
    if ($cfg['driver'] !== 'pixora' || $cfg['base_url'] === '' || folio_pixora_token_kind($cfg['token']) !== 'pxi') {
        return [];
    }
    $ledger = folio_pixora_ledger_load();
    if (!$ledger) {
        return [];
    }
    $old = [];
    $new = [];
    folio_pixora_collect_urls([$oldSite, $oldBlog], $old);
    folio_pixora_collect_urls([$newSite, $newBlog], $new);
    $origin = folio_pixora_origin($cfg['base_url']);
    $removed = [];
    $changed = false;
    foreach (array_keys($old) as $url) {
        if (isset($new[$url]) || !isset($ledger[$url])) {
            continue;
        }
        $entry = $ledger[$url];
        if ($entry['base'] === '' || $entry['base'] !== $origin) {
            continue; // 不是当前 Pixora 站点上传的媒体，不动
        }
        if (folio_pixora_delete_media($cfg['base_url'], $cfg['token'], $entry['id'])) {
            unset($ledger[$url]);
            $removed[] = $url;
            $changed = true;
        }
    }
    if ($changed) {
        folio_pixora_ledger_save($ledger);
    }
    return $removed;
}

/* --------------------------------------------------------------------------
   GitHub 项目同步（v2.8.0）
   读取 GitHub 用户的公开仓库（GET /users/{user} 与 /users/{user}/repos），
   映射为后台「内容数据 → 项目作品」的字段；由后台合并进 projects 草稿，点「保存更改」才写入。
   同步偏好（用户名 / 是否含 Fork / 是否覆盖文字 / 可选令牌）保存在 data/config.php 的 github 字段，
   令牌只在服务器端使用，不返回明文。测试时可用环境变量 FOLIO_GITHUB_API_BASE 指向本地 mock 接口。
   -------------------------------------------------------------------------- */
function folio_github_config(?array $cfg = null): array
{
    if ($cfg === null) {
        $cfg = folio_load_config();
    }
    $g = is_array($cfg) && isset($cfg['github']) && is_array($cfg['github']) ? $cfg['github'] : [];
    return [
        'user' => isset($g['user']) && is_string($g['user']) ? trim($g['user']) : '',
        'include_forks' => !empty($g['include_forks']),
        'overwrite' => !empty($g['overwrite']),
        'token' => isset($g['token']) && is_string($g['token']) ? trim($g['token']) : '',
        'updated_at' => isset($g['updated_at']) && is_string($g['updated_at']) ? $g['updated_at'] : '',
    ];
}

function folio_github_token_valid(string $token): bool
{
    return (bool)preg_match('/^(?:gh[pousr]_[A-Za-z0-9_]{16,240}|github_pat_[A-Za-z0-9_]{20,240})$/', $token);
}

/** 把 GitHub 令牌打码成 ghp_abc…wxyz 供后台界面显示。 */
function folio_github_mask(string $token): string
{
    if ($token === '') {
        return '';
    }
    if (strlen($token) < 16) {
        return '••••';
    }
    return substr($token, 0, 7) . '…' . substr($token, -4);
}

/**
 * 返回给后台界面的同步偏好（不含令牌明文）。
 *
 * @param array<string, mixed>|null $cfg
 * @return array<string, mixed>
 */
function folio_github_public(?array $cfg = null): array
{
    $g = folio_github_config($cfg);
    return [
        'user' => $g['user'],
        'includeForks' => $g['include_forks'],
        'overwrite' => $g['overwrite'],
        'tokenSet' => $g['token'] !== '',
        'tokenMasked' => folio_github_mask($g['token']),
        'updatedAt' => $g['updated_at'],
        'apiBase' => folio_github_api_base() === 'https://api.github.com' ? 'https://api.github.com' : 'custom',
    ];
}

/**
 * 把 github 同步偏好写回 data/config.php（保留管理员密码、pixora 等其它字段）。
 *
 * @param array<string, mixed> $github
 */
function folio_github_save_config(array $github): bool
{
    $cfg = folio_load_config();
    if ($cfg === null) {
        return false;
    }
    $cfg['github'] = $github;
    $php = "<?php\n"
        . "// LINYAO 后台配置（由安装向导生成）。\n"
        . "// 忘记密码时：在服务器上删除本文件，再重新打开 admin/install.php 重设密码（不影响已发布的内容）；\n"
        . "// 建议安装完成后删除 admin/install.php，重设密码时再临时上传。\n"
        . "return " . var_export($cfg, true) . ";\n";
    $path = folio_config_path();
    $tmp = $path . '.tmp-' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $php, LOCK_EX) !== false) {
        @chmod($tmp, 0640);
        if (@rename($tmp, $path)) {
            if (function_exists('opcache_invalidate')) {
                @opcache_invalidate($path, true);
            }
            return true;
        }
        @unlink($tmp);
    }
    $ok = @file_put_contents($path, $php, LOCK_EX) !== false;
    if ($ok) {
        @chmod($path, 0640);
        if (function_exists('opcache_invalidate')) {
            @opcache_invalidate($path, true);
        }
    }
    return $ok;
}

/** GitHub API 根地址（测试可用环境变量 FOLIO_GITHUB_API_BASE 覆盖）。 */
function folio_github_api_base(): string
{
    $env = getenv('FOLIO_GITHUB_API_BASE');
    if (is_string($env) && preg_match('~^https?://[^\s"\'<>]+$~i', $env)) {
        return rtrim($env, '/');
    }
    return 'https://api.github.com';
}

/** 规范化 GitHub 用户名：允许直接粘贴主页链接或 @用户名。 */
function folio_github_clean_user(string $u): string
{
    $u = trim($u);
    $u = preg_replace('~^https?://(?:www\.)?github\.com/~i', '', $u) ?? $u;
    $u = preg_replace('~^(?:www\.)?github\.com/~i', '', $u) ?? $u;
    $u = ltrim($u, '@/');
    $u = preg_replace('~[/?#].*$~', '', $u) ?? $u;
    return trim($u);
}

function folio_github_user_valid(string $u): bool
{
    return (bool)preg_match('/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/', $u);
}

/**
 * 请求 GitHub API（带 User-Agent 与版本头；不跟随重定向；25 秒超时）。
 *
 * @return array{ok:bool, status:int, data?:mixed, error?:string}
 */
function folio_github_get(string $path, string $token = ''): array
{
    $headers = [
        'Accept: application/vnd.github+json',
        'User-Agent: Folio-Site/' . FOLIO_VERSION,
        'X-GitHub-Api-Version: 2022-11-28',
    ];
    if ($token !== '') {
        $headers[] = 'Authorization: Bearer ' . $token;
    }
    $res = folio_http_request('GET', folio_github_api_base() . $path, $headers, null, 25);
    if (!$res['ok'] || (int)$res['status'] === 0) {
        return ['ok' => false, 'status' => 0, 'error' => '无法连接到 GitHub，请检查服务器网络后重试。' . ($res['error'] !== '' ? '（' . $res['error'] . '）' : '')];
    }
    $status = (int)$res['status'];
    $data = json_decode($res['body'], true);
    $msg = is_array($data) && isset($data['message']) && is_string($data['message']) ? $data['message'] : '';
    if ($status === 401) {
        return ['ok' => false, 'status' => 401, 'error' => 'GitHub 令牌无效或已过期，请检查后重试。'];
    }
    if ($status === 404) {
        return ['ok' => false, 'status' => 404, 'error' => 'GitHub 上找不到这个用户（或没有公开仓库），请检查用户名。'];
    }
    if ($status === 403 || $status === 429) {
        if ($status === 429 || stripos($msg, 'rate limit') !== false) {
            return ['ok' => false, 'status' => $status, 'error' => 'GitHub 接口请求次数已达上限（未填写令牌时每小时 60 次），请稍后重试，或在同步栏填写 GitHub 令牌提高限额。'];
        }
        return ['ok' => false, 'status' => $status, 'error' => 'GitHub 拒绝了请求：' . ($msg !== '' ? $msg : ('HTTP ' . $status))];
    }
    if ($status < 200 || $status >= 300 || !is_array($data)) {
        return ['ok' => false, 'status' => $status, 'error' => 'GitHub 返回异常（HTTP ' . $status . '），请稍后重试。'];
    }
    return ['ok' => true, 'status' => $status, 'data' => $data];
}

/**
 * 把一个 GitHub 仓库映射成后台「项目作品」字段（与 FORMS.projectlist 的字段一一对应）。
 *
 * @param array<string, mixed> $r GitHub /users/{user}/repos 返回的单个仓库
 * @return array<string, mixed>|null
 */
function folio_github_map_repo(array $r, string $login): ?array
{
    $name = trim((string)(is_scalar($r['name'] ?? null) ? $r['name'] : ''));
    $htmlUrl = trim((string)(is_scalar($r['html_url'] ?? null) ? $r['html_url'] : ''));
    if ($name === '' || !preg_match('~^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$~i', $htmlUrl)) {
        return null;
    }
    $full = trim((string)(is_scalar($r['full_name'] ?? null) ? $r['full_name'] : ($login . '/' . $name)));
    if (!preg_match('~^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$~', $full)) {
        $full = $login . '/' . $name;
    }
    $desc = trim((string)(is_scalar($r['description'] ?? null) ? $r['description'] : ''));
    $lang = trim((string)(is_scalar($r['language'] ?? null) ? $r['language'] : ''));
    $topics = [];
    if (isset($r['topics']) && is_array($r['topics'])) {
        foreach ($r['topics'] as $t) {
            if (!is_scalar($t)) {
                continue;
            }
            $t = folio_text($t, 24);
            if ($t !== '' && !in_array($t, $topics, true)) {
                $topics[] = $t;
            }
            if (count($topics) >= 6) {
                break;
            }
        }
    }
    $stars = max(0, (int)($r['stargazers_count'] ?? 0));
    $forks = max(0, (int)($r['forks_count'] ?? 0));
    $pushed = (string)(is_scalar($r['pushed_at'] ?? null) ? $r['pushed_at'] : '');
    $pushedDate = preg_match('/^\d{4}-\d{2}-\d{2}/', $pushed, $m) ? $m[0] : '';

    $slug = strtolower($name);
    $slug = preg_replace('/[^a-z0-9]+/', '-', $slug) ?? '';
    $slug = trim(substr(trim($slug, '-'), 0, 24), '-');
    if ($slug === '') {
        $slug = 'repo';
    }

    $nameT = folio_text($name, 30);
    $tagline = $desc !== '' ? folio_text($desc, 80) : folio_text($name . ' · GitHub 开源仓库', 80);
    $text = $desc !== '' ? folio_text($desc, 600) : $tagline;
    $techParts = [];
    if ($lang !== '') {
        $techParts[] = folio_text($lang, 24);
    }
    foreach ($topics as $t) {
        if (count($techParts) >= 4) {
            break;
        }
        $techParts[] = $t;
    }
    $tech = folio_text(implode(' · ', $techParts), 60);

    // 按名称 / 主题 / 简介猜一个中文分类（已有项目同步时不会改分类）
    $hint = strtolower($name . ' ' . implode(' ', $topics) . ' ' . $desc);
    $cat = '开源项目';
    $catRules = [
        '图床' => '/图床|image[-_ ]?host|imagehost|picture|pic[-_ ]?upload|uploader/u',
        '邮件服务' => '/邮箱|邮件|mail|smtp/u',
        '身份认证' => '/oidc|oauth|\biam\b|auth|sso|登录|身份/u',
        '基础设施' => '/mirror|proxy|relay|中继|镜像|releases?/u',
        '开放接口' => '/随机|random|图源|api/u',
        '创意实验' => '/量子|quantum|game|游戏/u',
        '摄影' => '/gallery|相册|摄影|photo|travel/u',
    ];
    foreach ($catRules as $label => $re) {
        if (preg_match($re, $hint)) {
            $cat = $label;
            break;
        }
    }

    $tag = folio_text('GITHUB · ' . strtoupper($lang !== '' ? $lang : 'OPEN SOURCE'), 40);
    // 规格行顺序：Stars / 更新 / 语言 / 主页 / 入口（已有项目合并时只改同名的行，自定义行保留）
    $specs = [];
    $specs[] = ['k' => 'Stars', 'v' => $stars . ' Stars' . ($forks > 0 ? ' · ' . $forks . ' Forks' : '')];
    if ($pushedDate !== '') {
        $specs[] = ['k' => '更新', 'v' => $pushedDate];
    }
    if ($lang !== '') {
        $specs[] = ['k' => '语言', 'v' => folio_text($lang, 30)];
    }
    $home = trim((string)(is_scalar($r['homepage'] ?? null) ? $r['homepage'] : ''));
    if ($home !== '') {
        if (!preg_match('~^https?://~i', $home)) {
            $home = 'https://' . ltrim($home, '/');
        }
        if (folio_safe_remote_image_url($home) !== null || filter_var($home, FILTER_VALIDATE_URL) !== false) {
            $specs[] = ['k' => '主页', 'v' => folio_text($home, 120)];
        }
    }
    $specs[] = ['k' => '入口', 'v' => folio_text('[github.com/' . $full . '](' . $htmlUrl . ')', 200)];
    $specs = array_slice($specs, 0, 6);

    $owner = preg_replace('/[^A-Za-z0-9_.-]/', '', (string)(strstr($full, '/', true) ?: $login));
    if (!is_string($owner) || $owner === '') {
        $owner = $login;
    }
    $og = 'https://opengraph.githubassets.com/1/' . rawurlencode($owner) . '/' . rawurlencode($name);

    return [
        'id' => $slug,
        'name' => $nameT,
        'em' => folio_text(strtoupper($lang !== '' ? $lang : 'REPO'), 24),
        'cat' => $cat,
        'tag' => $tag,
        'tagline' => $tagline,
        'tech' => $tech,
        'text' => $text,
        'specs' => $specs,
        'linkLabel' => folio_text('在 GitHub 查看 ' . $name, 40),
        'linkHref' => $htmlUrl,
        'img' => $og,
        'imgAlt' => folio_text($name . ($desc !== '' ? '：' . $desc : ''), 140),
        'imgW' => 1200,
        'imgH' => 600,
        'stage' => 'ink',
        'contain' => true,
        'home' => false,
        'barName' => $nameT,
        'barText' => folio_text($tagline, 40),
        'barRight' => folio_text('github.com/' . $full, 60),
        'repo' => [
            'full_name' => $full,
            'html_url' => $htmlUrl,
            'name' => $name,
            'description' => folio_text($desc, 200),
            'language' => $lang,
            'stars' => $stars,
            'forks' => $forks,
            'topics' => $topics,
            'pushed_at' => $pushed,
            'updated_at' => (string)(is_scalar($r['updated_at'] ?? null) ? $r['updated_at'] : ''),
            'fork' => !empty($r['fork']),
            'archived' => !empty($r['archived']),
            'homepage' => $home,
        ],
    ];
}

/**
 * 读取 GitHub 用户的公开仓库并映射为项目字段（按 Stars 降序、再按最近推送）。
 *
 * @return array<string, mixed>
 */
function folio_github_sync(string $user, bool $includeForks = false, string $token = ''): array
{
    $user = folio_github_clean_user($user);
    if (!folio_github_user_valid($user)) {
        return ['ok' => false, 'error' => 'GitHub 用户名格式不正确：只能包含字母、数字与连字符（例如 linyao-example）。'];
    }
    $prof = folio_github_get('/users/' . rawurlencode($user), $token);
    if (empty($prof['ok'])) {
        return ['ok' => false, 'error' => (string)($prof['error'] ?? '读取 GitHub 用户失败')];
    }
    $p = is_array($prof['data']) ? $prof['data'] : [];
    $login = isset($p['login']) && is_string($p['login']) && $p['login'] !== '' ? $p['login'] : $user;
    $repos = folio_github_get('/users/' . rawurlencode($login) . '/repos?per_page=100&type=owner&sort=updated', $token);
    if (empty($repos['ok'])) {
        return ['ok' => false, 'error' => (string)($repos['error'] ?? '读取 GitHub 仓库失败')];
    }
    $list = is_array($repos['data']) ? $repos['data'] : [];
    $total = count($list);
    $items = [];
    $skippedForks = 0;
    $skippedOther = 0;
    foreach ($list as $r) {
        if (!is_array($r)) {
            continue;
        }
        if (!empty($r['fork']) && !$includeForks) {
            $skippedForks++;
            continue;
        }
        $item = folio_github_map_repo($r, $login);
        if ($item === null) {
            $skippedOther++;
            continue;
        }
        $items[] = $item;
    }
    usort($items, static function (array $a, array $b): int {
        $sa = (int)($a['repo']['stars'] ?? 0);
        $sb = (int)($b['repo']['stars'] ?? 0);
        if ($sa !== $sb) {
            return $sb <=> $sa;
        }
        return strcmp((string)($b['repo']['pushed_at'] ?? ''), (string)($a['repo']['pushed_at'] ?? ''));
    });
    return [
        'ok' => true,
        'user' => [
            'login' => $login,
            'name' => isset($p['name']) && is_string($p['name']) ? $p['name'] : '',
            'html_url' => isset($p['html_url']) && is_string($p['html_url']) ? $p['html_url'] : ('https://github.com/' . $login),
            'public_repos' => isset($p['public_repos']) ? (int)$p['public_repos'] : $total,
        ],
        'total' => $total,
        'truncated' => $total >= 100,
        'skippedForks' => $skippedForks,
        'skippedOther' => $skippedOther,
        'items' => $items,
    ];
}

/* --------------------------------------------------------------------------
   目录 / 环境
   -------------------------------------------------------------------------- */
function folio_bytes(string $v): int
{
    $v = trim($v);
    if ($v === '') {
        return 0;
    }
    $unit = strtolower($v[strlen($v) - 1]);
    $n = (float)$v;
    if ($unit === 'g') {
        return (int)($n * 1073741824);
    }
    if ($unit === 'm') {
        return (int)($n * 1048576);
    }
    if ($unit === 'k') {
        return (int)($n * 1024);
    }
    return (int)$n;
}

function folio_dir_writable(string $dir): bool
{
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    return is_dir($dir) && is_writable($dir);
}

/**
 * 返回环境检查项：level = fail（必须通过）/ warn（建议项，不阻止安装）。
 *
 * @return array<int, array<string, mixed>>
 */
function folio_env_checks(): array
{
    $dataDir = folio_dir_writable(folio_data_dir());
    $uploadsDir = folio_dir_writable(folio_uploads_dir());
    $cfgOk = !is_file(folio_config_path()) || is_writable(folio_config_path());
    $upMax = folio_bytes((string)ini_get('upload_max_filesize'));
    $postMax = folio_bytes((string)ini_get('post_max_size'));
    $https = folio_is_https();
    $uploadsOn = (bool)filter_var(ini_get('file_uploads'), FILTER_VALIDATE_BOOLEAN) || (string)ini_get('file_uploads') === '1';

    return [
        [
            'label' => 'PHP 版本 ≥ 7.4',
            'detail' => '当前 ' . PHP_VERSION,
            'ok' => PHP_VERSION_ID >= 70400,
            'level' => 'fail',
        ],
        [
            'label' => 'JSON 扩展',
            'detail' => function_exists('json_encode') ? '可用' : '缺失',
            'ok' => function_exists('json_encode'),
            'level' => 'fail',
        ],
        [
            'label' => 'Session 支持',
            'detail' => function_exists('session_start') ? '可用' : '缺失',
            'ok' => function_exists('session_start'),
            'level' => 'fail',
        ],
        [
            'label' => '文件上传',
            'detail' => $uploadsOn ? '已开启' : '未开启（php.ini 中 file_uploads = On）',
            'ok' => $uploadsOn,
            'level' => 'fail',
        ],
        [
            'label' => 'data/ 目录可写',
            'detail' => $dataDir ? '可写' : '不可写：请给 data/ 目录写入权限（宝塔：文件 → 权限 → 755，所有者 www）',
            'ok' => $dataDir,
            'level' => 'fail',
        ],
        [
            'label' => 'uploads/ 目录可写',
            'detail' => $uploadsDir ? '可写' : '不可写：请给 uploads/ 目录写入权限（宝塔：文件 → 权限 → 755，所有者 www）',
            'ok' => $uploadsDir,
            'level' => 'fail',
        ],
        [
            'label' => 'data/config.php 可写',
            'detail' => $cfgOk ? '可写' : '文件存在但不可写，请调整 data/ 目录权限',
            'ok' => $cfgOk,
            'level' => 'fail',
        ],
        [
            'label' => '上传体积限制',
            'detail' => 'upload_max_filesize = ' . ini_get('upload_max_filesize') . '，post_max_size = ' . ini_get('post_max_size') . '。后台会在浏览器里自动压缩图片（单张通常 1.5 MB 以内），建议不低于 4M / 8M。',
            'ok' => ($upMax >= 4194304 && $postMax >= 8388608),
            'level' => 'warn',
        ],
        [
            'label' => 'HTTPS',
            'detail' => $https ? '已启用' : '当前为 HTTP 访问，后台密码会明文传输；上线后建议给站点开启 HTTPS。',
            'ok' => $https,
            'level' => 'warn',
        ],
    ];
}

/**
 * @param array<int, array<string, mixed>> $checks
 */
function folio_checks_pass(array $checks): bool
{
    foreach ($checks as $c) {
        if (($c['level'] ?? '') === 'fail' && empty($c['ok'])) {
            return false;
        }
    }
    return true;
}

function folio_ensure_protection_files(): void
{
    $dataHt = folio_data_dir() . '/.htaccess';
    $oldHt = is_file($dataHt) ? (string)@file_get_contents($dataHt) : '';
    // data/site.json 与 data/blog.json 需要被前台页面读取；其余（config.php、backups/、临时文件）一律禁止外部访问
    $grant = "<IfModule mod_authz_core.c>\n    Require all granted\n  </IfModule>\n  <IfModule !mod_authz_core.c>\n    Order allow,deny\n    Allow from all\n  </IfModule>";
    $wantHt = "# 只允许前台读取 site.json 与 blog.json；config.php、backups/ 与临时文件一律禁止外部访问\n"
        . "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n"
        . "<FilesMatch \"^(site|blog)\\.json$\">\n  " . $grant . "\n</FilesMatch>\n";
    // 旧版 .htaccess 只放行了 site.json（或注释乱码），缺少 blog.json 放行时自动升级
    if (!is_file($dataHt) || strpos($oldHt, 'blog.json') === false || strpos($oldHt, '^(site|blog)') === false) {
        @file_put_contents($dataHt, $wantHt);
    }
    $upHt = folio_uploads_dir() . '/.htaccess';
    if (!is_file($upHt)) {
        @file_put_contents($upHt, "# 上传目录只存放图片：禁止执行任何脚本\n<FilesMatch \"\\.(php|phtml|phar|php[0-9]?|pl|py|cgi|sh|asp|aspx|jsp)$\">\n  <IfModule mod_authz_core.c>\n    Require all denied\n  </IfModule>\n  <IfModule !mod_authz_core.c>\n    Order allow,deny\n    Deny from all\n  </IfModule>\n</FilesMatch>\nRemoveHandler .php .phtml .phar .php3 .php4 .php5 .php7 .php8\nRemoveType .php .phtml .phar\nOptions -ExecCGI -Indexes\nAddType text/plain .php .phtml .phar\n");
    }
    foreach ([folio_data_dir(), folio_uploads_dir()] as $dir) {
        $idx = $dir . '/index.html';
        if (!is_file($idx)) {
            @file_put_contents($idx, '');
        }
    }
}

/* --------------------------------------------------------------------------
   Session / 输出
   -------------------------------------------------------------------------- */
function folio_admin_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $base = str_replace('\\', '/', dirname((string)($_SERVER['SCRIPT_NAME'] ?? '/admin/api.php')));
    $path = rtrim($base, '/') . '/';
    if ($path === '' || $path === '//') {
        $path = '/';
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('folio_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => $path,
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => folio_is_https(),
    ]);
    session_start();
}

/* --------------------------------------------------------------------------
   登录限速（按 IP 持久化，不依赖会话 Cookie，重启 PHP 后仍有效）
   记录保存在 data/tmp-login-throttle.json（被 data/.htaccess 屏蔽，更新包与打包都会忽略）
   -------------------------------------------------------------------------- */
const FOLIO_LOGIN_MAX_FAILS = 5;
const FOLIO_LOGIN_LOCK_SECONDS = 600;
const FOLIO_LOGIN_WINDOW_SECONDS = 3600;

function folio_login_throttle_path(): string
{
    return folio_data_dir() . '/tmp-login-throttle.json';
}

function folio_login_client_ip(): string
{
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    return filter_var($ip, FILTER_VALIDATE_IP) ? $ip : 'unknown';
}

/**
 * 在排他锁内读-改-写限速记录。
 *
 * @param callable(array<string, array{fails:int, last:int, until:int}>): array<string, array{fails:int, last:int, until:int}> $fn
 * @return mixed
 */
function folio_login_throttle_tx(callable $fn)
{
    $dir = folio_data_dir();
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    $path = folio_login_throttle_path();
    $fh = @fopen($path, 'c+');
    if (!$fh) {
        return $fn([]);
    }
    $result = null;
    if (@flock($fh, LOCK_EX)) {
        $raw = stream_get_contents($fh);
        $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
        if (!is_array($data)) {
            $data = [];
        }
        $now = time();
        foreach ($data as $ip => $row) {
            if (!is_array($row) || ($now - (int)($row['last'] ?? 0)) > FOLIO_LOGIN_WINDOW_SECONDS) {
                unset($data[$ip]);
            }
        }
        $next = $fn($data);
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, (string)json_encode((object)$next, JSON_UNESCAPED_SLASHES));
        fflush($fh);
        flock($fh, LOCK_UN);
        $result = $next;
    }
    fclose($fh);
    return $result;
}

/** 返回 0 表示可以尝试登录；否则返回还要等待的秒数。 */
function folio_login_throttle_wait(string $ip): int
{
    $out = folio_login_throttle_tx(function (array $data): array {
        return $data;
    });
    $until = is_array($out) && isset($out[$ip]['until']) ? (int)$out[$ip]['until'] : 0;
    return max(0, $until - time());
}

function folio_login_throttle_fail(string $ip): void
{
    folio_login_throttle_tx(function (array $data) use ($ip): array {
        $row = $data[$ip] ?? ['fails' => 0, 'last' => 0, 'until' => 0];
        $row['fails'] = (int)($row['fails'] ?? 0) + 1;
        $row['last'] = time();
        if ($row['fails'] >= FOLIO_LOGIN_MAX_FAILS) {
            $row['until'] = time() + FOLIO_LOGIN_LOCK_SECONDS;
            $row['fails'] = 0;
        }
        $data[$ip] = $row;
        return $data;
    });
}

function folio_login_throttle_clear(string $ip): void
{
    folio_login_throttle_tx(function (array $data) use ($ip): array {
        unset($data[$ip]);
        return $data;
    });
}

/**
 * @param mixed $data
 */
function folio_json_out($data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function folio_fail(string $message, int $code = 400, array $extra = []): void
{
    folio_json_out(array_merge(['ok' => false, 'error' => $message], $extra), $code);
}

/**
 * @return array<string, mixed>
 */
function folio_read_json(): array
{
    $raw = file_get_contents('php://input');
    if (!is_string($raw) || $raw === '') {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function folio_h(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/* --------------------------------------------------------------------------
   默认值（admin/seed.json）与合并
   -------------------------------------------------------------------------- */
/**
 * @return array<string, mixed>
 */
function folio_seed_defaults(): array
{
    static $cache = null;
    if (is_array($cache)) {
        return $cache;
    }
    $raw = is_file(folio_seed_path()) ? file_get_contents(folio_seed_path()) : '';
    $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    $cache = is_array($data) ? $data : [];
    return $cache;
}

/**
 * 兼容 PHP 7.4 的“是否为列表数组”判断。
 *
 * @param mixed $a
 */
function folio_is_list($a): bool
{
    if (!is_array($a)) {
        return false;
    }
    if ($a === []) {
        return true;
    }
    return array_keys($a) === range(0, count($a) - 1);
}

/**
 * 用默认值补齐缺失的键（列表整体以数据为准，不逐项合并）。
 *
 * @param mixed $data
 * @param mixed $defaults
 * @return mixed
 */
function folio_merge_defaults($data, $defaults)
{
    if (!is_array($defaults)) {
        return $data === null ? $defaults : $data;
    }
    if (!is_array($data)) {
        return $defaults;
    }
    if (folio_is_list($defaults)) {
        return count($data) ? $data : $defaults;
    }
    $out = $data;
    foreach ($defaults as $k => $dv) {
        if (!array_key_exists($k, $out) || $out[$k] === null) {
            $out[$k] = $dv;
        } elseif (is_array($dv) && !folio_is_list($dv) && is_array($out[$k])) {
            $out[$k] = folio_merge_defaults($out[$k], $dv);
        }
    }
    return $out;
}

/* --------------------------------------------------------------------------
   数据读写
   -------------------------------------------------------------------------- */

/**
 * 读取 data/site.json；缺失时从 admin/seed.json 复制一份。
 * 旧版数据（只有 works / viewfinder / journey）会自动补齐页面内容的默认值，方便后台直接另存为新版。
 *
 * @return array<string, mixed>
 */
function folio_read_site(): array
{
    $path = folio_site_path();
    if (!is_file($path) && is_file(folio_seed_path())) {
        @copy(folio_seed_path(), $path);
    }
    $raw = is_file($path) ? file_get_contents($path) : '';
    $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    $data = is_array($data) ? $data : [];
    $defaults = folio_seed_defaults();
    if ($defaults) {
        $data = folio_merge_defaults($data, $defaults);
    }
    return $data;
}

/**
 * 原子写入 data/site.json，并在 data/backups/ 保留最近 10 份备份。
 *
 * @param array<string, mixed> $data
 */
function folio_write_site(array $data): bool
{
    $dir = folio_data_dir();
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
        return false;
    }
    $path = folio_site_path();

    if (is_file($path)) {
        $bdir = $dir . '/backups';
        if (!is_dir($bdir)) {
            @mkdir($bdir, 0755, true);
        }
        if (is_dir($bdir)) {
            $stamp = date('Ymd-His') . '-' . substr((string)microtime(true), -4);
            @copy($path, $bdir . '/site-' . $stamp . '.json');
            $backups = glob($bdir . '/site-*.json');
            if (is_array($backups) && count($backups) > 10) {
                sort($backups);
                foreach (array_slice($backups, 0, count($backups) - 10) as $old) {
                    @unlink($old);
                }
            }
        }
    }

    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($json === false) {
        return false;
    }
    $tmp = $path . '.tmp-' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $json . "\n", LOCK_EX) === false) {
        return false;
    }
    if (!@rename($tmp, $path)) {
        @unlink($tmp);
        return false;
    }
    @chmod($path, 0644);
    return true;
}

/* --------------------------------------------------------------------------
   博客数据（data/blog.json）：页面文案 / 分类 / 文章（Markdown）
   -------------------------------------------------------------------------- */

/**
 * @return array<string, mixed>
 */
function folio_blog_seed_defaults(): array
{
    static $cache = null;
    if (is_array($cache)) {
        return $cache;
    }
    $raw = is_file(folio_blog_seed_path()) ? file_get_contents(folio_blog_seed_path()) : '';
    $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    $cache = is_array($data) ? $data : [];
    return $cache;
}

/**
 * 读取 data/blog.json；缺失时从 admin/blog-seed.json 复制一份。
 * 只补齐缺失的顶层键与 page 文案；分类与文章列表以数据为准（空列表也保留为空，不会把示例文章复活）。
 *
 * @return array<string, mixed>
 */
function folio_read_blog(): array
{
    $path = folio_blog_path();
    if (!is_file($path) && is_file(folio_blog_seed_path())) {
        @copy(folio_blog_seed_path(), $path);
    }
    $raw = is_file($path) ? file_get_contents($path) : '';
    $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : null;
    $data = is_array($data) ? $data : [];
    $seed = folio_blog_seed_defaults();
    foreach (['page', 'categories', 'posts'] as $k) {
        if (!array_key_exists($k, $data) || $data[$k] === null || !is_array($data[$k])) {
            $data[$k] = isset($seed[$k]) && is_array($seed[$k]) ? $seed[$k] : [];
        }
    }
    if (!empty($seed['page']) && is_array($seed['page'])) {
        $data['page'] = folio_merge_defaults($data['page'], $seed['page']);
    }
    $data['categories'] = array_values($data['categories']);
    $data['posts'] = array_values($data['posts']);
    $data['version'] = 1;
    return $data;
}

/**
 * 原子写入 data/blog.json，并在 data/backups/ 保留最近 10 份备份。
 *
 * @param array<string, mixed> $data
 */
function folio_write_blog(array $data): bool
{
    $dir = folio_data_dir();
    if (!is_dir($dir) && !@mkdir($dir, 0755, true)) {
        return false;
    }
    $path = folio_blog_path();

    if (is_file($path)) {
        $bdir = $dir . '/backups';
        if (!is_dir($bdir)) {
            @mkdir($bdir, 0755, true);
        }
        if (is_dir($bdir)) {
            $stamp = date('Ymd-His') . '-' . substr((string)microtime(true), -4);
            @copy($path, $bdir . '/blog-' . $stamp . '.json');
            $backups = glob($bdir . '/blog-*.json');
            if (is_array($backups) && count($backups) > 10) {
                sort($backups);
                foreach (array_slice($backups, 0, count($backups) - 10) as $old) {
                    @unlink($old);
                }
            }
        }
    }

    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if ($json === false) {
        return false;
    }
    $tmp = $path . '.tmp-' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $json . "\n", LOCK_EX) === false) {
        return false;
    }
    if (!@rename($tmp, $path)) {
        @unlink($tmp);
        return false;
    }
    @chmod($path, 0644);
    return true;
}

/**
 * 把文章正文（Markdown）粗略转成纯文本，用于自动生成摘要。
 */
function folio_blog_plain(string $md): string
{
    $s = preg_replace('/```[\s\S]*?```/', ' ', $md) ?? $md;
    $s = preg_replace('#<iframe[\s\S]*?</iframe>#i', ' ', $s) ?? $s;
    $s = preg_replace('/!\[[^\]]*\]\([^)]*\)/', ' ', $s) ?? $s;
    $s = preg_replace('/\[([^\]]*)\]\([^)]*\)/', '$1', $s) ?? $s;
    $s = preg_replace('/^\s{0,3}#{1,6}\s+/m', '', $s) ?? $s;
    $s = preg_replace('/^\s*[-*>]\s+/m', '', $s) ?? $s;
    $s = preg_replace('/^\s*\d+\.\s+/m', '', $s) ?? $s;
    $s = preg_replace('/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/m', ' ', $s) ?? $s;
    $s = str_replace(['|', '*', '_', '`', '~', '\\', '>'], ' ', $s);
    $s = preg_replace('/\s+/u', ' ', $s) ?? $s;
    return trim($s);
}

/**
 * 自动摘要：取正文纯文本前 N 个字，尽量在标点处收尾。
 */
function folio_blog_excerpt(string $md, int $max = 112): string
{
    $t = folio_blog_plain($md);
    if ($t === '') {
        return '';
    }
    $head = folio_str_limit($t, $max);
    if (folio_str_limit($t, $max + 1) === $head) {
        return $head;
    }
    if (preg_match('/^(.{50,}?[。！？!?；;])/u', $head, $m)) {
        $head = $m[1];
    }
    $head = preg_replace('/[，、,；;：:\s]+$/u', '', $head) ?? $head;
    return $head . '…';
}

/**
 * 文章 slug：只保留小写字母、数字与连字符；为空时自动生成。
 *
 * @param mixed $raw
 * @param mixed $title
 */
function folio_blog_slug($raw, $title = ''): string
{
    $s = strtolower(trim((string)(is_scalar($raw) ? $raw : '')));
    $s = preg_replace('/[^a-z0-9]+/', '-', $s) ?? '';
    $s = trim($s, '-');
    $s = trim(folio_str_limit($s, 56), '-');
    if ($s !== '' && preg_match('/^[a-z0-9][a-z0-9-]*$/', $s)) {
        return $s;
    }
    return 'post-' . base_convert((string)time(), 10, 36) . '-' . substr(bin2hex(random_bytes(2)), 0, 3);
}

/**
 * 把后台提交的博客数据清洗成可写入 blog.json 的结构。
 *
 * @param array<string, mixed> $in
 * @return array<string, mixed>
 */
function folio_sanitize_blog(array $in): array
{
    $pageRule = ['s', [
        'kicker' => ['t', 16],
        'kickerEn' => ['t', 24],
        'title' => ['t', 80],
        'intro' => ['t', 300, true],
        'emptyTitle' => ['t', 40],
        'emptyText' => ['t', 160],
    ]];
    $page = folio_clean_rule($in['page'] ?? null, $pageRule);

    $colors = ['violet', 'cyan', 'sun', 'coral', 'ink'];
    $catIds = [];
    $cats = [];
    $catsIn = is_array($in['categories'] ?? null) ? $in['categories'] : [];
    foreach ($catsIn as $c) {
        if (!is_array($c) || count($cats) >= 24) {
            continue;
        }
        $id = strtolower(trim((string)(is_scalar($c['id'] ?? null) ? $c['id'] : '')));
        $id = preg_replace('/[^a-z0-9]+/', '-', $id) ?? '';
        $id = trim(folio_str_limit(trim($id, '-'), 32), '-');
        if ($id === '' || isset($catIds[$id])) {
            continue;
        }
        $name = folio_text($c['name'] ?? '', 16);
        if ($name === '') {
            continue;
        }
        $catIds[$id] = true;
        $cats[] = [
            'id' => $id,
            'name' => $name,
            'en' => folio_text($c['en'] ?? '', 24),
            'desc' => folio_text($c['desc'] ?? '', 120),
            'color' => in_array(($c['color'] ?? ''), $colors, true) ? $c['color'] : 'violet',
        ];
    }
    if (!$cats) {
        // 至少保留一个分类，避免文章无处归类
        $cats[] = ['id' => 'other', 'name' => '其他', 'en' => 'MISC', 'desc' => '', 'color' => 'ink'];
        $catIds['other'] = true;
    }

    $posts = [];
    $used = [];
    $postsIn = is_array($in['posts'] ?? null) ? $in['posts'] : [];
    foreach ($postsIn as $p) {
        if (!is_array($p) || count($posts) >= 400) {
            continue;
        }
        $title = folio_text($p['title'] ?? '', 100);
        $slug = folio_blog_slug($p['slug'] ?? '', $title);
        if (isset($used[$slug])) {
            $base = $slug;
            $n = 2;
            while (isset($used[$base . '-' . $n])) {
                $n++;
            }
            $slug = $base . '-' . $n;
        }
        $used[$slug] = true;
        if ($title === '') {
            $title = '未命名文章';
        }
        $content = folio_text($p['content'] ?? '', 60000, true);
        $excerpt = folio_text($p['excerpt'] ?? '', 300);
        if ($excerpt === '') {
            $excerpt = folio_blog_excerpt($content);
        }
        $cat = is_scalar($p['category'] ?? null) ? (string)$p['category'] : '';
        if (!isset($catIds[$cat])) {
            $cat = $cats[0]['id'];
        }
        $tags = [];
        foreach ((is_array($p['tags'] ?? null) ? $p['tags'] : []) as $t) {
            $t = folio_text($t, 16);
            if ($t !== '' && !in_array($t, $tags, true) && count($tags) < 12) {
                $tags[] = $t;
            }
        }
        $date = is_scalar($p['date'] ?? null) ? trim((string)$p['date']) : '';
        if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $dm) || !checkdate((int)$dm[2], (int)$dm[3], (int)$dm[1])) {
            $date = gmdate('Y-m-d');
        }
        $cover = folio_safe_asset_path($p['cover'] ?? '', '');
        $cw = (int)($p['coverW'] ?? 0);
        $ch = (int)($p['coverH'] ?? 0);
        $posts[] = [
            'slug' => $slug,
            'title' => $title,
            'excerpt' => $excerpt,
            'category' => $cat,
            'tags' => $tags,
            'date' => $date,
            'cover' => $cover,
            'coverW' => $cover !== '' && $cw > 0 ? min(8000, $cw) : 0,
            'coverH' => $cover !== '' && $ch > 0 ? min(8000, $ch) : 0,
            'featured' => !empty($p['featured']),
            'content' => $content,
        ];
    }

    return [
        'version' => 1,
        'updatedAt' => gmdate('c'),
        'page' => $page,
        'categories' => $cats,
        'posts' => $posts,
    ];
}

/* --------------------------------------------------------------------------
   清洗 / 校验
   -------------------------------------------------------------------------- */
/**
 * 按「字符」截断 UTF-8 字符串；没有 mbstring / iconv 时用正则兜底，避免把汉字截成半个。
 */
function folio_str_limit(string $s, int $max): string
{
    if ($max <= 0) {
        return '';
    }
    if (function_exists('mb_substr')) {
        return mb_substr($s, 0, $max, 'UTF-8');
    }
    if (function_exists('iconv_substr')) {
        $r = @iconv_substr($s, 0, $max, 'UTF-8');
        if (is_string($r)) {
            return $r;
        }
    }
    if (preg_match_all('/./us', $s, $m) && isset($m[0])) {
        return implode('', array_slice($m[0], 0, $max));
    }
    return $s;
}

/**
 * 文本清洗：去掉控制字符、合并空白（或保留换行）、按字符截断。
 *
 * @param mixed $v
 */
function folio_text($v, int $max, bool $multiline = false): string
{
    $s = is_scalar($v) ? (string)$v : '';
    $s = str_replace(["\r\n", "\r"], "\n", $s);
    if ($multiline) {
        $s = preg_replace('/[^\P{C}\n\t]/u', '', $s) ?? $s;
        $s = preg_replace("/\n{3,}/", "\n\n", $s) ?? $s;
    } else {
        $s = preg_replace('/[\p{C}]+/u', ' ', $s) ?? $s;
        $s = preg_replace('/\s+/u', ' ', $s) ?? $s;
    }
    $s = trim($s);
    return folio_str_limit($s, $max);
}

/**
 * 链接清洗：只做文本清洗，并拒绝 javascript: / data: / vbscript: 等危险协议。
 * 允许站内相对路径（photo.html）、锚点（#works）、mailto: 与 http(s)://。
 *
 * @param mixed $v
 */
function folio_link($v, int $max = 300): string
{
    $s = folio_text($v, $max);
    if ($s === '') {
        return '';
    }
    if (preg_match('/^(javascript|data|vbscript|file):/i', $s)) {
        return '';
    }
    return $s;
}

/**
 * 远程图片直链（如 Pixora 图床返回的 https://…/uploads/xxx.webp）：只接受 http/https 绝对地址，
 * 不含账号信息、空白或 .. 路径段，最长 500 字符。
 *
 * @param mixed $p
 */
function folio_safe_remote_image_url($p): ?string
{
    $p = is_scalar($p) ? trim((string)$p) : '';
    if ($p === '' || strlen($p) > 500 || preg_match('/[\s\x00-\x1f"\'<>\\\\]/', $p)) {
        return null;
    }
    if (!preg_match('~^https?://~i', $p) || strpos($p, '..') !== false) {
        return null;
    }
    $parts = parse_url($p);
    if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])) {
        return null;
    }
    if (!in_array(strtolower((string)$parts['scheme']), ['http', 'https'], true)) {
        return null;
    }
    if (!preg_match('~^[A-Za-z0-9.-]+$|^\[[0-9A-Fa-f:]+\]$~', (string)$parts['host'])) {
        return null;
    }
    if (filter_var($p, FILTER_VALIDATE_URL) === false) {
        return null;
    }
    return $p;
}

/**
 * 摄影作品图片：默认图（assets/images/frames/<slug>-(card|full).*）、后台上传图（uploads/<id>-(card|full).*）
 * 或图床直链（http/https 绝对地址，如 Pixora 返回的图片链接）。
 *
 * @param mixed $p
 */
function folio_safe_image_path($p): ?string
{
    $raw = is_scalar($p) ? trim((string)$p) : '';
    if ($raw === '' || strpos($raw, '..') !== false) {
        return null;
    }
    $remote = folio_safe_remote_image_url($raw);
    if ($remote !== null) {
        return $remote;
    }
    $p = str_replace('\\', '/', $raw);
    if (!preg_match('#^(assets/images/frames/[a-z0-9][a-z0-9-]*-(card|full)\.(webp|jpe?g|png)|uploads/[a-z0-9][a-z0-9_-]*-(card|full)\.(webp|jpe?g|png))$#', $p)) {
        return null;
    }
    return $p;
}

/**
 * 页面内容图片（项目截图、头像、二维码、博客封面等）：assets/images/ 下的静态图（含 frames/、blog/ 子目录）、
 * uploads/ 下的后台上传图，或图床直链（http/https 绝对地址）。
 *
 * @param mixed $p
 * @param string $fallback 不合法时返回的默认值
 */
function folio_safe_asset_path($p, string $fallback = ''): string
{
    $raw = is_scalar($p) ? trim((string)$p) : '';
    if ($raw === '' || strpos($raw, '..') !== false) {
        return $fallback;
    }
    $remote = folio_safe_remote_image_url($raw);
    if ($remote !== null) {
        return $remote;
    }
    $p = str_replace('\\', '/', $raw);
    if (!preg_match('#^(assets/images/(frames/|blog/)?[a-z0-9][a-z0-9_-]*\.(webp|jpe?g|png|gif)|uploads/[a-z0-9][a-z0-9_-]*\.(webp|jpe?g|png|gif))$#', $p)) {
        return $fallback;
    }
    return $p;
}

/**
 * 页面内容的数据结构定义（与 assets/js/main.js 的 DEFAULT_DATA 一一对应）。
 * 规则：['t', 最大字数, 是否多行] 文本；['l', 最大字数] 链接；['b'] 布尔；['n', 最小, 最大] 整数；
 *       ['e', [允许值…]] 枚举；['a', 默认路径] 图片路径；['s', [键 => 规则…]] 对象；
 *       ['l', 元素规则, 最多条数] 列表（第二项为数组时按列表处理）。
 *
 * @return array<string, array<int, mixed>>
 */
function folio_content_schema(): array
{
    $btn = ['s', ['label' => ['t', 24], 'href' => ['l', 160]]];
    $kv = ['s', ['k' => ['t', 24], 'v' => ['t', 200, true]]];
    $link = ['s', ['label' => ['t', 40], 'href' => ['l', 200]]];
    $tone = ['e', ['', 'cyan', 'violet', 'sun', 'coral']];
    $gh = ['s', ['ghKicker' => ['t', 40], 'ghTitle' => ['t', 90], 'ghHref' => ['l', 200]]];

    return [
        'site' => ['s', [
            'brandWord' => ['t', 24],
            'brandCn' => ['t', 24],
            'brandTagline' => ['t', 40],
            'footerAbout' => ['t', 160, true],
            'copyright' => ['t', 80],
            'beian' => ['l', ['s', ['text' => ['t', 80], 'href' => ['l', 200], 'icon' => ['e', ['', 'icp', 'police']]]], 6],
            'footerProjects' => ['l', $link, 12],
            'footerElsewhere' => ['l', $link, 12],
        ]],
        'home' => ['s', [
            'hero' => ['s', [
                'descriptor' => ['t', 60],
                'title1' => ['t', 24],
                'title2' => ['t', 24],
                'en' => ['t', 120],
                'lead' => ['t', 300],
                'btn1' => $btn,
                'btn2' => $btn,
                'field' => ['s', [
                    'kicker' => ['t', 40],
                    'meterLabel' => ['t', 40],
                    'stateStand' => ['t', 16],
                    'stateMoving' => ['t', 16],
                    'stateLie' => ['t', 16],
                    'btnStand' => ['t', 16],
                    'btnLie' => ['t', 16],
                    'hint' => ['t', 30],
                ]],
                'domains' => ['l', ['s', ['title' => ['t', 12], 'text' => ['t', 60]]], 6],
            ]],
            'marqueeEnabled' => ['b'],
            'marquee' => ['l', ['s', ['text' => ['t', 80], 'outline' => ['b']]], 10],
            'aggregateEnabled' => ['b'],
            'aggregate' => ['s', [
                'kicker' => ['t', 16],
                'kickerEn' => ['t', 24],
                'title' => ['t', 80, true],
                'intro' => ['t', 200],
            ]],
            'about' => ['s', [
                'kicker' => ['t', 16],
                'kickerEn' => ['t', 24],
                'title' => ['t', 80, true],
                'intro' => ['t', 200],
                'portraitTag' => ['t', 40],
                'portraitAlt' => ['t', 120],
                'portraitCapL' => ['t', 40],
                'portraitCapR' => ['t', 40],
                'bodyTitle' => ['t', 60],
                'paragraphs' => ['l', ['t', 300, true], 6],
                'facts' => ['l', ['s', ['k' => ['t', 16], 'v' => ['t', 160]]], 10],
                'linkLabel' => ['t', 30],
                'linkHref' => ['l', 120],
            ]],
            'photo' => ['s', [
                'kicker' => ['t', 16],
                'kickerEn' => ['t', 24],
                'title' => ['t', 80, true],
                'intro' => ['t', 300],
                'btn1' => $btn,
                'btn2' => $btn,
            ]],
            'work' => ['s', ['kicker' => ['t', 16], 'kickerEn' => ['t', 24], 'title' => ['t', 80, true], 'intro' => ['t', 300], 'moreLabel' => ['t', 30], 'moreHref' => ['l', 120]]],
            'skills' => ['s', ['kicker' => ['t', 16], 'kickerEn' => ['t', 24], 'title' => ['t', 80, true], 'intro' => ['t', 200], 'moreLabel' => ['t', 30], 'moreHref' => ['l', 120]]],
            'blog' => ['s', ['kicker' => ['t', 16], 'kickerEn' => ['t', 24], 'title' => ['t', 80, true], 'intro' => ['t', 300], 'moreLabel' => ['t', 30], 'moreHref' => ['l', 120]]],
            'follow' => ['s', [
                'kicker' => ['t', 16],
                'kickerEn' => ['t', 24],
                'title' => ['t', 80, true],
                'lead' => ['t', 200],
                'pills' => ['l', ['s', ['label' => ['t', 30], 'href' => ['l', 200], 'external' => ['b']]], 10],
                'qrs' => ['l', ['s', ['img' => ['a', 'assets/images/qr-wechat-placeholder.png'], 'w' => ['n', 16, 4000], 'h' => ['n', 16, 4000], 'alt' => ['t', 80], 'label' => ['t', 16], 'small' => ['t', 16], 'href' => ['l', 200]]], 4],
                'ghKicker' => ['t', 40],
                'ghTitle' => ['t', 90],
                'ghHref' => ['l', 200],
            ]],
            'contact' => ['s', [
                'kicker' => ['t', 16],
                'kickerEn' => ['t', 24],
                'title' => ['t', 80, true],
                'lead' => ['t', 200],
                'emails' => ['l', ['t', 120], 4],
                'mini' => ['l', ['s', ['label' => ['t', 30], 'href' => ['l', 200], 'external' => ['b']]], 6],
                'panelHead' => ['t', 40],
                'panelTitle' => ['t', 80],
                'panelFacts' => ['l', $kv, 8],
                'panelBtn' => ['t', 30],
            ]],
        ]],
        'projects' => ['l', ['s', [
            'id' => ['t', 24],
            'name' => ['t', 30],
            'em' => ['t', 24],
            'tag' => ['t', 40],
            'cat' => ['t', 20],
            'tech' => ['t', 60],
            'tagline' => ['t', 80],
            'text' => ['t', 600, true],
            'specs' => ['l', ['s', ['k' => ['t', 12], 'v' => ['t', 200]]], 6],
            'linkLabel' => ['t', 40],
            'linkHref' => ['l', 200],
            'img' => ['a', 'assets/images/proj-inkgrid.webp'],
            'imgAlt' => ['t', 140],
            'imgW' => ['n', 16, 6000],
            'imgH' => ['n', 16, 6000],
            'stage' => ['e', ['ink', 'violet', 'sun', 'coral', 'ice']],
            'contain' => ['b'],
            'barName' => ['t', 30],
            'barText' => ['t', 40],
            'barRight' => ['t', 60],
            'home' => ['b'],
        ]], 12],
        'projectsPage' => ['s', [
            'metaLeft' => ['t', 60], 'metaRight' => ['t', 60],
            'kicker' => ['t', 16], 'kickerEn' => ['t', 24],
            'title' => ['t', 80, true], 'intro' => ['t', 300, true],
            'ghKicker' => ['t', 40], 'ghTitle' => ['t', 90], 'ghHref' => ['l', 200],
        ]],
        'skills' => ['l', ['s', [
            'key' => ['t', 24],
            'name' => ['t', 12],
            'en' => ['t', 40],
            'level' => ['n', 0, 100],
            'tone' => ['e', ['cyan', 'violet', 'sun', 'coral']],
            'note' => ['t', 80],
            'cardText' => ['t', 300, true],
            'tools' => ['l', ['s', ['name' => ['t', 24], 'level' => ['n', 0, 100]]], 10],
        ]], 8],
        'servicePage' => ['s', [
            'metaLeft' => ['t', 60], 'metaRight' => ['t', 80],
            'kicker' => ['t', 16], 'kickerEn' => ['t', 24],
            'title' => ['t', 100, true], 'intro' => ['t', 300, true],
            'ghKicker' => ['t', 40], 'ghTitle' => ['t', 90], 'ghHref' => ['l', 200],
        ]],
        'stats' => ['l', ['s', [
            'value' => ['n', 0, 9999],
            'pad' => ['n', 0, 4],
            'suffix' => ['t', 8],
            'label' => ['t', 20],
            'en' => ['t', 40],
            'tone' => $tone,
        ]], 6],
        'social' => ['l', ['s', ['name' => ['t', 24], 'en' => ['t', 30], 'href' => ['l', 200], 'external' => ['b']]], 24],
        'followPage' => ['s', [
            'metaLeft' => ['t', 60], 'metaRight' => ['t', 80],
            'kicker' => ['t', 16], 'kickerEn' => ['t', 24],
            'title' => ['t', 80, true], 'intro' => ['t', 300, true],
            'aboutTitle' => ['t', 80, true],
            'aboutParas' => ['l', ['t', 400, true], 6],
            'headTitle' => ['t', 30], 'headMeta' => ['t', 40],
            'moreLabel' => ['t', 30], 'moreHref' => ['l', 200],
            'ghKicker' => ['t', 40], 'ghTitle' => ['t', 90], 'ghHref' => ['l', 200],
        ]],
        'aboutPage' => ['s', [
            'metaLeft' => ['t', 60], 'metaRight' => ['t', 80],
            'kicker' => ['t', 16], 'kickerEn' => ['t', 24],
            'title' => ['t', 80, true], 'intro' => ['t', 300, true],
            'img' => ['a', 'assets/images/me2.png'], 'imgAlt' => ['t', 140],
            'stageCapL' => ['t', 40], 'stageCapR' => ['t', 40],
            'name' => ['t', 24], 'nameEn' => ['t', 24], 'role' => ['t', 60],
            'texts' => ['l', ['t', 400, true], 6],
            'facts' => ['l', ['s', ['k' => ['t', 16], 'v' => ['t', 200, true]]], 10],
            'timeline' => ['l', ['s', [
                'title' => ['t', 16], 'en' => ['t', 30],
                'rows' => ['l', ['s', ['date' => ['t', 24], 'title' => ['t', 40], 'place' => ['t', 24]]], 8],
            ]], 4],
            'quoteText' => ['t', 120], 'quoteCite' => ['t', 80],
            'mini' => ['l', ['s', ['small' => ['t', 16], 'strong' => ['t', 16], 'text' => ['t', 40], 'href' => ['l', 200]]], 8],
        ]],
        'contactPage' => ['s', [
            'lead' => ['t', 300, true],
            'facts' => ['l', ['s', ['k' => ['t', 24], 'v' => ['t', 160, true]]], 8],
            'mini' => ['l', ['s', ['label' => ['t', 30], 'href' => ['l', 200]]], 6],
            'formHead' => ['t', 40], 'formTitle' => ['t', 60], 'formNote' => ['t', 160], 'formSubmit' => ['t', 20],
            'mailTo' => ['t', 120],
        ]],
        'qrcodePage' => ['s', [
            'metaLeft' => ['t', 60], 'metaRight' => ['t', 80],
            'kicker' => ['t', 16], 'kickerEn' => ['t', 24],
            'title' => ['t', 80, true], 'intro' => ['t', 300, true],
            'cards' => ['l', ['s', [
                'key' => ['t', 16], 'label' => ['t', 16],
                'img' => ['a', 'assets/images/qr-wechat-placeholder.png'], 'w' => ['n', 16, 4000], 'h' => ['n', 16, 4000],
                'imgAlt' => ['t', 80], 'title' => ['t', 20], 'text' => ['t', 30], 'tone' => $tone,
            ]], 4],
            'note' => ['t', 300],
        ]],
        'photoPage' => ['s', [
            'kicker' => ['t', 24], 'kickerEn' => ['t', 40], 'eyebrow' => ['t', 100],
            'title1' => ['t', 24], 'title2' => ['t', 30], 'lead' => ['t', 300],
            'btn1' => $btn, 'btn2' => $btn,
            'marks' => ['l', ['s', ['title' => ['t', 12], 'text' => ['t', 60]]], 4],
            'downLabel' => ['t', 16],
            'worksMetaLeft' => ['t', 40], 'worksKicker' => ['t', 16], 'worksKickerEn' => ['t', 24], 'worksTitle' => ['t', 80, true], 'worksIntro' => ['t', 300],
            'aboutMetaLeft' => ['t', 40], 'aboutMetaRight' => ['t', 60], 'aboutKicker' => ['t', 16], 'aboutKickerEn' => ['t', 24], 'aboutTitle' => ['t', 80, true], 'aboutIntro' => ['t', 200],
            'aboutTexts' => ['l', ['t', 400, true], 6],
            'aboutFacts' => ['l', ['s', ['b' => ['t', 12], 'span' => ['t', 24]]], 6],
            'likeCards' => ['l', ['s', ['cat' => ['e', ['landscape', 'architecture', 'city', 'daily']], 'en' => ['t', 24], 'text' => ['t', 120]]], 6],
            'quoteText' => ['t', 120], 'quoteBy' => ['t', 40], 'quoteSign' => ['t', 20],
            'backBtn' => ['t', 20], 'backBtnHref' => ['l', 160], 'backLink' => ['t', 40], 'backLinkHref' => ['l', 160],
        ]],
    ];
}

/**
 * 按数据结构规则递归清洗一个值。
 *
 * @param mixed $val
 * @param array<int, mixed> $rule
 * @return mixed
 */
function folio_clean_rule($val, array $rule)
{
    switch ($rule[0]) {
        case 't':
            return folio_text($val, (int)$rule[1], !empty($rule[2]));
        case 'l':
            // 第二项是数组 → 列表规则 ['l', 元素规则, 最多条数]；否则是链接规则 ['l', 最大字数]
            if (!is_array($rule[1])) {
                return folio_link($val, (int)$rule[1]);
            }
            $src = is_array($val) ? array_values($val) : [];
            $max = (int)($rule[2] ?? 20);
            $out = [];
            foreach ($src as $item) {
                if (count($out) >= $max) {
                    break;
                }
                if ($rule[1][0] === 't') {
                    $s = folio_clean_rule($item, $rule[1]);
                    if ($s !== '') {
                        $out[] = $s;
                    }
                } else {
                    if (!is_array($item)) {
                        continue;
                    }
                    $out[] = folio_clean_rule($item, $rule[1]);
                }
            }
            return $out;
        case 'b':
            return is_bool($val) ? $val : ($val === 1 || $val === '1' ? true : false);
        case 'n':
            $n = is_numeric($val) ? (float)$val : (float)$rule[1];
            $n = max((float)$rule[1], min((float)$rule[2], $n));
            return (int)round($n);
        case 'e':
            return in_array($val, $rule[1], true) ? $val : $rule[1][0];
        case 'a':
            return folio_safe_asset_path($val, (string)($rule[1] ?? ''));
        case 's':
            $src = is_array($val) ? $val : [];
            $out = [];
            foreach ($rule[1] as $k => $sub) {
                $out[$k] = folio_clean_rule(array_key_exists($k, $src) ? $src[$k] : null, $sub);
            }
            return $out;
    }
    return null;
}

/**
 * 把后台提交的整份数据清洗成可写入的 site.json 结构。
 *
 * @param array<string, mixed> $in
 * @return array<string, mixed>
 */
function folio_sanitize_site(array $in): array
{
    $out = [
        'version' => 2,
        'updatedAt' => gmdate('c'),
        'works' => [],
        'viewfinder' => [],
        'journey' => [],
    ];
    $seen = [];

    $worksIn = is_array($in['works'] ?? null) ? $in['works'] : [];
    foreach ($worksIn as $w) {
        if (!is_array($w) || count($out['works']) >= LINYAO_MAX_WORKS) {
            continue;
        }
        $id = strtolower(trim((string)($w['slug'] ?? $w['id'] ?? '')));
        if (!preg_match('/^[a-z0-9][a-z0-9-]{0,47}$/', $id) || isset($seen[$id])) {
            continue;
        }
        $card = folio_safe_image_path($w['card'] ?? '');
        $full = folio_safe_image_path($w['full'] ?? '');
        if ($card === null || $full === null) {
            continue;
        }
        $seen[$id] = true;

        $exifIn = is_array($w['exif'] ?? null) ? array_values($w['exif']) : [];
        $exif = [];
        for ($i = 0; $i < 4; $i++) {
            $exif[] = folio_text($exifIn[$i] ?? '', 24);
        }
        $cw = (int)($w['cw'] ?? 0);
        $ch = (int)($w['ch'] ?? 0);

        $out['works'][] = [
            'slug' => $id,
            'zh' => folio_text($w['zh'] ?? '', 40) ?: '未命名',
            'en' => folio_text($w['en'] ?? '', 60),
            'cat' => in_array(($w['cat'] ?? ''), ['landscape', 'architecture', 'city', 'daily'], true) ? $w['cat'] : 'landscape',
            'place' => folio_text($w['place'] ?? '', 24),
            'spot' => folio_text($w['spot'] ?? '', 24),
            'year' => folio_text($w['year'] ?? '', 12),
            'exif' => $exif,
            'size' => in_array(($w['size'] ?? ''), ['w3', 'w4', 'w5', 'w6', 'w7', 'w8'], true) ? $w['size'] : 'w4',
            'ratio' => in_array(($w['ratio'] ?? ''), ['r32', 'r43', 'r34', 'r45', 'r11', 'r169'], true) ? $w['ratio'] : 'r43',
            'offset' => !empty($w['offset']),
            'cw' => $cw > 0 ? min(8000, $cw) : 1200,
            'ch' => $ch > 0 ? min(8000, $ch) : 900,
            'card' => $card,
            'full' => $full,
            'alt' => folio_text($w['alt'] ?? '', 120),
            'desc' => folio_text($w['desc'] ?? '', 400, true),
        ];
    }

    $vfIn = is_array($in['viewfinder'] ?? null) ? $in['viewfinder'] : [];
    foreach ($vfIn as $id) {
        $id = is_scalar($id) ? (string)$id : '';
        if (isset($seen[$id]) && !in_array($id, $out['viewfinder'], true) && count($out['viewfinder']) < 5) {
            $out['viewfinder'][] = $id;
        }
    }
    if (!$out['viewfinder']) {
        foreach (array_slice($out['works'], 0, 5) as $w) {
            $out['viewfinder'][] = $w['slug'];
        }
    }

    $jIn = is_array($in['journey'] ?? null) ? $in['journey'] : [];
    $rIn = is_array($jIn['route'] ?? null) ? $jIn['route'] : [];

    $stops = [];
    foreach ((is_array($rIn['stops'] ?? null) ? $rIn['stops'] : []) as $s) {
        if (!is_array($s) || count($stops) >= 8) {
            continue;
        }
        $stops[] = [
            'name' => folio_text($s['name'] ?? '', 16),
            'x' => round(min(320.0, max(0.0, (float)($s['x'] ?? 0))), 1),
            'y' => round(min(74.0, max(6.0, (float)($s['y'] ?? 0))), 1),
        ];
    }

    $specs = [];
    foreach ((is_array($jIn['specs'] ?? null) ? $jIn['specs'] : []) as $s) {
        if (!is_array($s) || count($specs) >= 6) {
            continue;
        }
        $specs[] = [
            'k' => folio_text($s['k'] ?? '', 20),
            'v' => folio_text($s['v'] ?? '', 80),
        ];
    }

    $ratios = ['3 / 2', '4 / 3', '3 / 4', '4 / 5', '1 / 1', '16 / 9'];
    $frames = [];
    foreach ((is_array($jIn['frames'] ?? null) ? $jIn['frames'] : []) as $f) {
        if (!is_array($f) || count($frames) >= 8) {
            continue;
        }
        $id = is_scalar($f['slug'] ?? null) ? (string)$f['slug'] : '';
        if (!isset($seen[$id])) {
            continue;
        }
        $frames[] = [
            'slug' => $id,
            'w' => (int)min(760, max(240, (int)($f['w'] ?? 420))),
            'r' => in_array(($f['r'] ?? ''), $ratios, true) ? $f['r'] : '3 / 2',
            'drop' => !empty($f['drop']),
        ];
    }

    $mf = is_scalar($jIn['moreFilter'] ?? null) ? (string)$jIn['moreFilter'] : 'landscape';
    if (!in_array($mf, ['', 'all', 'landscape', 'architecture', 'city', 'daily'], true)) {
        $mf = 'landscape';
    }

    $out['journey'] = [
        'enabled' => !array_key_exists('enabled', $jIn) || !empty($jIn['enabled']),
        'metaLeft' => folio_text($jIn['metaLeft'] ?? '', 80),
        'metaRight' => folio_text($jIn['metaRight'] ?? '', 80),
        'kicker' => folio_text($jIn['kicker'] ?? '', 60),
        'titleLine1' => folio_text($jIn['titleLine1'] ?? '', 24),
        'titleLine2' => folio_text($jIn['titleLine2'] ?? '', 30),
        'accent' => folio_text($jIn['accent'] ?? '', 12),
        'en' => folio_text($jIn['en'] ?? '', 90),
        'desc' => folio_text($jIn['desc'] ?? '', 400, true),
        'route' => [
            'capLeft' => folio_text($rIn['capLeft'] ?? '', 80),
            'capRight' => folio_text($rIn['capRight'] ?? '', 40),
            'stops' => $stops,
        ],
        'specs' => $specs,
        'frames' => $frames,
        'moreText' => folio_text($jIn['moreText'] ?? '', 60),
        'moreFilter' => $mf,
    ];

    // 页面内容（site / home / projects / …）：按 schema 逐项清洗
    foreach (folio_content_schema() as $key => $rule) {
        $out[$key] = folio_clean_rule($in[$key] ?? null, $rule);
    }

    // 页面板块顺序 / 显隐（layout）与主导航栏目顺序（nav）
    $out['layout'] = folio_sanitize_layout($in['layout'] ?? null);
    $out['nav'] = folio_sanitize_nav($in['nav'] ?? null);

    return $out;
}

/**
 * 每个页面的板块 id 与默认顺序（与 assets/js/main.js 的 DEFAULT_DATA.layout、admin/admin.js 的 LAYOUT_PAGES、
 * 前台页面的 data-block 属性一一对应）。键名与页面 <body data-page="…"> 相同。
 *
 * @return array<string, array<int, string>>
 */
function folio_layout_pages(): array
{
    return [
        'home' => ['hero', 'marquee', 'about', 'work', 'photo', 'skills', 'blog', 'stats', 'follow', 'contact'],
        'photo' => ['phero', 'works', 'journey', 'about'],
        'works' => ['hero', 'list', 'more'],
        'service' => ['hero', 'skills', 'github'],
        'about' => ['hero', 'profile', 'timeline', 'quote', 'links'],
        'follow' => ['hero', 'about', 'github'],
        'contact' => ['stage', 'footer'],
        'qrcode' => ['hero', 'cards'],
        'blog' => ['hero', 'list'],
        'article' => ['article', 'related'],
    ];
}

/**
 * 主导航（桌面端 / 手机菜单）的栏目 id 与默认顺序。
 *
 * @return array<int, string>
 */
function folio_nav_ids(): array
{
    return ['home', 'blog', 'works', 'photo', 'service', 'about', 'follow'];
}

/**
 * 清洗板块顺序：只保留本页合法的板块 id（去重），缺失的按默认顺序补在后面；hidden 只保留合法 id。
 *
 * @param mixed $in
 * @return array<string, array{order: array<int, string>, hidden: array<int, string>}>
 */
function folio_sanitize_layout($in): array
{
    $in = is_array($in) ? $in : [];
    $out = [];
    foreach (folio_layout_pages() as $page => $def) {
        $src = isset($in[$page]) && is_array($in[$page]) ? $in[$page] : [];
        $order = [];
        foreach ((is_array($src['order'] ?? null) ? $src['order'] : []) as $id) {
            $id = is_scalar($id) ? (string)$id : '';
            if (in_array($id, $def, true) && !in_array($id, $order, true)) {
                $order[] = $id;
            }
        }
        foreach ($def as $id) {
            if (!in_array($id, $order, true)) {
                $order[] = $id;
            }
        }
        $hidden = [];
        foreach ((is_array($src['hidden'] ?? null) ? $src['hidden'] : []) as $id) {
            $id = is_scalar($id) ? (string)$id : '';
            if (in_array($id, $def, true) && !in_array($id, $hidden, true)) {
                $hidden[] = $id;
            }
        }
        $out[$page] = ['order' => $order, 'hidden' => $hidden];
    }
    return $out;
}

/**
 * 清洗主导航顺序：只保留合法栏目 id（去重），缺失的按默认顺序补在后面。
 *
 * @param mixed $in
 * @return array{order: array<int, string>}
 */
function folio_sanitize_nav($in): array
{
    $in = is_array($in) ? $in : [];
    $def = folio_nav_ids();
    $order = [];
    foreach ((is_array($in['order'] ?? null) ? $in['order'] : []) as $id) {
        $id = is_scalar($id) ? (string)$id : '';
        if (in_array($id, $def, true) && !in_array($id, $order, true)) {
            $order[] = $id;
        }
    }
    foreach ($def as $id) {
        if (!in_array($id, $order, true)) {
            $order[] = $id;
        }
    }
    return ['order' => $order];
}

/**
 * 递归收集数据里引用到的 uploads/ 图片路径（用于保存后清理不再使用的上传图）。
 *
 * @param mixed $node
 * @param array<string, bool> $set
 */
function folio_collect_uploads($node, array &$set): void
{
    if (is_string($node)) {
        if (strpos($node, 'uploads/') === 0 && preg_match('#^uploads/[a-z0-9][a-z0-9_.-]*\.(webp|jpe?g|png|gif)$#', $node)) {
            $set[$node] = true;
        }
        return;
    }
    if (is_array($node)) {
        foreach ($node as $v) {
            folio_collect_uploads($v, $set);
        }
    }
}

/* --------------------------------------------------------------------------
   程序更新（纯 PHP 解压 ZIP，不依赖 zip 扩展；只需要 zlib 的 gzinflate）
   -------------------------------------------------------------------------- */

function folio_rmdir(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }
    $items = @scandir($dir);
    if (is_array($items)) {
        foreach ($items as $it) {
            if ($it === '.' || $it === '..') {
                continue;
            }
            $path = $dir . '/' . $it;
            if (is_dir($path) && !is_link($path)) {
                folio_rmdir($path);
            } else {
                @unlink($path);
            }
        }
    }
    @rmdir($dir);
}

/**
 * 当前 PHP 进程的运行用户（权限不足时用来告诉用户该把站点目录交给谁）。
 */
function folio_process_user(): string
{
    if (function_exists('posix_geteuid') && function_exists('posix_getpwuid')) {
        $u = @posix_getpwuid(@posix_geteuid());
        if (is_array($u) && !empty($u['name'])) {
            return (string)$u['name'];
        }
    }
    foreach (['USER', 'USERNAME', 'LOGNAME'] as $k) {
        $v = getenv($k);
        if (is_string($v) && $v !== '') {
            return $v;
        }
    }
    $name = get_current_user();
    if (is_string($name) && $name !== '') {
        return $name;
    }
    return '未知';
}

/**
 * 某个路径的属主名（拿不到时返回空字符串）。
 */
function folio_path_owner(string $path): string
{
    if (!function_exists('posix_getpwuid')) {
        return '';
    }
    $uid = @fileowner($path);
    if ($uid === false) {
        return '';
    }
    $u = @posix_getpwuid($uid);
    return (is_array($u) && !empty($u['name'])) ? (string)$u['name'] : '';
}

/**
 * 更新前检查：PHP 能否把某个相对路径的目标文件写进去。
 * - 文件已存在：文件本身可写 → 可；否则目录可写时，Linux 下仍可用「临时文件 + rename」原子替换
 *   （Windows 的只读属性会阻止 rename / unlink，所以 Windows 下直接判为不可写）。
 * - 文件不存在：最近的已存在父目录可写即可（必要时创建目录）。
 */
function folio_update_can_write(string $root, string $rel): bool
{
    $dst = $root . '/' . $rel;
    if (is_file($dst)) {
        if (is_writable($dst)) {
            return true;
        }
        if (DIRECTORY_SEPARATOR === '\\') {
            return false;
        }
        return is_writable(dirname($dst));
    }
    if (file_exists($dst)) {
        return false; // 同名目录等异常情况
    }
    $dir = dirname($dst);
    while (!is_dir($dir)) {
        $parent = dirname($dir);
        if ($parent === $dir) {
            break;
        }
        $dir = $parent;
    }
    return is_dir($dir) && is_writable($dir);
}

/**
 * 覆盖单个文件：优先「同目录临时文件 + rename」原子替换（只要求目录可写，不要求旧文件可写）。
 * rename 失败时退回原地直接 copy —— Windows 下正在执行的脚本（后台更新入口 admin/api.php 自身）
 * 不能被 rename 覆盖，但可以原地写入；这里绝不能先删除目标文件，否则会把正在运行的脚本删掉。
 */
function folio_update_place(string $src, string $dst): bool
{
    $dir = dirname($dst);
    if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) {
        return false;
    }
    $tmpDst = $dir . '/.folio-update-' . bin2hex(random_bytes(4)) . '.tmp';
    if (@copy($src, $tmpDst)) {
        if (@rename($tmpDst, $dst)) {
            return true;
        }
        @unlink($tmpDst);
    }
    if (@copy($src, $dst)) {
        return true;
    }
    return false;
}

/**
 * 写权限不足时的报错文案：列出失败文件、当前 PHP 用户与文件属主，并给出宝塔 / SSH 的处理办法。
 *
 * @param array<int, string> $failed
 */
function folio_update_perm_message(string $root, array $failed, string $prefix = '没有写入权限'): string
{
    $all = array_values($failed);
    $n = count($all);
    $shown = array_slice($all, 0, 12);
    $more = $n > count($shown) ? ' 等共 ' . $n . ' 个文件' : '';
    $sample = $root . '/' . ($all[0] ?? '');
    $user = folio_process_user();
    $owner = folio_path_owner(is_file($sample) ? $sample : $root);
    if ($owner === '') {
        $owner = folio_path_owner($root);
    }
    $msg = $prefix . '：' . implode('、', $shown) . $more . '。';
    $msg .= '当前 PHP 运行用户为 ' . $user;
    if ($owner !== '' && $owner !== $user) {
        $msg .= '，而这些文件 / 目录属于 ' . $owner;
    }
    $msg .= '。请在宝塔「文件」里把站点根目录的所有者改为 ' . $user
        . '（勾选「应用到子目录」，目录 755、文件 644；或 SSH 执行 chown -R ' . $user . ':' . $user . ' 站点目录），然后重新上传更新包。';
    return $msg;
}

/**
 * 读取 ZIP 的中央目录（不支持 ZIP64 / 加密 / 分卷）。
 *
 * @return array<int, array{name:string, method:int, crc:int, csize:int, usize:int, offset:int}>
 * @throws RuntimeException
 */
function folio_zip_parse(string $zipPath): array
{
    $fh = @fopen($zipPath, 'rb');
    if (!$fh) {
        throw new RuntimeException('无法读取压缩包。');
    }
    try {
        $size = (int)@filesize($zipPath);
        if ($size < 22) {
            throw new RuntimeException('不是有效的 ZIP 文件（文件太小）。');
        }
        $tailLen = min($size, 65557);
        fseek($fh, $size - $tailLen);
        $tail = (string)fread($fh, $tailLen);
        $pos = strrpos($tail, "PK\x05\x06");
        if ($pos === false || strlen($tail) - $pos < 22) {
            throw new RuntimeException('不是有效的 ZIP 文件（找不到目录结尾）。');
        }
        $eocd = unpack('vdisk/vcdDisk/vdiskEntries/ventries/VcdSize/VcdOffset', substr($tail, $pos + 4, 16));
        if ($eocd['disk'] !== 0 || $eocd['cdDisk'] !== 0) {
            throw new RuntimeException('不支持分卷压缩包，请重新打包成单个 ZIP。');
        }
        if ($eocd['entries'] === 0xFFFF || $eocd['cdSize'] === 0xFFFFFFFF || $eocd['cdOffset'] === 0xFFFFFFFF) {
            throw new RuntimeException('不支持 ZIP64 格式的压缩包，请用普通 ZIP 重新打包（单个文件小于 4 GB 即可）。');
        }
        $count = (int)$eocd['entries'];
        $cdSize = (int)$eocd['cdSize'];
        $cdOffset = (int)$eocd['cdOffset'];
        if ($count === 0) {
            throw new RuntimeException('压缩包是空的。');
        }
        if ($count > LINYAO_UPDATE_MAX_ENTRIES) {
            throw new RuntimeException('压缩包内文件太多（最多 ' . LINYAO_UPDATE_MAX_ENTRIES . ' 个）。');
        }
        if ($cdOffset + $cdSize > $size) {
            throw new RuntimeException('ZIP 文件结构损坏。');
        }
        fseek($fh, $cdOffset);
        $cd = $cdSize > 0 ? (string)fread($fh, $cdSize) : '';
        if (strlen($cd) < $cdSize) {
            throw new RuntimeException('ZIP 文件结构损坏（目录不完整）。');
        }

        $entries = [];
        $p = 0;
        for ($i = 0; $i < $count; $i++) {
            if (substr($cd, $p, 4) !== "PK\x01\x02" || strlen($cd) - $p < 46) {
                throw new RuntimeException('ZIP 文件结构损坏（中央目录）。');
            }
            $h = unpack(
                'vflags/vmethod/vtime/vdate/Vcrc/Vcsize/Vusize/vnlen/velen/vclen/vdisk/viattr/Veattr/Voffset',
                substr($cd, $p + 8, 38)
            );
            $nlen = (int)$h['nlen'];
            $elen = (int)$h['elen'];
            $clen = (int)$h['clen'];
            if ($p + 46 + $nlen > strlen($cd)) {
                throw new RuntimeException('ZIP 文件结构损坏（文件名越界）。');
            }
            $name = substr($cd, $p + 46, $nlen);
            $p += 46 + $nlen + $elen + $clen;
            if (((int)$h['flags'] & 0x1) !== 0) {
                throw new RuntimeException('不支持加密的压缩包，请去掉密码后重新打包。');
            }
            if ($h['csize'] === 0xFFFFFFFF || $h['usize'] === 0xFFFFFFFF || $h['offset'] === 0xFFFFFFFF) {
                throw new RuntimeException('不支持 ZIP64 格式的压缩包，请用普通 ZIP 重新打包。');
            }
            // 文件名编码：带 UTF-8 标志或本身就是合法 UTF-8 的直接用；否则按 GB18030 转（Windows 中文压缩包常见）
            if (((int)$h['flags'] & 0x800) === 0 && !preg_match('//u', $name)) {
                if (function_exists('iconv')) {
                    $conv = @iconv('GB18030', 'UTF-8//IGNORE', $name);
                    if (is_string($conv) && $conv !== '') {
                        $name = $conv;
                    }
                } elseif (function_exists('mb_convert_encoding')) {
                    $name = (string)mb_convert_encoding($name, 'UTF-8', 'GB18030');
                }
            }
            $entries[] = [
                'name' => $name,
                'method' => (int)$h['method'],
                'crc' => (int)$h['crc'],
                'csize' => (int)$h['csize'],
                'usize' => (int)$h['usize'],
                'offset' => (int)$h['offset'],
            ];
        }
        return $entries;
    } finally {
        fclose($fh);
    }
}

/**
 * 规范化压缩包里的文件路径：统一斜杠、去掉开头的 / 与 ./；目录条目与不安全路径返回 null。
 */
function folio_zip_clean_name(string $name): ?string
{
    if (!preg_match('//u', $name)) {
        return null;
    }
    $name = str_replace('\\', '/', $name);
    $name = preg_replace('#/+#', '/', $name) ?? $name;
    while (strpos($name, './') === 0) {
        $name = substr($name, 2);
    }
    $name = ltrim($name, '/');
    if ($name === '' || substr($name, -1) === '/') {
        return null;
    }
    if (strlen($name) > 300 || strpos($name, "\0") !== false) {
        return null;
    }
    // 拒绝 Windows 下不合法或可被利用的字符（如盘符、ADS 冒号）
    if (preg_match('/[\x00-\x1F\x7F<>:"|?*]/', $name)) {
        return null;
    }
    foreach (explode('/', $name) as $seg) {
        if ($seg === '' || $seg === '.' || $seg === '..') {
            return null;
        }
        // Windows 会忽略分段末尾的点与空格（如 data. / uploads ），可能绕过 data/uploads 保护
        if (substr($seg, -1) === '.' || substr($seg, -1) === ' ' || preg_match('/[. ]$/', $seg)) {
            return null;
        }
        if (preg_match('/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i', $seg)) {
            return null;
        }
    }
    return $name;
}

/**
 * 更新包里的某个路径怎么处理：ok = 覆盖；protected = 用户数据/data/uploads（跳过）；bad = 不允许的文件类型。
 */
function folio_update_classify(string $rel): string
{
    $rel = strtolower(str_replace('\\', '/', $rel));
    $first = explode('/', $rel)[0];
    if ($first === 'data' || $first === 'uploads') {
        return 'protected';
    }
    $base = basename($rel);
    if ($base === '.htaccess' || $base === '.user.ini') {
        return 'ok';
    }
    if (preg_match('#(^|/)[.]#', $rel)) {
        return 'bad';
    }
    $ext = strtolower((string)pathinfo($rel, PATHINFO_EXTENSION));
    $allowed = ['html', 'htm', 'css', 'js', 'json', 'php', 'md', 'txt', 'svg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'ico', 'woff', 'woff2', 'ttf', 'otf', 'xml', 'webmanifest', 'map'];
    return in_array($ext, $allowed, true) ? 'ok' : 'bad';
}

/**
 * 把更新 ZIP 安全地解压到临时目录（只写白名单文件、跳过 data/ 与 uploads/、拒绝目录穿越）。
 * 返回 ['files' => [相对路径…], 'skipped' => [被跳过的 data/uploads 路径…], 'bad' => [类型不允许而忽略的路径…]]
 *
 * @return array{files: array<int, string>, skipped: array<int, string>, bad: array<int, string>}
 * @throws RuntimeException
 */
function folio_zip_extract(string $zipPath, string $destDir): array
{
    $entries = folio_zip_parse($zipPath);

    // 先整理路径：目录条目丢弃，非法路径丢弃
    $files = [];
    foreach ($entries as $e) {
        $clean = folio_zip_clean_name($e['name']);
        if ($clean === null) {
            continue;
        }
        $files[] = ['rel' => $clean] + $e;
    }
    if (!$files) {
        throw new RuntimeException('压缩包里没有可用的文件。');
    }

    // 如果所有文件都在同一个一级目录里（比如 folio-site/index.html），去掉这个前缀
    $firsts = [];
    $allNested = true;
    foreach ($files as $f) {
        $parts = explode('/', $f['rel']);
        if (count($parts) < 2) {
            $allNested = false;
            break;
        }
        $firsts[$parts[0]] = true;
    }
    if ($allNested && count($firsts) === 1) {
        $prefix = key($firsts) . '/';
        $plen = strlen($prefix);
        foreach ($files as $i => $f) {
            $files[$i]['rel'] = substr($f['rel'], $plen);
        }
    }

    // 分类 + 体积上限检查
    $accepted = [];
    $skipped = [];
    $bad = [];
    $total = 0;
    foreach ($files as $f) {
        $rel = $f['rel'];
        if ($rel === '') {
            continue;
        }
        $kind = folio_update_classify($rel);
        if ($kind === 'protected') {
            $skipped[] = $rel;
            continue;
        }
        if ($kind === 'bad') {
            $bad[] = $rel;
            continue;
        }
        if ($f['method'] !== 0 && $f['method'] !== 8) {
            throw new RuntimeException('压缩包使用了不支持的压缩方式（' . $rel . '），请用普通 ZIP 重新打包。');
        }
        // method 8（deflate）必须声明真实大小，否则无法在解压前核对体积上限（防 ZIP 炸弹）
        if ($f['method'] === 8 && ($f['usize'] <= 0 || $f['csize'] <= 0)) {
            throw new RuntimeException('压缩包数据损坏：' . $rel);
        }
        if ($f['method'] === 0 && $f['usize'] !== $f['csize']) {
            throw new RuntimeException('压缩包数据损坏：' . $rel);
        }
        if ($f['usize'] > LINYAO_UPDATE_MAX_FILE) {
            throw new RuntimeException('压缩包里的单个文件过大：' . $rel);
        }
        $total += $f['usize'];
        if ($total > LINYAO_UPDATE_MAX_TOTAL) {
            throw new RuntimeException('压缩包解压后的总体积过大。');
        }
        $accepted[] = $f;
    }
    if (!$accepted) {
        throw new RuntimeException('压缩包里没有可更新的程序文件（只接受 html / css / js / php / 图片 / 字体等）。');
    }
    if (function_exists('gzinflate') === false) {
        $needDeflate = false;
        foreach ($accepted as $f) {
            if ($f['method'] === 8) {
                $needDeflate = true;
                break;
            }
        }
        if ($needDeflate) {
            throw new RuntimeException('服务器 PHP 未启用 zlib 扩展，无法解压更新包。');
        }
    }

    $fh = @fopen($zipPath, 'rb');
    if (!$fh) {
        throw new RuntimeException('无法读取压缩包。');
    }
    $written = [];
    try {
        foreach ($accepted as $f) {
            $rel = $f['rel'];
            fseek($fh, $f['offset']);
            $lh = (string)fread($fh, 30);
            if (strlen($lh) < 30 || substr($lh, 0, 4) !== "PK\x03\x04") {
                throw new RuntimeException('压缩包数据损坏（' . $rel . '）。');
            }
            $l = unpack('vnlen/velen', substr($lh, 26, 4));
            $dataOffset = $f['offset'] + 30 + (int)$l['nlen'] + (int)$l['elen'];
            fseek($fh, $dataOffset);
            $raw = $f['csize'] > 0 ? (string)fread($fh, $f['csize']) : '';
            if (strlen($raw) !== $f['csize']) {
                throw new RuntimeException('压缩包数据不完整（' . $rel . '）。');
            }
            if ($f['method'] === 8) {
                // 限制解压输出长度，避免声明大小与实际解压不符的压缩炸弹
                $out = @gzinflate($raw, (int)$f['usize'] + 1);
                if ($out === false) {
                    throw new RuntimeException('解压失败：' . $rel . '（文件可能已损坏）');
                }
            } else {
                $out = $raw;
            }
            if (strlen($out) !== (int)$f['usize']) {
                throw new RuntimeException('解压后的文件大小不符：' . $rel);
            }
            if (sprintf('%u', crc32($out)) !== sprintf('%u', $f['crc'])) {
                throw new RuntimeException('文件校验失败（CRC 不匹配）：' . $rel);
            }
            $totalOut = ($totalOut ?? 0) + strlen($out);
            if ($totalOut > LINYAO_UPDATE_MAX_TOTAL) {
                throw new RuntimeException('压缩包解压后的总体积过大。');
            }
            $target = $destDir . '/' . $rel;
            $dir = dirname($target);
            if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) {
                throw new RuntimeException('无法创建临时目录：' . $rel);
            }
            if (@file_put_contents($target, $out) === false) {
                throw new RuntimeException('无法写入临时文件：' . $rel);
            }
            $written[] = $rel;
        }
    } finally {
        fclose($fh);
    }

    return ['files' => $written, 'skipped' => $skipped, 'bad' => $bad];
}

/**
 * 从解压出的 admin/lib.php 里读取新版本号。
 */
function folio_update_detect_version(string $tmpDir): string
{
    $lib = $tmpDir . '/admin/lib.php';
    if (!is_file($lib)) {
        return '';
    }
    $src = (string)@file_get_contents($lib, false, null, 0, 20000);
    if (preg_match("/const\\s+FOLIO_VERSION\\s*=\\s*'([0-9A-Za-z._-]{1,20})'/", $src, $m)) {
        return $m[1];
    }
    return '';
}
