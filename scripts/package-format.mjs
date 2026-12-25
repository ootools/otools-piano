// Self-contained OTools ZIP32 format, adapted from otools-v2ex and otools-linuxdo.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const digest = data => createHash('sha256').update(data).digest('hex');

/**
 * 扫描 JSON 文本里的重复对象键（同一层级、同一拼写出现两次及以上）。
 * JSON.parse 会静默丢弃重复键（后值覆盖前值），而宿主 serde 遇到已知字段
 * 的重复直接报「duplicate field」拒收，所以打包前必须按 serde 的口径自查。
 * 返回重复键的层级路径（按首次出现顺序，如 a[1].b）。
 */
function duplicateJsonKeys(text) {
  const duplicates = [];
  // 栈里每个容器：isObject、已见键、路径前缀、对象层的最近键、数组层的元素下标（=已见逗号数）
  const stack = [];
  let inString = false;
  let escaped = false;
  let stringStart = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') {
        inString = false;
        // 刚结束的字符串是不是键：当前容器是对象，且其后（跳过空白）紧跟 ':'
        let j = i + 1;
        while (j < text.length && /\s/.test(text[j])) j += 1;
        const top = stack[stack.length - 1];
        if (top?.isObject && text[j] === ':') {
          // 键名按 JSON 转义还原后再比较（"\u0061" 与 "a" 是同一个键）
          const key = JSON.parse(text.slice(stringStart, i + 1));
          const where = top.prefix ? `${top.prefix}.${key}` : key;
          if (top.keys.has(key)) {
            if (!duplicates.includes(where)) duplicates.push(where);
          } else {
            top.keys.add(key);
            top.lastKey = key;
          }
        }
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      escaped = false;
      stringStart = i;
      continue;
    }
    if (ch === '{' || ch === '[') {
      const parent = stack[stack.length - 1];
      const prefix = !parent ? ''
        : parent.isObject && parent.lastKey
          ? (parent.prefix ? `${parent.prefix}.${parent.lastKey}` : parent.lastKey)
          : parent.isObject ? parent.prefix
            : `${parent.prefix}[${parent.commas}]`;
      stack.push({ isObject: ch === '{', keys: new Set(), prefix, lastKey: null, commas: 0 });
      continue;
    }
    if (ch === '}' || ch === ']') {
      stack.pop();
      continue;
    }
    if (ch === ',') {
      const top = stack[stack.length - 1];
      top.commas += 1;
      if (top.isObject) top.lastKey = null;
    }
  }
  return duplicates;
}

/**
 * 顶层键里仅大小写不同的碰撞。宿主 serde 的字段别名常是大小写变体
 * （minOToolsVersion/minOtoolsVersion 等），
 * 两种拼写并存会被当成同一字段的重复而拒收——v0.1.3 实证。返回 "A/B" 描述。
 */
function caseVariantKeyCollisions(keys) {
  const byLower = new Map();
  for (const key of keys) {
    const lower = key.toLowerCase();
    if (!byLower.has(lower)) byLower.set(lower, new Set());
    byLower.get(lower).add(key);
  }
  const collisions = [];
  for (const spellings of byLower.values()) {
    if (spellings.size > 1) collisions.push([...spellings].sort().join('/'));
  }
  return collisions.sort();
}

export function parseManifest(text) {
  const manifest = JSON.parse(text);
  const duplicates = duplicateJsonKeys(text);
  if (duplicates.length) throw new Error(`plugin.json 重复字段：${duplicates.join(', ')}`);
  const aliases = caseVariantKeyCollisions(Object.keys(manifest));
  if (aliases.length) throw new Error(`plugin.json 字段仅大小写不同：${aliases.join(', ')}`);
  return manifest;
}

export function productionManifest(text) {
  const { devUrl, quickDev, ...manifest } = parseManifest(text);
  if (manifest.entry !== 'dist/index.html') throw new Error('entry 必须是 dist/index.html');
  if (manifest.logo !== 'logo.svg' || manifest.packid !== 'otools-piano' || manifest.uuid !== manifest.packid ||
      !/^\d+\.\d+\.\d+$/.test(manifest.version)) throw new Error('插件 ID、图标或版本不正确');
  return manifest;
}

/** 手写 ZIP（不引第三方库，CI 只要有 node 就能打包） */
export function zip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  // Fixed DOS date (1980-01-01) makes the same input reproducible.
  const now = { time: 0, day: 33 };
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const deflated = deflateRawSync(entry.data, { level: 9 });
    const useDeflate = deflated.length < entry.data.length;
    const payload = useDeflate ? deflated : entry.data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(entry.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 名称标志
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(now.time, 10);
    local.writeUInt16LE(now.day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, payload);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(0x0800, 8);
    dir.writeUInt16LE(method, 10);
    dir.writeUInt16LE(now.time, 12);
    dir.writeUInt16LE(now.day, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(payload.length, 20);
    dir.writeUInt32LE(entry.data.length, 24);
    dir.writeUInt16LE(nameBuf.length, 28);
    dir.writeUInt32LE(offset, 42);
    central.push(dir, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, end]);
}

// Only accept the single-disk ZIP32 subset emitted above (no data descriptors).
export function readZip(bytes) {
  const end = bytes.length - 22;
  if (end < 0 || bytes.readUInt32LE(end) !== 0x06054b50) throw new Error('ZIP 尾部异常');
  const count = bytes.readUInt16LE(end + 10);
  const directory = bytes.readUInt32LE(end + 16);
  const files = new Map();
  let offset = directory, local = 0;
  for (let i = 0; i < count; i++) {
    if (bytes.readUInt32LE(offset) !== 0x02014b50 || bytes.readUInt32LE(offset + 42) !== local ||
        bytes.readUInt32LE(local) !== 0x04034b50) throw new Error('ZIP 目录或本地头异常');
    const method = bytes.readUInt16LE(offset + 10);
    const size = bytes.readUInt32LE(offset + 20);
    const length = bytes.readUInt16LE(offset + 28);
    const name = bytes.toString('utf8', offset + 46, offset + 46 + length);
    if (!bytes.subarray(local + 4, local + 30).equals(bytes.subarray(offset + 6, offset + 32)) ||
        bytes.toString('utf8', local + 30, local + 30 + length) !== name) throw new Error(`ZIP 头或文件名不一致：${name}`);
    if (/[\\:\0]/.test(name) || name.split('/').some(part => !part || part === '.' || part === '..')) throw new Error(`ZIP 路径非法：${name}`);
    if (files.has(name)) throw new Error(`ZIP 重复条目：${name}`);
    if (method !== 0 && method !== 8) throw new Error(`不支持的 ZIP 压缩方式：${method}`);
    const start = local + 30 + length + bytes.readUInt16LE(local + 28);
    local = start + size;
    const raw = bytes.subarray(start, local);
    const data = method === 8 ? inflateRawSync(raw) : raw;
    if (data.length !== bytes.readUInt32LE(offset + 24) || crc32(data) !== bytes.readUInt32LE(offset + 16)) {
      throw new Error(`大小或 CRC 不一致：${name}`);
    }
    files.set(name, data);
    offset += 46 + length + bytes.readUInt16LE(offset + 30) + bytes.readUInt16LE(offset + 32);
  }
  if (local !== directory || offset !== end || end - directory !== bytes.readUInt32LE(end + 12)) throw new Error('ZIP 长度不一致');
  return files;
}
