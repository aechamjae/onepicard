import { run, SMALL } from './helper.mjs';
import { CARDS, FACTIONS } from '../../src/cards.js';
import { ATTRS, REACTIONS } from '../../src/attrs.js';
import { SYNERGIES } from '../../src/synergies.js';
import { mainsOf } from '../../src/deck.js';

run('도감과 전적', async ({ open, check, eq }) => {
  const save = (more) => ({ v: 1, owned: [], freeUsed: [], tickets: 0, decks: [], draft: null, ...more });
  const factions = Object.keys(FACTIONS);
  const flameMains = mainsOf('flame');
  const shown = (p) => p.evaluate(() => [...document.querySelectorAll('#dex-cards .dex-item')].map((e) => e.dataset.id));
  const sorted = (l) => [...l].sort();

  // ── 도감 ──
  const p = await open({ storage: { 's2:save': save({ owned: [flameMains[0]] }) } });
  await p.click('#dex-btn');
  await p.tap('#dex-tabs [data-id="flame"]');
  eq('해적단의 카드만', sorted(await shown(p)), sorted(Object.keys(CARDS).filter((id) => CARDS[id].faction === 'flame')));
  const own = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#dex-cards .dex-item')].map((e) => [e.dataset.id, [e.classList.contains('locked'), e.querySelector('.dex-count').textContent]])));
  check('가진 메인', !own[flameMains[0]][0] && own[flameMains[0]][1].includes('보유'), JSON.stringify(own[flameMains[0]]));
  check('없는 메인', flameMains.slice(1).every((id) => own[id][0] && own[id][1].includes('아직 없어요')));
  await p.shot('07-dex');
  await p.tap('#dex-attrs [data-id="ice"]');
  eq('해적단 + 속성', sorted(await shown(p)), sorted(Object.keys(CARDS).filter((id) => CARDS[id].faction === 'flame' && CARDS[id].attr === 'ice')));
  await p.tap('#dex-tabs [data-id="all"]');
  eq('모든 해적단의 얼음 카드', sorted(await shown(p)), sorted(Object.keys(CARDS).filter((id) => id !== 'coin' && CARDS[id].attr === 'ice')));
  await p.shot('07-dex-attr');
  await p.tap('#dex-attrs [data-id="all"]');
  eq('모든 카드', (await shown(p)).length, Object.keys(CARDS).length - 1);
  await p.tap('#dex-tabs [data-id="neutral"]');
  check('공용 카드', (await shown(p)).every((id) => !CARDS[id].faction));
  eq('도감 버튼 크기', await p.badButtons('#dex .dex-panel'), []);
  // 자세히 보기의 시너지
  const y = SYNERGIES.find((y) => [y.a, y.b].includes(flameMains[0]));
  await p.tap('#dex-tabs [data-id="flame"]');
  await p.tap(`#dex-cards [data-id="${flameMains[0]}"] .card`);
  const about = await p.innerText('#inspect');
  check('자세히 보기에 시너지', about.includes(y.name) && about.includes(CARDS[y.a === flameMains[0] ? y.b : y.a].name));
  await p.shot('07-inspect');
  await p.tap('#inspect'); await p.click('#dex-close');

  // ── 규칙 ──
  await p.evaluate(() => { document.getElementById('rules-btn2').click(); });
  const rules = await p.innerText('#rules');
  check('규칙에 여섯 속성', Object.values(ATTRS).every((a) => rules.includes(`${a.icon} ${a.name}`)));
  check('규칙에 표식·반응·시너지', ['표식', '반응', '시너지'].every((t) => rules.includes(t)));
  check('규칙에 반응 9개', Object.values(REACTIONS).every((r) => rules.includes(r.name) && rules.includes(r.text)));
  await p.evaluate(() => document.getElementById('attr-rules').scrollIntoView());
  await p.shot('07-rules');
  await p.click('#rules-close');

  // ── 전적: 이긴 판이 모드·난이도별로 쌓인다 ──
  const win = async (g) => {
    await g.battle(({ engine, me, foe }) => { me.board = [Object.assign(engine.makeCrew('t_fire'), { canAttack: true })]; foe.board = []; foe.hull = 1; });
    await g.tap('#my-board .card'); await g.tap('#foe-hud');
    await g.waitForSelector('#gameover:not([hidden])');
    await g.click('#restart-btn');
  };
  const r = await open();
  await win(r);
  await r.click('#play-list button:has-text("드래프트")'); await r.click('#diff-list button:has-text("쉬움")');
  await win(r); await win(r);
  eq('모드 → 난이도 → 해적단', await r.evaluate(() => JSON.parse(localStorage.getItem('s2:record'))), { deck: { normal: { flame: { clock: [1, 1] } } }, draft: { easy: { flame: { clock: [2, 2] } } } });
  await r.click('#stats-btn');
  const total = () => r.evaluate(() => document.querySelector('#stats-body .stats-row .num')?.textContent.replace(/\s+/g, ' ').trim() ?? (document.querySelector('.stats-empty') && '없음'));
  eq('모두 합치면 3승', await total(), '100% 3승 0패');
  await r.shot('07-mine');
  await r.tap('#stats-body [data-mode="deck"]'); eq('내 덱만', await total(), '100% 1승 0패');
  await r.tap('#stats-body [data-diff="easy"]'); eq('내 덱 + 쉬움은 없음', await total(), '없음');
  await r.tap('#stats-body [data-mode="draft"]'); eq('드래프트 + 쉬움', await total(), '100% 2승 0패');
  eq('전적 버튼 크기', await r.badButtons('#stats .stats-panel'), []);

  // ── 깨진 전적 ──
  for (const bad of ['"x"', '[]', '{"deck":3,"draft":{"easy":{"flame":{"clock":"x"},"gone":{"a":[1,2]}}}}', '{']) {
    const b = await open();
    await b.evaluate((v) => localStorage.setItem('s2:record', v), bad);
    await b.click('#stats-btn');
    check(`깨진 전적 ${bad.slice(0, 12)}`, await b.isVisible('.stats-empty'));
    await b.click('#stats-close');
    if (bad.startsWith('{"')) { await win(b); eq('그 위에 새로 쌓인다', await b.evaluate(() => JSON.parse(localStorage.getItem('s2:record')).deck.normal.flame.clock), [1, 1]); }
  }

  // ── 상성표와 메인별 승률 ──
  const rate = Object.fromEntries(factions.map((a, i) => [a, Object.fromEntries(factions.filter((b) => b !== a).map((b, j) => [b, 0.3 + ((i * 7 + j * 3) % 9) * 0.05]))]));
  const mains = Object.fromEntries(factions.flatMap(mainsOf).map((id, i) => [id, 0.4 + (i % 11) * 0.02]));
  const data = (x) => ({ 'matchups.js': `export const MATCHUPS = ${JSON.stringify(x)};` });
  const tab = (g, t) => g.tap(`#stats-tabs [data-id="${t}"]`);
  const m = await open({ files: data({ games: 200, date: '2026-12-31', rate, mains }) });
  await m.click('#stats-btn');
  await tab(m, 'mx');
  eq('상성표 6×6', await m.evaluate(() => [...document.querySelectorAll('.mx tr')].slice(1).map((tr) => tr.querySelectorAll('td').length)), [6, 6, 6, 6, 6, 6]);
  await m.shot('07-matrix');
  await tab(m, 'mains');
  eq('메인별 승률 30줄', await m.locator('#stats-body .stats-row').count(), 30);
  check('높은 순서', await m.evaluate(() => { const v = [...document.querySelectorAll('#stats-body .stats-row .num b')].map((b) => parseFloat(b.textContent)); return v.every((x, i) => !i || v[i - 1] >= x); }));
  await m.shot('07-mains');
  for (const [name, x] of [['빈 데이터', {}], ['메인 승률이 아직 없음', { games: 200, date: '2026-12-31', rate }]]) {
    const e = await open({ files: data(x), viewport: SMALL });
    await e.click('#stats-btn');
    for (const t of ['avg', 'mains', 'sd', 'mx']) {
      await tab(e, t);
      const text = await e.innerText('#stats-body');
      check(`${name}: ${t}`, text.trim().length > 10 && !/undefined|NaN|Infinity/.test(text), text.slice(0, 200));
    }
    eq(`${name}: 상성표 칸`, await e.locator('.mx td').count(), 36);
    await tab(e, 'mains');
    eq(`${name}: 메인 30줄`, await e.locator('#stats-body .stats-row').count(), 30);
    eq(`${name}: 가로 넘침 없음`, await e.overflowX(), 0);
    await e.click('#stats-close'); await e.click('#dex-btn');
    eq(`${name}: 작은 화면 도감 버튼`, await e.badButtons('#dex .dex-panel'), []);
  }
});
