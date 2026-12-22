/*
 * kaoyan-reader 渲染与交互逻辑
 * 首页（data-page="home"）与阅读器（data-page="article"）共用本文件。
 * 依赖（全部经典 script 全局变量，兼容 file:// 双击与 GitHub Pages）：
 *   js/data/articles.js   -> window.ARTICLES      精读文章
 *   js/data/books.js      -> window.BOOKS         外刊书架清单（Node 脚本产物）
 *   js/data/dictionary.js -> window.SIMPLE_DICT / window.IRREGULAR_FORMS（阅读器页）
 *   js/vendor/            -> window.ePub / pdfjsLib / EbookParser（本地化解析库，无 CDN）
 *
 * 安全限制备注：浏览器在 file:// / GitHub Pages 下都不能遍历本地磁盘目录
 * （D:\english-magazine\...\01_economist 之类）。网页端只能由用户通过
 * <input type="file"> 主动选择单个文件并在浏览器内解析；批量扫描请单独运行
 * scripts/scan-economist.js（Node 脚本，独立于静态网页）。
 * 图片扫描版 PDF、DRM 加密电子书、HUFF/CDIC 压缩 MOBI 无文字层，无法提取文字。
 * 任何导入都只生成「草稿」，必须人工校验、完善生词 / 长难句 / 短语 /
 * 考研习题 / 翻译后才能上线使用。
 *
 * v0.5 备注：草稿可在 draft.html 由可选的本地 AI 代理一键生成译文 + 4 题；
 * api-proxy/server.js（密钥在 api-proxy/.env，已 gitignore；此处与所有前端
 * 静态资源都不含密钥）。书架导出状态 textStatus 由 --export-text 写入，
 * 旧版 books.js 缺省时回退 hasText，保证向后兼容。
 */
