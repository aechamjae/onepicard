import { run, SMALL } from './helper.mjs';

run('드래프트', async ({ open, check, eq }) => {
  const offer = (p) => p.evaluate(() => [...document.querySelectorAll('#draft-offer [data-id]')].map((e) => e.dataset.id));
  const tags = (p) => p.locator('#draft-offer .draft-n').allInnerTexts();
  const at = (p) => p.innerText('#draft-count');
  const pick = (p, i = 0) => p.evaluate((i) => document.querySelectorAll('#draft-offer [data-id] .card')[i].click(), i);
  const wait = (p, n) => p.waitForFunction((n) => document.getElementById('draft-count').textContent === `${n}/11`, n, { timeout: 1500 });
  const start = async (o) => { const p = await open(o); await p.click('#play-list button:has-text("드래프트")'); return p; };

  const p = await start();
  await p.click('.faction.f-flame');
  eq('메인 후보 3장', (await offer(p)).length, 3);
  check('메인 후보는 모두 메인', await p.evaluate(async (ids) => { const { CARDS } = await import('./src/cards.js'); return ids.every((id) => CARDS[id].tier === 'main'); }, await offer(p)));
  eq('0/11에서 시작', await at(p), '0/11');
  eq('메인에는 장수가 없다', await tags(p), []);
  await p.waitForTimeout(300); await p.shot('04-draft-main');

  // 새로 열어도 같은 후보
  await pick(p, 1); await wait(p, 1);
  await pick(p, 0); await wait(p, 2);
  eq('후보마다 ×3', await tags(p), ['×3', '×3', '×3']);
  check('3장씩 들어간다는 안내', (await p.innerText('#draft-ask')).includes('3장씩'));
  const t0 = Date.now();
  const old = await offer(p);
  await pick(p, 0);
  await p.waitForFunction((old) => JSON.stringify([...document.querySelectorAll('#draft-offer [data-id]')].map((e) => e.dataset.id)) !== old && document.getElementById('draft-count').textContent === '3/11', JSON.stringify(old));
  check('다음 후보가 금방 나온다', Date.now() - t0 < 400, `${Date.now() - t0}ms`);
  const now = await offer(p);
  await p.reload();
  check('해적단 고르기에 이어 하기', await p.isVisible('#draft-resume'));
  await p.shot('04-resume');
  await p.click('#draft-resume button:has-text("이어 하기")');
  eq('이어서 같은 후보', await offer(p), now);
  eq('이어서 같은 횟수', await at(p), '3/11');

  // 홈으로 갔다 와도 그대로, 두 번 눌러도 한 번
  await p.click('#draft-back');
  check('홈에서도 이어 하기', await p.isVisible('#draft-resume'));
  await p.click('#draft-resume button:has-text("이어 하기")');
  eq('홈에 다녀와도 같은 후보', await offer(p), now);
  await p.evaluate(() => { const c = document.querySelector('#draft-offer [data-id] .card'); c.click(); c.click(); });
  await p.waitForTimeout(400);
  eq('두 번 눌러도 한 번', await at(p), '4/11');

  // 위쪽 요약
  for (let n = 4; n < 8; n++) { await pick(p, n % 3); await wait(p, n + 1); }
  check('비용 그래프', await p.locator('#draft-curve i').count() === 8);
  check('지금까지의 속성', (await p.innerText('#draft-attrs')).trim().length > 0);
  check('시너지 칸', await p.locator('#draft-syn').count() === 1);
  await p.waitForTimeout(300); await p.shot('04-draft');
  await p.click('#draft-detail');
  check('고른 카드 보기', await p.isVisible('#draft-list'));
  await p.shot('04-draft-list');
  await p.click('#draft-list-close');

  // 짝에 🔗
  const partner = await p.evaluate(async () => {
    const { SYNERGIES } = await import('./src/synergies.js'); const { mainsOf, poolFor } = await import('./src/deck.js');
    const main = mainsOf('flame')[0]; const y = SYNERGIES.find((y) => y.a === main || y.b === main); const b = y.a === main ? y.b : y.a;
    const others = poolFor('flame').filter((id) => id !== b && !SYNERGIES.some((y) => (y.a === id && y.b === main) || (y.b === id && y.a === main))).slice(0, 2);
    return { main, b, others };
  });
  const q = await start({ storage: { 's2:save': { v: 1, owned: [], freeUsed: [], tickets: 0, decks: [], draft: { faction: 'flame', main: partner.main, cards: {}, offer: [partner.b, ...partner.others] } } } });
  await q.click('#draft-resume button:has-text("이어 하기")');
  eq('짝에만 🔗', await q.evaluate(() => [...document.querySelectorAll('#draft-offer [data-id]')].filter((e) => e.querySelector('.link')).map((e) => e.dataset.id)), [partner.b]);
  await q.shot('04-draft-link');
  await q.click('#draft-back');
  await q.click('#draft-resume button:has-text("버리기")');
  check('버리면 사라진다', !(await q.isVisible('#draft-resume')) && (await q.save()).draft === null);

  // 끝까지 골라 대전
  for (let n = 8; n < 11; n++) {
    if (n === 10) { eq('마지막은 ×2', await tags(p), ['×2', '×2', '×2']); check('마지막 안내', (await p.innerText('#draft-ask')).includes('2장씩')); }
    await pick(p, 0); await wait(p, n + 1);
  }
  check('다 고르면 대전 시작 버튼', await p.isVisible('#draft-start'));
  eq('다 고른 덱도 저장돼 있다', (await p.save()).draft.offer, null);
  await p.shot('04-draft-done');
  await p.click('#draft-start');
  await p.waitForSelector('#game', { state: 'visible' });
  eq('대전을 시작하면 드래프트가 비워진다', (await p.save()).draft, null);
  const foe = await p.evaluate(async () => {
    const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`); const { validateDeck } = await import('./src/deck.js');
    return ui.decks.map((d) => validateDeck(d));
  });
  eq('나와 AI 모두 규칙에 맞는 덱', foe, [[], []]);

  for (const [name, viewport] of [['844×390', undefined], ['667×375', SMALL]]) {
    const m = await start({ viewport });
    await m.click('.faction.f-deep');
    await pick(m, 0); await wait(m, 1);
    await m.waitForTimeout(300);
    eq(`${name} 가로 넘침 없음`, await m.overflowX(), 0);
    eq(`${name} 버튼`, await m.badButtons('#draft'), []);
    check(`${name} 스크롤 없이 다 보임`, await m.evaluate(() => { const s = document.querySelector('.draft-panel'); return s.scrollHeight <= s.clientHeight + 1; }));
    await m.shot(`04-draft-${viewport ? 667 : 844}`);
  }
});
