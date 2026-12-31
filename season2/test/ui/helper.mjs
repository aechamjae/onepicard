// 화면 확인용 도구. 정적 서버와 브라우저를 띄우고 확인 결과를 모은다.
// 쓰는 법: node season2/test/ui/start.mjs   (스크린샷은 SHOTS=폴더 를 주면 저장한다)
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('../../../', import.meta.url)); // 저장소 맨 위. 배포 주소와 같은 구조다.
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(ROOT, path));
    res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});

export const PHONE = { width: 844, height: 390 };
export const SMALL = { width: 667, height: 375 };

// 확인 하나를 돌린다. body({ open, check, eq })의 확인이 하나라도 틀리거나 콘솔 오류가 있으면 실패(종료 코드 1).
export async function run(name, body) {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/season2/`;
  const browser = await chromium.launch();
  const fails = [];
  let passed = 0;
  const check = (label, ok, detail = '') => {
    if (ok) passed++;
    else fails.push(`${label}${detail === '' ? '' : ` — ${detail}`}`);
    console.log(`${ok ? '✔' : '✖'} ${label}${ok || detail === '' ? '' : ` — ${detail}`}`);
  };
  const eq = (label, got, want) => {
    const [a, b] = [JSON.stringify(got), JSON.stringify(want)];
    check(label, a === b, a === b ? '' : `나온 값 ${a}, 바란 값 ${b}`);
  };
  // 새 브라우저(빈 localStorage)로 게임을 연다. storage로 저장값을, viewport로 화면 크기를 바꾼다.
  const open = async ({ viewport = PHONE, storage = {}, seen = true } = {}) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    ctx.setDefaultTimeout(6000);
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') fails.push(`콘솔 오류: ${m.text()}`); });
    page.on('pageerror', (e) => fails.push(`페이지 오류: ${e.message}`));
    page.on('response', (r) => { if (r.status() >= 400) fails.push(`없는 파일: ${r.url()}`); });
    await page.goto(base);
    const first = { ...(seen ? { 's2:tutorialSeen': '1' } : {}), ...storage };
    if (Object.keys(first).length) {
      await page.evaluate((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, first);
      await page.reload();
    }
    page.shot = async (file) => {
      if (!process.env.SHOTS) return;
      await mkdir(process.env.SHOTS, { recursive: true });
      await page.screenshot({ path: join(process.env.SHOTS, `${file}.png`) });
    };
    // 화면 밖으로 넘친 폭(없으면 0)
    page.overflowX = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    // 보이는 버튼 중 40px보다 작거나 가운데가 다른 것에 가린 것들
    page.badButtons = (scope = 'body') => page.evaluate((scope) => {
      const out = [];
      for (const b of document.querySelector(scope).querySelectorAll('button')) {
        if (b.disabled) continue;
        b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const r = b.getBoundingClientRect();
        if (!r.width) continue;
        const name = b.id || b.textContent.trim().slice(0, 14);
        if (r.width < 39.5 || r.height < 39.5) out.push(`${name} ${Math.round(r.width)}×${Math.round(r.height)}`);
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!hit || (hit !== b && !b.contains(hit))) out.push(`${name} 가림(${hit?.id || hit?.className || '없음'})`);
      }
      return out;
    }, scope);
    return page;
  };
  try { await body({ open, check, eq, base }); } catch (e) { fails.push(`멈춤: ${e.stack}`); }
  await browser.close();
  server.close();
  for (const f of fails) console.error(`✖ ${f}`);
  console.log(`${name}: ${passed}개 통과, ${fails.length}개 실패`);
  process.exit(fails.length ? 1 : 0);
}
