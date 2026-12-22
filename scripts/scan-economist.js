#!/usr/bin/env node
/*
 * kaoyan-reader · 模式 B：本地 Economist 目录批量扫描（Node 脚本，零第三方依赖）
 * ----------------------------------------------------------------------------
 * 【为什么必须有这个脚本】
 * 浏览器在 file:// / GitHub Pages 下受安全沙箱限制，前端 JS 不能遍历本地磁盘
 * 文件夹，也不能自动批量读取网盘 / 本地目录。只有 Node（或用户手动选择文件）
 * 能访问本地文件系统。网页本身绝不直接访问磁盘。
 *
 * 【支持的电子书格式】epub（优先）> mobi > 可复制文本型 pdf > txt/md
 *   - epub：ZIP + OPF + XHTML，提取书名、作者、目录、章节正文、封面
 *   - mobi：PalmDB + PalmDOC LZ77，提取 MOBI/EXTH 元信息与章节正文
 *   - pdf ：对象表 + ToUnicode CMap + Tj/TJ 文字层，仅「可复制文本型」可用
 *   - 加密 / DRM、HUFF-CDIC 压缩、图片扫描版 PDF、无文字层文件一律跳过并在日志标注
 *
 * 【用法】（项目根目录执行，Node 18+，无需 npm install）
 *   node scripts/scan-economist.js
 *        扫描目录 → 生成书架清单 js/data/books.js + 报告 scripts/economist-index.json，
 *        并默认导出 1 本完整章节文本与封面，供书架→预览链路验证
 *   node scripts/scan-economist.js --booklist
 *        只输出书架清单（不生成精读草稿，不改 articles.js）
 *   node scripts/scan-economist.js --gen-reading
 *        从章节里切片成考研阅读长度，生成精读草稿到 scripts/reading-drafts.json
 *   node scripts/scan-economist.js --gen-reading --write --limit 5
 *        并把 5 篇草稿合并进 js/data/articles.js（自动 .bak 备份、按 id 去重）
 *   node scripts/scan-economist.js --export-text
 *        【批量正文导出】遍历整本书架，读取 epub（优先）/ mobi / 可复制文本 pdf，
 *        提取目录结构 + 章节纯文本（剔除 html 标签、冗余换行、多余空白），
 *        每本写到独立数据目录 js/data/books/<id>.js，并写配套元数据
 *        js/data/books/export-manifest.json（逐本 status：ready / parse-fail /
 *        not-exported，以实际解析结果为准，不做 encrypted 判定）。
 *        控制台逐本打印成功 / 失败书名。解析失败不阻塞其它书目。
 *   node scripts/scan-economist.js --export-text 10 --covers
 *        只导出前 10 本（旧行为，向后兼容）并导出封面 assets/covers/
 *   node scripts/scan-economist.js --merge import-xxx.js
 *        合并网页端下载的草稿片段（保留的旧能力）
 *   --dir <路径>  指定目录，默认 D:\english-magazine\awesome-english-ebooks\01_economist
 *   --limit N     限制草稿篇数   --no-parse 只列文件名不解析内容（快速清单）
 *
 * 【状态标记说明】books.js 中每本的 textStatus：
 *   ready        = 正文已成功导出到 js/data/books/<id>.js，book.html 直接加载浏览
 *   not-exported = 解析成功但本次未导出正文（书架卡片显示「未导出」）
 *   parse-fail   = 实际解析失败（书架保留书目，预览页给友好提示，不阻塞页面）
 *   没有 encrypted 状态：DRM / 扫描版等一律按实际解析结果归到 parse-fail。
 *
 * 【人工复核要求】
 * 脚本只产出「草稿」：原文、标题、来源由脚本提取；生词、长难句、短语、中文译文、
 * 考研阅读习题都是空数组或占位模板，必须人工校验、完善之后才能上线使用。
 * 外刊原文仅供个人学习研究，版权归原刊物所有，不作商业用途。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const T = require('./lib/text-utils');
const { parseEpub } = require('./lib/epub-reader');
const { parseMobi } = require('./lib/mobi-reader');
const { parsePdf } = require('./lib/pdf-reader');

const ROOT = path.resolve(__dirname, '..');
const ARTICLES_JS = path.join(ROOT, 'js', 'data', 'articles.js');
const BOOKS_JS = path.join(ROOT, 'js', 'data', 'books.js');
const BOOK_TEXT_DIR = path.join(ROOT, 'js', 'data', 'books');
const EXPORT_MANIFEST = path.join(BOOK_TEXT_DIR, 'export-manifest.json');
const COVER_DIR = path.join(ROOT, 'assets', 'covers');
const INDEX_FILE = path.join(__dirname, 'economist-index.json');
const DRAFT_FILE = path.join(__dirname, 'reading-drafts.json');
const DEFAULT_DIR = 'D:\\english-magazine\\awesome-english-ebooks\\01_economist';
const DRAFT_NOTE = '导入草稿：必须人工校验原文，补全生词、长难句、短语、考研习题与翻译后才能上线使用。';
const Q_TYPES = ['细节题', '推理判断题', '主旨态度题', '词义猜测题'];
const TYPE_TIPS = {
  '细节题': '细节题先找题干关键词，回原文定位后做同义替换比对；正确项常为原文 paraphrase。',
  '推理判断题': '推理题答案须能从原文推出但不能推过头；优先找转折词、评价性形容词与段尾结论句。',
  '主旨态度题': '态度题抓评价性形容词与转折词，选项用考研标准态度词；委婉语气不等于 neutral。',
  '词义猜测题': '词义猜测靠上下文并列 / 转折 / 因果与搭配宾语，不靠词汇量。'
};
const TYPE_THINKING = {
  '细节题': '用题干定位词锁定段落与句子，再逐词比对选项与定位句的同义替换。',
  '推理判断题': '先确定对应段落范围，再看作者评价与转折，推出言外之意但停在证据可支撑的边界内。',
  '主旨态度题': '串读各段首末句，归纳反复强调的对象与褒贬色彩，再与标准态度词逐一比对。',
  '词义猜测题': '把生词放回原句，找并列 / 对照 / 因果信号与搭配对象，用上下文反推词义。'
};
const EXT_PRIORITY = { '.epub': 0, '.mobi': 1, '.pdf': 2, '.txt': 3, '.md': 3, '.markdown': 3 };
const SKIP_RE = /加密|DRM|扫描版|无文字层|无法提取|不支持|结构异常|损坏/;

function args() {
  const out = {
    dir: DEFAULT_DIR, write: false, merge: null, limit: 5, booklist: false,
    genReading: false, exportText: 1, exportAll: false, covers: false, noParse: false, help: false
  };
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    const k = a[i];
    if (k === '--dir' && a[i + 1]) out.dir = a[++i];
    else if (k === '--merge' && a[i + 1]) out.merge = a[++i];
    else if (k === '--limit' && a[i + 1]) out.limit = Math.max(1, Number(a[++i]) || 1);
    else if (k === '--export-text') {
      // 无数字参数 = 全量导出整个书架；--export-text N = 只导出前 N 本（旧行为）
      if (a[i + 1] && /^\d+$/.test(a[i + 1])) out.exportText = Math.max(0, Number(a[++i]) || 0);
      else { out.exportText = Infinity; out.exportAll = true; }
    }
    else if (k === '--write') out.write = true;
    else if (k === '--booklist') out.booklist = true;
    else if (k === '--gen-reading') out.genReading = true;
    else if (k === '--covers') out.covers = true;
    else if (k === '--no-parse') out.noParse = true;
    else if (k === '--help' || k === '-h') out.help = true;
  }
  return out;
}
function pad(n) { return String(n).padStart(2, '0'); }
function slug(s, max) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, max || 40) || 'article';
}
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
/* ---------- 目录扫描：按期次分组，epub 优先 ---------- */
function scan(dir) {
  const files = [], issues = [], byExt = {};
  function walk(p, depth) {
    if (depth > 4) return;
    let entries;
    try { entries = fs.readdirSync(p, { withFileTypes: true }); }
    catch (e) { issues.push('无法读取目录 ' + p + '：' + e.message); return; }
    entries.forEach(function (en) {
      const full = path.join(p, en.name);
      if (en.isDirectory()) { walk(full, depth + 1); return; }
      if (!en.isFile()) return;
      files.push(full);
      const ext = path.extname(en.name).toLowerCase() || '(无扩展名)';
      byExt[ext] = (byExt[ext] || 0) + 1;
    });
  }
  walk(dir, 0);
  const issuesMap = new Map();
  files.forEach(function (f) {
    const rel = path.relative(dir, f).replace(/\\/g, '/');
    const m = rel.match(/(te_(\d{4})\.(\d{2})\.(\d{2}))/);
    const key = m ? m[1] : ('single:' + path.basename(f));
    if (!issuesMap.has(key)) issuesMap.set(key, { key: key, date: m ? m[2] + '-' + m[3] + '-' + m[4] : '', files: [] });
    issuesMap.get(key).files.push({ rel: rel, abs: f, ext: path.extname(f).toLowerCase(), size: fs.statSync(f).size });
  });
  return { files, issues, byExt, issuesMap: Array.from(issuesMap.values()).sort((a, b) => a.key.localeCompare(b.key)) };
}
function pickBest(issue) {
  return issue.files
    .filter(f => EXT_PRIORITY[f.ext] !== undefined && !/README\.md$/i.test(f.rel))
    .sort((a, b) => EXT_PRIORITY[a.ext] - EXT_PRIORITY[b.ext])[0] || null;
}
function parseBook(file) {
  const ext = file.ext;
  try {
    if (ext === '.epub') return parseEpub(file.abs);
    if (ext === '.mobi') return parseMobi(file.abs);
    if (ext === '.pdf') return parsePdf(file.abs);
    if (ext === '.txt' || ext === '.md' || ext === '.markdown') {
      const raw = fs.readFileSync(file.abs, 'utf8');
      const title = (/^#\s+(.+)$/m.exec(raw) || [, ''])[1].trim();
      const text = T.toParagraphs(T.htmlToText(raw), 8).join('\n\n');
      if (T.countWords(text) < 60) return { ok: false, format: ext.slice(1), reason: '正文过短，无法提取文字', chapters: [] };
      return {
        ok: true, format: ext.slice(1), meta: { title: title || path.basename(file.abs, ext), author: '', date: '' },
        toc: [], chapters: [{ id: 'C01', title: title || '正文', text: text, wordCount: T.countWords(text) }], warnings: []
      };
    }
  } catch (e) {
    return { ok: false, format: ext.slice(1), reason: '解析异常：' + e.message, chapters: [] };
  }
  return { ok: false, format: ext.slice(1), reason: '不支持的格式', chapters: [] };
}
/* ---------- 产物 a：书架清单 js/data/books.js ---------- */
function makeBookObject(issue, parsed, best, opt) {
  const id = slug(issue.key.replace(/^te_/, 'economist-').replace(/\./g, '-'), 60);
  const date = issue.date || (parsed.meta && parsed.meta.date) || '';
  const chapters = (parsed.chapters || []).map(function (c) {
    return { id: c.id, title: c.title, wordCount: c.wordCount };
  });
  const ext = best.ext.replace('.', '');
  return {
    id: id,
    title: 'The Economist · ' + (date || issue.key),
    bookTitle: (parsed.meta && parsed.meta.title) || issue.key,
    source: 'The Economist',
    author: (parsed.meta && parsed.meta.author) || '',
    date: date,
    format: ext,
    formats: Array.from(new Set(issue.files.map(f => f.ext.replace('.', '')).filter(Boolean))),
    size: best.size,
    file: best.rel,
    chapterCount: chapters.length,
    wordCount: chapters.reduce((n, c) => n + c.wordCount, 0),
    toc: (parsed.toc || []).slice(0, 60),
    chapters: chapters,
    cover: opt.coverMap[id] || '',
    hasText: !!opt.textMap[id],
    /* textStatus 以实际解析 / 导出结果为准，不写 encrypted 判定；
       'ready' | 'not-exported' | 'parse-fail'，未标记时前端回退到 hasText 兼容旧数据 */
    textStatus: 'not-exported',
    textFile: 'js/data/books/' + id + '.js',
    note: '由 Node 脚本扫描生成；预览全书需先导出章节文本（node scripts/scan-economist.js --export-text），或在网页端手动选择电子书文件。'
  };
}
/* 解析失败的书也保留在书架上，方便用户看到「未导出 / 解析失败」提示，不阻塞页面 */
function makeFailedBook(issue, best, reason) {
  const id = slug(issue.key.replace(/^te_/, 'economist-').replace(/\./g, '-'), 60);
  return {
    id: id,
    title: 'The Economist · ' + (issue.date || issue.key),
    bookTitle: path.basename(best.rel),
    source: 'The Economist', author: '', date: issue.date || '',
    format: best.ext.replace('.', ''),
    formats: Array.from(new Set(issue.files.map(f => f.ext.replace('.', '')).filter(Boolean))),
    size: best.size, file: best.rel, chapterCount: 0, wordCount: 0,
    toc: [], chapters: [], cover: '', hasText: false,
    textStatus: 'parse-fail', textFile: '', parseError: reason || '无法提取文本',
    note: '该书正文解析失败，可在本页手动上传电子书文件做临时预览。'
  };
}
function writeBooksJs(books) {
  const body = '/* kaoyan-reader · 外刊书架清单\n' +
    ' * 由 node scripts/scan-economist.js --booklist 自动生成，请勿手工大改。\n' +
    ' * 安全限制：浏览器不能遍历本地目录，本文件是 Node 扫描产物；章节正文按需放在 js/data/books/<id>.js。\n' +
    ' * 原文版权归原刊物所有，仅供个人学习研究，不作商业用途。\n' +
    ' * 生成时间：' + new Date().toISOString() + '\n */\n' +
    'window.BOOKS = ' + JSON.stringify(books, null, 2) + ';\n';
  fs.writeFileSync(BOOKS_JS, body, 'utf8');
}
/* 基础清洗：剔除残留 html 标签、实体、冗余换行与多余空白，保留自然段分隔 */
function cleanChapterText(text) {
  return T.htmlToText(text)
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
function writeChapterText(id, chapters, toc) {
  if (!fs.existsSync(BOOK_TEXT_DIR)) fs.mkdirSync(BOOK_TEXT_DIR, { recursive: true });
  const clean = chapters.map(function (c) {
    const text = cleanChapterText(c.text);
    return { id: c.id, title: T.cleanTitle(c.title || c.id), text: text, wordCount: T.countWords(text) };
  }).filter(c => c.text && c.wordCount >= 20);
  const body = '/* 目录 + 章节纯文本（node scripts/scan-economist.js --export-text 导出）\n' +
    ' * 已剔除 html 标签、冗余换行与多余空白；仅供个人学习，版权归原刊物所有。\n' +
    ' * 生成时间：' + new Date().toISOString() + '\n */\n' +
    'window.BOOK_CHAPTERS = window.BOOK_CHAPTERS || {};\n' +
    'window.BOOK_TOC = window.BOOK_TOC || {};\n' +
    'window.BOOK_CHAPTERS[' + JSON.stringify(id) + '] = ' + JSON.stringify(clean) + ';\n' +
    'window.BOOK_TOC[' + JSON.stringify(id) + '] = ' + JSON.stringify(toc || []) + ';\n';
  fs.writeFileSync(path.join(BOOK_TEXT_DIR, id + '.js'), body, 'utf8');
  return clean;
}
/* 导出元数据：与 js/data/books.js 索引配套，记录每本书的正文导出状态 */
function writeExportManifest(books, meta) {
  if (!fs.existsSync(BOOK_TEXT_DIR)) fs.mkdirSync(BOOK_TEXT_DIR, { recursive: true });
  const data = {
    generatedAt: new Date().toISOString(),
    command: 'node scripts/scan-economist.js --export-text',
    statusField: 'textStatus: ready = 正文已导出 / not-exported = 未导出 / parse-fail = 实际解析失败',
    total: books.length,
    ready: books.filter(b => b.textStatus === 'ready').length,
    notExported: books.filter(b => b.textStatus === 'not-exported').length,
    parseFail: books.filter(b => b.textStatus === 'parse-fail').length,
    ...meta,
    books: books.map(b => ({
      id: b.id, title: b.title, format: b.format, textStatus: b.textStatus,
      textFile: b.textFile, chapterCount: b.chapterCount, wordCount: b.wordCount,
      parseError: b.parseError || ''
    }))
  };
  fs.writeFileSync(EXPORT_MANIFEST, JSON.stringify(data, null, 2), 'utf8');
  return data;
}
/* ---------- 产物 b：精读草稿（--gen-reading） ---------- */
function makeReadingDrafts(books, parsedMap, opt) {
  const out = [];
  for (const b of books) {
    if (out.length >= opt.limit) break;
    const parsed = parsedMap[b.id];
    if (!parsed || !parsed.ok) continue;
    for (const ch of parsed.chapters) {
      if (out.length >= opt.limit) break;
      if (ch.wordCount < 280 || /^(The world this week|Leaders|Letters|Briefing|PDF 章节|章节 \d+)/i.test(ch.title)) continue;
      const slices = T.sliceReading(ch.text, { min: 300, max: 750 });
      const chosen = (slices[0] || ch.text).trim();
      const title = T.cleanTitle(ch.title) || (b.title + ' · ' + ch.id);
      /* 去掉章节标题行（epub 正文里常重复一次标题），保证 paragraphs 只有原文 */
      const paras = T.toParagraphs(chosen, 5).filter(function (p) {
        const q = p.trim(), low = q.toLowerCase();
        if (!q) return false;
        return !(low.length < 140 && (low === title.toLowerCase() ||
          title.toLowerCase().indexOf(low) === 0 || low.indexOf(title.toLowerCase()) === 0));
      });
      const body = paras.join(' ');
      if (!paras.length || T.countWords(body) < 250) continue;
      out.push({
        id: (b.date || '19700101').replace(/-/g, '') + '-economist-' + slug(title, 40) + '-' + ch.id.toLowerCase(),
        title: title,
        source: 'The Economist',
        author: b.author || '',
        date: b.date,
        topic: '待补充',
        level: '待评级',
        wordCount: T.countWords(body),
        sourceUrl: '',
        category: 'economist',
        status: 'draft',
        bookId: b.id,
        chapterId: ch.id,
        draftNote: DRAFT_NOTE,
        paragraphs: paras.slice(0, 20).map((p, i) => ({ id: 'P' + pad(i + 1), text: p, translation: '' })),
        words: [], phrases: [], sentences: [],
        questions: questionSkeletons()
      });
    }
  }
  return out;
}
/* ---------- 合并进 articles.js（幂等，不改动旧对象） ---------- */
function existingIds() {
  try {
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(ARTICLES_JS, 'utf8'), ctx);
    return new Set((ctx.window.ARTICLES || []).map(a => a.id));
  } catch (e) {
    console.warn('  ! 读取现有 articles.js 失败，将按空集合处理：' + e.message);
    return new Set();
  }
}
function mergeIntoArticles(objects, label) {
  const ids = existingIds();
  const seen = new Set(ids);
  const unique = [];
  objects.forEach(o => { if (!seen.has(o.id)) { seen.add(o.id); unique.push(o); } });
  if (!unique.length) { console.log('  没有需要合并的新对象（id 均已存在）。'); return 0; }
  const src = fs.readFileSync(ARTICLES_JS, 'utf8');
  const idx = src.lastIndexOf('\n];');
  if (idx < 0) throw new Error('articles.js 结构异常：未找到数组结束标记 "\\n];"');
  try { fs.copyFileSync(ARTICLES_JS, ARTICLES_JS + '.bak'); }
  catch (e) { console.warn('  ! 备份失败（继续写入）：' + e.message); }
  const blocks = unique.map(o => '  ' + JSON.stringify(o, null, 2).split('\n').join('\n  '));
  fs.writeFileSync(ARTICLES_JS, src.slice(0, idx) + ',\n' + blocks.join(',\n') + '\n' + src.slice(idx + 1), 'utf8');
  console.log('  ✔ 已把 ' + unique.length + ' 篇' + label + '合并进 js/data/articles.js（原文件备份为 articles.js.bak）');
  console.log('  ! ' + DRAFT_NOTE);
  return unique.length;
}

function main() {
  const opt = args();
  if (opt.help) { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^\/\*+\s*/, '')); return; }
  console.log('== kaoyan-reader · Economist 目录扫描（模式 B · epub/mobi/pdf）==');

  /* 网页草稿片段合并：不扫描目录 */
  if (opt.merge) {
    const f = path.resolve(opt.merge);
    if (!fs.existsSync(f)) { console.error('  ✗ 找不到片段文件：' + f); process.exitCode = 1; return; }
    try {
      const ctx = { window: {} };
      vm.createContext(ctx);
      vm.runInContext(fs.readFileSync(f, 'utf8'), ctx);
      const objs = ctx.window.IMPORTED_ARTICLES;
      if (!Array.isArray(objs) || !objs.length) { console.error('  ✗ 片段中没有 window.IMPORTED_ARTICLES 数组。'); process.exitCode = 1; return; }
      mergeIntoArticles(objs, '导入草稿片段');
    } catch (e) { console.error('  ✗ 合并失败：' + e.message); process.exitCode = 1; }
    return;
  }

  const dir = path.resolve(opt.dir);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    console.error('  ✗ 目录不存在或不是文件夹：' + dir);
    console.error('    请用 --dir <路径> 指定；网页端无法代替本脚本访问本地磁盘。');
    process.exitCode = 1;
    return;
  }
  const s = scan(dir);
  console.log('  目录：' + dir);
  console.log('  文件总数：' + s.files.length + '，期次 / 分组：' + s.issuesMap.length);
  console.log('  扩展名分布：' + Object.entries(s.byExt).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + '×' + v).join('  '));

  const books = [], parsedMap = {}, skipLog = [], warnings = [];
  const coverMap = {}, textMap = {};
  const exportLog = { ready: [], failed: [] };
  if (!fs.existsSync(COVER_DIR)) fs.mkdirSync(COVER_DIR, { recursive: true });
  let textExported = 0;
  const exportMode = opt.exportAll || opt.exportText > 1;
  if (exportMode) console.log(opt.exportAll
    ? '  → 批量正文导出模式：遍历整本书架（--export-text）'
    : '  → 正文导出模式：导出前 ' + opt.exportText + ' 本');

  s.issuesMap.forEach(function (issue) {
    const best = pickBest(issue);
    if (!best) { skipLog.push({ file: issue.key, reason: '无可解析的电子书格式（仅 README / 音频清单等）' }); return; }
    let parsed;
    if (opt.noParse) {
      parsed = { ok: true, format: best.ext.slice(1), meta: { title: issue.key, author: '', date: '' }, toc: [], chapters: [], warnings: [] };
    } else {
      parsed = parseBook(best);
    }
    if (!parsed.ok) {
      /* 状态以实际解析结果为准：解析失败也保留书目，页面给提示而不阻塞 */
      const reason = parsed.reason || '无法提取文本';
      skipLog.push({ file: best.rel, reason: reason });
      const fb = makeFailedBook(issue, best, reason);
      books.push(fb);
      exportLog.failed.push({ title: fb.title, file: best.rel, reason: reason });
      if (opt.exportAll) console.log('  ✗ [parse-fail] ' + fb.title + ' → ' + reason);
      return;
    }
    (parsed.warnings || []).forEach(w => warnings.push(best.rel + '：' + w));
    const b = makeBookObject(issue, parsed, best, { coverMap, textMap });
    // 后续要用到的 id 在 makeBookObject 内生成，这里回写导出结果后再补字段
    parsedMap[b.id] = parsed;
    books.push(b);
    /* 封面导出 */
    if (opt.covers && parsed.cover && parsed.cover.data) {
      const name = b.id + path.extname(parsed.cover.name || '.jpg');
      try {
        fs.writeFileSync(path.join(COVER_DIR, name), parsed.cover.data);
        coverMap[b.id] = 'assets/covers/' + name;
        b.cover = coverMap[b.id];
      } catch (e) { warnings.push('封面写入失败 ' + b.id + '：' + e.message); }
    }
    /* 章节正文导出：全量模式强制重导全部；N 模式沿用配额（默认 1 本用于验证链路） */
    const already = fs.existsSync(path.join(BOOK_TEXT_DIR, b.id + '.js'));
    const shouldExport = parsed.chapters.length &&
      (opt.exportAll || (textExported < opt.exportText && !already));
    if (shouldExport) {
      try {
        const clean = writeChapterText(b.id, parsed.chapters, parsed.toc);
        if (!clean.length) throw new Error('清洗后无有效章节正文');
        textMap[b.id] = true; b.hasText = true; b.textStatus = 'ready';
        textExported++;
        exportLog.ready.push({ title: b.title, chapters: clean.length, words: clean.reduce((n, c) => n + c.wordCount, 0) });
        if (opt.exportAll) console.log('  ✔ [ready] ' + b.title + ' → ' + clean.length + ' 章 / ' +
          clean.reduce((n, c) => n + c.wordCount, 0) + ' 词');
      } catch (e) {
        b.textStatus = 'parse-fail'; b.parseError = '正文导出失败：' + e.message;
        warnings.push('章节文本导出失败 ' + b.id + '：' + e.message);
        exportLog.failed.push({ title: b.title, file: best.rel, reason: b.parseError });
        if (opt.exportAll) console.log('  ✗ [parse-fail] ' + b.title + ' → ' + e.message);
      }
    }
  });
  /* 已有导出文件且本次未重导的书也标记 ready（重复运行不重复导出） */
  books.forEach(function (b) {
    if (b.textStatus === 'parse-fail') return;
    if (fs.existsSync(path.join(BOOK_TEXT_DIR, b.id + '.js'))) {
      b.hasText = true; b.textStatus = 'ready';
    }
    if (!b.cover) {
      const guess = fs.readdirSync(COVER_DIR).find(n => n.indexOf(b.id) === 0);
      if (guess) b.cover = 'assets/covers/' + guess;
    }
  });
  const manifest = writeExportManifest(books, { exportedThisRun: textExported, log: exportLog });

  writeBooksJs(books);
  const report = {
    scannedAt: new Date().toISOString(),
    dir: dir,
    fileCount: s.files.length,
    byExt: s.byExt,
    issueCount: s.issuesMap.length,
    bookCount: books.length,
    skipped: skipLog,
    warnings: warnings,
    exportedText: Object.keys(textMap),
    export: {
      statusField: manifest.statusField,
      ready: manifest.ready, notExported: manifest.notExported, parseFail: manifest.parseFail,
      exportedThisRun: textExported, manifest: 'js/data/books/export-manifest.json'
    },
    books: books.map(b => ({ id: b.id, title: b.title, format: b.format, chapterCount: b.chapterCount, wordCount: b.wordCount, hasText: b.hasText, textStatus: b.textStatus, textFile: b.textFile, cover: b.cover })),
    files: s.files.map(f => path.relative(dir, f).replace(/\\/g, '/')),
    note: DRAFT_NOTE
  };
  fs.writeFileSync(INDEX_FILE, JSON.stringify(report, null, 2), 'utf8');

  console.log('  ✔ 书架清单：' + books.length + ' 本 → js/data/books.js');
  console.log('  ✔ 扫描报告：scripts/economist-index.json（含完整文件清单与跳过日志）');
  console.log('  ✔ 章节正文导出：本次 ' + textExported + ' 本，累计 ready ' + manifest.ready +
    ' 本 / 未导出 ' + manifest.notExported + ' 本 / 解析失败 ' + manifest.parseFail + ' 本');
  console.log('  ✔ 导出元数据：js/data/books/export-manifest.json（与 books.js 索引配套）');
  console.log('  ✔ 封面导出：' + Object.keys(coverMap).length + ' 张 → assets/covers/');
  if (!opt.exportAll && exportLog.ready.length) {
    console.log('  导出成功书目：');
    exportLog.ready.slice(0, 10).forEach(x => console.log('    ✔ ' + x.title + ' → ' + x.chapters + ' 章 / ' + x.words + ' 词'));
    if (exportLog.ready.length > 10) console.log('    … 其余 ' + (exportLog.ready.length - 10) + ' 本见 export-manifest.json');
  }
  if (exportLog.failed.length) {
    console.log('  导出失败 / 解析失败书目（' + exportLog.failed.length + ' 本，不阻塞其它书）：');
    exportLog.failed.slice(0, 10).forEach(x => console.log('    ✗ ' + x.title + ' → ' + x.reason));
    if (exportLog.failed.length > 10) console.log('    … 其余 ' + (exportLog.failed.length - 10) + ' 本见 scripts/economist-index.json');
  }
  console.log('  书目示例（前 5）：');
  books.slice(0, 5).forEach(b => console.log('    · ' + b.id + ' | ' + b.format + ' | ' + b.chapterCount + ' 章 | ' + b.wordCount + ' 词 | 正文' + (b.hasText ? '已导出' : '未导出')));
  if (skipLog.length) {
    console.log('  ⚠ 自动跳过 ' + skipLog.length + ' 项（加密 / 扫描版 / 无法提取文本 / 无可解析格式）：');
    skipLog.slice(0, 8).forEach(x => console.log('    ! ' + x.file + ' → ' + x.reason));
    if (skipLog.length > 8) console.log('    … 其余 ' + (skipLog.length - 8) + ' 条见 scripts/economist-index.json');
  }
  if (warnings.length) {
    console.log('  ⚠ 解析告警 ' + warnings.length + ' 条');
    warnings.slice(0, 5).forEach(w => console.log('    ! ' + w));
  }

  /* --gen-reading：切片生成精读草稿 */
  if (opt.genReading) {
    const drafts = makeReadingDrafts(books, parsedMap, opt);
    fs.writeFileSync(DRAFT_FILE, JSON.stringify(drafts, null, 2), 'utf8');
    console.log('  ✔ 精读草稿：' + drafts.length + ' 篇 → scripts/reading-drafts.json（原文 / 标题 / 来源已填，其余待人工补全）');
    drafts.slice(0, 5).forEach(d => console.log('    · ' + d.id + ' | ' + d.wordCount + ' 词 | ' + d.paragraphs.length + ' 段 | ' + d.title.slice(0, 60)));
    if (opt.write) mergeIntoArticles(drafts, '精读草稿');
    else console.log('    提示：加 --write 才会把草稿合并进 js/data/articles.js。');
  }
  if (opt.booklist) console.log('  （--booklist 模式：只输出书架清单，未改动 articles.js）');
  console.log('  ! ' + DRAFT_NOTE);
  console.log('  ! 浏览器 file:// 无法遍历本地目录；本脚本仅在本地运行，网页不访问磁盘。');
}
try { main(); }
catch (e) { console.error('  ✗ 扫描失败：' + (e && e.message ? e.message : '未知错误')); process.exitCode = 1; }
