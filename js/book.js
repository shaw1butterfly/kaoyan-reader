/*
 * kaoyan-reader · 电子书预览页（book.html）逻辑
 * ----------------------------------------------------------------------------
 * 数据来源（两条，都符合浏览器安全沙箱）：
 *   1) ?id=<bookId> + textStatus=ready → 直接加载 --export-text 预导出的
 *      js/data/books/<id>.js（window.BOOK_CHAPTERS + window.BOOK_TOC），直接浏览
 *   2) 未导出 / parse-fail → 提示运行 node scripts/scan-economist.js --export-text，
 *      并保留「打开本地电子书」上传，用 epub.js / EbookParser 实时临时预览（不写项目文件）
 *      （首页解析好的电子书也会通过 localStorage 键 kaoyan-reader:last-book 传过来）
 * 浏览器不能遍历本地目录，批量扫描必须运行 scripts/scan-economist.js。
 *
 * 交互：目录切章 → 框选正文 → 生成精读草稿 → 写入 kaoyan-reader:drafts →
 *      【DeepSeek 生成译文 + 阅读习题】（可选本地代理，一键出译文与 4 题）或
 *      跳 article.html?id=... 进入原有三栏精读阅读器（app.js 会自动合并本机草稿）。
 * 草稿只含原文 / 标题 / 来源；生词、长难句、短语、考研习题为占位模板，必须人工复核。
 */
