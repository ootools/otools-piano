import fs from 'node:fs';
import path from 'node:path';
import { digest, productionManifest, root, zip } from './package-format.mjs';

const read = name => fs.readFileSync(path.join(root, name));
const manifest = productionManifest(read('plugin.json').toString());
const pkg = JSON.parse(read('package.json'));
if (pkg.name !== manifest.packid || pkg.version !== manifest.version) throw new Error('package.json 与 plugin.json 不一致');
const filename = `${manifest.packid}-${manifest.version}.oplg`;
const out = path.join(root, 'dist-pack');
const entries = [{ name: 'plugin.json', data: Buffer.from(JSON.stringify(manifest, null, 2) + '\n') }];
function add(name) {
  const full = path.join(root, name);
  const stat = fs.lstatSync(full);
  if (stat.isFile()) entries.push({ name, data: read(name) });
  else if (stat.isDirectory()) {
    for (const item of fs.readdirSync(full).sort()) if (item !== '.DS_Store') add(`${name}/${item}`);
  } else throw new Error(`不支持的文件类型：${name}`);
}
for (const name of ['logo.svg', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'dist']) add(name);
if (!entries.some(item => item.name === manifest.entry)) throw new Error('请先执行 npm run build');
const archive = zip(entries);
fs.mkdirSync(out, { recursive: true });
const write = (name, data) => fs.writeFileSync(path.join(out, name), data);
const release = [{ name: filename, data: archive }, ...entries.slice(0, 2)];
for (const { name, data } of release) write(name, data);
write('SHA256SUMS', release.map(({ name, data }) => `${digest(data)}  ${name}\n`).join(''));
const { packid, uuid, version } = manifest;
write('meta.json', JSON.stringify({ packid, uuid, version, output: filename, entries: entries.length,
  totalBytes: entries.reduce((n, item) => n + item.data.length, 0), nativeLibs: [] }, null, 2) + '\n');
console.log(`dist-pack/${filename} · ${(archive.length / 1048576).toFixed(2)} MiB`);
