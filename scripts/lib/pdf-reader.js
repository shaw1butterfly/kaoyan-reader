/*
 * PDF 文本提取（零依赖，Node 内置 zlib）
 * 面向「可复制文本型 PDF」：解析对象表 → ToUnicode CMap → 页面 /Font 资源 →
 * 内容流中的 Tj / TJ 文本操作符。图片扫描版（无文本对象）会显式标注跳过。
 * 注意：这不是完整的 PDF 渲染器，只做阅读/切片所需的文本层提取；
 *       浏览器端预览使用 pdf.js（js/vendor/pdf.min.js），能力更完整。
 */
'use strict';
const fs = require('fs');
const zlib = require('zlib');
const T = require('./text-utils');

function hexNum(s) { return parseInt(s, 16); }
function uniToStr(code) {
  let n = code;
  if (n >= 0xd800 && n <= 0xdbff) return ''; // 单 surrogate，交给配对逻辑（少见）
  try { return String.fromCodePoint(n); } catch (e) { return ''; }
}
function hexToUnicode(hex) {
  let out = '';
  for (let i = 0; i + 3 < hex.length; i += 4) {
    const hi = hexNum(hex.slice(i, i + 4));
    if (hi >= 0xd800 && hi <= 0xdbff && i + 8 <= hex.length) {
      const lo = hexNum(hex.slice(i + 4, i + 8));
      if (lo >= 0xdc00 && lo <= 0xdfff) { out += String.fromCodePoint(0x10000 + ((hi - 0xd800) << 10) + (lo - 0xdc00)); i += 4; continue; }
    }
    out += uniToStr(hi);
  }
  return out;
}
/* 解析一个 ToUnicode CMap 流，返回 Map<cid, string> */
function parseCmap(s) {
  const map = new Map();
  const bfchar = /beginbfchar([\s\S]*?)endbfchar/g;
  let m;
  while ((m = bfchar.exec(s)) !== null) {
    const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let x;
    while ((x = re.exec(m[1])) !== null) map.set(hexNum(x[1]), hexToUnicode(x[2]));
  }
  const bfrange = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = bfrange.exec(s)) !== null) {
    const lines = m[1].split(/\n/);
    lines.forEach(function (line) {
      const arr = /^<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[([^\]]*)\]/.exec(line.trim());
      if (arr) {
        const lo = hexNum(arr[1]);
        const dsts = arr[3].match(/<([0-9A-Fa-f]+)>/g) || [];
        dsts.forEach(function (d, i) { map.set(lo + i, hexToUnicode(d.replace(/[<>]/g, ''))); });
        return;
      }
      const rng = /^<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/.exec(line.trim());
      if (rng) {
        const lo = hexNum(rng[1]), hi = hexNum(rng[2]);
        const startHex = rng[3];
        const start = hexNum(startHex.length > 4 ? startHex.slice(-4) : startHex);
        if (hi - lo > 65535) return;
        for (let c = lo; c <= hi; c++) map.set(c, uniToStr(start + (c - lo)));
      }
    });
  }
  return map;
}
/* 解析 PDF 字面字符串 ( ... )：转义、八进制、嵌套括号 */
function literalString(raw) {
  let out = '', i = 0, depth = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '\\') {
      const n = raw[i + 1];
      if (/[0-7]/.test(n || '')) {
        let oct = '';
        let j = i + 1;
        while (j < raw.length && oct.length < 3 && /[0-7]/.test(raw[j])) { oct += raw[j]; j++; }
        out += String.fromCharCode(parseInt(oct, 8)); i = j; continue;
      }
      const esc = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' };
      out += esc[n] !== undefined ? esc[n] : (n || ''); i += 2; continue;
    }
    if (ch === '(') { depth++; if (depth > 1) out += ch; i++; continue; }
    if (ch === ')') { depth--; if (depth <= 0) break; out += ch; i++; continue; }
    out += ch; i++;
  }
  if (/^\xfe\xff/.test(out)) {
    let s = '';
    for (let k = 2; k + 1 < out.length; k += 2) s += String.fromCharCode((out.charCodeAt(k) << 8) | out.charCodeAt(k + 1));
    return s;
  }
  return out;
}
/* 把内容流的一段文本操作数按当前 CMap 解码 */
function decodeOperand(op, cmap) {
  if (op[0] === '<') return hexToCmap(op.slice(1, op.indexOf('>')), cmap);
  if (op[0] === '(') return literalString(op.slice(1));
  return '';
}
function hexToCmap(hex, cmap) {
  if (hex.length % 4 !== 0) hex = hex.padStart(Math.ceil(hex.length / 4) * 4, '0');
  let out = '';
  for (let i = 0; i + 3 < hex.length; i += 4) {
    const cid = hexNum(hex.slice(i, i + 4));
    const ch = cmap && cmap.get(cid);
    if (ch !== undefined) out += ch;
    else if (cid >= 32 && cid < 127) out += String.fromCharCode(cid);
  }
  return out;
}
/* 从单个内容流抽取文本，支持 /Fx Tf 切换字体 */
function contentText(buf, fontMaps, fallback) {
  const s = buf.toString('latin1');
  let cur = fallback, out = '';
  const tok = /\/([A-Za-z0-9_.+-]+)\s+[\d.]+\s+Tf|\/([A-Za-z0-9_.+-]+)\s+Tf|<([0-9A-Fa-f\s]+)>\s*(?:Tj|')|\(((?:\\.|[^\\()])*)\)\s*(?:Tj|')|\[((?:[^\]\\]|\\.)*)\]\s*TJ|(T\*|Td|TD|Tm|ET|BT)/g;
  let m;
  while ((m = tok.exec(s)) !== null) {
    if (m[1] || m[2]) { const k = m[1] || m[2]; cur = fontMaps[k] || fallback; continue; }
    if (m[3] !== undefined) { out += hexToCmap(m[3].replace(/\s/g, ''), cur); continue; }
    if (m[4] !== undefined) { out += literalString(m[4]); continue; }
    if (m[5] !== undefined) {
      const re = /<([0-9A-Fa-f\s]+)>|\(((?:\\.|[^\\()])*)\)/g;
      let x;
      while ((x = re.exec(m[5])) !== null) {
        if (x[1] !== undefined) out += hexToCmap(x[1].replace(/\s/g, ''), cur);
        else out += literalString(x[2]);
      }
      continue;
    }
    if (m[6]) out += ' '; // BT/ET/Td/Tm 之间用空格衔接，避免 PDF 排版换行割裂单词
  }
  return out;
}

