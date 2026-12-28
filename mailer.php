<?php
/**
 * 联系页留言板 · 邮件发送脚本
 * 接收字段：full-name / email / subject / message（与前台表单字段名保持一致）
 * 返回纯文本：success（已寄出）/ error（未寄出）
 * 说明：宝塔等环境请确认 PHP 已配置 mail 函数（或 sendmail）；如果主机禁用了 mail()，表单会自动给出 mailto 兜底链接。
 */
declare(strict_types=1);

header('Content-Type: text/plain; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') {
    http_response_code(405);
    echo 'error';
    exit;
}

/** 单行清洗：去掉换行与控制字符（防止邮件头注入），并限制长度 */
function mailer_line($v, int $max): string
{
    $s = is_scalar($v) ? (string)$v : '';
    $s = str_replace(["\r", "\n", "\0"], ' ', $s);
    $s = preg_replace('/[\x00-\x1F\x7F]+/', ' ', $s) ?? $s;
    $s = trim(preg_replace('/\s+/u', ' ', $s) ?? $s);
    if (function_exists('mb_substr')) {
        return mb_substr($s, 0, $max, 'UTF-8');
    }
    return substr($s, 0, $max);
}

/** 多行清洗：保留换行，去掉其它控制字符 */
function mailer_text($v, int $max): string
{
    $s = is_scalar($v) ? (string)$v : '';
    $s = str_replace(["\r\n", "\r"], "\n", $s);
    $s = preg_replace('/[^\P{C}\n\t]/u', '', $s) ?? $s;
    $s = trim($s);
    if (function_exists('mb_substr')) {
        return mb_substr($s, 0, $max, 'UTF-8');
    }
    return substr($s, 0, $max);
}

$name = mailer_line($_POST['full-name'] ?? '', 60);
$email = mailer_line($_POST['email'] ?? '', 120);
$subject = mailer_line($_POST['subject'] ?? '', 100);
$message = mailer_text($_POST['message'] ?? '', 2000);

if ($name === '' || $message === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(422);
    echo 'error';
    exit;
}

// 发件域名：正式使用时请改成你自己的域名（需配置 SPF / DKIM），不要使用请求里的 Host 头
$fromDomain = 'example.com';

// 只接受来自本站页面的提交（浏览器会带 Origin 或 Referer）
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
$referer = (string)($_SERVER['HTTP_REFERER'] ?? '');
$src = $origin !== '' ? $origin : $referer;
if ($src !== '') {
    $srcHost = strtolower((string)parse_url($src, PHP_URL_HOST));
    $selfHost = strtolower((string)preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? '')));
    if ($srcHost !== '' && $selfHost !== '' && $srcHost !== $selfHost) {
        http_response_code(403);
        echo 'error';
        exit;
    }
}

/** 简单的按 IP 限速：10 分钟内最多 5 封、24 小时内最多 20 封（记录在 data/tmp-mail-throttle.json） */
function mailer_rate_allow(string $ip, string $dir): bool
{
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    $fh = @fopen($dir . '/tmp-mail-throttle.json', 'c+');
    if (!$fh) {
        return false;
    }
    $allow = false;
    if (@flock($fh, LOCK_EX)) {
        $raw = stream_get_contents($fh);
        $data = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
        if (!is_array($data)) {
            $data = [];
        }
        $now = time();
        $list = [];
        $found = false;
        foreach ($data as $k => $rows) {
            if (!is_array($rows)) {
                continue;
            }
            $rows = array_values(array_filter($rows, static function ($t) use ($now) { return is_int($t) && $now - $t < 86400; }));
            if ($k === $ip) {
                $found = true;
                $recent = array_filter($rows, static function ($t) use ($now) { return $now - $t < 600; });
                if (count($recent) < 5 && count($rows) < 20) {
                    $allow = true;
                }
            }
            if ($rows) {
                $list[$k] = array_values($rows);
            }
        }
        if (!$found) {
            $allow = true;
        }
        if ($allow) {
            $list[$ip] = array_values(array_merge($list[$ip] ?? [], [$now]));
        }
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, (string)json_encode((object)$list));
        fflush($fh);
        flock($fh, LOCK_UN);
    }
    fclose($fh);
    return $allow;
}

$clientIp = filter_var((string)($_SERVER['REMOTE_ADDR'] ?? ''), FILTER_VALIDATE_IP) ? (string)$_SERVER['REMOTE_ADDR'] : 'unknown';
if (!mailer_rate_allow($clientIp, __DIR__ . '/data')) {
    http_response_code(429);
    echo 'error';
    exit;
}

$to = 'hello@example.com';
$mailSubject = $subject !== '' ? $subject : '你好';
$mailSubject = '=?UTF-8?B?' . base64_encode('来自个人网站的留言：' . $mailSubject) . '?=';

$body = "名字: {$name}\n";
$body .= "邮箱: {$email}\n";
$body .= "主题: " . ($subject !== '' ? $subject : '（未填写）') . "\n";
$body .= "时间: " . date('Y-m-d H:i:s') . "\n\n";
$body .= $message . "\n";

$headers = 'From: Folio Site <noreply@' . $fromDomain . ">\r\n";
$headers .= 'Reply-To: ' . $email . "\r\n";
$headers .= "MIME-Version: 1.0\r\n";
$headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
$headers .= "Content-Transfer-Encoding: 8bit\r\n";

$ok = false;
if (function_exists('mail')) {
    $ok = @mail($to, $mailSubject, $body, $headers, '-f noreply@' . $fromDomain);
}

echo $ok ? 'success' : 'error';
