/** Pin the upstream audio revision and keep the offline sample set reproducible. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const commit = '0cd2c034f820c53e83ab22f5c13bd490b9e4de85';
const base = `https://raw.githubusercontent.com/tambien/Piano/${commit}/audio/`;
const names = ['C','Cs','D','Ds','E','F','Fs','G','Gs','A','As','B'];
const files = [];
for (let midi = 21; midi <= 108; midi += 3) for (const velocity of [6, 12]) files.push(`${names[midi % 12]}${Math.floor(midi / 12) - 1}v${velocity}.mp3`);
const lockPath = path.join(root, 'public/audio/samples.json');
let previous;
try { previous = JSON.parse(await readFile(lockPath, 'utf8')); } catch {}
const verify = process.argv.includes('--verify');
if (verify && !previous) throw new Error('Missing sample lock');
await mkdir(path.join(root, 'public/audio'), { recursive: true });
const records = [];
let index = 0;
async function worker() {
  while (index < files.length) {
    const name = files[index++];
    const destination = path.join(root, 'public/audio', name);
    let data;
    try { data = await readFile(destination); } catch {}
    const expected = previous?.files.find(file => file.name === name);
    if (!data && !verify) {
      try {
        const response = await fetch(base + name, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
        data = Buffer.from(await response.arrayBuffer());
      } catch (error) {
        // urllib honors the macOS system proxy; Node 22 fetch does not.
        // Python is only a regeneration fallback, never a plugin runtime dependency.
        const result = await run('python3', ['-c', 'import sys,urllib.request; sys.stdout.buffer.write(urllib.request.urlopen(sys.argv[1],timeout=40).read())', base + name], { encoding: 'buffer', maxBuffer: 4 * 1024 * 1024, timeout: 45000 });
        data = result.stdout;
      }
      await writeFile(destination, data);
    }
    if (!data || data.length < 1000) throw new Error(`Missing/empty sample ${name}`);
    const sha256 = createHash('sha256').update(data).digest('hex');
    if (expected && (expected.sha256 !== sha256 || expected.bytes !== data.length)) throw new Error(`Sample hash mismatch: ${name}`);
    if (verify && !expected) throw new Error(`Not in sample lock: ${name}`);
    records.push({ name, bytes: data.length, sha256 });
  }
}
await Promise.all(Array.from({ length: 6 }, () => worker()));
records.sort((a, b) => a.name.localeCompare(b.name, 'en'));
if (!verify) await writeFile(lockPath, JSON.stringify({ source: 'https://github.com/tambien/Piano', commit, author: 'Alexander Holm', instrument: 'Salamander Grand Piano v3 (Yamaha C5)', license: 'CC-BY-3.0', velocityLayers: [6,12], files: records }, null, 2) + '\n');
console.log(`${verify ? 'Verified' : 'Synced'} ${records.length} offline samples (${(records.reduce((sum, file) => sum + file.bytes, 0) / 1048576).toFixed(2)} MiB).`);
