import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { parseManifest, productionManifest, readZip, zip } from './package-format.mjs';
import { verifyContents } from './verify-plugin.mjs';

const manifestText = readFileSync(new URL('../plugin.json', import.meta.url), 'utf8');
const manifest = JSON.parse(manifestText);
const entry = (name, value = 'a') => ({ name, data: Buffer.from(value) });

test('production manifest keeps local development settings out of the archive', () => {
  const release = productionManifest(manifestText);
  assert.equal(release.entry, 'dist/index.html');
  assert.equal('devUrl' in release || 'quickDev' in release, false);
  assert.throws(() => productionManifest(JSON.stringify({ ...manifest, entry: '../index.html' })), /entry/);
});

test('rejects duplicate fields before normalization, including nested escaped keys and host aliases', () => {
  assert.throws(() => parseManifest('{"a":[{"x":1,"\\u0078":2}]}'), /重复/);
  assert.throws(() => parseManifest('{"minOToolsVersion":"1","minOtoolsVersion":"2"}'), /大小写/);
  assert.throws(() => productionManifest(manifestText.replace('{', '{"version":"9.9.9",')), /重复/);
  assert.deepEqual(parseManifest('{"a":[{"x":1},{"x":"y"}]}'), { a: [{ x: 1 }, { x: 'y' }] });
});

test('ZIP round-trip verifies stored and deflated data, CRC and names in both headers', () => {
  const files = [entry('plugin.json'), entry('dist/main.js', 'x'.repeat(128))];
  const bytes = zip(files);
  assert.deepEqual([...readZip(bytes)], files.map(f => [f.name, f.data]));
  const badName = Buffer.from(bytes);
  badName[30] ^= 1;
  assert.throws(() => readZip(badName), /文件名/);
  const badData = Buffer.from(bytes);
  badData[30 + 'plugin.json'.length] ^= 1;
  assert.throws(() => readZip(badData), /CRC/);
  assert.throws(() => readZip(zip([entry('dist/../plugin.json')])), /路径/);
  assert.throws(() => readZip(zip([files[0], files[0]])), /重复/);
});

test('release must embed the same manifest and logo, local assets, sample lock, samples and notices', () => {
  const text = Buffer.from(JSON.stringify(productionManifest(manifestText)));
  const logo = Buffer.from('logo');
  const files = new Map([
    ['plugin.json', text], ['logo.svg', logo],
    ['dist/index.html', Buffer.from('<script type="module" src="./assets/main.js"></script>')],
    ['dist/assets/main.js', Buffer.from('export {};')],
  ]);
  for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'public/licenses/dependencies.txt', 'public/audio/samples.json']) {
    files.set(name.replace('public/', 'dist/'), readFileSync(new URL(`../${name}`, import.meta.url)));
  }
  for (const { name } of JSON.parse(files.get('dist/audio/samples.json')).files) {
    files.set(`dist/audio/${name}`, readFileSync(new URL(`../public/audio/${name}`, import.meta.url)));
  }
  const check = () => verifyContents(files, text, logo);
  assert.doesNotThrow(check);
  for (const key of ['plugin.json', 'logo.svg', 'dist/assets/main.js', 'dist/audio/A0v6.mp3', 'dist/licenses/dependencies.txt']) {
    const value = files.get(key);
    files.delete(key);
    assert.throws(check, error => error.message.includes(key));
    files.set(key, value);
  }
  files.set('dist/audio/A0v6.mp3', files.get('dist/audio/A0v12.mp3'));
  assert.throws(check, /A0v6.mp3/);
});