(function () {
  'use strict';

  var DICT = (window.SIMPLE_DICT && typeof window.SIMPLE_DICT === 'object') ? window.SIMPLE_DICT : {};
  var IRREG = (window.IRREGULAR_FORMS && typeof window.IRREGULAR_FORMS === 'object') ? window.IRREGULAR_FORMS : {};
  var THEME_KEY = 'kaoyan-reader:theme';
  var LOOKUP_KEY = 'kaoyan-reader:lookup';
  var DRAFTS_KEY = 'kaoyan-reader:drafts';
  var LAST_BOOK_KEY = 'kaoyan-reader:last-book';
  var LETTERS = ['A', 'B', 'C', 'D'];
  var Q_TYPES = ['细节题', '推理判断题', '主旨态度题', '词义猜测题'];
  var DRAFT_NOTE = '导入草稿：必须人工校验原文，补全生词、长难句、短语、考研习题与翻译后才能上线使用。';

  /* 按题型的应试技巧与定位方法：旧文章没有 tip / thinking 字段时兜底使用 */
  var TYPE_TIPS = {
    '细节题': '细节题先找题干关键词（专有名词、数字、比较级），回原文定位后做同义替换比对；正确项往往是原文的 paraphrase，与原文字面越像越要警惕。',
    '推理判断题': '推理题的答案必须能从原文推出，但不能推过头；优先找转折词、评价性形容词与段尾结论句，排除「原文没说但听起来合理」的选项。',
    '主旨态度题': '态度题抓评价性形容词、副词与转折词，四个选项用考研标准态度词（positive / negative / critical / skeptical / objective / neutral 等）；委婉语气不等于 neutral。',
    '词义猜测题': '词义猜测不靠词汇量，靠上下文的并列、转折、因果与搭配宾语；同段出现的原词常被拿来当干扰项，务必做逻辑推断。'
  };
  var TYPE_THINKING = {
    '细节题': '用题干定位词锁定段落与句子，再逐词比对选项与定位句的同义替换，确认范围、时态、主体三者一致。',
    '推理判断题': '先确定题目对应的段落范围，再看作者在该范围内的评价与转折，推出「言外之意」但停在原文证据可支撑的边界内。',
    '主旨态度题': '串读各段首末句，归纳作者反复强调的对象与褒贬色彩，再与标准态度词逐一比对。',
    '词义猜测题': '把生词放回原句，找并列 / 对照 / 因果信号与搭配对象，用上下文反推词义，再反向代入验证。'
  };

  var state = {
    article: null,
    answers: {},
    submitted: false,
    speech: true,
    lookup: 'all',
    variantMap: new Map(),
    keyWords: new Set(),
    openTranslations: new Set(),
    observer: null,
    draft: null,
    ebook: null,
    filter: 'all',
    query: '',
    bookFilter: 'all',
    bookQuery: ''
  };
  var ARTICLES = loadArticles();

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escapeRe(value) { return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function attrValue(value) { return String(value).replace(/["\\]/g, '\\$&'); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function getParam(name) {
    try { return new URLSearchParams(window.location.search).get(name); }
    catch (e) { return null; }
  }
  function scrollTo(el) { if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function storeGet(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
  function storeSet(key, val) { try { window.localStorage.setItem(key, val); } catch (e) { /* file:// 下可能被禁用 */ } }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function slug(s, max) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, max || 40) || 'article';
  }

  /* ---------------- 文章数据：合并本机草稿，向后兼容 ---------------- */
  function loadArticles() {
    var base = Array.isArray(window.ARTICLES) ? window.ARTICLES.slice() : [];
    var drafts = [];
    try {
      var raw = storeGet(DRAFTS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) drafts = parsed.filter(function (d) { return d && d.id; });
      }
    } catch (e) { drafts = []; }
    var ids = new Set(base.map(function (a) { return a.id; }));
    drafts.forEach(function (d) { if (!ids.has(d.id)) { base.push(d); ids.add(d.id); } });
    return base;
  }
  function saveDraft(draft) {
    var drafts = [];
    try {
      var raw = storeGet(DRAFTS_KEY);
      if (raw) { var p = JSON.parse(raw); if (Array.isArray(p)) drafts = p; }
    } catch (e) { drafts = []; }
    drafts = drafts.filter(function (d) { return !d || d.id !== draft.id; });
    drafts.push(draft);
    storeSet(DRAFTS_KEY, JSON.stringify(drafts));
    ARTICLES.push(draft);
  }
  function categoryOf(a) {
    if (a && a.category) return a.category;
    return /economist/i.test((a && a.source) || '') ? 'economist' : '考研精读';
  }

  /* ---------------- 主题与查词开关（localStorage 持久化） ---------------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var btn = $('#theme-toggle');
    if (btn) {
      var isEye = theme === 'eye';
      btn.textContent = isEye ? '标准模式' : '护眼模式';
      btn.setAttribute('aria-pressed', isEye ? 'true' : 'false');
    }
  }
  function initTheme() {
    var saved = storeGet(THEME_KEY) || 'standard';
    applyTheme(saved === 'eye' ? 'eye' : 'standard');
    var btn = $('#theme-toggle');
    if (btn) btn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'eye' ? 'standard' : 'eye';
      applyTheme(next);
      storeSet(THEME_KEY, next);
    });
  }
  function applyLookup(mode) {
    state.lookup = mode === 'all' ? 'all' : 'key';
    var btn = $('#lookup-toggle');
    if (btn) {
      btn.textContent = state.lookup === 'all' ? '查词：全部单词' : '查词：仅生词';
      btn.setAttribute('aria-pressed', state.lookup === 'all' ? 'true' : 'false');
      btn.title = state.lookup === 'all' ? '当前：任意单词可点击查词，点击切换为仅预先生词' : '当前：仅预先生词可点击，点击切换为全部单词查词';
    }
  }
  function initLookup() {
    applyLookup(storeGet(LOOKUP_KEY) || 'all');
    var btn = $('#lookup-toggle');
    if (btn) btn.addEventListener('click', function () {
      applyLookup(state.lookup === 'all' ? 'key' : 'all');
      storeSet(LOOKUP_KEY, state.lookup);
      if (state.article) {
        renderParagraphs(state.article);
        initObserver();
      }
      var panel = $('#dict-panel');
      if (panel) panel.hidden = true;
    });
  }

  /* ---------------- 词形归一与内置词典查询 ---------------- */
  function variants(base) {
    var out = new Set([base]);
    var add = function (s) { if (s && s.length > 2) out.add(s); };
    var last = base.slice(-1);
    var closed = /[^aeiou][aeiou][bdgklmnprstvz]$/.test(base);
    add(base + 's');
    if (/(s|x|z|ch|sh|o)$/.test(base)) add(base + 'es');
    if (/[^aeiou]y$/.test(base)) add(base.slice(0, -1) + 'ies');
    add(/e$/.test(base) ? base.slice(0, -1) + 'ing' : base + 'ing');
    add(/e$/.test(base) ? base + 'd' : base + 'ed');
    if (/[^aeiou]y$/.test(base)) add(base.slice(0, -1) + 'ied');
    if (closed) { add(base + last + 'ing'); add(base + last + 'ed'); }
    add(base + 'ness'); add(base + 'ly');
    return Array.from(out);
  }
  function buildVariantMap(words) {
    var map = new Map(), keys = new Set();
    (words || []).forEach(function (w) {
      var base = String(w.word || '').toLowerCase().trim();
      if (!base) return;
      keys.add(base);
      variants(base).forEach(function (v) { if (!map.has(v)) map.set(v, base); });
    });
    state.variantMap = map;
    state.keyWords = keys;
    return map;
  }
  /* 规则变形还原候选（不规则变形由 IRREGULAR_FORMS 反查） */
  function stemCandidates(w) {
    var out = [w];
    var push = function (s) { if (s && s.length > 1 && out.indexOf(s) < 0) out.push(s); };
    if (/ies$/.test(w)) push(w.slice(0, -3) + 'y');
    if (/ied$/.test(w)) push(w.slice(0, -3) + 'y');
    if (/(ches|shes|xes|zes|oes|sses)$/.test(w)) push(w.slice(0, -2));
    if (/s$/.test(w) && !/ss$/.test(w)) push(w.slice(0, -1));
    if (/ed$/.test(w)) { push(w.slice(0, -2)); push(w.slice(0, -1)); }
    if (/ing$/.test(w)) {
      push(w.slice(0, -3));
      push(w.slice(0, -3) + 'e');
      var body = w.slice(0, -3);
      if (/(.)\1$/.test(body) && body.length > 3) push(body.slice(0, -1));
    }
    if (/ly$/.test(w)) push(w.slice(0, -2));
    if (/ness$/.test(w)) push(w.slice(0, -4));
    return out;
  }
  /* 词形归一：优先不规则表，其次预定义变体索引，最后按规则候选命中词典 */
  function normalizeWord(word) {
    var w = String(word || '').toLowerCase().replace(/[’]/g, "'").replace(/'/g, '');
    if (!w) return '';
    if (IRREG[w]) return IRREG[w];
    if (state.variantMap.has(w)) return state.variantMap.get(w);
    if (DICT[w] || state.keyWords.has(w)) return w;
    var cands = stemCandidates(w);
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      if (DICT[c] || state.keyWords.has(c)) return c;
      if (IRREG[c] && (DICT[IRREG[c]] || state.keyWords.has(IRREG[c]))) return IRREG[c];
    }
    return w;
  }
  function dictLookup(word) {
    var raw = String(word || '').toLowerCase().replace(/[’]/g, "'").replace(/'/g, '');
    var cands = [raw];
    if (IRREG[raw]) cands.push(IRREG[raw]);
    stemCandidates(raw).forEach(function (c) {
      cands.push(c);
      if (IRREG[c]) cands.push(IRREG[c]);
    });
    for (var i = 0; i < cands.length; i++) {
      var c = cands[i];
      if (DICT[c]) return { head: c, raw: raw, entry: DICT[c], inflected: c !== raw };
    }
    return null;
  }

  /* ---------------- 正文高亮（任意单词可点击） ---------------- */
  function highlightText(text) {
    var s = String(text || '');
    var re = /([A-Za-z]+(?:['’\-][A-Za-z]+)*)/g;
    var out = '', last = 0, m;
    var all = state.lookup === 'all';
    while ((m = re.exec(s)) !== null) {
      out += escapeHtml(s.slice(last, m.index));
      var raw = m[0];
      var low = raw.toLowerCase().replace(/[’]/g, "'").replace(/'/g, '');
      var base = normalizeWord(low);
      if (state.keyWords.has(base)) {
        out += '<mark class="word is-key" data-word="' + escapeHtml(base) + '">' + escapeHtml(raw) + '</mark>';
      } else if (all) {
        out += '<span class="word is-plain" data-word="' + escapeHtml(base) + '">' + escapeHtml(raw) + '</span>';
      } else {
        out += escapeHtml(raw);
      }
      last = re.lastIndex;
    }
    out += escapeHtml(s.slice(last));
    return out;
  }

  /* ---------------- 首页：搜索 / 来源筛选 / 卡片 ---------------- */
  function matchesQuery(a, q) {
    if (!q) return true;
    return [a.title, a.source, a.topic, a.author, a.date, a.level].join(' ').toLowerCase().indexOf(q) >= 0;
  }
  function cardHtml(a) {
    var cat = categoryOf(a);
    var isDraft = a.status === 'draft';
    return '<a class="article-card" href="article.html?id=' + encodeURIComponent(a.id) + '">' +
      '<h3 class="card-title">' + escapeHtml(a.title) + '</h3>' +
      '<div class="card-byline">' + escapeHtml(a.source || '') + (a.author ? ' · ' + escapeHtml(a.author) : '') + '</div>' +
      '<div class="card-tags">' +
        '<span class="tag tag-source" data-source="' + escapeHtml(cat) + '">' + escapeHtml(a.source || '未标注来源') + '</span>' +
        '<span class="tag tag-topic">' + escapeHtml(a.topic || '待补充') + '</span>' +
        '<span class="tag tag-level">' + escapeHtml(a.level || '待评级') + '</span>' +
        '<span class="tag tag-words">' + escapeHtml(a.wordCount || 0) + ' 词</span>' +
        '<span class="tag tag-date">' + escapeHtml(a.date || '') + '</span>' +
        (isDraft ? '<span class="tag tag-draft">草稿</span>' : '') +
      '</div>' +
      '<div class="card-foot">进入阅读器 →</div>' +
    '</a>';
  }
  function renderHome() {
    var grid = $('#article-grid');
    if (!grid) return;
    var list = ARTICLES.filter(function (a) {
      return matchesQuery(a, state.query) && (state.filter === 'all' || categoryOf(a) === state.filter);
    });
    grid.innerHTML = list.map(cardHtml).join('');
    var count = $('#article-count');
    if (count) count.textContent = list.length === ARTICLES.length ? ARTICLES.length + ' 篇' : list.length + ' / ' + ARTICLES.length + ' 篇';
    $('#empty-hint').hidden = ARTICLES.length !== 0;
    $('#no-match-hint').hidden = !(ARTICLES.length > 0 && list.length === 0);
  }
  /* ---------------- 首页：外刊书架（Node 扫描产物 window.BOOKS） ----------------
   * textStatus 由 --export-text 写入：ready / not-exported / parse-fail。
   * 旧版 books.js 没有该字段时回退到 hasText，保证向后兼容。 */
  function bookTextStatus(b) {
    if (b.textStatus === 'ready' || b.textStatus === 'not-exported' || b.textStatus === 'parse-fail') return b.textStatus;
    return b.hasText ? 'ready' : 'not-exported';
  }
  function bookCardHtml(b) {
    var cover = b.cover
      ? '<img class="book-cover-img" src="' + escapeHtml(b.cover) + '" alt="' + escapeHtml(b.title) + ' 封面" loading="lazy">'
      : '<div class="book-cover-fallback"><span>THE</span><strong>ECONOMIST</strong><em>' + escapeHtml(b.date || '') + '</em></div>';
    return '<a class="book-card" href="book.html?id=' + encodeURIComponent(b.id) + '">' +
      '<div class="book-cover">' + cover + '</div>' +
      '<div class="book-card-body">' +
        '<h3 class="book-card-title">' + escapeHtml(b.title || b.bookTitle) + '</h3>' +
        '<div class="card-byline">' + escapeHtml(b.source || '') + (b.author ? ' · ' + escapeHtml(b.author) : '') + '</div>' +
        '<div class="card-tags">' +
          '<span class="tag tag-format">' + escapeHtml(String(b.format || '').toUpperCase()) + '</span>' +
          '<span class="tag tag-date">' + escapeHtml(b.date || '') + '</span>' +
          '<span class="tag tag-words">' + escapeHtml(b.chapterCount || 0) + ' 章</span>' +
          (bookTextStatus(b) === 'ready'
            ? '<span class="tag tag-ready" data-text-status="ready">正文已导出</span>'
            : '<span class="tag tag-draft" data-text-status="' + bookTextStatus(b) + '">未导出</span>') +
        '</div>' +
        '<div class="card-foot">浏览全书 →</div>' +
      '</div></a>';
  }
  function renderBooks() {
    var grid = $('#bookshelf-grid');
    if (!grid) return;
    var books = Array.isArray(window.BOOKS) ? window.BOOKS : [];
    var q = state.bookQuery;
    var list = books.filter(function (b) {
      var hay = [b.title, b.bookTitle, b.source, b.date, b.author, b.format].join(' ').toLowerCase();
      return (!q || hay.indexOf(q) >= 0) && (state.bookFilter === 'all' || b.format === state.bookFilter);
    });
    /* 103 本全渲染会拖慢首屏：默认只显示前 60 本，搜索 / 筛选时显示所有匹配 */
    var shown = (q || state.bookFilter !== 'all') ? list : list.slice(0, 60);
    grid.innerHTML = shown.map(bookCardHtml).join('');
    var c = $('#book-count');
    if (c) c.textContent = books.length + ' 本' + (shown.length < list.length ? '（显示前 ' + shown.length + ' 本）' : '');
    $('#bookshelf-empty').hidden = books.length !== 0;
    $('#bookshelf-no-match').hidden = !(books.length > 0 && list.length === 0);
  }
  function initBookControls() {
    var input = $('#book-search');
    if (input) input.addEventListener('input', function () {
      state.bookQuery = String(input.value || '').trim().toLowerCase();
      renderBooks();
    });
    var group = $('#book-filter-group');
    if (group) group.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.filter-btn') : null;
      if (!btn) return;
      state.bookFilter = btn.getAttribute('data-fmt') || 'all';
      $$('.filter-btn', group).forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      renderBooks();
    });
  }

  function initHomeControls() {
    var input = $('#search-input');
    if (input) input.addEventListener('input', function () {
      state.query = String(input.value || '').trim().toLowerCase();
      renderHome();
    });
    var group = $('#filter-group');
    if (group) group.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.filter-btn') : null;
      if (!btn) return;
      state.filter = btn.getAttribute('data-cat') || 'all';
      $$('.filter-btn', group).forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      renderHome();
    });
    initBookControls();
    initImport();
  }

  /* ---------------- 模式 A：手动单文件导入草稿 ---------------- */
  function questionSkeletons() {
    return Q_TYPES.map(function (type) {
      return {
        type: type,
        stem: '【待人工出题】按考研阅读命题思路填写 ' + type + ' 题干，题序顺原文段落顺序。',
        options: ['A. 【待填】', 'B. 【待填】', 'C. 【待填】', 'D. 【待填】'],
        answer: '',
        evidence: '【待人工补录定位句原文】',
        analysis: '【待人工补录】正确项依据 + 原文定位句 + 命题思路总结。',
        thinking: TYPE_THINKING[type] || '【待人工补录做题思路】',
        difficulty: '待评估',
        tip: TYPE_TIPS[type] || '【待人工补录题型技巧】',
        wrongOptions: []
      };
    });
  }
  function parseDraftText(text, filename) {
    var src = String(text || '').replace(/\r\n?/g, '\n');
    var title = '';
    var m = src.match(/^#\s+(.+)$/m);
    if (m) title = m[1].trim();

    var clean = src
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/^\s*[-*>]{1,3}\s+/gm, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[ \t]+/g, ' ');
    var chunks = clean.split(/\n\s*\n+/).map(function (s) { return s.replace(/\s*\n\s*/g, ' ').trim(); })
      .filter(function (s) { return s.split(/\s+/).filter(function (w) { return /[A-Za-z]/.test(w); }).length >= 4; });
    if (chunks.length === 1 && chunks[0].split(/\s+/).length > 160) {
      var sentences = chunks[0].match(/[^.!?]+[.!?]+(?:\s|$)/g) || [chunks[0]];
      chunks = []; var buf = '';
      sentences.forEach(function (s) {
        buf += s;
        if (buf.split(/\s+/).length >= 80) { chunks.push(buf.trim()); buf = ''; }
      });
      if (buf.trim()) chunks.push(buf.trim());
    }
    chunks = chunks.slice(0, 40);
    if (!chunks.length) throw new Error('未能从文件中解析出有效英文段落，请检查文本内容。');
    if (!title) title = (chunks[0].match(/[^.!?]{6,90}[.!?]?/) || [chunks[0]])[0].trim().slice(0, 90);

    var date = todayISO();
    var dm = String(filename || '').match(/(20\d{2})[-._]?(\d{2})[-._]?(\d{2})/);
    if (dm) date = dm[1] + '-' + dm[2] + '-' + dm[3];
    var words = chunks.join(' ').trim().split(/\s+/).filter(function (s) { return /[A-Za-z0-9]/.test(s); }).length;
    return { title: title, date: date, paragraphs: chunks, wordCount: words };
  }
  function makeDraft(text, filename, source) {
    var parsed = parseDraftText(text, filename);
    var src = String(source || '').trim() || '未标注来源';
    var baseId = parsed.date.replace(/-/g, '') + '-' + slug(src, 14) + '-' + slug(parsed.title, 40);
    var id = baseId, n = 2;
    var ids = new Set(ARTICLES.map(function (a) { return a.id; }));
    while (ids.has(id)) { id = baseId + '-' + n; n++; }
    return {
      id: id,
      title: parsed.title,
      source: src,
      author: '',
      date: parsed.date,
      topic: '待补充',
      level: '待评级',
      wordCount: parsed.wordCount,
      sourceUrl: '',
      category: /economist/i.test(src) ? 'economist' : '考研精读',
      status: 'draft',
      draftNote: DRAFT_NOTE,
      paragraphs: parsed.paragraphs.map(function (p, i) { return { id: 'P' + pad(i + 1), text: p, translation: '' }; }),
      words: [], phrases: [], sentences: [],
      questions: questionSkeletons()
    };
  }
  function setImportStatus(msg, kind) {
    var el = $('#import-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'import-status' + (kind ? ' is-' + kind : '');
  }
  function renderImportPreview() {
    var d = state.draft;
    var box = $('#import-preview');
    if (!box) return;
    if (!d) { box.hidden = true; return; }
    $('#import-preview-body').innerHTML =
      '<div class="draft-title">' + escapeHtml(d.title) + '</div>' +
      '<div class="draft-meta">id: ' + escapeHtml(d.id) + ' · ' + escapeHtml(d.source) + ' · ' + escapeHtml(d.date) +
        ' · ' + d.paragraphs.length + ' 段 · ' + d.wordCount + ' 词</div>' +
      '<div class="draft-warning">草稿内容待补全：生词 / 短语 / 长难句 / 中文译文 / 4 道考研习题均为空或占位，必须人工校验完善后才能上线。</div>';
    box.hidden = false;
  }
  function downloadDraft() {
    var d = state.draft;
    if (!d) { setImportStatus('请先选择文件生成草稿。', 'error'); return; }
    try {
      var body = '/* kaoyan-reader 导入草稿片段（模式 A）\n' +
        ' * 由网页端手动导入生成，仅为基础骨架；必须人工校验原文，补全生词、长难句、\n' +
        ' * 短语、考研习题与翻译后才能上线使用。\n' +
        ' * 正式合并：node scripts/scan-economist.js --merge <本文件>\n */\n' +
        'window.IMPORTED_ARTICLES = ' + JSON.stringify([d], null, 2) + ';\n';
      var blob = new Blob([body], { type: 'text/javascript;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'import-' + d.id + '.js';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      setImportStatus('已下载片段 import-' + d.id + '.js，可用 --merge 合并进 articles.js。', 'ok');
    } catch (e) {
      setImportStatus('生成下载文件失败：' + (e && e.message ? e.message : '未知错误'), 'error');
    }
  }
  function copyDraft() {
    var d = state.draft;
    if (!d) { setImportStatus('请先选择文件生成草稿。', 'error'); return; }
    var text = JSON.stringify(d, null, 2);
    var done = function () { setImportStatus('已复制文章对象 JSON，可粘贴到 articles.js 后人工补全。', 'ok'); };
    function fallbackCopy(t) {
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.style.position = 'absolute'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        setImportStatus(ok ? '已复制文章对象 JSON。' : '复制失败，请改用「下载 JS 片段」。', ok ? 'ok' : 'error');
      } catch (err) { setImportStatus('复制失败，请改用「下载 JS 片段」。', 'error'); }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); });
      } else fallbackCopy(text);
    } catch (e) { fallbackCopy(text); }
  }
  /* ---------------- 模式 A 升级：浏览器内解析 epub / mobi / pdf ----------------
   * 安全限制：这里只处理用户主动选择的单个 File/Blob，不能遍历本地文件夹。
   * 解析库（epub.js / pdf.js / JSZip）已本地化到 js/vendor/，不走外网 CDN。
   * 扫描版 PDF 与 DRM 加密电子书无文字层，EbookParser 会返回「无法提取文字，请更换文件」。
   */
  function handleEbookFile(f) {
    var actions = $('#ebook-actions');
    if (actions) actions.hidden = true;
    state.ebook = null;
    state.draft = null;
    renderImportPreview();
    if (!window.EbookParser) { setImportStatus('电子书解析库未加载，请检查 js/vendor/ 目录。', 'error'); return; }
    setImportStatus('正在解析电子书 ' + f.name + ' …');
    try {
      window.EbookParser.parse(f, function (m) { setImportStatus(m); }).then(function (r) {
        if (!r.ok) {
          setImportStatus(/无法提取文字/.test(r.reason || '') ? r.reason : '解析失败：' + (r.reason || '未知原因'), 'error');
          return;
        }
        var source = (($('#import-source') && $('#import-source').value) || '').trim() ||
          (/economist/i.test(f.name) ? 'The Economist' : '未标注来源');
        var book = {
          title: r.meta.title || f.name, bookTitle: r.meta.title || f.name,
          source: source, author: r.meta.author || '', date: r.meta.date || '',
          format: r.format, chapterCount: r.chapters.length, hasText: true
        };
        state.ebook = { book: book, chapters: r.chapters };
        storeSet(LAST_BOOK_KEY, JSON.stringify({ book: book, chapters: r.chapters.slice(0, 140) }));
        if (actions) actions.hidden = false;
        var words = r.chapters.reduce(function (n, c) { return n + (c.wordCount || 0); }, 0);
        setImportStatus('解析成功：' + r.chapters.length + ' 章 / ' + words +
          ' 词。可【预览全书】或【选取段落生成精读草稿】。' + DRAFT_NOTE, 'ok');
      }).catch(function (e) {
        setImportStatus('解析异常：' + (e && e.message ? e.message : '文件损坏') + '。无法提取文字，请更换文件', 'error');
      });
    } catch (e) {
      setImportStatus('无法读取该文件：' + (e && e.message ? e.message : '未知错误'), 'error');
    }
  }
  function initEbookActions() {
    var pv = $('#ebook-preview');
    if (pv) pv.addEventListener('click', function () {
      if (!state.ebook) { setImportStatus('请先选择并解析电子书。', 'error'); return; }
      window.location.href = 'book.html?session=1';
    });
    var pk = $('#ebook-pick');
    if (pk) pk.addEventListener('click', function () {
      if (!state.ebook) { setImportStatus('请先选择并解析电子书。', 'error'); return; }
      window.location.href = 'book.html?session=1&pick=1';
    });
    var dr = $('#ebook-draft');
    if (dr) dr.addEventListener('click', function () {
      if (!state.ebook) { setImportStatus('请先选择并解析电子书。', 'error'); return; }
      var c = state.ebook.chapters[0];
      if (!c) { setImportStatus('该书没有可提取的章节正文。', 'error'); return; }
      try {
        var src = state.ebook.book.source || 'The Economist';
        var d = makeDraft(c.text, state.ebook.book.title || '', src);
        d.title = c.title || d.title;
        d.bookId = '';
        d.chapterId = c.id || '';
        state.draft = d;
        renderImportPreview();
        setImportStatus('已用首章生成草稿：' + d.paragraphs.length + ' 段 / ' + d.wordCount + ' 词。' + DRAFT_NOTE, 'ok');
      } catch (e) { setImportStatus('生成草稿失败：' + (e && e.message ? e.message : '未知错误'), 'error'); }
    });
  }

  function initImport() {
    initEbookActions();
    var panel = $('#import-panel');
    var btn = $('#import-btn');
    if (btn && panel) btn.addEventListener('click', function () {
      panel.hidden = !panel.hidden;
      btn.setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
    });
    var close = $('#import-close');
    if (close && panel) close.addEventListener('click', function () {
      panel.hidden = true;
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
    var file = $('#import-file');
    if (file) file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      if (!f) return;
      /* 电子书（epub/mobi/pdf）走浏览器内解析 → 预览全书 / 选段生成草稿 */
      if (/\.(epub|mobi|pdf)$/i.test(f.name)) { handleEbookFile(f); return; }
      if (!/\.(txt|md|markdown)$/i.test(f.name) && f.type && f.type.indexOf('text') < 0) {
        setImportStatus('仅支持 .txt / .md 文本文件：' + f.name, 'error');
        return;
      }
      setImportStatus('正在读取 ' + f.name + ' …');
      try {
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var source = ($('#import-source') && $('#import-source').value) || 'The Economist';
            state.draft = makeDraft(String(reader.result || ''), f.name, source);
            renderImportPreview();
            setImportStatus('解析成功：' + state.draft.paragraphs.length + ' 段 / ' + state.draft.wordCount +
              ' 词。' + DRAFT_NOTE, 'ok');
          } catch (e) {
            state.draft = null; renderImportPreview();
            setImportStatus('解析失败：' + (e && e.message ? e.message : '文本格式异常'), 'error');
          }
        };
        reader.onerror = function () { setImportStatus('文件读取失败，请重试或更换文件。', 'error'); };
        reader.readAsText(f, 'utf-8');
      } catch (e) {
        setImportStatus('无法读取该文件：' + (e && e.message ? e.message : '未知错误'), 'error');
      }
    });
    var save = $('#draft-save');
    if (save) save.addEventListener('click', function () {
      if (!state.draft) { setImportStatus('请先选择文件生成草稿。', 'error'); return; }
      try {
        saveDraft(state.draft);
        renderHome();
        setImportStatus('已加入本站草稿（仅本机 localStorage）。' + DRAFT_NOTE, 'ok');
      } catch (e) {
        setImportStatus('保存草稿失败：' + (e && e.message ? e.message : '浏览器可能禁用了本地存储'), 'error');
      }
    });
    /* 导入草稿 → AI 精读生成页（草稿先写 localStorage，auto=1 自动生成译文 + 4 题） */
    var edit = $('#draft-edit');
    if (edit) edit.addEventListener('click', function () {
      if (!state.draft) { setImportStatus('请先选择文件生成草稿。', 'error'); return; }
      try {
        saveDraft(state.draft);
        window.location.href = 'draft.html?id=' + encodeURIComponent(state.draft.id) + '&auto=1';
      } catch (e) {
        setImportStatus('打开出题面板失败：' + (e && e.message ? e.message : '浏览器可能禁用了本地存储'), 'error');
      }
    });
    var dl = $('#draft-download'); if (dl) dl.addEventListener('click', downloadDraft);
    var cp = $('#draft-copy'); if (cp) cp.addEventListener('click', copyDraft);
  }

  /* ---------------- 阅读器：各区块渲染 ---------------- */
  function renderMeta(a) {
    $('#topbar-title').textContent = a.title;
    document.title = a.title + ' · kaoyan-reader';
    $('#article-meta').innerHTML =
      '<h2>' + escapeHtml(a.title) + '</h2>' +
      '<div class="meta-line">' + escapeHtml(a.source || '') + ' · ' + escapeHtml(a.author || '') + ' · ' + escapeHtml(a.date || '') + '</div>' +
      '<div class="meta-tags">' +
        '<span class="tag tag-source">' + escapeHtml(a.source || '') + '</span>' +
        '<span class="tag tag-topic">' + escapeHtml(a.topic || '') + '</span>' +
        '<span class="tag tag-level">' + escapeHtml(a.level || '') + '</span>' +
        '<span class="tag tag-words">' + escapeHtml(a.wordCount || 0) + ' 词</span>' +
        '<span class="tag">' + escapeHtml((a.paragraphs || []).length) + ' 段</span>' +
        (a.status === 'draft' ? '<span class="tag tag-draft">草稿 · 内容待补全</span>' : '') +
      '</div>' +
      '<p class="meta-note">' + (a.status === 'draft' ? escapeHtml(a.draftNote || DRAFT_NOTE) :
        '任意英文单词可点击查词；浅色高亮为人工录入的精读重点词，与右侧词卡联动。每段可展开译文、跟读英文。') + '</p>';
    $('#reader-footer').innerHTML =
      (a.sourceUrl ? '原文链接：<a href="' + escapeHtml(a.sourceUrl) + '" target="_blank" rel="noopener">' + escapeHtml(a.sourceUrl) + '</a><br>' : '') +
      '原文仅附学习使用，原文版权归原刊物所有，不作商业用途。AI 生成的译文与解析须人工复核后入库。';
  }

  function renderParagraphs(a) {
    $('#paragraphs').innerHTML = (a.paragraphs || []).map(function (p, i) {
      var open = state.openTranslations.has(p.id);
      return '<article class="para-block" id="' + escapeHtml(p.id) + '" data-para="' + escapeHtml(p.id) + '">' +
        '<span class="para-no">' + pad(i + 1) + '</span>' +
        '<p class="para-text">' + highlightText(p.text) + '</p>' +
        '<div class="para-tools">' +
          '<button type="button" class="mini-btn js-trans" data-para="' + escapeHtml(p.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' + (open ? '收起译文 ▴' : '中文翻译 ▾') + '</button>' +
          '<button type="button" class="mini-btn js-read" data-para="' + escapeHtml(p.id) + '">▶ 跟读本段</button>' +
        '</div>' +
        '<div class="translation"' + (open ? '' : ' hidden') + '><span class="translation-label">中文译文</span>' + escapeHtml(p.translation || '（译文待人工补录）') + '</div>' +
      '</article>';
    }).join('');
    $('#para-nav').innerHTML = (a.paragraphs || []).map(function (p, i) {
      return '<button type="button" class="para-nav-item" data-para="' + escapeHtml(p.id) + '">P' + pad(i + 1) + '</button>';
    }).join('');
    var first = $('.para-nav-item');
    if (first) first.classList.add('is-current');
  }

  function renderWordNotes(a) {
    $('#word-notes').innerHTML = (a.words || []).map(function (w) {
      var base = String(w.word || '').toLowerCase();
      var badges = (w.level || []).map(function (l) {
        return '<span class="badge" data-level="' + escapeHtml(l) + '">' + escapeHtml(l) + '</span>';
      }).join('');
      return '<div class="word-card" data-word="' + escapeHtml(attrValue(base)) + '" data-para="' + escapeHtml(w.para || '') + '" tabindex="0" role="button">' +
        '<div class="wc-top">' +
          '<span class="wc-word">' + escapeHtml(w.word) + '</span>' +
          '<span class="wc-phonetic">' + escapeHtml(w.phonetic || '') + '</span>' +
          '<span class="wc-pos">' + escapeHtml(w.pos || '') + '</span>' +
          '<button type="button" class="wc-speak" data-speak="' + escapeHtml(w.word) + '" aria-label="朗读 ' + escapeHtml(w.word) + '" title="朗读单词">▶</button>' +
        '</div>' +
        '<div class="badges">' + badges + '</div>' +
        '<p class="wc-meaning">' + escapeHtml(w.meaning || '') + '</p>' +
        '<p class="wc-note">' + escapeHtml(w.note || '') + '</p>' +
        (w.example ? '<p class="wc-example">' + escapeHtml(w.example) + '</p>' : '') +
        '<div class="wc-para">来源段落 ' + escapeHtml(w.para || '') + '</div>' +
      '</div>';
    }).join('');
  }

  function renderSentences(a) {
    $('#sentence-list').innerHTML = (a.sentences || []).map(function (s, i) {
      return '<div class="sentence-card">' +
        '<button type="button" class="sentence-head" aria-expanded="false">' +
          '<span class="sentence-index">S' + pad(i + 1) + '</span>' +
          '<span class="sentence-original">' + escapeHtml(s.original || '') + '</span>' +
          '<span class="sentence-arrow">▸</span>' +
        '</button>' +
        '<div class="sentence-body">' +
          '<div class="sfield"><span class="sfield-label">主干划分</span><p class="sfield-text">' + escapeHtml(s.structure || '') + '</p></div>' +
          '<div class="sfield"><span class="sfield-label">语法考点</span><p class="sfield-text">' + escapeHtml(s.grammar || '') + '</p></div>' +
          '<div class="sfield"><span class="sfield-label">中文译文</span><p class="sfield-text serif">' + escapeHtml(s.translation || '') + '</p></div>' +
          '<div class="sfield"><span class="sfield-label">应试提示</span><p class="sfield-text">' + escapeHtml(s.tip || '') + '</p></div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderPhrases(a) {
    $('#phrase-list').innerHTML = (a.phrases || []).map(function (p) {
      return '<div class="phrase-card">' +
        '<div class="phrase-name">' + escapeHtml(p.phrase || '') + '</div>' +
        '<p class="phrase-meaning">' + escapeHtml(p.meaning || '') + '</p>' +
        '<p class="phrase-note">' + escapeHtml(p.note || '') + '</p>' +
      '</div>';
    }).join('');
  }

  /* ---------------- 课后练习：考研应试解析模板 ---------------- */
  function evidenceOf(q) {
    if (q.evidence) return q.evidence;
    var m = String(q.analysis || '').match(/[“"]([^”"]{15,})[”"]/);
    return m ? m[1] : '【定位句原文待人工补录】';
  }
  function optionReviewHtml(q) {
    var wrongs = {};
    (q.wrongOptions || []).forEach(function (w) { wrongs[w.option] = w; });
    var ev = evidenceOf(q);
    return LETTERS.map(function (L) {
      var opt = (q.options || [])[LETTERS.indexOf(L)] || '';
      if (L === q.answer) {
        return '<div class="option-review is-right"><div class="or-head">✅ ' + L + ' 正确项 · 错误类型：无（正确项）</div>' +
          '<div class="or-evidence">定位句原文：' + escapeHtml(ev) + '</div>' +
          '<div class="or-reason">' + escapeHtml(q.analysis || '与定位句构成同义替换，需人工补充说明。') + '</div></div>';
      }
      var w = wrongs[L];
      return '<div class="option-review"><div class="or-head">❌ ' + L + ' 项 · 错误类型：<span class="trap-tag">' +
        escapeHtml((w && w.trap) || '待人工标注（偷换概念 / 无中生有 / 扩大范围 / 正反混淆 / 过度推理）') + '</span></div>' +
        '<div class="or-evidence">定位句原文：' + escapeHtml((w && w.evidence) || ev) + '</div>' +
        '<div class="or-reason">' + escapeHtml((w && w.reason) || '【错因待人工补录】') + '</div>' +
        '<div class="or-option">' + escapeHtml(opt) + '</div></div>';
    }).join('');
  }
  function answerDetailHtml(q) {
    var type = q.type || '细节题';
    return '<div class="answer-detail" hidden>' +
      '<div class="ad-label">答案与详细解析 · 考研应试导向</div>' +
      '<div class="ad-block"><span class="ad-k">定位句原文</span><p class="ad-evidence">' + escapeHtml(evidenceOf(q)) + '</p></div>' +
      '<div class="ad-block"><span class="ad-k">做题思路</span><p>' + escapeHtml(q.thinking || TYPE_THINKING[type] || '【做题思路待人工补录】') + '</p></div>' +
      '<div class="ad-meta">' +
        '<span class="ad-difficulty">难度提示：' + escapeHtml(q.difficulty || '待评估') + '</span>' +
        '<span class="ad-type">' + escapeHtml(type) + '</span>' +
      '</div>' +
      '<div class="ad-block"><span class="ad-k">题型应试技巧</span><p>' + escapeHtml(q.tip || TYPE_TIPS[type] || '【题型技巧待人工补录】') + '</p></div>' +
      '<div class="ad-block"><span class="ad-k">逐选项解析</span><div class="option-reviews">' + optionReviewHtml(q) + '</div></div>' +
    '</div>';
  }
  function renderQuestions(a) {
    $('#question-list').innerHTML = (a.questions || []).map(function (q, i) {
      var options = (q.options || []).map(function (opt, j) {
        return '<button type="button" class="option" data-q="' + i + '" data-opt="' + LETTERS[j] + '">' + escapeHtml(opt) + '</button>';
      }).join('');
      return '<div class="question-card" data-q="' + i + '">' +
        '<div class="q-head"><span class="q-type">' + escapeHtml(q.type || '考研阅读题') + '</span><span class="q-no">第 ' + (i + 1) + ' 题</span>' +
          (q.difficulty ? '<span class="q-difficulty">难度：' + escapeHtml(q.difficulty) + '</span>' : '') + '</div>' +
        '<p class="q-stem">' + escapeHtml(q.stem || '') + '</p>' +
        '<div class="options">' + options + '</div>' +
        '<div class="trap-slot"></div>' +
        '<div class="analysis-panel" hidden><span class="analysis-label">答案与详细解析</span>' + escapeHtml(q.analysis || '') + '</div>' +
        answerDetailHtml(q) +
      '</div>';
    }).join('');
  }

  /* ---------------- 右栏词典面板 / 词文双向联动 ---------------- */
  function dictPanelHtml(word, hit, keyWord) {
    if (keyWord) {
      return '<div class="dict-head"><span class="dict-title">精读词条 · ' + escapeHtml(word) + '</span><button type="button" class="dict-close" aria-label="关闭">×</button></div>' +
        '<div class="dict-hint">该词已人工录入生词表，右侧已定位到对应精读卡片（优先展示人工解析）。</div>' +
        '<div class="dict-row"><span>释义</span>' + escapeHtml(keyWord.meaning || '') + '</div>' +
        (keyWord.phonetic ? '<div class="dict-row"><span>音标</span>' + escapeHtml(keyWord.phonetic) + '</div>' : '') +
        (keyWord.note ? '<div class="dict-row"><span>搭配</span>' + escapeHtml(keyWord.note) + '</div>' : '') +
        (keyWord.example ? '<div class="dict-row"><span>例句</span><em>' + escapeHtml(keyWord.example) + '</em></div>' : '') +
        '<div class="dict-row"><span>来源段落</span>' + escapeHtml(keyWord.para || '') + '</div>' +
        '<button type="button" class="dict-speak mini-btn" data-speak="' + escapeHtml(word) + '">▶ 朗读单词</button>';
    }
    if (!hit) {
      return '<div class="dict-head"><span class="dict-title">查词 · ' + escapeHtml(word) + '</span><button type="button" class="dict-close" aria-label="关闭">×</button></div>' +
        '<div class="dict-hint">内置简易词典暂未收录该词（已尝试不规则变形与常见屈折还原）。可补录到 <code>js/data/dictionary.js</code>，或人工加入本篇 words 精读词条。</div>' +
        '<button type="button" class="dict-speak mini-btn" data-speak="' + escapeHtml(word) + '">▶ 朗读单词</button>';
    }
    var e = hit.entry;
    return '<div class="dict-head"><span class="dict-title">' + escapeHtml(hit.head) + '</span><button type="button" class="dict-close" aria-label="关闭">×</button></div>' +
      (hit.inflected ? '<div class="dict-stem">词形还原：' + escapeHtml(hit.raw) + ' → ' + escapeHtml(hit.head) + '</div>' : '') +
      '<div class="dict-row"><span>音标</span>' + escapeHtml(e[0] || '') + '</div>' +
      '<div class="dict-row"><span>词性</span>' + escapeHtml(e[1] || '') + '</div>' +
      '<div class="dict-row"><span>英文释义</span><em>' + escapeHtml(e[2] || '') + '</em></div>' +
      '<div class="dict-row"><span>中文释义</span>' + escapeHtml(e[3] || '') + '</div>' +
      '<div class="dict-row"><span>常用搭配</span>' + escapeHtml((e[4] || []).join(' · ')) + '</div>' +
      '<div class="dict-row"><span>例句</span><em>' + escapeHtml(e[5] || '') + '</em></div>' +
      '<button type="button" class="dict-speak mini-btn" data-speak="' + escapeHtml(hit.head) + '">▶ 朗读单词</button>';
  }
  function showDictPanel(word, rawWord) {
    var panel = $('#dict-panel');
    if (!panel) return;
    var rail = $('#word-rail');
    if (rail && rail.classList.contains('is-collapsed')) toggleWordNotes(true);
    var keyWord = null;
    (state.article && state.article.words || []).forEach(function (w) {
      if (String(w.word || '').toLowerCase() === word) keyWord = w;
    });
    var hit = keyWord ? null : dictLookup(rawWord || word);
    panel.innerHTML = dictPanelHtml(word, hit, keyWord);
    panel.hidden = false;
    try { panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { /* 忽略 */ }
  }
  function activateWord(word, source, rawWord) {
    if (!word) return;
    var sel = '[data-word="' + attrValue(word) + '"]';
    var cards = $$('.word-card' + sel);
    var marks = $$('.para-text .word' + sel);
    $$('.word-card.is-active').forEach(function (el) { el.classList.remove('is-active'); });
    $$('.para-text .word.is-active').forEach(function (el) { el.classList.remove('is-active'); });
    cards.forEach(function (el) { el.classList.add('is-active'); });
    marks.forEach(function (el) { el.classList.add('is-active'); });

    showDictPanel(word, rawWord);

    if (cards.length) {
      if (source === 'text') {
        var para = cards[0].getAttribute('data-para');
        var target = marks[0];
        if (para) {
          var inPara = marks.filter(function (m) {
            var block = m.closest('.para-block');
            return block && block.id === para;
          })[0];
          if (inPara) target = inPara;
        }
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        cards[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    } else if (source === 'card' && marks.length) {
      marks[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  /* ---------------- 段落滚动高亮 ---------------- */
  function initObserver() {
    if (state.observer) { state.observer.disconnect(); state.observer = null; }
    if (!('IntersectionObserver' in window)) return;
    var blocks = $$('.para-block');
    if (!blocks.length) return;
    var visible = new Map();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) visible.set(en.target.id, en.boundingClientRect.top);
        else visible.delete(en.target.id);
      });
      if (!visible.size) return;
      var sorted = Array.from(visible.entries()).sort(function (a, b) {
        return Math.abs(a[1] - 100) - Math.abs(b[1] - 100);
      });
      var id = sorted[0][0];
      $$('.para-nav-item').forEach(function (b) {
        b.classList.toggle('is-current', b.getAttribute('data-para') === id);
      });
    }, { rootMargin: '-80px 0px -55% 0px', threshold: 0 });
    blocks.forEach(function (b) { io.observe(b); });
    state.observer = io;
  }

  /* ---------------- 判分 / 交卷 / 重置重做 ---------------- */
  function wrongNoteHtml(w, q) {
    return '<div class="trap-note"><strong>' + escapeHtml(w.option) + ' 项</strong> · ' +
      '<span class="trap-tag">' + escapeHtml(w.trap || '待标注') + '</span>' +
      '<div class="trap-evidence">定位句原文：' + escapeHtml(w.evidence || evidenceOf(q)) + '</div><br>' +
      escapeHtml(w.reason || '') + '</div>';
  }
  function wrongListHtml(q, only) {
    return (q.wrongOptions || []).filter(function (w) { return !only || w.option === only; })
      .map(function (w) { return wrongNoteHtml(w, q); }).join('');
  }
  function gradeQuestion(index) {
    var q = state.article.questions[index];
    var card = $('.question-card[data-q="' + index + '"]');
    if (!q || !card || card.getAttribute('data-graded')) return;
    card.setAttribute('data-graded', '1');
    var picked = state.answers[index];
    $$('.option', card).forEach(function (btn) {
      btn.disabled = true;
      var letter = btn.getAttribute('data-opt');
      if (letter === q.answer) btn.classList.add('is-correct');
      if (letter === picked) {
        btn.classList.add('is-picked');
        if (letter !== q.answer) btn.classList.add('is-wrong');
      }
    });
    var slot = $('.trap-slot', card);
    if (picked !== q.answer) {
      var w = (q.wrongOptions || []).filter(function (x) { return x.option === picked; })[0];
      slot.innerHTML = w ? wrongNoteHtml(w, q) : '<div class="trap-note">所选选项错误，交卷后可查看完整解析与错因。</div>';
    } else {
      slot.innerHTML = '<div class="correct-note">✔ 回答正确，交卷后可查看定位句、做题思路与逐选项解析。</div>';
    }
    if (state.submitted) {
      var panel = $('.analysis-panel', card); if (panel) panel.hidden = false;
      var detail = $('.answer-detail', card); if (detail) detail.hidden = false;
    }
  }
  function submitAnswers() {
    if (state.submitted) return;
    state.submitted = true;
    var score = 0;
    state.article.questions.forEach(function (q, i) {
      if (state.answers[i] === q.answer) score++;
      var card = $('.question-card[data-q="' + i + '"]');
      if (!card) return;
      $$('.option', card).forEach(function (btn) {
        btn.disabled = true;
        if (btn.getAttribute('data-opt') === q.answer) btn.classList.add('is-correct');
      });
      $('.trap-slot', card).innerHTML = wrongListHtml(q);
      $('.analysis-panel', card).hidden = false;
      $('.answer-detail', card).hidden = false;
    });
    $('#score').textContent = '得分 ' + score + ' / ' + state.article.questions.length;
    var btn = $('#submit-btn');
    btn.disabled = true; btn.textContent = '已交卷';
    var first = $('.question-card');
    if (first) scrollTo(first);
  }
  function resetQuestions() {
    state.answers = {};
    state.submitted = false;
    renderQuestions(state.article);
    var btn = $('#submit-btn');
    btn.disabled = false; btn.textContent = '交卷并查看解析';
    $('#score').textContent = '';
    scrollTo($('#questions'));
  }

  /* ---------------- 发音 ---------------- */
  function speak(text, isWord, btn) {
    if (!state.speech || !('speechSynthesis' in window)) return;
    try {
      var synth = window.speechSynthesis;
      if (synth.speaking && btn && btn.classList.contains('is-reading')) {
        synth.cancel();
        $$('.js-read.is-reading').forEach(function (b) { b.classList.remove('is-reading'); b.textContent = '▶ 跟读本段'; });
        return;
      }
      synth.cancel();
      var utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = isWord ? 0.85 : 0.95;
      if (btn) {
        btn.classList.add('is-reading');
        btn.textContent = '■ 停止跟读';
        utter.onend = utter.onerror = function () {
          btn.classList.remove('is-reading');
          btn.textContent = '▶ 跟读本段';
        };
      }
      synth.speak(utter);
    } catch (e) { /* 发音失败不白屏 */ }
  }

  /* ---------------- 顶栏按钮 ---------------- */
  function toggleWordNotes(open) {
    var rail = $('#word-rail');
    var btn = $('#word-notes-toggle');
    if (!rail) return;
    rail.classList.toggle('is-collapsed', !open);
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function initToolbar() {
    var fs = $('#fullscreen-btn');
    if (fs) fs.addEventListener('click', function () {
      try {
        if (document.fullscreenElement) { document.exitFullscreen(); return; }
        if (document.documentElement.requestFullscreen) {
          var p = document.documentElement.requestFullscreen();
          if (p && p.catch) p.catch(function () { /* 用户拒绝时忽略 */ });
        }
      } catch (e) { /* 忽略 */ }
    });
    var gs = $('#goto-sentences'); if (gs) gs.addEventListener('click', function () { scrollTo($('#sentences')); });
    var gq = $('#goto-questions'); if (gq) gq.addEventListener('click', function () { scrollTo($('#questions')); });
    var st = $('#speech-toggle');
    if (st) st.addEventListener('click', function () {
      state.speech = !state.speech;
      st.textContent = state.speech ? '发音：开' : '发音：关';
      st.setAttribute('aria-pressed', state.speech ? 'true' : 'false');
      if (!state.speech && 'speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    });
    var gw = $('#goto-wordnotes');
    if (gw) gw.addEventListener('click', function () {
      var rail = $('#word-rail');
      if (rail && rail.classList.contains('is-collapsed')) toggleWordNotes(false);
      var first = $('.word-card');
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else scrollTo(rail);
    });
    var wt = $('#word-notes-toggle');
    if (wt) {
      var small = window.matchMedia && window.matchMedia('(max-width: 1023px)').matches;
      toggleWordNotes(!small);
      wt.addEventListener('click', function () { toggleWordNotes($('#word-rail').classList.contains('is-collapsed')); });
    }
    var sb = $('#submit-btn'); if (sb) sb.addEventListener('click', submitAnswers);
    var rb = $('#reset-btn'); if (rb) rb.addEventListener('click', resetQuestions);
  }

  /* ---------------- 全局事件委托 ---------------- */
  function initDelegation() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var speakBtn = t.closest('.wc-speak, .dict-speak');
      if (speakBtn) { speak(speakBtn.getAttribute('data-speak'), true); return; }
      var dictClose = t.closest('.dict-close');
      if (dictClose) {
        var panel = $('#dict-panel');
        if (panel) panel.hidden = true;
        $$('.para-text .word.is-active').forEach(function (el) { el.classList.remove('is-active'); });
        $$('.word-card.is-active').forEach(function (el) { el.classList.remove('is-active'); });
        return;
      }
      var mark = t.closest('.para-text mark.word');
      if (mark) { activateWord(mark.getAttribute('data-word'), 'card', mark.textContent); return; }
      var plain = t.closest('.para-text span.word.is-plain');
      if (plain) { activateWord(plain.getAttribute('data-word'), 'text', plain.textContent); return; }
      var card = t.closest('.word-card');
      if (card) { activateWord(card.getAttribute('data-word'), 'text', card.getAttribute('data-word')); return; }
      var trans = t.closest('.js-trans');
      if (trans) {
        var block = trans.closest('.para-block');
        var box = block ? $('.translation', block) : null;
        if (!box) return;
        var open = box.hidden;
        box.hidden = !open;
        var pid = trans.getAttribute('data-para');
        if (open) state.openTranslations.add(pid); else state.openTranslations.delete(pid);
        trans.setAttribute('aria-expanded', open ? 'true' : 'false');
        trans.textContent = open ? '收起译文 ▴' : '中文翻译 ▾';
        return;
      }
      var read = t.closest('.js-read');
      if (read) {
        var para = (state.article.paragraphs || []).filter(function (p) { return p.id === read.getAttribute('data-para'); })[0];
        if (para) speak(para.text, false, read);
        return;
      }
      var nav = t.closest('.para-nav-item');
      if (nav) { scrollTo(document.getElementById(nav.getAttribute('data-para'))); return; }
      var head = t.closest('.sentence-head');
      if (head) {
        var sc = head.closest('.sentence-card');
        var isOpen = sc.classList.toggle('is-open');
        head.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        return;
      }
      var option = t.closest('.option');
      if (option && !option.disabled) {
        var i = Number(option.getAttribute('data-q'));
        if (state.answers[i]) return;
        state.answers[i] = option.getAttribute('data-opt');
        gradeQuestion(i);
        return;
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var card = e.target && e.target.closest && e.target.closest('.word-card');
      if (card && !e.target.closest('.wc-speak')) {
        e.preventDefault();
        activateWord(card.getAttribute('data-word'), 'text', card.getAttribute('data-word'));
      }
    });
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    initTheme();
    var page = document.body.getAttribute('data-page');
    if (page === 'home') { renderHome(); renderBooks(); initHomeControls(); return; }
    if (page !== 'article') return;
    initLookup();
    var id = getParam('id');
    var article = id ? ARTICLES.filter(function (a) { return a.id === id; })[0] : ARTICLES[0];
    if (!article) {
      var layout = $('.reader-layout'); if (layout) layout.hidden = true;
      var nf = $('#not-found'); if (nf) nf.hidden = false;
      $('#topbar-title').textContent = '文章未找到';
      return;
    }
    state.article = article;
    buildVariantMap(article.words);
    renderMeta(article);
    renderParagraphs(article);
    renderWordNotes(article);
    renderSentences(article);
    renderPhrases(article);
    renderQuestions(article);
    initObserver();
    initToolbar();
    initDelegation();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
