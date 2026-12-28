<?php
declare(strict_types=1);

/**
 * LINYAO 个人站 × 摄影集 后台 · 安装向导
 * 部署后第一次访问 /admin/ 会自动跳到这里：检查环境 → 设置管理员密码 → 完成。
 */

require __DIR__ . '/lib.php';

if (folio_is_installed()) {
    header('Location: index.php');
    exit;
}

header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');

$checks = folio_env_checks();
$canInstall = folio_checks_pass($checks);
$errors = [];
$done = false;
$step = $canInstall ? 2 : 1;

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    if (!is_dir(folio_data_dir())) {
        @mkdir(folio_data_dir(), 0755, true);
    }
    // 串行化并发安装，并在拿到锁后重新检查安装状态（防止竞态下被抢先写入配置）
    $lockFh = @fopen(folio_data_dir() . '/tmp-install.lock', 'c');
    if ($lockFh) {
        @flock($lockFh, LOCK_EX);
    }
    if (folio_is_installed()) {
        if ($lockFh) {
            @flock($lockFh, LOCK_UN);
            @fclose($lockFh);
        }
        header('Location: index.php');
        exit;
    }
    $checks = folio_env_checks();
    $canInstall = folio_checks_pass($checks);
    $pw = isset($_POST['password']) && is_string($_POST['password']) ? $_POST['password'] : '';
    $pw2 = isset($_POST['password2']) && is_string($_POST['password2']) ? $_POST['password2'] : '';

    if (!$canInstall) {
        $errors[] = '环境检查还有未通过的项目，请先按提示处理后再安装。';
    }
    if (strlen($pw) < 8) {
        $errors[] = '管理员密码至少需要 8 位字符。';
    } elseif (strlen($pw) > 72) {
        $errors[] = '管理员密码不要超过 72 位字符。';
    }
    if ($pw !== $pw2) {
        $errors[] = '两次输入的密码不一致。';
    }

    if (!$errors) {
        if (!is_dir(folio_data_dir())) {
            @mkdir(folio_data_dir(), 0755, true);
        }
        if (!is_dir(folio_uploads_dir())) {
            @mkdir(folio_uploads_dir(), 0755, true);
        }
        folio_ensure_protection_files();

        $cfg = [
            'installed' => true,
            'version' => FOLIO_VERSION,
            'password_hash' => password_hash($pw, PASSWORD_DEFAULT),
            'secret' => bin2hex(random_bytes(32)),
            'installed_at' => date('c'),
        ];
        $php = "<?php\n"
            . "// LINYAO 后台配置（由安装向导生成）。\n"
            . "// 忘记密码时：在服务器上删除本文件，再重新打开 admin/install.php 重设密码（不影响已发布的内容）；\n"
            . "// 建议安装完成后删除 admin/install.php，重设密码时再临时上传。\n"
            . "return " . var_export($cfg, true) . ";\n";
        // 先写临时文件再原子替换，避免写入中途失败留下半截 config.php 而重新开放安装
        $tmp = folio_config_path() . '.tmp-' . bin2hex(random_bytes(4));
        $written = @file_put_contents($tmp, $php, LOCK_EX) !== false && @rename($tmp, folio_config_path());
        if (!$written) {
            @unlink($tmp);
            $errors[] = '无法写入 data/config.php，请检查 data/ 目录写入权限（宝塔：文件 → 权限 → 755，所有者 www）。';
        } else {
            @chmod(folio_config_path(), 0640);
            if (function_exists('opcache_invalidate')) {
                @opcache_invalidate(folio_config_path(), true);
            }
            if (!is_file(folio_site_path()) && is_file(folio_seed_path())) {
                @copy(folio_seed_path(), folio_site_path());
            }
            if (!is_file(folio_blog_path()) && is_file(folio_blog_seed_path())) {
                @copy(folio_blog_seed_path(), folio_blog_path());
            }
            $done = true;
            $step = 3;
        }
    } else {
        $step = 2;
    }
    if ($lockFh) {
        @flock($lockFh, LOCK_UN);
        @fclose($lockFh);
    }
}

