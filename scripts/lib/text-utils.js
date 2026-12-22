/*
 * 共用文本清洗工具：XHTML/HTML → 纯文本、实体解码、考研阅读长度切片。
 * Node 脚本与浏览器端 vendor/ebook-parse.js 使用同一套规则，保证草稿一致。
 */
'use strict';

const ENT = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-',
  lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"', hellip: '…', bull: '·',
  copy: '(c)', reg: '(r)', trade: '(tm)', shy: '', zwj: '', zwnj: '', ensp: ' ', emsp: ' '
};
function decodeEntities(s) {
  return String(s || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => (ENT[n.toLowerCase()] !== undefined ? ENT[n.toLowerCase()] : m));
}
function safeChar(n) {
  try { return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''; } catch (e) { return ''; }
}
function htmlToText(html) {
  let s = String(html || '');
  s = s.replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|head|svg|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr|\/blockquote|\/section|\/article|\/td)\b[^>]*>/gi, '\n')
    .replace(/<mbp:pagebreak[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  s = decodeEntities(s)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s;
}
/* 按空行 / 换行拆成自然段，过滤目录页、页码、版权页等噪声 */
function toParagraphs(text, minWords) {
  const lim = minWords || 8;
  return String(text || '').split(/\n\s*\n|\n+/)
    .map(s => s.replace(/\s+/g, ' ').trim())
    .filter(s => {
      const w = s.split(/\s+/).filter(x => /[A-Za-z]/.test(x));
      if (w.length < lim) return false;
      const letters = (s.match(/[A-Za-z]/g) || []).length;
      if (letters / Math.max(1, s.length) < 0.55) return false;
      return true;
    });
}
function countWords(s) {
  return String(s || '').trim().split(/\s+/).filter(x => /[A-Za-z0-9]/.test(x)).length;
}
/* 句子级切片：把长文本切成 350~750 词的考研阅读长度片段，尽量在句末断开 */
function sliceReading(text, opts) {
  const o = opts || {};
  const min = o.min || 300, max = o.max || 750;
  const paras = toParagraphs(text, 5);
  const out = [];
  let buf = [], n = 0;
  paras.forEach(function (p) {
    const w = countWords(p);
    if (n + w > max && n >= min) { out.push(buf.join('\n\n')); buf = []; n = 0; }
    buf.push(p); n += w;
    if (n >= max) { out.push(buf.join('\n\n')); buf = []; n = 0; }
  });
  if (n >= min || (!out.length && n > 60)) out.push(buf.join('\n\n'));
  return out.map(s => s.trim()).filter(Boolean);
}
function cleanTitle(s) {
  return String(s || '').replace(/\s+/g, ' ').replace(/^[\s\-–—:|]+|[\s\-–—:|]+$/g, '').slice(0, 140);
}
module.exports = { decodeEntities, htmlToText, toParagraphs, countWords, sliceReading, cleanTitle };
