/*
 * MOBI / PalmDOC 解析（零依赖）
 * PalmDB 头 → record 0 (PalmDOC header + MOBI/EXTH 元信息) → 文本记录按
 * PalmDOC LZ77 解压 → HTML 去标签得到文本。
 * HUFF/CDIC 压缩（常见于带 DRM 的 Kindle 文件）与加密标记会显式跳过。
 */
'use strict';
const fs = require('fs');
const T = require('./text-utils');

function u16(b, p) { return b.readUInt16BE(p); }
function u32(b, p) { return b.readUInt32BE(p); }

function palmdocDecompress(data) {
  const out = [];
  let i = 0;
  const push = (v) => { out.push(v); };
  while (i < data.length) {
    let c = data[i++];
    if (c >= 0xc0) { push(0x20); push(c ^ 0x80); }          // 空格 + 字符
    else if (c >= 0x80) {                                     // 2 字节回引用
      if (i >= data.length) break;
      c = (c << 8) | data[i++];
      const dist = (c >> 3) & 0x07ff;
      const n = (c & 7) + 3;
      if (dist === 0 || dist > out.length) break;
      for (let j = 0; j < n; j++) push(out[out.length - dist]);
    } else if (c >= 1 && c <= 8) {                            // 后跟 1..8 个字面字节
      if (i + c > data.length) break;
      for (let j = 0; j < c; j++) push(data[i++]);
    } else if (c >= 9) {                                      // 单个字面字符
      push(c);
    }
  }
  return Buffer.from(out);
}
/* EXTH 里常见的作者/题名字段 */
function parseExth(buf, start) {
  const out = {};
  if (start + 12 > buf.length || buf.toString('latin1', start, start + 4) !== 'EXTH') return out;
  const len = u32(buf, start + 4), count = u32(buf, start + 8);
  let p = start + 12;
  const end = Math.min(start + len, buf.length);
  const NAMES = { 100: 'author', 101: 'publisher', 105: 'subject', 503: 'title' };
  for (let k = 0; k < count && p + 8 <= end; k++) {
    const type = u32(buf, p), size = u32(buf, p + 4);
    if (size < 8 || p + size > end) break;
    const val = buf.toString('utf8', p + 8, p + size).replace(/\0/g, '').trim();
    if (NAMES[type] && val && !out[NAMES[type]]) out[NAMES[type]] = val;
    p += size;
  }
  return out;
}

function parseMobi(filePath, opts) {
  const o = opts || {};
  const buf = fs.readFileSync(filePath);
  if (buf.length < 78 || buf.toString('latin1', 60, 68) !== 'BOOKMOBI') {
    return { ok: false, format: 'mobi', reason: '不是有效的 MOBI（BOOKMOBI）文件', chapters: [] };
  }
  const n = u16(buf, 76);
  if (!n || 78 + n * 8 > buf.length) return { ok: false, format: 'mobi', reason: 'MOBI 记录表损坏', chapters: [] };
  const offsets = [];
  for (let i = 0; i < n; i++) offsets.push(u32(buf, 78 + i * 8));
  const r0 = offsets[0], r1 = offsets[1] || buf.length;
  const h = buf.slice(r0, r1);
  if (h.length < 16) return { ok: false, format: 'mobi', reason: 'PalmDOC 头损坏', chapters: [] };
  const compression = u16(h, 0), textLength = u32(h, 4), recCount = u16(h, 8);
  const encryption = u16(h, 12);
  if (encryption > 0) return { ok: false, format: 'mobi', reason: '加密（DRM）MOBI，无法提取文字', chapters: [] };
  if (compression === 17480 || /HUFF/.test(h.toString('latin1', 0, 400))) {
    return { ok: false, format: 'mobi', reason: 'HUFF/CDIC 压缩的 MOBI（常见于 DRM 文件），无法提取文字', chapters: [] };
  }
  if (compression !== 1 && compression !== 2) {
    return { ok: false, format: 'mobi', reason: '不支持的 MOBI 压缩方式 ' + compression, chapters: [] };
  }
  /* MOBI / EXTH 元信息 */
  const meta = { title: '', author: '', date: '' };
  if (h.toString('latin1', 16, 20) === 'MOBI') {
    const headerLen = u32(h, 20);
    const fullNameOff = u32(h, 84), fullNameLen = u32(h, 88);
    if (fullNameOff && r0 + fullNameOff + fullNameLen <= buf.length) {
      meta.title = T.cleanTitle(buf.toString('utf8', r0 + fullNameOff, r0 + fullNameOff + fullNameLen).replace(/\0/g, ''));
    }
    const exth = parseExth(h, 16 + headerLen);
    if (exth.author) meta.author = exth.author;
    if (exth.title && !meta.title) meta.title = T.cleanTitle(exth.title);
  }
  /* 文本记录解压 */
  let raw = Buffer.alloc(0);
  const chunks = [];
  for (let i = 1; i <= Math.min(recCount, n - 1); i++) {
    const from = offsets[i], to = offsets[i + 1] || buf.length;
    if (to <= from) continue;
    let part = buf.slice(from, to);
    // 尾部可能有 extra data flags（trailing entries），按 textLength 截断
    part = part.slice(0, Math.min(part.length, 4096));
    chunks.push(compression === 2 ? palmdocDecompress(part) : part);
  }
  raw = Buffer.concat(chunks).slice(0, textLength || undefined);
  const html = raw.toString('utf8');
  /* 章节：优先按 mbp:pagebreak 或 <h1> 分组，否则按长度切片 */
  let chapters = [];
  const body = (html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [, html])[1];
  const pieces = body.split(/<mbp:pagebreak[^>]*>|<hr\s*\/?>/i);
  pieces.forEach(function (piece) {
    const titleM = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(piece);
    const title = titleM ? T.cleanTitle(T.htmlToText(titleM[1])) : '';
    const paras = T.toParagraphs(T.htmlToText(piece), 8);
    const text = paras.join('\n\n');
    if (T.countWords(text) < 60) return;
    chapters.push({ id: 'C' + String(chapters.length + 1).padStart(2, '0'), title: title || '章节 ' + (chapters.length + 1), text, wordCount: T.countWords(text) });
  });
  if (!chapters.length) {
    const text = T.toParagraphs(T.htmlToText(html), 8).join('\n\n');
    if (T.countWords(text) < 200) return { ok: false, format: 'mobi', reason: '无可提取文本（图片版或加密）', chapters: [], meta };
    chapters = T.sliceReading(text, { min: 260, max: 780 }).slice(0, o.maxChapters || 80)
      .map((t, i) => ({ id: 'C' + String(i + 1).padStart(2, '0'), title: '章节 ' + (i + 1), text: t, wordCount: T.countWords(t) }));
  }
  return { ok: true, format: 'mobi', meta, toc: [], chapters, encrypted: false, warnings: [] };
}
module.exports = { parseMobi, palmdocDecompress };
