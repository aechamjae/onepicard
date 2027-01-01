import { run, SMALL } from './helper.mjs';
import { CARDS } from '../../src/cards.js';
import { REACTIONS } from '../../src/attrs.js';
import { SYNERGIES } from '../../src/synergies.js';

run('튜토리얼', async ({ open, check, eq }) => {
  const step = (p) => p.evaluate(() => document.querySelector('.coach-bubble').dataset.step);
  const until = (p, id) => p.waitForFunction((id) => document.querySelector('.coach-bubble').dataset.step === id && !document.getElementById('coach').hidden, id, { timeout: 12000 });
  const next = async (p) => { const id = await step(p); await p.click('.coach-bubble .go'); await p.waitForFunction((id) => document.querySelector('.coach-bubble').dataset.step !== id, id); };
  const st = (p) => p.evaluate(async () => { const { state: s } = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`); return JSON.parse(JSON.stringify({ current: s.current, turn: s.turn, wind: s.players[0].wind, hand: s.players[0].hand.map((c) => c.defId), mine: s.players[0].board, foes: s.players[1].board, done: s.players[0].synergiesDone })); });
  const text = (p) => p.innerText('.coach-bubble');
  const play = async (p, id) => { for (let i = 0; i < 2 && (await st(p)).hand.includes(id); i++) { await p.tap(`#hand .card:nth-child(${(await st(p)).hand.indexOf(id) + 1})`); await p.waitForTimeout(60); } };
  // 말풍선이 눌러야 할 것을 가리지 않는다(진짜 마우스로 눌러 본다)
  const click = async (p, sel) => {
    let at;
    for (let n = 0; n < 15; n++) {
      at = await p.evaluate((sel) => { const e = document.querySelector(sel); const r = e.getBoundingClientRect(); const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]; const hit = document.elementFromPoint(x, y); return { x, y, ok: e.contains(hit), by: hit?.className }; }, sel);
      if (at.ok) { await p.mouse.click(at.x, at.y); return; }
      await p.waitForTimeout(60);
    }
    check(`${sel} 이(가) 가려져 있다`, false, at.by);
  };
  const my = (s, id) => `#my-board .card:nth-child(${s.mine.findIndex((c) => c.defId === id) + 1})`;

  const before = { 's2:save': { v: 1, owned: [], freeUsed: [], tickets: 2, decks: [], draft: null }, 's2:play': 'draft', 's2:mode': 'duo' };
  const p = await open({ storage: before });
  await p.click('#tut-btn');
  await until(p, 'hello');
  await next(p); eq('이기는 법', await step(p), 'win'); check('보물과 선체', /12/.test(await text(p)) && (await text(p)).includes('선체'));
  await next(p); eq('바람', await step(p), 'wind');
  // 설명을 읽는 동안에는 다른 행동을 막는다
  await p.tap('#end-btn'); await p.waitForTimeout(150);
  eq('설명 중에는 턴이 넘어가지 않는다', (await st(p)).current, 0);
  await next(p); eq('카드 읽기', await step(p), 'read'); await p.shot('08-read');
  await next(p); eq('선원 내기', await step(p), 'play');
  let s = await st(p);
  const [grass, fire, mate] = s.hand;
  check('풀 선원, 불 선원, 시너지 짝', CARDS[grass].attr === 'grass' && CARDS[fire].attr === 'fire' && SYNERGIES.some((y) => [y.a, y.b].includes(mate) && [y.a, y.b].some((x) => x === grass || x === fire)), s.hand.join());
  check('카드 이름은 CARDS에서', (await text(p)).includes(CARDS[grass].name));
  await click(p, '#hand .card:nth-child(1)'); await p.waitForTimeout(100);
  if ((await st(p)).hand[0] === grass) await click(p, '#hand .card:nth-child(1)');
  await until(p, 'attr'); check('자체 속성', (await text(p)).includes('풀'));
  await p.shot('08-attr');
  await next(p); eq('턴 종료', await step(p), 'end1');
  await click(p, '#end-btn');
  await until(p, 'play2');
  s = await st(p); eq('두 번째 내 턴', [s.current, s.wind], [0, 2]);
  await play(p, fire);
  await until(p, 'mark');
  // 시키지 않은 공격은 막는다
  s = await st(p);
  await click(p, my(s, grass)); await p.tap('#foe-hud'); await p.waitForTimeout(400);
  eq('배를 치지 못한다', (await st(p)).mine.find((c) => c.defId === grass).canAttack, true);
  await click(p, my(s, grass)); await p.waitForTimeout(500); await p.shot('08-mark'); await click(p, '#foe-board .card');
  await until(p, 'marked');
  eq('풀 표식이 묻었다', (await st(p)).foes[0].mark, 'grass');
  await p.shot('08-marked');
  await next(p); eq('두 번째 턴 종료', await step(p), 'end2');
  await click(p, '#end-btn');
  await until(p, 'blaze');
  s = await st(p);
  await click(p, my(s, fire)); await p.waitForTimeout(500);
  eq('연소 미리보기', await p.locator('#foe-board .re-tip').count(), 1);
  await p.shot('08-blaze');
  await click(p, '#foe-board .card');
  await until(p, 'order');
  s = await st(p);
  check('연소가 터져 불이 붙었다', s.foes[0].burning);
  check('순서 설명', (await text(p)).includes(REACTIONS.blaze.name) && (await text(p)).includes('순서'));
  await p.shot('08-order');
  await next(p); eq('시너지', await step(p), 'synergy');
  await play(p, mate);
  await until(p, 'table');
  eq('시너지가 발동했다', (await st(p)).done.length, 1);
  await click(p, '#react-btn'); await p.waitForTimeout(400);
  check('반응표가 말풍선에 가리지 않고 닫힌다', true); await click(p, '#react-close');
  await until(p, 'skill'); await next(p);
  eq('마지막', await step(p), 'last');
  await p.shot('08-last');
  eq('말풍선 버튼 크기', await p.badButtons('.coach-bubble'), []);
  await click(p, '.coach-bubble .finish');
  check('불꽃 요리단 무료 뽑기로', await p.isVisible('#gacha') && (await p.innerText('#gacha')).includes('무료 뽑기'));
  await p.shot('08-gacha');
  const end = await p.save();
  eq('뽑기권 그대로', end.tickets, 2);
  eq('전적 그대로', await p.evaluate(() => localStorage.getItem('s2:record')), null);
  await p.click('#gacha-close');
  check('닫으면 시작 화면', await p.isVisible('#start'));

  // ── 건너뛰고 끝까지 두기 ──
  const q = await open({ viewport: SMALL, storage: before });
  await q.click('#tut-btn'); await until(q, 'hello');
  eq('작은 화면 말풍선 버튼', await q.badButtons('.coach-bubble'), []);
  await q.click('.coach-bubble .skip'); await until(q, 'last');
  await q.click('.coach-bubble .go');
  check('안내가 사라지고 판은 이어진다', !(await q.isVisible('#coach')) && await q.isVisible('#game'));
  await q.evaluate(async () => { const e = await import('./src/engine.js'); const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`); await import('./test/helpers.js'); const [me, foe] = ui.state.players; me.board = [Object.assign(e.makeCrew('t_fire'), { canAttack: true })]; foe.board = []; foe.hull = 1; ui.render(); });
  await q.tap('#my-board .card'); await q.tap('#foe-hud');
  await q.waitForSelector('#gameover:not([hidden])');
  eq('이겨도 뽑기권과 전적은 그대로', [(await q.save()).tickets, await q.evaluate(() => localStorage.getItem('s2:record'))], [2, null]);
  eq('승리 화면 글', await q.innerText('#gameover-title'), '승리!');
  await q.shot('08-win');
  await q.click('#restart-btn');
  check('이긴 뒤에도 무료 뽑기로', await q.isVisible('#gacha'));

  // ── 무료 뽑기를 이미 썼으면 시작 화면으로, 중간에 홈으로 나가기 ──
  const r = await open({ storage: { 's2:save': { ...before['s2:save'], owned: ['ace'], freeUsed: ['flame'] } } });
  await r.click('#tut-btn'); await until(r, 'hello');
  await r.click('.coach-bubble .skip'); await until(r, 'last'); await r.click('.coach-bubble .finish');
  check('무료 뽑기를 썼으면 시작 화면', await r.isVisible('#start') && !(await r.isVisible('#gacha')));
  await r.click('#tut-btn'); await until(r, 'hello');
  await r.tap('#home-btn'); await r.tap('#quit-yes');
  check('홈으로 나가면 안내도 끝', await r.isVisible('#start') && !(await r.isVisible('#coach')));
});
