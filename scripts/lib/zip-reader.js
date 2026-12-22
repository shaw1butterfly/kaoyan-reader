/*
 * 零依赖 ZIP 读取器（Node 内置 zlib 即可，无需 npm install）
 * epub 本质是 ZIP：这里手工解析 EOCD / Central Directory / Local Header，
 * 只按需解压取用的条目，避免把整本 10MB 电子书全部展开。
 */
'use strict';
const zlib = require('zlib');

function readZip(filePath) {
  const buf = require('fs').readFileSync(filePath);
  if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) {
    throw new Error('不是有效的 ZIP / EPUB 容器');
  }
  // EOCD（End Of Central Directory）在文件尾部 22 + comment(<=65535) 字节内
  let eocd = -1;
  const from = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= from; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP 结构损坏：找不到中央目录');
  let count = buf.readUInt16LE(eocd + 10);
  let cdOff = buf.readUInt32LE(eocd + 16);
  // ZIP64 / 多光盘的简单兜底
  if (cdOff === 0xffffffff || count === 0xffff) {
    const z64 = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x06, 0x06]));
    if (z64 >= 0) {
      const z64Off = Number(buf.readBigUInt64LE(z64 + 40));
      const d = buf.slice(z64Off);
      if (d.readUInt32LE(0) === 0x02014b50) { cdOff = z64Off; count = buf.readUInt16LE(eocd + 10); }
    }
  }
  const entries = new Map();
  let p = cdOff;
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const rawSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    entries.set(name, { method, compSize, rawSize, localOff });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return {
    names: () => Array.from(entries.keys()),
    has: (n) => entries.has(n),
    size: (n) => (entries.get(n) || {}).rawSize || 0,
    /* 返回 Buffer；解压失败抛错由调用方捕获并标注跳过 */
    read(name) {
      const e = entries.get(name);
      if (!e) return null;
      if (e.localOff + 30 > buf.length || buf.readUInt32LE(e.localOff) !== 0x04034b50) {
        throw new Error('ZIP 本地头损坏：' + name);
      }
      const ln = buf.readUInt16LE(e.localOff + 26);
      const lx = buf.readUInt16LE(e.localOff + 28);
      const start = e.localOff + 30 + ln + lx;
      const data = buf.slice(start, start + e.compSize);
      if (e.method === 0) return data;
      if (e.method === 8) return zlib.inflateRawSync(data);
      throw new Error('不支持的 ZIP 压缩方式 ' + e.method + '：' + name);
    }
  };
}
module.exports = { readZip };
