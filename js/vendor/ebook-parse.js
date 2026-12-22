/*
 * kaoyan-reader · 浏览器端电子书解析封装（不引外网 CDN，全部库已放在 js/vendor/）
 * ----------------------------------------------------------------------------
 * 依赖（经典 <script> 引入，window 全局，兼容 file:// 双击打开）：
 *   jszip.min.js  + epub.min.js    -> window.ePub        （epub.js 0.3.93）
 *   pdf.min.js    + pdf.worker.min.js -> window.pdfjsLib （pdf.js 3.11.174 legacy）
 *   MOBI 无成熟浏览器库，这里自带 PalmDOC LZ77 解压实现。
 *
 * 【安全限制】浏览器不能遍历本地文件夹，也不能读取 D:\... 之类的本地目录；
 * 本模块只处理用户通过 <input type="file"> 主动选择的单个文件（File/Blob）。
 * 批量扫描目录请用 Node 脚本 scripts/scan-economist.js。
 *
 * 【格式限制】图片扫描版 PDF、DRM 加密电子书、HUFF/CDIC 压缩 MOBI 无文字层，
 * 无法提取文字，统一返回「无法提取文字，请更换文件」。
 * 解析结果只是草稿内容源，人工复核后才能入库。
 */
(function (win) {
  'use strict';

  var NO_TEXT = '无法提取文字，请更换文件（图片扫描版 / 加密文档）';
  var Q_TYPES = ['细节题', '推理判断题', '主旨态度题', '词义猜测题'];

  function pad(n) { return String(n).padStart(2, '0'); }
  function countWords(s) { return String(s || '').trim().split(/\s+/).filter(function (x) { return /[A-Za-z0-9]/.test(x); }).length; }
  function decodeEntities(s) {
    var map = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"', hellip: '…' };
    return String(s || '')
      .replace(/&#x([0-9a-f]+);/gi, function (_, h) { return cp(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (_, d) { return cp(Number(d)); })
      .replace(/&([a-z]+);/gi, function (m, n) { return map[n.toLowerCase()] !== undefined ? map[n.toLowerCase()] : m; });
  }
  function cp(n) { try { return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''; } catch (e) { return ''; } }
  function htmlToText(html) {
    var s = String(html || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|head|svg|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr|\/blockquote|\/section|\/article|\/td)\b[^>]*>/gi, '\n')
      .replace(/<mbp:pagebreak[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
    return decodeEntities(s).replace(/\u00a0/g, ' ').replace(/[ \t\r\f\v]+/g, ' ')
      .replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function toParagraphs(text, minWords) {
    var lim = minWords || 8;
    return String(text || '').split(/\n\s*\n|\n+/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); })
      .filter(function (s) {
        var w = s.split(/\s+/).filter(function (x) { return /[A-Za-z]/.test(x); });
        if (w.length < lim) return false;
        return (s.match(/[A-Za-z]/g) || []).length / Math.max(1, s.length) >= 0.55;
      });
  }
  function sliceReading(text, opts) {
    var o = opts || {}, min = o.min || 300, max = o.max || 750;
    var paras = toParagraphs(text, 5), out = [], buf = [], n = 0;
    paras.forEach(function (p) {
      var w = countWords(p);
      if (n + w > max && n >= min) { out.push(buf.join('\n\n')); buf = []; n = 0; }
      buf.push(p); n += w;
      if (n >= max) { out.push(buf.join('\n\n')); buf = []; n = 0; }
    });
    if (n >= min || (!out.length && n > 60)) out.push(buf.join('\n\n'));
    return out.map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function chapter(id, title, text) {
    var paras = toParagraphs(text, 5);
    var t = paras.join('\n\n');
    return { id: id, title: String(title || '章节').replace(/\s+/g, ' ').slice(0, 140), text: t, wordCount: countWords(t) };
  }
  function result(ok, format, meta, toc, chapters, reason) {
    return { ok: ok, format: format, meta: meta || { title: '', author: '', date: '' },
      toc: toc || [], chapters: chapters || [], reason: reason || '' };
  }

  /* ---------------- EPUB：epub.js + JSZip（全部在 ArrayBuffer 内完成，不发网络请求） ---------------- */
  async function parseEpub(ab, onStatus) {
    if (!win.ePub || !win.JSZip) return result(false, 'epub', null, null, null, 'epub.js / JSZip 未加载，无法解析 EPUB');
    var book;
    try { book = win.ePub(ab.slice(0)); await book.ready; }
    catch (e) { return result(false, 'epub', null, null, null, NO_TEXT + '：' + e.message); }
    var meta = { title: '', author: '', date: '' }, toc = [];
    try {
      var md = await book.loaded.metadata;
      meta = { title: md.title || '', author: typeof md.creator === 'string' ? md.creator : (md.creator && md.creator.name) || '', date: (md.pubdate || '').slice(0, 10) };
    } catch (e) { /* 元信息缺失不阻断正文 */ }
    try {
      var nav = await book.loaded.navigation;
      function flatten(items) {
        (items || []).forEach(function (it) { if (it.label) toc.push({ title: String(it.label).trim(), href: it.href || '' }); flatten(it.subitems); });
      }
      flatten(nav.toc);
    } catch (e) { /* 目录缺失不阻断 */ }
    var items = (book.spine && book.spine.items ? book.spine.items : []).filter(function (it) {
      return it && it.href && /\.x?html?$/i.test(it.href) && it.linear !== 'no';
    });
    if (!items.length) return result(false, 'epub', meta, toc, null, NO_TEXT);
    var chapters = [];
    var total = Math.min(items.length, 140);
    for (var i = 0; i < total; i++) {
      if (i % 20 === 0 && onStatus) onStatus('正在解析 EPUB 章节 ' + (i + 1) + ' / ' + total + ' …');
      try {
        var doc = await book.load(items[i].href);
        if (!doc) continue;
        var body = doc.body || doc.documentElement;
        var head = doc.querySelector ? doc.querySelector('h1, h2, title') : null;
        var title = head ? (head.textContent || '').trim() : '';
        if (!title && doc.title) title = doc.title;
        var text = htmlToText(body ? body.innerHTML : String(doc.documentElement ? doc.documentElement.innerHTML : ''));
        if (countWords(text) < 60) continue;       // 目录页 / 广告页 / 图片页
        if (/优质App推荐|ad_page/i.test(text.slice(0, 60))) continue;
        var c = chapter('C' + pad(chapters.length + 1), title || 'Chapter ' + (chapters.length + 1), text);
        chapters.push(c);
      } catch (e) { /* 单章失败跳过，不白屏 */ }
    }
    if (!chapters.length) return result(false, 'epub', meta, toc, null, NO_TEXT);
    return result(true, 'epub', meta, toc, chapters, '');
  }

  /* ---------------- PDF：pdf.js（本地 worker，file:// 与 Pages 同源均可用） ---------------- */
  async function parsePdf(ab, onStatus) {
    if (!win.pdfjsLib) return result(false, 'pdf', null, null, null, 'pdf.js 未加载，无法解析 PDF');
    try { win.pdfjsLib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js'; }
    catch (e) { /* ignore */ }
    var pdf;
    try { pdf = await win.pdfjsLib.getDocument({ data: ab.slice(0) }).promise; }
    catch (e) { return result(false, 'pdf', null, null, null, NO_TEXT + '：' + (e.message || '加密或文件损坏')); }
    var pages = [];
    /* 整本 300 页逐页提取在浏览器里过慢，预览取前 150 页足够覆盖考研精读取材 */
    var max = Math.min(pdf.numPages || 0, 150);
    if (onStatus && (pdf.numPages || 0) > max) onStatus('PDF 共 ' + pdf.numPages + ' 页，预览提取前 ' + max + ' 页文字层 …');
    for (var i = 1; i <= max; i++) {
      if (i % 20 === 0 && onStatus) onStatus('正在提取 PDF 文字层 ' + i + ' / ' + max + ' …');
      try {
        var page = await pdf.getPage(i);
        var tc = await page.getTextContent();
        var text = (tc.items || []).map(function (it) { return it.str || ''; }).join(' ')
          .replace(/\s+/g, ' ').trim();
        if (countWords(text) >= 20) pages.push(text);
      } catch (e) { /* 单页失败跳过 */ }
    }
    var merged = pages.join('\n\n');
    if (countWords(merged) < 200 || pages.length < 2) return result(false, 'pdf', null, null, null, NO_TEXT);
    /* 按句群重排，再切成考研阅读长度章节 */
    var sentences = merged.match(/[^.!?]+[.!?]+(?:\s|$)/g) || [merged];
    var groups = [], gbuf = '';
    sentences.forEach(function (sn) { gbuf += sn; if (countWords(gbuf) >= 60) { groups.push(gbuf.trim()); gbuf = ''; } });
    if (gbuf.trim()) groups.push(gbuf.trim());
    var chapters = sliceReading(groups.join('\n\n'), { min: 260, max: 780 }).slice(0, 80)
      .map(function (t, i) { return chapter('C' + pad(i + 1), 'PDF 章节 ' + (i + 1), t); });
    return result(true, 'pdf', { title: '', author: '', date: '' }, [], chapters, '');
  }

  /* ---------------- MOBI：PalmDB + PalmDOC LZ77（自带实现） ---------------- */
  function palmdocDecompress(data) {
    var out = [], i = 0;
    while (i < data.length) {
      var c = data[i++];
      if (c >= 0xc0) { out.push(0x20); out.push(c ^ 0x80); }
      else if (c >= 0x80) {
        if (i >= data.length) break;
        c = (c << 8) | data[i++];
        var dist = (c >> 3) & 0x07ff, n = (c & 7) + 3;
        if (dist === 0 || dist > out.length) break;
        for (var j = 0; j < n; j++) out.push(out[out.length - dist]);
      } else if (c >= 1 && c <= 8) {
        for (var k = 0; k < c && i < data.length; k++) out.push(data[i++]);
      } else if (c >= 9) out.push(c);
    }
    return new Uint8Array(out);
  }
  function parseMobi(ab) {
    var b = new Uint8Array(ab), len = b.length;
    var u16 = function (p) { return (b[p] << 8) | b[p + 1]; };
    var u32 = function (p) { return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0; };
    var ident = String.fromCharCode.apply(null, b.slice(60, 68));
    if (len < 78 || ident !== 'BOOKMOBI') return result(false, 'mobi', null, null, null, NO_TEXT + '：不是有效的 MOBI 文件');
    var n = u16(76), offsets = [];
    for (var i = 0; i < n; i++) offsets.push(u32(78 + i * 8));
    var r0 = offsets[0], r1 = offsets[1] || len;
    if (r1 - r0 < 110) return result(false, 'mobi', null, null, null, NO_TEXT);
    var compression = u16(r0), textLength = u32(r0 + 4), recCount = u16(r0 + 8), encryption = u16(r0 + 12);
    if (encryption > 0) return result(false, 'mobi', null, null, null, NO_TEXT + '：DRM 加密');
    if (compression === 17480) return result(false, 'mobi', null, null, null, NO_TEXT + '：HUFF/CDIC 压缩');
    if (compression !== 1 && compression !== 2) return result(false, 'mobi', null, null, null, NO_TEXT + '：不支持的压缩方式 ' + compression);
    var meta = { title: '', author: '', date: '' };
    var mobiIdent = String.fromCharCode.apply(null, b.slice(r0 + 16, r0 + 20));
    if (mobiIdent === 'MOBI') {
      var no = u32(r0 + 84), nl = u32(r0 + 88);
      if (no && r0 + no + nl <= len) {
        var bytes = b.slice(r0 + no, r0 + no + nl);
        meta.title = new TextDecoder('utf-8').decode(bytes).replace(/\0/g, '').trim();
      }
    }
    var chunks = [];
    for (var r = 1; r <= Math.min(recCount, n - 1); r++) {
      var from = offsets[r], to = offsets[r + 1] || len;
      if (to <= from) continue;
      var part = b.slice(from, Math.min(to, from + 4096));
      chunks.push(compression === 2 ? palmdocDecompress(part) : part);
    }
    var total = chunks.reduce(function (s, c) { return s + c.length; }, 0);
    var raw = new Uint8Array(Math.min(total, textLength || total)), pos = 0;
    chunks.forEach(function (c) { var take = Math.min(c.length, raw.length - pos); raw.set(c.subarray(0, take), pos); pos += take; });
    var html = new TextDecoder('utf-8').decode(raw);
    var body = (/<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html) || [, html])[1];
    var pieces = body.split(/<mbp:pagebreak[^>]*>|<hr\s*\/?>/i), chapters = [];
    pieces.forEach(function (piece) {
      var tm = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(piece);
      var title = tm ? htmlToText(tm[1]).replace(/\s+/g, ' ').trim() : '';
      var text = toParagraphs(htmlToText(piece), 8).join('\n\n');
      if (countWords(text) < 60) return;
      chapters.push(chapter('C' + pad(chapters.length + 1), title || '章节 ' + (chapters.length + 1), text));
    });
    if (!chapters.length) {
      var all = toParagraphs(htmlToText(html), 8).join('\n\n');
      if (countWords(all) < 200) return result(false, 'mobi', meta, null, null, NO_TEXT);
      chapters = sliceReading(all, { min: 260, max: 780 }).slice(0, 80)
        .map(function (t, i) { return chapter('C' + pad(i + 1), '章节 ' + (i + 1), t); });
    }
    return result(true, 'mobi', meta, [], chapters, '');
  }

  /* ---------------- TXT / MD ---------------- */
  function parseText(ab) {
    var s = new TextDecoder('utf-8').decode(new Uint8Array(ab)).replace(/\r\n?/g, '\n');
    var title = (/^#\s+(.+)$/m.exec(s) || [, ''])[1].trim();
    var clean = s.replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/^\s*#{1,6}\s+/gm, '').replace(/^\s*[-*>]{1,3}\s+/gm, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[ \t]+/g, ' ');
    var text = toParagraphs(htmlToText(clean), 8).join('\n\n');
    if (countWords(text) < 60) return result(false, 'txt', null, null, null, NO_TEXT + '：正文过短');
    var chapters = sliceReading(text, { min: 260, max: 780 }).slice(0, 80)
      .map(function (t, i) { return chapter('C' + pad(i + 1), title || '正文 ' + (i + 1), t); });
    return result(true, 'txt', { title: title, author: '', date: '' }, [], chapters, '');
  }

  async function readBuffer(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(new Error('文件读取失败')); };
      fr.readAsArrayBuffer(file);
    });
  }
  async function parse(file, onStatus) {
    var name = String((file && file.name) || '');
    var ext = (/\.([a-z0-9]+)$/i.exec(name) || [, ''])[1].toLowerCase();
    if (!/^(epub|mobi|pdf|txt|md|markdown)$/.test(ext)) {
      return result(false, ext, null, null, null, '不支持的文件格式：.' + ext + '（支持 epub / mobi / pdf / txt / md）');
    }
    var ab;
    try { ab = await readBuffer(file); }
    catch (e) { return result(false, ext, null, null, null, '文件读取失败，请重试或更换文件'); }
    if (onStatus) onStatus('正在解析 ' + name + ' …');
    try {
      if (ext === 'epub') return await parseEpub(ab, onStatus);
      if (ext === 'pdf') return await parsePdf(ab, onStatus);
      if (ext === 'mobi') return parseMobi(ab);
      return parseText(ab);
    } catch (e) {
      return result(false, ext, null, null, null, NO_TEXT + '：' + (e && e.message ? e.message : '解析异常'));
    }
  }

  win.EbookParser = {
    parse: parse, htmlToText: htmlToText, toParagraphs: toParagraphs,
    sliceReading: sliceReading, countWords: countWords, palmdocDecompress: palmdocDecompress,
    Q_TYPES: Q_TYPES, NO_TEXT: NO_TEXT
  };
})(window);
