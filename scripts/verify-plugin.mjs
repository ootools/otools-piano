import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { digest, parseManifest, productionManifest, readZip, root } from './package-format.mjs';

const source = file => fs.readFileSync(path.join(root, file));

export function verifyContents(files, text, logo) {
  const requireFile = name => {
    const data = files.get(name);
    if (!data?.length) throw new Error(`包内缺少或文件为空：${name}`);
    return data;
  };
  const match = (name, expected) => {
    if (!requireFile(name).equals(expected)) throw new Error(`包内文件与原件不一致：${name}`);
  };
  match('plugin.json', text);
  match('logo.svg', logo);
  const manifest = parseManifest(text.toString());
  if ('quickDev' in manifest || 'devUrl' in manifest) throw new Error('正式包不得包含开发配置');
  const expected = productionManifest(source('plugin.json').toString());
  if (JSON.stringify(manifest) !== JSON.stringify(expected)) throw new Error('生产 plugin.json 与源码清单不一致');
  const html = requireFile(manifest.entry).toString();
  const assets = [...html.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)].map(m => m[1]);
  if (!assets.some(url => url.endsWith('.js'))) throw new Error('找不到入口脚本');
  for (const url of assets) {
    if (!url.startsWith('./assets/')) throw new Error(`非本地资源：${url}`);
    requireFile(`dist/${url.slice(2)}`);
  }
  for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) match(name, source(name));
  match('dist/licenses/dependencies.txt', source('public/licenses/dependencies.txt'));
  match('dist/audio/samples.json', source('public/audio/samples.json'));
  const lock = JSON.parse(requireFile('dist/audio/samples.json'));
  if (new Set(lock.files.map(f => f.name)).size !== 60 || lock.files.length !== 60) throw new Error('采样清单应包含 60 个不同的文件');
  for (const { name, bytes, sha256 } of lock.files) {
    const sample = requireFile(`dist/audio/${name}`);
    if (sample.length !== bytes || digest(sample) !== sha256) throw new Error(`音源校验失败：${name}`);
  }
  if ([...files.keys()].filter(name => name.endsWith('.mp3')).length !== 60) throw new Error('离线采样数不正确');
}

function main() {
  const dir = path.resolve(root, process.argv[2] || 'dist-pack');
  const read = name => fs.readFileSync(path.join(dir, name));
  const text = read('plugin.json');
  const { packid, version } = productionManifest(text.toString());
  const filename = `${packid}-${version}.oplg`;
  const names = [filename, 'plugin.json', 'logo.svg'];
  const sums = read('SHA256SUMS').toString().trimEnd().split(/\r?\n/);
  if (sums.length !== names.length) throw new Error('SHA256SUMS 文件数量不匹配');
  const archive = read(filename);
  for (const name of names) {
    const hash = digest(name === filename ? archive : read(name));
    if (!sums.includes(`${hash}  ${name}`)) throw new Error(`SHA256SUMS 摘要不匹配：${name}`);
  }
  const files = readZip(archive);
  verifyContents(files, text, read('logo.svg'));
  console.log(`${filename} 校验通过：${files.size} 个条目，SHA256SUMS、ZIP/CRC、生产清单、入口资源、许可及 60 个采样均匹配。`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