function parsePdf(filePath, opts) {
  const o = opts || {};
  const maxPages = o.maxPages || 0;
  const buf = fs.readFileSync(filePath);
  const head = buf.slice(0, 8).toString('latin1');
  if (head.indexOf('%PDF-') !== 0) return { ok: false, format: 'pdf', reason: '不是有效的 PDF 文件', chapters: [] };
  const latin = buf.toString('latin1');
  if (/\/Encrypt\b/.test(latin) || /\/V\s+\d+[\s\S]{0,200}\/Filter\s*\/Standard/.test(latin)) {
    return { ok: false, format: 'pdf', reason: '加密 / 受权限保护的 PDF，无法提取文字', chapters: [] };
  }
  /* 对象表 */
  const objs = new Map();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = re.exec(latin)) !== null) {
    const num = Number(m[1]);
    const start = m.index + m[0].length;
    const end = latin.indexOf('endobj', start);
    if (end < 0) break;
    const body = latin.slice(start, end);
    const sIdx = body.indexOf('stream');
    let dict = body, stream = null;
    if (sIdx >= 0) {
      dict = body.slice(0, sIdx);
      let ds = start + sIdx + 6;
      if (latin[ds] === '\r') ds++;
      if (latin[ds] === '\n') ds++;
      const lenM = /\/Length\s+(\d+)/.exec(dict);
      let de = latin.indexOf('endstream', ds);
      if (lenM) {
        const n = Number(lenM[1]);
        if (ds + n <= buf.length && /^\s*endstream/.test(latin.slice(ds + n, ds + n + 20))) de = ds + n;
      }
      if (de > ds) stream = buf.slice(ds, de);
    }
    objs.set(num, { dict, stream });
    re.lastIndex = end + 6;
  }
  const inflate = (obj) => {
    if (!obj || !obj.stream) return null;
    if (!/\/FlateDecode/.test(obj.dict)) return obj.stream;
    try { return zlib.inflateRawSync(obj.stream); } catch (e) { try { return zlib.inflateSync(obj.stream); } catch (e2) { return null; } }
  };
  /* CMap 表 */
  const cmaps = new Map(), fallback = new Map();
  objs.forEach(function (obj, num) {
    const b = inflate(obj);
    if (!b) return;
    const s = b.toString('latin1');
    if (s.indexOf('begincmap') < 0) return;
    const map = parseCmap(s);
    cmaps.set(num, map);
    map.forEach((v, k) => { if (!fallback.has(k)) fallback.set(k, v); });
  });
  /* 字体编号 → cmap */
  const fontCmap = new Map();
  objs.forEach(function (obj, num) {
    if (!/\/Type\s*\/Font/.test(obj.dict)) return;
    const r = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(obj.dict);
    if (r) fontCmap.set(num, cmaps.get(Number(r[1])) || fallback);
  });
  /* 页面 */
  const pages = [];
  objs.forEach(function (obj, num) {
    if (!/\/Type\s*\/Page\b/.test(obj.dict) || /\/Type\s*\/Pages\b/.test(obj.dict)) return;
    const fontMaps = {};
    const fBlock = /\/Font\s*<<([^>]*)>>/.exec(obj.dict);
    if (fBlock) {
      const fr = /\/([A-Za-z0-9_.+-]+)\s+(\d+)\s+\d+\s+R/g;
      let f;
      while ((f = fr.exec(fBlock[1])) !== null) fontMaps[f[1]] = fontCmap.get(Number(f[2])) || fallback;
    }
    const cRefs = [];
    const cr = /\/Contents\s+(\d+)\s+\d+\s+R|\/Contents\s*\[([^\]]*)\]/g;
    let c;
    while ((c = cr.exec(obj.dict)) !== null) {
      if (c[1]) cRefs.push(Number(c[1]));
      if (c[2]) { const ar = /(\d+)\s+\d+\s+R/g; let a; while ((a = ar.exec(c[2])) !== null) cRefs.push(Number(a[1])); }
    }
    pages.push({ num, fontMaps, cRefs });
  });
  if (maxPages) pages.length = Math.min(pages.length, maxPages);
  const pageTexts = [];
  pages.forEach(function (p) {
    let text = '';
    p.cRefs.forEach(function (n) {
      const b = inflate(objs.get(n));
      if (b) text += contentText(b, p.fontMaps, fallback) + '\n';
    });
    text = text.replace(/\s+/g, ' ').trim();
    /* PDF 排版换行会割裂句子，这里按句末重组成自然段，便于预览与切片 */
    const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)/g) || [text];
    const groups = [];
    let gbuf = '';
    sentences.forEach(function (sn) {
      gbuf += sn;
      if (T.countWords(gbuf) >= 60) { groups.push(gbuf.trim()); gbuf = ''; }
    });
    if (gbuf.trim()) groups.push(gbuf.trim());
    text = groups.join('\n\n');
    if (T.countWords(text) >= 20) pageTexts.push(text);
  });
  const merged = pageTexts.join('\n\n');
  const totalWords = T.countWords(merged);
  if (totalWords < 200 || pageTexts.length < 2) {
    return {
      ok: false, format: 'pdf', reason: '图片扫描版 PDF（无文字层），无法提取文字',
      chapters: [], warnings: ['提取到 ' + totalWords + ' 词 / ' + pageTexts.length + ' 页文字层，低于可复制文本阈值']
    };
  }
  /* 章节：把连续页合并成 300~750 词的考研阅读长度片段 */
  const slices = T.sliceReading(merged, { min: 260, max: 780 });
  const chapters = slices.slice(0, o.maxChapters || 80).map(function (t, i) {
    return { id: 'C' + String(i + 1).padStart(2, '0'), title: 'PDF 章节 ' + (i + 1), text: t, wordCount: T.countWords(t) };
  });
  return {
    ok: true, format: 'pdf',
    meta: { title: '', author: (/Author\s*\(([^)]*)\)/.exec(latin.slice(0, 400)) || [, ''])[1] || '', date: '' },
    toc: [], chapters, encrypted: false,
    stats: { pageCount: pages.length, textPages: pageTexts.length, wordCount: totalWords },
    warnings: []
  };
}
module.exports = { parsePdf, parseCmap, contentText };
