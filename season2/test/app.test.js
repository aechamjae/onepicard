// 원피카 2는 시즌1과 따로 설치되는 앱이다. season2/ 밖의 파일에 기대지 않아야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const FILES = ['index.html', 'manifest.webmanifest', 'style.css', ...readdirSync(new URL('src/', root)).map((f) => `src/${f}`)];
const size = (p) => { const b = readFileSync(new URL(p, root)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

test('season2 밖의 파일을 부르지 않는다', () => {
  for (const f of FILES) {
    const text = read(f);
    assert.ok(!text.includes('../'), `${f}: 위 폴더로 나가는 경로`);
    const paths = [...text.matchAll(/(?:\b(?:href|src|action)=|\burl\(|\bfrom\s+|\bimport\s*\(?\s*|\bfetch\(\s*|"(?:src|start_url|scope)":\s*)["'`]?([^"'`)\s>]+)/g)].map((m) => m[1]);
    for (const p of paths) assert.ok(!/^(\/|[a-z]+:)/i.test(p) || /^https:\/\/fonts\.(googleapis|gstatic)\.com/.test(p) || /^data:/.test(p), `${f}: ${p}`);
  }
});

test('앱 설정이 시즌1과 겹치지 않는다', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.id, '/onepicard/season2/');
  assert.equal(m.scope, './');
  assert.equal(m.start_url, './');
  assert.equal(m.name, '원피카 2');
});

test('아이콘이 모두 있고 크기가 맞으며 시즌1과 다르다', () => {
  const { icons } = JSON.parse(read('manifest.webmanifest'));
  assert.ok(icons.some((i) => i.purpose === 'maskable'));
  for (const { src, sizes } of icons) if (src.endsWith('.png')) assert.equal(size(src), sizes, src);
  assert.equal(size('apple-touch-icon.png'), '180x180');
  for (const f of ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) {
    assert.ok(!readFileSync(new URL(f, root)).equals(readFileSync(new URL(`../${f}`, root))), f);
  }
});
