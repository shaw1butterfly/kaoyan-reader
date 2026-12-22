/*
 * EPUB 解析（零依赖）：ZIP 容器 → container.xml → OPF 元信息 / manifest / spine
 * → 按阅读顺序读取 XHTML 章节 → 纯文本章节列表。
 * 加密（META-INF/encryption.xml、Adobe/DRM 标记）会显式标注并跳过。
 */
'use strict';
const { readZip } = require('./zip-reader');
const T = require('./text-utils');

function attrs(tag, name) {
  const m = tag.match(new RegExp(name + '="([^"]*)"'));
  return m ? m[1] : '';
}
function firstTag(xml, name) {
  const m = xml.match(new RegExp('<' + name + '\\b[^>]*>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? T.decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
}
function txt(s) { return T.decodeEntities(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); }

function parseEpub(filePath) {
  const zip = readZip(filePath);
  const warnings = [];
  const encrypted = zip.has('META-INF/encryption.xml') ||
    zip.names().some(n => /rights\.xml|drm|adept/i.test(n));
  if (encrypted) return { ok: false, format: 'epub', reason: 'DRM 加密电子书，无法提取文字', chapters: [], warnings };

  const container = zip.has('META-INF/container.xml')
    ? zip.read('META-INF/container.xml').toString('utf8') : '';
  const rootM = container.match(/full-path="([^"]+)"/);
  const opfName = rootM ? rootM[1] : zip.names().find(n => /\.opf$/i.test(n));
  if (!opfName || !zip.has(opfName)) {
    return { ok: false, format: 'epub', reason: '找不到 OPF 文件（EPUB 结构异常）', chapters: [], warnings };
  }
  const opf = zip.read(opfName).toString('utf8');
  const base = opfName.includes('/') ? opfName.slice(0, opfName.lastIndexOf('/') + 1) : '';
  const meta = {
    title: T.cleanTitle(firstTag(opf, 'dc:title') || '未命名电子书'),
    author: firstTag(opf, 'dc:creator'),
    language: firstTag(opf, 'dc:language'),
    date: firstTag(opf, 'dc:date') || firstTag(opf, 'dcterms:modified').slice(0, 10),
    description: firstTag(opf, 'dc:description')
  };

  /* manifest: id → href */
  const manifest = {};
  (opf.match(/<manifest\b[\s\S]*?<\/manifest>/i) || [''])[0]
    .replace(/<item\s[^>]*\/?>/gi, tag => {
      const id = attrs(tag, 'id'), href = attrs(tag, 'href');
      if (id && href) manifest[id] = { href: T.decodeEntities(href), type: attrs(tag, 'media-type'), properties: attrs(tag, 'properties') };
      return '';
    });
  /* spine: 阅读顺序 */
  const spine = (opf.match(/<spine\b[\s\S]*?<\/spine>/i) || [''])[0];
  const order = [];
  spine.replace(/<itemref\b[^>]*\/?>/gi, tag => {
    const id = attrs(tag, 'idref');
    if (id && manifest[id]) order.push(manifest[id]);
    return '';
  });
  /* nav / ncx 目录 */
  const navItem = Object.values(manifest).find(x => /ncx/i.test(x.type || '') || /\bnav\b/.test(x.properties || '')) ||
    Object.values(manifest).find(x => /nav\.x?html$/i.test(x.href));
  const tocPath = (navItem && zip.has(base + navItem.href) ? base + navItem.href : '') ||
    zip.names().find(n => /book_toc\.html|\.ncx$|toc\.x?html$/i.test(n)) || '';
  const toc = [];
  if (tocPath && zip.has(tocPath)) {
    const raw = zip.read(tocPath).toString('utf8');
    const re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const title = txt(m[2]);
      if (title && title.length < 160) toc.push({ title: title, href: T.decodeEntities(m[1]) });
    }
    if (!toc.length) {
      // NCX：<navPoint> 下 <navLabel><text> 与 <content src> 配对
      const re2 = /<navPoint\b[\s\S]*?<navLabel>\s*<text>([\s\S]*?)<\/text>[\s\S]*?<content\s+src="([^"]+)"/gi;
      while ((m = re2.exec(raw)) !== null) toc.push({ title: txt(m[1]), href: T.decodeEntities(m[2]) });
      if (!toc.length) {
        const re3 = /<text>([\s\S]*?)<\/text>/gi;
        while ((m = re3.exec(raw)) !== null) { const t = txt(m[1]); if (t) toc.push({ title: t, href: '' }); }
      }
    }
  }

  /* 逐章提取文本 */
  const chapters = [];
  order.forEach(function (item, i) {
    if (!/\.x?html?$/i.test(item.href)) return;
    const name = base + item.href.split('#')[0];
    if (!zip.has(name)) return;
    let html;
    try { html = zip.read(name).toString('utf8'); }
    catch (e) { warnings.push('章节解压失败 ' + name + '：' + e.message); return; }
    const title = T.cleanTitle(firstTag(html, 'title') ||
      (html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [, ''])[1].replace(/<[^>]+>/g, ' ')) ||
      'Chapter ' + (chapters.length + 1);
    if (/ad_page|book_toc|cover\.xhtml/i.test(name) || /优质App推荐/i.test(title)) return;
    const body = (html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [, html])[1];
    const paras = T.toParagraphs(T.htmlToText(body), 8);
    const text = paras.join('\n\n');
    if (T.countWords(text) < 60) return; // 目录页 / 栏目索引页 / 广告页
    chapters.push({
      id: 'C' + String(chapters.length + 1).padStart(2, '0'),
      title: title,
      text: text,
      wordCount: T.countWords(text)
    });
  });

  /* 封面（可选导出） */
  let cover = null;
  const coverName = Object.values(manifest).find(x => /cover-image/.test(JSON.stringify(x))) ||
    Object.values(manifest).find(x => /cover\.(jpg|jpeg|png)$/i.test(x.href));
  if (coverName) {
    const cn = base + coverName.href;
    if (zip.has(cn)) {
      try { cover = { name: cn.split('/').pop(), data: zip.read(cn) }; }
      catch (e) { warnings.push('封面解压失败：' + e.message); }
    }
  }

  if (!chapters.length) {
    return { ok: false, format: 'epub', reason: '图片扫描版或无可提取文本章节', chapters: [], meta, toc, warnings };
  }
  return { ok: true, format: 'epub', meta, toc, chapters, cover, encrypted: false, warnings };
}
module.exports = { parseEpub };
