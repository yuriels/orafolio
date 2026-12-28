/* ==========================================================================
   LINYAO · 林爻 —— 个人站 × 旅行摄影集（合并版）
   原生 JS，无第三方依赖。
   - 页面文案与列表优先读取 data/site.json（由后台 admin/ 写入）；
     读取失败（离线、file:// 打开或尚未部署后台）时使用下方内置的 DEFAULT_DATA。
   - 修改内容推荐用后台：/admin/ ；直接改 site.json 也可以。
   - 文案约定：**文字** 表示高亮（mark / b / accent，取决于元素上的 data-rich）；
     换行符表示分行；[文字](链接) 表示链接。全部先转义再替换，不解析原始 HTML。
   ========================================================================== */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad2 = (n) => String(n).padStart(2, '0');
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const clampNum = (n, min, max, fallback) => {
    const v = Number(n);
    if (!Number.isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, v));
  };
  const root = document.documentElement;
  // 是否被后台 iframe 嵌入（实时预览）；在脚本最前面求值，聚合动效 / 到达页幕布都要避开预览
  const PREVIEW_EMBED = (() => {
    try {
      return !!(window.parent && window.parent !== window);
    } catch (err) {
      return false;
    }
  })();
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const isReduce = () => (motionQuery ? motionQuery.matches : reduceMotion);
  const getPath = (obj, path) => String(path || '').split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

  /* ------------------------------------------------------------------------
     常量
     ------------------------------------------------------------------------ */
  const CATS = {
    landscape: '风景',
    architecture: '建筑',
    city: '城市',
    daily: '日常',
  };
  const CATS_EN = {
    landscape: 'LANDSCAPE',
    architecture: 'ARCHITECTURE',
    city: 'CITY',
    daily: 'DAILY',
  };
  const CAT_ORDER = ['all', 'landscape', 'architecture', 'city', 'daily'];
  const SIZES = ['w3', 'w4', 'w5', 'w6', 'w7', 'w8'];
  const RATIOS = ['r32', 'r43', 'r34', 'r45', 'r11', 'r169'];
  const JOURNEY_RATIOS = ['3 / 2', '4 / 3', '3 / 4', '4 / 5', '1 / 1', '16 / 9'];

  const img = (slug, kind) => `assets/images/frames/${slug}-${kind}.webp`;

  /* ------------------------------------------------------------------------
     内置默认数据（= 初始的 data/site.json，由 _research/make-seed.mjs 同步生成）
     ------------------------------------------------------------------------ */
  /* DEFAULT_DATA:START */
  const DEFAULT_DATA = {
    "works": [
      {
        "slug": "above-clouds",
        "zh": "晨雾山脊",
        "en": "Misty Ridge",
        "cat": "landscape",
        "place": "北岭",
        "spot": "望星台",
        "year": "2025",
        "exif": [
          "35mm",
          "f/8",
          "1/250s",
          "ISO 100"
        ],
        "size": "w8",
        "ratio": "r32",
        "offset": false,
        "cw": 1400,
        "ch": 933,
        "alt": "清晨薄雾缠绕的山脊与远处山峰",
        "desc": "天刚亮就爬上观景台，雾从谷底缓慢升起来，几分钟后整片山脊都露了出来。"
      },
      {
        "slug": "distant-hills",
        "zh": "层峦",
        "en": "Layered Hills",
        "cat": "landscape",
        "place": "南屿",
        "spot": "溪口",
        "year": "2025",
        "exif": [
          "50mm",
          "f/5.6",
          "1/500s",
          "ISO 100"
        ],
        "size": "w4",
        "ratio": "r34",
        "offset": true,
        "cw": 980,
        "ch": 1307,
        "alt": "层层叠叠的青色山峦与山脚田野",
        "desc": "午后站在田埂上远望，山的颜色一层比一层浅，像用淡墨慢慢晕开的。"
      },
      {
        "slug": "lake-heart",
        "zh": "静湖",
        "en": "Still Lake",
        "cat": "landscape",
        "place": "西原",
        "spot": "月牙湖",
        "year": "2024",
        "exif": [
          "24mm",
          "f/9",
          "1/125s",
          "ISO 100"
        ],
        "size": "w5",
        "ratio": "r43",
        "offset": false,
        "cw": 1300,
        "ch": 975,
        "alt": "平静湖面上的小船与环湖树林",
        "desc": "湖面几乎没有风，小船划过时只留下一道慢慢散开的水痕。"
      },
      {
        "slug": "first-light",
        "zh": "峰顶微光",
        "en": "First Glow",
        "cat": "landscape",
        "place": "高原",
        "spot": "雪岭",
        "year": "2024",
        "exif": [
          "70mm",
          "f/8",
          "1/160s",
          "ISO 100"
        ],
        "size": "w4",
        "ratio": "r43",
        "offset": true,
        "cw": 1300,
        "ch": 975,
        "alt": "朝阳染成金色的雪山峰顶",
        "desc": "在寒风里等了半个多小时，第一束阳光只照亮了山顶一小会儿。"
      },
      {
        "slug": "coastline",
        "zh": "潮间带",
        "en": "Tide Line",
        "cat": "landscape",
        "place": "东岸",
        "spot": "白石滩",
        "year": "2025",
        "exif": [
          "28mm",
          "f/11",
          "1/60s",
          "ISO 64"
        ],
        "size": "w3",
        "ratio": "r34",
        "offset": false,
        "cw": 980,
        "ch": 1307,
        "alt": "退潮后的礁石与拍岸浪花",
        "desc": "退潮后露出的礁石上还挂着水珠，浪一下一下拍过来，声音很规律。"
      },
      {
        "slug": "among-mountains",
        "zh": "山谷小屋",
        "en": "Valley Cabin",
        "cat": "landscape",
        "place": "北境",
        "spot": "青松谷",
        "year": "2024",
        "exif": [
          "35mm",
          "f/8",
          "1/320s",
          "ISO 100"
        ],
        "size": "w8",
        "ratio": "r32",
        "offset": false,
        "cw": 1400,
        "ch": 933,
        "alt": "山谷里的木屋与远处的雪山",
        "desc": "车沿着山谷慢慢开，窗外的木屋、草坡和雪山像幻灯片一样往后退。"
      },
      {
        "slug": "kyoto-dusk",
        "zh": "灯笼街",
        "en": "Lantern Lane",
        "cat": "architecture",
        "place": "东洲",
        "spot": "枫川",
        "year": "2025",
        "exif": [
          "50mm",
          "f/2.8",
          "1/125s",
          "ISO 400"
        ],
        "size": "w4",
        "ratio": "r34",
        "offset": true,
        "cw": 980,
        "ch": 1307,
        "alt": "黄昏中亮起灯笼的老街与木屋",
        "desc": "天色刚暗，屋檐下的灯笼一盏盏亮起来，石板路上的人影被拉得很长。"
      },
      {
        "slug": "colosseum",
        "zh": "石拱之间",
        "en": "Between Arches",
        "cat": "architecture",
        "place": "南陆",
        "spot": "石城",
        "year": "2024",
        "exif": [
          "24mm",
          "f/7.1",
          "1/250s",
          "ISO 100"
        ],
        "size": "w5",
        "ratio": "r43",
        "offset": false,
        "cw": 1300,
        "ch": 975,
        "alt": "阳光穿过古老石拱的斑驳光影",
        "desc": "下午的阳光从拱门斜射进来，把灰白的石头切成一格一格的明暗。"
      },
      {
        "slug": "rialto",
        "zh": "水巷",
        "en": "Canal Lanes",
        "cat": "architecture",
        "place": "南陆",
        "spot": "水巷城",
        "year": "2024",
        "exif": [
          "35mm",
          "f/5.6",
          "1/200s",
          "ISO 200"
        ],
        "size": "w4",
        "ratio": "r11",
        "offset": true,
        "cw": 1100,
        "ch": 1100,
        "alt": "运河上的小船与两岸老房子的倒影",
        "desc": "桥上看下去，船和房子一起倒映在水里，偶尔被风吹皱又恢复原样。"
      },
      {
        "slug": "white-blue",
        "zh": "蓝顶小屋",
        "en": "Blue Domes",
        "cat": "architecture",
        "place": "爱蓝",
        "spot": "白石岛",
        "year": "2025",
        "exif": [
          "50mm",
          "f/8",
          "1/400s",
          "ISO 100"
        ],
        "size": "w3",
        "ratio": "r34",
        "offset": false,
        "cw": 980,
        "ch": 1307,
        "alt": "白墙蓝顶的房子与远处的大海",
        "desc": "白墙、蓝顶、蓝海，颜色干净得像刚洗过一样。台阶一路往下，通向海边。"
      },
      {
        "slug": "angles",
        "zh": "玻璃幕墙",
        "en": "Glass Lines",
        "cat": "architecture",
        "place": "中陆",
        "spot": "折城",
        "year": "2025",
        "exif": [
          "24mm",
          "f/8",
          "1/500s",
          "ISO 100"
        ],
        "size": "w8",
        "ratio": "r169",
        "offset": false,
        "cw": 1400,
        "ch": 788,
        "alt": "现代建筑玻璃与钢结构的几何线条",
        "desc": "抬头看见玻璃幕墙把天空切成好几个三角形，云从里面慢慢飘过去。"
      },
      {
        "slug": "london-dusk",
        "zh": "河畔暮色",
        "en": "Riverside Dusk",
        "cat": "city",
        "place": "雾岛",
        "spot": "钟城",
        "year": "2025",
        "exif": [
          "35mm",
          "f/4",
          "1/125s",
          "ISO 400"
        ],
        "size": "w4",
        "ratio": "r43",
        "offset": true,
        "cw": 1300,
        "ch": 975,
        "alt": "黄昏时分的河畔城市天际线",
        "desc": "河边天色从橘色转成深蓝只花了十分钟，桥上的灯刚刚亮起。"
      },
      {
        "slug": "skyline",
        "zh": "高楼之间",
        "en": "High Rise",
        "cat": "city",
        "place": "西洲",
        "spot": "云港",
        "year": "2024",
        "exif": [
          "70mm",
          "f/8",
          "1/250s",
          "ISO 200"
        ],
        "size": "w5",
        "ratio": "r43",
        "offset": false,
        "cw": 1300,
        "ch": 975,
        "alt": "隔水相望的城市高楼群",
        "desc": "从对岸看过去，楼一栋挨着一栋，天黑之后每一扇窗都像一个小故事。"
      },
      {
        "slug": "seine-evening",
        "zh": "石桥晚风",
        "en": "Bridge Evening",
        "cat": "city",
        "place": "长河",
        "spot": "花城",
        "year": "2024",
        "exif": [
          "50mm",
          "f/5.6",
          "1/160s",
          "ISO 200"
        ],
        "size": "w4",
        "ratio": "r43",
        "offset": true,
        "cw": 1300,
        "ch": 975,
        "alt": "傍晚河畔的老建筑与石桥",
        "desc": "坐在河堤上吹了会儿风，桥上的行人来来往往，河水一点也不着急。"
      },
      {
        "slug": "from-above",
        "zh": "红瓦之上",
        "en": "Over Red Roofs",
        "cat": "city",
        "place": "南陆",
        "spot": "红瓦城",
        "year": "2024",
        "exif": [
          "24mm",
          "f/9",
          "1/320s",
          "ISO 100"
        ],
        "size": "w3",
        "ratio": "r34",
        "offset": false,
        "cw": 980,
        "ch": 1307,
        "alt": "从高处俯瞰的红瓦老城屋顶",
        "desc": "爬到高处的钟楼往下看，红屋顶一直铺到山脚，颜色被夕阳晒得发亮。"
      },
      {
        "slug": "two-cups",
        "zh": "下午的咖啡",
        "en": "Two Cups",
        "cat": "daily",
        "place": "南屿",
        "spot": "晴川",
        "year": "2025",
        "exif": [
          "35mm",
          "f/2.8",
          "1/200s",
          "ISO 200"
        ],
        "size": "w4",
        "ratio": "r11",
        "offset": false,
        "cw": 1100,
        "ch": 1100,
        "alt": "阳光下木桌上的两杯咖啡",
        "desc": "路边小店的两杯咖啡，桌沿被下午的太阳晒得暖暖的，坐在那儿发了很久的呆。"
      },
      {
        "slug": "lemons",
        "zh": "窗台的柠檬",
        "en": "Lemon Light",
        "cat": "daily",
        "place": "东岸",
        "spot": "芳洲",
        "year": "2025",
        "exif": [
          "50mm",
          "f/4",
          "1/500s",
          "ISO 100"
        ],
        "size": "w4",
        "ratio": "r45",
        "offset": true,
        "cw": 1040,
        "ch": 1300,
        "alt": "阳光下的柠檬与玻璃盘",
        "desc": "窗台上摆着刚买的柠檬，阳光透过来，连果皮的纹理都看得很清楚。"
      },
      {
        "slug": "backstreet",
        "zh": "小巷傍晚",
        "en": "Alley Dusk",
        "cat": "daily",
        "place": "东洲",
        "spot": "浪花町",
        "year": "2025",
        "exif": [
          "35mm",
          "f/2.8",
          "1/80s",
          "ISO 800"
        ],
        "size": "w4",
        "ratio": "r34",
        "offset": false,
        "cw": 980,
        "ch": 1307,
        "alt": "窄巷里的招牌、电线与下班的人",
        "desc": "拐进一条小巷，头顶的电线和招牌把天空切成细长的一条，有人正拎着包往家走。"
      },
      {
        "slug": "camp-night",
        "zh": "湖边露营",
        "en": "Lakeside Night",
        "cat": "daily",
        "place": "南屿",
        "spot": "镜月湖",
        "year": "2024",
        "exif": [
          "24mm",
          "f/2.8",
          "4s",
          "ISO 1600"
        ],
        "size": "w5",
        "ratio": "r43",
        "offset": true,
        "cw": 1300,
        "ch": 975,
        "alt": "湖畔亮着灯的帐篷与星空",
        "desc": "帐篷搭好时天已经全黑，抬头能看到很多星星。炉子上的水开了，今晚就睡这儿。"
      },
      {
        "slug": "together",
        "zh": "海边的下午",
        "en": "By the Sea",
        "cat": "daily",
        "place": "东岸",
        "spot": "望潮",
        "year": "2025",
        "exif": [
          "50mm",
          "f/5.6",
          "1/500s",
          "ISO 100"
        ],
        "size": "w7",
        "ratio": "r32",
        "offset": false,
        "cw": 1400,
        "ch": 933,
        "alt": "海边并肩坐着的人与远处的海",
        "desc": "海边有两个人并肩坐着看了很久的海，没有回头，我也没去打扰。"
      }
    ],
    "viewfinder": [
      "above-clouds",
      "lemons",
      "lake-heart",
      "kyoto-dusk",
      "coastline"
    ],
    "journey": {
      "enabled": true,
      "metaLeft": "JOURNEY / 专题 01",
      "metaRight": "NORTHBOUND · 5 FRAMES · 1,860 KM",
      "kicker": "专题 / JOURNEY 01",
      "titleLine1": "向北开，",
      "titleLine2": "直到看见星河。",
      "accent": "星河",
      "en": "HEAD NORTH, UNTIL THE STARS SHOW UP.",
      "desc": "五天，一千八百多公里。从城市出发，沿着公路一路向北，穿过草原和戈壁，夜里在湖边露营看星星。没拍什么了不起的照片，只记下了路上遇见的光。",
      "route": {
        "capLeft": "R-03 / R-07 · 海拔 300 — 2,400 m",
        "capRight": "1,860 KM",
        "stops": [
          {
            "name": "起点城",
            "x": 12,
            "y": 64
          },
          {
            "name": "风车镇",
            "x": 82,
            "y": 50
          },
          {
            "name": "镜月湖",
            "x": 148,
            "y": 32
          },
          {
            "name": "白桦林",
            "x": 218,
            "y": 42
          },
          {
            "name": "北望台",
            "x": 308,
            "y": 14
          }
        ]
      },
      "specs": [
        {
          "k": "路线",
          "v": "起点城 → 风车镇 → 镜月湖 → 白桦林 → 北望台"
        },
        {
          "k": "里程",
          "v": "1,860 km"
        },
        {
          "k": "时间",
          "v": "5 天 · 夏季"
        },
        {
          "k": "画面",
          "v": "5 帧 · 自然光"
        }
      ],
      "frames": [
        {
          "slug": "above-clouds",
          "w": 520,
          "r": "3 / 2",
          "drop": false
        },
        {
          "slug": "distant-hills",
          "w": 340,
          "r": "4 / 5",
          "drop": true
        },
        {
          "slug": "lake-heart",
          "w": 460,
          "r": "4 / 3",
          "drop": false
        },
        {
          "slug": "first-light",
          "w": 340,
          "r": "4 / 5",
          "drop": true
        },
        {
          "slug": "camp-night",
          "w": 480,
          "r": "3 / 2",
          "drop": false
        }
      ],
      "moreText": "在作品选辑里看全部风景照片",
      "moreFilter": "landscape"
    },
    "site": {
      "brandWord": "LINYAO",
      "brandCn": "林爻",
      "brandTagline": "在代码与镜头之间闲逛",
      "footerAbout": "林爻的个人站：写点小工具，拍点照片，记点笔记。欢迎随便逛逛。",
      "copyright": "LINYAO · 林爻　保留所有权利",
      "beian": [
        {
          "text": "京ICP备00000000号-1",
          "href": "https://beian.miit.gov.cn/",
          "icon": "icp"
        },
        {
          "text": "京公网安备00000000000000号",
          "href": "https://beian.mps.gov.cn/#/query/webSearch?code=00000000000000",
          "icon": "police"
        },
        {
          "text": "互联网违法和不良信息举报渠道：report@example.com",
          "href": "https://cyberpolice.mps.gov.cn/#/",
          "icon": ""
        }
      ],
      "footerProjects": [
        {
          "label": "墨格 Inkgrid",
          "href": "https://github.com/linyao-example/inkgrid"
        },
        {
          "label": "潮汐 Tidebox",
          "href": "https://github.com/linyao-example/tidebox"
        },
        {
          "label": "印签 Sigil",
          "href": "https://github.com/linyao-example/sigil"
        },
        {
          "label": "驿传 Relay",
          "href": "https://github.com/linyao-example/relay"
        },
        {
          "label": "炉边 Stove",
          "href": "https://github.com/linyao-example/stove"
        },
        {
          "label": "拾光 Pixmix",
          "href": "https://github.com/linyao-example/pixmix"
        },
        {
          "label": "行迹相册",
          "href": "photo.html"
        }
      ],
      "footerElsewhere": [
        {
          "label": "GitHub",
          "href": "https://github.com/linyao-example"
        },
        {
          "label": "博客 · blog.example.com",
          "href": "https://blog.example.com"
        },
        {
          "label": "扫码加好友",
          "href": "qrcode.html"
        },
        {
          "label": "hello@example.com",
          "href": "mailto:hello@example.com"
        }
      ]
    },
    "home": {
      "hero": {
        "descriptor": "林爻（Lin Yao）· 在代码与镜头之间闲逛",
        "title1": "把好奇心，",
        "title2": "做成小东西",
        "en": "LIN YAO — **CURIOUS BY DEFAULT** · CODE / VISUAL / PHOTO",
        "lead": "我是林爻。白天写代码、画界面，傍晚背着相机在街上乱走。这里放着我做过的小工具、读过的书，还有路上按下的快门。",
        "btn1": {
          "label": "翻翻作品集",
          "href": "works.html"
        },
        "btn2": {
          "label": "打声招呼",
          "href": "contact.html"
        },
        "field": {
          "kicker": "MODE / 状态",
          "meterLabel": "电量 / ENERGY",
          "stateStand": "满格",
          "stateMoving": "正在放电…",
          "stateLie": "省电模式",
          "btnStand": "切到省电",
          "btnLie": "充满电",
          "hint": "点按钮或画面切换"
        },
        "domains": [
          {
            "title": "代码",
            "text": "把想法做成能运行的小工具"
          },
          {
            "title": "视觉",
            "text": "把界面排得舒服、干净"
          },
          {
            "title": "摄影",
            "text": "记录街角与路上的光"
          }
        ]
      },
      "marqueeEnabled": true,
      "marquee": [
        {
          "text": "新项目 **拾光 Pixmix** 已上线",
          "outline": false
        },
        {
          "text": "欢迎来公众号 **【示例笔记】** 坐坐",
          "outline": false
        },
        {
          "text": "把好奇心，做成小东西",
          "outline": true
        },
        {
          "text": "**Code** · **Visual** · **Photo**",
          "outline": false
        }
      ],
      "aggregateEnabled": false,
      "aggregate": {
        "kicker": "聚合",
        "kickerEn": "INDEX · ONE SCREEN",
        "title": "序章，\n由此**开启**。",
        "intro": "这一屏是整站的目录：关于、作品、相册、笔记、技能和联系方式各占一张卡片，点哪张就打开哪页。"
      },
      "about": {
        "kicker": "关于我",
        "kickerEn": "ABOUT",
        "title": "白天写程序，\n傍晚**按快门**。",
        "intro": "你好，我是林爻。喜欢把想法做成能点开的小东西，也喜欢在街上慢慢走、随手拍照。",
        "portraitTag": "FIG. 01 — LIN YAO",
        "portraitAlt": "林爻的头像占位图：深蓝底上的几何人像剪影（示例图片）",
        "portraitCapL": "林爻 / LINYAO",
        "portraitCapR": "CURIOUS BY DEFAULT",
        "bodyTitle": "保持好奇，**慢慢打磨**。",
        "paragraphs": [
          "本科在示例大学读数字媒体技术，现在在示例市做前端与视觉。上班写页面，下班写点自己的小工具，周末背着相机去没走过的街区转一圈。",
          "做东西比较看重手感和细节：能用、好看、不打扰人。这个站点就是慢慢攒起来的作品与笔记，想到什么就往上添一点。"
        ],
        "facts": [
          {
            "k": "名字",
            "v": "林爻（Lin Yao）"
          },
          {
            "k": "年龄",
            "v": "24 岁"
          },
          {
            "k": "方向",
            "v": "前端 · 视觉 · 摄影"
          },
          {
            "k": "坐标",
            "v": "示例市"
          },
          {
            "k": "邮箱",
            "v": "[hello@example.com](mailto:hello@example.com)"
          }
        ],
        "linkLabel": "看看完整介绍",
        "linkHref": "about.html"
      },
      "photo": {
        "kicker": "摄影",
        "kickerEn": "PHOTOGRAPHY",
        "title": "快门按下，\n**世界安静**。",
        "intro": "相册里收了 20 张照片：有山野和城市，也有桌上的小东西。另外整理了一个叫「向北的公路」的专题。",
        "btn1": {
          "label": "打开相册",
          "href": "photo.html"
        },
        "btn2": {
          "label": "查看专题「向北的公路」",
          "href": "photo.html#journey"
        }
      },
      "work": {
        "kicker": "精选作品",
        "kickerEn": "SELECTED WORKS",
        "title": "最近在做的，\n**几件小东西**。",
        "intro": "几个自己维护的小项目：笔记整理、稍后读、登录网关和发布分发，另外还有菜谱、图片处理与一本在线相册。源码都放在 GitHub，欢迎点开看看。",
        "moreLabel": "全部项目",
        "moreHref": "works.html"
      },
      "skills": {
        "kicker": "技能",
        "kickerEn": "SKILLS",
        "title": "四块拼图，\n**各学了一点**。",
        "intro": "摄影、设计、工程和编程，都是平时会碰的东西。算不上精通，但一直在练。",
        "moreLabel": "看看技能与工具",
        "moreHref": "service.html"
      },
      "blog": {
        "kicker": "博客",
        "kickerEn": "JOURNAL",
        "title": "想到就写，\n**写完就发**。",
        "intro": "关于代码、照片、书和歌的随手记录，没有固定更新频率。",
        "moreLabel": "全部文章",
        "moreHref": "blog.html"
      },
      "follow": {
        "kicker": "关注我",
        "kickerEn": "ELSEWHERE",
        "title": "换个地方，\n**接着聊**。",
        "lead": "公众号【示例笔记】、GitHub、B 站、微博……平时潜水居多，偶尔冒个泡。",
        "pills": [
          {
            "label": "GitHub",
            "href": "https://github.com/linyao-example",
            "external": true
          },
          {
            "label": "博客",
            "href": "blog.html",
            "external": false
          },
          {
            "label": "Bilibili",
            "href": "https://www.bilibili.com",
            "external": true
          },
          {
            "label": "微博",
            "href": "https://weibo.com",
            "external": true
          },
          {
            "label": "知乎",
            "href": "https://zhihu.com",
            "external": true
          },
          {
            "label": "全部平台 →",
            "href": "followme.html",
            "external": false
          }
        ],
        "qrs": [
          {
            "img": "assets/images/qr-wechat-placeholder.png",
            "w": 756,
            "h": 760,
            "alt": "微信二维码占位图（示例）",
            "label": "微信",
            "small": "WECHAT",
            "href": "qrcode.html"
          },
          {
            "img": "assets/images/qr-qq-placeholder.png",
            "w": 860,
            "h": 860,
            "alt": "QQ 二维码占位图（示例）",
            "label": "QQ",
            "small": "QQ",
            "href": "qrcode.html"
          }
        ],
        "ghKicker": "GITHUB · @LINYAO",
        "ghTitle": "代码和笔记，**都放在这里**。",
        "ghHref": "https://github.com/linyao-example?tab=repositories"
      },
      "contact": {
        "kicker": "联系我",
        "kickerEn": "CONTACT",
        "title": "有话想说？\n**写信给我**。",
        "lead": "合作、交流、约拍，或者只是路过打个招呼，发邮件或留言都行，看到后会回复。",
        "emails": [
          "hello@example.com",
          "linyao@example.com"
        ],
        "mini": [
          {
            "label": "写留言 / 联系页",
            "href": "contact.html"
          },
          {
            "label": "GitHub",
            "href": "https://github.com/linyao-example",
            "external": true
          },
          {
            "label": "微信 / QQ 二维码",
            "href": "qrcode.html"
          }
        ],
        "panelHead": "INFO / 联系信息",
        "panelTitle": "通常**在线**，欢迎来信。",
        "panelFacts": [
          {
            "k": "邮箱",
            "v": "hello@example.comlinyao@example.com"
          },
          {
            "k": "电话",
            "v": "暂无"
          },
          {
            "k": "地址",
            "v": "暂无"
          },
          {
            "k": "回复",
            "v": "看到就会回，慢一点请见谅"
          }
        ],
        "panelBtn": "去留言板写一句"
      }
    },
    "projects": [
      {
        "id": "inkgrid",
        "name": "墨格",
        "em": "INKGRID",
        "tag": "NOTES · 本地优先",
        "cat": "效率工具",
        "tech": "TypeScript · Electron",
        "tagline": "把零散笔记整理成双向链接知识库的桌面应用。",
        "text": "一款本地优先的 Markdown 笔记工具：文件直接保存在自己的文件夹里，不依赖云端账号。支持双向链接、标签、全文搜索与图谱视图，编辑区采用实时预览，可导出为静态站点或 PDF。数据是纯文本，随时可以用 Git 做版本管理。",
        "specs": [
          {
            "k": "类型",
            "v": "桌面笔记 · 双向链接 · 本地存储"
          },
          {
            "k": "技术",
            "v": "TypeScript · Electron · SQLite 索引"
          },
          {
            "k": "版本",
            "v": "v0.9.3"
          },
          {
            "k": "入口",
            "v": "[github.com/linyao-example/inkgrid](https://github.com/linyao-example/inkgrid)"
          }
        ],
        "linkLabel": "在 GitHub 查看 墨格",
        "linkHref": "https://github.com/linyao-example/inkgrid",
        "img": "assets/images/proj-inkgrid.webp",
        "imgAlt": "墨格 Inkgrid 界面占位图（示例图片）",
        "imgW": 1440,
        "imgH": 900,
        "stage": "ink",
        "contain": false,
        "barName": "墨格 Inkgrid",
        "barText": "Markdown 笔记与知识库",
        "barRight": "github.com/linyao-example/inkgrid",
        "home": true
      },
      {
        "id": "tidebox",
        "name": "潮汐",
        "em": "TIDEBOX",
        "tag": "READ LATER · 稍后读",
        "cat": "自托管工具",
        "tech": "PHP · SQLite",
        "tagline": "自托管的稍后读与网页归档服务，保存文章正文和离线快照。",
        "text": "把看到一半的文章、帖子与链接丢进来，服务端会抓取正文、去掉广告和脚本，保存一份干净的阅读视图与离线快照。支持标签、全文搜索、阅读进度、导出 Markdown，以及通过书签脚本或分享快速收藏。附带网页安装向导与深浅色主题。",
        "specs": [
          {
            "k": "类型",
            "v": "稍后读 · 网页归档 · 全文搜索"
          },
          {
            "k": "技术",
            "v": "PHP 8.1+ · SQLite · 无构建步骤"
          },
          {
            "k": "版本",
            "v": "v1.2.0"
          },
          {
            "k": "入口",
            "v": "[github.com/linyao-example/tidebox](https://github.com/linyao-example/tidebox)"
          }
        ],
        "linkLabel": "在 GitHub 查看 潮汐",
        "linkHref": "https://github.com/linyao-example/tidebox",
        "img": "assets/images/proj-tidebox.webp",
        "imgAlt": "潮汐 Tidebox 界面占位图（示例图片）",
        "imgW": 1440,
        "imgH": 900,
        "stage": "ice",
        "contain": false,
        "barName": "潮汐 Tidebox",
        "barText": "稍后读与网页归档",
        "barRight": "github.com/linyao-example/tidebox",
        "home": true
      },
      {
        "id": "sigil",
        "name": "印签",
        "em": "SIGIL",
        "tag": "SSO · OIDC",
        "cat": "身份认证",
        "tech": "Go · OIDC / OAuth 2.0",
        "tagline": "轻量的单点登录网关，让几个自建服务共用一个账号。",
        "text": "用 Go 写的小型身份网关：实现授权码流程、OIDC Discovery、JWKS、ID Token 校验、令牌刷新与注销，内置用户管理、分组与按应用的访问控制。单个二进制文件即可运行，配置和数据放在本地 SQLite，适合把家里或团队内部的几个小服务接进同一套登录。",
        "specs": [
          {
            "k": "类型",
            "v": "单点登录 · OIDC / OAuth 2.0 · 分组授权"
          },
          {
            "k": "技术",
            "v": "Go 1.22 · SQLite · 单二进制"
          },
          {
            "k": "版本",
            "v": "v0.8.1"
          },
          {
            "k": "入口",
            "v": "[github.com/linyao-example/sigil](https://github.com/linyao-example/sigil)"
          }
        ],
        "linkLabel": "在 GitHub 查看 印签",
        "linkHref": "https://github.com/linyao-example/sigil",
        "img": "assets/images/proj-sigil.webp",
        "imgAlt": "印签 Sigil 界面占位图（示例图片）",
        "imgW": 1440,
        "imgH": 900,
        "stage": "sun",
        "contain": false,
        "barName": "印签 Sigil",
        "barText": "轻量单点登录网关",
        "barRight": "github.com/linyao-example/sigil",
        "home": true
      },
      {
        "id": "relay",
        "name": "驿传",
        "em": "RELAY",
        "tag": "RELEASE · 分发台",
        "cat": "基础设施",
        "tech": "Go · SQLite",
        "tagline": "把多个项目的发布包和更新说明汇总到一个自托管的分发台。",
        "text": "自托管的发布物分发服务：同步多个仓库的版本标签、更新日志与附件到本地，记录每个文件的大小和 SHA-256 校验值，支持 ETag 与 304 缓存协商。对外提供版本检查接口、下载镜像、校验文件与一个简洁的更新页，后台可以手动上传安装包并按渠道分类。",
        "specs": [
          {
            "k": "类型",
            "v": "发布分发 · 下载镜像 · 版本检查 API"
          },
          {
            "k": "技术",
            "v": "Go 1.22 · SQLite · 无外部依赖"
          },
          {
            "k": "版本",
            "v": "v1.0.4"
          },
          {
            "k": "入口",
            "v": "[github.com/linyao-example/relay](https://github.com/linyao-example/relay)"
          }
        ],
        "linkLabel": "在 GitHub 查看 驿传",
        "linkHref": "https://github.com/linyao-example/relay",
        "img": "assets/images/proj-relay.webp",
        "imgAlt": "驿传 Relay 界面占位图（示例图片）",
        "imgW": 1440,
        "imgH": 900,
        "stage": "violet",
        "contain": false,
        "barName": "驿传 Relay",
        "barText": "发布物分发与更新页",
        "barRight": "github.com/linyao-example/relay",
        "home": true
      },
      {
        "id": "stove",
        "name": "炉边",
        "em": "STOVE",
        "tag": "RECIPES · PWA",
        "cat": "生活工具",
        "tech": "JavaScript · PWA",
        "tagline": "离线可用的家庭菜谱与每周采购清单。",
        "text": "一个可以安装到桌面和手机主屏的小应用：记录家常菜的做法、份量与步骤，按人数自动换算用料，把一周想做的菜一键汇总成采购清单。支持离线使用、自定义分类和导入导出 JSON，所有数据只存在浏览器本地。",
        "specs": [
          {
            "k": "类型",
            "v": "菜谱记录 · 采购清单 · 离线应用"
          },
          {
            "k": "技术",
            "v": "原生 JavaScript · IndexedDB · Service Worker"
          },
          {
            "k": "许可",
            "v": "MIT · v1.1.0"
          },
          {
            "k": "入口",
            "v": "[github.com/linyao-example/stove](https://github.com/linyao-example/stove)"
          }
        ],
        "linkLabel": "在 GitHub 查看 炉边",
        "linkHref": "https://github.com/linyao-example/stove",
        "img": "assets/images/proj-stove.webp",
        "imgAlt": "炉边 Stove 界面占位图（示例图片）",
        "imgW": 1600,
        "imgH": 900,
        "stage": "coral",
        "contain": true,
        "barName": "炉边 Stove",
        "barText": "菜谱与采购清单",
        "barRight": "github.com/linyao-example/stove",
        "home": false
      },
      {
        "id": "pixmix",
        "name": "拾光",
        "em": "PIXMIX",
        "tag": "IMAGE · 浏览器工具",
        "cat": "开放工具",
        "tech": "WebAssembly · Canvas",
        "tagline": "在浏览器里批量压缩、裁剪和转换图片的小工具。",
        "text": "完全在浏览器本地运行的图片处理工具：批量压缩、调整尺寸、裁剪、旋转与格式转换（JPEG / PNG / WebP / AVIF），图片不会上传到任何服务器。支持拖拽文件夹、预设尺寸、质量滑块和批量改名，适合发文章或做网页前把图片处理到合适大小。",
        "specs": [
          {
            "k": "类型",
            "v": "图片压缩 · 格式转换 · 本地处理"
          },
          {
            "k": "技术",
            "v": "WebAssembly · Canvas · File API"
          },
          {
            "k": "许可",
            "v": "MIT · v2.0.2"
          },
          {
            "k": "入口",
            "v": "[github.com/linyao-example/pixmix](https://github.com/linyao-example/pixmix)"
          }
        ],
        "linkLabel": "在 GitHub 查看 拾光",
        "linkHref": "https://github.com/linyao-example/pixmix",
        "img": "assets/images/proj-pixmix.png",
        "imgAlt": "拾光 Pixmix 界面占位图（示例图片）",
        "imgW": 1080,
        "imgH": 1080,
        "stage": "ice",
        "contain": true,
        "barName": "拾光 Pixmix",
        "barText": "浏览器图片处理工具",
        "barRight": "github.com/linyao-example/pixmix",
        "home": false
      },
      {
        "id": "tracebook",
        "name": "行迹相册",
        "em": "TRACEBOOK",
        "tag": "GALLERY · 站内页面",
        "cat": "摄影",
        "tech": "站内页面 · 二十张照片",
        "tagline": "站内在线相册，收录 20 张照片。",
        "text": "这个站点的摄影页：按山野、建筑、城市与日常四类整理的照片，每张都有拍摄说明、地点与参数；另外还有一个叫「向北的公路」的远行专题。点开任意一张可以放大细看。",
        "specs": [
          {
            "k": "类型",
            "v": "在线相册 · 照片故事"
          },
          {
            "k": "内容",
            "v": "20 张 · 4 个主题 · 1 个专题"
          },
          {
            "k": "入口",
            "v": "[打开相册](photo.html)"
          }
        ],
        "linkLabel": "打开相册",
        "linkHref": "photo.html",
        "img": "assets/images/proj-tracebook.png",
        "imgAlt": "行迹相册页面占位图（示例图片）",
        "imgW": 1080,
        "imgH": 1265,
        "stage": "ice",
        "contain": false,
        "barName": "行迹 Tracebook",
        "barText": "站内摄影相册",
        "barRight": "photo.html",
        "home": false
      }
    ],
    "projectsPage": {
      "metaLeft": "LINYAO / WORKS",
      "metaRight": "SELECTED · 01 — 07",
      "kicker": "项目",
      "kickerEn": "WORKS",
      "title": "做出来的，\n都**摆在这**。",
      "intro": "六个开源小项目，再加一本在线相册。每个项目都写了说明和入口，点进去就能看到。",
      "ghKicker": "GITHUB · @LINYAO",
      "ghTitle": "其他折腾，**都在仓库里**。",
      "ghHref": "https://github.com/linyao-example?tab=repositories"
    },
    "skills": [
      {
        "key": "PHOTOGRAPHY",
        "name": "摄影",
        "en": "STREET · NATURAL LIGHT",
        "level": 78,
        "tone": "cyan",
        "note": "随身带一台相机，主要拍街头与山野。",
        "cardText": "习惯用自然光，出门常带 35mm 定焦；拍 RAW，回家只做基础的曝光与白平衡调整。",
        "tools": [
          {
            "name": "Capture One",
            "level": 76
          },
          {
            "name": "Photoshop",
            "level": 68
          }
        ]
      },
      {
        "key": "DESIGN",
        "name": "设计",
        "en": "FIGMA · TYPOGRAPHY",
        "level": 82,
        "tone": "violet",
        "note": "偏界面与排版，喜欢留白多一点。",
        "cardText": "做界面时先在纸上画线框，再用 Figma 和 Photoshop 出稿；排版常用 InDesign，比较在意字号、行距和对齐。",
        "tools": [
          {
            "name": "Figma",
            "level": 85
          },
          {
            "name": "Photoshop",
            "level": 78
          },
          {
            "name": "InDesign",
            "level": 70
          }
        ]
      },
      {
        "key": "ENGINEERING",
        "name": "技术",
        "en": "FRONTEND · DEPLOY",
        "level": 74,
        "tone": "sun",
        "note": "数字媒体技术专业，喜欢动手搭建和折腾服务器。",
        "cardText": "学过数字媒体技术，做过静态站、博客与小型后台；也喜欢拆装硬件，自己配置服务器和反向代理。",
        "tools": [
          {
            "name": "前端",
            "level": 78
          },
          {
            "name": "运维",
            "level": 64
          }
        ]
      },
      {
        "key": "CODE",
        "name": "编程",
        "en": "JAVASCRIPT · PHP · PYTHON",
        "level": 80,
        "tone": "coral",
        "note": "平时写 JavaScript、PHP 和一点 Python。",
        "cardText": "主要写 JavaScript 与 PHP，偶尔用 Python 处理图片和数据；做过几个开源小工具，也在补算法基础。",
        "tools": [
          {
            "name": "JavaScript",
            "level": 80
          },
          {
            "name": "PHP",
            "level": 72
          },
          {
            "name": "Python",
            "level": 64
          },
          {
            "name": "CSS",
            "level": 70
          }
        ]
      }
    ],
    "servicePage": {
      "metaLeft": "LINYAO / SKILLS",
      "metaRight": "PHOTOGRAPHY · DESIGN · ENGINEERING · CODE",
      "kicker": "技能",
      "kickerEn": "SKILLS",
      "title": "边做边学，\n**慢慢攒经验**。",
      "intro": "摄影、设计、工程与编程，都是日常会用到的手艺。下面的百分比只是给自己的参考，不是考试分数。",
      "ghKicker": "GITHUB · @LINYAO",
      "ghTitle": "学到的东西，**都做成了作品**。",
      "ghHref": "https://github.com/linyao-example?tab=repositories"
    },
    "stats": [
      {
        "value": 7,
        "pad": 2,
        "suffix": "+",
        "label": "开源项目",
        "en": "OPEN PROJECTS",
        "tone": ""
      },
      {
        "value": 30,
        "pad": 2,
        "suffix": "+",
        "label": "界面稿",
        "en": "UI SKETCHES",
        "tone": "cyan"
      },
      {
        "value": 20,
        "pad": 2,
        "suffix": "+",
        "label": "相册照片",
        "en": "PHOTOGRAPHS",
        "tone": "sun"
      }
    ],
    "social": [
      {
        "name": "新浪微博",
        "en": "WEIBO",
        "href": "https://weibo.com",
        "external": true
      },
      {
        "name": "微信",
        "en": "WECHAT · 扫码",
        "href": "qrcode.html",
        "external": false
      },
      {
        "name": "QQ",
        "en": "QQ · 扫码",
        "href": "qrcode.html",
        "external": false
      },
      {
        "name": "抖音",
        "en": "DOUYIN / TIKTOK",
        "href": "https://www.tiktok.com",
        "external": true
      },
      {
        "name": "知乎",
        "en": "ZHIHU",
        "href": "https://zhihu.com",
        "external": true
      },
      {
        "name": "哔哩哔哩",
        "en": "BILIBILI",
        "href": "https://www.bilibili.com",
        "external": true
      },
      {
        "name": "Gitee",
        "en": "GITEE",
        "href": "https://gitee.com",
        "external": true
      },
      {
        "name": "Twitter",
        "en": "TWITTER / X",
        "href": "https://twitter.com",
        "external": true
      },
      {
        "name": "GitHub",
        "en": "@LINYAO",
        "href": "https://github.com/linyao-example",
        "external": true
      },
      {
        "name": "Facebook",
        "en": "FACEBOOK",
        "href": "https://facebook.com",
        "external": true
      },
      {
        "name": "LinkedIn",
        "en": "LINKEDIN",
        "href": "https://linkedin.com",
        "external": true
      },
      {
        "name": "Instagram",
        "en": "INSTAGRAM",
        "href": "https://instagram.com",
        "external": true
      },
      {
        "name": "YouTube",
        "en": "YOUTUBE",
        "href": "https://youtube.com",
        "external": true
      },
      {
        "name": "Twitch",
        "en": "TWITCH",
        "href": "https://twitch.tv",
        "external": true
      }
    ],
    "followPage": {
      "metaLeft": "LINYAO / FOLLOW",
      "metaRight": "14 PLATFORMS · 公众号【示例笔记】",
      "kicker": "关注我",
      "kickerEn": "FOLLOW",
      "title": "这些地方，\n**都能找我**。",
      "intro": "平台不少，常驻的就那几个。写信可以发到 hello@example.com；日常碎碎念主要在公众号【示例笔记】。",
      "aboutTitle": "关于这个站，\n还有 **我**。",
      "aboutParas": [
        "你好，我是林爻，24 岁，白天写代码，晚上看闲书，周末带着相机出门。对新鲜的东西总是手痒，想自己动手试一试。",
        "这里记录做过的项目、拍下的照片，还有读书和听歌时冒出来的念头。更新随缘，但每篇都是认真写的。",
        "如果这里有哪篇让你觉得有意思，欢迎从下面任意入口找到我，或者直接 [写封邮件](mailto:hello@example.com)。"
      ],
      "headTitle": "常驻的平台",
      "headMeta": "14 PLATFORMS / 点击前往",
      "moreLabel": "扫码加微信或 QQ",
      "moreHref": "qrcode.html",
      "ghKicker": "GITHUB · @LINYAO",
      "ghTitle": "更新最勤的地方，**其实是这里**。",
      "ghHref": "https://github.com/linyao-example?tab=repositories"
    },
    "aboutPage": {
      "metaLeft": "LINYAO / ABOUT",
      "metaRight": "LIN YAO · 24 · DESIGN → CODE & PHOTO",
      "kicker": "关于我",
      "kickerEn": "ABOUT",
      "title": "你好，\n我是 **林爻**。",
      "intro": "在代码与镜头之间闲逛的人。喜欢做小工具，也喜欢记录路上的细节。",
      "img": "assets/images/me2.png",
      "imgAlt": "林爻的头像占位图：深蓝底上的几何人像剪影（示例图片）",
      "stageCapL": "LINYAO / 林爻",
      "stageCapR": "FIG. 02 — FULL",
      "name": "林爻",
      "nameEn": "LINYAO",
      "role": "CURIOUS BY DEFAULT · 24 岁 · 数字媒体技术",
      "texts": [
        "你好，我是林爻（Lin Yao），24 岁。白天写前端和界面，业余做点开源小工具，周末通常背着相机在街上晃。",
        "本科读的是**数字媒体技术**，课程里接触了设计、摄影和编程，后来就都留了下来。算不上哪一门的专家，但每一样都愿意一直练下去。",
        "很喜欢王维的一句诗：「**行到水穷处，坐看云起时**」。做东西和拍照大概也是这样，走到哪算哪，顺便看看风景。"
      ],
      "facts": [
        {
          "k": "名字",
          "v": "林爻（Lin Yao）"
        },
        {
          "k": "年龄",
          "v": "24 岁"
        },
        {
          "k": "学历",
          "v": "本科 · 数字媒体技术"
        },
        {
          "k": "现居",
          "v": "示例市"
        },
        {
          "k": "邮箱",
          "v": "[hello@example.com](mailto:hello@example.com)　/　[linyao@example.com](mailto:linyao@example.com)"
        },
        {
          "k": "博客",
          "v": "[blog.example.com](https://blog.example.com)"
        }
      ],
      "timeline": [
        {
          "title": "经历",
          "en": "EXPERIENCE",
          "rows": [
            {
              "date": "2023 — 2024",
              "title": "Studio Intern",
              "place": "示例工作室"
            },
            {
              "date": "2024 — 至今",
              "title": "Frontend & Visual",
              "place": "示例公司"
            }
          ]
        },
        {
          "title": "学习",
          "en": "EDUCATION",
          "rows": [
            {
              "date": "2017 — 2020",
              "title": "High School",
              "place": "示例中学"
            },
            {
              "date": "2020 — 2024",
              "title": "University",
              "place": "示例大学"
            }
          ]
        }
      ],
      "quoteText": "行到水穷处，坐看云起时。",
      "quoteCite": "—— 王维《终南别业》",
      "mini": [
        {
          "small": "PHOTO",
          "strong": "摄影",
          "text": "二十张照片与一次远行",
          "href": "photo.html"
        },
        {
          "small": "WORKS",
          "strong": "项目",
          "text": "七个亲自动手的小项目",
          "href": "works.html"
        },
        {
          "small": "SKILLS",
          "strong": "技能",
          "text": "四门手艺与常用工具",
          "href": "service.html"
        },
        {
          "small": "FOLLOW",
          "strong": "关注",
          "text": "十四个平台入口",
          "href": "followme.html"
        },
        {
          "small": "CONTACT",
          "strong": "联系",
          "text": "写邮件或在线留言",
          "href": "contact.html"
        }
      ]
    },
    "contactPage": {
      "lead": "合作、交流、约拍，或者只是路过打个招呼，发邮件或留言都行，看到后会回复。",
      "facts": [
        {
          "k": "联系电话 / PHONE",
          "v": "暂无"
        },
        {
          "k": "联系地址 / BASE",
          "v": "暂无"
        },
        {
          "k": "微信 / 二维码",
          "v": "[扫码加好友 →](qrcode.html)"
        },
        {
          "k": "代码 / GITHUB",
          "v": "[github.com/linyao-example](https://github.com/linyao-example)"
        }
      ],
      "mini": [
        {
          "label": "发一封邮件",
          "href": "mailto:hello@example.com"
        },
        {
          "label": "去别的平台看看",
          "href": "followme.html"
        },
        {
          "label": "扫码加微信或 QQ",
          "href": "qrcode.html"
        }
      ],
      "formHead": "MESSAGE / 留言板",
      "formTitle": "写句话**给我**。",
      "formNote": "带 * 的为必填。提交后通过站点邮件寄到 hello@example.com。",
      "formSubmit": "寄出去",
      "mailTo": "hello@example.com"
    },
    "qrcodePage": {
      "metaLeft": "LINYAO / QR CODE",
      "metaRight": "WECHAT & QQ · SCAN TO ADD",
      "kicker": "二维码",
      "kickerEn": "QR CODE",
      "title": "想加好友？\n**扫这里**。",
      "intro": "这里是微信与 QQ 的示例二维码占位图（不可扫描），只用来展示版式。正式上线时，在后台换成自己的二维码就行。",
      "cards": [
        {
          "key": "WECHAT",
          "label": "微信",
          "img": "assets/images/qr-wechat-placeholder.png",
          "w": 756,
          "h": 760,
          "imgAlt": "微信二维码占位图（示例，不可扫描）",
          "title": "微信",
          "text": "扫一扫加微信",
          "tone": ""
        },
        {
          "key": "QQ",
          "label": "QQ",
          "img": "assets/images/qr-qq-placeholder.png",
          "w": 860,
          "h": 860,
          "imgAlt": "QQ 二维码占位图（示例，不可扫描）",
          "title": "QQ",
          "text": "扫一扫加 QQ",
          "tone": "cyan"
        }
      ],
      "note": "不常看手机的话，写邮件会快一些：[hello@example.com](mailto:hello@example.com)。也可以去 [关注页](followme.html) 看看别的平台。"
    },
    "photoPage": {
      "kicker": "林爻（Lin Yao）",
      "kickerEn": "· TRAVEL PHOTOGRAPHY",
      "eyebrow": "LIN YAO — **FRAMES ON THE ROAD** · 山野 / 建筑 / 城市 / 日常",
      "title1": "快门按下，",
      "title2": "**世界安静**。",
      "lead": "把路上遇见的画面留在这里：远处的山、拐角的楼、傍晚的街，还有一些没人注意的小东西。大多是自然光，随手按下。",
      "btn1": {
        "label": "浏览作品",
        "href": "#works"
      },
      "btn2": {
        "label": "看看专题",
        "href": "#journey"
      },
      "marks": [
        {
          "title": "山野",
          "text": "层叠的山脊、湖面与云。"
        },
        {
          "title": "建筑",
          "text": "老墙、拱门、桥与玻璃幕墙。"
        },
        {
          "title": "日常",
          "text": "咖啡、水果、背包和擦肩而过的人。"
        }
      ],
      "downLabel": "继续向下",
      "worksMetaLeft": "LINYAO / TRAVEL",
      "worksKicker": "作品",
      "worksKickerEn": "WORKS",
      "worksTitle": "边走边看，\n边看**边拍**。",
      "worksIntro": "二十张照片，来自几段长短不同的旅程。可以按主题筛选，也可以点开任意一张，看看当时的光线和参数。",
      "aboutMetaLeft": "LINYAO / ABOUT",
      "aboutMetaRight": "CODE · VISUAL · PHOTOGRAPHY",
      "aboutKicker": "关于摄影",
      "aboutKickerEn": "ABOUT",
      "aboutTitle": "拍照这件事，\n**顺手就好**。",
      "aboutIntro": "林爻，写代码也拍照片。不追求器材和参数，更喜欢把眼前的画面记下来。",
      "aboutTexts": [
        "我是林爻，业余拍照很多年。对我来说，摄影是把日常里容易被忽略的片刻留住的习惯：雨后的路面、玻璃上的倒影、傍晚亮起的第一盏灯。",
        "相册里的照片来自几次旅行和无数个普通周末。没有棚拍，也很少用复杂的光线，多数时候只是刚好路过，觉得好看就按下了快门。",
        "器材很简单，常用 28mm 与 50mm 两个焦段，RAW 拍摄，后期只做基本的曝光和白平衡调整。拍得不算多，但每一张都记得当时为什么停下来。"
      ],
      "aboutFacts": [
        {
          "b": "20",
          "span": "张精选照片"
        },
        {
          "b": "04",
          "span": "个拍摄主题"
        },
        {
          "b": "01",
          "span": "次远行专题"
        }
      ],
      "likeCards": [
        {
          "cat": "landscape",
          "en": "LANDSCAPE",
          "text": "山、湖、云和海。站在那儿等一会儿，光就变了。"
        },
        {
          "cat": "architecture",
          "en": "ARCHITECTURE",
          "text": "老墙、拱门、桥和幕墙。建筑把时间砌进了砖石里。"
        },
        {
          "cat": "city",
          "en": "CITY",
          "text": "天际线、河和桥。天黑下来以后，窗户里的灯最好看。"
        },
        {
          "cat": "daily",
          "en": "DAILY",
          "text": "一杯咖啡、几颗水果、路边的椅子。小事最耐看。"
        }
      ],
      "quoteText": "“慢慢走，才看得见路边的东西。”",
      "quoteBy": "写在行迹相册之前",
      "quoteSign": "LINYAO",
      "backBtn": "去看看作品",
      "backBtnHref": "#works",
      "backLink": "或者，先看专题「向北的公路」",
      "backLinkHref": "#journey"
    },
    "layout": {
      "home": {
        "order": [
          "hero",
          "marquee",
          "about",
          "work",
          "photo",
          "skills",
          "blog",
          "stats",
          "follow",
          "contact"
        ],
        "hidden": []
      },
      "photo": {
        "order": [
          "phero",
          "works",
          "journey",
          "about"
        ],
        "hidden": []
      },
      "works": {
        "order": [
          "hero",
          "list",
          "more"
        ],
        "hidden": []
      },
      "service": {
        "order": [
          "hero",
          "skills",
          "github"
        ],
        "hidden": []
      },
      "about": {
        "order": [
          "hero",
          "profile",
          "timeline",
          "quote",
          "links"
        ],
        "hidden": []
      },
      "follow": {
        "order": [
          "hero",
          "about",
          "github"
        ],
        "hidden": []
      },
      "contact": {
        "order": [
          "stage",
          "footer"
        ],
        "hidden": []
      },
      "qrcode": {
        "order": [
          "hero",
          "cards"
        ],
        "hidden": []
      },
      "blog": {
        "order": [
          "hero",
          "list"
        ],
        "hidden": []
      },
      "article": {
        "order": [
          "article",
          "related"
        ],
        "hidden": []
      }
    },
    "nav": {
      "order": [
        "home",
        "blog",
        "works",
        "photo",
        "service",
        "about",
        "follow"
      ]
    }
  };
  /* DEFAULT_DATA:END */

  /* ------------------------------------------------------------------------
     数据规整
     ------------------------------------------------------------------------ */
  const CONTENT_KEYS = ['site', 'home', 'projects', 'projectsPage', 'skills', 'servicePage', 'stats', 'social', 'followPage', 'aboutPage', 'contactPage', 'qrcodePage', 'photoPage'];

  // 页面板块 / 导航栏默认顺序（与 admin/lib.php 的 folio_layout_pages() / folio_nav_ids() 对应）
  const NAV_IDS = ['home', 'blog', 'works', 'photo', 'service', 'about', 'follow'];

  // 规整板块顺序：只保留本页合法的板块 id、去重，缺失的按默认顺序补在后面
  function normalizeLayout(src) {
    const defs = DEFAULT_DATA.layout;
    const out = {};
    Object.keys(defs).forEach((page) => {
      const def = defs[page].order;
      const s = src && typeof src === 'object' && src[page] && typeof src[page] === 'object' ? src[page] : {};
      const order = [];
      (Array.isArray(s.order) ? s.order : []).forEach((id) => {
        if (def.indexOf(id) >= 0 && order.indexOf(id) < 0) order.push(id);
      });
      def.forEach((id) => { if (order.indexOf(id) < 0) order.push(id); });
      const hidden = [];
      (Array.isArray(s.hidden) ? s.hidden : []).forEach((id) => {
        if (def.indexOf(id) >= 0 && hidden.indexOf(id) < 0) hidden.push(id);
      });
      out[page] = { order, hidden };
    });
    return out;
  }

  function normalizeNav(src) {
    const order = [];
    const s = src && typeof src === 'object' ? src : {};
    (Array.isArray(s.order) ? s.order : []).forEach((id) => {
      if (NAV_IDS.indexOf(id) >= 0 && order.indexOf(id) < 0) order.push(id);
    });
    NAV_IDS.forEach((id) => { if (order.indexOf(id) < 0) order.push(id); });
    return { order };
  }

  // 把一组带标记的元素（板块 / 导航项）按同一父节点分组的槽位重新排序：不改变非标记兄弟节点的位置
  function reorderMarked(selector, markerAttr, order) {
    const rank = (el) => {
      const i = order.indexOf(el.getAttribute(markerAttr));
      return i < 0 ? 1e6 : i;
    };
    const groups = [];
    $$(selector).forEach((el) => {
      const p = el.parentNode;
      if (!p) return;
      let g = groups.find((x) => x.parent === p);
      if (!g) { g = { parent: p, els: [] }; groups.push(g); }
      g.els.push(el);
    });
    groups.forEach((g) => {
      const parent = g.parent;
      // 这些元素在当前父节点里占据的槽位（按 DOM 顺序）
      const slots = Array.from(parent.children).filter((c) => c.hasAttribute && c.hasAttribute(markerAttr));
      if (slots.length < 2) return;
      const sorted = g.els.slice().sort((a, b) => (rank(a) - rank(b)) || (slots.indexOf(a) - slots.indexOf(b)));
      if (sorted.every((el, i) => el === slots[i])) return;
      const markers = slots.map((el) => {
        const m = document.createComment('folio-order');
        parent.insertBefore(m, el);
        return m;
      });
      g.els.forEach((el) => parent.removeChild(el));
      markers.forEach((m, i) => parent.replaceChild(sorted[i], m));
    });
  }

  // 按 layout 配置重排本页板块并切换显示 / 隐藏；第一个可见板块去掉上外边距（关于页等内嵌板块用）
  function applyPageLayout(layout) {
    const page = document.body ? document.body.getAttribute('data-page') || '' : '';
    const cfg = layout && typeof layout === 'object' ? layout[page] : null;
    const order = cfg && Array.isArray(cfg.order) ? cfg.order : [];
    const hidden = cfg && Array.isArray(cfg.hidden) ? cfg.hidden : [];
    reorderMarked('[data-block]', 'data-block', order);
    const groups = [];
    $$('[data-block]').forEach((el) => {
      const id = el.getAttribute('data-block');
      const hide = hidden.indexOf(id) >= 0;
      el.hidden = hide;
      el.classList.toggle('is-layout-hidden', hide);
      const p = el.parentNode;
      if (p && groups.indexOf(p) < 0) groups.push(p);
    });
    groups.forEach((p) => {
      let firstVisible = null;
      Array.from(p.children).forEach((c) => {
        if (c.hasAttribute && c.hasAttribute('data-block')) {
          c.classList.remove('is-layout-first');
          if (!c.hidden && !firstVisible) firstVisible = c;
        }
      });
      if (firstVisible) firstVisible.classList.add('is-layout-first');
    });
  }

  // 按 nav.order 重排桌面导航与手机菜单里的栏目
  function applyNavOrder(nav) {
    const order = nav && Array.isArray(nav.order) ? nav.order : [];
    reorderMarked('[data-nav]', 'data-nav', order);
  }

  // 按默认数据的形状规整任意输入：对象逐键合并、数组逐项按原型规整并限长、字符串/数字/布尔做类型兜底
  function normLike(def, val) {
    if (Array.isArray(def)) {
      if (!Array.isArray(val)) return clone(def);
      const list = val.slice(0, 48);
      if (!def.length) {
        return list.filter((v) => v != null).map((v) => String(v));
      }
      return list.filter((v) => v != null).map((v) => normLike(def[0], v));
    }
    if (def && typeof def === 'object') {
      const src = val && typeof val === 'object' && !Array.isArray(val) ? val : {};
      const out = {};
      Object.keys(def).forEach((k) => { out[k] = normLike(def[k], src[k]); });
      return out;
    }
    if (typeof def === 'number') {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.round(n)) : def;
    }
    if (typeof def === 'boolean') {
      return typeof val === 'boolean' ? val : (val === 1 || val === '1' ? true : (val === 0 || val === '0' ? false : def));
    }
    if (typeof val === 'string') return val;
    if (val == null) return def;
    return String(val);
  }

  function normalizeData(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const rawWorks = Array.isArray(src.works) ? src.works : [];
    const seen = new Set();
    const works = [];

    rawWorks.forEach((w) => {
      if (!w || typeof w !== 'object') return;
      const slug = String(w.slug || '').trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(slug) || seen.has(slug)) return;
      seen.add(slug);
      const exif = Array.isArray(w.exif) ? w.exif : [];
      works.push({
        slug,
        zh: String(w.zh || '未命名'),
        en: String(w.en || ''),
        cat: CATS[w.cat] ? w.cat : 'landscape',
        place: String(w.place || ''),
        spot: String(w.spot || ''),
        year: String(w.year || ''),
        exif: [0, 1, 2, 3].map((k) => String(exif[k] || '')),
        size: SIZES.indexOf(w.size) >= 0 ? w.size : 'w4',
        ratio: RATIOS.indexOf(w.ratio) >= 0 ? w.ratio : 'r43',
        offset: !!w.offset,
        cw: Number(w.cw) > 0 ? Number(w.cw) : 1200,
        ch: Number(w.ch) > 0 ? Number(w.ch) : 900,
        card: w.card ? String(w.card) : img(slug, 'card'),
        full: w.full ? String(w.full) : img(slug, 'full'),
        alt: String(w.alt || w.zh || ''),
        desc: String(w.desc || ''),
      });
    });

    if (!works.length) {
      if (src !== DEFAULT_DATA) return normalizeData(DEFAULT_DATA);
      return null;
    }

    let vf = (Array.isArray(src.viewfinder) ? src.viewfinder : []).map(String).filter((id) => seen.has(id));
    vf = vf.filter((id, i) => vf.indexOf(id) === i).slice(0, 5);
    if (!vf.length) vf = works.slice(0, 5).map((w) => w.slug);

    const jIn = src.journey && typeof src.journey === 'object' ? src.journey : {};
    const jDef = DEFAULT_DATA.journey;
    const pick = (v, d, max) => (typeof v === 'string' ? v : (v == null ? d : String(v))).slice(0, max);
    const routeIn = jIn.route && typeof jIn.route === 'object' ? jIn.route : {};
    const stopsIn = Array.isArray(routeIn.stops) ? routeIn.stops : jDef.route.stops;
    const stops = stopsIn.filter((s) => s && typeof s === 'object').slice(0, 8).map((s) => ({
      name: pick(s.name, '地点', 16),
      x: clampNum(s.x, 0, 320, 160),
      y: clampNum(s.y, 6, 74, 40),
    }));
    const specsIn = Array.isArray(jIn.specs) ? jIn.specs : jDef.specs;
    const specs = specsIn.filter((s) => s && typeof s === 'object').slice(0, 6).map((s) => ({
      k: pick(s.k, '', 20),
      v: pick(s.v, '', 80),
    }));
    const framesIn = Array.isArray(jIn.frames) ? jIn.frames : jDef.frames;
    const frames = framesIn.filter((f) => f && seen.has(String(f.slug))).slice(0, 8).map((f) => ({
      slug: String(f.slug),
      w: Math.round(clampNum(f.w, 240, 760, 420)),
      r: JOURNEY_RATIOS.indexOf(f.r) >= 0 ? f.r : '3 / 2',
      drop: !!f.drop,
    }));
    const mf = jIn.moreFilter === undefined ? jDef.moreFilter : jIn.moreFilter;
    const moreFilter = (mf === '' || mf === 'all' || CATS[mf]) ? mf : jDef.moreFilter;

    const journey = {
      enabled: jIn.enabled !== false,
      metaLeft: pick(jIn.metaLeft, jDef.metaLeft, 80),
      metaRight: pick(jIn.metaRight, jDef.metaRight, 80),
      kicker: pick(jIn.kicker, jDef.kicker, 60),
      titleLine1: pick(jIn.titleLine1, jDef.titleLine1, 24),
      titleLine2: pick(jIn.titleLine2, jDef.titleLine2, 30),
      accent: pick(jIn.accent, jDef.accent, 12),
      en: pick(jIn.en, jDef.en, 90),
      desc: pick(jIn.desc, jDef.desc, 400),
      route: {
        capLeft: pick(routeIn.capLeft, jDef.route.capLeft, 80),
        capRight: pick(routeIn.capRight, jDef.route.capRight, 40),
        stops,
      },
      specs,
      frames,
      moreText: pick(jIn.moreText, jDef.moreText, 60),
      moreFilter,
    };

    const out = { version: 2, works, viewfinder: vf, journey };
    CONTENT_KEYS.forEach((k) => { out[k] = normLike(DEFAULT_DATA[k], src[k]); });
    out.layout = normalizeLayout(src.layout);
    out.nav = normalizeNav(src.nav);
    return out;
  }

  async function loadData() {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : 0;
      const res = await fetch('data/site.json', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      if (timer) clearTimeout(timer);
      if (res.ok) {
        const raw = await res.json();
        const data = normalizeData(raw);
        if (data) return data;
      }
    } catch (err) {
      /* 离线或 file:// 打开时使用内置数据 */
    }
    return normalizeData(DEFAULT_DATA);
  }

  /* ------------------------------------------------------------------------
     运行时状态
     ------------------------------------------------------------------------ */
  let STATE = null;
  let WORKS = [];
  let bySlug = new Map();
  let VIEWFINDER_ITEMS = [];
  let JOURNEY_ITEMS = [];
  let vfApi = null;
  let journeyApi = null;
  let lightboxApi = null;
  let lieApi = null;
  let PENDING_PREVIEW = null;
  let ACTIVE_FILTER = 'all';
  let BLOG = null;
  let BLOG_READY = false;
  let BLOG_FILTER = 'all';
  let BLOG_QUERY = '';
  let PENDING_BLOG = null;

  const safe = (name, fn) => {
    try {
      fn();
    } catch (err) {
      console.error(`[folio] ${name} 初始化失败：`, err);
    }
  };

  /* ------------------------------------------------------------------------
     富文本：先转义，再处理 [文字](链接) / **高亮** / 换行
     ------------------------------------------------------------------------ */
  function safeHref(href) {
    const h = String(href == null ? '' : href).trim();
    if (!h || /[\u0000-\u001f]/.test(h)) return '';
    if (/^(javascript|data|vbscript):/i.test(h)) return '';
    return h;
  }

  function richHtml(text, mode) {
    let s = esc(String(text == null ? '' : text));
    s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, label, href) => {
      const url = safeHref(href);
      if (!url) return label;
      const ext = /^https?:\/\//i.test(url);
      return `<a href="${esc(url)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
    });
    let open = '<mark>';
    let close = '</mark>';
    if (mode === 'b') { open = '<b>'; close = '</b>'; }
    else if (mode === 'strong') { open = '<strong>'; close = '</strong>'; }
    else if (mode === 'accent') { open = '<span class="accent">'; close = '</span>'; }
    else if (mode === 'sun') { open = '<span class="sun">'; close = '</span>'; }
    s = s.replace(/\*\*([^*\n]+)\*\*/g, `${open}$1${close}`);
    s = s.replace(/\n/g, '<br>');
    return s;
  }

  function setBind(el, v) {
    if (typeof v !== 'string') return;
    if (el.hasAttribute('data-rich')) el.innerHTML = richHtml(v, el.getAttribute('data-rich'));
    else el.textContent = v;
  }

  /* ------------------------------------------------------------------------
     列表渲染器
     ------------------------------------------------------------------------ */
  const RENDER = {
    marquee(el, list, data) {
      const bar = el.closest('.marquee');
      const enabled = !(data && data.home && data.home.marqueeEnabled === false);
      const items = Array.isArray(list) ? list : [];
      const show = enabled && items.length > 0;
      if (bar) bar.hidden = !show;
      if (!show) {
        el.innerHTML = '';
        return;
      }
      const group = items.map((it) => `<span${it.outline ? ' class="is-outline"' : ''}>${richHtml(it.text, 'b')}</span><i>✦</i>`).join('');
      el.innerHTML = `<div class="marquee__group">${group}</div><div class="marquee__group">${group}</div>`;
    },

    /* 聚合模式卡片墙（v2.9.0）：把首页内容收进一屏 bento 卡片，点击卡片进入对应页面 */
    aggregate(el, _list, data) {
      if (!data || !data.home) return;
      const home = data.home;
      const about = data.aboutPage || {};
      const safeLink = (v, fallback) => safeHref(v) || fallback;
      const aboutHref = safeLink(home.about && home.about.linkHref, 'about.html');
      const workHref = safeLink(home.work && home.work.moreHref, 'works.html');
      const photoHref = safeLink(home.photo && home.photo.btn1 && home.photo.btn1.href, 'photo.html');
      const blogHref = safeLink(home.blog && home.blog.moreHref, 'blog.html');
      const skillHref = safeLink(home.skills && home.skills.moreHref, 'service.html');
      const followHref = (() => {
        const pills = home.follow && Array.isArray(home.follow.pills) ? home.follow.pills : [];
        const hit = pills.find((p) => p && !p.external && /followme/i.test(String(p.href || '')));
        return safeLink(hit && hit.href, 'followme.html');
      })();
      const ghHref = safeHref(home.follow && home.follow.ghHref) || 'https://github.com/linyao-example';
      const ghKicker = (home.follow && home.follow.ghKicker) || 'GITHUB';
      const ghTitle = (home.follow && home.follow.ghTitle) || '代码都在这里。';
      const skills = Array.isArray(data.skills) ? data.skills : [];
      const stats = Array.isArray(data.stats) ? data.stats : [];
      const social = Array.isArray(data.social) ? data.social : [];
      const projects = Array.isArray(data.projects) ? data.projects : [];
      const featured = projects.find((p) => p && p.home) || projects[0];
      const frames = (Array.isArray(VIEWFINDER_ITEMS) ? VIEWFINDER_ITEMS : []).filter((w) => w && w.card).slice(0, 3);
      const worksCount = Array.isArray(data.works) ? data.works.length : 0;
      const catCount = new Set((Array.isArray(data.works) ? data.works : []).map((w) => w && w.cat).filter(Boolean)).size;

      // 顶部横幅：沿用滚动字带条目（字带关闭或为空时用首屏标题兜底）
      const mq = Array.isArray(home.marquee) ? home.marquee.filter((it) => it && String(it.text || '').trim()) : [];
      const mqOn = home.marqueeEnabled !== false && mq.length > 0;
      const hero = home.hero || {};
      const mqItems = mqOn ? mq : [
        { text: `${hero.title1 || ''}${hero.title2 || ''}` || 'LINYAO', outline: false },
        { text: hero.descriptor || '把好奇心，做成小东西', outline: true },
      ];
      const mqGroup = mqItems.map((it) => `<span${it.outline ? ' class="is-outline"' : ''}>${richHtml(it.text, 'b')}</span><i>✦</i>`).join('');

      const title = (key, defK, defEn) => {
        const src = home[key] || {};
        return { zh: src.kicker || defK, en: src.kickerEn || defEn };
      };
      const tAbout = title('about', '关于我', 'ABOUT');
      const tWork = title('work', '精选作品', 'WORKS');
      const tPhoto = title('photo', '摄影', 'PHOTOGRAPHY');
      const tBlog = title('blog', '博客', 'JOURNAL');
      const tSkill = title('skills', '技能', 'SKILLS');
      const tFollow = title('follow', '关注我', 'ELSEWHERE');
      const foot = (t) => `
          <span class="agg-card__foot">
            <span class="agg-card__title">${esc(t.zh)}<em>${esc(t.en)}</em></span>
            <span class="agg-go" aria-hidden="true"><svg><use href="#ico-arrow"></use></svg></span>
          </span>`;
      const cardAttrs = (cls, href, area, no, t, accent, onAccent) =>
        `class="agg-card agg-card--${cls} reveal" href="${esc(href)}" data-agg data-agg-no="${no}" data-agg-label="${esc(t.zh)}" data-agg-en="${esc(t.en)}" data-accent="${accent}" style="grid-area:${area};--accent:var(--${accent === 'light' ? 'violet-light' : accent});--on-accent:var(--${onAccent})"`;

      const banner = `
        <div class="agg-banner reveal" style="grid-area:banner" aria-hidden="true">
          <div class="agg-banner__track"><div class="agg-banner__group">${mqGroup}</div><div class="agg-banner__group">${mqGroup}</div></div>
        </div>`;

      const aboutCard = `
        <a ${cardAttrs('about', aboutHref, 'about', '01', tAbout, 'violet', 'paper')}>
          <span class="agg-card__top"><span>01 / ABOUT</span><span>${esc(about.stageCapR || 'PROFILE')}</span></span>
          <span class="agg-card__body agg-about">
            <span class="agg-about__shot">
              <img src="${esc(about.img || 'assets/images/me2.png')}" alt="${esc(about.imgAlt || about.name || '')}" width="640" height="800" decoding="async">
              <span class="agg-about__cap"><span>${esc(about.stageCapL || about.name || '')}</span><span>${esc(about.stageCapR || '')}</span></span>
            </span>
            <span class="agg-about__copy">
              <span class="agg-about__names"><strong>${esc(about.name || '林爻')}</strong><em>${esc(about.nameEn || '')}</em></span>
              ${about.role ? `<span class="agg-about__role">${esc(about.role)}</span>` : ''}
              ${about.quoteText ? `<span class="agg-about__quote">“${esc(about.quoteText)}”</span>` : ''}
              ${about.quoteCite ? `<span class="agg-about__cite">${esc(about.quoteCite)}</span>` : ''}
            </span>
          </span>${foot(tAbout)}
        </a>`;

      const workCard = `
        <a ${cardAttrs('work', workHref, 'work', '02', tWork, 'cyan', 'ink')}>
          <span class="agg-card__top"><span>02 / WORKS</span><span>${pad2(projects.length)} 个项目</span></span>
          <span class="agg-card__body agg-work">
            ${featured ? `<span class="agg-work__shot"><img src="${esc(featured.img)}" alt="${esc(featured.imgAlt || featured.name || '')}" width="${Number(featured.imgW) || 1440}" height="${Number(featured.imgH) || 900}" loading="lazy" decoding="async"></span><span class="agg-work__name"><b>${esc(featured.name)}</b>${featured.em ? `<em>${esc(featured.em)}</em>` : ''}</span>` : '<span class="agg-work__empty">还没有项目</span>'}
          </span>${foot(tWork)}
        </a>`;

      const photoCard = `
        <a ${cardAttrs('photo', photoHref, 'photo', '03', tPhoto, 'sun', 'ink')}>
          <span class="agg-card__top"><span>03 / PHOTO</span><span>${pad2(worksCount)} 帧 · ${pad2(catCount)} 主题</span></span>
          <span class="agg-card__body agg-photo">
            ${frames.map((w) => `<span class="agg-photo__frame"><img src="${esc(w.card)}" alt="${esc(w.alt || w.zh || '')}" width="${Number(w.cw) || 980}" height="${Number(w.ch) || 1307}" loading="lazy" decoding="async"></span>`).join('') || '<span class="agg-work__empty">还没有照片</span>'}
          </span>${foot(tPhoto)}
        </a>`;

      const posts = BLOG_READY && BLOG ? sortBlogPosts(BLOG.posts) : [];
      const latest = posts[0];
      const blogBody = latest
        ? `<span class="agg-blog__meta">${blogChip(blogCat(latest.category))}${latest.date ? `<time datetime="${esc(latest.date)}">${esc(fmtBlogDate(latest.date))}</time>` : ''}</span><strong class="agg-blog__title">${esc(latest.title)}</strong>${latest.excerpt ? `<span class="agg-blog__excerpt">${esc(latest.excerpt)}</span>` : ''}`
        : `<span class="agg-blog__empty">${BLOG_READY ? '还没有文章' : '正在读取文章…'}</span>`;
      const blogCard = `
        <a ${cardAttrs('blog', blogHref, 'blog', '04', tBlog, 'coral', 'ink')}>
          <span class="agg-card__top"><span>04 / JOURNAL</span><span>${BLOG_READY ? `${pad2(posts.length)} 篇` : '…'}</span></span>
          <span class="agg-card__body agg-blog">${blogBody}</span>${foot(tBlog)}
        </a>`;

      const skillCard = `
        <a ${cardAttrs('skill', skillHref, 'skill', '05', tSkill, 'violet', 'paper')}>
          <span class="agg-card__top"><span>05 / SKILLS</span><span>${pad2(skills.length)} 项</span></span>
          <span class="agg-card__body agg-skills">
            ${skills.slice(0, 4).map((s) => {
              const lv = clampNum(s.level, 0, 100, 0);
              return `<span class="agg-skill agg-skill--${esc(s.tone || 'violet')}" style="--lvl:${lv}%"><span class="agg-skill__row"><span class="agg-skill__name">${esc(s.name || '')}</span><b class="agg-skill__val">${lv}<small>%</small></b></span><span class="agg-skill__bar"><i></i></span></span>`;
            }).join('') || '<span class="agg-work__empty">还没有技能</span>'}
          </span>${foot(tSkill)}
        </a>`;

      const followCard = `
        <a ${cardAttrs('follow', followHref, 'follow', '06', tFollow, 'cyan', 'ink')}>
          <span class="agg-card__top"><span>06 / ELSEWHERE</span><span>${pad2(social.length)} 个平台</span></span>
          <span class="agg-card__body agg-follow">
            ${social.slice(0, 7).map((s) => `<span class="agg-follow__tag">${esc(s.name || '')}</span>`).join('')}
            ${social.length > 7 ? `<span class="agg-follow__more">+${social.length - 7}</span>` : ''}
          </span>${foot(tFollow)}
        </a>`;

      const statsCard = `
        <div class="agg-card agg-card--stats reveal" style="grid-area:stats">
          <span class="agg-card__top"><span>07 / NUMBERS</span><span>${pad2(stats.length)} 项统计</span></span>
          <span class="agg-card__body agg-stats">
            ${stats.slice(0, 3).map((s) => {
              const val = clampNum(s.value, 0, 99999, 0);
              const pad = clampNum(s.pad, 0, 4, 0);
              return `<span class="agg-stat agg-stat--${esc(s.tone || 'violet')}"><span class="agg-stat__num"><b data-count="${val}" data-pad="${pad}">${String(val).padStart(pad, '0')}</b><small>${esc(s.suffix || '')}</small></span><span class="agg-stat__label">${esc(s.label || '')}</span><em>${esc(s.en || '')}</em></span>`;
            }).join('')}
          </span>
        </div>`;

      const ghCard = `
        <a class="agg-card agg-card--gh reveal" href="${esc(ghHref)}" target="_blank" rel="noopener noreferrer" style="grid-area:github">
          <span class="agg-card__top"><span>08 / GITHUB</span><span>NEW TAB ↗</span></span>
          <span class="agg-card__body agg-gh">
            <span class="agg-gh__kicker">${esc(ghKicker)}</span>
            <strong class="agg-gh__title">${richHtml(ghTitle, 'mark')}</strong>
          </span>
          <span class="agg-gh__go" aria-hidden="true"><svg><use href="#ico-arrow-ne"></use></svg></span>
        </a>`;

      el.innerHTML = [banner, aboutCard, workCard, photoCard, blogCard, skillCard, followCard, statsCard, ghCard].join('');
      // 真实页面里文章数据晚于首屏到达（applyBlog 会重渲染一次），把新卡片重新交给滚动显现观察器
      if (typeof revealScan === 'function') safe('agg-reveal', () => revealScan(el));
    },

    domains(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((d) => `<li><strong>${esc(d.title)}</strong><span>${esc(d.text)}</span></li>`).join('');
    },

    facts(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((f) => `<div><dt>${esc(f.k)}</dt><dd>${richHtml(f.v, 'mark')}</dd></div>`).join('');
    },

    paras(el, list) {
      if (!Array.isArray(list)) return;
      const cls = el.dataset.pclass ? ` class="${esc(el.dataset.pclass)}"` : '';
      el.innerHTML = list.map((s) => `<p${cls}>${richHtml(s, 'strong')}</p>`).join('');
    },

    projects(el, list) {
      if (!Array.isArray(list)) return;
      const home = el.dataset.variant === 'home';
      const lv = el.dataset.level === 'h3' ? 'h3' : 'h2';
      const items = home ? list.filter((p) => p.home) : list;
      el.innerHTML = items.map((p, i) => {
        const target = /^https?:\/\//i.test(p.linkHref) ? ' target="_blank" rel="noopener noreferrer"' : '';
        const specs = (p.specs || []).map((s) => `<div><dt>${esc(s.k)}</dt><dd>${richHtml(s.v, 'mark')}</dd></div>`).join('');
        const frameCls = p.contain ? ' stage__frame--contain' : '';
        return `
      <article class="showcase${i % 2 ? ' showcase--reverse' : ''} reveal" aria-labelledby="work-${esc(p.id)}">
        <div class="showcase__visual">
          <div class="stage stage--${esc(p.stage)}">
            <span class="stage__grid" aria-hidden="true"></span>
            <span class="stage__index" aria-hidden="true">${pad2(i + 1)}</span>
            <span class="stage__tag"><span>${esc(p.tag)}</span></span>
            <span class="stage__dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <div class="stage__frame${frameCls}">
              <img src="${esc(p.img)}" width="${Number(p.imgW) || 1440}" height="${Number(p.imgH) || 900}" alt="${esc(p.imgAlt)}" loading="lazy">
            </div>
            <div class="stage__bar"><span><b>${esc(p.barName)}</b> / ${esc(p.barText)}</span><span>${esc(p.barRight)}</span></div>
          </div>
        </div>
        <div class="showcase__copy">
          <p class="showcase__meta"><span>${esc(p.cat)}</span><i aria-hidden="true"></i>${esc(p.tech)}</p>
          <${lv} class="showcase__title" id="work-${esc(p.id)}">${esc(p.name)} <em>${esc(p.em)}</em></${lv}>
          <p class="showcase__tagline">${esc(p.tagline)}</p>
          <p class="showcase__text">${esc(p.text)}</p>
          <dl class="specs">${specs}</dl>
          <div class="showcase__actions">
            <a class="text-link" href="${esc(safeHref(p.linkHref) || '#')}"${target}>${esc(p.linkLabel)} <i aria-hidden="true">→</i></a>
          </div>
        </div>
      </article>`;
      }).join('');
    },

    skillsBars(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((s, i) => `
        <div class="skill-bar skill-bar--${esc(s.tone)} reveal" style="--level:${s.level}%; --delay:${i * 0.08}s">
          <span class="skill-bar__num">${pad2(i + 1)} / ${esc(s.key)}</span>
          <strong class="skill-bar__name">${esc(s.name)}</strong>
          <span class="skill-bar__en">${esc(s.en)}</span>
          <div class="skill-bar__value">${s.level}<small>%</small></div>
          <span class="skill-bar__track" aria-hidden="true"><i class="skill-bar__fill"></i></span>
          <p class="skill-bar__note">${esc(s.note)}</p>
        </div>`).join('');
    },

    skillCards(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((s, i) => {
        const tools = (s.tools || []).map((t) => `<li><span class="tools__name">${esc(t.name)}</span><span class="tools__track" aria-hidden="true"><i style="--level:${t.level}%"></i></span><span class="tools__val">${t.level}</span></li>`).join('');
        return `
        <article class="skill-card skill-card--${esc(s.tone)} reveal" style="--level:${s.level}%; --delay:${i * 0.08}s">
          <div class="skill-card__top"><span>${pad2(i + 1)} / ${esc(s.key)}</span><b>${esc(s.name)}</b></div>
          <div class="skill-card__main">
            <h2 class="skill-card__title">${esc(s.name)}</h2>
            <div class="skill-card__percent">${s.level}<small>%</small></div>
          </div>
          <span class="skill-card__bar" aria-hidden="true"><i></i></span>
          <p class="skill-card__text">${esc(s.cardText)}</p>
          <ul class="tools" aria-label="常用工具与熟练度">${tools}</ul>
        </article>`;
      }).join('');
    },

    stats(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((s, i) => {
        const pad = Number(s.pad) || 0;
        const initial = String(Number(s.value) || 0).padStart(pad, '0');
        return `
        <div class="stat${s.tone ? ' stat--' + esc(s.tone) : ''} reveal" style="--delay:${i * 0.08}s">
          <div class="stat__num"><span data-count="${Number(s.value) || 0}"${pad ? ` data-pad="${pad}"` : ''}>${initial}</span><small>${esc(s.suffix)}</small></div>
          <p class="stat__label">${esc(s.label)}</p>
          <span class="stat__en">${esc(s.en)}</span>
        </div>`;
      }).join('');
    },

    pills(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((p) => `<a class="pill" href="${esc(safeHref(p.href) || '#')}"${p.external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(p.label)}</a>`).join('');
    },

    qrs(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((q) => `
        <a class="qr-mini" href="${esc(safeHref(q.href) || '#')}">
          <img src="${esc(q.img)}" width="${Number(q.w) || 756}" height="${Number(q.h) || 760}" alt="${esc(q.alt)}" loading="lazy">
          <span>${esc(q.label)} <small>${esc(q.small)}</small></span>
        </a>`).join('');
    },

    links(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((p) => {
        const href = safeHref(p.href) || '#';
        const ext = /^https?:\/\//i.test(href);
        return `<a href="${esc(href)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(p.label)}</a>`;
      }).join('');
    },

    social(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((s, i) => {
        const href = safeHref(s.href) || '#';
        const ext = !!s.external && /^https?:\/\//i.test(href);
        return `
        <a class="social-item reveal" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>
          <span class="social-item__num">${pad2(i + 1)}</span><span class="social-item__name">${esc(s.name)}</span><span class="social-item__en">${esc(s.en)}</span><span class="social-item__arrow" aria-hidden="true">${ext ? '↗' : '→'}</span>
        </a>`;
      }).join('');
    },

    timeline(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((t, k) => {
        const rows = (t.rows || []).map((r) => `<li class="timeline__row"><span class="timeline__date">${esc(r.date)}</span><span class="timeline__title">${esc(r.title)}</span><span class="timeline__place">${esc(r.place)}</span></li>`).join('');
        return `
        <div class="reveal"${k ? ' style="--delay:.1s"' : ''}>
          <div class="timeline__head"><h3>${esc(t.title)}</h3><span>${esc(t.en)}</span></div>
          <ul>${rows}</ul>
        </div>`;
      }).join('');
    },

    mini(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((m) => `<a class="mini-link" href="${esc(safeHref(m.href) || '#')}"><small>${esc(m.small)}</small><strong>${esc(m.strong)}</strong><span>${esc(m.text)}</span></a>`).join('');
    },

    mails(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.filter((e) => typeof e === 'string' && e.trim()).map((e) => `
        <div class="mail-row">
          <a href="mailto:${esc(e.trim())}">${esc(e.trim())}</a>
          <button class="mail-row__copy" type="button" data-copy="${esc(e.trim())}"><svg aria-hidden="true"><use href="#ico-copy"></use></svg>复制</button>
        </div>`).join('');
    },

    beian(el, list) {
      if (!Array.isArray(list)) return;
      const icons = {
        icp: '<img src="assets/images/icpbeian.png" width="32" height="32" alt="" decoding="async">',
        police: '<img class="is-police" src="assets/images/gabeian.png" width="36" height="40" alt="" decoding="async">',
      };
      el.innerHTML = list.map((b) => {
        const href = safeHref(b.href) || '#';
        return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${icons[b.icon] || ''}${esc(b.text)}</a>`;
      }).join('');
    },

    qrCards(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((q, i) => `
        <figure class="qr-card${q.tone ? ' qr-card--' + esc(q.tone) : ''} reveal"${i ? ' style="--delay:.1s"' : ''}>
          <figcaption class="qr-card__head">
            <span>${pad2(i + 1)} / ${esc(q.key)}</span>
            <b>${esc(q.label)}</b>
          </figcaption>
          <div class="qr-card__img">
            <img src="${esc(q.img)}" width="${Number(q.w) || 756}" height="${Number(q.h) || 760}" alt="${esc(q.imgAlt)}">
          </div>
          <div class="qr-card__foot">
            <h2>${esc(q.title)}</h2>
            <p>${esc(q.text)}</p>
          </div>
        </figure>`).join('');
    },

    likeCards(el, list, data) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((c, i) => {
        const count = WORKS.filter((w) => w.cat === c.cat).length;
        return `
        <article class="like-card reveal"${i % 2 ? ' style="--delay:.08s"' : ''}>
          <span class="like-card__no">${pad2(i + 1)}</span>
          <div class="like-card__body">
            <h3>${esc(CATS[c.cat] || '')} <em>${esc(c.en)}</em></h3>
            <p>${esc(c.text)}</p>
          </div>
          <span class="like-card__count">${pad2(count)} 帧</span>
        </article>`;
      }).join('');
    },

    pheroMarks(el, list, data) {
      if (!Array.isArray(list)) return;
      const down = (data && data.photoPage && data.photoPage.downLabel) || '继续向下';
      el.innerHTML = list.map((m, i) => `<div class="phero__mark reveal"${i ? ` style="--delay:${i * 0.08}s"` : ''}><strong>${esc(m.title)}</strong><span>${esc(m.text)}</span></div>`).join('')
        + `<a class="phero__down reveal" href="#works" style="--delay:.24s">${esc(down)} <span aria-hidden="true">↓</span></a>`;
    },

    numFacts(el, list) {
      if (!Array.isArray(list)) return;
      el.innerHTML = list.map((f) => `<div><b>${esc(f.b)}</b><span>${esc(f.span)}</span></div>`).join('');
    },

    photoCats(el) {
      el.innerHTML = ['landscape', 'architecture', 'city', 'daily'].map((k) => {
        const count = WORKS.filter((w) => w.cat === k).length;
        return `<li><b>${pad2(count)}</b><span>${esc(CATS[k])}<em>${esc(CATS_EN[k])}</em></span></li>`;
      }).join('');
    },

    blogLatest(el) {
      if (!BLOG) {
        el.innerHTML = '';
        return;
      }
      const posts = sortBlogPosts(BLOG.posts).slice(0, 3);
      if (!posts.length) {
        el.innerHTML = '<p class="blog-latest__empty">还没有发布文章，去后台写第一篇吧。</p>';
        return;
      }
      el.innerHTML = posts.map((p, i) => blogCardHtml(p, i + 1, 'blatest')).join('');
    },
  };

  function applyBindings(data) {
    // blog.page.* 绑定到单独的 data/blog.json（BLOG），其余路径绑定到 site.json
    const resolve = (path) => (String(path || '').indexOf('blog.') === 0 ? getPath(BLOG, String(path).slice(5)) : getPath(data, path));
    $$('[data-bind]').forEach((el) => setBind(el, resolve(el.dataset.bind)));
    $$('[data-bind-href]').forEach((el) => {
      const v = resolve(el.dataset.bindHref);
      if (typeof v === 'string' && safeHref(v)) el.setAttribute('href', v);
    });
    $$('[data-bind-src]').forEach((el) => {
      const v = resolve(el.dataset.bindSrc);
      if (typeof v === 'string' && v) el.setAttribute('src', v);
    });
    $$('[data-bind-alt]').forEach((el) => {
      const v = resolve(el.dataset.bindAlt);
      if (typeof v === 'string' && v) el.setAttribute('alt', v);
    });
    $$('[data-bind-mailto]').forEach((el) => {
      const v = resolve(el.dataset.bindMailto);
      if (typeof v === 'string' && v) el.setAttribute('href', 'mailto:' + v);
    });
    $$('[data-render]').forEach((el) => {
      const fn = RENDER[el.dataset.render];
      if (fn) fn(el, getPath(data, el.dataset.path), data);
    });
  }

  /* ------------------------------------------------------------------------
     摄影：作品网格 / 筛选
     ------------------------------------------------------------------------ */
  function renderWorks() {
    const grid = $('#worksGrid');
    if (!grid) return;
    grid.innerHTML = WORKS.map((w, i) => `
      <article class="work ${w.size} ${w.ratio}${w.offset ? ' offset' : ''} reveal" style="--delay:${(i % 3) * 70}ms" data-slug="${esc(w.slug)}" data-cat="${esc(w.cat)}">
        <button class="work__btn" type="button" data-open="${esc(w.slug)}" aria-label="查看大图：${esc(w.zh)}，${esc(w.place)}${esc(w.spot)}，${esc(w.year)}">
          <span class="work__shot">
            <span class="work__media">
              <img src="${esc(w.card)}" width="${w.cw}" height="${w.ch}" alt="${esc(w.alt)}" loading="${i < 2 ? 'eager' : 'lazy'}" decoding="async">
              <span class="work__tag" aria-hidden="true">查看大图 ↗</span>
            </span>
            <span class="work__corners vf-corners" aria-hidden="true"></span>
          </span>
          <span class="work__info">
            <span class="work__names">
              <span class="work__no">${w.no}</span>
              <strong class="work__zh">${esc(w.zh)}</strong>
              <span class="work__en">${esc(w.en)}</span>
            </span>
            <span class="work__meta">${esc(CATS[w.cat])} · ${esc(w.place)} · ${esc(w.year)}</span>
          </span>
        </button>
      </article>`).join('');
  }

  function renderFilters() {
    const wrap = $('#filters');
    const total = $('#worksTotal');
    const metaRight = $('#worksMetaRight');
    if (total) total.textContent = pad2(WORKS.length);
    if (metaRight) metaRight.textContent = `SELECTED FRAMES · 01 — ${pad2(WORKS.length)}`;
    if (!wrap) return;
    const counts = { all: WORKS.length };
    WORKS.forEach((w) => {
      counts[w.cat] = (counts[w.cat] || 0) + 1;
    });
    wrap.innerHTML = CAT_ORDER.map((key) => {
      const on = key === 'all';
      const label = key === 'all' ? '全部' : CATS[key];
      return `<button class="filter${on ? ' is-active' : ''}" type="button" data-filter="${key}" aria-pressed="${on}">${label}<sup>${counts[key] || 0}</sup></button>`;
    }).join('');
  }

  function applyFilter(key, opts = {}) {
    if (key !== 'all' && !CATS[key]) key = 'all';
    ACTIVE_FILTER = key;
    const grid = $('#worksGrid');
    if (!grid) return;
    const cards = $$('.work', grid);
    const animate = opts.reveal !== false;
    const shown = [];

    cards.forEach((card) => {
      const match = key === 'all' || card.dataset.cat === key;
      card.hidden = !match;
      if (match) {
        shown.push(card);
        if (animate) card.classList.remove('is-inview');
      }
    });

    $$('#filters .filter').forEach((btn) => {
      const on = btn.dataset.filter === key;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });

    const shownEl = $('#worksShown');
    if (shownEl) shownEl.textContent = pad2(shown.length);

    if (!animate) {
      shown.forEach((card) => card.classList.add('is-inview'));
      return;
    }

    // 强制一次重排，让淡出状态先生效，再错落淡入
    void grid.offsetWidth;
    shown.forEach((card, i) => {
      card.style.setProperty('--delay', `${(i % 4) * 60}ms`);
      card.classList.add('is-inview');
    });
  }

  function initFilters() {
    const wrap = $('#filters');
    if (wrap) {
      wrap.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('.filter') : null;
        if (!btn) return;
        applyFilter(btn.dataset.filter || 'all');
      });
    }

    const more = $('#journeyMore');
    if (more) {
      more.addEventListener('click', () => {
        applyFilter(more.dataset.moreFilter || 'landscape');
        const works = $('#works');
        if (works) {
          works.scrollIntoView({ behavior: isReduce() ? 'auto' : 'smooth', block: 'start' });
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
     滚动显现 / 技能条 / 数字滚动
     ------------------------------------------------------------------------ */
  function animateCount(el) {
    const target = Number(el.getAttribute('data-count'));
    const pad = Number(el.getAttribute('data-pad') || 0);
    if (!Number.isFinite(target)) return;
    if (isReduce()) {
      el.textContent = String(target).padStart(pad, '0');
      return;
    }
    const duration = 1100;
    let start = 0;
    const frame = (now) => {
      if (!start) start = now;
      const p = Math.min(1, (now - start) / duration);
      const val = Math.round((1 - Math.pow(1 - p, 3)) * target);
      el.textContent = String(val).padStart(pad, '0');
      if (p < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  let revealIO = null;

  // 把一组新插入的元素（如聚合卡片重渲染后的节点）交给同一个观察器；真实页面里才会用到
  function revealScan(scope) {
    if (!revealIO || IS_PREVIEW) return;
    const rootEl = scope || document;
    $$('.reveal, .skill-bar, .skill-card, [data-count]', rootEl).forEach((el) => {
      if (el.dataset.revealSeen || el.classList.contains('is-inview')) return;
      el.dataset.revealSeen = '1';
      if (el.hasAttribute('data-count')) {
        const pad = Number(el.getAttribute('data-pad') || 0);
        el.textContent = '0'.padStart(pad, '0');
      }
      revealIO.observe(el);
    });
  }

  function initReveal() {
    const items = $$('.reveal, .skill-bar, .skill-card, [data-count]');
    const setCounts = (final) => $$('[data-count]').forEach((el) => {
      const pad = Number(el.getAttribute('data-pad') || 0);
      el.textContent = final ? String(Number(el.getAttribute('data-count'))).padStart(pad, '0') : '0'.padStart(pad, '0');
    });

    if (isReduce() || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-inview'));
      setCounts(true);
      return;
    }

    setCounts(false);
    if (revealIO) revealIO.disconnect();
    revealIO = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add('is-inview');
        if (el.hasAttribute('data-count')) animateCount(el);
        revealIO.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    items.forEach((el) => {
      el.dataset.revealSeen = '1';
      revealIO.observe(el);
    });
  }

  /* ------------------------------------------------------------------------
     聚合模式（v2.9.0）：首页开关打开后，隐藏各 data-block 长滚动板块（保留页脚），只显示 #aggregate 卡片墙
     ------------------------------------------------------------------------ */
  function applyAggregateMode(data) {
    const sec = $('#aggregate');
    if (!sec) return;
    const on = !!(data && data.home && data.home.aggregateEnabled === true);
    document.body.classList.toggle('home-mode--aggregate', on);
    sec.hidden = !on;
  }

  /* ------------------------------------------------------------------------
     页头滚动状态 / 移动端菜单
     ------------------------------------------------------------------------ */
  function initHeader() {
    const header = $('#site-header');
    if (!header) return;
    const onScroll = () => header.classList.toggle('is-scrolled', (window.scrollY || window.pageYOffset || 0) > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  function initMenu() {
    const menuToggle = $('#menu-toggle');
    const mobileMenu = $('#mobile-menu');
    const header = $('#site-header');
    if (!menuToggle || !mobileMenu) return;
    let lastFocus = null;

    function setMenu(open) {
      mobileMenu.hidden = !open;
      menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuToggle.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
      if (header) header.classList.toggle('menu-is-open', open);
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) {
        lastFocus = document.activeElement;
        const first = mobileMenu.querySelector('a');
        if (first) first.focus();
      } else if (lastFocus && typeof lastFocus.focus === 'function') {
        lastFocus.focus();
      }
    }

    menuToggle.addEventListener('click', () => {
      setMenu(menuToggle.getAttribute('aria-expanded') !== 'true');
    });

    mobileMenu.addEventListener('click', (e) => {
      if (e.target.closest('a')) setMenu(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') setMenu(false);
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 960 && menuToggle.getAttribute('aria-expanded') === 'true') setMenu(false);
    });
  }

  /* ------------------------------------------------------------------------
     轻提示 / 复制 / 回到顶部 / 年份 / 时钟
     ------------------------------------------------------------------------ */
  let toastTimer = 0;
  function showToast(msg) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 1900);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy') ? resolve() : reject(new Error('copy failed'));
      } catch (err) {
        reject(err);
      } finally {
        document.body.removeChild(ta);
      }
    });
  }

  function initCopy() {
    document.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('[data-copy]') : null;
      if (!btn) return;
      const text = btn.getAttribute('data-copy') || '';
      copyText(text).then(() => {
        showToast('已复制：' + text);
      }).catch(() => {
        showToast('复制失败，请手动选择：' + text);
      });
    });
  }

  function initToTop() {
    const toTop = $('#to-top');
    const goTop = () => window.scrollTo({ top: 0, behavior: isReduce() ? 'auto' : 'smooth' });
    if (toTop) {
      const toggle = () => toTop.classList.toggle('is-visible', (window.scrollY || 0) > 560);
      window.addEventListener('scroll', toggle, { passive: true });
      toggle();
      toTop.addEventListener('click', goTop);
    }
    $$('[data-top]').forEach((btn) => btn.addEventListener('click', goTop));
  }

  function initYear() {
    const yearEl = $('#year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  }

  function initClock() {
    const nodes = $$('[data-clock]');
    if (!nodes.length) return;
    const fmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const tick = () => {
      const t = fmt.format(new Date());
      nodes.forEach((n) => { n.textContent = t; });
    };
    tick();
    setInterval(tick, 15000);
  }

  /* ------------------------------------------------------------------------
     留言表单（contact.html）
     ------------------------------------------------------------------------ */
  function initForm() {
    const form = $('#contact-form');
    if (!form) return;
    const statusEl = $('#form-status');
    const submitBtn = form.querySelector('button[type="submit"]');
    const submitLabel = submitBtn ? submitBtn.textContent : '';
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const mailTo = (STATE && STATE.contactPage && STATE.contactPage.mailTo) || 'hello@example.com';

    const setStatus = (msg, type, link) => {
      if (!statusEl) return;
      statusEl.hidden = false;
      statusEl.classList.remove('is-error', 'is-ok');
      if (type) statusEl.classList.add(type);
      statusEl.textContent = msg;
      if (link) {
        statusEl.appendChild(document.createTextNode(' '));
        const a = document.createElement('a');
        a.href = link.href;
        a.textContent = link.text;
        a.style.textDecoration = 'underline';
        statusEl.appendChild(a);
      }
    };

    form.addEventListener('input', (e) => {
      const el = e.target;
      if (el.getAttribute && el.getAttribute('aria-invalid') === 'true') el.removeAttribute('aria-invalid');
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = form.elements['full-name'];
      const email = form.elements['email'];
      const subject = form.elements['subject'];
      const message = form.elements['message'];
      const invalid = [];
      const missing = [];

      if (!name.value.trim()) { invalid.push(name); missing.push('名字'); }
      if (!emailRe.test(email.value.trim())) { invalid.push(email); missing.push('邮箱'); }
      if (!message.value.trim()) { invalid.push(message); missing.push('留言'); }

      [name, email, message].forEach((el) => el.removeAttribute('aria-invalid'));

      if (invalid.length) {
        invalid.forEach((el) => el.setAttribute('aria-invalid', 'true'));
        setStatus('还差一点点：请检查「' + missing.join('、') + '」是否填写正确。', 'is-error');
        invalid[0].focus();
        return;
      }

      const mailto = 'mailto:' + mailTo + '?subject=' + encodeURIComponent('来自个人网站的留言：' + (subject.value.trim() || '你好')) +
        '&body=' + encodeURIComponent('名字：' + name.value.trim() + '\n邮箱：' + email.value.trim() + '\n\n' + message.value.trim());

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '发送中…';
      }

      fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'text/plain' },
      }).then((res) => res.text().then((text) => ({ ok: res.ok, text: text.trim().toLowerCase() })))
        .then((result) => {
          if (result.ok && result.text === 'success') {
            setStatus('发送成功，信已经寄出，我会尽快回复你。', 'is-ok');
            form.reset();
          } else if (result.ok && result.text === 'error') {
            setStatus('邮件服务暂时没能寄出。', 'is-error', { href: mailto, text: '改用邮件客户端发送 →' });
          } else {
            setStatus('当前环境没有启用 PHP 邮件服务。', 'is-error', { href: mailto, text: '改用邮件客户端发送 →' });
          }
        }).catch(() => {
          setStatus('静态环境下无法直接提交表单。', 'is-error', { href: mailto, text: '改用邮件客户端发送 →' });
        }).finally(() => {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = submitLabel;
          }
        });
    });
  }

  /* ------------------------------------------------------------------------
     首页首屏「电量点阵」（#lie-field）
     ------------------------------------------------------------------------ */
  function initLieField(cfgIn) {
    const field = $('#lie-field');
    if (!field) return;
    const cfg = Object.assign({
      stateStand: '满格', stateMoving: '正在放电…', stateLie: '省电模式',
      btnStand: '切到省电', btnLie: '充满电',
    }, cfgIn || {});

    const canvas = $('#lie-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const stateEl = $('#lie-state');
    const valueEl = $('#lie-value');
    const meterEl = $('#lie-meter');
    const btn = $('#lie-btn');
    if (!ctx) return;

    const COLORS = ['#F3F4F8', '#F3F4F8', '#F3F4F8', '#F3F4F8', '#F3F4F8', '#F3F4F8', '#9D92FF', '#6EDCE6', '#FFD447'];
    let W = 0, H = 0, dpr = 1;
    let dots = [];
    let mode = 'stand';
    let rafId = 0;
    let lastTime = 0;
    let running = false;
    let visible = true;
    let displayValue = 12;
    let lastStateText = '';
    const pointer = { x: -9999, y: -9999, active: false };

    function makeRng(seed) {
      let s = seed >>> 0;
      return function () {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    }

    function buildDots() {
      const S = 420;
      const off = document.createElement('canvas');
      off.width = S;
      off.height = S;
      const octx = off.getContext('2d', { willReadFrequently: true });
      octx.fillStyle = '#fff';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.font = '400 ' + Math.round(S * 0.7) + 'px SmileySans, "PingFang SC", "Microsoft YaHei", sans-serif';
      octx.fillText('电', S / 2, S / 2 + S * 0.015);

      const data = octx.getImageData(0, 0, S, S).data;
      const step = 7;
      const pts = [];
      const top = 78;
      const bottom = 104;
      const availH = Math.max(80, H - top - bottom);
      const scale = Math.min(W / S, availH / S) * 0.98;
      const ox = (W - S * scale) / 2;
      const oy = top + (availH - S * scale) / 2;

      for (let y = 0; y < S; y += step) {
        const rowShift = (Math.round(y / step) % 2) ? step / 2 : 0;
        for (let x = 0; x < S; x += step) {
          const px = x + rowShift;
          if (px >= S) continue;
          const idx = (y * S + px) * 4;
          if (data[idx + 3] > 140) pts.push({ hx: ox + px * scale, hy: oy + y * scale });
        }
      }

      const n = pts.length;
      const rnd = makeRng(20261222);
      const order = pts.map((p, i) => i).sort((a, b) => pts[a].hx - pts[b].hx || pts[a].hy - pts[b].hy);
      const padX = W * 0.09;
      let uiTop = H - 96;
      const readoutEl = field.querySelector('.field__readout');
      const controlsEl = field.querySelector('.field__controls');
      if (readoutEl) uiTop = Math.min(uiTop, readoutEl.offsetTop);
      if (controlsEl) uiTop = Math.min(uiTop, controlsEl.offsetTop);
      const floorY = Math.max(H * 0.5, uiTop - 14);
      const maxHeap = Math.max(26, Math.min(60, H * 0.1));
      const lie = new Array(n);

      order.forEach((i, rank) => {
        const t = n > 1 ? rank / (n - 1) : 0.5;
        const lx = padX + t * (W - 2 * padX) + (rnd() - 0.5) * 5;
        const heap = 14 + maxHeap * Math.pow(Math.sin(Math.PI * t), 1.3);
        const ly = floorY - Math.pow(rnd(), 0.7) * heap;
        lie[i] = { lx, ly };
      });

      const baseR = Math.max(1.5, Math.min(W, H) * 0.0044);
      dots = pts.map((p, i) => {
        const lying = mode === 'lie';
        return {
          hx: p.hx, hy: p.hy, lx: lie[i].lx, ly: lie[i].ly,
          x: lying ? lie[i].lx : p.hx, y: lying ? lie[i].ly : p.hy,
          vx: 0, vy: 0,
          r: baseR * (0.82 + rnd() * 0.5),
          color: COLORS[Math.floor(rnd() * COLORS.length)],
          ph: rnd() * Math.PI * 2,
        };
      });
    }

    function snap() {
      const lying = mode === 'lie';
      dots.forEach((d) => {
        d.x = lying ? d.lx : d.hx;
        d.y = lying ? d.ly : d.hy;
        d.vx = 0;
        d.vy = 0;
      });
    }

    function updateReadout(prog) {
      const lying = mode === 'lie';
      const target = lying ? Math.round(18 + 80 * Math.min(1, Math.max(0, prog * 1.18))) : 12;
      displayValue += (target - displayValue) * 0.12;
      if (Math.abs(target - displayValue) < 0.4) displayValue = target;

      const shown = Math.round(displayValue);
      if (valueEl) valueEl.textContent = String(shown);
      if (meterEl) meterEl.style.width = Math.max(6, shown) + '%';

      const text = lying ? (prog > 0.82 ? cfg.stateLie : cfg.stateMoving) : cfg.stateStand;
      if (stateEl && text !== lastStateText) {
        lastStateText = text;
        stateEl.textContent = text;
      }
    }

    function draw(time, lying) {
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        ctx.fillStyle = d.color;
        ctx.globalAlpha = 0.94;
        const s = d.r * 2;
        const wobble = lying ? 0 : Math.sin(time * 1.6 + d.ph) * 0.9;
        ctx.fillRect(d.x - d.r, d.y - d.r + wobble, s, s);
      }
      ctx.globalAlpha = 1;
    }

    function step(now) {
      if (!lastTime) lastTime = now;
      const dt = Math.min(2.2, (now - lastTime) / 16.667);
      lastTime = now;
      const t = now / 1000;
      const lying = mode === 'lie';
      let sumProg = 0;

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const tx = lying ? d.lx : d.hx;
        const ty = lying ? d.ly : d.hy;
        const k = lying ? 0.022 : 0.055;
        const damp = lying ? 0.885 : 0.845;
        let ax = (tx - d.x) * k;
        let ay = (ty - d.y) * k;
        if (lying) ay += 0.045;

        if (pointer.active) {
          const dx = d.x - pointer.x;
          const dy = d.y - pointer.y;
          const dist2 = dx * dx + dy * dy;
          const R = 80;
          if (dist2 < R * R && dist2 > 1) {
            const dist = Math.sqrt(dist2);
            const f = (1 - dist / R) * 1.7;
            ax += (dx / dist) * f;
            ay += (dy / dist) * f;
          }
        }

        d.vx = (d.vx + ax * dt) * Math.pow(damp, dt);
        d.vy = (d.vy + ay * dt) * Math.pow(damp, dt);
        d.x += d.vx * dt;
        d.y += d.vy * dt;

        if (d.y > H - 6) {
          d.y = H - 6;
          d.vy *= -0.3;
        }

        const dh = Math.sqrt((d.hx - d.lx) * (d.hx - d.lx) + (d.hy - d.ly) * (d.hy - d.ly)) || 1;
        const done = Math.sqrt((d.x - d.lx) * (d.x - d.lx) + (d.y - d.ly) * (d.y - d.ly));
        sumProg += 1 - Math.min(1, done / dh);
      }

      const prog = dots.length ? sumProg / dots.length : 0;
      updateReadout(prog);
      draw(t, lying);

      if (running && visible && !document.hidden) rafId = requestAnimationFrame(step);
      else running = false;
    }

    function start() {
      if (isReduce()) {
        snap();
        const prog = mode === 'lie' ? 1 : 0;
        displayValue = mode === 'lie' ? 98 : 12;
        updateReadout(prog);
        displayValue = mode === 'lie' ? 98 : 12;
        if (valueEl) valueEl.textContent = String(displayValue);
        if (meterEl) meterEl.style.width = displayValue + '%';
        draw(0, mode === 'lie');
        return;
      }
      if (running) return;
      if (!visible || document.hidden) return;
      running = true;
      lastTime = 0;
      rafId = requestAnimationFrame(step);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(rafId);
    }

    function setMode(next) {
      mode = next;
      field.classList.toggle('is-lie', mode === 'lie');
      if (btn) {
        btn.textContent = mode === 'lie' ? cfg.btnLie : cfg.btnStand;
        btn.setAttribute('aria-pressed', mode === 'lie' ? 'true' : 'false');
      }
      lastTime = 0;
      start();
    }

    function resize(force) {
      const rect = field.getBoundingClientRect();
      const nw = Math.round(rect.width);
      const nh = Math.round(rect.height);
      if (!nw || !nh) return;
      if (!force && nw === W && nh === H) return;
      W = nw;
      H = nh;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildDots();
      draw(0, mode === 'lie');
      if (isReduce()) {
        const v = mode === 'lie' ? 98 : 12;
        displayValue = v;
        if (valueEl) valueEl.textContent = String(v);
        if (meterEl) meterEl.style.width = v + '%';
        if (stateEl) stateEl.textContent = mode === 'lie' ? cfg.stateLie : cfg.stateStand;
      }
    }

    if (btn) btn.addEventListener('click', () => setMode(mode === 'lie' ? 'stand' : 'lie'));
    canvas.addEventListener('click', () => setMode(mode === 'lie' ? 'stand' : 'lie'));

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    });
    canvas.addEventListener('pointerleave', () => { pointer.active = false; });

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => resize(false), 140);
    });

    if ('IntersectionObserver' in window) {
      const visIO = new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) start(); else stop();
      }, { threshold: 0.05 });
      visIO.observe(field);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop(); else start();
    });

    resize(true);

    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('400 100px SmileySans', '电'),
        document.fonts.ready,
      ]).then(() => {
        resize(true);
        if (mode === 'stand' && !isReduce()) {
          if (valueEl) valueEl.textContent = '12';
          if (meterEl) meterEl.style.width = '12%';
          if (stateEl) stateEl.textContent = cfg.stateStand;
        }
      }).catch(() => {});
    }

    lieApi = {
      setCfg(next) {
        Object.assign(cfg, next || {});
        if (btn) btn.textContent = mode === 'lie' ? cfg.btnLie : cfg.btnStand;
        lastStateText = '';
        if (stateEl && mode === 'stand') {
          stateEl.textContent = cfg.stateStand;
          lastStateText = cfg.stateStand;
        }
      },
    };

    start();
  }

  /* ------------------------------------------------------------------------
     取景框（首页摄影区 + 摄影页首屏）
     ------------------------------------------------------------------------ */
  function initViewfinder() {
    const wrap = $('#viewfinder');
    if (!wrap) return;
    const imgEl = $('#vfImg');
    const chip = $('#vfChip');
    const count = $('#vfCount');
    const title = $('#vfTitle');
    const sub = $('#vfSub');
    const exif = $('#vfExif');
    const note = $('#vfNote');
    const nextBtn = $('#vfNext');
    const ticksWrap = $('#vfTicks');
    if (!imgEl || !ticksWrap) return;

    const items = VIEWFINDER_ITEMS;

    let ticks = [];
    const DURATION = 6000;
    let index = -1;
    let token = 0;
    let timer = 0;
    let hovering = false;
    let focusing = false;

    function renderTicks() {
      ticksWrap.innerHTML = items.map((w, i) =>
        `<button type="button" data-vf="${i}" aria-label="查看第 ${i + 1} 帧：${esc(w.zh)}" aria-pressed="false"></button>`
      ).join('');
      ticks = $$('button', ticksWrap);
    }
    renderTicks();

    const preload = (i) => {
      if (!items.length) return;
      const w = items[(i + items.length) % items.length];
      if (!w) return;
      const pre = new Image();
      pre.src = w.full;
    };

    function fill(i, animate = true) {
      const w = items[i];
      if (!w) return;
      index = i;

      if (chip) chip.textContent = CATS[w.cat];
      if (count) count.textContent = `${pad2(i + 1)} / ${pad2(items.length)}`;
      if (title) title.textContent = w.zh;
      if (sub) sub.textContent = `${w.en} · ${w.place} · ${w.spot} · ${w.year}`;
      if (exif) exif.textContent = w.exif.join(' · ');
      if (note) note.textContent = w.desc;
      ticks.forEach((b, k) => {
        const on = k === i;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });

      const src = w.full;
      const my = ++token;

      if (!animate || isReduce()) {
        imgEl.classList.remove('is-switching');
        imgEl.src = src;
        imgEl.alt = w.alt;
      } else {
        imgEl.classList.add('is-switching');
        const pre = new Image();
        pre.onload = pre.onerror = () => {
          if (my !== token) return;
          imgEl.alt = w.alt;
          imgEl.src = src;
          const done = () => {
            if (my === token) imgEl.classList.remove('is-switching');
          };
          if (imgEl.decode) imgEl.decode().then(done, done);
          else setTimeout(done, 30);
        };
        pre.src = src;
      }

      preload(i + 1);
    }

    function stop() {
      if (timer) {
        clearInterval(timer);
        timer = 0;
      }
    }

    function start() {
      stop();
      if (!items.length || isReduce() || hovering || focusing || document.hidden) return;
      timer = setInterval(() => {
        if (hovering || focusing || document.hidden || !items.length) return;
        fill((index + 1) % items.length);
      }, DURATION);
    }

    function go(i) {
      if (!items.length) return;
      const next = ((i % items.length) + items.length) % items.length;
      if (next !== index) fill(next);
      start();
    }

    ticksWrap.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button[data-vf]') : null;
      if (btn) go(Number(btn.dataset.vf));
    });

    if (nextBtn) nextBtn.addEventListener('click', () => go(index + 1));

    wrap.addEventListener('mouseenter', () => { hovering = true; stop(); });
    wrap.addEventListener('mouseleave', () => { hovering = false; start(); });
    wrap.addEventListener('focusin', () => { focusing = true; stop(); });
    wrap.addEventListener('focusout', (e) => {
      if (!wrap.contains(e.relatedTarget)) {
        focusing = false;
        start();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else start();
    });
    if (motionQuery) {
      const onChange = () => {
        if (isReduce()) {
          token++;
          imgEl.classList.remove('is-switching');
          stop();
        } else {
          start();
        }
      };
      if (motionQuery.addEventListener) motionQuery.addEventListener('change', onChange);
      else if (motionQuery.addListener) motionQuery.addListener(onChange);
    }

    vfApi = {
      refresh() {
        token++;
        stop();
        index = -1;
        renderTicks();
        if (!items.length) {
          if (chip) chip.textContent = '';
          if (count) count.textContent = '00 / 00';
          if (title) title.textContent = '';
          if (sub) sub.textContent = '';
          if (exif) exif.textContent = '';
          if (note) note.textContent = '';
          imgEl.classList.remove('is-switching');
          imgEl.removeAttribute('src');
          return;
        }
        fill(0, false);
        start();
      },
    };

    if (items.length) {
      fill(0, false);
      start();
    }
  }

  /* ------------------------------------------------------------------------
     专题「向北的公路」：文案、路线图、规格表 + 横向画廊
     ------------------------------------------------------------------------ */
  function journeyTitleHtml(j) {
    const l1 = esc(j.titleLine1 || '');
    let l2 = esc(j.titleLine2 || '');
    const acc = esc(j.accent || '');
    if (acc) {
      const at = l2.indexOf(acc);
      if (at >= 0) l2 = `${l2.slice(0, at)}<span class="sun">${acc}</span>${l2.slice(at + acc.length)}`;
    }
    return `${l1}<br>${l2}`;
  }

  function routeSvgHtml(stops) {
    const pts = stops.map((s) => `${s.x},${s.y}`).join(' ');
    const dots = stops.map((s, i) => {
      const last = i === stops.length - 1;
      const r = last ? 5 : (i === 0 ? 3.5 : 3);
      return `<circle cx="${s.x}" cy="${s.y}" r="${r}" class="route__dot${last ? ' route__dot--end' : ''}"/>`;
    }).join('');
    const labels = stops.map((s) => {
      const right = s.x >= 292;
      const x = right ? 306 : s.x;
      const anchor = right ? 'end' : 'middle';
      const y = Math.max(26, Math.min(86, s.y + 18));
      return `<text x="${x}" y="${y}" text-anchor="${anchor}">${esc(s.name)}</text>`;
    }).join('');
    return `<line x1="12" y1="92" x2="308" y2="92" class="route__base"/><polyline points="${pts}" class="route__line"/>${dots}${labels}`;
  }

  function applyJourney(j) {
    const sec = $('#journey');
    if (!sec) return;
    const on = j.enabled && JOURNEY_ITEMS.length > 0;
    sec.hidden = !on;
    if (!on) return;

    const set = (sel, text) => {
      const el = $(sel);
      if (el) el.textContent = text;
    };
    set('#journeyMetaL', j.metaLeft);
    set('#journeyMetaR', j.metaRight);
    set('#journeyKicker', j.kicker);
    set('#journeyEn', j.en);
    set('#journeyDesc', j.desc);
    const title = $('#journeyTitle');
    if (title) title.innerHTML = journeyTitleHtml(j);

    const fig = $('#journeyRoute');
    const svg = $('#routeSvg');
    const stops = j.route.stops;
    if (fig && svg) {
      fig.hidden = stops.length === 0;
      if (stops.length) svg.innerHTML = routeSvgHtml(stops);
    }
    set('#routeCapL', j.route.capLeft);
    set('#routeCapR', j.route.capRight);

    const spec = $('#specTable');
    if (spec) {
      spec.hidden = j.specs.length === 0;
      spec.innerHTML = j.specs.map((s) => `<div><dt>${esc(s.k)}</dt><dd>${esc(s.v)}</dd></div>`).join('');
    }

    set('#journeyTotal', pad2(JOURNEY_ITEMS.length));

    const more = $('#journeyMore');
    if (more) {
      const show = !!j.moreFilter && !!j.moreText;
      more.hidden = !show;
      if (show) {
        more.dataset.moreFilter = j.moreFilter;
        set('#journeyMoreText', j.moreText);
      }
    }
  }

  function initJourney() {
    const rail = $('#journeyRail');
    const sec = $('#journey');
    if (!rail || !sec) return;

    const items = JOURNEY_ITEMS;

    function renderRail() {
      rail.innerHTML = items.map(({ work: w, w: width, r, drop }) => `
      <button class="journey-card${drop ? ' journey-card--drop' : ''} reveal" type="button" data-open="${esc(w.slug)}" style="--w:${width}px;--r:${r};--delay:${drop ? 90 : 0}ms" aria-label="查看大图：${esc(w.zh)}，${esc(w.place)}${esc(w.spot)}">
        <span class="journey-card__shot">
          <span class="journey-card__media">
            <img src="${esc(w.card)}" width="${w.cw}" height="${w.ch}" alt="${esc(w.alt)}" loading="lazy" decoding="async">
          </span>
          <span class="journey-card__hud">${w.no} / ${esc(w.year)} · ${esc(w.spot)}</span>
          <span class="vf-corners" aria-hidden="true"></span>
        </span>
        <span class="journey-card__cap">
          <span class="journey-card__names">
            <span class="journey-card__no">${w.no}</span>
            <strong class="journey-card__zh">${esc(w.zh)}</strong>
            <span class="journey-card__en">${esc(w.en)}</span>
          </span>
          <span class="journey-card__meta">${esc(w.exif[0])} · ${esc(w.exif[1])} · ${esc(w.exif[2])}</span>
        </span>
      </button>`).join('');
    }

    const prev = $('#journeyPrev');
    const next = $('#journeyNext');
    const bar = $('#journeyBar');
    const now = $('#journeyNow');

    const cards = () => $$('.journey-card', rail);
    const maxScroll = () => Math.max(0, rail.scrollWidth - rail.clientWidth);
    const padLeft = () => {
      const cs = getComputedStyle(rail);
      const sp = parseFloat(cs.scrollPaddingLeft);
      if (!Number.isNaN(sp)) return sp;
      return parseFloat(cs.paddingLeft) || 0;
    };

    function nearestIndex() {
      const list = cards();
      const max = maxScroll();
      if (rail.scrollLeft >= max - 2) return list.length - 1;
      const origin = rail.getBoundingClientRect().left + padLeft();
      let best = 0;
      let bestD = Infinity;
      list.forEach((c, i) => {
        const d = Math.abs(c.getBoundingClientRect().left - origin);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      return best;
    }

    function update() {
      const list = cards();
      if (!list.length) return;
      const max = maxScroll();
      const idx = nearestIndex();
      const frac = max > 0 ? Math.min(1, Math.max(0, rail.scrollLeft / max)) : 0;
      if (bar) bar.style.setProperty('--p', Math.max(0.06, frac).toFixed(4));
      if (now) now.textContent = pad2(idx + 1);
      if (prev) prev.disabled = rail.scrollLeft <= 2;
      if (next) next.disabled = rail.scrollLeft >= max - 2;
    }

    function targetFor(card) {
      const delta = card.getBoundingClientRect().left - rail.getBoundingClientRect().left;
      return Math.min(maxScroll(), Math.max(0, rail.scrollLeft + delta - padLeft()));
    }

    function step(dir) {
      const list = cards();
      const idx = nearestIndex();
      const target = Math.min(list.length - 1, Math.max(0, idx + dir));
      const card = list[target];
      if (!card) return;
      rail.scrollTo({ left: targetFor(card), behavior: isReduce() ? 'auto' : 'smooth' });
    }

    if (prev) prev.addEventListener('click', () => step(-1));
    if (next) next.addEventListener('click', () => step(1));

    rail.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        step(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        step(-1);
      }
    });

    rail.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    window.addEventListener('load', update);

    /* 鼠标拖拽（触摸交给原生滚动与 scroll-snap） */
    let drag = null;
    let suppressClick = false;

    rail.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (e.target instanceof Element && e.target.closest('.journey-card')) {
        drag = { id: e.pointerId, x: e.clientX, left: rail.scrollLeft, moved: false };
        suppressClick = false;
        if (rail.setPointerCapture) {
          try { rail.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
        }
      }
    });

    rail.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 4) {
        drag.moved = true;
        rail.classList.add('is-dragging');
      }
      if (drag.moved) {
        e.preventDefault();
        rail.scrollLeft = drag.left - dx;
      }
    });

    const endDrag = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const moved = drag.moved;
      drag = null;
      rail.classList.remove('is-dragging');
      if (moved) {
        suppressClick = true;
        const list = cards();
        const card = list[nearestIndex()];
        if (card) rail.scrollTo({ left: targetFor(card), behavior: isReduce() ? 'auto' : 'smooth' });
        setTimeout(() => { suppressClick = false; }, 60);
      }
    };

    rail.addEventListener('pointerup', endDrag);
    rail.addEventListener('pointercancel', endDrag);

    rail.addEventListener('click', (e) => {
      if (suppressClick) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    journeyApi = {
      refresh() {
        if (sec.hidden || !items.length) {
          rail.innerHTML = '';
          rail.scrollLeft = 0;
          return;
        }
        renderRail();
        rail.scrollLeft = 0;
        update();
      },
    };

    if (!sec.hidden && items.length) {
      renderRail();
      update();
    }
  }

  /* ------------------------------------------------------------------------
     大图灯箱（photo.html）
     ------------------------------------------------------------------------ */
  function initLightbox() {
    const lb = $('#lightbox');
    if (!lb) return;
    const el = {
      now: $('#lbNow'),
      total: $('#lbTotal'),
      cat: $('#lbCat'),
      close: $('#lbClose'),
      prev: $('#lbPrev'),
      next: $('#lbNext'),
      img: $('#lbImg'),
      title: $('#lbTitle'),
      en: $('#lbEn'),
      desc: $('#lbDesc'),
      exif: $('#lbExif'),
    };
    if (!el.img || !el.close) return;

    const all = WORKS;
    if (el.total) el.total.textContent = pad2(all.length);
    const bg = [$('.skip-link'), $('#site-header'), $('#main'), $('.site-footer'), $('#to-top')].filter(Boolean);
    const setBgInert = (on) => bg.forEach((n) => { n.inert = on; });

    let open = false;
    let idx = 0;
    let token = 0;
    let lastFocus = null;
    let hideTimer = 0;

    function exifRows(w) {
      return [
        ['焦段', w.exif[0]],
        ['光圈', w.exif[1]],
        ['快门', w.exif[2]],
        ['ISO', String(w.exif[3]).replace(/^ISO\s*/i, '')],
        ['地点', `${w.place} · ${w.spot}`],
        ['年份', w.year],
      ].map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    }

    function fill(i) {
      idx = ((i % all.length) + all.length) % all.length;
      const w = all[idx];

      el.now.textContent = pad2(idx + 1);
      el.cat.textContent = `${CATS[w.cat]} · ${w.place} · ${w.spot} · ${w.year}`;
      el.title.textContent = w.zh;
      el.en.textContent = w.en;
      el.desc.textContent = w.desc;
      el.exif.innerHTML = exifRows(w);
      el.img.alt = w.alt;

      const my = ++token;
      const src = w.full;
      el.img.classList.remove('is-loaded');

      const pre = new Image();
      pre.onload = pre.onerror = () => {
        if (my !== token) return;
        el.img.src = src;
        const done = () => {
          if (my === token) el.img.classList.add('is-loaded');
        };
        if (el.img.decode) el.img.decode().then(done, done);
        else setTimeout(done, 40);
      };
      pre.src = src;

      [idx + 1, idx - 1].forEach((k) => {
        const n = new Image();
        n.src = all[(k + all.length) % all.length].full;
      });
    }

    function openAt(slug, trigger) {
      const i = all.findIndex((w) => w.slug === slug);
      if (i < 0) return;
      if (!open) {
        const focused = document.activeElement;
        lastFocus = focused instanceof HTMLElement && focused !== document.body
          ? focused
          : (trigger instanceof HTMLElement ? trigger : null);
        open = true;
        clearTimeout(hideTimer);
        lb.hidden = false;
        void lb.offsetWidth;
        lb.classList.add('is-open');
        root.classList.add('is-locked');
        setBgInert(true);
      }
      fill(i);
      el.close.focus({ preventScroll: true });
    }

    function close() {
      if (!open) return;
      open = false;
      token++;
      lb.classList.remove('is-open');
      root.classList.remove('is-locked');
      setBgInert(false);
      const finish = () => {
        if (open) return;
        lb.hidden = true;
        el.img.classList.remove('is-loaded');
      };
      if (isReduce()) finish();
      else hideTimer = setTimeout(finish, 320);
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    }

    const step = (dir) => fill(idx + dir);

    el.close.addEventListener('click', close);
    if (el.prev) el.prev.addEventListener('click', () => step(-1));
    if (el.next) el.next.addEventListener('click', () => step(1));

    lb.addEventListener('click', (e) => {
      const t = e.target;
      if (t === lb || (t instanceof Element && (t.classList.contains('lightbox__stage') || t.classList.contains('lightbox__figure')))) {
        close();
      }
    });

    lb.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const focusables = $$('button:not([disabled])', lb).filter((n) => n.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (!open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        step(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        step(1);
      }
    });

    document.addEventListener('click', (e) => {
      const trigger = e.target instanceof Element ? e.target.closest('[data-open]') : null;
      if (!trigger) return;
      e.preventDefault();
      openAt(trigger.dataset.open, trigger);
    });

    lightboxApi = {
      refresh() {
        if (el.total) el.total.textContent = pad2(all.length);
        if (!all.length) {
          if (open) close();
          return;
        }
        if (open) fill(Math.min(idx, all.length - 1));
      },
    };
  }

  /* ------------------------------------------------------------------------
     博客：Markdown 渲染 + 列表页 / 文章页 / 首页最新文章
     （数据来自 data/blog.json；后台实时预览时由 postMessage 推送未保存的草稿）
     ------------------------------------------------------------------------ */
  const BLOG_COLORS = ['violet', 'cyan', 'sun', 'coral', 'ink'];
  const BLOG_PAGE_DEFAULT = {
    kicker: '博客', kickerEn: 'JOURNAL', title: '字里行间', intro: '',
    emptyTitle: '这里还没有文章', emptyText: '',
  };
  const BLOG_COLOR_NAMES = { violet: 'violet', cyan: 'cyan', sun: 'sun', coral: 'coral', ink: 'ink' };

  function normalizeBlog(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const pageIn = src.page && typeof src.page === 'object' ? src.page : {};
    const page = {};
    Object.keys(BLOG_PAGE_DEFAULT).forEach((k) => {
      page[k] = typeof pageIn[k] === 'string' ? pageIn[k] : BLOG_PAGE_DEFAULT[k];
    });
    const categories = (Array.isArray(src.categories) ? src.categories : [])
      .filter((c) => c && typeof c === 'object' && String(c.id == null ? '' : c.id).trim() && String(c.name == null ? '' : c.name).trim())
      .slice(0, 24)
      .map((c) => ({
        id: String(c.id).trim(),
        name: String(c.name).trim(),
        en: String(c.en == null ? '' : c.en).trim(),
        desc: String(c.desc == null ? '' : c.desc).trim(),
        color: BLOG_COLORS.indexOf(c.color) >= 0 ? c.color : 'violet',
      }));
    const catIds = new Set(categories.map((c) => c.id));
    const seen = new Set();
    const posts = [];
    (Array.isArray(src.posts) ? src.posts : []).forEach((p) => {
      if (!p || typeof p !== 'object' || posts.length >= 400) return;
      const slug = String(p.slug == null ? '' : p.slug).trim();
      if (!slug || seen.has(slug)) return;
      seen.add(slug);
      const rawTags = (Array.isArray(p.tags) ? p.tags : []).map((t) => String(t == null ? '' : t).trim()).filter(Boolean);
      posts.push({
        slug,
        title: String(p.title == null ? '' : p.title).trim() || '未命名文章',
        excerpt: String(p.excerpt == null ? '' : p.excerpt).trim(),
        category: catIds.has(String(p.category)) ? String(p.category) : (categories[0] ? categories[0].id : ''),
        tags: rawTags.filter((t, i) => rawTags.indexOf(t) === i).slice(0, 12),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '')) ? String(p.date) : '',
        cover: typeof p.cover === 'string' ? p.cover : '',
        coverW: Number(p.coverW) > 0 ? Math.round(Number(p.coverW)) : 0,
        coverH: Number(p.coverH) > 0 ? Math.round(Number(p.coverH)) : 0,
        featured: !!p.featured,
        content: String(p.content == null ? '' : p.content),
      });
    });
    return { page, categories, posts };
  }

  async function loadBlog() {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3000) : 0;
      const res = await fetch('data/blog.json', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      if (timer) clearTimeout(timer);
      if (res.ok) return normalizeBlog(await res.json());
    } catch (err) {
      /* 离线或 file:// 打开时按空博客处理 */
    }
    return normalizeBlog(null);
  }

  // 置顶在前，其余按日期从新到旧；同一天保持后台里的顺序
  function sortBlogPosts(posts) {
    return (Array.isArray(posts) ? posts : [])
      .map((p, i) => ({ p, i }))
      .sort((a, b) => (Number(b.p.featured) - Number(a.p.featured))
        || String(b.p.date || '').localeCompare(String(a.p.date || ''))
        || (a.i - b.i))
      .map((x) => x.p);
  }

  function blogCat(id) {
    const cats = BLOG && Array.isArray(BLOG.categories) ? BLOG.categories : [];
    return cats.find((c) => c.id === id) || { id: '', name: '未分类', en: 'POST', desc: '', color: 'ink' };
  }

  function fmtBlogDate(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || ''));
    return m ? `${m[1]}.${m[2]}.${m[3]}` : '';
  }

  function plainTextOfMd(md) {
    return String(md || '')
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

  function readingMinutes(md) {
    const len = String(md || '').replace(/\s+/g, '').length;
    return Math.max(1, Math.round(len / 380));
  }

  /* ---------- Markdown → HTML（先把所有文本转义，再按白名单语法生成标签） ---------- */

  function mdInline(src) {
    const s = String(src == null ? '' : src);
    const ESCAPABLE = /[\\`*_{}\[\]()#+\-.!|<>~]/;
    let out = '';
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '\n') {
        out = out.replace(/ +$/, '') + '<br>';
        i++;
        continue;
      }
      if (ch === '\\' && i + 1 < s.length && ESCAPABLE.test(s[i + 1])) {
        out += esc(s[i + 1]);
        i += 2;
        continue;
      }
      if (ch === '`') {
        const ticks = /^`+/.exec(s.slice(i))[0];
        const end = s.indexOf(ticks, i + ticks.length);
        if (end > -1 && s[end + ticks.length] !== '`') {
          let code = s.slice(i + ticks.length, end);
          if (code.length > 1 && code[0] === ' ' && code[code.length - 1] === ' ' && code.trim()) code = code.slice(1, -1);
          out += `<code>${esc(code)}</code>`;
          i = end + ticks.length;
          continue;
        }
      }
      if (ch === '!' && s[i + 1] === '[') {
        const m = /^!\[([^\]]*)\]\(([^)\s]+)\)/.exec(s.slice(i));
        if (m) {
          const url = safeHref(m[2].replace(/&amp;/g, '&'));
          if (url) out += `<img src="${esc(url)}" alt="${esc(m[1])}" loading="lazy" decoding="async">`;
          i += m[0].length;
          continue;
        }
      }
      if (ch === '[') {
        const m = /^\[((?:\\.|[^\]\\])*)\]\(([^)\s]+)\)/.exec(s.slice(i));
        if (m) {
          const url = safeHref(m[2].replace(/&amp;/g, '&'));
          const label = mdInline(m[1]);
          if (url) {
            const ext = /^https?:\/\//i.test(url);
            out += `<a href="${esc(url)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
          } else {
            out += label;
          }
          i += m[0].length;
          continue;
        }
      }
      if (ch === '*' && s[i + 1] === '*') {
        const m = /^\*\*((?:\\.|[^\\])+?)\*\*/.exec(s.slice(i));
        if (m) {
          out += `<strong>${mdInline(m[1])}</strong>`;
          i += m[0].length;
          continue;
        }
      }
      if (ch === '~' && s[i + 1] === '~') {
        const m = /^~~((?:\\.|[^\\])+?)~~/.exec(s.slice(i));
        if (m) {
          out += `<del>${mdInline(m[1])}</del>`;
          i += m[0].length;
          continue;
        }
      }
      if (ch === '*') {
        const m = /^\*([^*\n]+)\*/.exec(s.slice(i));
        if (m) {
          out += `<em>${mdInline(m[1])}</em>`;
          i += m[0].length;
          continue;
        }
      }
      out += esc(ch);
      i++;
    }
    return out;
  }

  const MD_HR_RE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
  const MD_TABLE_SEP_RE = /^ {0,3}\|?[ \t]*:?-{3,}:?[ \t]*(\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*$/;
  const MD_LIST_RE = /^( *)([-*+]|\d{1,3}[.)])([ \t]+)(.*)$/;

  function mdTableSep(lines, i) {
    return i + 1 < lines.length && lines[i].indexOf('|') >= 0 && MD_TABLE_SEP_RE.test(lines[i + 1]) && lines[i + 1].indexOf('-') >= 0;
  }

  function mdBlockStart(lines, i) {
    const l = lines[i];
    if (/^ {0,3}(`{3,}|~{3,})/.test(l) || /^ {0,3}#{1,6}\s/.test(l) || /^ {0,3}>/.test(l) || /^ {0,3}<iframe\b/i.test(l)) return true;
    if (MD_HR_RE.test(l) || MD_LIST_RE.test(l)) return true;
    return mdTableSep(lines, i);
  }

  function mdSplitRow(line) {
    let s = String(line).trim();
    if (s[0] === '|') s = s.slice(1);
    if (s[s.length - 1] === '|' && s[s.length - 2] !== '\\') s = s.slice(0, -1);
    const out = [];
    let cur = '';
    for (let k = 0; k < s.length; k++) {
      if (s[k] === '\\' && s[k + 1] === '|') {
        cur += '|';
        k++;
        continue;
      }
      if (s[k] === '|') {
        out.push(cur.trim());
        cur = '';
        continue;
      }
      cur += s[k];
    }
    out.push(cur.trim());
    return out;
  }

  function mdParseList(lines, start, base, ordered) {
    const items = [];
    let i = start;
    const indentOf = (l) => (/^ */.exec(l) || [''])[0].length;
    while (i < lines.length) {
      const m = MD_LIST_RE.exec(lines[i]);
      if (!m || m[1].length !== base || (/\d/.test(m[2]) !== ordered)) break;
      const contentIndent = base + m[2].length + m[3].length;
      const buf = [m[4]];
      i++;
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) {
          let k = i + 1;
          while (k < lines.length && !lines[k].trim()) k++;
          if (k < lines.length && indentOf(lines[k]) >= contentIndent) {
            buf.push('');
            i++;
            continue;
          }
          break;
        }
        const ind = indentOf(l);
        if (ind >= contentIndent) {
          buf.push(l.slice(contentIndent));
          i++;
          continue;
        }
        // 懒惰续行：普通文本直接接在上一行后面
        if (!mdBlockStart(lines, i)) {
          buf.push(l.trim());
          i++;
          continue;
        }
        break;
      }
      let inner = mdToHtml(buf.join('\n')).trim();
      const single = /^<p>([\s\S]*)<\/p>$/.exec(inner);
      if (single && single[1].indexOf('</p>') < 0) inner = single[1];
      items.push(`<li>${inner}</li>`);
      // 松散列表：跳过条目之间的空行，只要后面还是同级条目
      let k = i;
      while (k < lines.length && !lines[k].trim()) k++;
      if (k < lines.length) {
        const nm = MD_LIST_RE.exec(lines[k]);
        if (nm && nm[1].length === base && (/\d/.test(nm[2]) === ordered)) {
          i = k;
          continue;
        }
      }
      break;
    }
    const tag = ordered ? 'ol' : 'ul';
    return { html: `<${tag}>${items.join('')}</${tag}>`, next: i };
  }

  function mdToHtml(md) {
    const lines = String(md == null ? '' : md).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        i++;
        continue;
      }
      // 围栏代码块
      const fm = /^ {0,3}(`{3,}|~{3,})[ \t]*([a-zA-Z0-9+#._-]*)[ \t]*$/.exec(line);
      if (fm) {
        const ch = fm[1][0] === '`' ? '`' : '~';
        const closeRe = new RegExp('^ {0,3}' + (ch === '`' ? '`' : '~') + '{' + fm[1].length + ',}[ \\t]*$');
        const lang = fm[2] || '';
        const buf = [];
        i++;
        while (i < lines.length && !closeRe.test(lines[i])) {
          buf.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        const cls = lang ? ` class="language-${esc(lang.toLowerCase())}"` : '';
        out.push(`<div class="codeblock">${lang ? `<span class="prose__lang">${esc(lang.toUpperCase())}</span>` : ''}<pre><code${cls}>${esc(buf.join('\n'))}</code></pre></div>`);
        continue;
      }
      // 分隔线
      if (MD_HR_RE.test(line)) {
        out.push('<hr>');
        i++;
        continue;
      }
      // 标题（正文里的 # 最深映射到 h4，页面本身已有 h1）
      const hm = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(line);
      if (hm) {
        const lvl = Math.min(4, Math.max(2, hm[1].length));
        out.push(`<h${lvl}>${mdInline(hm[2])}</h${lvl}>`);
        i++;
        continue;
      }
      // 原始 iframe（仅放行 https 链接，尺寸做上限约束）
      if (/^ {0,3}<iframe\b/i.test(line)) {
        const tag = /<iframe\b[^>]*>/i.exec(line);
        const attrs = {};
        if (tag) {
          tag[0].replace(/([a-zA-Z-]+)\s*=\s*"([^"]*)"/g, (m, k, v) => {
            attrs[k.toLowerCase()] = v;
            return m;
          });
        }
        const src = safeHref(attrs.src || '');
        if (/^https:\/\//i.test(src)) {
          const w = Math.min(2400, Math.max(120, parseInt(attrs.width, 10) || 800));
          const h = Math.min(2400, Math.max(120, parseInt(attrs.height, 10) || 450));
          let host = '';
          try {
            host = new URL(src).hostname;
          } catch (err) {
            host = '';
          }
          out.push(`<figure class="prose__embed"><iframe src="${esc(src)}" title="嵌入内容：${esc(host)}" loading="lazy" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox" style="aspect-ratio:${w} / ${h}"></iframe><figcaption><a href="${esc(src)}" target="_blank" rel="noopener noreferrer">在新窗口打开 ${esc(host)} ↗</a></figcaption></figure>`);
          i++;
          while (i < lines.length && !/<\/iframe>/i.test(lines[i - 1])) {
            if (/<\/iframe>/i.test(lines[i])) {
              i++;
              break;
            }
            i++;
          }
          continue;
        }
      }
      // 引用
      if (/^ {0,3}>/.test(line)) {
        const buf = [];
        while (i < lines.length && /^ {0,3}>/.test(lines[i])) {
          buf.push(lines[i].replace(/^ {0,3}> ?/, ''));
          i++;
        }
        out.push(`<blockquote>${mdToHtml(buf.join('\n'))}</blockquote>`);
        continue;
      }
      // 表格
      if (mdTableSep(lines, i)) {
        const head = mdSplitRow(line);
        const aligns = mdSplitRow(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : (/-+:$/.test(c) ? 'right' : 'left')));
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].indexOf('|') >= 0) {
          rows.push(mdSplitRow(lines[i]));
          i++;
        }
        const cell = (tag, txt, k) => `<${tag}${aligns[k] && aligns[k] !== 'left' ? ` style="text-align:${aligns[k]}"` : ''}>${mdInline(txt || '')}</${tag}>`;
        const thead = `<thead><tr>${head.map((c, k) => cell('th', c, k)).join('')}</tr></thead>`;
        const tbody = `<tbody>${rows.map((r) => `<tr>${head.map((_, k) => cell('td', r[k], k)).join('')}</tr>`).join('')}</tbody>`;
        out.push(`<div class="tablewrap"><table>${thead}${tbody}</table></div>`);
        continue;
      }
      // 列表
      const lm = MD_LIST_RE.exec(line);
      if (lm) {
        const res = mdParseList(lines, i, lm[1].length, /\d/.test(lm[2]));
        out.push(res.html);
        i = res.next;
        continue;
      }
      // 普通段落
      const buf = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !mdBlockStart(lines, i)) {
        buf.push(lines[i]);
        i++;
      }
      out.push(`<p>${mdInline(buf.join('\n'))}</p>`);
    }
    return out.join('\n');
  }

  /* ---------- 卡片 / 特写 / 列表页 / 文章页 ---------- */

  function blogChip(cat, cls) {
    const c = cat || { name: '未分类', en: '', color: 'ink' };
    return `<span class="bchip bchip--${esc(BLOG_COLORS.indexOf(c.color) >= 0 ? c.color : 'ink')}${cls ? ' ' + cls : ''}">${esc(c.name)}${c.en ? ` <i>${esc(c.en)}</i>` : ''}</span>`;
  }

  function blogCoverHtml(post, no, extraCls) {
    const c = blogCat(post.category);
    const color = BLOG_COLORS.indexOf(c.color) >= 0 ? c.color : 'ink';
    if (post.cover) {
      const dims = post.coverW > 0 && post.coverH > 0 ? ` width="${post.coverW}" height="${post.coverH}"` : '';
      return `<span class="bcard__cover${extraCls ? ' ' + extraCls : ''}"><img src="${esc(post.cover)}"${dims} alt="" loading="lazy" decoding="async"><span class="bcard__cover-no" aria-hidden="true">${pad2(no)}</span></span>`;
    }
    return `<span class="bcard__cover bcard__cover--ph bcard__cover--${esc(color)}${extraCls ? ' ' + extraCls : ''}" aria-hidden="true"><em>${esc(c.en || 'POST')}</em><b>${pad2(no)}</b></span>`;
  }

  function blogCardHtml(post, no, variant) {
    const c = blogCat(post.category);
    const date = fmtBlogDate(post.date);
    const tags = post.tags.length ? post.tags.map((t) => `#${esc(t)}`).join(' ') : '';
    return `
      <article class="bcard${variant ? ' ' + variant : ''}">
        <a class="bcard__link" href="article.html?slug=${encodeURIComponent(post.slug)}">
          ${blogCoverHtml(post, no)}
          <span class="bcard__body">
            <span class="bcard__meta">${blogChip(c)}${date ? `<time datetime="${esc(post.date)}">${esc(date)}</time>` : ''}${post.featured ? '<span class="bcard__pin">置顶</span>' : ''}</span>
            <strong class="bcard__title">${esc(post.title)}</strong>
            ${post.excerpt ? `<span class="bcard__excerpt">${esc(post.excerpt)}</span>` : ''}
            <span class="bcard__foot"><span class="bcard__tags">${tags || '&nbsp;'}</span><span class="bcard__more">阅读 <i aria-hidden="true">→</i></span></span>
          </span>
        </a>
      </article>`;
  }

  function blogFeatureHtml(post) {
    const c = blogCat(post.category);
    const date = fmtBlogDate(post.date);
    const tags = post.tags.length ? post.tags.map((t) => `#${esc(t)}`).join(' ') : '';
    return `
      <a class="bfeature__link" href="article.html?slug=${encodeURIComponent(post.slug)}">
        <span class="bfeature__visual">
          ${blogCoverHtml(post, 1, 'bfeature__cover')}
          <span class="bfeature__pin">置顶 · FEATURED</span>
        </span>
        <span class="bfeature__copy">
          <span class="bfeature__meta">${blogChip(c)}${date ? `<time datetime="${esc(post.date)}">${esc(date)}</time>` : ''}<span class="bfeature__read">约 ${readingMinutes(post.content)} 分钟</span></span>
          <strong class="bfeature__title">${esc(post.title)}</strong>
          ${post.excerpt ? `<span class="bfeature__excerpt">${esc(post.excerpt)}</span>` : ''}
          <span class="bfeature__foot"><span class="bfeature__tags">${tags}</span><span class="text-link bfeature__cta">阅读全文 <i aria-hidden="true">→</i></span></span>
        </span>
      </a>`;
  }

  function blogMatches(post, q) {
    if (!q) return true;
    const c = blogCat(post.category);
    const hay = [post.title, post.excerpt, post.tags.join(' '), c.name, c.en, plainTextOfMd(post.content)].join(' ').toLowerCase();
    return q.split(/\s+/).filter(Boolean).every((w) => hay.indexOf(w) >= 0);
  }

  function renderBlogList() {
    const grid = $('#blogGrid');
    if (!grid || !BLOG) return;
    const cats = BLOG.categories;
    const sorted = sortBlogPosts(BLOG.posts);
    const counts = {};
    sorted.forEach((p) => {
      counts[p.category] = (counts[p.category] || 0) + 1;
    });
    if (BLOG_FILTER !== 'all' && !counts[BLOG_FILTER]) BLOG_FILTER = 'all';

    const filtersEl = $('#blogFilters');
    if (filtersEl) {
      const chips = [`<button class="filter${BLOG_FILTER === 'all' ? ' is-active' : ''}" type="button" data-bcat="all" aria-pressed="${BLOG_FILTER === 'all'}">全部<sup>${sorted.length}</sup></button>`];
      cats.forEach((c) => {
        if (!counts[c.id]) return;
        const on = BLOG_FILTER === c.id;
        chips.push(`<button class="filter${on ? ' is-active' : ''}" type="button" data-bcat="${esc(c.id)}" aria-pressed="${on}">${esc(c.name)}<sup>${counts[c.id]}</sup></button>`);
      });
      filtersEl.innerHTML = chips.join('');
    }
    const input = $('#blogSearch');
    if (input && document.activeElement !== input && input.value !== BLOG_QUERY) input.value = BLOG_QUERY;

    const q = BLOG_QUERY.trim().toLowerCase();
    const matched = sorted.filter((p) => (BLOG_FILTER === 'all' || p.category === BLOG_FILTER) && blogMatches(p, q));
    const meta = $('#blogMetaCount');
    if (meta) meta.textContent = `${pad2(sorted.length)} 篇 · ${pad2(cats.filter((c) => counts[c.id]).length)} 个分类`;
    const countEl = $('#blogCount');
    if (countEl) countEl.textContent = `显示 ${pad2(matched.length)} / ${pad2(sorted.length)} 篇`;

    let feature = null;
    let list = matched;
    const noFilter = BLOG_FILTER === 'all' && !q;
    if (noFilter && matched.length && matched[0].featured) {
      feature = matched[0];
      list = matched.slice(1);
    }
    const featEl = $('#blogFeature');
    if (featEl) {
      featEl.hidden = !feature;
      featEl.innerHTML = feature ? blogFeatureHtml(feature) : '';
    }
    grid.innerHTML = list.map((p) => blogCardHtml(p, sorted.indexOf(p) + 1)).join('');
    const emptyEl = $('#blogEmpty');
    if (emptyEl) emptyEl.hidden = matched.length > 0;
    const activeEl = $('#blogActive');
    if (activeEl) {
      const parts = [];
      if (BLOG_FILTER !== 'all') parts.push(`分类：${blogCat(BLOG_FILTER).name}`);
      if (q) parts.push(`关键词：${BLOG_QUERY.trim()}`);
      activeEl.hidden = !parts.length;
      activeEl.innerHTML = parts.length ? `<span>${esc(parts.join(' · '))}</span><button type="button" id="blogClear" class="blog-active__clear">清除 ×</button>` : '';
    }
  }

  function renderBlogArticle() {
    const rootEl = $('#article');
    if (!rootEl || !BLOG) return;
    let slug = '';
    try {
      slug = new URLSearchParams(location.search).get('slug') || '';
    } catch (err) {
      slug = '';
    }
    const sorted = sortBlogPosts(BLOG.posts);
    const post = sorted.find((p) => p.slug === slug);
    const nf = $('#articleNotFound');
    if (!post) {
      rootEl.hidden = true;
      if (nf) nf.hidden = false;
      document.title = '没有找到这篇文章 · 博客 · LINYAO 林爻';
      return;
    }
    rootEl.hidden = false;
    if (nf) nf.hidden = true;

    const c = blogCat(post.category);
    const date = fmtBlogDate(post.date);
    const idx = sorted.indexOf(post);
    const newer = idx > 0 ? sorted[idx - 1] : null;
    const older = idx < sorted.length - 1 ? sorted[idx + 1] : null;

    document.title = `${post.title} · 博客 · LINYAO 林爻`;
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', post.excerpt || post.title);

    const crumb = $('#articleCrumb');
    if (crumb) crumb.textContent = post.title;
    const meta = $('#articleMeta');
    if (meta) {
      meta.innerHTML = [
        blogChip(c),
        post.featured ? '<span class="bchip bchip--pin">置顶</span>' : '',
        date ? `<time datetime="${esc(post.date)}">${esc(date)}</time>` : '',
        `<span>约 ${readingMinutes(post.content)} 分钟读完</span>`,
        `<span class="article__meta-no">NO. ${pad2(sorted.length - idx)}</span>`,
      ].join('');
    }
    const titleEl = $('#article-title');
    if (titleEl) titleEl.textContent = post.title;
    const excerptEl = $('#articleExcerpt');
    if (excerptEl) {
      excerptEl.textContent = post.excerpt || '';
      excerptEl.hidden = !post.excerpt;
    }

    const coverFig = $('#articleCover');
    const coverImg = $('#articleCoverImg');
    if (coverFig && coverImg) {
      if (post.cover) {
        coverImg.src = post.cover;
        coverImg.alt = post.title;
        if (post.coverW > 0 && post.coverH > 0) {
          coverImg.setAttribute('width', String(post.coverW));
          coverImg.setAttribute('height', String(post.coverH));
        } else {
          coverImg.removeAttribute('width');
          coverImg.removeAttribute('height');
        }
        const capL = $('#articleCoverCap');
        if (capL) capL.textContent = `COVER / ${c.en || 'POST'}`;
        const capR = $('#articleCoverDim');
        if (capR) capR.textContent = post.coverW > 0 ? `${post.coverW} × ${post.coverH}` : '';
        coverFig.hidden = false;
      } else {
        coverFig.hidden = true;
      }
    }

    const body = $('#articleBody');
    if (body) {
      body.innerHTML = mdToHtml(post.content) || `<p class="prose__empty">${esc(c.name)}分类下的这篇文章还没有正文。</p>`;
    }
    const tagsEl = $('#articleTags');
    if (tagsEl) {
      tagsEl.hidden = !post.tags.length;
      tagsEl.innerHTML = post.tags.map((t) => `<span class="btag">#${esc(t)}</span>`).join('');
    }
    // 文章底部：分类 + 返回博客
    const footCat = $('#articleFootCat');
    if (footCat) {
      footCat.innerHTML = `<span class="article__foot-label">分类 / CATEGORY</span>${blogChip(c)}<strong>${esc(c.name)}</strong>${c.desc ? `<span class="article__foot-desc">${esc(c.desc)}</span>` : ''}`;
    }

    const pager = $('#articlePager');
    const prevEl = $('#articlePrev');
    const nextEl = $('#articleNext');
    if (pager && prevEl && nextEl) {
      const fill = (el, p, dir, label) => {
        if (!p) {
          el.hidden = true;
          return;
        }
        el.hidden = false;
        el.href = `article.html?slug=${encodeURIComponent(p.slug)}`;
        el.innerHTML = `<small>${dir} · ${label}</small><strong>${esc(p.title)}</strong>`;
      };
      fill(prevEl, newer, '← 上一篇', 'NEWER');
      fill(nextEl, older, '下一篇 →', 'OLDER');
      pager.hidden = !newer && !older;
      pager.classList.toggle('is-next-only', !newer && !!older);
      pager.classList.toggle('is-prev-only', !!newer && !older);
    }

    const relWrap = $('#articleRelatedWrap');
    const relEl = $('#articleRelated');
    if (relWrap && relEl) {
      const sameCat = sorted.filter((p) => p.slug !== post.slug && p.category === post.category);
      const others = sorted.filter((p) => p.slug !== post.slug && p.category !== post.category);
      const related = sameCat.concat(others).slice(0, 3);
      relWrap.hidden = related.length === 0;
      relEl.innerHTML = related.map((p) => blogCardHtml(p, sorted.indexOf(p) + 1)).join('');
    }
    safe('article-reveal', markAllInView);
  }

  function applyBlog(raw) {
    BLOG = normalizeBlog(raw);
    BLOG_READY = true;
    if (STATE) safe('blog-bind', () => applyBindings(STATE));
    if ($('#blogGrid')) safe('blog-list', renderBlogList);
    if ($('#article')) safe('blog-article', renderBlogArticle);
    safe('blog-reveal', markAllInView);
  }

  function initBlog() {
    const filtersEl = $('#blogFilters');
    if (filtersEl) {
      filtersEl.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('[data-bcat]') : null;
        if (!btn) return;
        BLOG_FILTER = btn.dataset.bcat || 'all';
        renderBlogList();
      });
    }
    const search = $('#blogSearch');
    if (search) {
      search.addEventListener('input', () => {
        BLOG_QUERY = search.value || '';
        renderBlogList();
      });
      search.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && search.value) {
          search.value = '';
          BLOG_QUERY = '';
          renderBlogList();
        }
      });
    }
    const reset = () => {
      BLOG_FILTER = 'all';
      BLOG_QUERY = '';
      if (search) search.value = '';
      renderBlogList();
    };
    const emptyBtn = $('#blogReset');
    if (emptyBtn) emptyBtn.addEventListener('click', reset);
    const grid = $('#blogGrid');
    if (grid) {
      grid.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('#blogClear') : null;
        if (btn) reset();
      });
    }
    const feat = $('#blogFeature');
    if (feat) {
      feat.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('#blogClear') : null;
        if (btn) reset();
      });
    }
    const active = $('#blogActive');
    if (active) active.addEventListener('click', reset);
  }

  /* ------------------------------------------------------------------------
     实时预览：被后台 iframe 嵌入时，通过 postMessage 接收未保存的草稿数据
     ------------------------------------------------------------------------ */
  const IS_PREVIEW = PREVIEW_EMBED;

  function workSig(w) {
    return [
      w.slug, w.zh, w.en, w.cat, w.place, w.spot, w.year, w.desc,
      w.card, w.full, w.alt, w.size, w.ratio, w.offset ? 1 : 0, w.cw, w.ch,
      (w.exif || []).join('|'),
    ].join('\u0001');
  }

  function markAllInView() {
    $$('.reveal, .skill-bar, .skill-card, [data-count]').forEach((el) => el.classList.add('is-inview'));
    $$('[data-count]').forEach((el) => {
      const target = Number(el.getAttribute('data-count'));
      const pad = Number(el.getAttribute('data-pad') || 0);
      if (Number.isFinite(target)) el.textContent = String(target).padStart(pad, '0');
    });
  }

  function applyData(raw) {
    const data = normalizeData(raw);
    if (!data) return;

    const prevVf = VIEWFINDER_ITEMS.map(workSig).join('\n');
    const prevJ = JSON.stringify(JOURNEY_ITEMS.map((it) => [it.slug, it.w, it.r, it.drop ? 1 : 0, workSig(it.work)]));

    STATE = data;
    WORKS.length = 0;
    data.works.forEach((w, i) => {
      w.no = pad2(i + 1);
      WORKS.push(w);
    });
    bySlug.clear();
    WORKS.forEach((w) => bySlug.set(w.slug, w));
    VIEWFINDER_ITEMS.length = 0;
    data.viewfinder.forEach((slug) => {
      const w = bySlug.get(slug);
      if (w) VIEWFINDER_ITEMS.push(w);
    });
    JOURNEY_ITEMS.length = 0;
    data.journey.frames.forEach((f) => {
      const w = bySlug.get(f.slug);
      if (w) JOURNEY_ITEMS.push({ ...f, work: w });
    });

    const nextVf = VIEWFINDER_ITEMS.map(workSig).join('\n');
    const nextJ = JSON.stringify(JOURNEY_ITEMS.map((it) => [it.slug, it.w, it.r, it.drop ? 1 : 0, workSig(it.work)]));

    // 板块顺序 / 显隐与导航排序（草稿改了布局时，预览里即时重排）
    safe('preview-layout', () => { applyNavOrder(data.nav); applyPageLayout(data.layout); });
    safe('preview-aggregate', () => applyAggregateMode(data));
    safe('preview-bind', () => applyBindings(data));
    safe('preview-works', renderWorks);
    safe('preview-filters', renderFilters);
    safe('preview-filter', () => {
      if ($('#filters')) applyFilter(ACTIVE_FILTER, { reveal: false });
    });
    safe('preview-journey-text', () => applyJourney(data.journey));
    if (vfApi && nextVf !== prevVf) safe('preview-viewfinder', () => vfApi.refresh());
    if (journeyApi && nextJ !== prevJ) safe('preview-journey', () => journeyApi.refresh());
    if (lightboxApi) safe('preview-lightbox', () => lightboxApi.refresh());
    if (lieApi) safe('preview-lie', () => lieApi.setCfg(data.home.hero.field));
    safe('preview-reveal', markAllInView);
    safe('preview-blog', () => {
      if ($('#blogGrid')) renderBlogList();
      if ($('#article')) renderBlogArticle();
    });
    // 文章页渲染时会按内容切换 hidden，这里再按 layout 配置确认一次（隐藏的板块保持隐藏）
    safe('preview-layout-assert', () => applyPageLayout(data.layout));
  }

  let LAST_SCROLL = '';

  function previewScroll(selector) {
    if (!IS_PREVIEW || !selector) return;
    LAST_SCROLL = selector;
    let el = null;
    try {
      el = $(selector);
    } catch (err) {
      el = null;
    }
    if (!el || el.hidden) return;
    // 站点样式开了 scroll-behavior: smooth；预览定位需要立即到位，先临时压掉平滑滚动
    const html = document.documentElement;
    const prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    const jump = (top) => {
      try {
        window.scrollTo({ top, left: 0, behavior: 'instant' });
      } catch (err) {
        window.scrollTo(0, top);
      }
    };
    if (el.id === 'top' || el.id === 'phero' || el.classList.contains('page-hero')) {
      jump(0);
    } else {
      const header = $('#site-header');
      const offset = (header ? header.getBoundingClientRect().height : 0) + 6;
      const y = el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0) - offset;
      jump(Math.max(0, y));
    }
    html.style.scrollBehavior = prevBehavior;
  }

  function initPreviewBridge() {
    if (!IS_PREVIEW) return;

    window.addEventListener('message', (e) => {
      // 只接受同源父窗口（后台预览 iframe）发来的消息，避免被第三方页面嵌入后改写内容
      if (e.source !== window.parent || e.origin !== location.origin) return;
      const msg = e.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'folio:preview-data') {
        const hasBlog = !!(msg.blog && typeof msg.blog === 'object');
        if (!STATE) {
          const pending = normalizeData(msg.data);
          if (pending) PENDING_PREVIEW = pending;
          if (hasBlog) PENDING_BLOG = msg.blog;
          return;
        }
        try {
          applyData(msg.data);
          if (hasBlog) applyBlog(msg.blog);
        } catch (err) {
          console.error('[folio] 预览更新失败：', err);
        }
      } else if (msg.type === 'folio:preview-scroll') {
        previewScroll(msg.selector);
      }
    });

    const ready = () => {
      try {
        window.parent.postMessage({ type: 'folio:preview-ready' }, location.origin);
      } catch (err) {
        /* 忽略 */
      }
    };
    if (document.readyState === 'complete') setTimeout(ready, 50);
    else window.addEventListener('load', () => setTimeout(ready, 50));
  }

  /* ------------------------------------------------------------------------
     聚合模式 · 点击高级动效（v2.9.0）
     - 离开：卡片所在矩形展开成全屏色幕（clip-path）+ 方形描边 → 编号 / 标题 HUD → 进度线 → 跳转
     - 到达：目标页用同一编号与颜色幕布短暂停留后向上揭开
     - 修饰键点击 / 新窗口链接 / prefers-reduced-motion 一律走浏览器默认行为
     ------------------------------------------------------------------------ */
  const AGG_ENTER_KEY = 'folio.enter';
  const AGG_ACCENTS = ['violet', 'cyan', 'sun', 'coral', 'light', 'ink'];
  const AGG_EASE = 'cubic-bezier(.76, 0, .24, 1)';

  function initAggregateMotion() {
    const sec = $('#aggregate');
    if (!sec) return;
    const grid = $('.agg__grid', sec);
    let busy = false;

    // 浏览器后退回到本页（bfcache）时清掉可能残留的叠加层
    window.addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      busy = false;
      $$('.agg-launch, .page-enter').forEach((n) => n.remove());
      if (grid) grid.classList.remove('is-launching');
      $$('.agg-card.is-launch-src', sec).forEach((n) => n.classList.remove('is-launch-src'));
      root.style.removeProperty('overflow');
    });

    sec.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a.agg-card[data-agg]') : null;
      if (!a || !sec.contains(a)) return;
      const href = safeHref(a.getAttribute('href'));
      if (!href) return;
      // 新窗口 / 站外链接交给浏览器
      if (a.target === '_blank' || (/^[a-z][a-z0-9+.-]*:/i.test(href) && href.indexOf(location.origin) !== 0)) return;
      // 减弱动效或正在播放时直接跳转
      if (isReduce() || busy) return;
      e.preventDefault();
      busy = true;

      const rect = a.getBoundingClientRect();
      const accent = AGG_ACCENTS.indexOf(a.getAttribute('data-accent')) >= 0 ? a.getAttribute('data-accent') : 'violet';
      const meta = {
        no: a.getAttribute('data-agg-no') || '',
        label: a.getAttribute('data-agg-label') || '',
        en: a.getAttribute('data-agg-en') || '',
        accent,
      };
      try {
        sessionStorage.setItem(AGG_ENTER_KEY, JSON.stringify({ ...meta, to: href, at: Date.now() }));
      } catch (err) { /* 隐私模式 / 禁用存储时忽略 */ }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const veil = document.createElement('div');
      veil.className = 'agg-launch';
      veil.dataset.accent = accent;
      veil.setAttribute('aria-hidden', 'true');
      veil.innerHTML = `
        <div class="agg-launch__dim"></div>
        <div class="agg-launch__curtain"></div>
        <div class="agg-launch__frame"></div>
        <span class="agg-launch__hint">ENTERING <i aria-hidden="true">→</i></span>
        <div class="agg-launch__hud">
          <span class="agg-launch__no">${esc(meta.no)}</span>
          <span class="agg-launch__copy"><strong>${esc(meta.label)}</strong><em>${esc(meta.en)}</em></span>
        </div>
        <div class="agg-launch__line"><i></i></div>`;
      document.body.appendChild(veil);

      const curtain = $('.agg-launch__curtain', veil);
      const frame = $('.agg-launch__frame', veil);
      const line = $('.agg-launch__line i', veil);
      const canAnimate = typeof curtain.animate === 'function';
      const fromClip = `inset(${rect.top}px ${Math.max(0, vw - rect.right)}px ${Math.max(0, vh - rect.bottom)}px ${rect.left}px)`;

      if (grid) grid.classList.add('is-launching');
      a.classList.add('is-launch-src');
      root.style.overflow = 'hidden';

      if (canAnimate) {
        curtain.style.clipPath = fromClip;
        curtain.animate([{ clipPath: fromClip }, { clipPath: 'inset(0px 0px 0px 0px)' }], { duration: 560, easing: AGG_EASE, fill: 'forwards' });
        frame.style.cssText = `left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`;
        frame.animate([
          { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, opacity: 1 },
          { left: '0px', top: '0px', width: `${vw}px`, height: `${vh}px`, opacity: 0 },
        ], { duration: 560, easing: AGG_EASE, fill: 'forwards' });
        if (line && typeof line.animate === 'function') {
          line.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 760, delay: 220, easing: 'cubic-bezier(.3, .7, .2, 1)', fill: 'both' });
        }
      }
      requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.add('is-hud')));
      setTimeout(() => { window.location.href = href; }, canAnimate ? 840 : 120);
    });
  }

  // 到达页入场：读取上一步写入的编号 / 颜色，用整屏幕布停留片刻后向上揭开
  function initEnterVeil() {
    if (PREVIEW_EMBED || isReduce()) return;
    let payload = null;
    try {
      const raw = sessionStorage.getItem(AGG_ENTER_KEY);
      if (raw) {
        sessionStorage.removeItem(AGG_ENTER_KEY);
        payload = JSON.parse(raw);
      }
    } catch (err) {
      payload = null;
    }
    if (!payload || typeof payload !== 'object') return;
    if (!payload.at || Date.now() - Number(payload.at) > 6000) return;
    const page = document.body ? document.body.getAttribute('data-page') || '' : '';
    const want = String(payload.to || '').split('#')[0].split('?')[0];
    if (page && want && want !== `${page}.html`) return;

    const accent = AGG_ACCENTS.indexOf(payload.accent) >= 0 ? payload.accent : 'violet';
    const veil = document.createElement('div');
    veil.className = 'page-enter';
    veil.dataset.accent = accent;
    veil.setAttribute('aria-hidden', 'true');
    veil.innerHTML = `
      <div class="page-enter__curtain">
        <span class="page-enter__no">${esc(payload.no || '')}</span>
        <span class="page-enter__copy"><strong>${esc(payload.label || '')}</strong><em>${esc(payload.en || '')}</em></span>
      </div>`;
    document.body.appendChild(veil);

    const curtain = veil.firstElementChild;
    const done = () => { if (veil.parentNode) veil.parentNode.removeChild(veil); };
    if (!curtain || typeof curtain.animate !== 'function') { done(); return; }
    const anim = curtain.animate([
      { transform: 'translateY(0)' },
      { transform: 'translateY(-101%)' },
    ], { duration: 620, delay: 180, easing: AGG_EASE, fill: 'both' });
    anim.addEventListener('finish', done);
    setTimeout(done, 1800);
  }

  /* ------------------------------------------------------------------------
     启动
     ------------------------------------------------------------------------ */
  function boot(data) {
    STATE = data;
    WORKS = data.works;
    WORKS.forEach((w, i) => { w.no = pad2(i + 1); });
    bySlug = new Map(WORKS.map((w) => [w.slug, w]));
    VIEWFINDER_ITEMS = data.viewfinder.map((slug) => bySlug.get(slug)).filter(Boolean);
    JOURNEY_ITEMS = data.journey.frames.map((f) => ({ ...f, work: bySlug.get(f.slug) })).filter((f) => f.work);

    safe('layout', () => { applyNavOrder(data.nav); applyPageLayout(data.layout); });
    safe('aggregate-mode', () => applyAggregateMode(data));
    safe('bind', () => applyBindings(data));
    safe('works', renderWorks);
    safe('filters', renderFilters);
    safe('journey-text', () => applyJourney(data.journey));
    safe('journey', initJourney);
    safe('reveal', initReveal);
    safe('filters-events', initFilters);
    safe('viewfinder', initViewfinder);
    safe('lightbox', initLightbox);
    safe('header', initHeader);
    safe('menu', initMenu);
    safe('copy', initCopy);
    safe('to-top', initToTop);
    safe('year', initYear);
    safe('clock', initClock);
    safe('form', initForm);
    safe('lie', () => initLieField(data.home.hero.field));
    safe('blog-init', initBlog);
    safe('aggregate-motion', initAggregateMotion);
    safe('blog-render', () => {
      if ($('#blogGrid')) renderBlogList();
      if ($('#article')) renderBlogArticle();
    });
    safe('layout-assert', () => applyPageLayout(data.layout));
  }

  // 摄影页标题入场（不等数据加载，尽快开始）
  setTimeout(() => root.classList.add('is-ready'), 110);

  initPreviewBridge();
  // 到达页入场幕布尽量在第一帧绘制前挂上（defer 脚本在解析结束后、首次绘制前执行）
  safe('enter-veil', initEnterVeil);

  loadData().then((data) => {
    if (data) boot(data);
    if (PENDING_BLOG) {
      const pendingBlog = PENDING_BLOG;
      PENDING_BLOG = null;
      safe('preview-blog-pending', () => applyBlog(pendingBlog));
    }
    if (PENDING_PREVIEW) {
      const pending = PENDING_PREVIEW;
      PENDING_PREVIEW = null;
      safe('preview-pending', () => applyData(pending));
      if (LAST_SCROLL) previewScroll(LAST_SCROLL);
    }
  });

  loadBlog().then((blog) => {
    if (!BLOG_READY) safe('blog-load', () => applyBlog(blog));
  });
})();
