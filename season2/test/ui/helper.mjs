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

// 카드 세션의 카드가 덜 찼을 때도 확인할 수 있게, 메인이 5종보다 적은 해적단은 시험용 메인으로, 시너지가 없으면 시험용 시너지로 채운다.
const PAD = {
  'cards.js': `
for (const f of Object.keys(FACTIONS)) {
  const mains = Object.keys(CARDS).filter((id) => CARDS[id].tier === 'main' && CARDS[id].faction === f);
  for (let n = mains.length + 1; n <= 5; n++) CARDS['x_' + f + n] = { ...CARDS[mains[0]], name: '시험 메인 ' + n, onPlay: undefined, onTurnEnd: undefined };
}`,
  // 첫 메인마다 시너지가 없으면 그 해적단의 첫 고유 선원과 짝지어 준다.
  'ui.js': `
import { CARDS as C } from './cards.js';
import { SYNERGIES as Y } from './synergies.js';
for (const main of Object.keys(C).filter((id) => C[id].tier === 'main' && !id.startsWith('x_'))) {
  if (Y.some((y) => y.a === main || y.b === main)) continue;
  const b = Object.keys(C).find((id) => C[id].tier === 'unique' && C[id].type === 'crew' && C[id].faction === C[main].faction);
  Y.push({ id: 'x_' + main, a: main, b, name: '시험 시너지', text: '내 배의 선체를 2 회복한다.', effect: (g) => g.healShip(2) });
}`,
};

// 진짜 글꼴로 보려면 FONTS=폴더. 폴더에는 1.ttf(Jua), 2·3·4.ttf(Noto Sans KR 400·700·900)를 둔다.
// 없으면 이 컴퓨터의 기본 글꼴로 나오니, 사람에게 보여 줄 스크린샷은 꼭 FONTS를 주고 찍는다.
const FACES = [['Jua', 400], ['Noto Sans KR', 400], ['Noto Sans KR', 700], ['Noto Sans KR', 900]]
  .map(([f, w], i) => `@font-face{font-family:'${f}';font-weight:${w};src:url(https://fonts.gstatic.com/${i + 1}.ttf)}`).join('');

export const PHONE = { width: 844, height: 390 };
export const SMALL = { width: 667, height: 375 };

// 확인 하나를 돌린다. body({ open, check, eq })의 확인이 하나라도 틀리거나 콘솔 오류가 있으면 실패(종료 코드 1).
export async function run(name, body) {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/season2/`;
  const browser = await chromium.launch();
  const fails = [];
  let opened = 0;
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
  // 새 브라우저(빈 localStorage)로 게임을 연다. storage로 저장값을, viewport로 화면 크기를, files로 src의 파일 내용을 바꾼다.
  const open = async ({ viewport = PHONE, storage = {}, seen = true, files = {} } = {}) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
    ctx.setDefaultTimeout(6000);
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, async (r) => {
      const ttf = r.request().url().match(/\/(\d)\.ttf$/)?.[1];
      if (ttf) return r.fulfill({ contentType: 'font/ttf', headers: { 'access-control-allow-origin': '*' }, body: await readFile(join(process.env.FONTS, `${ttf}.ttf`)) });
      return r.fulfill({ contentType: 'text/css', body: process.env.FONTS ? FACES : '' });
    });
    for (const [file, extra] of Object.entries(PAD)) {
      await ctx.route(new RegExp(`/season2/src/${file.replace('.', '\\.')}`), async (r) => {
        const res = await r.fetch();
        await r.fulfill({ response: res, body: `${await res.text()}\n${extra}` });
      });
    }
    for (const [file, body] of Object.entries(files)) {
      await ctx.route(new RegExp(`/season2/src/${file.replace('.', '\\.')}`), (r) => r.fulfill({ contentType: 'text/javascript', body }));
    }
    // 난수를 고정해 실패를 다시 볼 수 있게 한다. 다른 판을 보려면 SEED=숫자.
    await ctx.addInitScript((seed) => {
      let a = seed;
      Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }, Number(process.env.SEED || 1) * 1000 + opened++);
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
    // 계속 움직이는 버튼(반짝임 등)은 멈출 때까지 기다리지 않고 바로 누른다
    page.tap = (sel) => page.$eval(sel, (el) => el.click());
    page.save = () => page.evaluate(async () => (await import('./src/save.js')).loadSave());
    // 바로 대전을 연다. set(ui, engine)으로 판을 고친 뒤 다시 그린다. set은 브라우저 안에서 돈다.
    page.battle = (set, { faction = 'flame', foe = 'clock', first = true, arg } = {}) => page.evaluate(async ([src, faction, foe, first, arg]) => {
      const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`);
      const engine = await import('./src/engine.js');
      const T = await import('./test/helpers.js'); // 시험용 카드 t_fire(1비용 2/10) … z_steel(0비용 1 피해), T.def로 더 만든다
      const { RECOMMENDED } = await import('./src/decks.js');
      const { mainsOf } = await import('./src/deck.js');
      const deck = (f) => ({ faction: f, main: mainsOf(f)[0], cards: RECOMMENDED[mainsOf(f)[0]].cards });
      document.querySelectorAll('#order-list button')[first ? 1 : 2].click();
      ui.startGame({ myDeck: deck(faction), foeDeck: deck(foe) });
      const [me, them] = first ? ui.state.players : [...ui.state.players].reverse();
      eval(`(${src})`)({ ui, engine, T, s: ui.state, me, foe: them, arg });
      ui.render();
    }, [String(set ?? (() => {})), faction, foe, first, arg]);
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
