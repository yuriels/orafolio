/* ==========================================================================
   LINYAO 个人站 × 摄影集 后台 · 前端逻辑
   登录 → 读取 data/site.json（旧版数据由服务端自动补齐新字段）与 data/blog.json（博客）→
   编辑页面内容（首页 / 项目 / 技能 / 关于 / 关注 / 联系与页脚）、博客（文章 / 分类）与摄影数据（作品 / 取景框 / 专题）→ 保存。
   摄影作品图片在浏览器里压缩、裁切后上传到 uploads/，不依赖服务器端的 GD / ImageMagick。
   ========================================================================== */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad2 = (n) => String(n).padStart(2, '0');
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const fmtBytes = (b) => (b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const typeLabel = (t) => (t === 'image/webp' ? 'WebP' : t === 'image/jpeg' ? 'JPEG' : (t || '').replace('image/', '').toUpperCase());

  const CATS = { landscape: '风景', architecture: '建筑', city: '城市', daily: '日常' };
  const RATIOS = [
    ['r32', '3 : 2', 3 / 2],
    ['r43', '4 : 3', 4 / 3],
    ['r34', '3 : 4', 3 / 4],
    ['r45', '4 : 5', 4 / 5],
    ['r11', '1 : 1', 1],
    ['r169', '16 : 9', 16 / 9],
  ];
  const JRATIOS = ['3 / 2', '4 / 3', '3 / 4', '4 / 5', '1 / 1', '16 / 9'];
  const ratioLabel = (key) => {
    const r = RATIOS.find((x) => x[0] === key);
    return r ? r[1] : key;
  };
  const aspectOf = (key) => {
    const r = RATIOS.find((x) => x[0] === key);
    return r ? r[2] : 4 / 3;
  };

  // 页面内容键（与 admin/lib.php 的 folio_content_schema() 对应）
  const CONTENT_KEYS = ['site', 'home', 'projects', 'projectsPage', 'skills', 'servicePage', 'stats', 'social', 'followPage', 'aboutPage', 'contactPage', 'qrcodePage', 'photoPage'];

  const BLOG_COLORS = ['violet', 'cyan', 'sun', 'coral', 'ink'];
  const BLOG_COLOR_OPTS = [['violet', '紫 violet'], ['cyan', '青 cyan'], ['sun', '氦黄 sun'], ['coral', '珊瑚 coral'], ['ink', '墨蓝 ink']];
  const BLOG_PAGE_DEFAULT = { kicker: '博客', kickerEn: 'JOURNAL', title: '字里行间', intro: '', emptyTitle: '这里还没有文章', emptyText: '' };

  /* ---------- 页面板块顺序 / 显隐 & 导航栏顺序（与 admin/lib.php 的 folio_layout_pages() / folio_nav_ids() 对应） ---------- */
  // 每个板块：[id, 名称, 说明, 预览定位选择器, 是否固定]
  const LAYOUT_PAGES = [
    { key: 'home', label: '首页', file: 'index.html', href: '../index.html', tab: 'home', blocks: [
      ['hero', '首屏', '大标题、导语、按钮、三张卡片与「电量」点阵开关', '#top'],
      ['marquee', '滚动字带', '首屏下方无限滚动的文字带（也可以在「首页 → 滚动字带」里单独开关）', '.marquee'],
      ['about', '关于区', '头像、自述、正文与数字标签', '#about'],
      ['work', '精选项目区', '首页展示的项目卡片', '#work'],
      ['photo', '摄影区', '主题分类计数与取景框', '#photo'],
      ['skills', '技能区', '深色技能条', '#skills'],
      ['blog', '博客区', '最新 3 篇文章（置顶优先）', '#blogTeaser'],
      ['stats', '数字条', '几个数字统计', 'section[aria-label="一些数字"]'],
      ['follow', '关注区', '社交胶囊与二维码', '#follow'],
      ['contact', '联系区（含页脚）', '深色联系区与全站页脚', '#contact'],
    ] },
    { key: 'photo', label: '摄影页', file: 'photo.html', href: '../photo.html', tab: 'photo', blocks: [
      ['phero', '首屏取景框', '两行大标题、取景框与主题标签', '#phero'],
      ['works', '作品选辑', '分类筛选、错落网格与灯箱', '#works'],
      ['journey', '专题「向北的公路」', '路线图、规格表与横向画廊', '#journey'],
      ['about', '关于摄影', '自述、分类卡片、数字与引用', '#photo-about'],
    ] },
    { key: 'works', label: '项目页', file: 'works.html', href: '../works.html', tab: 'projects', blocks: [
      ['hero', '页头', '标题与导语', '.page-hero'],
      ['list', '项目列表', '全部项目卡片', '#projectsPage'],
      ['more', 'GitHub 横幅', '更多项目都在仓库里', 'section[aria-label="更多项目"]'],
    ] },
    { key: 'service', label: '技能页', file: 'service.html', href: '../service.html', tab: 'skills', blocks: [
      ['hero', '页头', '标题与导语', '.page-hero'],
      ['skills', '技能详情', '技能卡片与站内导航', 'section[aria-label="技能详情"]'],
      ['github', 'GitHub 横幅', '都写成了代码', 'section[aria-label="GitHub"]'],
    ] },
    { key: 'about', label: '关于页', file: 'about.html', href: '../about.html', tab: 'about', blocks: [
      ['hero', '页头', '标题与导语（固定在最上方）', '.page-hero', true],
      ['profile', '照片与自述', '个人照片、姓名、身份、正文与基础信息', '.profile'],
      ['timeline', '经历与学习', '时间线', '.timeline-wrap'],
      ['quote', '引用', '底部引言', '.quote-block'],
      ['links', '站内导航', '四个快捷链接', '.mini-links'],
    ] },
    { key: 'follow', label: '关注页', file: 'followme.html', href: '../followme.html', tab: 'follow', blocks: [
      ['hero', '页头', '标题与导语', '.page-hero'],
      ['about', '关于本站与平台', '网站介绍与社交平台列表', 'section[aria-label="关于网站与社交媒体"]'],
      ['github', 'GitHub 横幅', '找到我 / GitHub', 'section[aria-label="GitHub"]'],
    ] },
    { key: 'contact', label: '联系页', file: 'contact.html', href: '../contact.html', tab: 'contact', blocks: [
      ['stage', '联系区', '邮箱、联系信息与留言表单', '.contact-stage'],
      ['footer', '页脚', '全站页脚（备案、站点地图等）', 'footer.site-footer'],
    ] },
    { key: 'qrcode', label: '二维码页', file: 'qrcode.html', href: '../qrcode.html', tab: 'contact', blocks: [
      ['hero', '页头', '标题与导语', '.page-hero'],
      ['cards', '二维码卡片', '微信 / QQ 二维码与说明', 'section[aria-label="微信与 QQ 二维码"]'],
    ] },
    { key: 'blog', label: '博客页', file: 'blog.html', href: '../blog.html', tab: 'blog', blocks: [
      ['hero', '页头', '博客页标题、导语与文章计数', '#blogHero'],
      ['list', '文章列表与站内导航', '筛选、搜索、置顶特写、文章网格', '#blogList'],
    ] },
    { key: 'article', label: '文章页', file: 'article.html', href: '../article.html', tab: 'blog', blocks: [
      ['article', '文章正文', '标题、封面、正文、标签、上一篇 / 下一篇', '#article'],
      ['related', '相关文章', '同分类优先的 3 篇推荐', '#articleRelatedWrap'],
    ] },
  ];
  const LAYOUT_PAGE_MAP = {};
  LAYOUT_PAGES.forEach((p) => { LAYOUT_PAGE_MAP[p.key] = p; });
  // 内容栏目 → 对应的前台页面（面板右上角「板块顺序 / 显示 →」跳转用）
  const LAYOUT_GO = { home: 'home', photo: 'photo', projects: 'works', skills: 'service', about: 'about', follow: 'follow', contact: 'contact', blog: 'blog', blogcats: 'blog' };
  // 页面文案栏目 → 对应的「内容数据」栏目（面板头提供一个直达按钮，数据与文案分栏但一键可达）
  const DATA_GO = { projects: ['projectlist', '管理项目作品'], skills: ['skilllist', '管理技能列表'], follow: ['sociallist', '管理社交平台'] };
  // 数据栏目 → 回到对应的页面文案栏目
  const DATA_BACK = { projectlist: 'projects', skilllist: 'skills', sociallist: 'follow' };

  // 主导航 7 个栏目：[id, 中文名, 英文小标, 对应页面]
  const NAV_ITEMS = [
    ['home', '首页', 'HOME', 'index.html'],
    ['blog', '博客', 'JOURNAL', 'blog.html'],
    ['works', '项目', 'PROJECTS', 'works.html'],
    ['photo', '摄影', 'PHOTO', 'photo.html'],
    ['service', '技能', 'SKILLS', 'service.html'],
    ['about', '关于', 'ABOUT', 'about.html'],
    ['follow', '关注', 'FOLLOW', 'followme.html'],
  ];
  const NAV_IDS = NAV_ITEMS.map((x) => x[0]);

  function normalizeLayoutForAdmin(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    LAYOUT_PAGES.forEach((p) => {
      const def = p.blocks.map((b) => b[0]);
      const s = src[p.key] && typeof src[p.key] === 'object' ? src[p.key] : {};
      const order = [];
      (Array.isArray(s.order) ? s.order : []).forEach((id) => { if (def.indexOf(id) >= 0 && order.indexOf(id) < 0) order.push(id); });
      def.forEach((id) => { if (order.indexOf(id) < 0) order.push(id); });
      const hidden = [];
      (Array.isArray(s.hidden) ? s.hidden : []).forEach((id) => { if (def.indexOf(id) >= 0 && hidden.indexOf(id) < 0) hidden.push(id); });
      out[p.key] = { order, hidden };
    });
    return out;
  }

  function normalizeNavForAdmin(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const order = [];
    (Array.isArray(s.order) ? s.order : []).forEach((id) => { if (NAV_IDS.indexOf(id) >= 0 && order.indexOf(id) < 0) order.push(id); });
    NAV_IDS.forEach((id) => { if (order.indexOf(id) < 0) order.push(id); });
    return { order };
  }

  const state = {
    csrf: '',
    data: null,
    saved: null,
    tab: 'home',
    cat: 'content',     // 顶部分类栏当前分类
    catLast: {},        // 每个分类上次停留的栏目
    busy: false,
    sub: {},            // 每个内容栏目当前显示的板块序号
    version: '',
    limits: { uploadMax: '', postMax: '' },
    updateFile: null,
    updating: false,
    storage: null,        // 外链图床状态（令牌只返回打码值；自定义接口的附加字段仅登录后台可见）
    storageBusy: '',      // '' | 'save' | 'test'
    ui: {
      postCat: 'all', postQuery: '', layoutPage: 'home', layoutBlock: '', navBlock: '', // 仅界面状态（不参与保存）
      github: { init: false, user: '', includeForks: false, overwrite: false, tokenSet: false, tokenMasked: '', token: '', busy: false, result: null },
    },
  };

  /* ------------------------------------------------------------------------
     API
     ------------------------------------------------------------------------ */
  async function api(action, { method = 'GET', json, form } = {}) {
    const opts = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
    if (action !== 'login' && action !== 'session') opts.headers['X-CSRF-Token'] = state.csrf;
    if (json !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(json);
    }
    if (form) opts.body = form;

    let res;
    try {
      res = await fetch(`api.php?action=${encodeURIComponent(action)}`, opts);
    } catch (err) {
      throw new Error('网络错误，请检查连接后重试。');
    }
    let payload = null;
    try { payload = await res.json(); } catch (err) { payload = null; }

    if (res.status === 401 && action !== 'login' && action !== 'session') {
      showLogin();
      throw new Error((payload && payload.error) || '登录已过期，请重新登录。');
    }
    if (!res.ok || !payload || payload.ok === false) {
      throw new Error((payload && payload.error) || `请求失败（HTTP ${res.status}）`);
    }
    return payload;
  }

  /* ------------------------------------------------------------------------
     登录 / 启动
     ------------------------------------------------------------------------ */
  function setLoginError(msg) {
    const el = $('#loginError');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  function showLogin() {
    $('#boot').hidden = true;
    $('#appView').hidden = true;
    $('#editor').hidden = true;
    document.documentElement.style.overflow = '';
    $('#loginView').hidden = false;
    setLoginError('');
    setTimeout(() => { const p = $('#loginPassword'); if (p) p.focus(); }, 40);
  }

  async function onLogin(e) {
    e.preventDefault();
    const pw = $('#loginPassword').value;
    if (!pw) { setLoginError('请输入密码。'); return; }
    const btn = $('#loginBtn');
    btn.disabled = true;
    setLoginError('');
    try {
      const r = await api('login', { method: 'POST', json: { password: pw } });
      state.csrf = r.csrf || '';
      $('#loginPassword').value = '';
      await enterApp();
    } catch (err) {
      setLoginError(err.message);
      $('#loginPassword').select();
    } finally {
      btn.disabled = false;
    }
  }

  async function enterApp() {
    $('#loginView').hidden = true;
    $('#boot').hidden = false;
    try {
      const r = await api('data');
      state.data = normalizeForAdmin(r.data);
      state.data.blog = normalizeBlogForAdmin(r.blog);
      state.saved = clone(state.data);
      $('#boot').hidden = true;
      $('#appView').hidden = false;
      const sv = $('#sideVer');
      if (sv && state.version) sv.textContent = 'v' + state.version;
      await loadGithubUi();
      setTab(state.tab);
      renderAll();
      renderUpdatePanel();
      await loadStorage();
      syncAppbarH();
      syncSplitter();
    } catch (err) {
      $('#boot').hidden = true;
      if ($('#appView').hidden) {
        showLogin();
        setLoginError(err.message);
      } else {
        toast(err.message, true);
      }
    }
  }

  async function logout() {
    if (isDirty() && !window.confirm('还有未保存的更改，确定退出登录？')) return;
    try { await api('logout', { method: 'POST' }); } catch (err) { /* 忽略：本地直接退出 */ }
    state.data = null;
    state.saved = null;
    state.csrf = '';
    showLogin();
  }

  /* ------------------------------------------------------------------------
     数据规整 / 脏状态
     ------------------------------------------------------------------------ */
  function normalizeForAdmin(raw) {
    const d = raw && typeof raw === 'object' ? clone(raw) : {};
    d.works = Array.isArray(d.works) ? d.works.map((w) => ({
      slug: String(w.slug || ''),
      zh: String(w.zh || ''),
      en: String(w.en || ''),
      cat: CATS[w.cat] ? w.cat : 'landscape',
      place: String(w.place || ''),
      spot: String(w.spot || ''),
      year: String(w.year || ''),
      exif: [0, 1, 2, 3].map((i) => String((Array.isArray(w.exif) && w.exif[i]) || '')),
      size: typeof w.size === 'string' ? w.size : 'w4',
      ratio: typeof w.ratio === 'string' ? w.ratio : 'r43',
      offset: !!w.offset,
      cw: Number(w.cw) || 1200,
      ch: Number(w.ch) || 900,
      card: String(w.card || ''),
      full: String(w.full || ''),
      alt: String(w.alt || ''),
      desc: String(w.desc || ''),
    })) : [];
    d.viewfinder = Array.isArray(d.viewfinder) ? d.viewfinder.map(String) : [];
    const j = d.journey && typeof d.journey === 'object' ? d.journey : {};
    const r = j.route && typeof j.route === 'object' ? j.route : {};
    d.journey = {
      enabled: j.enabled !== false,
      metaLeft: String(j.metaLeft || ''),
      metaRight: String(j.metaRight || ''),
      kicker: String(j.kicker || ''),
      titleLine1: String(j.titleLine1 || ''),
      titleLine2: String(j.titleLine2 || ''),
      accent: String(j.accent || ''),
      en: String(j.en || ''),
      desc: String(j.desc || ''),
      route: {
        capLeft: String(r.capLeft || ''),
        capRight: String(r.capRight || ''),
        stops: Array.isArray(r.stops) ? r.stops.map((s) => ({ name: String(s.name || ''), x: Number(s.x) || 0, y: Number(s.y) || 0 })) : [],
      },
      specs: Array.isArray(j.specs) ? j.specs.map((s) => ({ k: String(s.k || ''), v: String(s.v || '') })) : [],
      frames: Array.isArray(j.frames) ? j.frames.map((f) => ({ slug: String(f.slug || ''), w: Number(f.w) || 420, r: typeof f.r === 'string' ? f.r : '3 / 2', drop: !!f.drop })) : [],
      moreText: String(j.moreText || ''),
      moreFilter: typeof j.moreFilter === 'string' ? j.moreFilter : 'landscape',
    };
    // 页面内容：以服务端（已与默认值合并）返回的结构为准，缺失的顶层键补空壳防止表单报错
    const listKeys = ['projects', 'skills', 'stats', 'social'];
    CONTENT_KEYS.forEach((k) => {
      if (d[k] == null || typeof d[k] !== 'object') d[k] = listKeys.indexOf(k) >= 0 ? [] : {};
    });
    d.layout = normalizeLayoutForAdmin(d.layout);
    d.nav = normalizeNavForAdmin(d.nav);
    return d;
  }

  /* ---------- 博客数据规整（与 admin/lib.php 的 folio_sanitize_blog 对应） ---------- */
  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function normalizeBlogForAdmin(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const pageIn = src.page && typeof src.page === 'object' ? src.page : {};
    const page = {};
    Object.keys(BLOG_PAGE_DEFAULT).forEach((k) => {
      page[k] = typeof pageIn[k] === 'string' ? pageIn[k] : BLOG_PAGE_DEFAULT[k];
    });
    const cats = [];
    const seenCat = new Set();
    (Array.isArray(src.categories) ? src.categories : []).forEach((c) => {
      if (!c || typeof c !== 'object' || cats.length >= 24) return;
      const id = String(c.id == null ? '' : c.id).trim();
      if (!id || seenCat.has(id)) return;
      seenCat.add(id);
      cats.push({
        id,
        name: String(c.name == null ? '' : c.name).trim() || id,
        en: String(c.en == null ? '' : c.en).trim(),
        desc: String(c.desc == null ? '' : c.desc).trim(),
        color: BLOG_COLORS.indexOf(c.color) >= 0 ? c.color : 'violet',
      });
    });
    if (!cats.length) cats.push({ id: 'other', name: '其他', en: 'MISC', desc: '', color: 'ink' });
    const catIds = new Set(cats.map((c) => c.id));
    const posts = [];
    const seenPost = new Set();
    (Array.isArray(src.posts) ? src.posts : []).forEach((p) => {
      if (!p || typeof p !== 'object' || posts.length >= 400) return;
      const slug = String(p.slug == null ? '' : p.slug).trim();
      if (!slug || seenPost.has(slug)) return;
      seenPost.add(slug);
      posts.push({
        slug,
        title: String(p.title == null ? '' : p.title),
        excerpt: String(p.excerpt == null ? '' : p.excerpt),
        category: catIds.has(String(p.category)) ? String(p.category) : cats[0].id,
        tags: (Array.isArray(p.tags) ? p.tags : []).map((t) => String(t == null ? '' : t)),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? String(p.date) : todayStr(),
        cover: String(p.cover == null ? '' : p.cover),
        coverW: Number(p.coverW) > 0 ? Math.round(Number(p.coverW)) : 0,
        coverH: Number(p.coverH) > 0 ? Math.round(Number(p.coverH)) : 0,
        featured: !!p.featured,
        content: String(p.content == null ? '' : p.content),
      });
    });
    return { version: 1, page, categories: cats, posts };
  }

  function blogCatOf(blog, id) {
    const c = (blog.categories || []).find((x) => x.id === id);
    return c || { id: '', name: '未分类', en: 'POST', desc: '', color: 'ink' };
  }

  function blogColorOf(blog, id) {
    const c = blogCatOf(blog, id);
    return BLOG_COLORS.indexOf(c.color) >= 0 ? c.color : 'ink';
  }

  // 与前台一致的排序：置顶在前，其余按日期从新到旧；同一天保持数组里的顺序
  function blogOrder(posts) {
    return posts
      .map((p, i) => ({ p, i }))
      .sort((a, b) => (Number(b.p.featured) - Number(a.p.featured))
        || String(b.p.date || '').localeCompare(String(a.p.date || ''))
        || (a.i - b.i))
      .map((x) => x.i);
  }

  // 把 Markdown 粗略转成纯文本，用于自动摘要与列表里的预览
  function plainMdText(md) {
    return String(md == null ? '' : md)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, ' ')
      .replace(/^\s*[-*>]\s+/gm, '')
      .replace(/^\s*\d+\.\s+/gm, '')
      .replace(/[|*_`~\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function autoExcerptFromMd(md) {
    const t = plainMdText(md);
    if (!t) return '';
    const chars = Array.from(t);
    if (chars.length <= 112) return t;
    let head = chars.slice(0, 112).join('');
    const m = /^(.{50,}?[。！？!?；;])/u.exec(head);
    if (m) head = m[1];
    head = head.replace(/[，、,；;：:\s]+$/u, '');
    return head + '…';
  }

  function newPostSlug() {
    return 'post-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
  }

  function cleanSlug(raw) {
    let s = String(raw == null ? '' : raw).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    s = s.slice(0, 56).replace(/-+$/g, '');
    return s;
  }

  function postTagsFromInput(v) {
    const out = [];
    String(v == null ? '' : v).split(/[,，、\s]+/).forEach((t) => {
      const s = t.replace(/^#+/, '').trim().slice(0, 16);
      if (s && out.indexOf(s) < 0 && out.length < 12) out.push(s);
    });
    return out;
  }

  // 图片路径 → <img src> 可用地址：http(s) 直链（外链图床）原样使用；站内相对路径相对 admin 目录加 ../
  function imgSrc(p) {
    const s = String(p == null ? '' : p).trim();
    if (!s) return '';
    return /^https?:\/\//i.test(s) ? s : '../' + s;
  }

  // 收集整份数据里引用到的 uploads/ 图片路径
  function collectUploads(node, set) {
    if (typeof node === 'string') {
      if (node.indexOf('uploads/') === 0) set.add(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((x) => collectUploads(x, set));
      return;
    }
    if (node && typeof node === 'object') {
      Object.keys(node).forEach((k) => collectUploads(node[k], set));
    }
  }

  const isDirty = () => !!state.data && JSON.stringify(state.data) !== JSON.stringify(state.saved);

  function updateSavebar() {
    const bar = $('#saveBar');
    const st = $('#saveState');
    const saveBtn = $('#saveBtn');
    const revertBtn = $('#revertBtn');
    if (!bar || !state.data) return;
    const dirty = isDirty();
    bar.classList.toggle('is-dirty', dirty);
    bar.classList.toggle('is-saved', !dirty);
    st.textContent = dirty ? '有未保存的更改 —— 点「保存更改」后网站才会更新' : '已是最新 · 网站与后台一致';
    saveBtn.disabled = !dirty || state.busy;
    revertBtn.disabled = !dirty || state.busy;
    schedulePreview();
  }

  const markDirty = () => updateSavebar();

  let toastTimer = 0;
  function toast(msg, isError) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.toggle('is-error', !!isError);
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, isError ? 5600 : 3400);
  }

  /* ------------------------------------------------------------------------
     保存 / 撤销
     ------------------------------------------------------------------------ */
  async function saveAll() {
    if (state.busy || !isDirty()) return;
    state.busy = true;
    updateSavebar();
    $('#saveState').textContent = '正在保存…';
    const before = state.saved;
    try {
      const site = clone(state.data);
      const blog = site.blog;
      delete site.blog;
      const r = await api('save', { method: 'POST', json: { data: site, blog } });
      const cleaned = normalizeForAdmin(r.data);
      cleaned.blog = normalizeBlogForAdmin(r.blog || blog);
      state.data = cleaned;
      state.saved = clone(cleaned);

      // 清理不再被引用的后台上传图（默认静态图 assets/images/ 永远不动）
      const used = new Set();
      collectUploads(cleaned, used);
      const old = new Set();
      collectUploads(before, old);
      const orphans = Array.from(old).filter((p) => /^uploads\/[a-z0-9][a-z0-9_.-]*\.(webp|jpe?g|png|gif)$/i.test(p) && !used.has(p));
      orphans.forEach((p) => { api('delete-file', { method: 'POST', json: { path: p } }).catch(() => {}); });

      // Pixora 图床上的旧图（仅 pxi_ 接入令牌）已由后端在保存时清理
      const remoteRemoved = Number(r.remoteRemoved) || 0;
      const cleanNotes = [];
      if (orphans.length) cleanNotes.push(`清理了 ${orphans.length} 张不再使用的旧图`);
      if (remoteRemoved > 0) cleanNotes.push(`从 Pixora 删除了 ${remoteRemoved} 张不再使用的旧图`);

      state.busy = false;
      renderAll();
      toast(cleanNotes.length ? `已保存并同步到网站（${cleanNotes.join('，')}）` : '已保存，刷新网站即可看到更新');
    } catch (err) {
      state.busy = false;
      updateSavebar();
      $('#saveState').textContent = '保存失败，请重试';
      toast(err.message, true);
    }
  }

  function revertAll() {
    if (!isDirty() || state.busy) return;
    if (!window.confirm('撤销所有未保存的更改，恢复到上次保存的状态？')) return;
    state.data = clone(state.saved);
    renderAll();
    toast('已撤销未保存的更改');
  }

  function renderAll() {
    renderForms();
    renderBlogPanel();
    renderWorksPanel();
    renderViewfinderPanel();
    renderJourneyPanel();
    renderLayoutPanel();
    renderNavPanel();
    renderThemePanel();
    updateSavebar();
  }

  /* ---------- 导航（v2.8.0 信息架构）：
     左侧栏 5 个主分类 + 系统设置；编辑区二级栏目条 → 三级本页板块条。
       01 页面文案 PAGES   只放各页面的文字（首页 / 摄影页 / 项目页 / 技能页 / 关于页 / 关注页 / 联系页）
       02 内容数据 DATA    页面里复用的数据集合（项目作品 / 技能列表 / 社交平台）
       03 摄影作品 PHOTO   作品 / 取景框 / 专题
       04 博客 JOURNAL     文章 / 分类与设置
       05 布局与导航 LAYOUT 页面板块 / 导航栏
       系统设置 SYSTEM     站点设置 / 外观主题 / 图床设置 / 更新程序（更新程序保持最后一项） ---------- */
  const TABS = [
    { key: 'content', group: '页面文案', en: 'PAGES', items: [['home', '首页'], ['photo', '摄影页'], ['projects', '项目页'], ['skills', '技能页'], ['about', '关于页'], ['follow', '关注页'], ['contact', '联系页']] },
    { key: 'data', group: '内容数据', en: 'DATA', items: [['projectlist', '项目作品'], ['skilllist', '技能列表'], ['sociallist', '社交平台']] },
    { key: 'photo', group: '摄影作品', en: 'PHOTO', items: [['works', '作品'], ['viewfinder', '取景框'], ['journey', '专题']] },
    { key: 'blog', group: '博客', en: 'JOURNAL', items: [['blog', '文章'], ['blogcats', '分类与设置']] },
    { key: 'layout', group: '布局与导航', en: 'LAYOUT', items: [['layout', '页面板块'], ['nav', '导航栏']] },
    { key: 'system', group: '系统设置', en: 'SYSTEM', items: [['site', '站点设置', 'tab--site', 'SITE · 品牌 / 页脚 / 备案'], ['theme', '外观主题', 'tab--theme', 'THEME · 浅色 / 深色 / 自动'], ['storage', '图床设置', 'tab--storage', 'STORAGE · Pixora / 任意图床'], ['update', '更新程序', 'tab--update', 'SYSTEM · 拖拽 zip 更新']] },
  ];
  const TAB_LABELS = {};
  const TAB_CAT = {};
  TABS.forEach((g) => g.items.forEach(([k, l]) => { TAB_LABELS[k] = l; TAB_CAT[k] = g.key; }));

  function renderTopNav() {
    // 左侧栏「主分类」：页面内容 / 博客 / 摄影数据 / 布局与导航
    const box = $('#sideCats');
    if (box) {
      box.innerHTML = TABS.filter((g) => g.key !== 'system').map((g, i) => `<button type="button" class="sidenav__item" role="tab" data-cat="${g.key}" aria-selected="false" aria-controls="tabs"><i class="sidenav__no">${pad2(i + 1)}</i><span class="sidenav__text"><b>${esc(g.group)}</b><small>${esc(g.en)} · ${pad2(g.items.length)} 栏目</small></span></button>`).join('');
    }
    // 左侧栏「系统设置」：站点设置、外观主题、图床设置、更新程序（顺序与 TABS 一致，更新程序保持最后一项）
    const sys = $('#sideSys');
    if (sys) {
      let no = 0;
      TABS.forEach((g, i) => { if (g.key === 'system') no = i + 1; });
      const sg = TABS.find((g) => g.key === 'system');
      sys.innerHTML = sg ? sg.items.map(([key, label, cls, small], idx) => `<button type="button" class="sidenav__item${cls ? ' ' + cls : ''}" role="tab" data-tab="${key}" data-cat="system" aria-selected="false" aria-controls="tabs"><i class="sidenav__no">${pad2(no + idx)}</i><span class="sidenav__text"><b>${esc(label)}</b><small>${esc(small || 'SYSTEM')}</small></span></button>`).join('') : '';
    }
    // 编辑区二级栏目条：全部 21 个栏目按钮（只显示当前分类的）
    const nav = $('#tabs');
    if (nav) {
      let n = 0;
      nav.innerHTML = '<span class="subtabs__label" id="subLabel" aria-hidden="true"></span>' + TABS.map((g) => g.items.map(([key, label, cls]) => {
        n++;
        return `<button type="button" role="tab" data-tab="${key}" data-cat="${g.key}" aria-selected="false"${cls ? ` class="${cls}"` : ''}><i class="subtab__no">${pad2(n)}</i><span>${esc(label)}</span></button>`;
      }).join('')).join('');
    }
  }

  function renderSecbar() {
    const box = $('#sideSecs');
    if (!box) return;
    const panel = $(`.panel[data-panel="${state.tab}"]`);
    const secs = panel ? $$('.fsec', panel) : [];
    if (!secs.length) {
      box.hidden = true;
      box.innerHTML = '';
      syncAppbarH();
      return;
    }
    const spec = FORMS[state.tab];
    const cur = Math.max(0, Math.min(secs.length - 1, Number(state.sub[state.tab]) || 0));
    box.hidden = false;
    box.setAttribute('role', 'tablist');
    box.setAttribute('aria-label', `${spec ? spec.title : (TAB_LABELS[state.tab] || '')} · 板块`);
    box.innerHTML = `<span class="secbar__label"><i aria-hidden="true"></i>${esc(TAB_LABELS[state.tab] || '')} · 板块 <b>${pad2(secs.length)}</b></span>` + secs.map((s, i) => {
      const sec = spec && spec.sections[i];
      const label = sec ? secLabel(sec) : (s.getAttribute('aria-label') || '');
      const on = i === cur;
      return `<button type="button" role="tab" data-sec="${i}" aria-selected="${on ? 'true' : 'false'}" tabindex="${on ? '0' : '-1'}"${on ? ' class="is-active"' : ''}><i>${pad2(i + 1)}</i><span>${esc(label)}</span></button>`;
    }).join('');
    syncAppbarH();
  }

  function setTab(tab) {
    if (!TAB_LABELS[tab]) tab = 'home';
    // 离开博客栏目时收起文章编辑抽屉（草稿保留在 state.data.blog 里）
    if (state.tab !== tab && postEditorOpen()) closePostEditor(true);
    state.tab = tab;
    const cat = TAB_CAT[tab] || 'content';
    state.cat = cat;
    state.catLast[cat] = tab;
    $$('#sideCats button[data-cat]').forEach((b) => {
      const on = b.dataset.cat === cat;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    $$('#sideSys button[data-tab]').forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    const group = TABS.find((x) => x.key === cat);
    const subLabel = $('#subLabel');
    if (subLabel) subLabel.innerHTML = `<i aria-hidden="true"></i>${esc(group ? group.group : '')}${group ? ` <small>${esc(group.en)}</small>` : ''}`;
    $$('#tabs button[data-tab]').forEach((b) => {
      b.hidden = b.dataset.cat !== cat;
      const on = b.dataset.tab === tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    const tabsNav = $('#tabs');
    if (tabsNav && typeof tabsNav.scrollTo === 'function') tabsNav.scrollTo({ left: 0 });
    $$('.panel').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
    renderSecbar();
    updatePreviewForTab();
  }

  function setCat(cat) {
    const g = TABS.find((x) => x.key === cat);
    if (!g) return;
    const last = state.catLast[cat];
    const valid = last && g.items.some(([k]) => k === last);
    setTab(valid ? last : g.items[0][0]);
  }

  /* ------------------------------------------------------------------------
     面板一：作品
     ------------------------------------------------------------------------ */
  function usageSets() {
    return {
      vf: new Set(state.data.viewfinder),
      jf: new Set(state.data.journey.frames.map((f) => f.slug)),
    };
  }

  function renderWorksPanel() {
    const el = $('#panel-works');
    const d = state.data;
    const use = usageSets();
    const rows = d.works.map((w, i) => `
      <div class="wrow" data-idx="${i}">
        <span class="wrow__no">${pad2(i + 1)}</span>
        <img class="wrow__thumb" src="${esc(imgSrc(w.card))}" alt="" loading="lazy">
        <div class="wrow__main">
          <div class="wrow__title"><strong>${esc(w.zh)}</strong><em>${esc(w.en)}</em></div>
          <div class="wrow__meta">${esc(CATS[w.cat])} · ${esc(w.place || '—')}${w.spot ? ' · ' + esc(w.spot) : ''} · ${esc(w.year || '—')} · ${esc(w.exif.filter(Boolean).join(' · ') || '无参数')}</div>
          <div class="chips">
            <span>${esc(w.size)}</span>
            <span>${esc(ratioLabel(w.ratio))}</span>
            ${w.offset ? '<span>错落</span>' : ''}
            ${use.vf.has(w.slug) ? '<span class="chip--v">首屏取景框</span>' : ''}
            ${use.jf.has(w.slug) ? '<span class="chip--c">专题</span>' : ''}
            ${w.card.indexOf('uploads/') === 0 ? '<span class="chip--sun">后台上传</span>' : ''}
            ${/^https?:\/\//i.test(w.card) ? '<span class="chip--sun">图床外链</span>' : ''}
          </div>
        </div>
        <div class="wrow__ops">
          <button class="abtn abtn--sq" type="button" data-act="up" aria-label="上移" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="abtn abtn--sq" type="button" data-act="down" aria-label="下移" ${i === d.works.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="abtn abtn--sm" type="button" data-act="edit">编辑</button>
          <button class="abtn abtn--sm abtn--danger" type="button" data-act="delete">删除</button>
        </div>
      </div>`).join('');

    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>作品</h2>
          <p>摄影页（photo.html）的作品选辑、大图灯箱、取景框和专题画廊都读取这里的数据；首页的「摄影」区与摄影页首屏各有一个取景框。用 ↑ ↓ 调整顺序，点「编辑」修改文案或更换照片。保存更改后刷新网站即可看到效果。</p>
        </div>
        <div class="panel__head-ops">
          <button class="abtn abtn--primary" type="button" id="addWorkBtn">＋ 新增作品</button>
        </div>
      </div>
      ${d.works.length
        ? `<div class="worklist">${rows}</div>`
        : '<div class="notice">还没有作品。点右上角「新增作品」上传第一张照片。</div>'}
      <p class="notice">当前共 <b>${d.works.length}</b> 帧。筛选计数、作品总数、灯箱张数、摄影页「关于摄影」里的分类计数与「01 — N」序号都会自动更新；摄影页的首屏标题、作品区/关于摄影文案、引用与返回链接在「摄影页」栏目里修改。</p>`;
  }

  function deleteWork(i) {
    const w = state.data.works[i];
    if (!w) return;
    const usedBy = [];
    if (state.data.viewfinder.indexOf(w.slug) >= 0) usedBy.push('首屏取景框');
    if (state.data.journey.frames.some((f) => f.slug === w.slug)) usedBy.push('专题画廊');
    const extra = usedBy.length ? `\n\n它也会从「${usedBy.join('」「')}」中移除。` : '';
    const upload = w.card.indexOf('uploads/') === 0 ? '\n后台上传的图片会在保存更改后一并删除。'
      : (/^https?:\/\//i.test(w.card) ? '\n图床上的旧图会在保存更改后自动清理（仅 pxi_ 接入令牌）。' : '');
    if (!window.confirm(`确定删除「${w.zh}」吗？${extra}${upload}`)) return;

    state.data.works.splice(i, 1);
    state.data.viewfinder = state.data.viewfinder.filter((s) => s !== w.slug);
    state.data.journey.frames = state.data.journey.frames.filter((f) => f.slug !== w.slug);
    renderAll();
  }

  /* ------------------------------------------------------------------------
     面板二：首屏取景框
     ------------------------------------------------------------------------ */
  function workOptions(selected) {
    return state.data.works.map((w) =>
      `<option value="${esc(w.slug)}"${w.slug === selected ? ' selected' : ''}>${esc(w.zh)}${w.en ? ' · ' + esc(w.en) : ''}（${esc(CATS[w.cat])}${w.spot ? ' · ' + esc(w.spot) : ''}）</option>`
    ).join('');
  }

  function renderViewfinderPanel() {
    const el = $('#panel-viewfinder');
    const d = state.data;
    const vf = d.viewfinder;
    const canAdd = vf.length < 5 && vf.length < d.works.length;
    const rows = vf.map((slug, i) => `
      <div class="vf-row" data-idx="${i}">
        <span class="vf-row__no">${pad2(i + 1)}</span>
        <label class="afield"><select data-vf-select aria-label="第 ${i + 1} 帧的作品">${workOptions(slug)}</select></label>
        <div class="vf-row__ops">
          <button class="abtn abtn--sq" type="button" data-act="up" aria-label="上移" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="abtn abtn--sq" type="button" data-act="down" aria-label="下移" ${i === vf.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="abtn abtn--sq abtn--danger" type="button" data-act="remove" aria-label="移出取景框">✕</button>
        </div>
      </div>`).join('');

    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>首屏取景框</h2>
          <p>首页「摄影」区和摄影页首屏右侧的「取景框」每 6 秒自动换一帧，也是访客第一眼看到的作品。建议放 3–5 帧最有代表性的照片，按这里的顺序轮播。画面固定按 3:2 横向居中裁切；标题、地点、参数与说明都来自作品本身，改作品即同步。</p>
        </div>
        <div class="panel__head-ops">
          <button class="abtn abtn--primary" type="button" id="addVfBtn" ${canAdd ? '' : 'disabled'}>＋ 添加一帧</button>
        </div>
      </div>
      ${vf.length ? `<div class="vf-list">${rows}</div>` : '<div class="vf-empty">取景框里还没有作品。</div>'}
      <p class="notice">当前 <b>${vf.length} / 5</b> 帧。如果一帧都不放，取景框会自动取作品列表里的前 5 帧。</p>`;
  }

  /* ------------------------------------------------------------------------
     面板三：专题
     ------------------------------------------------------------------------ */
  function routeSvg(stops) {
    if (!stops.length) {
      return '<text x="160" y="54" text-anchor="middle" fill="rgba(243,244,248,.42)">还没有站点</text>';
    }
    const pts = stops.map((s) => `${s.x},${s.y}`).join(' ');
    const dots = stops.map((s, i) => {
      const last = i === stops.length - 1;
      const r = last ? 5 : (i === 0 ? 3.5 : 3);
      return `<circle cx="${s.x}" cy="${s.y}" r="${r}" class="route__dot${last ? ' route__dot--end' : ''}"/>`;
    }).join('');
    const labels = stops.map((s) => {
      const right = Number(s.x) >= 292;
      const x = right ? 306 : s.x;
      const anchor = right ? 'end' : 'middle';
      const y = Math.max(26, Math.min(86, Number(s.y) + 18));
      return `<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(s.name)}</text>`;
    }).join('');
    return `<line x1="12" y1="92" x2="308" y2="92" class="route__base"/><polyline points="${pts}" class="route__line"/>${dots}${labels}`;
  }

  function updateRoutePreview() {
    const svg = $('#routePreview');
    if (!svg || !state.data) return;
    const j = state.data.journey;
    svg.innerHTML = routeSvg(j.route.stops);
    const caps = $$('.route-preview__cap span');
    if (caps[0]) caps[0].textContent = j.route.capLeft;
    if (caps[1]) caps[1].textContent = j.route.capRight;
  }

  function renderJourneyPanel() {
    const el = $('#panel-journey');
    const d = state.data;
    const j = d.journey;

    const stops = j.route.stops.map((s, i) => `
      <div class="jrow jrow--stop" data-jrow="stop" data-idx="${i}">
        <label class="afield"><span>名称</span><input type="text" data-j="stops.${i}.name" value="${esc(s.name)}" maxlength="16" placeholder="站点名称"></label>
        <label class="afield"><span>x</span><input type="number" data-j="stops.${i}.x" value="${esc(s.x)}" min="0" max="320" step="1"></label>
        <label class="afield"><span>y</span><input type="number" data-j="stops.${i}.y" value="${esc(s.y)}" min="6" max="74" step="1"></label>
        <div class="jrow__ops">
          <button class="abtn abtn--sq" type="button" data-jact="up" aria-label="上移" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="abtn abtn--sq" type="button" data-jact="down" aria-label="下移" ${i === j.route.stops.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="abtn abtn--sq abtn--danger" type="button" data-jact="remove" aria-label="删除">✕</button>
        </div>
      </div>`).join('');

    const specs = j.specs.map((s, i) => `
      <div class="jrow jrow--spec" data-jrow="spec" data-idx="${i}">
        <label class="afield"><span>名称</span><input type="text" data-sp="k" value="${esc(s.k)}" maxlength="20" placeholder="里程"></label>
        <label class="afield"><span>内容</span><input type="text" data-sp="v" value="${esc(s.v)}" maxlength="80" placeholder="1,860 km"></label>
        <div class="jrow__ops">
          <button class="abtn abtn--sq" type="button" data-jact="up" aria-label="上移" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="abtn abtn--sq" type="button" data-jact="down" aria-label="下移" ${i === j.specs.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="abtn abtn--sq abtn--danger" type="button" data-jact="remove" aria-label="删除">✕</button>
        </div>
      </div>`).join('');

    const frames = j.frames.map((f, i) => `
      <div class="jrow jrow--frame" data-jrow="frame" data-idx="${i}">
        <label class="afield"><span>作品</span><select data-fr="slug">${workOptions(f.slug)}</select></label>
        <label class="afield"><span>宽度 px</span><input type="number" data-fr="w" value="${esc(f.w)}" min="240" max="760" step="10"></label>
        <label class="afield"><span>画幅</span><select data-fr="r">${JRATIOS.map((r) => `<option value="${r}"${r === f.r ? ' selected' : ''}>${r.replace(/ \/ /g, ' : ')}</option>`).join('')}</select></label>
        <label class="acheck"><input type="checkbox" data-fr="drop" ${f.drop ? 'checked' : ''}> 下沉</label>
        <div class="jrow__ops">
          <button class="abtn abtn--sq" type="button" data-jact="up" aria-label="上移" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="abtn abtn--sq" type="button" data-jact="down" aria-label="下移" ${i === j.frames.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="abtn abtn--sq abtn--danger" type="button" data-jact="remove" aria-label="删除">✕</button>
        </div>
      </div>`).join('');

    const mfOpts = [['landscape', '风景 landscape'], ['all', '全部作品 all'], ['architecture', '建筑 architecture'], ['city', '城市 city'], ['daily', '日常 daily'], ['', '不显示这个链接']]
      .map(([v, label]) => `<option value="${v}"${v === j.moreFilter ? ' selected' : ''}>${label}</option>`).join('');

    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>专题「向北的公路」</h2>
          <p>深色专题区是摄影页的收尾章节：左边是标题、路线示意图和规格表，右边是可以横向拖动的画廊。这里的文字、站点、参数和画面都能改；关掉「显示专题区」或画廊里一帧都没有时，摄影页会自动隐藏整块专题。</p>
        </div>
      </div>

      <div class="jsec">
        <label class="jtoggle"><input type="checkbox" id="jEnabled" ${j.enabled ? 'checked' : ''}> 在摄影页显示专题区</label>
        <div class="agrid agrid--2">
          <label class="afield"><span>顶部小字 · 左（meta-row）</span><input type="text" data-j="metaLeft" value="${esc(j.metaLeft)}" maxlength="80" placeholder="JOURNEY / 专题 01"></label>
          <label class="afield"><span>顶部小字 · 右（meta-row）</span><input type="text" data-j="metaRight" value="${esc(j.metaRight)}" maxlength="80" placeholder="NORTHBOUND · 5 FRAMES · 1,860 KM"></label>
          <label class="afield"><span>方块 kicker</span><input type="text" data-j="kicker" value="${esc(j.kicker)}" maxlength="60" placeholder="专题 / JOURNEY 01"></label>
          <label class="afield"><span>英文副题</span><input type="text" data-j="en" value="${esc(j.en)}" maxlength="90" placeholder="HEAD NORTH, UNTIL THE STARS SHOW UP."></label>
        </div>
      </div>

      <div class="jsec">
        <h3 class="jsec__title">标题与导语</h3>
        <p class="jsec__desc">标题固定分两行显示。第二行里与「高亮词」完全相同的文字会变成氦黄色；高亮词留空则整行都用纸白色。</p>
        <div class="agrid agrid--3">
          <label class="afield"><span>标题第一行</span><input type="text" data-j="titleLine1" value="${esc(j.titleLine1)}" maxlength="24" placeholder="向北开，"></label>
          <label class="afield"><span>标题第二行</span><input type="text" data-j="titleLine2" value="${esc(j.titleLine2)}" maxlength="30" placeholder="直到看见星河。"></label>
          <label class="afield"><span>高亮词（氦黄）</span><input type="text" data-j="accent" value="${esc(j.accent)}" maxlength="12" placeholder="星河"></label>
        </div>
        <label class="afield"><span>导语段落</span><textarea data-j="desc" rows="3" maxlength="400">${esc(j.desc)}</textarea></label>
      </div>

      <div class="jsec">
        <h3 class="jsec__title">路线示意图</h3>
        <p class="jsec__desc">示意图是一块 320 × 100 的画布：x 向右（0–320），y 向下（6–74）。站点按顺序连成折线，第一个站点是青色空心圆，最后一个自动变成氦黄实心圆。下方预览与主页的图完全一致。</p>
        <div class="route-preview">
          <svg viewBox="0 0 320 100" id="routePreview" aria-hidden="true"></svg>
          <div class="route-preview__cap"><span>${esc(j.route.capLeft)}</span><span>${esc(j.route.capRight)}</span></div>
        </div>
        <div class="jrow-head jrow-head--stop"><span>站点名称</span><span>横坐标 x</span><span>纵坐标 y</span><span></span></div>
        ${stops || '<div class="jempty">还没有站点，添加两三个站点就会连成路线；全部删除后路线图会自动隐藏。</div>'}
        <div style="margin:2px 0 14px"><button class="abtn abtn--sm" type="button" data-jadd="stop" ${j.route.stops.length >= 8 ? 'disabled' : ''}>＋ 添加站点</button></div>
        <div class="agrid agrid--2">
          <label class="afield"><span>路线图下方 · 左</span><input type="text" data-j="route.capLeft" value="${esc(j.route.capLeft)}" maxlength="80" placeholder="R-03 / R-07 · 海拔 300 — 2,400 m"></label>
          <label class="afield"><span>路线图下方 · 右</span><input type="text" data-j="route.capRight" value="${esc(j.route.capRight)}" maxlength="40" placeholder="1,860 KM"></label>
        </div>
      </div>

      <div class="jsec">
        <h3 class="jsec__title">规格表</h3>
        <p class="jsec__desc">标题下方的几行「名称 / 内容」，例如路线、里程、时间、画面。最多 6 行。</p>
        ${specs || '<div class="jempty">还没有参数行。</div>'}
        <div style="margin:2px 0 14px"><button class="abtn abtn--sm" type="button" data-jadd="spec" ${j.specs.length >= 6 ? 'disabled' : ''}>＋ 添加一行</button></div>
      </div>

      <div class="jsec">
        <h3 class="jsec__title">画廊画面</h3>
        <p class="jsec__desc">右侧横向画廊里的作品与顺序。「宽度」是桌面端卡片宽度（240–760 px，手机上会自动收窄到不超过屏幕 80%）；「画幅」决定卡片比例，建议和下面「作品」里的画幅一致；勾选「下沉」会让相邻卡片上下错落。最多 8 张。</p>
        <div class="jrow-head jrow-head--frame"><span>作品</span><span>宽度 px</span><span>画幅</span><span>错落</span><span></span></div>
        ${frames || '<div class="jempty">画廊里还没有画面。</div>'}
        <div style="margin:2px 0 14px"><button class="abtn abtn--sm" type="button" data-jadd="frame" ${j.frames.length >= 8 || !d.works.length ? 'disabled' : ''}>＋ 添加一张画面</button></div>
      </div>

      <div class="jsec">
        <h3 class="jsec__title">底部链接</h3>
        <p class="jsec__desc">专题底部的文字链接：点击后会在作品选辑里按所选主题筛选，并滚动回作品区。</p>
        <div class="agrid agrid--2">
          <label class="afield"><span>链接文字</span><input type="text" data-j="moreText" value="${esc(j.moreText)}" maxlength="60" placeholder="在作品选辑里看全部「风景」"></label>
          <label class="afield"><span>点击后筛选</span><select data-j="moreFilter">${mfOpts}</select></label>
        </div>
      </div>`;

    updateRoutePreview();
  }

  function onJourneyInput(e) {
    const t = e.target;
    const j = state.data.journey;
    if (t.dataset.j) {
      const key = t.dataset.j;
      if (key.indexOf('stops.') === 0) {
        const parts = key.split('.');
        const s = j.route.stops[Number(parts[1])];
        if (!s) return;
        if (parts[2] === 'name') {
          s.name = t.value;
        } else {
          if (t.value === '') return;
          const n = Number(t.value);
          if (!Number.isFinite(n)) return;
          s[parts[2]] = parts[2] === 'x' ? clamp(n, 0, 320) : clamp(n, 6, 74);
        }
        markDirty();
        updateRoutePreview();
        return;
      }
      if (key === 'route.capLeft') j.route.capLeft = t.value;
      else if (key === 'route.capRight') j.route.capRight = t.value;
      else if (Object.prototype.hasOwnProperty.call(j, key) && key !== 'route' && key !== 'specs' && key !== 'frames') j[key] = t.value;
      markDirty();
      if (key === 'route.capLeft' || key === 'route.capRight') updateRoutePreview();
      return;
    }
    if (t.dataset.sp !== undefined) {
      const row = t.closest('[data-jrow="spec"]');
      if (!row) return;
      const s = j.specs[Number(row.dataset.idx)];
      if (!s) return;
      s[t.dataset.sp] = t.value;
      markDirty();
      return;
    }
    if (t.dataset.fr !== undefined) {
      const fld = t.dataset.fr;
      if (fld === 'drop') return;
      const row = t.closest('[data-jrow="frame"]');
      if (!row) return;
      const f = j.frames[Number(row.dataset.idx)];
      if (!f) return;
      if (fld === 'w') {
        if (t.value === '') return;
        const n = Number(t.value);
        if (!Number.isFinite(n)) return;
        f.w = Math.round(clamp(n, 240, 760));
      } else {
        f[fld] = t.value;
      }
      markDirty();
    }
  }

  function onJourneyChange(e) {
    const t = e.target;
    const j = state.data.journey;
    if (t.id === 'jEnabled') {
      j.enabled = t.checked;
      markDirty();
      return;
    }
    if (t.dataset.fr === 'drop') {
      const row = t.closest('[data-jrow="frame"]');
      if (!row) return;
      const f = j.frames[Number(row.dataset.idx)];
      if (!f) return;
      f.drop = t.checked;
      markDirty();
      return;
    }
    if (t.dataset.fr === 'slug' || t.dataset.fr === 'r') {
      const row = t.closest('[data-jrow="frame"]');
      if (!row) return;
      const f = j.frames[Number(row.dataset.idx)];
      if (!f) return;
      f[t.dataset.fr] = t.value;
      markDirty();
    }
  }

  function onJourneyClick(e) {
    const btn = e.target.closest('button');
    if (!btn) return;
    const j = state.data.journey;
    if (btn.dataset.jadd) {
      const kind = btn.dataset.jadd;
      if (kind === 'stop' && j.route.stops.length < 8) {
        j.route.stops.push({ name: '新站点', x: 160, y: 40 });
      } else if (kind === 'spec' && j.specs.length < 6) {
        j.specs.push({ k: '标签', v: '内容' });
      } else if (kind === 'frame' && j.frames.length < 8 && state.data.works.length) {
        const used = new Set(j.frames.map((f) => f.slug));
        const pick = state.data.works.find((w) => !used.has(w.slug)) || state.data.works[0];
        j.frames.push({ slug: pick.slug, w: 420, r: '3 / 2', drop: false });
      } else {
        return;
      }
      renderJourneyPanel();
      markDirty();
      return;
    }
    const act = btn.dataset.jact;
    const row = btn.closest('[data-jrow]');
    if (!act || !row) return;
    const idx = Number(row.dataset.idx);
    const kind = row.dataset.jrow;
    const arr = kind === 'stop' ? j.route.stops : kind === 'spec' ? j.specs : j.frames;
    if (arr[idx] === undefined) return;
    if (act === 'up' && idx > 0) {
      [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
    } else if (act === 'down' && idx < arr.length - 1) {
      [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
    } else if (act === 'remove') {
      arr.splice(idx, 1);
    } else {
      return;
    }
    renderJourneyPanel();
    markDirty();
  }

  /* ------------------------------------------------------------------------
     页面内容表单（首页 / 摄影页 / 项目 / 技能 / 关于 / 关注 / 联系与页脚）
     用一份 schema 描述每栏的字段，渲染成与「专题」面板同风格的细线表单。
     字段：t=单行文本 area=多行 rich=支持 **高亮** 与 [文字](链接) num 数字 bool 开关 sel 下拉 img 图片 slist 文本列表 list 对象列表
     ------------------------------------------------------------------------ */
  const RICH_HINT = '富文本：**文字** 高亮 · 换行保留 · [文字](链接) 生成链接';
  const TONE_OPTS = [['', '无'], ['cyan', '青 cyan'], ['violet', '紫 violet'], ['sun', '氦黄 sun'], ['coral', '珊瑚 coral']];
  const STAGE_OPTS = [['ink', '墨蓝 ink'], ['violet', '紫 violet'], ['sun', '氦黄 sun'], ['coral', '珊瑚 coral'], ['ice', '冰白 ice']];
  const CAT_OPTS = [['landscape', '风景 landscape'], ['architecture', '建筑 architecture'], ['city', '城市 city'], ['daily', '日常 daily']];

  const F = {
    t: (p, l, o) => ({ t: 'text', p, l, ...(o || {}) }),
    // 富文本字段用两行文本域：单行 input 会吞掉换行，而标题常常需要 \n 断行
    r: (p, l, o) => ({ t: 'area', p, l, rows: 2, rich: true, ...(o || {}) }),
    ta: (p, l, o) => ({ t: 'area', p, l, ...(o || {}) }),
    ra: (p, l, o) => ({ t: 'area', p, l, rich: true, ...(o || {}) }),
    n: (p, l, o) => ({ t: 'num', p, l, step: 1, ...(o || {}) }),
    b: (p, l, o) => ({ t: 'bool', p, l, ...(o || {}) }),
    s: (p, l, opts, o) => ({ t: 'sel', p, l, opts, ...(o || {}) }),
    img: (p, l, o) => ({ t: 'img', p, l, ...(o || {}) }),
    sl: (p, l, o) => ({ t: 'slist', p, l, ...(o || {}) }),
    list: (p, l, of, o) => ({ t: 'list', p, l, of, ...(o || {}) }),
  };
  // 列表项内的字段（k 为相对键名）；KL 用于列表项里的嵌套列表
  const K = (k, t, l, o) => ({ k, t, l, ...(o || {}) });
  const KL = (k, l, of, o) => ({ k, t: 'list', l, of, ...(o || {}) });

  const FORMS = {
    home: {
      title: '首页',
      desc: '首页 <code>index.html</code> 从首屏到页脚的全部文案。带「富文本」标记的字段支持 <code>**高亮**</code>、换行与 <code>[文字](链接)</code>。',
      sections: [
        {
          title: '聚合模式 · AGGREGATE', cols: 2,
          desc: '聚合模式把首页改为一张卡片墙（关于我 / 作品 / 摄影 / 博客 / 技能 / 关注 / 数字 / GitHub），点卡片会先播放展开动效再进入对应页面。打开开关后首页只显示聚合卡片墙：首屏、滚动字带与下面各板块暂时隐藏（内容与「布局与导航」的设置都会保留，关掉开关即恢复长滚动首页）。卡片里的数字、项目、文章、技能与平台列表来自对应栏目，自动更新；卡片墙顶部横幅复用「滚动字带」的条目。',
          fields: [
            F.b('home.aggregateEnabled', '启用聚合模式（首页显示聚合卡片墙）', { wide: true, hint: '开启后右侧预览立即切换为聚合卡片墙；关闭即恢复原来的长滚动首页。' }),
            F.t('home.aggregate.kicker', '中文小标'), F.t('home.aggregate.kickerEn', '英文小标'),
            F.r('home.aggregate.title', '标题（粗体高亮，可换行）'), F.ta('home.aggregate.intro', '导语（卡片墙右上方说明）'),
          ],
        },
        {
          title: '首屏 · HERO', cols: 2,
          fields: [
            F.t('home.hero.descriptor', '顶部小字'),
            F.r('home.hero.en', '英文副题（粗体高亮）'),
            F.t('home.hero.title1', '大标题第一行', { max: 24 }),
            F.t('home.hero.title2', '大标题第二行', { max: 24 }),
            F.ra('home.hero.lead', '导语段落'),
            F.t('home.hero.btn1.label', '主按钮文字'), F.t('home.hero.btn1.href', '主按钮链接', { ph: 'photo.html' }),
            F.t('home.hero.btn2.label', '次按钮文字'), F.t('home.hero.btn2.href', '次按钮链接', { ph: '#about' }),
            F.list('home.hero.domains', '首屏右侧的卡片', [
              K('title', 'text', '标题', { max: 12 }), K('text', 'text', '说明', { max: 60 }),
            ], { max: 6, cols: 2, add: '添加一张卡片', itemName: '卡片' }),
          ],
        },
        {
          title: '电量开关（首屏右下角的小机关）', cols: 3,
          fields: [
            F.t('home.hero.field.kicker', '小标题'), F.t('home.hero.field.meterLabel', '刻度标签'),
            F.t('home.hero.field.stateStand', '满格状态文字'), F.t('home.hero.field.stateMoving', '放电中文字'), F.t('home.hero.field.stateLie', '省电状态文字'),
            F.t('home.hero.field.btnStand', '切到省电按钮'), F.t('home.hero.field.btnLie', '充满电按钮'), F.t('home.hero.field.hint', '提示'),
          ],
        },
        {
          title: '滚动字带 · MARQUEE',
          desc: '首屏下方无限滚动的文字带。关掉开关后首页不再显示这条字带（下面的条目会保留，随时可以再打开）；至少保留 4 条滚动才连贯，勾选「空心描边」的那条是描边字。',
          fields: [
            F.b('home.marqueeEnabled', '显示滚动字带', { wide: true, hint: '关闭后首页不显示滚动字带，右侧预览会立即隐藏它；下面的条目内容仍会保留。' }),
            F.list('home.marquee', '字带条目', [
              K('text', 'text', '文字（**粗体** 高亮）', { max: 80 }), K('outline', 'bool', '空心描边'),
            ], { max: 10, cols: 2, add: '添加一条', itemName: '条目' }),
          ],
        },
        {
          title: '关于 ABOUT 区', cols: 2,
          fields: [
            F.t('home.about.kicker', '中文小标'), F.t('home.about.kickerEn', '英文小标'),
            F.r('home.about.title', '标题（粗体高亮，可换行）'), F.t('home.about.intro', '标题下方说明'),
            F.t('home.about.portraitTag', '头像右上角标签'), F.t('home.about.portraitAlt', '头像替代文字 alt'),
            F.t('home.about.portraitCapL', '头像下方左字'), F.t('home.about.portraitCapR', '头像下方右字'),
            F.t('home.about.bodyTitle', '正文小标题'), F.t('home.about.linkLabel', '底部链接文字'), F.t('home.about.linkHref', '底部链接地址'),
            F.sl('home.about.paragraphs', '正文段落（**粗体** 高亮）', { max: 300, area: true, rich: true, maxItems: 6, add: '添加一段' }),
            F.list('home.about.facts', '数字标签（头像下方）', [
              K('k', 'text', '名称', { max: 16 }), K('v', 'text', '内容（可用 [文字](链接)）', { max: 160 }),
            ], { max: 10, cols: 2, add: '添加一项', itemName: '标签' }),
          ],
        },
        {
          title: '摄影区 · PHOTO', cols: 2,
          desc: '首页的「摄影」章节：左侧主题分类的帧数按作品自动统计，右侧是取景框（帧在「取景框」栏目管理）。',
          fields: [
            F.t('home.photo.kicker', '中文小标'), F.t('home.photo.kickerEn', '英文小标'),
            F.r('home.photo.title', '标题（粗体高亮，可换行）'), F.ta('home.photo.intro', '导语'),
            F.t('home.photo.btn1.label', '主按钮文字'), F.t('home.photo.btn1.href', '主按钮链接'),
            F.t('home.photo.btn2.label', '次按钮文字'), F.t('home.photo.btn2.href', '次按钮链接'),
          ],
        },
        {
          title: '精选项目区 · WORK', cols: 2,
          desc: '项目卡片本身在「项目」栏目管理；这里只改区块标题。',
          fields: [
            F.t('home.work.kicker', '中文小标'), F.t('home.work.kickerEn', '英文小标'),
            F.r('home.work.title', '标题（粗体高亮，可换行）'), F.ta('home.work.intro', '导语'),
            F.t('home.work.moreLabel', '「查看更多」链接文字'), F.t('home.work.moreHref', '链接地址'),
          ],
        },
        {
          title: '技能区 · SKILLS', cols: 2,
          desc: '技能条本身在「技能」栏目管理；这里只改区块标题。',
          fields: [
            F.t('home.skills.kicker', '中文小标'), F.t('home.skills.kickerEn', '英文小标'),
            F.r('home.skills.title', '标题（粗体高亮，可换行）'), F.ta('home.skills.intro', '导语'),
            F.t('home.skills.moreLabel', '「查看更多」链接文字'), F.t('home.skills.moreHref', '链接地址'),
          ],
        },
        {
          title: '博客区 · JOURNAL', cols: 2,
          desc: '首页的「博客」章节：自动展示最新 3 篇文章（置顶优先，其次按日期从新到旧）；文章本身在「文章」栏目管理，博客页文案在「分类与设置」栏目。',
          fields: [
            F.t('home.blog.kicker', '中文小标'), F.t('home.blog.kickerEn', '英文小标'),
            F.r('home.blog.title', '标题（粗体高亮，可换行）'), F.ta('home.blog.intro', '导语'),
            F.t('home.blog.moreLabel', '「查看全部」链接文字'), F.t('home.blog.moreHref', '链接地址'),
          ],
        },
        {
          title: '数字条 · STATS',
          desc: '首页的数字统计，滚入视口时会从 0 滚动到目标值。',
          fields: [
            F.list('stats', '数字条目', [
              K('value', 'num', '数值 0–9999', { min: 0, max: 9999 }), K('pad', 'num', '补零到几位（0/1 不补）', { min: 0, max: 4 }), K('suffix', 'text', '后缀', { max: 8, ph: '+' }),
              K('label', 'text', '中文标签', { max: 20 }), K('en', 'text', '英文标签', { max: 40 }), K('tone', 'sel', '配色', { opts: TONE_OPTS }),
            ], { max: 6, cols: 3, add: '添加一个数字', itemName: '数字' }),
          ],
        },
        {
          title: '关注区 · FOLLOW（首页）', cols: 2,
          desc: '关注平台的完整列表在「关注」栏目管理；这里是首页展示的胶囊按钮与二维码。',
          fields: [
            F.t('home.follow.kicker', '中文小标'), F.t('home.follow.kickerEn', '英文小标'),
            F.r('home.follow.title', '标题（粗体高亮，可换行）'), F.ta('home.follow.lead', '导语'),
            F.list('home.follow.pills', '平台胶囊按钮', [
              K('label', 'text', '文字', { max: 30 }), K('href', 'text', '链接', { max: 200 }), K('external', 'bool', '新窗口打开'),
            ], { max: 10, cols: 3, add: '添加一个平台', itemName: '平台' }),
            F.list('home.follow.qrs', '二维码', [
              K('img', 'img', '二维码图片'), K('w', 'num', '宽 px', { min: 16, max: 4000 }), K('h', 'num', '高 px', { min: 16, max: 4000 }),
              K('alt', 'text', '替代文字 alt', { max: 80 }), K('label', 'text', '名称', { max: 16 }), K('small', 'text', '小字', { max: 16 }),
              K('href', 'text', '点击链接（可留空）', { max: 200 }),
            ], { max: 4, cols: 2, add: '添加一个二维码', itemName: '二维码' }),
            F.t('home.follow.ghKicker', 'GitHub 区小字'), F.r('home.follow.ghTitle', 'GitHub 区标题'), F.t('home.follow.ghHref', 'GitHub 链接'),
          ],
        },
        {
          title: '联系区 · CONTACT（首页）', cols: 2,
          desc: '首页底部的深色联系区。联系页的更多字段在「联系与页脚」栏目。',
          fields: [
            F.t('home.contact.kicker', '中文小标'), F.t('home.contact.kickerEn', '英文小标'),
            F.r('home.contact.title', '标题（粗体高亮，可换行）'), F.ta('home.contact.lead', '导语'),
            F.sl('home.contact.emails', '邮箱地址', { max: 120, maxItems: 4, add: '添加邮箱', ph: 'name@example.com' }),
            F.list('home.contact.mini', '快捷链接', [
              K('label', 'text', '文字'), K('href', 'text', '链接'), K('external', 'bool', '新窗口打开'),
            ], { max: 6, cols: 3, add: '添加链接', itemName: '链接' }),
            F.t('home.contact.panelHead', '右侧面板小字'), F.t('home.contact.panelTitle', '右侧面板标题'), F.t('home.contact.panelBtn', '右侧面板按钮文字'),
            F.list('home.contact.panelFacts', '右侧面板信息行', [
              K('k', 'text', '名称'), K('v', 'area', '内容（可换行）', { rows: 1, max: 200 }),
            ], { max: 8, cols: 2, add: '添加一行', itemName: '信息' }),
          ],
        },
      ],
    },

    photo: {
      title: '摄影页',
      desc: '摄影页 <code>photo.html</code> 的文案：首屏取景框、作品选辑、关于摄影与返回链接。作品、取景框帧、专题与「喜欢拍什么」的帧数分别在「作品」「取景框」「专题」栏目里管理，这里只改文字。',
      sections: [
        {
          title: '首屏 · HERO', cols: 2,
          fields: [
            F.t('photoPage.kicker', '中文小标'), F.t('photoPage.kickerEn', '英文小标'),
            F.r('photoPage.eyebrow', '顶部小字（青色高亮）'),
            F.t('photoPage.title1', '大标题第一行', { max: 24 }), F.r('photoPage.title2', '大标题第二行（高亮）', { max: 30 }),
            F.ra('photoPage.lead', '导语'),
            F.t('photoPage.btn1.label', '主按钮文字'), F.t('photoPage.btn1.href', '主按钮链接'),
            F.t('photoPage.btn2.label', '次按钮文字'), F.t('photoPage.btn2.href', '次按钮链接'),
            F.t('photoPage.downLabel', '向下滚动提示'),
            F.list('photoPage.marks', '取景框左侧的主题小标签', [
              K('title', 'text', '主题', { max: 12 }), K('text', 'text', '说明', { max: 60 }),
            ], { max: 4, cols: 2, add: '添加一个主题', itemName: '主题' }),
          ],
        },
        {
          title: '作品选辑 · WORKS', cols: 2,
          fields: [
            F.t('photoPage.worksMetaLeft', '顶部左小字'), F.t('photoPage.worksKicker', '中文小标'), F.t('photoPage.worksKickerEn', '英文小标'),
            F.r('photoPage.worksTitle', '标题（粗体高亮，可换行）'), F.ta('photoPage.worksIntro', '导语'),
          ],
        },
        {
          title: '关于摄影 · ABOUT', cols: 2,
          fields: [
            F.t('photoPage.aboutMetaLeft', '顶部左小字'), F.t('photoPage.aboutMetaRight', '顶部右小字'),
            F.t('photoPage.aboutKicker', '中文小标'), F.t('photoPage.aboutKickerEn', '英文小标'),
            F.r('photoPage.aboutTitle', '标题（粗体高亮，可换行）'), F.ta('photoPage.aboutIntro', '导语'),
            F.sl('photoPage.aboutTexts', '正文段落（**粗体** 高亮）', { max: 400, area: true, rich: true, maxItems: 6, add: '添加一段' }),
            F.list('photoPage.aboutFacts', '数字标签', [
              K('b', 'text', '数字', { max: 12 }), K('span', 'text', '说明', { max: 24 }),
            ], { max: 6, cols: 2, add: '添加一项', itemName: '标签' }),
            F.list('photoPage.likeCards', '「喜欢拍什么」分类卡片', [
              K('cat', 'sel', '分类（帧数自动统计）', { opts: CAT_OPTS }), K('en', 'text', '英文标题', { max: 24 }), K('text', 'area', '说明', { max: 120, rows: 2 }),
            ], { max: 6, cols: 2, add: '添加一张卡片', itemName: '卡片' }),
            F.ta('photoPage.quoteText', '引用文字'), F.t('photoPage.quoteBy', '引用出处'), F.t('photoPage.quoteSign', '引用署名'),
            F.t('photoPage.backBtn', '返回按钮文字'), F.t('photoPage.backBtnHref', '返回按钮链接'),
            F.t('photoPage.backLink', '文字链接'), F.t('photoPage.backLinkHref', '文字链接地址'),
          ],
        },
      ],
    },

    projects: {
      title: '项目页',
      desc: '项目页 <code>works.html</code> 的页头文案与 GitHub 横幅。项目卡片（名称、介绍、截图等）在「内容数据 → 项目作品」里管理，支持从 GitHub 一键同步。',
      sections: [
        {
          title: '页头 · PAGE HERO', cols: 2,
          fields: [
            F.t('projectsPage.metaLeft', '顶部左小字'), F.t('projectsPage.metaRight', '顶部右小字'),
            F.t('projectsPage.kicker', '中文小标'), F.t('projectsPage.kickerEn', '英文小标'),
            F.r('projectsPage.title', '标题（粗体高亮，可换行）'), F.ta('projectsPage.intro', '导语'),
            F.t('projectsPage.ghKicker', 'GitHub 区小字'), F.r('projectsPage.ghTitle', 'GitHub 区标题'), F.t('projectsPage.ghHref', 'GitHub 链接'),
          ],
        },
      ],
    },

    skills: {
      title: '技能页',
      desc: '技能页 <code>service.html</code> 的页头文案与 GitHub 横幅。技能列表（名称、熟练度、配色、工具）在「内容数据 → 技能列表」里管理，首页深色「技能条」读取同一份列表。',
      sections: [
        {
          title: '页头 · PAGE HERO', cols: 2,
          fields: [
            F.t('servicePage.metaLeft', '顶部左小字'), F.t('servicePage.metaRight', '顶部右小字'),
            F.t('servicePage.kicker', '中文小标'), F.t('servicePage.kickerEn', '英文小标'),
            F.r('servicePage.title', '标题（粗体高亮，可换行）'), F.ta('servicePage.intro', '导语'),
            F.t('servicePage.ghKicker', 'GitHub 区小字'), F.r('servicePage.ghTitle', 'GitHub 区标题'), F.t('servicePage.ghHref', 'GitHub 链接'),
          ],
        },
      ],
    },

    about: {
      title: '关于页',
      desc: '关于页 <code>about.html</code> 的页头、照片、正文、基础信息、时间线与底部链接。',
      sections: [
        {
          title: '页头 · PAGE HERO', cols: 2,
          fields: [
            F.t('aboutPage.metaLeft', '顶部左小字'), F.t('aboutPage.metaRight', '顶部右小字'),
            F.t('aboutPage.kicker', '中文小标'), F.t('aboutPage.kickerEn', '英文小标'),
            F.r('aboutPage.title', '标题（粗体高亮，可换行）'), F.ta('aboutPage.intro', '导语'),
          ],
        },
        {
          title: '照片与基础信息', cols: 2,
          fields: [
            F.img('aboutPage.img', '照片'), F.t('aboutPage.imgAlt', '替代文字 alt'),
            F.t('aboutPage.stageCapL', '照片下方左字'), F.t('aboutPage.stageCapR', '照片下方右字'),
            F.t('aboutPage.name', '姓名'), F.t('aboutPage.nameEn', '英文名'), F.t('aboutPage.role', '身份描述'),
            F.list('aboutPage.facts', '基础信息（dl）', [
              K('k', 'text', '名称'), K('v', 'area', '内容（可换行，可用 [文字](链接)）', { rows: 1, max: 200 }),
            ], { max: 10, cols: 2, add: '添加一行', itemName: '信息' }),
          ],
        },
        {
          title: '正文',
          fields: [
            F.sl('aboutPage.texts', '正文段落（**粗体** 高亮）', { max: 400, area: true, rich: true, maxItems: 6, add: '添加一段' }),
          ],
        },
        {
          title: '时间线 · TIMELINE',
          fields: [
            F.list('aboutPage.timeline', '阶段', [
              K('title', 'text', '阶段名称', { max: 16 }), K('en', 'text', '英文阶段', { max: 30 }),
              KL('rows', '阶段内条目', [
                K('date', 'text', '年份 / 时间', { max: 24 }), K('title', 'text', '事件', { max: 40 }), K('place', 'text', '地点 / 去向', { max: 24 }),
              ], { max: 8, cols: 3, add: '添加一个条目', itemName: '条目' }),
            ], { max: 4, cols: 2, add: '添加一个阶段', itemName: '阶段' }),
          ],
        },
        {
          title: '引用与底部链接', cols: 2,
          fields: [
            F.ta('aboutPage.quoteText', '引用文字'), F.t('aboutPage.quoteCite', '引用出处'),
            F.list('aboutPage.mini', '底部快捷链接', [
              K('small', 'text', '小字', { max: 16 }), K('strong', 'text', '主文字', { max: 16 }), K('text', 'text', '说明', { max: 40 }), K('href', 'text', '链接', { max: 200 }),
            ], { max: 8, cols: 2, add: '添加一个链接', itemName: '链接' }),
          ],
        },
      ],
    },

    follow: {
      title: '关注页',
      desc: '关注页 <code>followme.html</code> 的页头与「关于这个网站」文案。社交平台列表在「内容数据 → 社交平台」里管理；首页「关注」区的文案在「首页」栏目里。',
      sections: [
        {
          title: '页头 · PAGE HERO', cols: 2,
          fields: [
            F.t('followPage.metaLeft', '顶部左小字'), F.t('followPage.metaRight', '顶部右小字'),
            F.t('followPage.kicker', '中文小标'), F.t('followPage.kickerEn', '英文小标'),
            F.r('followPage.title', '标题（粗体高亮，可换行）'), F.ta('followPage.intro', '导语'),
          ],
        },
        {
          title: '关于这个网站', cols: 2,
          fields: [
            F.r('followPage.aboutTitle', '小标题（粗体高亮，可换行）'),
            F.sl('followPage.aboutParas', '段落（**粗体** 高亮，可用 [文字](链接)）', { max: 400, area: true, rich: true, maxItems: 6, add: '添加一段' }),
            F.t('followPage.headTitle', '平台列表小标题'), F.t('followPage.headMeta', '平台列表右侧小字'),
            F.t('followPage.moreLabel', '底部链接文字'), F.t('followPage.moreHref', '底部链接地址'),
            F.t('followPage.ghKicker', 'GitHub 区小字'), F.r('followPage.ghTitle', 'GitHub 区标题'), F.t('followPage.ghHref', 'GitHub 链接'),
          ],
        },
      ],
    },

    contact: {
      title: '联系页',
      desc: '联系页 <code>contact.html</code> 与二维码页 <code>qrcode.html</code> 的文案。全站页眉品牌字与页脚（简介、版权、备案、链接）在「系统设置 → 站点设置」里管理。',
      sections: [
        {
          title: '联系页 · CONTACT', cols: 2,
          desc: '联系页的大标题与第一个邮箱在「首页 → 联系区」里改；这里管理导语、信息表、底部链接与留言表单文案。',
          fields: [
            F.ta('contactPage.lead', '导语'),
            F.list('contactPage.facts', '联系信息（dl）', [
              K('k', 'text', '名称', { max: 24 }), K('v', 'area', '内容（可换行，可用 [文字](链接)）', { rows: 1, max: 160 }),
            ], { max: 8, cols: 2, add: '添加一行', itemName: '信息' }),
            F.list('contactPage.mini', '底部快捷链接', [
              K('label', 'text', '文字'), K('href', 'text', '链接'),
            ], { max: 6, cols: 2, add: '添加一个链接', itemName: '链接' }),
            F.t('contactPage.formHead', '表单小标题'), F.t('contactPage.formTitle', '表单标题'), F.ta('contactPage.formNote', '表单说明'),
            F.t('contactPage.formSubmit', '提交按钮文字'), F.t('contactPage.mailTo', '表单兜底邮箱', { hint: 'mailer.php 发送失败时，用这个邮箱打开邮件客户端' }),
          ],
        },
        {
          title: '二维码页 · QRCODE', cols: 2,
          fields: [
            F.t('qrcodePage.metaLeft', '顶部左小字'), F.t('qrcodePage.metaRight', '顶部右小字'),
            F.t('qrcodePage.kicker', '中文小标'), F.t('qrcodePage.kickerEn', '英文小标'),
            F.r('qrcodePage.title', '标题（粗体高亮，可换行）'), F.ta('qrcodePage.intro', '导语'),
            F.list('qrcodePage.cards', '二维码卡片', [
              K('label', 'text', '小标', { max: 16 }), K('title', 'text', '名称', { max: 20 }), K('text', 'text', '说明', { max: 30 }),
              K('img', 'img', '二维码图片'), K('w', 'num', '宽 px', { min: 16, max: 4000 }), K('h', 'num', '高 px', { min: 16, max: 4000 }),
              K('imgAlt', 'text', '替代文字 alt', { max: 80 }), K('tone', 'sel', '配色', { opts: TONE_OPTS }), K('key', 'text', '标识 key', { max: 16 }),
            ], { max: 4, cols: 2, add: '添加一个二维码', itemName: '二维码' }),
            F.ra('qrcodePage.note', '底部说明'),
          ],
        },
      ],
    },

    /* ---------- 内容数据 DATA：页面里复用的数据集合（与页面文案分开管理） ---------- */
    projectlist: {
      title: '项目作品',
      desc: '项目页 <code>works.html</code> 与首页「精选项目」（只显示勾选了「显示在首页精选」的项目）共用的项目卡片。可以点上方「从 GitHub 同步…」读取公开仓库自动填写，也可以手动新增、编辑、排序（最多 12 个）。项目页页头文案在「页面文案 → 项目页」里改。',
      toolbar: 'github',
      sections: [
        {
          title: '项目作品 · PROJECTS',
          desc: '每个项目的字段较多，按顺序填写即可。替换截图可用「上传图片」或直接修改路径（assets/images/… 或 https:// 直链）。',
          fields: [
            F.list('projects', '项目列表', [
              K('id', 'text', '标识 id', { max: 24, hint: '小写字母 / 数字 / 连字符，仅作数据标识' }),
              K('name', 'text', '中文名', { max: 30 }), K('em', 'text', '英文 / 副名', { max: 24 }),
              K('cat', 'text', '分类', { max: 20 }), K('tag', 'text', '一句话标签', { max: 40 }),
              K('tagline', 'text', '副标题', { max: 80 }), K('tech', 'text', '技术栈', { max: 60 }),
              K('linkLabel', 'text', '链接文字', { max: 40 }), K('linkHref', 'text', '链接地址', { max: 200 }),
              K('text', 'area', '介绍', { max: 600, rows: 3 }),
              K('img', 'img', '项目截图'), K('imgAlt', 'text', '替代文字 alt', { max: 140 }),
              K('imgW', 'num', '图片宽 px', { min: 16, max: 6000 }), K('imgH', 'num', '图片高 px', { min: 16, max: 6000 }),
              K('stage', 'sel', '展示底色', { opts: STAGE_OPTS }), K('contain', 'bool', '图片完整显示（不裁切）'), K('home', 'bool', '显示在首页「精选项目」'),
              K('barName', 'text', '底部条 · 名称', { max: 30 }), K('barText', 'text', '底部条 · 说明', { max: 40 }), K('barRight', 'text', '底部条 · 右侧小字', { max: 60 }),
              KL('specs', '规格行', [
                K('k', 'text', '名称', { max: 12 }), K('v', 'text', '内容（可用 [文字](链接)）', { max: 200 }),
              ], { max: 6, cols: 2, add: '添加一行', itemName: '规格行' }),
            ], { max: 12, cols: 2, add: '添加一个项目', itemName: '项目' }),
          ],
        },
      ],
    },

    skilllist: {
      title: '技能列表',
      desc: '首页深色「技能条」与技能页「技能卡」读取同一份技能列表（名称、熟练度、配色、备注、卡片说明与工具）。技能页页头文案在「页面文案 → 技能页」里改。',
      sections: [
        {
          title: '技能列表 · SKILLS',
          desc: '最多 8 个技能；熟练度 0–100 会同时用于首页技能条的长度与技能页的进度。',
          fields: [
            F.list('skills', '技能列表', [
              K('name', 'text', '中文名', { max: 12 }), K('en', 'text', '英文名', { max: 40 }),
              K('key', 'text', '标识 key', { max: 24, hint: '如 code / design，仅作数据标识' }),
              K('level', 'num', '熟练度 0–100', { min: 0, max: 100 }),
              K('tone', 'sel', '配色', { opts: [['cyan', '青 cyan'], ['violet', '紫 violet'], ['sun', '氦黄 sun'], ['coral', '珊瑚 coral']] }),
              K('note', 'text', '一句话备注', { max: 80 }),
              K('cardText', 'area', '卡片说明', { max: 300, rows: 3 }),
              KL('tools', '工具 / 子项', [
                K('name', 'text', '名称', { max: 24 }), K('level', 'num', '熟练度 0–100', { min: 0, max: 100 }),
              ], { max: 10, cols: 2, add: '添加一项', itemName: '工具' }),
            ], { max: 8, cols: 2, add: '添加一个技能', itemName: '技能' }),
          ],
        },
      ],
    },

    sociallist: {
      title: '社交平台',
      desc: '关注页 <code>followme.html</code> 的社交平台列表。首页「关注」区的胶囊按钮与二维码在「页面文案 → 首页 → 关注区」里改。',
      sections: [
        {
          title: '社交平台 · SOCIAL',
          desc: '原有 14 个平台，可增删、调序；「新窗口打开」勾选时链接会在新标签页打开。',
          fields: [
            F.list('social', '社交平台', [
              K('name', 'text', '名称', { max: 24 }), K('en', 'text', '英文 / 账号', { max: 30 }), K('href', 'text', '链接', { max: 200 }), K('external', 'bool', '新窗口打开'),
            ], { max: 24, cols: 4, add: '添加一个平台', itemName: '平台' }),
          ],
        },
      ],
    },

    /* ---------- 系统设置 SYSTEM：站点设置（全站品牌与页脚） ---------- */
    site: {
      title: '站点设置',
      desc: '全站共用的信息：页眉品牌字与页脚（简介、版权行、备案信息、SITEMAP 与 ELSEWHERE 两列链接）。这些内容会出现在所有页面的页眉与页脚。',
      sections: [
        {
          title: '品牌与页脚 · BRAND & FOOTER', cols: 3,
          desc: '页脚的备案信息、站点地图列与外部链接列；页脚上方简介与版权行。',
          fields: [
            F.t('site.brandWord', '英文品牌字'), F.t('site.brandCn', '中文品牌字'), F.t('site.brandTagline', '品牌后缀'),
            F.ta('site.footerAbout', '页脚简介'), F.t('site.copyright', '版权行'),
            F.list('site.beian', '备案信息', [
              K('text', 'text', '文字', { max: 80 }), K('href', 'text', '链接', { max: 200 }),
              K('icon', 'sel', '图标', { opts: [['', '无图标'], ['icp', 'ICP 备案图标'], ['police', '公安备案图标']] }),
            ], { max: 6, cols: 3, add: '添加一条备案', itemName: '备案' }),
            F.list('site.footerProjects', '页脚 · SITEMAP 列', [
              K('label', 'text', '文字'), K('href', 'text', '链接'),
            ], { max: 12, cols: 2, add: '添加一个链接', itemName: '链接' }),
            F.list('site.footerElsewhere', '页脚 · ELSEWHERE 列', [
              K('label', 'text', '文字'), K('href', 'text', '链接'),
            ], { max: 12, cols: 2, add: '添加一个链接', itemName: '链接' }),
          ],
        },
      ],
    },

    blogcats: {
      title: '分类与设置',
      desc: '博客页 <code>blog.html</code> 的页头文案，以及文章分类的名称、配色与顺序。文章本身在「文章」栏目管理。',
      sections: [
        {
          title: '博客页文案 · PAGE', cols: 2,
          desc: '博客列表页页头的标题、导语，以及搜索 / 筛选没有结果时的提示文字。',
          fields: [
            F.t('blog.page.kicker', '中文小标'), F.t('blog.page.kickerEn', '英文小标'),
            F.r('blog.page.title', '页头大标题（可换行）', { rows: 2 }), F.ta('blog.page.intro', '页头导语', { rows: 3 }),
            F.t('blog.page.emptyTitle', '无结果时的标题'), F.ta('blog.page.emptyText', '无结果时的说明', { rows: 2 }),
          ],
        },
        {
          title: '分类管理 · CATEGORIES',
          desc: '分类顺序就是博客页筛选条的显示顺序；配色决定卡片上的色签，以及没有封面图的文章所用的色块。最多 24 个分类；删除分类时，该分类下的文章会自动移到第一个分类。',
          fields: [
            { t: 'cats', p: 'blog.categories', l: '分类列表' },
          ],
        },
      ],
    },
  };

  // 按路径取 / 写嵌套值
  function getPath(obj, path) {
    return String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  function setPath(obj, path, val) {
    const parts = String(path).split('.');
    const last = parts.pop();
    let o = obj;
    for (let i = 0; i < parts.length; i++) {
      const k = parts[i];
      if (o[k] == null) o[k] = /^\d+$/.test(parts[i + 1] || '') ? [] : {};
      o = o[k];
    }
    o[last] = val;
  }

  // 列表字段的 spec 索引：把路径里的数字下标换成 * 作为模式，嵌套列表（如时间线条目）也能找到
  const LIST_SPECS = {};
  function indexFields(fields, base) {
    fields.forEach((f) => {
      const p = f.p || (base ? `${base}.${f.k}` : f.k);
      if (f.t === 'list' || f.t === 'slist') LIST_SPECS[p.replace(/\.\d+(?=\.|$)/g, '.*')] = f;
      if (f.t === 'list') indexFields(f.of, `${p}.0`);
    });
  }
  Object.keys(FORMS).forEach((tab) => FORMS[tab].sections.forEach((sec) => indexFields(sec.fields, '')));
  const listSpecOf = (path) => LIST_SPECS[String(path).replace(/\.\d+(?=\.|$)/g, '.*')] || null;

  function fieldClass(f) {
    return 'afield' + (f.wide || f.t === 'area' || f.t === 'img' ? ' afield--wide' : '');
  }

  function renderField(f, path, data) {
    const v = getPath(data, path);
    const cls = fieldClass(f);
    const richTag = f.rich ? ' <i class="rich-tag">富文本</i>' : '';
    const richHint = f.rich ? `<small class="afield__hint">${esc(RICH_HINT)}</small>` : '';
    const hint = f.hint ? `<small class="afield__hint">${esc(f.hint)}</small>` : '';

    if (f.t === 'text') {
      return `<label class="${cls}"><span>${esc(f.l)}${richTag}</span><input type="text" data-f="${esc(path)}" value="${esc(v == null ? '' : v)}"${f.max ? ` maxlength="${f.max}"` : ''} placeholder="${esc(f.ph || '')}">${richHint}${hint}</label>`;
    }
    if (f.t === 'area') {
      return `<label class="${cls}"><span>${esc(f.l)}${richTag}</span><textarea data-f="${esc(path)}" rows="${f.rows || 3}"${f.max ? ` maxlength="${f.max}"` : ''} placeholder="${esc(f.ph || '')}">${esc(v == null ? '' : v)}</textarea>${richHint}${hint}</label>`;
    }
    if (f.t === 'num') {
      return `<label class="${cls}"><span>${esc(f.l)}</span><input type="number" data-f="${esc(path)}" data-num="1" value="${esc(v == null ? '' : v)}" min="${f.min != null ? f.min : ''}" max="${f.max != null ? f.max : ''}" step="${f.step || 1}">${hint}</label>`;
    }
    if (f.t === 'bool') {
      return `<label class="acheck${f.wide ? ' afield--wide' : ''}"><input type="checkbox" data-f="${esc(path)}"${v ? ' checked' : ''}> <span>${esc(f.l)}</span>${hint}</label>`;
    }
    if (f.t === 'sel') {
      const cur = v == null ? '' : String(v);
      const opts = f.opts.map(([val, label]) => `<option value="${esc(val)}"${val === cur ? ' selected' : ''}>${esc(label)}</option>`).join('');
      return `<label class="${cls}"><span>${esc(f.l)}</span><select data-f="${esc(path)}">${opts}</select>${hint}</label>`;
    }
    if (f.t === 'img') {
      const p = String(v || '');
      return `<div class="imgfield" data-imgfield="${esc(path)}">
        <span class="imgfield__label">${esc(f.l)}</span>
        <div class="imgfield__row">
          <img class="imgfield__prev" data-img-prev="${esc(path)}"${p ? ` src="${esc(imgSrc(p))}"` : ' hidden'} alt="">
          <div class="imgfield__side">
            <input type="text" data-f="${esc(path)}" value="${esc(p)}" placeholder="assets/images/…、uploads/… 或 https:// 图片直链">
            <div class="imgfield__ops">
              <label class="abtn abtn--sm imgfield__btn"><input type="file" accept="image/webp,image/jpeg,image/png" data-img-file="${esc(path)}" hidden>上传图片…</label>
              <span class="afield__hint">${esc(f.hint || 'WebP / JPG / PNG，6 MB 以内；上传后自动填入路径，保存后生效。')}</span>
            </div>
          </div>
        </div>
      </div>`;
    }
    if (f.t === 'slist') {
      const arr = Array.isArray(v) ? v : [];
      const maxItems = f.maxItems || 6;
      const rows = arr.map((s, i) => {
        const p = `${path}.${i}`;
        const ctrl = f.area
          ? `<textarea data-f="${esc(p)}" rows="${f.rows || 2}"${f.max ? ` maxlength="${f.max}"` : ''} placeholder="${esc(f.ph || '')}">${esc(s == null ? '' : s)}</textarea>`
          : `<input type="text" data-f="${esc(p)}" value="${esc(s == null ? '' : s)}"${f.max ? ` maxlength="${f.max}"` : ''} placeholder="${esc(f.ph || '')}">`;
        return `<div class="crow crow--str" data-list-row="${esc(path)}" data-idx="${i}">
          <span class="crow__no">${pad2(i + 1)}</span>
          <div class="crow__main">${ctrl}${f.rich ? `<small class="afield__hint">${esc(RICH_HINT)}</small>` : ''}</div>
          ${listOps(path, i, arr.length)}
        </div>`;
      }).join('');
      return `<div class="clist" data-list="${esc(path)}">
        <div class="clist__head">
          <div><span class="clist__label">${esc(f.l)}</span><span class="clist__count">${arr.length} / ${maxItems}</span>${f.desc ? `<p class="clist__desc">${esc(f.desc)}</p>` : ''}</div>
          <button class="abtn abtn--sm" type="button" data-list-add="${esc(path)}"${arr.length >= maxItems ? ' disabled' : ''}>＋ ${esc(f.add || '添加一条')}</button>
        </div>
        ${rows || `<div class="jempty">${esc(f.empty || '还没有内容。')}</div>`}
      </div>`;
    }
    if (f.t === 'list') {
      const arr = Array.isArray(v) ? v : [];
      const maxItems = f.max || 12;
      const rows = arr.map((it, i) => `
        <div class="crow" data-list-row="${esc(path)}" data-idx="${i}">
          <div class="crow__bar">
            <span class="crow__no">${pad2(i + 1)}</span>
            <span class="crow__name">${esc(itemTitle(it, f, i))}</span>
            ${listOps(path, i, arr.length)}
          </div>
          ${renderFields(f.of, `${path}.${i}`, data, f.cols || 2)}
        </div>`).join('');
      return `<div class="clist" data-list="${esc(path)}">
        <div class="clist__head">
          <div><span class="clist__label">${esc(f.l)}</span><span class="clist__count">${arr.length} / ${maxItems}</span>${f.desc ? `<p class="clist__desc">${esc(f.desc)}</p>` : ''}</div>
          <button class="abtn abtn--sm" type="button" data-list-add="${esc(path)}"${arr.length >= maxItems ? ' disabled' : ''}>＋ ${esc(f.add || '添加一项')}</button>
        </div>
        ${rows || `<div class="jempty">${esc(f.empty || '还没有内容。')}</div>`}
      </div>`;
    }
    if (f.t === 'cats') {
      return renderCatsField(data.blog || { categories: [], posts: [] });
    }
    return '';
  }

  function listOps(listPath, idx, len) {
    return `<span class="crow__ops">
      <button class="abtn abtn--sq" type="button" data-cact="up" data-list="${esc(listPath)}" data-idx="${idx}" aria-label="上移"${idx === 0 ? ' disabled' : ''}>↑</button>
      <button class="abtn abtn--sq" type="button" data-cact="down" data-list="${esc(listPath)}" data-idx="${idx}" aria-label="下移"${idx === len - 1 ? ' disabled' : ''}>↓</button>
      <button class="abtn abtn--sq abtn--danger" type="button" data-cact="del" data-list="${esc(listPath)}" data-idx="${idx}" aria-label="删除">✕</button>
    </span>`;
  }

  function itemTitle(item, f, i) {
    const first = f.of.find((x) => x.t === 'text' || x.t === 'area');
    const s = first && item ? String(getPath(item, first.k) || '') : '';
    if (s) return s.length > 24 ? s.slice(0, 24) + '…' : s;
    return `${f.itemName || '第'} ${pad2(i + 1)}`;
  }

  // 把一组字段按顺序渲染：普通字段自动按 cols 排成网格，列表字段独占整行
  function renderFields(fields, base, data, cols) {
    let html = '';
    let buf = [];
    const flush = () => {
      if (buf.length) {
        html += `<div class="agrid agrid--${cols}">${buf.join('')}</div>`;
        buf = [];
      }
    };
    fields.forEach((f) => {
      const p = f.p || (base ? `${base}.${f.k}` : f.k);
      const h = renderField(f, p, data);
      if (f.t === 'list' || f.t === 'slist' || f.t === 'cats') {
        flush();
        html += h;
      } else {
        buf.push(h);
      }
    });
    flush();
    return html;
  }

  // 板块导航短标签：默认取标题里「·」或「（」之前的部分，少数手动改短
  const SEC_NAV = { '关于 ABOUT 区': '关于区', '照片与基础信息': '照片与信息', '引用与底部链接': '引用与链接', '关于这个网站': '关于本站' };
  function secLabel(sec) {
    return sec.nav || SEC_NAV[sec.title] || String(sec.title).split(/[·（(]/)[0].trim();
  }

  // 顶栏高度写进 CSS 变量，供左侧栏 / 预览栏 / 栏目条的吸顶定位使用
  function syncAppbarH() {
    const bar = $('#appbar');
    if (bar && bar.offsetHeight) document.documentElement.style.setProperty('--appbar-h', bar.offsetHeight + 'px');
  }

  // 切换某栏目当前显示的板块（只显示一个板块，其余 hidden）
  function showSec(panel, tab, idx, scroll) {
    const secs = $$('.fsec', panel);
    if (!secs.length) return;
    idx = Math.max(0, Math.min(secs.length - 1, idx));
    state.sub[tab] = idx;
    secs.forEach((s) => { s.hidden = Number(s.dataset.sec) !== idx; });

    if (state.tab === tab) {
      // 同步顶部板块条的选中态
      const box = $('#sideSecs');
      if (box && !box.hidden) {
        $$('button[data-sec]', box).forEach((b) => {
          const on = Number(b.dataset.sec) === idx;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
          b.tabIndex = on ? 0 : -1;
        });
        // 板块条可横向滑动：把当前板块滚到可见区域中间
        if (scroll && box.scrollWidth > box.clientWidth + 2) {
          const curBtn = box.querySelector('button.is-active');
          if (curBtn) {
            const left = curBtn.offsetLeft - (box.clientWidth - curBtn.offsetWidth) / 2;
            if (typeof box.scrollTo === 'function') box.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
            else box.scrollLeft = Math.max(0, left);
          }
        }
      }
      if (scroll) {
        // 滚动定位时避开吸顶的部分：桌面 / 平板是顶栏 + 栏目条 + 板块条；窄屏是横向分类条
        let off = 8;
        if (window.matchMedia('(max-width: 900px)').matches) {
          const side = $('#sidebar');
          if (side && getComputedStyle(side).position === 'sticky') off += side.offsetHeight;
        } else {
          const bar = $('#appbar');
          const sub = $('#subBar');
          if (bar) off += bar.offsetHeight;
          if (sub) off += sub.offsetHeight;
        }
        off += 10;
        const target = window.scrollY + secs[idx].getBoundingClientRect().top - off;
        if (Math.abs(target - window.scrollY) > 2) window.scrollTo(0, Math.max(0, target));
      }
      // 板块切换时，右侧预览跳到对应区域（联系栏目的「二维码页」板块还会切换预览页面）
      if (tab === 'contact' && state.tab === tab) updatePreviewForTab();
      else scrollPreviewSec();
    }
  }

  function renderForm(panel, tab) {
    const spec = FORMS[tab];
    if (!spec || !state.data) return;
    const d = state.data;
    const total = spec.sections.length;
    const secs = spec.sections.map((sec, i) => {
      const prev = i > 0 ? spec.sections[i - 1] : null;
      const next = i < total - 1 ? spec.sections[i + 1] : null;
      return `
      <div class="jsec fsec" data-sec="${i}" role="tabpanel" aria-label="${esc(secLabel(sec))}" hidden>
        <h3 class="jsec__title">${esc(sec.title)}</h3>
        ${sec.desc ? `<p class="jsec__desc">${esc(sec.desc)}</p>` : ''}
        ${renderFields(sec.fields, '', d, sec.cols || 2)}
        <div class="fsec__pager">
          ${prev ? `<button class="abtn abtn--ghost abtn--sm" type="button" data-sec-go="-1">← 上一板块：${esc(secLabel(prev))}</button>` : '<span></span>'}
          <span class="fsec__pos">板块 ${pad2(i + 1)} / ${pad2(total)}</span>
          ${next ? `<button class="abtn abtn--ghost abtn--sm" type="button" data-sec-go="1">下一板块：${esc(secLabel(next))} →</button>` : '<span></span>'}
        </div>
      </div>`;
    }).join('');
    const toolbar = spec.toolbar === 'github' ? projectSyncHtml() : '';
    panel.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>${esc(spec.title)}</h2>
          <p>${spec.desc}</p>
        </div>
        <div class="panel__head-ops">${DATA_BACK[tab] ? `<button class="abtn abtn--sm abtn--ghost" type="button" data-tab-go="${DATA_BACK[tab]}" title="回到对应的页面文案栏目">← ${esc(TAB_LABELS[DATA_BACK[tab]] || '')}文案</button>` : ''}${DATA_GO[tab] ? `<button class="abtn abtn--sm" type="button" data-tab-go="${DATA_GO[tab][0]}" title="这个页面展示的数据在「内容数据」里统一管理">${esc(DATA_GO[tab][1])} →</button>` : ''}${LAYOUT_GO[tab] ? `<button class="abtn abtn--sm" type="button" data-lay-go="${LAYOUT_GO[tab]}" title="在「布局与导航 → 页面板块」里调整这个页面的板块顺序与显示">板块顺序 / 显示 →</button>` : ''}<span class="panel__meta">共 ${total} 个板块</span></div>
      </div>
      ${toolbar}
      <div class="fsecs">${secs}</div>`;
    showSec(panel, tab, Number(state.sub[tab]) || 0, false);
    if (state.tab === tab) renderSecbar();
  }

  function renderForms() {
    $$('.panel--form').forEach((p) => renderForm(p, p.dataset.form));
  }

  function defaultItem(f) {
    if (f.t === 'slist') return '';
    const item = {};
    f.of.forEach((sub) => {
      if (sub.t === 'text' || sub.t === 'area' || sub.t === 'img') item[sub.k] = '';
      else if (sub.t === 'num') item[sub.k] = sub.min != null ? sub.min : 0;
      else if (sub.t === 'bool') item[sub.k] = false;
      else if (sub.t === 'sel') item[sub.k] = sub.opts[0][0];
      else if (sub.t === 'list' || sub.t === 'slist') item[sub.k] = [];
    });
    return item;
  }

  function updateImgPreview(box) {
    const input = box.querySelector('input[data-f]');
    const img = box.querySelector('[data-img-prev]');
    if (!input || !img) return;
    const p = input.value.trim();
    if (p) {
      img.src = imgSrc(p);
      img.hidden = false;
    } else {
      img.hidden = true;
      img.removeAttribute('src');
    }
  }

  function onFormInput(e) {
    const t = e.target;
    if (!t.dataset || t.dataset.f === undefined || !state.data) return;
    if (t.type === 'checkbox' || t.tagName === 'SELECT' || t.dataset.imgFile !== undefined) return;
    const p = t.dataset.f;
    if (t.dataset.num !== undefined) {
      if (t.value === '') return;
      const n = Number(t.value);
      if (!Number.isFinite(n)) return;
      setPath(state.data, p, Math.round(n));
    } else {
      setPath(state.data, p, t.value);
      const box = t.closest('[data-imgfield]');
      if (box) updateImgPreview(box);
    }
    markDirty();
  }

  function onFormChange(e) {
    const t = e.target;
    if (t.dataset && t.dataset.imgFile !== undefined) {
      onContentImagePicked(t);
      return;
    }
    if (!t.dataset || t.dataset.f === undefined || !state.data) return;
    const p = t.dataset.f;
    if (t.type === 'checkbox') {
      setPath(state.data, p, t.checked);
    } else if (t.tagName === 'SELECT') {
      setPath(state.data, p, t.value);
    } else {
      const box = t.closest('[data-imgfield]');
      if (!box) return;
      setPath(state.data, p, t.value.trim());
      updateImgPreview(box);
    }
    markDirty();
  }

  function onFormClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !state.data) return;
    // 面板右上角「板块顺序 / 显示 →」：跳到「布局与导航 → 页面板块」，并定位到这个页面
    if (btn.dataset.layGo) {
      state.ui.layoutPage = btn.dataset.layGo;
      state.ui.layoutBlock = '';
      setTab('layout');
      return;
    }
    // 面板右上角「管理项目作品 →」/「← 项目页文案」：在页面文案与内容数据之间直达
    if (btn.dataset.tabGo) {
      setTab(btn.dataset.tabGo);
      return;
    }
    const panel = btn.closest('.panel--form');
    if (!panel) return;

    // 板块导航：直接点某个板块 / 底部「上一板块 · 下一板块」
    if (btn.dataset.sec !== undefined) {
      showSec(panel, panel.dataset.form, Number(btn.dataset.sec), true);
      return;
    }
    if (btn.dataset.secGo !== undefined) {
      const cur = Number(state.sub[panel.dataset.form]) || 0;
      showSec(panel, panel.dataset.form, cur + Number(btn.dataset.secGo), true);
      return;
    }

    if (btn.dataset.listAdd !== undefined) {
      const path = btn.dataset.listAdd;
      const spec = listSpecOf(path);
      const arr = getPath(state.data, path);
      if (!spec || !Array.isArray(arr)) return;
      const maxItems = spec.t === 'slist' ? (spec.maxItems || 6) : (spec.max || 12);
      if (arr.length >= maxItems) return;
      arr.push(defaultItem(spec));
      renderForm(panel, panel.dataset.form);
      markDirty();
      // 滚动到新加的那一项
      const listEl = panel.querySelector(`.clist[data-list="${path}"]`);
      if (listEl) {
        const rows = listEl.querySelectorAll(':scope > .crow');
        const last = rows[rows.length - 1];
        if (last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest' });
      }
      return;
    }

    const act = btn.dataset.cact;
    if (!act) return;
    const path = btn.dataset.list;
    const idx = Number(btn.dataset.idx);
    const arr = getPath(state.data, path);
    if (!Array.isArray(arr) || arr[idx] === undefined) return;
    if (act === 'up' && idx > 0) {
      [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
    } else if (act === 'down' && idx < arr.length - 1) {
      [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
    } else if (act === 'del') {
      arr.splice(idx, 1);
    } else {
      return;
    }
    renderForm(panel, panel.dataset.form);
    markDirty();
  }

  // 左侧栏板块导航的键盘操作：← → ↑ ↓ Home End
  function onFormKeydown(e) {
    const btn = e.target.closest && e.target.closest('#sideSecs button[data-sec]');
    if (!btn) return;
    const panel = $(`.panel--form[data-panel="${state.tab}"]`);
    if (!panel) return;
    const n = $$('.fsec', panel).length;
    if (!n) return;
    let idx = Number(btn.dataset.sec);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') idx = (idx + 1) % n;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') idx = (idx - 1 + n) % n;
    else if (e.key === 'Home') idx = 0;
    else if (e.key === 'End') idx = n - 1;
    else return;
    e.preventDefault();
    showSec(panel, state.tab, idx, true);
    const nextBtn = $(`#sideSecs button[data-sec="${idx}"]`);
    if (nextBtn) nextBtn.focus();
  }

  /* ------------------------------------------------------------------------
     博客：文章列表 + 分类管理 + 文章编辑抽屉
     ------------------------------------------------------------------------ */
  function renderBlogPanel() {
    const el = $('#panel-blog');
    const blog = state.data && state.data.blog;
    if (!el || !blog) return;
    const ui = state.ui;
    const cats = blog.categories;
    const counts = {};
    blog.posts.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    if (ui.postCat !== 'all' && !cats.some((c) => c.id === ui.postCat)) ui.postCat = 'all';
    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>文章</h2>
          <p>博客页 <code>blog.html</code> 与文章页 <code>article.html</code> 的全部文章。点「编辑」在抽屉里写正文（Markdown），草稿改动会即时显示在右侧预览；置顶的文章排在列表最前，并在博客页以大卡片特写展示。</p>
        </div>
        <div class="panel__head-ops">
          <span class="panel__meta">共 ${blog.posts.length} 篇 · ${cats.length} 个分类</span>
          <button class="abtn abtn--primary" type="button" id="addPostBtn">＋ 写文章</button>
        </div>
      </div>
      <div class="btool">
        <div class="btool__cats" role="group" aria-label="按分类筛选文章">
          <button type="button" class="btool__chip${ui.postCat === 'all' ? ' is-active' : ''}" data-postcat="all" aria-pressed="${ui.postCat === 'all'}">全部<b>${blog.posts.length}</b></button>
          ${cats.map((c) => `<button type="button" class="btool__chip${ui.postCat === c.id ? ' is-active' : ''}" data-postcat="${esc(c.id)}" aria-pressed="${ui.postCat === c.id}"><i class="catdot catdot--${esc(BLOG_COLORS.indexOf(c.color) >= 0 ? c.color : 'ink')}"></i>${esc(c.name)}<b>${counts[c.id] || 0}</b></button>`).join('')}
        </div>
        <label class="bsearch">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
          <input type="search" id="postSearch" placeholder="搜索标题 / 摘要 / 标签…" value="${esc(ui.postQuery)}" autocomplete="off" aria-label="搜索文章">
        </label>
      </div>
      <div class="plist" id="postList">${postRowsHtml(blog, blogOrder(blog.posts))}</div>
      <p class="notice">列表按「置顶优先、日期从新到旧」排列，与博客页一致；想调整先后，可以改发布日期或置顶。分类、配色与博客页文案在左侧「分类与设置」里修改。</p>`;
  }

  function postRowsHtml(blog, order) {
    const ui = state.ui;
    const q = ui.postQuery.trim().toLowerCase();
    const idxs = order.filter((i) => {
      const p = blog.posts[i];
      if (!p) return false;
      if (ui.postCat !== 'all' && p.category !== ui.postCat) return false;
      if (!q) return true;
      const c = blogCatOf(blog, p.category);
      const hay = [p.title, p.excerpt, p.tags.join(' '), c.name, c.en, p.slug, plainMdText(p.content)].join(' ').toLowerCase();
      return q.split(/\s+/).filter(Boolean).every((w) => hay.indexOf(w) >= 0);
    });
    if (!idxs.length) {
      return `<div class="jempty plist__empty">${blog.posts.length ? '没有匹配的文章：换个分类或关键词试试。' : '还没有文章。点右上角「写文章」写下第一篇。'}</div>`;
    }
    return idxs.map((i, k) => {
      const p = blog.posts[i];
      const c = blogCatOf(blog, p.category);
      const color = BLOG_COLORS.indexOf(c.color) >= 0 ? c.color : 'ink';
      const excerpt = p.excerpt || autoExcerptFromMd(p.content);
      const cover = p.cover
        ? `<img src="${esc(imgSrc(p.cover))}" alt="" loading="lazy">`
        : `<span class="prow__ph prow__ph--${esc(color)}" aria-hidden="true"><em>${esc(c.en || 'POST')}</em></span>`;
      return `
      <article class="prow${p.featured ? ' is-featured' : ''}" data-post-idx="${i}">
        <div class="prow__cover">${cover}</div>
        <div class="prow__main">
          <div class="prow__meta">
            <span class="bchip bchip--${esc(color)}">${esc(c.name)}${c.en ? ` <i>${esc(c.en)}</i>` : ''}</span>
            <time datetime="${esc(p.date)}">${esc(p.date)}</time>
            ${p.featured ? '<span class="prow__pin">置顶</span>' : ''}
            <span class="prow__slug">/${esc(p.slug)}</span>
            <span class="prow__no">${pad2(k + 1)}</span>
          </div>
          <h3 class="prow__title">${esc(p.title || '未命名文章')}</h3>
          <p class="prow__excerpt">${esc(excerpt || '（还没有摘要与正文）')}</p>
          ${p.tags.length ? `<div class="prow__tags">${p.tags.map((t) => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="prow__ops">
          <button class="abtn abtn--sm" type="button" data-pact="feature" data-idx="${i}">${p.featured ? '取消置顶' : '设为置顶'}</button>
          <button class="abtn abtn--sm abtn--primary" type="button" data-pact="edit" data-idx="${i}">编辑</button>
          <a class="abtn abtn--sm" href="../article.html?slug=${encodeURIComponent(p.slug)}" target="_blank" rel="noopener">查看 ↗</a>
          <button class="abtn abtn--sm abtn--danger" type="button" data-pact="delete" data-idx="${i}">删除</button>
        </div>
      </article>`;
    }).join('');
  }

  function renderPostRows() {
    const el = $('#postList');
    const blog = state.data && state.data.blog;
    if (el && blog) el.innerHTML = postRowsHtml(blog, blogOrder(blog.posts));
  }

  function onBlogPanelClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !state.data || !state.data.blog) return;
    const blog = state.data.blog;
    if (btn.id === 'addPostBtn') { newPost(); return; }
    if (btn.dataset.postcat !== undefined) {
      state.ui.postCat = btn.dataset.postcat || 'all';
      renderBlogPanel();
      return;
    }
    const act = btn.dataset.pact;
    if (!act) return;
    const i = Number(btn.dataset.idx);
    const p = blog.posts[i];
    if (!p) return;
    if (act === 'edit') {
      openPostEditor(i, false);
    } else if (act === 'feature') {
      p.featured = !p.featured;
      renderBlogPanel();
      markDirty();
    } else if (act === 'delete') {
      if (!window.confirm(`确定删除文章「${p.title || '未命名文章'}」吗？\n\n删除后要再点「保存更改」才会从网站消失；保存前可以点「撤销更改」找回。`)) return;
      blog.posts.splice(i, 1);
      renderBlogPanel();
      markDirty();
    }
  }

  function onBlogPanelInput(e) {
    if (e.target && e.target.id === 'postSearch') {
      state.ui.postQuery = e.target.value || '';
      renderPostRows();
    }
  }

  /* ---------- 分类管理（「分类与设置」面板里的 cats 字段） ---------- */
  function renderCatsField(blog) {
    const cats = Array.isArray(blog.categories) ? blog.categories : [];
    const counts = {};
    (blog.posts || []).forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
    const rows = cats.map((c, i) => {
      const color = BLOG_COLORS.indexOf(c.color) >= 0 ? c.color : 'violet';
      return `
      <div class="catrow" data-cat-idx="${i}">
        <div class="catrow__bar">
          <span class="crow__no">${pad2(i + 1)}</span>
          <i class="catdot catdot--${color} catdot--lg" data-cat-swatch="${i}" aria-hidden="true"></i>
          <select class="catrow__color" data-cat-field="color" data-cat-idx="${i}" aria-label="配色">
            ${BLOG_COLOR_OPTS.map(([v, l]) => `<option value="${v}"${v === color ? ' selected' : ''}>${esc(l)}</option>`).join('')}
          </select>
          <span class="catrow__id">${esc(c.id)}</span>
          <span class="catrow__count">${counts[c.id] || 0} 篇</span>
          <span class="crow__ops">
            <button class="abtn abtn--sq" type="button" data-cat-act="up" data-cat-idx="${i}" aria-label="上移"${i === 0 ? ' disabled' : ''}>↑</button>
            <button class="abtn abtn--sq" type="button" data-cat-act="down" data-cat-idx="${i}" aria-label="下移"${i === cats.length - 1 ? ' disabled' : ''}>↓</button>
            <button class="abtn abtn--sq abtn--danger" type="button" data-cat-act="del" data-cat-idx="${i}" aria-label="删除"${cats.length <= 1 ? ' disabled' : ''}>✕</button>
          </span>
        </div>
        <div class="catrow__fields">
          <input type="text" data-cat-field="name" data-cat-idx="${i}" value="${esc(c.name)}" maxlength="16" placeholder="分类名称" aria-label="分类名称">
          <input type="text" data-cat-field="en" data-cat-idx="${i}" value="${esc(c.en)}" maxlength="24" placeholder="英文小标（如 GEEK）" aria-label="英文小标">
          <input type="text" class="catrow__desc" data-cat-field="desc" data-cat-idx="${i}" value="${esc(c.desc)}" maxlength="120" placeholder="一句话说明（显示在文章页分类栏）" aria-label="分类说明">
        </div>
      </div>`;
    }).join('');
    return `<div class="catlist" data-catlist>
      <div class="clist__head">
        <div><span class="clist__label">分类列表</span><span class="clist__count">${cats.length} / 24</span></div>
        <button class="abtn abtn--sm" type="button" data-cat-act="add"${cats.length >= 24 ? ' disabled' : ''}>＋ 添加分类</button>
      </div>
      ${rows}
    </div>`;
  }

  function onCatsInput(e) {
    const t = e.target;
    const blog = state.data && state.data.blog;
    if (!blog || !t.dataset || !t.dataset.catField || t.tagName === 'SELECT') return;
    const c = blog.categories[Number(t.dataset.catIdx)];
    if (!c) return;
    c[t.dataset.catField] = t.value;
    markDirty();
  }

  function onCatsChange(e) {
    const t = e.target;
    const blog = state.data && state.data.blog;
    if (!blog || !t.dataset || !t.dataset.catField) return;
    const i = Number(t.dataset.catIdx);
    const c = blog.categories[i];
    if (!c) return;
    if (t.tagName === 'SELECT') {
      c.color = BLOG_COLORS.indexOf(t.value) >= 0 ? t.value : 'violet';
      const sw = $(`[data-cat-swatch="${i}"]`);
      if (sw) sw.className = `catdot catdot--${c.color} catdot--lg`;
    } else {
      // 文本输入失焦（change）：同步刷新文章列表里的分类名
      renderBlogPanel();
    }
    markDirty();
  }

  function onCatsClick(e) {
    const btn = e.target.closest('button[data-cat-act]');
    const blog = state.data && state.data.blog;
    if (!btn || !blog) return;
    const cats = blog.categories;
    const panel = $('#panel-blogcats');
    const act = btn.dataset.catAct;
    if (act === 'add') {
      if (cats.length >= 24) return;
      let n = 1;
      const used = new Set(cats.map((c) => c.id));
      while (used.has('cat-' + n)) n++;
      cats.push({ id: 'cat-' + n, name: '新分类', en: 'NEW', desc: '', color: BLOG_COLORS[cats.length % BLOG_COLORS.length] });
      if (panel) renderForm(panel, 'blogcats');
      renderBlogPanel();
      markDirty();
      const rows = $$('#panel-blogcats .catrow');
      const last = rows[rows.length - 1];
      if (last) {
        const inp = last.querySelector('[data-cat-field="name"]');
        if (inp) { inp.focus(); inp.select(); }
      }
      return;
    }
    const i = Number(btn.dataset.catIdx);
    if (!cats[i]) return;
    if (act === 'up' && i > 0) {
      [cats[i - 1], cats[i]] = [cats[i], cats[i - 1]];
    } else if (act === 'down' && i < cats.length - 1) {
      [cats[i + 1], cats[i]] = [cats[i], cats[i + 1]];
    } else if (act === 'del') {
      if (cats.length <= 1) { toast('至少保留一个分类', true); return; }
      const c = cats[i];
      const n = blog.posts.filter((p) => p.category === c.id).length;
      const fallback = cats.find((x, k) => k !== i);
      const extra = n ? `该分类下的 ${n} 篇文章会移到「${fallback.name}」。` : '这个分类下没有文章。';
      if (!window.confirm(`确定删除分类「${c.name}」吗？\n${extra}`)) return;
      blog.posts.forEach((p) => { if (p.category === c.id) p.category = fallback.id; });
      cats.splice(i, 1);
    } else {
      return;
    }
    if (panel) renderForm(panel, 'blogcats');
    renderBlogPanel();
    markDirty();
  }

  /* ------------------------------------------------------------------------
     布局与导航：「页面板块」（每页板块顺序 + 显示 / 隐藏）与「导航栏」（主导航栏目顺序）
     ------------------------------------------------------------------------ */
  function layoutPageKey() {
    const k = state.ui.layoutPage;
    return LAYOUT_PAGE_MAP[k] ? k : 'home';
  }

  function renderLayoutPanel() {
    const el = $('#panel-layout');
    if (!el || !state.data) return;
    const key = layoutPageKey();
    const page = LAYOUT_PAGE_MAP[key];
    const cfg = state.data.layout[key];
    const labels = {};
    page.blocks.forEach((b) => { labels[b[0]] = b; });
    const rows = cfg.order.map((id, i) => {
      const b = labels[id] || [id, id, '', '', false];
      const fixed = !!b[4];
      const isHidden = cfg.hidden.indexOf(id) >= 0;
      const prevFixed = i > 0 && labels[cfg.order[i - 1]] && !!labels[cfg.order[i - 1]][4];
      const on = state.ui.layoutBlock === id;
      return `<article class="layrow${isHidden ? ' is-off' : ''}${fixed ? ' is-fixed' : ''}${on ? ' is-current' : ''}" data-lay-id="${esc(id)}">
        <span class="layrow__no">${pad2(i + 1)}</span>
        <div class="layrow__main">
          <strong class="layrow__name">${esc(b[1])}</strong>
          <small class="layrow__desc">${esc(b[2] || '')}</small>
        </div>
        <span class="layrow__state">${fixed ? '<i class="layrow__pin">固定页首</i>' : `<i class="layrow__pin${isHidden ? ' is-off' : ' is-on'}">${isHidden ? '已隐藏' : '显示中'}</i>`}</span>
        <div class="layrow__ops">
          ${fixed ? '' : `<button class="abtn abtn--sq" type="button" data-lay-act="up" aria-label="上移「${esc(b[1])}」"${i === 0 || prevFixed ? ' disabled' : ''}>↑</button>
          <button class="abtn abtn--sq" type="button" data-lay-act="down" aria-label="下移「${esc(b[1])}」"${i === cfg.order.length - 1 ? ' disabled' : ''}>↓</button>
          <button class="abtn abtn--sm${isHidden ? '' : ' abtn--ghost'}" type="button" data-lay-act="toggle" aria-pressed="${isHidden ? 'false' : 'true'}">${isHidden ? '显示' : '隐藏'}</button>`}
        </div>
      </article>`;
    }).join('');
    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>页面板块 · 顺序与显示</h2>
          <p>每个页面的内容板块都可以<b>调整先后顺序</b>或<b>隐藏不显示</b>：点 ↑ ↓ 换位置，点「隐藏 / 显示」切换。改动会即时显示在右侧预览里，点「保存更改」后全站生效；点某一行的名称，右侧预览会滚到这个板块。</p>
        </div>
        <div class="panel__head-ops"><span class="panel__meta">共 ${cfg.order.length} 个板块 · 已隐藏 ${cfg.hidden.length} 个</span></div>
      </div>
      <div class="laytabs" role="tablist" aria-label="选择要调整的页面">
        ${LAYOUT_PAGES.map((p) => {
          const c = state.data.layout[p.key];
          const h = c.hidden.length;
          return `<button type="button" role="tab" data-lay-page="${p.key}" aria-selected="${p.key === key}" tabindex="${p.key === key ? '0' : '-1'}"${p.key === key ? ' class="is-active"' : ''}>${esc(p.label)}${h ? `<b title="已隐藏 ${h} 个板块">${h}</b>` : ''}</button>`;
        }).join('')}
      </div>
      <div class="laylist" data-lay-page-list="${esc(key)}">${rows}</div>
      <div class="layfoot">
        <p class="notice">隐藏的板块只是不在前台显示，内容和设置都会保留，随时可以再打开；「关于页」的页头固定在页面最上方。滚动字带也可以在「首页 → 滚动字带」里单独开关。</p>
        <button class="abtn abtn--ghost abtn--sm" type="button" id="layResetBtn">恢复本页默认顺序与显示</button>
      </div>`;
  }

  function onLayoutClick(e) {
    if (!state.data) return;
    const btn = e.target.closest('button');
    if (btn && btn.dataset.layPage !== undefined) {
      const key = btn.dataset.layPage;
      if (!LAYOUT_PAGE_MAP[key]) return;
      state.ui.layoutPage = key;
      state.ui.layoutBlock = '';
      renderLayoutPanel();
      updatePreviewForTab();
      return;
    }
    const key = layoutPageKey();
    const cfg = state.data.layout[key];
    if (btn && btn.id === 'layResetBtn') {
      const def = LAYOUT_PAGES.find((p) => p.key === key);
      cfg.order = def.blocks.map((b) => b[0]);
      cfg.hidden = [];
      state.ui.layoutBlock = '';
      markDirty();
      renderLayoutPanel();
      schedulePreview();
      scrollPreview('');
      toast(`已恢复「${def.label}」的默认板块顺序与显示（记得保存）`);
      return;
    }
    const act = btn ? btn.dataset.layAct : '';
    if (act) {
      const row = btn.closest('.layrow');
      const id = row && row.dataset.layId;
      const i = cfg.order.indexOf(id);
      if (i < 0) return;
      if (act === 'up' && i > 0) {
        [cfg.order[i - 1], cfg.order[i]] = [cfg.order[i], cfg.order[i - 1]];
      } else if (act === 'down' && i < cfg.order.length - 1) {
        [cfg.order[i + 1], cfg.order[i]] = [cfg.order[i], cfg.order[i + 1]];
      } else if (act === 'toggle') {
        const h = cfg.hidden.indexOf(id);
        if (h >= 0) cfg.hidden.splice(h, 1);
        else cfg.hidden.push(id);
      } else {
        return;
      }
      state.ui.layoutBlock = id;
      markDirty();
      renderLayoutPanel();
      schedulePreview();
      scrollPreview(previewAnchor('layout', 0));
      return;
    }
    const row = e.target.closest('.layrow');
    if (row) {
      state.ui.layoutBlock = row.dataset.layId;
      $$('.layrow', $('#panel-layout')).forEach((r) => r.classList.toggle('is-current', r === row));
      scrollPreview(previewAnchor('layout', 0));
    }
  }

  function renderNavPanel() {
    const el = $('#panel-nav');
    if (!el || !state.data) return;
    const order = state.data.nav.order;
    const meta = {};
    NAV_ITEMS.forEach(([id, name, en, file]) => { meta[id] = { name, en, file }; });
    const rows = order.map((id, i) => {
      const m = meta[id] || { name: id, en: '', file: '' };
      return `<article class="layrow navrow" data-nav-id="${esc(id)}">
        <span class="layrow__no">${pad2(i + 1)}</span>
        <div class="layrow__main">
          <strong class="layrow__name">${esc(m.name)} <small>${esc(m.en)}</small></strong>
          <small class="layrow__desc">链接到 ${esc(m.file)}</small>
        </div>
        <span class="layrow__state"><i class="layrow__pin is-on">导航栏目</i></span>
        <div class="layrow__ops">
          <button class="abtn abtn--sq" type="button" data-nav-act="up" aria-label="上移「${esc(m.name)}」"${i === 0 ? ' disabled' : ''}>↑</button>
          <button class="abtn abtn--sq" type="button" data-nav-act="down" aria-label="下移「${esc(m.name)}」"${i === order.length - 1 ? ' disabled' : ''}>↓</button>
        </div>
      </article>`;
    }).join('');
    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>导航栏 · 栏目顺序</h2>
          <p>调整顶部导航栏（桌面端）与手机菜单里 7 个栏目的先后顺序：点 ↑ ↓ 换位置，右侧预览的页头导航会即时重排；点「保存更改」后全站 10 个页面的导航一起生效。</p>
        </div>
        <div class="panel__head-ops"><span class="panel__meta">共 ${order.length} 个栏目</span></div>
      </div>
      <div class="laylist laylist--nav">${rows}</div>
      <div class="layfoot">
        <p class="notice">「联系我」按钮固定在桌面导航最右侧，手机菜单末尾的「联系」与页脚里的站点地图不随这里变化。</p>
        <button class="abtn abtn--ghost abtn--sm" type="button" id="navResetBtn">恢复默认顺序</button>
      </div>`;
  }

  function onNavClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !state.data) return;
    const order = state.data.nav.order;
    if (btn.id === 'navResetBtn') {
      state.data.nav.order = NAV_IDS.slice();
      markDirty();
      renderNavPanel();
      schedulePreview();
      toast('已恢复默认的导航栏目顺序（记得保存）');
      return;
    }
    const act = btn.dataset.navAct;
    if (!act) return;
    const row = btn.closest('.navrow');
    if (!row) return;
    const i = order.indexOf(row.dataset.navId);
    if (i < 0) return;
    if (act === 'up' && i > 0) [order[i - 1], order[i]] = [order[i], order[i - 1]];
    else if (act === 'down' && i < order.length - 1) [order[i + 1], order[i]] = [order[i], order[i + 1]];
    else return;
    markDirty();
    renderNavPanel();
    schedulePreview();
  }

  /* ---------- 文章编辑抽屉（就地编辑 state.data.blog.posts[idx]，右侧预览实时更新） ---------- */
  const postEd = { idx: -1, snapshot: null, isNew: false };

  function postEditorOpen() {
    const el = $('#postEditor');
    return !!el && !el.hidden;
  }

  function editingPostRef() {
    const blog = state.data && state.data.blog;
    return blog && postEd.idx >= 0 ? blog.posts[postEd.idx] || null : null;
  }

  function postEditorError(msg) {
    const el = $('#postEditorError');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  function updatePostEditorStatus() {
    const el = $('#postEditorStatus');
    const undo = $('#postUndoBtn');
    const p = editingPostRef();
    if (!el || !p) return;
    const changed = postEd.snapshot ? JSON.stringify(p) !== JSON.stringify(postEd.snapshot) : false;
    el.textContent = postEd.isNew
      ? (changed ? '新文章 · 已修改 · 关闭抽屉后保留为草稿，点「保存更改」才会发布' : '新文章 · 关闭抽屉后保留为草稿，点「保存更改」才会发布')
      : (changed ? '已修改 · 改动即时显示在右侧预览，点「保存更改」才会发布' : '与已保存版本一致；改动会即时显示在右侧预览');
    if (undo) undo.textContent = postEd.isNew ? '放弃这篇新文章' : '撤销这篇的修改';
  }

  function syncPostCoverPreview() {
    const p = editingPostRef();
    const fig = $('#pfCoverPrev');
    const im = $('#pfCoverImg');
    const input = $('#pfCover');
    if (!p || !fig || !im) return;
    if (input && input.value !== p.cover) input.value = p.cover;
    if (p.cover) {
      im.src = imgSrc(p.cover);
      fig.hidden = false;
    } else {
      im.removeAttribute('src');
      fig.hidden = true;
    }
  }

  function renderPostEditor() {
    const blog = state.data && state.data.blog;
    const p = editingPostRef();
    if (!blog || !p || !$('#postEditor')) return;
    $('#postEditorTitle').textContent = postEd.isNew ? '写文章' : '编辑文章';
    $('#postEditorKicker').textContent = postEd.isNew ? 'NEW POST' : `POST ${pad2(postEd.idx + 1)} / ${pad2(blog.posts.length)}`;
    $('#pfTitle').value = p.title;
    const cats = blog.categories.slice();
    if (!cats.some((c) => c.id === p.category)) cats.unshift(blogCatOf(blog, p.category));
    $('#pfCat').innerHTML = cats.map((c) => `<option value="${esc(c.id)}"${c.id === p.category ? ' selected' : ''}>${esc(c.name)}${c.en ? ' · ' + esc(c.en) : ''}</option>`).join('');
    $('#pfDate').value = /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : todayStr();
    $('#pfSlug').value = p.slug;
    $('#pfTags').value = p.tags.join(', ');
    $('#pfExcerpt').value = p.excerpt;
    $('#pfFeatured').checked = !!p.featured;
    $('#pfContent').value = p.content;
    $('#pfCount').textContent = `${Array.from(p.content.replace(/\s+/g, '')).length} 字`;
    postEditorError('');
    syncPostCoverPreview();
    updatePostEditorStatus();
  }

  function openPostEditor(idx, isNew) {
    const blog = state.data && state.data.blog;
    if (!blog || !blog.posts[idx] || !$('#postEditor')) return;
    if (!$('#editor').hidden) closeEditor(true);
    postEd.idx = idx;
    postEd.isNew = !!isNew;
    postEd.snapshot = clone(blog.posts[idx]);
    renderPostEditor();
    $('#postEditor').hidden = false;
    document.documentElement.style.overflow = 'hidden';
    setTimeout(() => {
      const t = $('#pfTitle');
      if (t) { t.focus(); if (isNew) t.select(); }
    }, 80);
    if (state.tab === 'blog') updatePreviewForTab();
  }

  function closePostEditor(force) {
    if (!postEditorOpen()) return;
    const blog = state.data && state.data.blog;
    const p = editingPostRef();
    let changed = false;
    // 新建但标题和正文都没填的文章：关闭时自动丢弃，不留空壳
    if (p && postEd.isNew && !p.title.trim() && !p.content.trim() && blog) {
      const i = blog.posts.indexOf(p);
      if (i >= 0 && postEd.snapshot && p.slug === postEd.snapshot.slug) {
        blog.posts.splice(i, 1);
        changed = true;
        if (!force) toast('新文章还没填标题和正文，已丢弃');
      }
    }
    postEd.idx = -1;
    postEd.isNew = false;
    postEd.snapshot = null;
    $('#postEditor').hidden = true;
    document.documentElement.style.overflow = '';
    const fi = $('#pfCoverFile');
    if (fi) fi.value = '';
    if (state.data) renderBlogPanel();
    if (changed) markDirty();
    else updateSavebar();
    if (!force && state.tab === 'blog') updatePreviewForTab();
  }

  function undoPostEdit() {
    const blog = state.data && state.data.blog;
    const p = editingPostRef();
    if (!blog || !p || !postEd.snapshot) return;
    if (postEd.isNew) {
      const i = blog.posts.indexOf(p);
      if (i >= 0) blog.posts.splice(i, 1);
      postEd.idx = -1;
      postEd.isNew = false;
      postEd.snapshot = null;
      $('#postEditor').hidden = true;
      document.documentElement.style.overflow = '';
      renderBlogPanel();
      markDirty();
      if (state.tab === 'blog') updatePreviewForTab();
      toast('已放弃这篇新文章');
      return;
    }
    if (JSON.stringify(p) === JSON.stringify(postEd.snapshot)) {
      toast('这篇没有未保存的修改');
      return;
    }
    if (!window.confirm('撤销这篇未保存的修改，恢复到上次保存的版本？')) return;
    Object.assign(p, clone(postEd.snapshot));
    renderPostEditor();
    renderBlogPanel();
    markDirty();
    if (state.tab === 'blog') updatePreviewForTab();
    toast('已撤销这篇的修改');
  }

  function newPost() {
    const blog = state.data && state.data.blog;
    if (!blog) return;
    if (blog.posts.length >= 400) { toast('文章数量已达上限（400 篇）', true); return; }
    let slug = newPostSlug();
    while (blog.posts.some((p) => p.slug === slug)) slug = newPostSlug();
    const ui = state.ui;
    const cat = ui.postCat !== 'all' && blog.categories.some((c) => c.id === ui.postCat) ? ui.postCat : blog.categories[0].id;
    blog.posts.push({
      slug, title: '', excerpt: '', category: cat, tags: [], date: todayStr(),
      cover: '', coverW: 0, coverH: 0, featured: false, content: '',
    });
    markDirty();
    openPostEditor(blog.posts.length - 1, true);
  }

  function syncAutoExcerpt(p) {
    if (p.excerpt.trim() || !p.content.trim()) return;
    p.excerpt = autoExcerptFromMd(p.content);
    const ex = $('#pfExcerpt');
    if (ex && document.activeElement !== ex) ex.value = p.excerpt;
  }

  function onPostEditorInput(e) {
    const t = e.target;
    const p = editingPostRef();
    if (!p || !t || !t.id) return;
    if (t.id === 'pfContent') {
      p.content = t.value;
      const cnt = $('#pfCount');
      if (cnt) cnt.textContent = `${Array.from(t.value.replace(/\s+/g, '')).length} 字`;
      syncAutoExcerpt(p);
    } else if (t.id === 'pfTitle') {
      p.title = t.value;
      syncAutoExcerpt(p);
    } else if (t.id === 'pfTags') {
      p.tags = postTagsFromInput(t.value);
    } else if (t.id === 'pfExcerpt') {
      p.excerpt = t.value;
    } else if (t.id === 'pfCover') {
      const v = t.value.trim();
      if (v !== p.cover) {
        p.cover = v;
        p.coverW = 0;
        p.coverH = 0;
      }
      syncPostCoverPreview();
    } else {
      return;
    }
    markDirty();
    updatePostEditorStatus();
  }

  function onPostEditorChange(e) {
    const t = e.target;
    const blog = state.data && state.data.blog;
    const p = editingPostRef();
    if (!blog || !p || !t || !t.id) return;
    if (t.id === 'pfCat') {
      p.category = t.value;
    } else if (t.id === 'pfDate') {
      p.date = /^\d{4}-\d{2}-\d{2}$/.test(t.value) ? t.value : (p.date || todayStr());
      t.value = p.date;
    } else if (t.id === 'pfFeatured') {
      p.featured = !!t.checked;
    } else if (t.id === 'pfSlug') {
      let slug = cleanSlug(t.value);
      if (!slug) slug = p.slug || newPostSlug();
      const base = slug;
      let n = 2;
      while (blog.posts.some((x, k) => k !== postEd.idx && x.slug === slug)) {
        slug = `${base}-${n++}`;
        if (slug.length > 60) { slug = slug.slice(0, 60).replace(/-+$/g, ''); break; }
      }
      const changed = slug !== p.slug;
      p.slug = slug;
      t.value = slug;
      if (changed) {
        markDirty();
        updatePostEditorStatus();
        if (state.tab === 'blog') updatePreviewForTab();
      }
      return;
    } else if (t.id === 'pfCover') {
      const v = t.value.trim();
      if (v !== p.cover) {
        p.cover = v;
        p.coverW = 0;
        p.coverH = 0;
      }
      syncPostCoverPreview();
    } else if (t.id === 'pfCoverFile') {
      onPostCoverPicked(t);
      return;
    } else {
      return;
    }
    markDirty();
    updatePostEditorStatus();
  }

  async function onPostCoverPicked(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const p = editingPostRef();
    if (!p) { input.value = ''; return; }
    if (file.size > 6 * 1024 * 1024) {
      toast('图片需小于 6 MB（可以先压缩一下再上传）', true);
      input.value = '';
      return;
    }
    const fd = new FormData();
    fd.append('file', file, file.name);
    toast('正在上传封面…');
    try {
      const r = await api('upload-image', { method: 'POST', form: fd });
      p.cover = r.path;
      p.coverW = Number(r.width) || 0;
      p.coverH = Number(r.height) || 0;
      syncPostCoverPreview();
      markDirty();
      updatePostEditorStatus();
      toast((r.via === 'pixora' || r.via === 'custom') ? '封面已上传到图床 —— 记得点「保存更改」发布' : '封面已上传 —— 记得点「保存更改」发布');
    } catch (err) {
      toast(err.message, true);
    }
    input.value = '';
  }

  function onPostEditorClick(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-post-close]')) { closePostEditor(false); return; }
    if (t.closest('#postDoneBtn')) { closePostEditor(false); return; }
    if (t.closest('#postUndoBtn')) { undoPostEdit(); return; }
    if (t.closest('#pfCoverClear')) {
      const p = editingPostRef();
      if (!p) return;
      p.cover = '';
      p.coverW = 0;
      p.coverH = 0;
      syncPostCoverPreview();
      markDirty();
      updatePostEditorStatus();
    }
  }

  /* ------------------------------------------------------------------------
     图床设置（外链图床）：配置保存、测试连接、状态（令牌只显示打码值）
     ------------------------------------------------------------------------ */
  function fmtTime(iso) {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const d = new Date(t);
    const p2 = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
  }

  function storageDriverLabel(driver) {
    return driver === 'custom' ? '自定义图床接口' : 'Pixora 图床';
  }

  function storageKindLabel(kind) {
    if (kind === 'pxi') return 'pxi_ 接入令牌（可上传、读取列表、删除）';
    if (kind === 'pxr') return 'pxr_ 个人 API 令牌（仅上传）';
    if (kind === 'bearer') return 'Bearer 访问令牌';
    return '未设置';
  }

  function storageStatusHtml(s) {
    if (!s) {
      return '<dl class="px-status" id="pxStatus"><dt>状态</dt><dd>暂时无法读取图床设置，刷新后台重试；当前上传仍保存在本站 <code>uploads/</code>。</dd></dl>';
    }
    const driver = s.driver === 'custom' ? 'custom' : 'pixora';
    const label = storageDriverLabel(driver);
    const on = !!s.active;
    const incomplete = !!s.enabled && !on;
    const cls = on ? ' is-on' : (incomplete ? ' is-off' : '');
    const stateText = on
      ? `<b>已启用</b>：之后上传的图片会保存到${esc(label)}`
      : (incomplete ? '<b>配置不完整，尚未生效</b>：请补全地址与必填项后重新保存' : '未启用：上传的图片保存在本站 <code>uploads/</code>');
    const api = !s.baseUrl
      ? '—'
      : (driver === 'pixora' ? `${esc(s.baseUrl)} → <code>${esc(s.endpoint)}</code>` : `<code>${esc(s.baseUrl)}</code>（POST 上传接口）`);
    const token = s.tokenSet
      ? `<code>${esc(s.tokenMasked)}</code> · ${esc(storageKindLabel(s.tokenKind))}`
      : (driver === 'custom' ? '未设置（不发送 Authorization 头）' : '未设置');
    const okAt = fmtTime(s.lastOkAt);
    const http = s.http === 'curl' ? 'cURL 扩展' : (s.http === 'stream' ? 'PHP 流（allow_url_fopen）' : '不可用，服务器无法请求外部图床');
    const lastOk = driver === 'custom'
      ? '自定义接口不支持只读测试，请保存后上传图片验证'
      : (okAt ? esc(okAt) : '尚未验证 —— 保存后可点「测试连接」');
    const clean = driver === 'pixora'
      ? `已记录 <b>${Number(s.mediaCount) || 0}</b> 张由本站上传的图床图片`
      : '仅 Pixora <code>pxi_</code> 接入令牌支持保存时自动清理旧图；自定义接口不自动删除远程图片';
    return `<dl class="px-status${cls}" id="pxStatus">
        <dt>状态</dt><dd>${stateText}</dd>
        <dt>类型</dt><dd>${esc(label)}</dd>
        <dt>${driver === 'custom' ? '接口' : '站点'}</dt><dd>${api}</dd>
        <dt>令牌</dt><dd>${token}</dd>
        <dt>最近验证</dt><dd>${lastOk}</dd>
        <dt>清理旧图</dt><dd>${clean} · 服务器请求方式：${esc(http)}</dd>
      </dl>`;
  }

  function applyStorageDriverUI() {
    const s = state.storage || {};
    const savedDriver = s.driver === 'custom' ? 'custom' : 'pixora';
    const drvEl = $('#pxDriver');
    const driver = drvEl && drvEl.value === 'custom' ? 'custom' : 'pixora';
    const isCustom = driver === 'custom';
    const same = driver === savedDriver;
    const tokenSet = !!(s.tokenSet && same);
    const masked = s.tokenMasked || '';
    const setText = (id, text) => { const n = document.getElementById(id); if (n) n.textContent = text; };
    const setHtml = (id, html) => { const n = document.getElementById(id); if (n) n.innerHTML = html; };
    const baseEl = $('#pxBase');
    const tokenEl = $('#pxToken');
    if (baseEl) {
      baseEl.placeholder = isCustom ? 'https://img.example.com/api/upload' : 'https://img.example.com';
    }
    if (tokenEl) {
      tokenEl.placeholder = tokenSet
        ? `已保存 ${masked} · 留空表示不修改，填写则替换`
        : (isCustom ? '可选 · 留空表示不发送 Authorization 头' : 'pxi_… 或 pxr_…');
      tokenEl.maxLength = isCustom ? 500 : 200;
    }
    setText('pxBaseLabel', isCustom ? '上传接口地址' : 'Pixora 站点地址');
    setHtml('pxBaseHint', isCustom
      ? '填图床的上传接口完整 URL（需为公网 <code>http(s)</code> 地址），例如 <code>https://img.example.com/api/v1/upload</code>。'
      : '填 Pixora 站点根地址即可，例如 <code>https://img.example.com</code>；也可以直接填完整接口地址 <code>…/api/v1/media</code>。');
    setText('pxTokenLabel', isCustom ? '访问令牌（可选）' : '接入令牌');
    const kindText = isCustom ? 'Bearer 访问令牌' : storageKindLabel(s.tokenKind);
    const savedNote = tokenSet ? `当前已保存：<code>${esc(masked)}</code>（${esc(kindText)}）。留空保存即保持不变。 ` : '';
    setHtml('pxTokenHint', isCustom
      ? savedNote + '填写后会以 <code>Authorization: Bearer &lt;令牌&gt;</code> 发送；如果图床用其它鉴权方式（如 <code>X-API-Key</code> 请求头或表单里的 <code>token</code> 字段），这里留空，写到下方「附加请求头 / 附加表单字段」里。令牌只保存在服务器端 <code>data/config.php</code>，不会回显明文。'
      : (tokenSet
        ? `当前已保存：<code>${esc(masked)}</code>（${esc(kindText)}）。令牌不会回显到页面，留空保存即保持不变。`
        : '以 <code>pxi_</code>（推荐）或 <code>pxr_</code> 开头，整串复制粘贴。'));
    setHtml('pxDriverHint', isCustom
      ? '适合任何接受 <code>multipart/form-data</code> 上传的 HTTP 图床接口（Lsky Pro、Chevereto、EasyImage、自建接口等）。'
      : '选择 Pixora 图床即可一键接入，支持 <code>pxi_</code> / <code>pxr_</code> 令牌与自动清理旧图。');
    setText('pxEnabledText', isCustom
      ? '启用外链图床（启用后上传改走自定义接口；保存后建议上传一张图片验证返回的图片地址）'
      : '启用 Pixora 图床（启用后图片上传走 Pixora；请先确认站点地址与令牌正确）');
    const cf = $('#pxCustomFields');
    if (cf) cf.hidden = !isCustom;
    const testBtn = $('#pxTestBtn');
    if (testBtn) testBtn.hidden = isCustom;
    const cw = $('#pxClearWrap');
    if (cw) cw.hidden = !(same && s.tokenSet);
  }

  function onStorageDriverChange() {
    const drvEl = $('#pxDriver');
    if (!drvEl) return;
    const driver = drvEl.value === 'custom' ? 'custom' : 'pixora';
    const s = state.storage || {};
    const savedDriver = s.driver === 'custom' ? 'custom' : 'pixora';
    const baseEl = $('#pxBase');
    const tokenEl = $('#pxToken');
    const clearEl = $('#pxClearToken');
    if (baseEl) baseEl.value = (driver === savedDriver) ? (s.baseUrl || '') : '';
    if (tokenEl) tokenEl.value = '';
    if (clearEl) clearEl.checked = false;
    applyStorageDriverUI();
  }

  function renderStoragePanel() {
    const el = $('#panel-storage');
    if (!el) return;
    const s = state.storage;
    const driver = s && s.driver === 'custom' ? 'custom' : 'pixora';
    const baseUrl = s ? (s.baseUrl || '') : '';
    const enabled = !!(s && s.enabled);
    const custom = (s && s.custom) || {};
    const maxMb = s && s.maxImage ? Math.round(s.maxImage / 1048576) : 0;
    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>图床设置 · 外链图床</h2>
          <p>启用后，后台上传的图片（页面内容图片、文章封面、摄影作品的卡片图与大图）由服务器代为上传到所选图床，返回的图片直链写入站点数据，前台直接加载图床地址。支持 Pixora 图床，也支持任意接受 <code>multipart/form-data</code> 上传的 HTTP 图床接口。关闭时上传保存在本站 <code>uploads/</code>；新上传失败会直接报错，不会悄悄改存本地。</p>
        </div>
      </div>
      ${storageStatusHtml(s)}
      <div class="px-ad">
        <div>
          <strong class="px-ad__title">推荐：Pixora 图床 <em>开源 · 自托管</em></strong>
          <p>还没有图床？可以试试 Pixora：原生 PHP + SQLite 的轻量多用户图床，支持阿里云 OSS、腾讯云 COS、七牛云、又拍云与 S3 兼容存储，带接入令牌、单点登录与后台自动更新。在本页选「Pixora 图床」即可一键接入，使用 <code>pxi_</code> 接入令牌还能在保存更改时自动清理不再使用的旧图。</p>
        </div>
        <a class="abtn abtn--ghost px-ad__link" href="https://github.com/yuriels/pixora" target="_blank" rel="noopener noreferrer">GitHub · yuriels/pixora ↗</a>
      </div>
      <div class="jsec">
        <h3 class="jsec__title">接入配置</h3>
        <div class="agrid agrid--2">
          <label class="afield afield--wide"><span>图床类型</span>
            <select id="pxDriver">
              <option value="pixora"${driver === 'pixora' ? ' selected' : ''}>Pixora 图床（推荐）</option>
              <option value="custom"${driver === 'custom' ? ' selected' : ''}>自定义 / 其他图床接口</option>
            </select>
            <small class="afield__hint" id="pxDriverHint"></small>
          </label>
          <label class="afield afield--wide"><span id="pxBaseLabel"></span>
            <input type="url" id="pxBase" maxlength="300" inputmode="url" autocomplete="off" spellcheck="false" value="${esc(baseUrl)}">
            <small class="afield__hint" id="pxBaseHint"></small>
          </label>
          <label class="afield afield--wide"><span id="pxTokenLabel"></span>
            <input type="password" id="pxToken" maxlength="500" autocomplete="new-password" spellcheck="false" value="">
            <small class="afield__hint" id="pxTokenHint"></small>
          </label>
          <label class="acheck afield--wide" id="pxClearWrap" hidden><input type="checkbox" id="pxClearToken"> <span>清空已保存的令牌（保存后不再携带旧令牌）</span></label>
          <div class="agrid agrid--2 afield--wide" id="pxCustomFields">
            <label class="afield"><span>文件字段名</span>
              <input type="text" id="pxField" maxlength="40" autocomplete="off" spellcheck="false" placeholder="file" value="${esc(custom.field || 'file')}">
              <small class="afield__hint">接口接收文件用的表单字段名，大多数接口是 <code>file</code>（部分为 <code>image</code>）。</small>
            </label>
            <label class="afield"><span>图片地址路径（JSON）</span>
              <input type="text" id="pxUrlPath" maxlength="80" autocomplete="off" spellcheck="false" placeholder="url" value="${esc(custom.url_path != null ? custom.url_path : 'url')}">
              <small class="afield__hint">从返回的 JSON 里取图片直链的字段路径，例如 <code>url</code>、<code>data.url</code>、<code>data.links.url</code>（Lsky Pro）；接口直接返回纯文本直链时留空。</small>
            </label>
            <label class="afield afield--wide"><span>附加请求头（可选）</span>
              <textarea id="pxHeaders" rows="3" maxlength="4000" autocomplete="off" spellcheck="false" placeholder="X-API-Key: 你的密钥">${esc(custom.headers || '')}</textarea>
              <small class="afield__hint">每行一个 <code>名称: 值</code>，可留空；<code>Host</code>、<code>Content-Type</code>、<code>Authorization</code> 等由系统设置，不能在这里填写。</small>
            </label>
            <label class="afield afield--wide"><span>附加表单字段（可选）</span>
              <textarea id="pxFields" rows="3" maxlength="4000" autocomplete="off" spellcheck="false" placeholder="token=你的密钥&#10;strategy_id=1">${esc(custom.fields || '')}</textarea>
              <small class="afield__hint">每行一个 <code>字段名=值</code>，随文件一起以表单字段发送（例如 EasyImage 的 <code>token</code>、Lsky Pro 的 <code>strategy_id</code>）。</small>
            </label>
          </div>
          <label class="acheck afield--wide"><input type="checkbox" id="pxEnabled"${enabled ? ' checked' : ''}> <span id="pxEnabledText"></span></label>
        </div>
        <div class="px-actions">
          <button class="abtn abtn--primary" type="button" id="pxSaveBtn">保存图床设置</button>
          <button class="abtn abtn--ghost" type="button" id="pxTestBtn">测试连接</button>
        </div>
        <div class="upresult px-result" id="pxResult" role="status" hidden></div>
      </div>
      <div class="jsec">
        <h3 class="jsec__title">工作方式</h3>
        <ul class="uprules">
          <li><b>01</b><span>页面内容图片与文章封面：上传时由服务器转发到你配置的图床接口，返回的图片直链自动填入字段；也可以直接在图片字段里粘贴任意 <code>https://</code> 图片直链（不开启图床也能用）。</span></li>
          <li><b>02</b><span>摄影作品：浏览器先在本地生成卡片图（长边 1200）与大图（长边 1600），再把两张一起上传到图床；点「保存作品」时写入图床直链。</span></li>
          <li><b>03</b><span>Pixora 模式：站点地址填根地址（<code>https://img.example.com</code>）或完整接口地址（<code>…/api/v1/media</code>），令牌填 <code>pxi_</code>（推荐）或 <code>pxr_</code>。保存更改时，不再被任何内容引用的旧图只会清理由本站上传到当前 Pixora 站点并记在清单里的图片；<code>pxr_</code> 与自定义接口不会自动删除远程旧图，需要到图床后台手动清理。</span></li>
          <li><b>04</b><span>自定义接口：以 <code>POST multipart/form-data</code> 上传，文件字段名与附加字段 / 请求头可配；访问令牌填写后会以 <code>Authorization: Bearer &lt;令牌&gt;</code> 发送。以 Lsky Pro（兰空图床）为例：上传接口 <code>https://你的域名/api/v1/upload</code>、文件字段 <code>file</code>、地址路径 <code>data.links.url</code>、令牌填 API Token。其它图床（Chevereto、EasyImage、Cloudflare ImgBed 等）按其接口文档填写字段与路径即可。</span></li>
          <li><b>05</b><span>已有图片不变：之前上传到本站 <code>uploads/</code> 或以 <code>assets/images/…</code> 引用的图片保持原样；后台缩略图预览同时支持站内路径与图床直链。</span></li>
          <li><b>06</b><span>测试连接仅对 Pixora 模式可用（<code>pxi_</code> 令牌会请求一次媒体列表确认；<code>pxr_</code> 令牌只检查接口可达）；自定义接口请保存后上传一张图片验证。${maxMb ? ` 单张图片上限约 ${maxMb} MB。` : ''}</span></li>
        </ul>
      </div>`;
    applyStorageDriverUI();
  }

  function storageResult(title, text, isError) {
    const el = $('#pxResult');
    if (!el) return;
    el.classList.toggle('is-error', !!isError);
    el.innerHTML = `<strong>${esc(title)}</strong>${text ? `<p>${esc(text)}</p>` : ''}`;
    el.hidden = false;
  }

  function setStorageBusy(kind) {
    state.storageBusy = kind || '';
    const saveBtn = $('#pxSaveBtn');
    const testBtn = $('#pxTestBtn');
    if (saveBtn) { saveBtn.disabled = !!kind; saveBtn.textContent = kind === 'save' ? '保存中…' : '保存图床设置'; }
    if (testBtn) { testBtn.disabled = !!kind; testBtn.textContent = kind === 'test' ? '正在测试…' : '测试连接'; }
  }

  function refreshStorageStatus() {
    const st = $('#pxStatus');
    if (st) st.outerHTML = storageStatusHtml(state.storage);
  }

  async function loadStorage() {
    try {
      const r = await api('pixora');
      state.storage = r.storage || null;
    } catch (err) {
      state.storage = null;
    }
    renderStoragePanel();
  }

  async function saveStorage() {
    if (state.storageBusy) return;
    const baseEl = $('#pxBase');
    const tokenEl = $('#pxToken');
    const enEl = $('#pxEnabled');
    const drvEl = $('#pxDriver');
    if (!baseEl || !tokenEl || !enEl) return;
    const driver = drvEl && drvEl.value === 'custom' ? 'custom' : 'pixora';
    const payload = {
      enabled: !!enEl.checked,
      driver,
      baseUrl: baseEl.value.trim(),
      token: tokenEl.value.trim(),
      clearToken: !!($('#pxClearToken') && $('#pxClearToken').checked),
      custom: {
        field: ($('#pxField') && $('#pxField').value.trim()) || 'file',
        url_path: $('#pxUrlPath') ? $('#pxUrlPath').value.trim() : 'url',
        headers: $('#pxHeaders') ? $('#pxHeaders').value : '',
        fields: $('#pxFields') ? $('#pxFields').value : '',
      },
    };
    setStorageBusy('save');
    try {
      const r = await api('pixora-save', { method: 'POST', json: payload });
      state.storage = r.storage || null;
      setStorageBusy('');
      renderStoragePanel();
      const s = state.storage || {};
      const label = storageDriverLabel(s.driver);
      if (s.active) {
        const tail = s.driver === 'custom'
          ? '；自定义接口不支持只读测试，建议上传一张图片验证返回的图片地址'
          : (s.lastOkAt ? '' : '；建议点「测试连接」确认令牌有效');
        storageResult('已保存并启用', `之后上传的图片会保存到${label}${tail}。`, false);
        toast(`${label}设置已保存并启用`);
      } else if (s.enabled) {
        storageResult('已保存，但配置不完整尚未生效', '请检查站点地址与必填项后重新保存。', true);
        toast('图床设置已保存，但尚未生效', true);
      } else {
        storageResult('已保存 · 未启用', '当前上传仍保存在本站 uploads/ 目录；填好配置并勾选启用即可切换。', false);
        toast('图床设置已保存');
      }
    } catch (err) {
      // 保存失败时保留用户输入，只恢复按钮并提示原因
      setStorageBusy('');
      storageResult('保存失败', err.message, true);
      toast(err.message, true);
    }
  }

  async function testStorage() {
    if (state.storageBusy) return;
    const drvEl = $('#pxDriver');
    if (drvEl && drvEl.value === 'custom') {
      storageResult('无需在线测试', '自定义图床接口不支持只读测试，请保存后上传一张图片验证。', false);
      return;
    }
    const baseEl = $('#pxBase');
    const tokenEl = $('#pxToken');
    const payload = { baseUrl: baseEl ? baseEl.value.trim() : '', token: tokenEl ? tokenEl.value.trim() : '' };
    const s = state.storage || {};
    if (!payload.baseUrl && !s.baseUrl) {
      storageResult('无法测试', '请先填写 Pixora 站点地址。', true);
      if (baseEl) baseEl.focus();
      return;
    }
    if (!payload.token && !s.tokenSet) {
      storageResult('无法测试', '请先填写接入令牌（pxi_… 或 pxr_…）。', true);
      if (tokenEl) tokenEl.focus();
      return;
    }
    setStorageBusy('test');
    storageResult('正在测试连接…', '由服务器请求 Pixora 接口，通常一两秒。', false);
    try {
      const r = await api('pixora-test', { method: 'POST', json: payload });
      state.storage = r.storage || state.storage;
      setStorageBusy('');
      refreshStorageStatus();
      const res = r.result || {};
      storageResult('连接成功', res.message || 'Pixora 接口可达。', false);
      toast('Pixora 连接测试成功');
    } catch (err) {
      setStorageBusy('');
      storageResult('连接失败', err.message, true);
      toast(err.message, true);
    }
  }

  /* ------------------------------------------------------------------------
     外观主题设置页（系统设置 → 外观主题）：与登录页右上角的切换共用 [data-theme-set]
     ------------------------------------------------------------------------ */
  function renderThemePanel() {
    const el = $('#panel-theme');
    if (!el) return;
    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>外观主题</h2>
          <p>只改变后台管理界面的配色（登录页与工作台），不影响网站前台与右侧预览里的真实页面。选择保存在当前浏览器本地，多个后台标签页自动同步。</p>
        </div>
      </div>
      <div class="themegrid" role="group" aria-label="后台外观主题">
        <button type="button" class="themecard" data-theme-set="light" aria-pressed="true">
          <span class="themecard__swatch" aria-hidden="true"><span class="tsw tsw--light"><b></b><i></i><i></i><em></em></span></span>
          <span class="themecard__body">
            <span class="themecard__name"><strong>浅色 · 冷纸</strong><em>LIGHT</em></span>
            <small>默认。冷纸底、墨蓝字与紫色强调，适合白天与明亮环境。</small>
            <span class="themecard__tick">当前使用</span>
          </span>
        </button>
        <button type="button" class="themecard" data-theme-set="dark" aria-pressed="false">
          <span class="themecard__swatch" aria-hidden="true"><span class="tsw tsw--dark"><b></b><i></i><i></i><em></em></span></span>
          <span class="themecard__body">
            <span class="themecard__name"><strong>深色 · 墨夜</strong><em>DARK</em></span>
            <small>深墨蓝画布、冷白文字与亮一档的品牌色，适合夜间与暗环境。</small>
            <span class="themecard__tick">当前使用</span>
          </span>
        </button>
        <button type="button" class="themecard" data-theme-set="auto" aria-pressed="false">
          <span class="themecard__swatch themecard__swatch--auto" aria-hidden="true"><span class="tsw tsw--light"><b></b><i></i></span><span class="tsw tsw--dark"><b></b><i></i></span></span>
          <span class="themecard__body">
            <span class="themecard__name"><strong>自动</strong><em>AUTO</em></span>
            <small>跟随系统的浅色 / 深色偏好；系统外观切换时后台即时跟随，不需要刷新。</small>
            <span class="themecard__tick">当前使用</span>
          </span>
        </button>
      </div>
      <p class="notice">登录页右上角也可以随时切换主题。主题只记在当前浏览器（<code>localStorage</code> 的 <code>folio.admin.theme</code>），不会写入 <code>data/site.json</code>，也不影响访客看到的前台页面。</p>`;
    syncThemeButtons();
  }

  /* ------------------------------------------------------------------------
     GitHub 项目同步（内容数据 → 项目作品）：读取公开仓库，一键填写 / 更新项目卡片
     ------------------------------------------------------------------------ */
  function githubHrefKey(href) {
    const m = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/i.exec(String(href || '').trim());
    return m ? (m[1] + '/' + m[2]).toLowerCase() : '';
  }

  function githubGuessUser() {
    const list = (state.data && state.data.projects) || [];
    for (let i = 0; i < list.length; i++) {
      const k = githubHrefKey(list[i] && list[i].linkHref);
      if (k) return k.split('/')[0];
    }
    return 'linyao-example';
  }

  async function loadGithubUi() {
    const g = state.ui.github;
    try {
      const r = await api('github');
      const x = r.github || {};
      g.user = typeof x.user === 'string' && x.user ? x.user : '';
      g.includeForks = !!x.includeForks;
      g.overwrite = !!x.overwrite;
      g.tokenSet = !!x.tokenSet;
      g.tokenMasked = String(x.tokenMasked || '');
    } catch (err) { /* 读取失败时用本地推导的默认值 */ }
    g.token = '';
    g.init = true;
    if (!g.user) g.user = githubGuessUser();
  }

  function githubResultHtml(r) {
    if (!r) return '<div class="upresult px-result" id="ghResult" role="status" hidden></div>';
    const items = (Array.isArray(r.items) ? r.items : []).map((it) => `<li><i class="ghsync__tag ghsync__tag--${it.tag === '新增' ? 'new' : 'upd'}">${esc(it.tag)}</i><b>${esc(it.name)}</b>${it.meta ? ' · ' + esc(it.meta) : ''}</li>`).join('');
    return `<div class="upresult px-result${r.isError ? ' is-error' : ''}" id="ghResult" role="status"><strong>${esc(r.title || '')}</strong>${r.text ? `<p>${esc(r.text)}</p>` : ''}${items ? `<ul class="ghsync__list">${items}</ul>` : ''}</div>`;
  }

  function projectSyncHtml() {
    const g = state.ui.github;
    if (!g.init && state.data) {
      g.init = true;
      g.user = githubGuessUser();
    }
    const tokHint = g.tokenSet ? `已保存 ${g.tokenMasked} · 留空使用已保存的令牌` : '可选：ghp_… / github_pat_…（匿名请求每小时 60 次）';
    return `<div class="ghsync" id="ghSync">
        <div class="ghsync__head">
          <strong>从 GitHub 一键同步</strong>
          <span>读取该用户的公开仓库，自动填写名称、简介、语言、技术栈、Stars、更新日期、入口链接与卡片图。已匹配的项目保留你自己写的中文名、分类、截图与首页精选设置；新项目追加到列表末尾（不自动进首页精选）。</span>
        </div>
        <div class="ghsync__row">
          <label class="afield"><span>GitHub 用户名</span>
            <input type="text" id="ghUser" maxlength="60" autocomplete="off" spellcheck="false" placeholder="linyao-example" value="${esc(g.user || '')}">
          </label>
          <button class="abtn abtn--primary" type="button" id="ghSyncBtn"${g.busy ? ' disabled' : ''}>${g.busy ? '正在获取…' : '从 GitHub 同步…'}</button>
        </div>
        <div class="ghsync__opts">
          <label class="acheck"><input type="checkbox" id="ghForks"${g.includeForks ? ' checked' : ''}> <span>包含 Fork 的仓库</span></label>
          <label class="acheck"><input type="checkbox" id="ghOverwrite"${g.overwrite ? ' checked' : ''}> <span>用 GitHub 简介覆盖已有文字（不勾选则只补空字段、保留手写文字）</span></label>
        </div>
        <div class="ghsync__row ghsync__row--token">
          <label class="afield"><span>GitHub 令牌（可选 · 只保存在服务器端，用来提高接口限额）</span>
            <input type="password" id="ghToken" maxlength="260" autocomplete="new-password" spellcheck="false" placeholder="${esc(tokHint)}" value="${esc(g.token || '')}">
          </label>
          ${g.tokenSet ? '<button class="abtn abtn--ghost abtn--sm" type="button" id="ghClearToken">清除已保存的令牌</button>' : ''}
          <span class="afield__hint">不需要令牌也能读取公开仓库；服务器访问不了 api.github.com 时会提示无法连接。</span>
        </div>
        ${githubResultHtml(g.result)}
      </div>`;
  }

  // 把 GitHub 仓库映射合并进当前 projects 草稿：已匹配的更新事实字段（保留手写文字与截图），新的追加到末尾
  function applyGithubSync(items, opts) {
    const list = state.data.projects;
    const used = new Set(list.map((p) => String(p.id)));
    const byHref = {};
    list.forEach((p, i) => { const k = githubHrefKey(p && p.linkHref); if (k && byHref[k] === undefined) byHref[k] = i; });
    const added = [];
    const updated = [];
    let skipped = 0;
    items.forEach((it) => {
      if (!it || !it.linkHref) return;
      const repo = it.repo || {};
      const key = String(repo.full_name || '').toLowerCase();
      const idx = key && byHref[key] !== undefined ? byHref[key] : -1;
      const meta = [repo.language ? String(repo.language) : '', Number(repo.stars) > 0 ? '★ ' + Number(repo.stars) : ''].filter(Boolean).join(' · ');
      if (idx >= 0) {
        const p = list[idx];
        const before = JSON.stringify(p);
        p.linkHref = it.linkHref;
        if (!p.linkLabel || opts.overwrite) p.linkLabel = it.linkLabel;
        if (!p.barRight || opts.overwrite) p.barRight = it.barRight;
        if (opts.overwrite) {
          p.tag = it.tag || p.tag; p.tech = it.tech || p.tech; p.tagline = it.tagline || p.tagline; p.text = it.text || p.text;
          if (it.em) p.em = it.em;
        } else {
          if (!p.tech) p.tech = it.tech;
          if (!p.tagline) p.tagline = it.tagline;
          if (!p.text) p.text = it.text;
          if (!p.tag) p.tag = it.tag;
        }
        if (!p.barName) p.barName = it.barName;
        if (!p.barText) p.barText = it.barText;
        if (!Array.isArray(p.specs)) p.specs = [];
        (Array.isArray(it.specs) ? it.specs : []).forEach((row) => {
          if (!row || !row.k) return;
          const ex = p.specs.find((s) => s && s.k === row.k);
          if (ex) ex.v = row.v;
          else if (p.specs.length < 6) p.specs.push({ k: row.k, v: row.v });
        });
        if (JSON.stringify(p) !== before) updated.push({ tag: '更新', name: p.name || it.name, meta });
      } else {
        if (list.length >= 12) { skipped++; return; }
        let id = String(it.id || 'repo').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'repo';
        if (used.has(id)) { let n = 2; while (used.has(id.slice(0, 20) + '-' + n) && n < 99) n++; id = id.slice(0, 20) + '-' + n; }
        used.add(id);
        list.push({
          id,
          name: it.name || id, em: it.em || '', cat: it.cat || '开源项目', tag: it.tag || '',
          tagline: it.tagline || '', tech: it.tech || '', linkLabel: it.linkLabel || '', linkHref: it.linkHref, text: it.text || '',
          img: it.img || 'assets/images/proj-inkgrid.webp', imgAlt: it.imgAlt || it.name || id, imgW: Number(it.imgW) || 1200, imgH: Number(it.imgH) || 600,
          stage: it.stage || 'ink', contain: it.contain !== false, home: false,
          barName: it.barName || it.name || id, barText: it.barText || '', barRight: it.barRight || '',
          specs: (Array.isArray(it.specs) ? it.specs : []).slice(0, 6).map((s) => ({ k: s.k, v: s.v })),
        });
        added.push({ tag: '新增', name: it.name || id, meta });
      }
    });
    return { added, updated, skipped };
  }

  async function syncGithub() {
    const g = state.ui.github;
    if (g.busy) return;
    const panel = $('#panel-projectlist');
    const userIn = $('#ghUser');
    if (userIn) g.user = userIn.value.trim();
    const tokenIn = $('#ghToken');
    const token = tokenIn ? tokenIn.value.trim() : '';
    let user = String(g.user || '').trim().replace(/^@+/, '');
    const um = /^https?:\/\/(?:www\.)?github\.com\/([^/?#]+)/i.exec(user);
    if (um) user = um[1];
    const showErr = (title, text) => {
      g.result = { title, text, isError: true, items: [] };
      if (panel) renderForm(panel, 'projectlist');
      const rr = $('#ghResult'); if (rr && rr.scrollIntoView) rr.scrollIntoView({ block: 'nearest' });
    };
    if (!user) {
      showErr('无法同步', '请先填写 GitHub 用户名（例如 linyao-example）。');
      const el = $('#ghUser'); if (el) el.focus();
      return;
    }
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(user)) {
      showErr('无法同步', 'GitHub 用户名只能包含字母、数字与连字符（例如 linyao-example），也可以直接粘贴 GitHub 主页链接。');
      const el = $('#ghUser'); if (el) el.focus();
      return;
    }
    g.user = user;
    g.token = token;
    g.busy = true;
    g.result = { title: '正在从 GitHub 获取…', text: `读取 @${user} 的公开仓库，通常需要 1–3 秒。`, isError: false, items: [] };
    if (panel) renderForm(panel, 'projectlist');
    try {
      const r = await api('github-sync', { method: 'POST', json: { user, includeForks: !!g.includeForks, overwrite: !!g.overwrite, token } });
      const res = r.result || {};
      const gx = r.github || {};
      g.busy = false;
      g.token = '';
      g.user = (res.user && res.user.login) || user;
      g.tokenSet = !!gx.tokenSet;
      g.tokenMasked = String(gx.tokenMasked || '');
      const sum = applyGithubSync(Array.isArray(res.items) ? res.items : [], { overwrite: !!g.overwrite });
      const parts = [`新增 ${sum.added.length} 个、更新 ${sum.updated.length} 个`];
      if (sum.skipped) parts.push(`项目已满 12 个，跳过 ${sum.skipped} 个新仓库`);
      if (res.skippedForks) parts.push(`未勾选「包含 Fork」，跳过 ${res.skippedForks} 个 Fork 仓库`);
      if (res.truncated) parts.push('仓库超过 100 个，只读取了最近更新的 100 个');
      const nothing = !sum.added.length && !sum.updated.length;
      g.result = {
        title: nothing ? `@${g.user} 的公开仓库都已同步，没有变化` : `已从 GitHub 同步 @${g.user} 的公开仓库`,
        text: `${parts.join('；')}。${nothing ? `公开仓库共 ${Number(res.total) || 0} 个。` : '新增项目默认不显示在首页「精选项目」，需要的话在下面勾选「显示在首页精选」；确认无误后记得点顶栏「保存更改」发布到网站。'}`,
        isError: false,
        items: sum.added.concat(sum.updated),
      };
      renderAll();
      if (!nothing) markDirty();
      toast(nothing ? 'GitHub 同步完成：没有需要更新的项目' : `已从 GitHub 同步：新增 ${sum.added.length} 个、更新 ${sum.updated.length} 个 —— 记得点「保存更改」发布`);
      const rr = $('#ghResult'); if (rr && rr.scrollIntoView) rr.scrollIntoView({ block: 'nearest' });
    } catch (err) {
      g.busy = false;
      showErr('同步失败', err.message);
      toast(err.message, true);
    }
  }

  async function clearGithubToken() {
    const g = state.ui.github;
    if (g.busy) return;
    try {
      const r = await api('github-save', { method: 'POST', json: { clearToken: true } });
      const gx = r.github || {};
      g.tokenSet = !!gx.tokenSet;
      g.tokenMasked = String(gx.tokenMasked || '');
      g.result = { title: '已清除保存的 GitHub 令牌', text: '之后同步会匿名请求 GitHub 接口（每小时 60 次）。', isError: false, items: [] };
      const panel = $('#panel-projectlist');
      if (panel) renderForm(panel, 'projectlist');
      toast('已清除 GitHub 令牌');
    } catch (err) {
      toast(err.message, true);
    }
  }

  /* ------------------------------------------------------------------------
     更新程序（拖拽 / 选择 ZIP 更新包）
     ------------------------------------------------------------------------ */
  function renderUpdatePanel() {
    const el = $('#panel-update');
    if (!el) return;
    const lim = state.limits || {};
    el.innerHTML = `
      <div class="panel__head">
        <div>
          <h2>更新程序</h2>
          <p>把新版本的整站压缩包拖到下面（在后台任意位置拖入都可以），即可替换网站页面与后台程序文件。当前版本 <b id="updateCurVer">v${esc(state.version || '—')}</b>。</p>
        </div>
      </div>
      <div class="jsec">
        <h3 class="jsec__title">上传更新包</h3>
        <p class="jsec__desc">压缩包可以是站点根目录打包（如 <code>folio-site/index.html…</code>），也可以直接以 <code>index.html</code> 开头。更新会自动跳过 <code>data/</code> 与 <code>uploads/</code>：<b>内容数据、管理员密码与已上传的图片都不会被覆盖</b>；将被替换的小文件（≤ 2 MB）会先备份到 <code>data/backups/files-时间/</code>（保留最近 3 份）。</p>
        <div class="updrop" id="updateDrop" role="button" tabindex="0" aria-label="拖拽更新压缩包到这里，或点击选择 zip 文件">
          <span class="updrop__icon" aria-hidden="true">⇪</span>
          <strong>把更新压缩包拖到这里</strong>
          <span>或点击选择 .zip 文件</span>
          <small>支持 .zip · 最大 64 MB${lim.uploadMax ? ` · 服务器限制 upload_max_filesize = ${esc(lim.uploadMax)}，post_max_size = ${esc(lim.postMax || '—')}` : ''}</small>
        </div>
        <input type="file" id="updateZip" accept=".zip,application/zip,application/x-zip-compressed" hidden>
        <div class="upfile" id="updateFile" hidden>
          <div class="upfile__info">
            <strong id="updateFileName"></strong>
            <span id="updateFileMeta"></span>
          </div>
          <div class="upfile__ops">
            <button class="abtn abtn--ghost abtn--sm" type="button" id="updateClear">换一个</button>
            <button class="abtn abtn--primary" type="button" id="updateStart">开始更新</button>
          </div>
        </div>
        <div class="upprog" id="updateProg" hidden>
          <div class="upprog__bar"><i id="updateProgBar" style="width:0%"></i></div>
          <span id="updateProgText" role="status">准备上传…</span>
        </div>
        <div class="upresult" id="updateResult" role="status" hidden></div>
      </div>
      <div class="jsec">
        <h3 class="jsec__title">更新说明</h3>
        <ul class="uprules">
          <li><b>01</b><span>更新只覆盖程序与页面文件（html / css / js / php / 图片 / 字体等），不会删除你已上传的作品、页面内容图片与二维码图片。</span></li>
          <li><b>02</b><span>更新完成后，点结果里的「刷新后台」加载新版界面；前台刷新即可看到新版本。</span></li>
          <li><b>03</b><span>如果提示超过服务器上传限制：在宝塔 → 网站 → PHP 设置里把 <code>upload_max_filesize</code> 与 <code>post_max_size</code> 调到 <code>64M</code>，或把更新包里的 <code>assets/images/frames/</code> 等大图去掉后再打小包。</span></li>
          <li><b>04</b><span>解压 ZIP 用的是后台自带的纯 PHP 实现，不要求服务器装 zip 扩展（有 zlib 即可）。</span></li>
        </ul>
      </div>`;
    if (state.updateFile) showUpdateFile(state.updateFile, false);
  }

  function showUpdateFile(file, scrollIntoView) {
    const box = $('#updateFile');
    if (!box) return;
    box.hidden = false;
    $('#updateFileName').textContent = file.name;
    $('#updateFileMeta').textContent = fmtBytes(file.size);
    const start = $('#updateStart');
    if (start) start.disabled = !!state.updating;
    const drop = $('#updateDrop');
    if (drop) drop.classList.add('has-file');
    if (scrollIntoView && box.scrollIntoView) box.scrollIntoView({ block: 'nearest' });
  }

  function setUpdateFile(file) {
    if (!file) return;
    if (!/\.zip$/i.test(file.name)) { toast('请选择 .zip 格式的更新包', true); return; }
    if (file.size === 0) { toast('压缩包是空的', true); return; }
    if (file.size > 64 * 1024 * 1024) { toast('更新包不能超过 64 MB', true); return; }
    state.updateFile = file;
    const res = $('#updateResult');
    if (res) res.hidden = true;
    const prog = $('#updateProg');
    if (prog) prog.hidden = true;
    showUpdateFile(file, true);
  }

  function clearUpdateFile() {
    if (state.updating) return;
    state.updateFile = null;
    const box = $('#updateFile');
    if (box) box.hidden = true;
    const drop = $('#updateDrop');
    if (drop) drop.classList.remove('has-file');
    const res = $('#updateResult');
    if (res) res.hidden = true;
    const prog = $('#updateProg');
    if (prog) prog.hidden = true;
  }

  // 带上传进度的 XHR（fetch 拿不到上传进度）
  function uploadXhr(action, form, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `api.php?action=${encodeURIComponent(action)}`);
      xhr.withCredentials = true;
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('X-CSRF-Token', state.csrf);
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded, e.total); };
      xhr.onload = () => {
        let payload = null;
        try { payload = JSON.parse(xhr.responseText); } catch (err) { payload = null; }
        if (xhr.status === 401) {
          showLogin();
          reject(new Error((payload && payload.error) || '登录已过期，请重新登录。'));
          return;
        }
        if (xhr.status < 200 || xhr.status >= 300 || !payload || payload.ok === false) {
          const e = new Error((payload && payload.error) || `更新失败（HTTP ${xhr.status}）`);
          e.payload = payload;
          reject(e);
          return;
        }
        resolve(payload);
      };
      xhr.onerror = () => reject(new Error('网络错误，上传中断。'));
      xhr.send(form);
    });
  }

  function showUpdateResult(html, isError) {
    const el = $('#updateResult');
    if (!el) return;
    el.innerHTML = html;
    el.classList.toggle('is-error', !!isError);
    el.hidden = false;
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }

  async function startUpdate() {
    const file = state.updateFile;
    if (!file || state.updating) return;
    if (!window.confirm(`确定用「${file.name}」更新网站程序吗？\n\n会覆盖页面与后台程序文件；data/site.json、data/config.php、data/backups/ 与 uploads/ 里已上传的图片不会被改动。`)) return;
    state.updating = true;
    const start = $('#updateStart');
    const clear = $('#updateClear');
    const prog = $('#updateProg');
    const bar = $('#updateProgBar');
    const txt = $('#updateProgText');
    if (start) { start.disabled = true; start.textContent = '更新中…'; }
    if (clear) clear.disabled = true;
    if (prog) prog.hidden = false;
    if (bar) bar.style.width = '0%';
    if (txt) txt.textContent = '正在上传更新包… 0%';
    const res = $('#updateResult');
    if (res) res.hidden = true;
    const fd = new FormData();
    fd.append('zip', file, file.name);
    try {
      const r = await uploadXhr('update', fd, (loaded, total) => {
        const pct = Math.min(100, Math.round((loaded / total) * 100));
        if (bar) bar.style.width = pct + '%';
        if (txt) txt.textContent = pct >= 100 ? '上传完成，服务器正在解压并覆盖文件…' : `正在上传更新包… ${pct}%`;
      });
      if (bar) bar.style.width = '100%';
      if (txt) txt.textContent = '更新完成';
      const oldV = r.fromVersion || state.version;
      state.version = r.version || state.version;
      const cur = $('#updateCurVer');
      if (cur) cur.textContent = 'v' + state.version;
      const skippedTxt = r.skippedCount
        ? `跳过 ${r.skippedCount} 个受保护文件（data/ 与 uploads/，用户数据保持不变）`
        : '没有需要跳过的受保护文件';
      const ignoredTxt = r.ignoredCount ? ` · 忽略 ${r.ignoredCount} 个不允许的文件类型` : '';
      const backupTxt = r.backup
        ? ` · 已把被覆盖的 ${r.backedUp} 个旧文件备份到 data/backups/${r.backup}/`
        : '';
      showUpdateResult(`
        <strong>更新成功：v${esc(oldV || '—')} → v${esc(r.version || '—')}</strong>
        <p>已覆盖 <b>${Number(r.updated) || 0}</b> 个文件（${fmtBytes(Number(r.bytes) || 0)}）· ${esc(skippedTxt)}${esc(ignoredTxt)}${esc(backupTxt)}</p>
        <p>点「刷新后台」加载新版界面；前台刷新即可生效。</p>
        <div class="upresult__ops"><button class="abtn abtn--primary abtn--sm" type="button" id="updateReload">刷新后台</button></div>`, false);
      toast('更新完成 —— 刷新后台后生效');
    } catch (err) {
      if (txt) txt.textContent = '';
      if (prog) prog.hidden = true;
      const p = err.payload || {};
      let extra = '';
      if (Array.isArray(p.failed) && p.failed.length) {
        if (p.blocked) {
          extra = '<p>写入前已整体取消：<b>这次没有改动任何文件</b>。按上面的提示修好权限后，重新上传同一个更新包即可。</p>';
        } else if (Number(p.updated) > 0) {
          extra = `<p>已写入 <b>${Number(p.updated)}</b> 个文件，其余 ${Number(p.failedCount) || p.failed.length} 个失败。修好权限后重新上传同一个更新包即可补齐。</p>`;
        }
      }
      showUpdateResult(`<strong>更新失败</strong><p>${esc(err.message)}</p>${extra}`, true);
      toast(err.message, true);
    } finally {
      state.updating = false;
      if (start) { start.disabled = false; start.textContent = '开始更新'; }
      if (clear) clear.disabled = false;
    }
  }

  async function onContentImagePicked(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const path = input.dataset.imgFile;
    if (file.size > 6 * 1024 * 1024) {
      toast('图片需小于 6 MB（可以先压缩一下再上传）', true);
      input.value = '';
      return;
    }
    const fd = new FormData();
    fd.append('file', file, file.name);
    toast('正在上传图片…');
    try {
      const r = await api('upload-image', { method: 'POST', form: fd });
      setPath(state.data, path, r.path);
      const box = input.closest('[data-imgfield]');
      if (box) {
        const ti = box.querySelector('input[type="text"]');
        if (ti) ti.value = r.path;
        updateImgPreview(box);
      }
      markDirty();
      toast((r.via === 'pixora' || r.via === 'custom') ? '图片已上传到图床 —— 记得点「保存更改」发布' : '图片已上传 —— 记得点「保存更改」发布');
    } catch (err) {
      toast(err.message, true);
    }
    input.value = '';
  }

  /* ------------------------------------------------------------------------
     作品编辑抽屉
     ------------------------------------------------------------------------ */
  const ed = {
    mode: 'new',
    originalSlug: null,
    work: null,
    snapshot: '',
    sourceImg: null,
    sourceUrl: '',
    cardBlob: null,
    fullBlob: null,
    cardUrl: '',
    fullUrl: '',
    info: null,
    saving: false,
  };

  function editorError(msg) {
    const el = $('#editorError');
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  function revokePreviewUrls() {
    if (ed.cardUrl) URL.revokeObjectURL(ed.cardUrl);
    if (ed.fullUrl) URL.revokeObjectURL(ed.fullUrl);
    ed.cardUrl = '';
    ed.fullUrl = '';
  }

  function ratioKey() {
    return $('#fRatio').value;
  }

  function openEditor(work) {
    const isNew = !work;
    const w = isNew ? {
      slug: '', zh: '', en: '', cat: 'landscape', place: '', spot: '', year: String(new Date().getFullYear()),
      exif: ['', '', '', ''], size: 'w4', ratio: 'r43', offset: false, cw: 0, ch: 0, card: '', full: '', alt: '', desc: '',
    } : clone(work);

    revokePreviewUrls();
    if (ed.sourceUrl) URL.revokeObjectURL(ed.sourceUrl);
    Object.assign(ed, {
      mode: isNew ? 'new' : 'edit',
      originalSlug: isNew ? null : work.slug,
      work: w,
      snapshot: JSON.stringify(w),
      sourceImg: null,
      sourceUrl: '',
      cardBlob: null,
      fullBlob: null,
      info: null,
      saving: false,
    });

    $('#editorTitle').textContent = isNew ? '新增作品' : '编辑作品';
    const idx = isNew ? -1 : state.data.works.findIndex((x) => x.slug === work.slug);
    $('#editorKicker').textContent = isNew ? 'NEW WORK' : `WORK ${pad2(idx + 1)} / ${pad2(state.data.works.length)}`;

    $('#fZh').value = w.zh;
    $('#fEn').value = w.en;
    $('#fCat').value = w.cat;
    $('#fRatio').value = w.ratio;
    $('#fSize').value = w.size;
    $('#fOffset').checked = !!w.offset;
    $('#fPlace').value = w.place;
    $('#fSpot').value = w.spot;
    $('#fYear').value = w.year;
    $('#fExif0').value = w.exif[0] || '';
    $('#fExif1').value = w.exif[1] || '';
    $('#fExif2').value = w.exif[2] || '';
    $('#fExif3').value = w.exif[3] || '';
    $('#fAlt').value = w.alt;
    $('#fDesc').value = w.desc;

    $('#fileInput').value = '';
    $('#fileInputLabel').textContent = isNew ? '选择照片…' : '更换照片…';
    editorError('');
    $('#workSaveBtn').disabled = false;
    $('#workSaveBtn').textContent = '保存作品';
    $('#editorStatus').textContent = isNew
      ? '还没有选择照片：选一张照片后会自动生成卡片图与大图'
      : (/^https?:\/\//i.test(w.card)
        ? '当前照片在外链图床；不换照片就只更新文字信息'
        : (w.card.indexOf('uploads/') === 0 ? '当前照片是后台上传的；不换照片就只更新文字信息' : '当前使用的是仓库自带的演示图片；更换照片后改为后台上传的图片'));

    showPreviews();
    $('#editor').hidden = false;
    document.documentElement.style.overflow = 'hidden';
    setTimeout(() => { $('#fZh').focus(); }, 80);
  }

  function showPreviews() {
    const w = ed.work;
    const pf = $('#prevFull');
    const pc = $('#prevCard');
    const fullSrc = ed.fullUrl || (w.full ? imgSrc(w.full) : '');
    const cardSrc = ed.cardUrl || (w.card ? imgSrc(w.card) : '');

    if (fullSrc) {
      pf.src = fullSrc;
      pf.hidden = false;
      $('#prevFullEmpty').hidden = true;
    } else {
      pf.hidden = true;
      pf.removeAttribute('src');
      $('#prevFullEmpty').hidden = false;
    }
    if (cardSrc) {
      pc.src = cardSrc;
      pc.hidden = false;
      $('#prevCardEmpty').hidden = true;
    } else {
      pc.hidden = true;
      pc.removeAttribute('src');
      $('#prevCardEmpty').hidden = false;
    }

    if (ed.info) {
      $('#infoFull').textContent = ed.info.full;
      $('#infoCard').textContent = ed.info.card;
    } else if (w.full || w.card) {
      $('#infoFull').textContent = `${w.cw}×${w.ch}（当前）`;
      $('#infoCard').textContent = `${w.cw}×${w.ch}（当前）`;
    } else {
      $('#infoFull').textContent = '—';
      $('#infoCard').textContent = '—';
    }
  }

  function collectEditor() {
    const w = ed.work;
    const out = {
      ...w,
      zh: $('#fZh').value.trim(),
      en: $('#fEn').value.trim(),
      cat: $('#fCat').value,
      place: $('#fPlace').value.trim(),
      spot: $('#fSpot').value.trim(),
      year: $('#fYear').value.trim(),
      exif: [$('#fExif0').value, $('#fExif1').value, $('#fExif2').value, $('#fExif3').value].map((s) => s.trim()),
      size: $('#fSize').value,
      ratio: $('#fRatio').value,
      offset: $('#fOffset').checked,
      alt: $('#fAlt').value.trim(),
      desc: $('#fDesc').value.trim(),
    };
    if (!out.alt) out.alt = out.zh;
    return out;
  }

  function closeEditor(force) {
    if (ed.saving) return;
    if (!force) {
      const changed = JSON.stringify(collectEditor()) !== ed.snapshot || !!ed.cardBlob;
      if (changed && !window.confirm('放弃当前编辑？未保存的内容会丢失。')) return;
    }
    revokePreviewUrls();
    if (ed.sourceUrl) URL.revokeObjectURL(ed.sourceUrl);
    ed.sourceUrl = '';
    ed.sourceImg = null;
    ed.cardBlob = null;
    ed.fullBlob = null;
    ed.info = null;
    $('#editor').hidden = true;
    document.documentElement.style.overflow = '';
    $('#fileInput').value = '';
  }

  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('load failed')); };
      img.src = url;
    });
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), type, quality);
      } catch (err) {
        resolve(null);
      }
    });
  }

  // 优先 WebP；浏览器不支持编码时自动退回 JPEG；超过体积上限就逐档降质量
  async function encodeWithin(canvas, maxBytes, qualities) {
    let probe = await canvasToBlob(canvas, 'image/webp', qualities[0]);
    const mime = probe && probe.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    let blob = probe;
    if (mime === 'image/jpeg') blob = await canvasToBlob(canvas, 'image/jpeg', qualities[0]);
    for (let i = 0; i < qualities.length; i++) {
      if (i > 0 || mime === 'image/jpeg') blob = await canvasToBlob(canvas, mime, qualities[i]);
      if (blob && blob.size <= maxBytes) break;
    }
    return blob;
  }

  async function onFilePicked(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    editorError('');
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name)) {
      editorError('请选择图片文件（JPG / PNG / WebP 等）。');
      e.target.value = '';
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      editorError('原图超过 60 MB，请先压缩一下再选择。');
      e.target.value = '';
      return;
    }
    $('#editorStatus').textContent = '正在读取并压缩图片…';
    try {
      const loaded = await loadImageFile(file);
      if (ed.sourceUrl) URL.revokeObjectURL(ed.sourceUrl);
      ed.sourceUrl = loaded.url;
      ed.sourceImg = loaded.img;
      if (!$('#fZh').value.trim()) {
        // 新作品没填名字时，用文件名做个初始标题，省一步输入；已经填了就不动
        const base = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 40);
        if (base) $('#fZh').value = base;
      }
      await buildImages();
    } catch (err) {
      ed.sourceImg = null;
      $('#editorStatus').textContent = '';
      editorError('浏览器打不开这张图片（iPhone 的 HEIC 等格式请先导出为 JPG 或 PNG），换一张试试。');
      e.target.value = '';
    }
  }

  async function buildImages() {
    const img = ed.sourceImg;
    if (!img) return;
    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    if (!sw || !sh) return;

    // 大图：最长边 1600，小图不放大
    const fScale = Math.min(1, 1600 / Math.max(sw, sh));
    const fw = Math.max(1, Math.round(sw * fScale));
    const fh = Math.max(1, Math.round(sh * fScale));
    const fc = makeCanvas(fw, fh);
    const fctx = fc.getContext('2d');
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = 'high';
    fctx.drawImage(img, 0, 0, fw, fh);
    const fullBlob = await encodeWithin(fc, 1900000, [0.86, 0.78, 0.7, 0.6]);

    // 卡片图：按当前画幅居中裁切，长边 1200
    const ar = aspectOf(ratioKey());
    let cwOut;
    let chOut;
    if (ar >= 1) { cwOut = 1200; chOut = Math.round(1200 / ar); } else { chOut = 1200; cwOut = Math.round(1200 * ar); }
    let cropW = sw;
    let cropH = Math.round(sw / ar);
    if (cropH > sh) { cropH = sh; cropW = Math.round(sh * ar); }
    const sx = Math.round((sw - cropW) / 2);
    const sy = Math.round((sh - cropH) / 2);
    const cc = makeCanvas(cwOut, chOut);
    const cctx = cc.getContext('2d');
    cctx.imageSmoothingEnabled = true;
    cctx.imageSmoothingQuality = 'high';
    cctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, cwOut, chOut);
    const cardBlob = await encodeWithin(cc, 900000, [0.84, 0.76, 0.68, 0.6]);

    if (!fullBlob || !cardBlob) throw new Error('图片编码失败');

    revokePreviewUrls();
    ed.fullBlob = fullBlob;
    ed.cardBlob = cardBlob;
    ed.fullUrl = URL.createObjectURL(fullBlob);
    ed.cardUrl = URL.createObjectURL(cardBlob);
    ed.info = {
      full: `${fw}×${fh} · ${fmtBytes(fullBlob.size)} · ${typeLabel(fullBlob.type)}`,
      card: `${cwOut}×${chOut} · ${fmtBytes(cardBlob.size)} · ${typeLabel(cardBlob.type)}`,
    };
    showPreviews();
    $('#editorStatus').textContent = `已生成卡片图 ${cwOut}×${chOut}（${fmtBytes(cardBlob.size)}）与大图 ${fw}×${fh}（${fmtBytes(fullBlob.size)}）—— 点「保存作品」后上传`;
  }

  function newSlug() {
    const used = new Set(state.data.works.map((w) => w.slug));
    let slug = '';
    do {
      slug = 'w-' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    } while (used.has(slug));
    return slug;
  }

  async function saveWork() {
    if (ed.saving) return;
    const w = collectEditor();
    const problems = [];
    if (!w.zh) problems.push('请填写中文标题');
    if (ed.mode === 'new' && !ed.cardBlob) problems.push('请选择一张照片');
    if (ed.mode === 'edit' && !w.card) problems.push('缺少图片，请重新选择照片');
    if (problems.length) {
      editorError(problems.join('；') + '。');
      return;
    }
    editorError('');
    const wasNew = ed.mode === 'new';
    const title = w.zh;
    ed.saving = true;
    const btn = $('#workSaveBtn');
    btn.disabled = true;
    btn.textContent = '保存中…';

    let viaRemote = false;
    try {
      if (ed.cardBlob && ed.fullBlob) {
        $('#editorStatus').textContent = '正在上传图片…';
        const fd = new FormData();
        fd.append('card', ed.cardBlob, 'card.' + (ed.cardBlob.type === 'image/webp' ? 'webp' : 'jpg'));
        fd.append('full', ed.fullBlob, 'full.' + (ed.fullBlob.type === 'image/webp' ? 'webp' : 'jpg'));
        const up = await api('upload', { method: 'POST', form: fd });
        w.card = up.card;
        w.full = up.full;
        w.cw = up.cw;
        w.ch = up.ch;
        viaRemote = up.via === 'pixora' || up.via === 'custom';
      }
      if (wasNew) {
        w.slug = newSlug();
        state.data.works.push(w);
      } else {
        const idx = state.data.works.findIndex((x) => x.slug === ed.originalSlug);
        if (idx >= 0) state.data.works[idx] = w;
      }
      ed.saving = false;
      closeEditor(true);
      renderAll();
      markDirty();
      toast(`${wasNew ? '已添加' : '已更新'}「${title}」${viaRemote ? '（图片已上传到图床）' : ''}—— 记得点「保存更改」发布到网站`);
    } catch (err) {
      ed.saving = false;
      editorError(err.message);
      $('#editorStatus').textContent = '没有保存成功，当前编辑内容还在，可以重试';
    } finally {
      btn.disabled = false;
      btn.textContent = '保存作品';
    }
  }

  /* ------------------------------------------------------------------------
     实时预览（右侧 iframe）
     - 栏目 → 前台页面映射；联系栏目的「二维码页」板块预览 qrcode.html
     - 草稿数据通过 postMessage 推给 iframe，前台 main.js 热更新，不必先保存
     ------------------------------------------------------------------------ */
  const PREVIEW_PAGES = {
    home: ['../index.html', 'index.html', '首页'],
    photo: ['../photo.html', 'photo.html', '摄影页'],
    projects: ['../works.html', 'works.html', '项目'],
    skills: ['../service.html', 'service.html', '技能'],
    about: ['../about.html', 'about.html', '关于'],
    follow: ['../followme.html', 'followme.html', '关注'],
    contact: ['../contact.html', 'contact.html', '联系'],
    blog: ['../blog.html', 'blog.html', '博客'],
    blogcats: ['../blog.html', 'blog.html', '博客 · 分类与设置'],
    works: ['../photo.html', 'photo.html', '作品 · 摄影页'],
    viewfinder: ['../photo.html', 'photo.html', '取景框 · 摄影页'],
    journey: ['../photo.html', 'photo.html', '专题 · 摄影页'],
    layout: ['../index.html', 'index.html', '首页 · 板块布局'],
    nav: ['../index.html', 'index.html', '导航栏 · 首页'],
    projectlist: ['../works.html', 'works.html', '项目作品 · 项目页'],
    skilllist: ['../service.html', 'service.html', '技能列表 · 技能页'],
    sociallist: ['../followme.html', 'followme.html', '社交平台 · 关注页'],
    site: ['../contact.html', 'contact.html', '站点设置 · 页脚'],
    theme: ['', '', ''],
    storage: ['', '', ''],
    update: ['', '', ''],
  };
  const QRCODE_PREVIEW = ['../qrcode.html', 'qrcode.html', '二维码页'];

  // 板块 → 前台锚点（切换板块时右侧预览滚到对应区域；首页板块顺序与 FORMS.home.sections 一致）
  const SEC_ANCHORS = {
    home: ['#aggregate', '#top', '#top', '.marquee', '#about', '#photo', '#work', '#skills', '#blogTeaser', 'section[aria-label="一些数字"]', '#follow', '#contact'],
    photo: ['#phero', '#works', '#photo-about'],
    projects: ['.page-hero'],
    skills: ['.page-hero'],
    about: ['.page-hero', 'section[aria-label="个人资料"]', 'section[aria-label="个人资料"]', 'section[aria-label="个人资料"]', '.mini-links'],
    follow: ['.page-hero', 'section[aria-label="关于网站与社交媒体"]'],
    projectlist: ['#projectsPage'],
    skilllist: ['section[aria-label="技能详情"]'],
    sociallist: ['section[aria-label="关于网站与社交媒体"]'],
    site: ['.site-footer'],
  };

  const preview = { ready: false, src: '', timer: 0, scrollSel: '', device: 'desktop' };

  function previewFrame() {
    return $('#previewFrame');
  }

  function previewTarget(tab, sec) {
    if (tab === 'contact' && Number(sec) === 1) return QRCODE_PREVIEW;
    // 正在编辑文章时，博客栏目的预览切到这篇文章的阅读页
    if (tab === 'blog' && postEditorOpen()) {
      const p = editingPostRef();
      if (p) return [`../article.html?slug=${encodeURIComponent(p.slug)}`, `article.html?slug=${p.slug}`, '文章 · ' + (p.title || '未命名文章')];
    }
    // 「布局与导航 → 页面板块」：预览当前正在调整的那个页面
    if (tab === 'layout') {
      const p = LAYOUT_PAGE_MAP[layoutPageKey()];
      if (p.key === 'article') {
        const posts = (state.data && state.data.blog && state.data.blog.posts) || [];
        const slug = (posts[0] && posts[0].slug) || '';
        const file = 'article.html' + (slug ? '?slug=' + encodeURIComponent(slug) : '');
        return ['../' + file, file, '文章页 · 板块布局'];
      }
      return [p.href, p.file, p.label + ' · 板块布局'];
    }
    if (tab === 'nav') return ['../index.html', 'index.html', '导航栏 · 首页'];
    return PREVIEW_PAGES[tab] || PREVIEW_PAGES.home;
  }

  function previewAnchor(tab, sec) {
    if (tab === 'works') return '#works';
    if (tab === 'viewfinder') return '#phero';
    if (tab === 'journey') return '#journey';
    if (tab === 'nav') return '';
    if (tab === 'layout') {
      const p = LAYOUT_PAGE_MAP[layoutPageKey()];
      const b = state.ui.layoutBlock && p.blocks.find((x) => x[0] === state.ui.layoutBlock);
      return b && b[3] ? b[3] : '';
    }
    if (tab === 'contact') {
      const n = Number(sec) || 0;
      return n === 1 ? '.page-hero' : n === 2 ? '.site-footer' : '.contact-stage';
    }
    const list = SEC_ANCHORS[tab];
    if (!list) return '';
    return list[Math.max(0, Math.min(list.length - 1, Number(sec) || 0))] || '';
  }

  function postToPreview(msg) {
    const frame = previewFrame();
    if (!frame || !frame.contentWindow || frame.hidden || !preview.src) return;
    try {
      frame.contentWindow.postMessage(msg, window.location.origin);
    } catch (err) { /* 忽略 */ }
  }

  function scrollPreview(sel) {
    if (!sel) return;
    preview.scrollSel = sel;
    if (!preview.ready) return;
    postToPreview({ type: 'folio:preview-scroll', selector: sel });
  }

  function scrollPreviewSec() {
    if (state.tab === 'update' || state.tab === 'storage' || state.tab === 'theme' || state.tab === 'contact') return;
    scrollPreview(previewAnchor(state.tab, state.sub[state.tab] || 0));
  }

  function pushPreviewNow() {
    if (!preview.ready || !preview.src || !state.data) return;
    postToPreview({ type: 'folio:preview-data', data: state.data, blog: state.data.blog || null });
  }

  function schedulePreview() {
    if (!state.data || !preview.src) return;
    clearTimeout(preview.timer);
    preview.timer = setTimeout(pushPreviewNow, 150);
  }

  function updatePreviewForTab() {
    const tab = state.tab || 'home';
    const sec = tab === 'contact' ? (Number(state.sub[tab]) || 0) : 0;
    const target = previewTarget(tab, sec);
    const src = target[0];
    const off = !src;
    const pane = $('#previewPane');
    const frame = previewFrame();
    const open = $('#previewOpen');
    const pageEl = $('#previewPage');
    const labelEl = $('#previewLabel');
    const empty = $('#previewEmpty');
    const note = $('#previewNote');

    if (pane) {
      pane.classList.toggle('preview--off', off);
      pane.dataset.tab = tab;
    }
    if (labelEl) labelEl.textContent = off ? '实时预览' : `实时预览 · ${target[2]}`;
    if (pageEl) pageEl.textContent = off ? '—' : target[1];
    if (open) {
      open.hidden = off;
      if (!off) open.setAttribute('href', src);
    }
    if (empty) empty.hidden = !off;
    if (frame) frame.hidden = off;
    if (note) {
      note.innerHTML = off
        ? '「站点设置」「外观主题」「图床设置」「更新程序」属于系统栏目，不涉及页面内容，因此没有预览。'
        : '未保存的改动会<b>即时显示</b>；访客看到的仍是上次保存的版本。';
    }

    preview.scrollSel = previewAnchor(tab, sec);
    if (off) {
      clearTimeout(preview.timer);
      preview.ready = false;
      preview.src = '';
      if (frame) frame.src = 'about:blank';
      return;
    }
    if (preview.src === src && frame && frame.getAttribute('src') === src) {
      scrollPreview(preview.scrollSel);
      if (preview.ready) pushPreviewNow();
      return;
    }
    clearTimeout(preview.timer);
    preview.src = src;
    preview.ready = false;
    if (frame) frame.src = src;
  }

  function setPreviewDevice(device) {
    preview.device = device === 'mobile' ? 'mobile' : 'desktop';
    const pane = $('#previewPane');
    if (pane) pane.classList.toggle('preview--mobile', preview.device === 'mobile');
    $$('.preview__seg button').forEach((b) => {
      const on = b.dataset.device === preview.device;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (preview.ready && preview.scrollSel) setTimeout(() => scrollPreview(preview.scrollSel), 160);
  }

  function setPreviewOpen(open) {
    const pane = $('#previewPane');
    const toggle = $('#previewToggle');
    if (!pane) return;
    pane.classList.toggle('is-open', !!open);
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && preview.ready) {
      pushPreviewNow();
      if (preview.scrollSel) setTimeout(() => scrollPreview(preview.scrollSel), 80);
    }
  }

  /* ---------- 实时预览栏：拖动左缘调宽（桌面端 ≥1240px；宽度写入 --prev-w 并记住） ---------- */
  const PREV_KEY = 'folio.admin.previewWidth';
  const PREV_MIN = 360;     // 预览栏最窄
  const MAIN_MIN = 520;     // 编辑区至少保留的宽度
  const SPLIT_W = 10;       // 拖拽条宽度（与 CSS --split-w 一致）

  function previewResizable() {
    return window.matchMedia('(min-width: 1240px)').matches;
  }
  function previewWidthNow() {
    const p = $('#previewPane');
    return p ? Math.round(p.getBoundingClientRect().width) : 0;
  }
  function previewMaxWidth() {
    const wb = $('#workbench');
    const side = $('#sidebar');
    if (!wb) return PREV_MIN;
    const total = wb.getBoundingClientRect().width - (side ? side.getBoundingClientRect().width : 0) - SPLIT_W;
    return Math.max(PREV_MIN, Math.floor(total - MAIN_MIN));
  }
  function syncSplitter() {
    const sp = $('#previewSplitter');
    if (!sp) return;
    const cur = previewResizable() ? previewWidthNow() : 0;
    sp.setAttribute('aria-valuemin', String(PREV_MIN));
    sp.setAttribute('aria-valuemax', String(previewMaxWidth()));
    sp.setAttribute('aria-valuenow', String(cur));
    sp.setAttribute('aria-valuetext', cur ? cur + ' 像素' : '仅在宽屏可调');
  }
  function setPrevWidth(w, persist) {
    const clamped = Math.max(PREV_MIN, Math.min(previewMaxWidth(), Math.round(w)));
    document.documentElement.style.setProperty('--prev-w', clamped + 'px');
    if (persist) { try { localStorage.setItem(PREV_KEY, String(clamped)); } catch (err) { /* 忽略存储异常 */ } }
    syncSplitter();
    return clamped;
  }
  function resetPrevWidth() {
    document.documentElement.style.removeProperty('--prev-w');
    try { localStorage.removeItem(PREV_KEY); } catch (err) { /* 忽略存储异常 */ }
    syncSplitter();
  }
  function setPreviewBadge(text) {
    const b = $('#previewWidth');
    if (!b) return;
    if (text) { b.textContent = text; b.hidden = false; } else b.hidden = true;
  }
  function initPreviewResize() {
    const sp = $('#previewSplitter');
    if (!sp) return;
    // 恢复上次拖好的宽度
    let saved = NaN;
    try { saved = parseFloat(localStorage.getItem(PREV_KEY) || ''); } catch (err) { saved = NaN; }
    if (Number.isFinite(saved) && saved >= PREV_MIN) document.documentElement.style.setProperty('--prev-w', Math.round(saved) + 'px');
    let drag = null;
    sp.addEventListener('pointerdown', (e) => {
      if (!previewResizable() || e.button !== 0) return;
      e.preventDefault();
      const wb = $('#workbench');
      drag = { id: e.pointerId, right: wb.getBoundingClientRect().right, moved: false };
      try { sp.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      sp.classList.add('is-dragging');
      document.body.classList.add('is-resizing');
      setPreviewBadge(previewWidthNow() + ' px');
    });
    sp.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.moved = true;
      const w = setPrevWidth(drag.right - e.clientX - SPLIT_W / 2, false);
      setPreviewBadge(w + ' px');
    });
    const finish = (e) => {
      if (!drag || (e && e.pointerId !== undefined && e.pointerId !== drag.id)) return;
      const moved = drag.moved;
      drag = null;
      sp.classList.remove('is-dragging');
      document.body.classList.remove('is-resizing');
      setPreviewBadge('');
      if (moved && previewResizable()) {
        const w = previewWidthNow();
        try { localStorage.setItem(PREV_KEY, String(w)); } catch (err) { /* 忽略存储异常 */ }
      }
      syncSplitter();
    };
    sp.addEventListener('pointerup', finish);
    sp.addEventListener('pointercancel', finish);
    sp.addEventListener('dblclick', () => { resetPrevWidth(); toast('已恢复默认的预览栏宽度'); });
    sp.addEventListener('keydown', (e) => {
      if (!previewResizable()) return;
      const step = e.shiftKey ? 80 : 24;
      let handled = true;
      if (e.key === 'ArrowLeft') setPrevWidth(previewWidthNow() + step, true);
      else if (e.key === 'ArrowRight') setPrevWidth(previewWidthNow() - step, true);
      else if (e.key === 'Home') resetPrevWidth();
      else if (e.key === 'End') setPrevWidth(previewMaxWidth(), true);
      else handled = false;
      if (handled) e.preventDefault();
    });
    window.addEventListener('resize', () => {
      if (!previewResizable()) return;
      const inline = document.documentElement.style.getPropertyValue('--prev-w');
      if (inline) setPrevWidth(parseFloat(inline), false);
      else syncSplitter();
    });
  }

  /* ------------------------------------------------------------------------
     事件绑定
     ------------------------------------------------------------------------ */
  /* ---------- 外观主题：浅色「冷纸」/ 深色「墨夜」/ 跟随系统（localStorage: folio.admin.theme） ---------- */
  const THEME_KEY = 'folio.admin.theme';
  const THEME_MODES = ['light', 'dark', 'auto'];
  const themeMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let themeMode = 'light';

  function themeStored() {
    try {
      const v = localStorage.getItem(THEME_KEY);
      return THEME_MODES.indexOf(v) >= 0 ? v : 'light';
    } catch (e) { return 'light'; }
  }
  function themeResolved(mode) {
    if (mode === 'auto') return themeMq && themeMq.matches ? 'dark' : 'light';
    return mode === 'dark' ? 'dark' : 'light';
  }
  function syncThemeButtons() {
    $$('[data-theme-set]').forEach((b) => {
      const on = b.dataset.themeSet === themeMode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function applyTheme(mode, persist) {
    themeMode = THEME_MODES.indexOf(mode) >= 0 ? mode : 'light';
    const resolved = themeResolved(themeMode);
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.themeMode = themeMode;
    root.style.colorScheme = resolved;
    if (persist) {
      try { localStorage.setItem(THEME_KEY, themeMode); } catch (e) { /* 存储不可用时仅本次生效 */ }
    }
    syncThemeButtons();
  }
  function initTheme() {
    applyTheme(themeStored(), false);
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-theme-set]') : null;
      if (!btn) return;
      const next = btn.dataset.themeSet;
      if (next === themeMode) return;
      applyTheme(next, true);
    });
    if (themeMq) {
      const onChange = () => { if (themeMode === 'auto') applyTheme('auto', false); };
      if (themeMq.addEventListener) themeMq.addEventListener('change', onChange);
      else if (themeMq.addListener) themeMq.addListener(onChange);
    }
    // 多个后台标签页之间同步主题
    window.addEventListener('storage', (e) => {
      if (e.key === THEME_KEY || e.key === null) applyTheme(themeStored(), false);
    });
  }

  function bind() {
    renderTopNav();

    $('#loginForm').addEventListener('submit', onLogin);
    $('#logoutBtn').addEventListener('click', logout);
    $('#saveBtn').addEventListener('click', saveAll);
    $('#revertBtn').addEventListener('click', revertAll);

    // 左侧栏：一级主分类 + 系统设置
    const sidebar = $('#sidebar');
    if (sidebar) {
      sidebar.addEventListener('click', (e) => {
        const catBtn = e.target.closest('#sideCats button[data-cat]');
        if (catBtn) { setCat(catBtn.dataset.cat); return; }
        const sysBtn = e.target.closest('#sideSys button[data-tab]');
        if (sysBtn) setTab(sysBtn.dataset.tab);
      });
      sidebar.addEventListener('keydown', (e) => {
        const btn = e.target.closest && e.target.closest('#sideCats button[data-cat], #sideSys button[data-tab]');
        if (!btn) return;
        const keys = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'];
        if (keys.indexOf(e.key) < 0) return;
        const all = $$('#sideCats button[data-cat], #sideSys button[data-tab]');
        const i = all.indexOf(btn);
        if (i < 0) return;
        let n = i;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') n = (i + 1) % all.length;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') n = (i - 1 + all.length) % all.length;
        else if (e.key === 'Home') n = 0;
        else n = all.length - 1;
        e.preventDefault();
        const target = all[n];
        if (target.closest('#sideCats')) setCat(target.dataset.cat);
        else setTab(target.dataset.tab);
        target.focus();
      });
    }

    // 二级栏目条
    $('#tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-tab]');
      if (btn) setTab(btn.dataset.tab);
    });

    // 本页板块条
    const sideSecs = $('#sideSecs');
    if (sideSecs) {
      sideSecs.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-sec]');
        if (!btn || !state.data) return;
        const panel = $(`.panel--form[data-panel="${state.tab}"]`);
        if (panel) showSec(panel, state.tab, Number(btn.dataset.sec), true);
      });
      sideSecs.addEventListener('keydown', onFormKeydown);
    }

    // 布局与导航：页面板块 / 导航栏
    const layPanel = $('#panel-layout');
    if (layPanel) layPanel.addEventListener('click', onLayoutClick);
    const navPanel = $('#panel-nav');
    if (navPanel) navPanel.addEventListener('click', onNavClick);

    // 右侧实时预览：iframe 加载完成 / 前台发来 ready → 推送草稿并定位到当前板块
    const frame = previewFrame();
    if (frame) {
      frame.addEventListener('load', () => {
        const cur = frame.getAttribute('src') || '';
        if (!preview.src || cur !== preview.src) return;
        preview.ready = true;
        pushPreviewNow();
        scrollPreview(preview.scrollSel);
      });
    }
    window.addEventListener('message', (e) => {
      if (e.origin !== window.location.origin) return;
      const frameEl = previewFrame();
      if (!frameEl || e.source !== frameEl.contentWindow) return;
      const msg = e.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'folio:preview-ready') {
        preview.ready = true;
        pushPreviewNow();
        scrollPreview(preview.scrollSel);
      }
    });
    const seg = $('.preview__seg');
    if (seg) {
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-device]');
        if (b) setPreviewDevice(b.dataset.device);
      });
    }
    const pToggle = $('#previewToggle');
    if (pToggle) pToggle.addEventListener('click', () => setPreviewOpen(!$('#previewPane').classList.contains('is-open')));
    const pClose = $('#previewClose');
    if (pClose) pClose.addEventListener('click', () => setPreviewOpen(false));
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const pane = $('#previewPane');
      if (pane && pane.classList.contains('is-open')) setPreviewOpen(false);
    });

    // 页面内容表单（首页 / 摄影页 / 项目 / 技能 / 关于 / 关注 / 联系与页脚 / 博客分类与设置）
    $$('.panel--form').forEach((panel) => {
      panel.addEventListener('input', onFormInput);
      panel.addEventListener('change', onFormChange);
      panel.addEventListener('click', onFormClick);
    });

    // 分类管理（附加在通用表单事件之上，字段用 data-cat-* 标记）
    const bpCats = $('#panel-blogcats');
    if (bpCats) {
      bpCats.addEventListener('input', onCatsInput);
      bpCats.addEventListener('change', onCatsChange);
      bpCats.addEventListener('click', onCatsClick);
    }

    // 文章列表
    const bpBlog = $('#panel-blog');
    if (bpBlog) {
      bpBlog.addEventListener('click', onBlogPanelClick);
      bpBlog.addEventListener('input', onBlogPanelInput);
    }

    // 文章编辑抽屉
    const pe = $('#postEditor');
    if (pe) {
      pe.addEventListener('input', onPostEditorInput);
      pe.addEventListener('change', onPostEditorChange);
      pe.addEventListener('click', onPostEditorClick);
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && postEditorOpen() && $('#editor').hidden) {
        e.preventDefault();
        closePostEditor(false);
      }
    });

    // 内容数据 → 项目作品：GitHub 一键同步工具栏
    const ghPanel = $('#panel-projectlist');
    if (ghPanel) {
      ghPanel.addEventListener('input', (e) => {
        if (e.target.id === 'ghUser') state.ui.github.user = e.target.value;
        else if (e.target.id === 'ghToken') state.ui.github.token = e.target.value;
      });
      ghPanel.addEventListener('change', (e) => {
        if (e.target.id === 'ghForks') state.ui.github.includeForks = e.target.checked;
        else if (e.target.id === 'ghOverwrite') state.ui.github.overwrite = e.target.checked;
      });
      ghPanel.addEventListener('click', (e) => {
        if (e.target.closest('#ghSyncBtn')) { syncGithub(); return; }
        if (e.target.closest('#ghClearToken')) { clearGithubToken(); return; }
      });
      ghPanel.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target && (e.target.id === 'ghUser' || e.target.id === 'ghToken')) {
          e.preventDefault();
          syncGithub();
        }
      });
    }

    // 图床设置面板（保存 / 测试连接；输入框里按 Enter 等同保存）
    const px = $('#panel-storage');
    if (px) {
      px.addEventListener('click', (e) => {
        if (e.target.closest('#pxSaveBtn')) { saveStorage(); return; }
        if (e.target.closest('#pxTestBtn')) { testStorage(); return; }
      });
      px.addEventListener('change', (e) => {
        if (e.target && e.target.id === 'pxDriver') { onStorageDriverChange(); return; }
      });
      px.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target && (e.target.id === 'pxBase' || e.target.id === 'pxToken' || e.target.id === 'pxField' || e.target.id === 'pxUrlPath')) {
          e.preventDefault();
          saveStorage();
        }
      });
    }

    // 更新面板（点选 / 按钮 / 上传进度）
    const up = $('#panel-update');
    if (up) {
      up.addEventListener('click', (e) => {
        if (e.target.closest('#updateDrop')) {
          const inp = $('#updateZip');
          if (inp && !state.updating) inp.click();
          return;
        }
        if (e.target.closest('#updateStart')) { startUpdate(); return; }
        if (e.target.closest('#updateClear')) { clearUpdateFile(); return; }
        if (e.target.closest('#updateReload')) {
          if (isDirty() && !window.confirm('还有未保存的内容更改，刷新会丢失。确定刷新？')) return;
          window.location.reload();
        }
      });
      up.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'updateDrop') {
          e.preventDefault();
          const inp = $('#updateZip');
          if (inp && !state.updating) inp.click();
        }
      });
      up.addEventListener('change', (e) => {
        if (e.target.id === 'updateZip') {
          const f = e.target.files && e.target.files[0];
          e.target.value = '';
          if (f) setUpdateFile(f);
        }
      });
    }

    // 拖拽更新包：在后台任意位置拖入 .zip 都可以，松开后跳到「更新」栏目并选中文件
    let dragDepth = 0;
    const dragHasFiles = (e) => !!e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0;
    const dragReset = () => {
      dragDepth = 0;
      const ov = $('#updateOverlay');
      if (ov) ov.hidden = true;
      const d = $('#updateDrop');
      if (d) d.classList.remove('is-drag');
    };
    document.addEventListener('dragenter', (e) => {
      if (!dragHasFiles(e) || $('#appView').hidden) return;
      e.preventDefault();
      dragDepth++;
      const ov = $('#updateOverlay');
      if (ov) ov.hidden = false;
      const d = $('#updateDrop');
      if (d) d.classList.add('is-drag');
    });
    document.addEventListener('dragover', (e) => {
      if (!dragHasFiles(e) || $('#appView').hidden) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    });
    document.addEventListener('dragleave', (e) => {
      if (!dragHasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        const ov = $('#updateOverlay');
        if (ov) ov.hidden = true;
        const d = $('#updateDrop');
        if (d) d.classList.remove('is-drag');
      }
    });
    document.addEventListener('drop', (e) => {
      if (!dragHasFiles(e) || $('#appView').hidden) return;
      e.preventDefault();
      dragReset();
      const f = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      setTab('update');
      setUpdateFile(f);
    });
    window.addEventListener('resize', () => { syncAppbarH(); });
    initPreviewResize();

    // 作品面板
    $('#panel-works').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.id === 'addWorkBtn') { openEditor(null); return; }
      const row = btn.closest('.wrow');
      if (!row) return;
      const i = Number(row.dataset.idx);
      const act = btn.dataset.act;
      const works = state.data.works;
      if (act === 'up' && i > 0) {
        [works[i - 1], works[i]] = [works[i], works[i - 1]];
        renderAll();
      } else if (act === 'down' && i < works.length - 1) {
        [works[i + 1], works[i]] = [works[i], works[i + 1]];
        renderAll();
      } else if (act === 'edit') {
        if (works[i]) openEditor(works[i]);
      } else if (act === 'delete') {
        deleteWork(i);
        return;
      } else {
        return;
      }
      updateSavebar();
    });

    // 取景框面板
    $('#panel-viewfinder').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const vf = state.data.viewfinder;
      if (btn.id === 'addVfBtn') {
        const pick = state.data.works.find((w) => vf.indexOf(w.slug) < 0);
        if (pick && vf.length < 5) {
          vf.push(pick.slug);
          renderViewfinderPanel();
          markDirty();
        }
        return;
      }
      const row = btn.closest('.vf-row');
      if (!row) return;
      const i = Number(row.dataset.idx);
      const act = btn.dataset.act;
      if (act === 'up' && i > 0) {
        [vf[i - 1], vf[i]] = [vf[i], vf[i - 1]];
      } else if (act === 'down' && i < vf.length - 1) {
        [vf[i + 1], vf[i]] = [vf[i], vf[i + 1]];
      } else if (act === 'remove') {
        vf.splice(i, 1);
      } else {
        return;
      }
      renderViewfinderPanel();
      markDirty();
    });
    $('#panel-viewfinder').addEventListener('change', (e) => {
      const sel = e.target.closest('select[data-vf-select]');
      if (!sel) return;
      const row = sel.closest('.vf-row');
      if (!row) return;
      state.data.viewfinder[Number(row.dataset.idx)] = sel.value;
      markDirty();
    });

    // 专题面板
    const jp = $('#panel-journey');
    jp.addEventListener('input', onJourneyInput);
    jp.addEventListener('change', onJourneyChange);
    jp.addEventListener('click', onJourneyClick);

    // 编辑抽屉
    $$('#editor [data-editor-close]').forEach((el) => el.addEventListener('click', () => closeEditor(false)));
    $('#fileInput').addEventListener('change', onFilePicked);
    $('#fRatio').addEventListener('change', () => {
      if (ed.sourceImg) {
        buildImages().catch(() => editorError('重新裁切卡片图失败，请重新选择照片。'));
      }
    });
    $('#workSaveBtn').addEventListener('click', saveWork);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#editor').hidden) {
        e.preventDefault();
        closeEditor(false);
      }
    });

    window.addEventListener('beforeunload', (e) => {
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  async function init() {
    initTheme();
    bind();
    try {
      const s = await api('session');
      if (!s.installed) {
        window.location.href = 'install.php';
        return;
      }
      state.version = s.version || '';
      state.limits = { uploadMax: s.uploadMax || '', postMax: s.postMax || '' };
      if (s.authed) {
        state.csrf = s.csrf || '';
        await enterApp();
        return;
      }
      showLogin();
    } catch (err) {
      showLogin();
      setLoginError(err.message);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