$ver = PHP_VERSION;
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>安装向导 · LINYAO 后台</title>
  <link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
  <style>
    @font-face { font-family: "SmileySans"; src: url("../assets/fonts/SmileySans.woff2") format("woff2"); font-weight: 400; font-display: swap; }
    @font-face { font-family: "JetBrains Mono"; src: url("../assets/fonts/mono.woff2") format("woff2"); font-weight: 400 700; font-display: swap; }
    :root {
      --paper: #F3F4F8; --paper-2: #E5E8F2; --ink: #0E102E; --ink-2: #181B45;
      --violet: #5B4BF5; --violet-light: #9D92FF; --cyan-bright: #6EDCE6; --sun: #FFD447;
      --coral: #FF6A3D; --muted: #5D6280; --line: rgba(14, 16, 46, .14); --line-strong: rgba(14, 16, 46, .32);
      --ease: cubic-bezier(.2, .75, .2, 1);
    }
    * { box-sizing: border-box; }
    html { -webkit-text-size-adjust: 100%; }
    body {
      margin: 0; background: var(--paper); color: var(--ink);
      font-family: "HarmonyOS Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
      font-size: 15px; line-height: 1.7; -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; }
    code { font-family: "JetBrains Mono", Consolas, monospace; font-size: .86em; padding: 1px 5px; background: var(--paper-2); }
    .top { display: flex; align-items: center; justify-content: space-between; gap: 16px; max-width: 860px; margin: 0 auto; padding: 22px 24px 0; }
    .brand { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; }
    .brand b { font-family: "Space Grotesk", "SmileySans", sans-serif; font-size: 1.2rem; letter-spacing: .02em; }
    .brand span { font-family: "JetBrains Mono", monospace; font-size: .7rem; letter-spacing: .12em; color: var(--muted); }
    .top a.link { font-family: "JetBrains Mono", monospace; font-size: .72rem; letter-spacing: .06em; color: var(--muted); text-decoration: none; }
    .top a.link:hover { color: var(--violet); }
    .wrap { max-width: 860px; margin: 0 auto; padding: 28px 24px 56px; }
    .steps { display: flex; gap: 8px; margin: 8px 0 22px; padding: 0; list-style: none; }
    .steps li { flex: 1 1 0; padding-top: 10px; border-top: 3px solid var(--line); font-family: "JetBrains Mono", monospace; font-size: .7rem; letter-spacing: .08em; color: var(--muted); }
    .steps li b { display: block; font-weight: 500; font-size: .78rem; margin-bottom: 2px; }
    .steps li.on { border-color: var(--violet); color: var(--ink); }
    .steps li.ok { border-color: var(--ink); color: var(--ink); }
    .card { background: #fff; border: 1px solid var(--line); border-top: 3px solid var(--ink); padding: clamp(22px, 4vw, 38px); }
    .kicker { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; font-family: "JetBrains Mono", monospace; font-size: .72rem; letter-spacing: .1em; color: var(--muted); text-transform: uppercase; }
    .kicker i { width: 8px; height: 8px; background: var(--violet); }
    h1 { margin: 0 0 10px; font-family: "SmileySans", "PingFang SC", sans-serif; font-weight: 400; font-size: clamp(2rem, 5vw, 3rem); line-height: 1.12; letter-spacing: .02em; }
    h1 em { font-style: normal; color: var(--violet); }
    .lead { max-width: 36em; margin: 0 0 24px; color: var(--muted); line-height: 1.85; }
    .checks { list-style: none; margin: 0 0 26px; padding: 0; border-top: 1px solid var(--ink); }
    .checks li { display: grid; grid-template-columns: 26px minmax(0, 230px) minmax(0, 1fr); gap: 4px 14px; align-items: baseline; padding: 11px 0; border-bottom: 1px solid var(--line); }
    .checks .mark { font-family: "JetBrains Mono", monospace; font-weight: 700; }
    .checks .ok .mark { color: var(--violet); }
    .checks .bad .mark { color: var(--coral); }
    .checks .warn .mark { color: #B98A00; }
    .checks strong { font-weight: 500; }
    .checks small { color: var(--muted); font-size: .84rem; line-height: 1.6; word-break: break-word; }
    .checks .bad small { color: #C2401A; }
    fieldset { margin: 0 0 22px; padding: 0; border: 0; min-width: 0; }
    legend { padding: 0; margin-bottom: 12px; font-weight: 500; }
    .field { margin-bottom: 16px; }
    .field label { display: block; margin-bottom: 6px; font-family: "JetBrains Mono", monospace; font-size: .72rem; letter-spacing: .06em; color: var(--muted); }
    .field input[type="password"], .field input[type="text"] {
      width: 100%; height: 48px; padding: 0 14px; border: 1px solid var(--line-strong); border-radius: 0; background: #fff; color: var(--ink);
      font: inherit; font-size: 1rem; transition: border-color .2s ease, box-shadow .2s ease;
    }
    .field input:focus { outline: none; border-color: var(--violet); box-shadow: inset 0 0 0 1px var(--violet); }
    .field .hint { margin: 6px 0 0; font-size: .82rem; color: var(--muted); }
    .field .hint.bad { color: var(--coral); }
    .field .hint.ok { color: var(--violet); }
    .show { display: inline-flex; align-items: center; gap: 8px; margin-top: 6px; font-size: .84rem; color: var(--muted); cursor: pointer; }
    .errors { margin: 0 0 20px; padding: 12px 14px; border-left: 3px solid var(--coral); background: #FFF3EF; color: #B3360F; font-size: .9rem; }
    .errors ul { margin: 0; padding-left: 18px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 10px; height: 50px; padding: 0 26px;
      border: 1.5px solid var(--ink); border-radius: 0; background: transparent; color: var(--ink);
      font: inherit; font-size: .95rem; font-weight: 500; text-decoration: none; cursor: pointer; white-space: nowrap;
      transition: background .25s ease, color .25s ease, border-color .25s ease, gap .3s var(--ease);
    }
    .btn:hover { gap: 16px; }
    .btn--primary { background: var(--violet); border-color: var(--violet); color: #fff; }
    .btn--primary:hover { background: var(--ink); border-color: var(--ink); color: var(--paper); }
    .btn--ghost:hover { background: var(--ink); color: var(--paper); }
    .btn[disabled] { opacity: .4; cursor: not-allowed; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; }
    .blocked { padding: 14px 16px; border: 1px dashed var(--line-strong); color: var(--muted); font-size: .9rem; line-height: 1.8; }
    .rules { margin: 0 0 22px; padding: 0; list-style: none; border-top: 1px solid var(--line); }
    .rules li { display: flex; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: .9rem; color: var(--muted); line-height: 1.7; }
    .rules li b { flex: none; width: 20px; font-family: "JetBrains Mono", monospace; color: var(--violet); }
    .rules li strong { color: var(--ink); font-weight: 500; }
    .done-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin: 0 0 22px; }
    .done-grid div { padding: 14px 16px; border: 1px solid var(--line); background: var(--paper); }
    .done-grid b { display: block; font-family: "JetBrains Mono", monospace; font-size: .7rem; letter-spacing: .08em; color: var(--muted); font-weight: 400; margin-bottom: 4px; }
    .done-grid span { font-size: .92rem; }
    .foot { margin-top: 18px; font-family: "JetBrains Mono", monospace; font-size: .7rem; letter-spacing: .04em; color: var(--muted); line-height: 1.9; }
    .foot code { background: var(--paper-2); }
    .rubric { display: inline-block; margin-left: 6px; padding: 1px 6px; font-family: "JetBrains Mono", monospace; font-size: .64rem; letter-spacing: .06em; white-space: nowrap; }
    .rubric--req { background: var(--coral); color: #fff; }
    .rubric--opt { background: var(--sun); color: var(--ink); }
    @media (max-width: 560px) {
      .checks li { grid-template-columns: 22px minmax(0, 1fr); }
      .checks small { grid-column: 2; }
    }
  </style>
</head>
<body>
  <header class="top">
    <a class="brand" href="../index.html">
      <svg viewBox="0 0 64 64" width="28" height="28" aria-hidden="true"><rect width="64" height="64" fill="#5B4BF5"/><path d="M17 17l15 18 15-18M32 35v15" fill="none" stroke="#F3F4F8" stroke-width="6" stroke-linecap="square"/><rect x="46" y="12" width="7" height="7" fill="#FFD447"/></svg>
      <b>LINYAO</b><span>ADMIN · INSTALL</span>
    </a>
    <a class="link" href="../index.html">← 返回网站</a>
  </header>

  <main class="wrap">
    <ol class="steps" aria-label="安装步骤">
      <li class="<?= $step > 1 ? 'ok' : 'on' ?>"><b>01 环境检查</b><?= $canInstall ? '已通过' : '待处理' ?></li>
      <li class="<?= $done ? 'ok' : ($step === 2 ? 'on' : '') ?>"><b>02 设置密码</b>管理员登录</li>
      <li class="<?= $done ? 'on' : '' ?>"><b>03 完成</b>开始管理网站</li>
    </ol>

<?php if ($done): ?>
    <section class="card">
      <p class="kicker"><i></i>STEP 03 / READY</p>
      <h1>装好了，<em>整站都归你管</em>。</h1>
      <p class="lead">后台已经可用。进入后台后可以修改首页、摄影页、项目、技能、关于、关注、联系与页脚的文案和图片，也可以上传照片、新增或修改作品、调整取景框，以及编辑「向北的公路」专题的全部文案与画面。保存后刷新网站即可看到变化。</p>
      <div class="done-grid">
        <div><b>后台地址</b><span><code>admin/</code></span></div>
        <div><b>内容数据</b><span><code>data/site.json</code></span></div>
        <div><b>上传目录</b><span><code>uploads/</code></span></div>
      </div>
      <ul class="rules">
        <li><b>01</b><span><strong>建议现在删除 <code>admin/install.php</code>。</strong>安装完成后它已经不能再执行安装（会直接跳转到后台），删掉更安心。以后忘记密码：删除 <code>data/config.php</code>，再重新上传 <code>install.php</code> 重新设置即可，已发布的内容不会丢。</span></li>
        <li><b>02</b><span><strong>Nginx 站点（如宝塔）加几条规则。</strong>禁止外部访问 <code>/data/config.php</code>、<code>/data/backups/</code> 与 <code>/admin/seed.json</code>、<code>/admin/blog-seed.json</code>，并禁止 <code>/uploads/</code> 执行 PHP（<code>/data/site.json</code> 与 <code>/data/blog.json</code> 需要保持可读，前台要靠它们显示内容）。具体写法见根目录 <code>README.md</code> 的「后台安装」一节。</span></li>
        <li><b>03</b><span><strong>定期备份 <code>data/</code> 与 <code>uploads/</code>。</strong>每次保存后台都会在 <code>data/backups/</code> 自动留一份最近 10 次的备份。</span></li>
      </ul>
      <div class="actions">
        <a class="btn btn--primary" href="index.php">进入后台 <span aria-hidden="true">→</span></a>
        <a class="btn btn--ghost" href="../index.html">查看网站</a>
      </div>
      <div class="foot">PHP <?= folio_h($ver) ?> · LINYAO Admin v<?= folio_h(FOLIO_VERSION) ?></div>
    </section>
<?php else: ?>
    <section class="card">
      <p class="kicker"><i></i>STEP 01 / 环境检查</p>
      <h1>先确认一下<em>服务器环境</em>。</h1>
      <p class="lead">后台是纯 PHP 写的，不需要数据库。下面这些检查是自动完成的；标红的项目需要先处理，标黄的建议项不影响安装。</p>

      <ul class="checks">
<?php foreach ($checks as $c): ?>
<?php
    $ok = !empty($c['ok']);
    $level = (string)$c['level'];
    $cls = $ok ? 'ok' : ($level === 'fail' ? 'bad' : 'warn');
    $mark = $ok ? '✓' : ($level === 'fail' ? '✕' : '!');
    $rubric = $level === 'fail' ? '<span class="rubric rubric--req">必须</span>' : '<span class="rubric rubric--opt">建议</span>';
?>
        <li class="<?= $cls ?>">
          <span class="mark" aria-hidden="true"><?= $mark ?></span>
          <strong><?= folio_h((string)$c['label']) ?><?= $rubric ?></strong>
          <small><?= folio_h((string)$c['detail']) ?></small>
        </li>
<?php endforeach; ?>
      </ul>

<?php if ($errors): ?>
      <div class="errors" role="alert">
        <ul>
<?php foreach ($errors as $e): ?>
          <li><?= folio_h($e) ?></li>
<?php endforeach; ?>
        </ul>
      </div>
<?php endif; ?>

<?php if (!$canInstall): ?>
      <div class="blocked">
        还有标红的项目没有通过。处理完之后点下面的按钮重新检查。<br>
        常见原因：<code>data/</code> 或 <code>uploads/</code> 目录没有写入权限——在宝塔面板里把这两个目录的权限设为 <code>755</code>、所有者设为 <code>www</code>；如果不用宝塔，执行 <code>chown -R www:www data uploads &amp;&amp; chmod -R 755 data uploads</code>。
      </div>
      <div class="actions" style="margin-top: 18px;">
        <a class="btn btn--primary" href="install.php">重新检查 <span aria-hidden="true">⟳</span></a>
      </div>
<?php else: ?>
      <hr style="border: 0; border-top: 1px solid var(--ink); margin: 4px 0 26px;">
      <p class="kicker"><i></i>STEP 02 / 设置管理员密码</p>
      <h1>设一个<em>管理员密码</em>。</h1>
      <p class="lead">这个密码只用于登录 <code>admin/</code> 后台，保存在 <code>data/config.php</code> 中（不写入 <code>site.json</code>，前台页面也不会读取它）。</p>

      <form method="post" action="install.php" autocomplete="off" novalidate id="installForm">
        <fieldset>
          <div class="field">
            <label for="password">管理员密码（至少 8 位）</label>
            <input type="password" id="password" name="password" minlength="8" maxlength="72" required autocomplete="new-password" autofocus>
          </div>
          <div class="field">
            <label for="password2">再输入一次</label>
            <input type="password" id="password2" name="password2" minlength="8" maxlength="72" required autocomplete="new-password">
            <p class="hint" id="matchHint" aria-live="polite">建议使用密码管理器生成一串随机字符。</p>
            <label class="show"><input type="checkbox" id="showPw"> 显示密码</label>
          </div>
        </fieldset>
        <div class="actions">
          <button class="btn btn--primary" type="submit" id="submitBtn">完成安装 <span aria-hidden="true">→</span></button>
          <a class="btn btn--ghost" href="install.php">重新检查环境</a>
        </div>
      </form>
      <div class="foot">
        安装会创建 <code>data/config.php</code>，并在 <code>data/</code>、<code>uploads/</code> 缺失时补上保护文件（<code>.htaccess</code>）。<br>
        已经部署过旧版数据？<code>data/site.json</code> 会原样保留；只有摄影数据的旧文件打开后台时会自动补齐页面内容的默认值。
      </div>
<?php endif; ?>
    </section>
<?php endif; ?>
  </main>

  <script>
    (function () {
      var form = document.getElementById('installForm');
      if (!form) return;
      var pw = document.getElementById('password');
      var pw2 = document.getElementById('password2');
      var hint = document.getElementById('matchHint');
      var show = document.getElementById('showPw');
      var btn = document.getElementById('submitBtn');

      function check() {
        var a = pw.value, b = pw2.value;
        if (!b) { hint.textContent = '建议使用密码管理器生成一串随机字符。'; hint.className = 'hint'; }
        else if (a !== b) { hint.textContent = '两次输入不一致。'; hint.className = 'hint bad'; }
        else if (a.length < 8) { hint.textContent = '还差 ' + (8 - a.length) + ' 位。'; hint.className = 'hint bad'; }
        else { hint.textContent = '✓ 两次输入一致，可以安装了。'; hint.className = 'hint ok'; }
        btn.disabled = !(a.length >= 8 && a === b);
      }
      pw.addEventListener('input', check);
      pw2.addEventListener('input', check);
      show.addEventListener('change', function () {
        var type = show.checked ? 'text' : 'password';
        pw.type = type; pw2.type = type;
      });
      check();
    })();
  </script>
</body>
</html>
