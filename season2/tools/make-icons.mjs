// icon.svg로 PNG 아이콘을 다시 만든다. 사용: node tools/make-icons.mjs (Playwright 필요)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const at = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
const svg = readFileSync(at('icon.svg'), 'utf8');
const square = svg.replace(' clip-path="url(#frame)"', ''); // 모서리는 폰이 깎는다
// maskable은 가운데 원(지름 80%) 안만 안전하다
const safe = square.replace('<g id="art">', '<g id="art" transform="translate(256 262) scale(.76) translate(-256 -250)">');
const browser = await chromium.launch();
for (const [file, size, art, clear] of [
  ['icon-192.png', 192, svg, true], ['icon-512.png', 512, svg, true],
  ['icon-maskable-512.png', 512, safe, false], ['apple-touch-icon.png', 180, square, false],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${art}`);
  await page.screenshot({ path: at(file), omitBackground: clear });
}
await browser.close();
