<?php
declare(strict_types=1);

require __DIR__ . '/lib.php';

if (!folio_is_installed()) {
    header('Location: install.php');
    exit;
}

header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
?><!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>后台管理 · LINYAO</title>
  <meta name="color-scheme" content="light dark">
  <script>
    /* 绘制前套用外观主题（localStorage: folio.admin.theme），避免刷新时闪一下浅色 */
    (function () {
      try {
        var m = localStorage.getItem('folio.admin.theme');
        if (m !== 'light' && m !== 'dark' && m !== 'auto') m = 'light';
        var d = m === 'auto' ? (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : m;
        var e = document.documentElement;
        e.dataset.theme = d;
        e.dataset.themeMode = m;
        e.style.colorScheme = d;
      } catch (err) {}
    })();
  </script>
  <link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
  <link rel="preload" href="../assets/fonts/SmileySans.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="admin.css">
</head>
<body class="admin">
  <div class="boot" id="boot" role="status">正在加载后台…</div>

  <!-- 登录 -->
  <section class="login" id="loginView" hidden>
    <div class="theme-switch theme-switch--login" role="group" aria-label="后台外观主题">
      <button type="button" data-theme-set="light" aria-pressed="true" title="浅色 · 冷纸"><i class="theme-dot theme-dot--light" aria-hidden="true"></i>浅色</button>
      <button type="button" data-theme-set="dark" aria-pressed="false" title="深色 · 墨夜"><i class="theme-dot theme-dot--dark" aria-hidden="true"></i>深色</button>
      <button type="button" data-theme-set="auto" aria-pressed="false" title="跟随系统外观"><i class="theme-dot theme-dot--auto" aria-hidden="true"></i>自动</button>
    </div>
    <form class="login__card" id="loginForm" novalidate>
      <p class="login__kicker"><i aria-hidden="true"></i>LINYAO ADMIN</p>
      <h1 class="login__title">后台登录</h1>
      <p class="login__lead">输入安装时设置的管理员密码。登录后可以管理整站内容：各页面的文案、项目作品（可从 GitHub 一键同步）、技能与社交平台数据、博客文章与分类、摄影作品与专题，以及页面板块、导航栏、站点信息、外观主题、图床与更新程序。</p>
      <label class="afield">
        <span>管理员密码</span>
        <input type="password" id="loginPassword" name="password" autocomplete="current-password" required autofocus>
      </label>
      <p class="aerror" id="loginError" role="alert" hidden></p>
      <button class="abtn abtn--primary abtn--block" id="loginBtn" type="submit">登录 <span aria-hidden="true">→</span></button>
      <p class="login__hint">忘记密码？删除站点目录里的 <code>data/config.php</code>，再打开 <code>admin/install.php</code> 重新设置即可，已发布的作品和专题不受影响。</p>
      <p class="login__back"><a href="../index.html">← 返回主页</a></p>
    </form>
  </section>

  <!-- 管理台 -->
  <div class="app" id="appView" hidden>
    <header class="appbar" id="appbar">
      <a class="appbar__brand" href="../index.html" target="_blank" rel="noopener">
        <svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true"><rect width="64" height="64" fill="#5B4BF5"/><path d="M17 17l15 18 15-18M32 35v15" fill="none" stroke="#F3F4F8" stroke-width="6" stroke-linecap="square"/><rect x="46" y="12" width="7" height="7" fill="#FFD447"/></svg>
        <b>LINYAO</b><span>后台管理</span>
      </a>

      <div class="savebar" id="saveBar">
        <div class="savebar__state" id="saveState" role="status">正在读取数据…</div>
        <div class="savebar__ops">
          <button class="abtn abtn--ghost" id="revertBtn" type="button" disabled>撤销更改</button>
          <button class="abtn abtn--primary" id="saveBtn" type="button" disabled>保存更改</button>
        </div>
      </div>

      <div class="appbar__ops">
        <button class="abtn abtn--ghost preview-toggle" id="previewToggle" type="button" aria-controls="previewPane" aria-expanded="false">实时预览</button>
        <a class="abtn abtn--ghost appbar__site" href="../index.html" target="_blank" rel="noopener">查看网站 ↗</a>
        <button class="abtn abtn--ghost" id="logoutBtn" type="button">退出</button>
      </div>
    </header>

    <div class="workbench" id="workbench">
      <!-- 左侧栏：一级主分类（页面文案 / 内容数据 / 摄影作品 / 博客 / 布局与导航）+ 系统设置（站点设置 / 外观主题 / 图床设置 / 更新程序） -->
      <aside class="sidebar" id="sidebar" aria-label="后台主导航">
        <nav class="sidenav" id="sideCats" role="tablist" aria-label="主分类" aria-orientation="vertical"></nav>
        <div class="sidebar__sys">
          <p class="sidenav__label" id="sideSysLabel">系统设置</p>
          <div class="sidenav" id="sideSys" role="tablist" aria-label="系统设置" aria-orientation="vertical"></div>
        </div>
        <div class="sidebar__foot">
          <p>改动的草稿<b>即时显示</b>在右侧预览</p>
          <p>预览栏左缘可拖动调宽 · <b id="sideVer">v3.1.0</b></p>
        </div>
      </aside>

      <!-- 中间编辑区：二级栏目条 + 三级本页板块条吸顶，下面是当前板块的表单 -->
      <div class="editor-col" id="editorCol">
        <div class="subbar" id="subBar">
          <nav class="subtabs" id="tabs" aria-label="后台栏目" role="tablist"></nav>
          <nav class="secbar" id="sideSecs" aria-label="本页板块" hidden></nav>
        </div>

        <main class="admin-main" id="work">
          <section class="panel panel--form" id="panel-home" data-panel="home" data-form="home" aria-label="首页"></section>
          <section class="panel panel--form" id="panel-photo" data-panel="photo" data-form="photo" aria-label="摄影页" hidden></section>
          <section class="panel panel--form" id="panel-projects" data-panel="projects" data-form="projects" aria-label="项目" hidden></section>
          <section class="panel panel--form" id="panel-skills" data-panel="skills" data-form="skills" aria-label="技能" hidden></section>
          <section class="panel panel--form" id="panel-about" data-panel="about" data-form="about" aria-label="关于" hidden></section>
          <section class="panel panel--form" id="panel-follow" data-panel="follow" data-form="follow" aria-label="关注" hidden></section>
          <section class="panel panel--form" id="panel-contact" data-panel="contact" data-form="contact" aria-label="联系与页脚" hidden></section>
          <section class="panel" id="panel-blog" data-panel="blog" aria-label="文章" hidden></section>
          <section class="panel panel--form" id="panel-blogcats" data-panel="blogcats" data-form="blogcats" aria-label="分类与设置" hidden></section>
          <section class="panel panel--form" id="panel-projectlist" data-panel="projectlist" data-form="projectlist" aria-label="项目作品" hidden></section>
          <section class="panel panel--form" id="panel-skilllist" data-panel="skilllist" data-form="skilllist" aria-label="技能列表" hidden></section>
          <section class="panel panel--form" id="panel-sociallist" data-panel="sociallist" data-form="sociallist" aria-label="社交平台" hidden></section>
          <section class="panel" id="panel-works" data-panel="works" aria-label="作品" hidden></section>
          <section class="panel" id="panel-viewfinder" data-panel="viewfinder" aria-label="取景框" hidden></section>
          <section class="panel" id="panel-journey" data-panel="journey" aria-label="专题" hidden></section>
          <section class="panel" id="panel-layout" data-panel="layout" aria-label="页面板块" hidden></section>
          <section class="panel" id="panel-nav" data-panel="nav" aria-label="导航栏" hidden></section>
          <section class="panel panel--form" id="panel-site" data-panel="site" data-form="site" aria-label="站点设置" hidden></section>
          <section class="panel" id="panel-theme" data-panel="theme" aria-label="外观主题" hidden></section>
          <section class="panel" id="panel-storage" data-panel="storage" aria-label="图床设置" hidden></section>
          <section class="panel" id="panel-update" data-panel="update" aria-label="更新程序" hidden></section>
        </main>
      </div>

      <!-- 预览栏宽度拖拽手柄：拖动改变右侧预览宽度，双击恢复默认，聚焦后可用 ← → 微调 -->
      <div class="splitter" id="previewSplitter" role="separator" aria-orientation="vertical" aria-controls="previewPane" aria-label="拖动调整实时预览栏宽度（双击恢复默认）" aria-valuemin="360" aria-valuenow="600" tabindex="0" title="拖动调整预览宽度 · 双击恢复默认"></div>

      <aside class="preview" id="previewPane" aria-label="实时预览">
        <div class="preview__bar">
          <div class="preview__title">
            <i aria-hidden="true"></i>
            <span id="previewLabel">实时预览</span>
            <b id="previewPage">index.html</b>
            <span class="preview__w" id="previewWidth" hidden></span>
          </div>
          <div class="preview__ops">
            <span class="preview__seg" role="group" aria-label="预览宽度">
              <button type="button" data-device="desktop" class="is-active" aria-pressed="true">自适应</button>
              <button type="button" data-device="mobile" aria-pressed="false">手机</button>
            </span>
            <a class="preview__open" id="previewOpen" href="../index.html" target="_blank" rel="noopener" title="在新窗口打开" aria-label="在新窗口打开预览">↗</a>
            <button class="preview__close" id="previewClose" type="button" aria-label="关闭预览">✕</button>
          </div>
        </div>
        <div class="preview__stage" id="previewStage">
          <iframe id="previewFrame" title="站点实时预览" src="about:blank" hidden></iframe>
          <div class="preview__empty" id="previewEmpty" hidden>
            <strong>当前栏目没有页面预览</strong>
            <span>「站点设置」「外观主题」「图床设置」「更新程序」属于系统栏目，不涉及页面内容。</span>
          </div>
        </div>
        <p class="preview__note" id="previewNote">未保存的改动会即时显示；访客看到的仍是上次保存的版本。</p>
      </aside>
    </div>

    <!-- 拖拽更新包时的全屏提示 -->
    <div class="upoverlay" id="updateOverlay" hidden aria-hidden="true">
      <div class="upoverlay__box">
        <strong>松开鼠标，上传更新包</strong>
        <span>仅支持 .zip · 会跳到「更新」栏目</span>
      </div>
    </div>

    <!-- 作品编辑抽屉 -->
    <div class="editor" id="editor" hidden>
      <div class="editor__backdrop" data-editor-close></div>
      <div class="editor__panel" role="dialog" aria-modal="true" aria-labelledby="editorTitle">
        <header class="editor__head">
          <div>
            <p class="editor__kicker" id="editorKicker">WORK</p>
            <h2 class="editor__title" id="editorTitle">编辑作品</h2>
          </div>
          <button class="abtn abtn--ghost" type="button" data-editor-close aria-label="关闭编辑">关闭 ✕</button>
        </header>
        <form class="editor__body" id="workForm" novalidate>
          <div class="editor__col">
            <h3 class="editor__h">照片</h3>
            <div class="imgpick" id="imgPick">
              <div class="imgpick__previews">
                <figure class="imgpick__item">
                  <img id="prevFull" alt="大图预览" hidden>
                  <span class="imgpick__empty" id="prevFullEmpty">尚未选择照片</span>
                  <figcaption>灯箱大图 <small id="infoFull">—</small></figcaption>
                </figure>
                <figure class="imgpick__item imgpick__item--card">
                  <img id="prevCard" alt="卡片图预览" hidden>
                  <span class="imgpick__empty" id="prevCardEmpty">尚未选择照片</span>
                  <figcaption>卡片图（按所选画幅裁切）<small id="infoCard">—</small></figcaption>
                </figure>
              </div>
              <label class="abtn abtn--ghost imgpick__btn">
                <input type="file" id="fileInput" accept="image/*" hidden>
                <span id="fileInputLabel">选择照片…</span>
              </label>
              <p class="imgpick__note">选一张手机或相机拍的照片即可：浏览器会自动缩小成 1600px 的大图和按画幅居中裁切的卡片图，再上传到 <code>uploads/</code>（启用外链图床时改为上传到图床）。原图不会上传。</p>
            </div>

            <h3 class="editor__h">排版</h3>
            <div class="agrid agrid--3">
              <label class="afield"><span>分类</span>
                <select id="fCat" name="cat">
                  <option value="landscape">风景</option>
                  <option value="architecture">建筑</option>
                  <option value="city">城市</option>
                  <option value="daily">日常</option>
                </select>
              </label>
              <label class="afield"><span>画幅比例</span>
                <select id="fRatio" name="ratio">
                  <option value="r32">3 : 2 横图</option>
                  <option value="r43">4 : 3 横图</option>
                  <option value="r34">3 : 4 竖图</option>
                  <option value="r45">4 : 5 竖图</option>
                  <option value="r11">1 : 1 方形</option>
                  <option value="r169">16 : 9 宽幅</option>
                </select>
              </label>
              <label class="afield"><span>占栏（12 栏）</span>
                <select id="fSize" name="size">
                  <option value="w3">w3 · 窄</option>
                  <option value="w4">w4 · 常规</option>
                  <option value="w5">w5 · 中等</option>
                  <option value="w6">w6 · 一半</option>
                  <option value="w7">w7 · 宽</option>
                  <option value="w8">w8 · 大宽</option>
                </select>
              </label>
            </div>
            <label class="acheck"><input type="checkbox" id="fOffset" name="offset"> <span>错落下沉（桌面端这一帧比同一行往下错开，形成非对称网格）</span></label>
          </div>

          <div class="editor__col">
            <h3 class="editor__h">信息</h3>
            <div class="agrid agrid--2">
              <label class="afield"><span>中文标题 *</span><input type="text" id="fZh" maxlength="40" required placeholder="晨雾山脊"></label>
              <label class="afield"><span>英文标题</span><input type="text" id="fEn" maxlength="60" placeholder="Misty Ridge"></label>
              <label class="afield"><span>省份 / 国家</span><input type="text" id="fPlace" maxlength="24" placeholder="北岭"></label>
              <label class="afield"><span>具体地点</span><input type="text" id="fSpot" maxlength="24" placeholder="望星台"></label>
              <label class="afield"><span>年份</span><input type="text" id="fYear" maxlength="12" placeholder="2024"></label>
            </div>

            <h3 class="editor__h">拍摄参数（显示在灯箱与取景框）</h3>
            <div class="agrid agrid--4">
              <label class="afield"><span>焦段</span><input type="text" id="fExif0" maxlength="24" placeholder="35mm"></label>
              <label class="afield"><span>光圈</span><input type="text" id="fExif1" maxlength="24" placeholder="f/8"></label>
              <label class="afield"><span>快门</span><input type="text" id="fExif2" maxlength="24" placeholder="1/250s"></label>
              <label class="afield"><span>ISO</span><input type="text" id="fExif3" maxlength="24" placeholder="ISO 100"></label>
            </div>

            <h3 class="editor__h">文案</h3>
            <label class="afield"><span>图片替代文字 alt *（看不到图片时、读屏时使用）</span><input type="text" id="fAlt" maxlength="120" required placeholder="清晨薄雾缠绕的山脊与远处山峰"></label>
            <label class="afield"><span>作品说明（灯箱与首屏取景框里的一句话）</span><textarea id="fDesc" rows="3" maxlength="400" placeholder="天刚亮就爬上观景台，雾从谷底缓慢升起来……"></textarea></label>
            <p class="aerror" id="editorError" role="alert" hidden></p>
          </div>
        </form>
        <footer class="editor__foot">
          <span class="editor__status" id="editorStatus"></span>
          <div class="editor__foot-ops">
            <button class="abtn abtn--ghost" type="button" data-editor-close>取消</button>
            <button class="abtn abtn--primary" type="button" id="workSaveBtn">保存作品</button>
          </div>
        </footer>
      </div>
    </div>

    <!-- 文章编辑抽屉（就地编辑草稿，右侧实时预览文章页） -->
    <div class="editor editor--post" id="postEditor" hidden>
      <div class="editor__backdrop" data-post-close></div>
      <div class="editor__panel" role="dialog" aria-modal="true" aria-labelledby="postEditorTitle">
        <header class="editor__head">
          <div>
            <p class="editor__kicker" id="postEditorKicker">POST</p>
            <h2 class="editor__title" id="postEditorTitle">写文章</h2>
          </div>
          <button class="abtn abtn--ghost" type="button" data-post-close aria-label="关闭编辑">关闭 ✕</button>
        </header>
        <div class="editor__body" id="postForm">
          <div class="editor__col">
            <h3 class="editor__h">基础信息</h3>
            <div class="agrid agrid--2">
              <label class="afield afield--wide"><span>标题 *</span><input type="text" id="pfTitle" maxlength="100" placeholder="文章标题" autocomplete="off"></label>
              <label class="afield"><span>分类</span><select id="pfCat"></select></label>
              <label class="afield"><span>发布日期</span><input type="date" id="pfDate"></label>
              <label class="afield"><span>链接标识 slug</span><input type="text" id="pfSlug" maxlength="56" placeholder="小写字母 / 数字 / 连字符" autocomplete="off"></label>
              <label class="afield"><span>标签（逗号或空格分隔，最多 12 个）</span><input type="text" id="pfTags" placeholder="HTML, 开源, 北京" autocomplete="off"></label>
              <label class="afield afield--wide"><span>摘要（显示在卡片与标题下方；清空后会按正文开头自动生成）</span><textarea id="pfExcerpt" rows="2" maxlength="300" placeholder="一两句话概括这篇文章"></textarea></label>
              <label class="acheck afield--wide"><input type="checkbox" id="pfFeatured"> <span>置顶这篇文章（博客页用大卡片特写展示，并排在列表最前）</span></label>
            </div>
            <h3 class="editor__h">封面图</h3>
            <div class="postcover">
              <div class="postcover__prev" id="pfCoverPrev" hidden><img id="pfCoverImg" alt="封面预览"></div>
              <div class="postcover__side">
                <input type="text" id="pfCover" placeholder="assets/images/blog/…、uploads/… 或 https:// 图片直链（可留空）" autocomplete="off">
                <div class="imgfield__ops">
                  <label class="abtn abtn--sm imgfield__btn"><input type="file" id="pfCoverFile" accept="image/webp,image/jpeg,image/png" hidden>上传封面…</label>
                  <button class="abtn abtn--sm abtn--ghost" type="button" id="pfCoverClear">移除封面</button>
                </div>
                <p class="afield__hint">WebP / JPG / PNG，6 MB 以内；上传后自动填入路径与宽高。没有封面的文章会显示由分类配色和英文小标组成的色块。保存后生效。</p>
              </div>
            </div>
            <p class="mdhint mdhint--side">标签、分类、封面与置顶状态会即时同步到右侧预览；正文改动同样即时渲染，不需要先保存。</p>
          </div>
          <div class="editor__col">
            <h3 class="editor__h">正文 · Markdown</h3>
            <div class="mdhint">
              <code>## 标题</code><code>**加粗**</code><code>*斜体*</code><code>`代码`</code><code>[文字](链接)</code><code>![图片](地址)</code><code>- 列表</code><code>1. 列表</code><code>&gt; 引用</code><code>| 表格 |</code><code>```语言</code><code>&lt;iframe src="https://…"&gt;&lt;/iframe&gt;</code>
            </div>
            <label class="afield afield--wide mdarea"><span>正文内容</span><textarea id="pfContent" rows="22" spellcheck="false" placeholder="在这里写 Markdown 正文…"></textarea></label>
            <p class="afield__hint" id="pfCount">0 字</p>
            <p class="aerror" id="postEditorError" role="alert" hidden></p>
          </div>
        </div>
        <footer class="editor__foot">
          <span class="editor__status" id="postEditorStatus"></span>
          <div class="editor__foot-ops">
            <button class="abtn abtn--ghost" type="button" id="postUndoBtn">撤销这篇的修改</button>
            <button class="abtn abtn--primary" type="button" id="postDoneBtn">完成</button>
          </div>
        </footer>
      </div>
    </div>

    <div class="toast" id="toast" role="status" hidden></div>
  </div>

  <script src="admin.js" defer></script>
</body>
</html>