(function () {
  'use strict';

  var THEME_KEY = 'kaoyan-reader:theme';
  var DRAFTS_KEY = 'kaoyan-reader:drafts';
  var LAST_BOOK_KEY = 'kaoyan-reader:last-book';
  var Q_TYPES = ['细节题', '推理判断题', '主旨态度题', '词义猜测题'];
  var DRAFT_NOTE = '导入草稿：必须人工校验原文，补全生词、长难句、短语、考研习题与翻译后才能上线使用。';
  var TYPE_TIPS = {
    '细节题': '细节题先找题干关键词，回原文定位后做同义替换比对；正确项常为原文 paraphrase。',
    '推理判断题': '推理题答案须能从原文推出但不能推过头；优先找转折词、评价性形容词与段尾结论句。',
    '主旨态度题': '态度题抓评价性形容词与转折词，选项用考研标准态度词；委婉语气不等于 neutral。',
    '词义猜测题': '词义猜测靠上下文并列 / 转折 / 因果与搭配宾语，不靠词汇量。'
  };
  var TYPE_THINKING = {
    '细节题': '用题干定位词锁定段落与句子，再逐词比对选项与定位句的同义替换。',
    '推理判断题': '先确定对应段落范围，再看作者评价与转折，推出言外之意但停在证据可支撑的边界内。',
    '主旨态度题': '串读各段首末句，归纳反复强调的对象与褒贬色彩，再与标准态度词逐一比对。',
    '词义猜测题': '把生词放回原句，找并列 / 对照 / 因果信号与搭配对象，用上下文反推词义。'
  };
  var state = { book: null, chapters: [], toc: [], active: 0, draft: null };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function storeGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function storeSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function getParam(n) { try { return new URLSearchParams(window.location.search).get(n); } catch (e) { return null; } }
  function slug(s, max) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, max || 40) || 'article'; }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function setStatus(msg, kind) {
    var el = $('#book-status');
    if (!el) return;
    el.textContent = msg;
    el.className = 'import-status' + (kind ? ' is-' + kind : '');
  }
  function bookTextStatus(b) {
    if (b.textStatus === 'ready' || b.textStatus === 'not-exported' || b.textStatus === 'parse-fail') return b.textStatus;
    return b.hasText ? 'ready' : 'not-exported';   // 兼容旧版 books.js
  }
  /* 未导出 / 解析失败时显示显眼提示条，同时保留上传临时预览入口 */
  function showModeHint(status, b) {
    var el = $('#book-mode-hint');
    if (!el) return;
    if (status === 'ready') { el.hidden = true; el.innerHTML = ''; el.className = 'book-mode-hint'; return; }
    el.hidden = false;
    el.className = 'book-mode-hint is-' + (status === 'parse-fail' ? 'error' : 'warn');
    el.innerHTML = status === 'parse-fail'
      ? '<strong>正文解析失败</strong>（' + esc(b.parseError || '无法提取文字') + '）：该书无法自动生成精读内容。' +
        '可运行 <code>node scripts/scan-economist.js --export-text</code> 重新导出；也可在上方「打开本地电子书」上传文件做临时预览（不持久写入项目文件）。'
      : '<strong>该书正文未导出</strong>：请运行 <code>node scripts/scan-economist.js --export-text</code> 批量导出目录与章节正文；' +
        '或在上方「打开本地电子书」上传 .epub / .mobi / .pdf，用 epub.js 实时预览（临时预览，不持久写入项目文件）。';
  }
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'eye' ? 'eye' : 'standard');
    var b = $('#theme-toggle');
    if (b) { b.textContent = theme === 'eye' ? '标准模式' : '护眼模式'; b.setAttribute('aria-pressed', theme === 'eye' ? 'true' : 'false'); }
  }
  function initTheme() {
    applyTheme(storeGet(THEME_KEY) || 'standard');
    var b = $('#theme-toggle');
    if (b) b.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'eye' ? 'standard' : 'eye';
      applyTheme(next); storeSet(THEME_KEY, next);
    });
  }

  /* ---------------- 草稿 schema（与 app.js / Node 脚本保持一致） ---------------- */
  function questionSkeletons() {
    return Q_TYPES.map(function (type) {
      return {
        type: type,
        stem: '【待人工出题】按考研阅读命题思路填写 ' + type + ' 题干，题序顺原文段落顺序。',
        options: ['A. 【待填】', 'B. 【待填】', 'C. 【待填】', 'D. 【待填】'],
        answer: '',
        evidence: '【待人工补录定位句原文】',
        analysis: '【待人工补录】正确项依据 + 原文定位句 + 命题思路总结。',
        thinking: TYPE_THINKING[type],
        difficulty: '待评估',
        tip: TYPE_TIPS[type],
        wrongOptions: []
      };
    });
  }
  function existingIds() {
    var ids = new Set((Array.isArray(window.ARTICLES) ? window.ARTICLES : []).map(function (a) { return a.id; }));
    try {
      var raw = storeGet(DRAFTS_KEY);
      if (raw) { var p = JSON.parse(raw); if (Array.isArray(p)) p.forEach(function (d) { if (d && d.id) ids.add(d.id); }); }
    } catch (e) { /* ignore */ }
    return ids;
  }
  function makeDraft(text, title, source, bookId, chapterId, date) {
    var P = window.EbookParser;
    var paras = P.toParagraphs(text, 5).filter(function (p) {
      var q = p.trim().toLowerCase(), t = String(title || '').toLowerCase();
      return !(q && t && q.length < 140 && (q === t || t.indexOf(q) === 0 || q.indexOf(t) === 0));
    });
    /* 浏览器有时把跨段框选压成一大段，按句群重排成自然段以便精读分段 */
    if (paras.length === 1 && P.countWords(paras[0]) > 120) {
      var sentences = paras[0].match(/[^.!?]+[.!?]+(?:\s|$)/g) || [paras[0]];
      var groups = [], sbuf = '';
      sentences.forEach(function (sn) {
        sbuf += sn;
        if (P.countWords(sbuf) >= 55) { groups.push(sbuf.trim()); sbuf = ''; }
      });
      if (sbuf.trim()) groups.push(sbuf.trim());
      if (groups.length > 1) paras = groups;
    }
    var body = paras.join(' ');
    if (!paras.length || P.countWords(body) < 40) throw new Error('选中内容不足 40 词或不是英文段落，请重新框选。');
    var src = String(source || '').trim() || '未标注来源';
    var d = String(date || '').slice(0, 10) || todayISO();
    var base = d.replace(/-/g, '') + '-' + slug(src, 14) + '-' + slug(title, 40);
    var ids = existingIds(), id = base, n = 2;
    while (ids.has(id)) { id = base + '-' + n; n++; }
    return {
      id: id, title: String(title || paras[0].slice(0, 80)).replace(/\s+/g, ' ').trim().slice(0, 140),
      source: src, author: '', date: d, topic: '待补充', level: '待评级',
      wordCount: P.countWords(body), sourceUrl: '',
      category: /economist/i.test(src) ? 'economist' : '考研精读',
      status: 'draft', draftNote: DRAFT_NOTE,
      bookId: bookId || '', chapterId: chapterId || '',
      paragraphs: paras.slice(0, 20).map(function (p, i) { return { id: 'P' + pad(i + 1), text: p, translation: '' }; }),
      words: [], phrases: [], sentences: [], questions: questionSkeletons()
    };
  }
  function renderDraft() {
    var box = $('#draft-box');
    if (!box) return;
    var d = state.draft;
    if (!d) { box.hidden = true; return; }
    $('#draft-body').innerHTML =
      '<div class="draft-title">' + esc(d.title) + '</div>' +
      '<div class="draft-meta">id: ' + esc(d.id) + ' · ' + esc(d.source) + ' · ' + esc(d.date) +
        ' · ' + d.paragraphs.length + ' 段 · ' + d.wordCount + ' 词</div>' +
      '<div class="draft-warning">草稿待补全：生词 / 短语 / 长难句 / 中文译文 / 4 道考研习题（细节 / 推理 / 主旨态度 / 词义猜测）均为空或占位，必须人工校验完善后才能上线。</div>';
    box.hidden = false;
  }
  function persistDraft() {
    var d = state.draft;
    if (!d) { setStatus('请先选取段落生成草稿。', 'error'); return false; }
    var drafts = [];
    try { var raw = storeGet(DRAFTS_KEY); if (raw) { var p = JSON.parse(raw); if (Array.isArray(p)) drafts = p; } }
    catch (e) { drafts = []; }
    drafts = drafts.filter(function (x) { return !x || x.id !== d.id; });
    drafts.push(d);
    if (!storeSet(DRAFTS_KEY, JSON.stringify(drafts))) {
      setStatus('本地存储不可用（file:// 或隐私模式），请改用「下载 JS 片段」后由 Node 脚本合并。', 'error');
      return false;
    }
    return true;
  }
  function saveDraftAndGo() {
    if (persistDraft()) window.location.href = 'article.html?id=' + encodeURIComponent(state.draft.id);
  }
  function openDraftEditor() {
    /* auto=1：进入 AI 精读生成页后，代理可用时自动发送选段生成译文 + 4 题 */
    if (persistDraft()) window.location.href = 'draft.html?id=' + encodeURIComponent(state.draft.id) + '&auto=1';
  }
  function downloadDraft() {
    var d = state.draft;
    if (!d) { setStatus('请先选取段落生成草稿。', 'error'); return; }
    try {
      var body = '/* kaoyan-reader 导入草稿片段（网页端预览选段生成）\n' +
        ' * 仅为基础骨架；必须人工校验原文，补全生词、长难句、短语、考研习题与翻译。\n' +
        ' * 正式合并：node scripts/scan-economist.js --merge <本文件>\n */\n' +
        'window.IMPORTED_ARTICLES = ' + JSON.stringify([d], null, 2) + ';\n';
      var url = URL.createObjectURL(new Blob([body], { type: 'text/javascript;charset=utf-8' }));
      var a = document.createElement('a');
      a.href = url; a.download = 'import-' + d.id + '.js';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      setStatus('已下载片段，可用 --merge 合并进 articles.js。' + DRAFT_NOTE, 'ok');
    } catch (e) { setStatus('下载失败：' + (e && e.message ? e.message : '未知错误'), 'error'); }
  }

  /* ---------------- 渲染目录与章节 ---------------- */
  function renderMeta() {
    var b = state.book;
    if (!b) return;
    $('#book-topbar-title').textContent = b.title || b.bookTitle || '电子书预览';
    document.title = (b.title || '电子书预览') + ' · kaoyan-reader';
    $('#book-meta').innerHTML =
      '<div class="book-meta-title">' + esc(b.bookTitle || b.title) + '</div>' +
      '<div class="book-meta-line">' + esc(b.source || '') + (b.author ? ' · ' + esc(b.author) : '') + '</div>' +
      '<div class="card-tags">' +
        '<span class="tag tag-format">' + esc(String(b.format || '').toUpperCase()) + '</span>' +
        (b.date ? '<span class="tag tag-date">' + esc(b.date) + '</span>' : '') +
        '<span class="tag tag-words">' + esc(state.chapters.length) + ' 章</span>' +
        '<span class="tag tag-ready">目录 ' + esc(state.toc.length || state.chapters.length) + ' 条</span>' +
      '</div>';
  }
  function renderNav() {
    var nav = $('#chapter-nav');
    if (!nav) return;
    nav.innerHTML = state.chapters.map(function (c, i) {
      return '<button type="button" class="chapter-nav-item' + (i === state.active ? ' is-active' : '') +
        '" data-ch="' + i + '" title="' + esc(c.title) + '">' +
        '<span class="ch-no">' + esc(c.id) + '</span><span class="ch-title">' + esc(c.title) + '</span>' +
        '<span class="ch-words">' + esc(c.wordCount || 0) + 'w</span></button>';
    }).join('');
    if (!state.chapters.length) nav.innerHTML = '<p class="section-hint">该书尚未导出章节正文。</p>';
  }
  function renderChapter() {
    var c = state.chapters[state.active];
    var head = $('#chapter-head'), body = $('#book-content'), empty = $('#book-empty');
    if (!c) {
      if (head) head.textContent = '';
      if (body) body.innerHTML = '';
      if (empty) {
        var status = bookTextStatus(state.book || {});
        empty.hidden = false;
        empty.textContent = status === 'parse-fail'
          ? '该书正文解析失败，无法自动提取文字。可运行 node scripts/scan-economist.js --export-text 重新导出，或在上方手动选择电子书文件做临时预览。'
          : (status === 'not-exported'
            ? '该书只有书架元信息，未导出章节正文。请运行 node scripts/scan-economist.js --export-text，或在上方手动选择电子书文件预览。'
            : '没有可预览的章节。');
      }
      return;
    }
    if (empty) empty.hidden = true;
    head.innerHTML = '<h2>' + esc(c.title) + '</h2><span class="chapter-stat">' + esc(c.wordCount || 0) + ' 词 · ' + esc(c.id) + '</span>';
    var paras = String(c.text || '').split(/\n\s*\n|\n+/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    body.innerHTML = paras.map(function (p, i) {
      return '<p class="book-para"><span class="book-para-no">' + pad(i + 1) + '</span>' + esc(p) + '</p>';
    }).join('');
    renderNav();
    var main = $('.book-main');
    if (main) main.scrollTop = 0;
    window.scrollTo(0, 0);
  }
  function setBook(book, chapters, toc) {
    state.book = book || { title: '本地电子书', source: '未标注来源', format: 'epub', hasText: true };
    state.chapters = (chapters || []).filter(function (c) { return c && c.text; });
    state.toc = toc || [];
    state.active = 0;
    state.draft = null;
    renderDraft();
    renderMeta();
    renderChapter();
  }

  /* ---------------- 数据加载：书架 / 本地文件 ---------------- */
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('无法加载章节数据文件 ' + src)); };
      document.head.appendChild(s);
    });
  }
  async function loadFromShelf(id) {
    var books = Array.isArray(window.BOOKS) ? window.BOOKS : [];
    var b = books.filter(function (x) { return x.id === id; })[0];
    if (!b) { setStatus('书架里找不到 id=' + id + ' 的电子书。', 'error'); showEmpty(); return; }
    var status = bookTextStatus(b);
    showModeHint(status, b);
    /* 解析失败：给友好提示，不阻塞页面（上传按钮与布局照常可用） */
    if (status === 'parse-fail') {
      setBook(b, [], []);
      setStatus('《' + b.title + '》正文解析失败，未导出。可运行 node scripts/scan-economist.js --export-text 重新导出，或在上方手动上传电子书文件临时预览。', 'error');
      return;
    }
    /* 未导出：提示导出命令，保留上传后用 epub.js 实时预览 */
    if (status !== 'ready') {
      setBook(b, [], []);
      setStatus('《' + b.title + '》正文未导出。请运行 node scripts/scan-economist.js --export-text，或在上方「打开本地电子书」上传文件临时预览。', 'error');
      return;
    }
    /* ready：直接加载预导出的目录 + 章节纯文本 */
    setStatus('正在加载《' + b.title + '》预导出正文 …');
    if (!(window.BOOK_CHAPTERS && window.BOOK_CHAPTERS[id])) {
      try { await loadScript(b.textFile || ('js/data/books/' + id + '.js')); }
      catch (e) {
        showModeHint('not-exported', b);
        setStatus('章节数据加载失败：' + e.message + '。请运行 node scripts/scan-economist.js --export-text 重新导出，或手动选择电子书文件。', 'error');
        setBook(b, [], []); return;
      }
    }
    var chs = (window.BOOK_CHAPTERS && window.BOOK_CHAPTERS[id]) || [];
    var toc = (window.BOOK_TOC && window.BOOK_TOC[id]) || b.toc || [];
    setBook(b, chs, toc);
    setStatus('已加载《' + b.title + '》预导出正文：' + chs.length + ' 章 / 目录 ' + toc.length +
      ' 条。框选正文即可生成精读草稿。', 'ok');
  }
  function showEmpty() {
    var layout = $('#book-layout');
    if (layout) layout.hidden = false;
    setBook({ title: '电子书预览', source: '', format: '', hasText: false }, []);
  }
  function loadFromStorage() {
    var raw = storeGet(LAST_BOOK_KEY);
    if (!raw) return false;
    try {
      var o = JSON.parse(raw);
      if (!o || !o.chapters || !o.chapters.length) return false;
      setBook(o.book || {}, o.chapters);
      setStatus('已载入上次导入的电子书：' + (o.book && o.book.title || '未命名') + '（' + o.chapters.length + ' 章）', 'ok');
      return true;
    } catch (e) { return false; }
  }
  async function handleFile(file) {
    if (!file) return;
    setStatus('正在读取 ' + file.name + ' …');
    try {
      var r = await window.EbookParser.parse(file, function (m) { setStatus(m); });
      if (!r.ok) {
        setStatus(/无法提取文字/.test(r.reason || '') ? r.reason : '解析失败：' + (r.reason || '未知原因'), 'error');
        return;
      }
      var book = {
        title: r.meta.title || file.name, bookTitle: r.meta.title || file.name,
        source: /economist/i.test(file.name) ? 'The Economist' : '未标注来源',
        author: r.meta.author || '', date: r.meta.date || '', format: r.format, hasText: true,
        chapterCount: r.chapters.length
      };
      setBook(book, r.chapters);
      setStatus('解析成功：' + r.chapters.length + ' 章 / ' +
        r.chapters.reduce(function (n, c) { return n + (c.wordCount || 0); }, 0) + ' 词。' +
        '框选正文可生成精读草稿；' + DRAFT_NOTE, 'ok');
      storeSet(LAST_BOOK_KEY, JSON.stringify({ book: book, chapters: r.chapters.slice(0, 140) }));
    } catch (e) {
      setStatus('解析失败：' + (e && e.message ? e.message : '文件异常') + '。无法提取文字，请更换文件', 'error');
    }
  }

  /* ---------------- 框选与交互 ---------------- */
  function selectedText() {
    try {
      var sel = window.getSelection();
      // 保留段落间换行，让草稿能切出多个自然段；只压缩水平空白
      return sel && !sel.isCollapsed
        ? String(sel.toString() || '').replace(/\r\n?/g, '\n').replace(/[ \t\f\v]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
        : '';
    } catch (e) { return ''; }
  }
  function updateSelectionInfo() {
    var el = $('#selection-info');
    if (!el) return;
    var t = selectedText();
    var n = window.EbookParser.countWords(t);
    if (!t) { el.textContent = '当前未选中文本'; el.className = 'selection-info'; return; }
    el.textContent = '已选中 ' + n + ' 词 · ' + t.slice(0, 60) + (t.length > 60 ? '…' : '');
    el.className = 'selection-info is-selected';
  }
  function activeChapter() { return state.chapters[state.active] || null; }
  function buildDraft(text, label) {
    var c = activeChapter() || {};
    var b = state.book || {};
    try {
      state.draft = makeDraft(text, c.title || b.title, b.source, b.id || '', c.id || '');
      renderDraft();
      setStatus('已生成精读草稿：' + state.draft.paragraphs.length + ' 段 / ' + state.draft.wordCount +
        ' 词（' + label + '）。' + DRAFT_NOTE, 'ok');
      var box = $('#draft-box');
      if (box && box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (e) { setStatus(e.message || '生成草稿失败', 'error'); }
  }
  function initEvents() {
    var nav = $('#chapter-nav');
    if (nav) nav.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.chapter-nav-item') : null;
      if (!btn) return;
      state.active = Number(btn.getAttribute('data-ch')) || 0;
      renderChapter();
    });
    var file = $('#book-file');
    if (file) file.addEventListener('change', function () { handleFile(file.files && file.files[0]); });
    document.addEventListener('mouseup', function () { setTimeout(updateSelectionInfo, 10); });
    document.addEventListener('keyup', function (e) { if (e.shiftKey) setTimeout(updateSelectionInfo, 10); });
    var pick = $('#pick-btn');
    if (pick) pick.addEventListener('click', function () {
      var t = selectedText();
      if (!t) { setStatus('请先用鼠标框选中栏正文中的一段英文。', 'error'); return; }
      buildDraft(t, '框选段落');
    });
    var pc = $('#pick-chapter-btn');
    if (pc) pc.addEventListener('click', function () {
      var c = activeChapter();
      if (!c) { setStatus('当前没有可生成草稿的章节。', 'error'); return; }
      var slices = window.EbookParser.sliceReading(c.text, { min: 300, max: 750 });
      buildDraft(slices[0] || c.text, '本章全文切片');
    });
    var go = $('#to-reader-btn'); if (go) go.addEventListener('click', saveDraftAndGo);
    var ed = $('#draft-edit'); if (ed) ed.addEventListener('click', openDraftEditor);
    var dl = $('#draft-download'); if (dl) dl.addEventListener('click', downloadDraft);
    var gp = $('#goto-pick');
    if (gp) gp.addEventListener('click', function () {
      var p = $('#pick-panel'); if (p && p.scrollIntoView) p.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function init() {
    initTheme();
    initEvents();
    var id = getParam('id');
    if (id) { loadFromShelf(id); return; }
    if (getParam('session') === '1' && loadFromStorage()) {
      if (getParam('pick') === '1') {
        var p = $('#pick-panel');
        if (p && p.scrollIntoView) p.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setStatus('已载入电子书。请在中栏框选一段英文，再点「用选中段落生成草稿」。', 'ok');
      }
      return;
    }
    if (loadFromStorage()) {
      setStatus('已载入上次导入的电子书。也可在上方重新选择文件。', 'ok');
      return;
    }
    showEmpty();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
