import { run, SMALL } from './helper.mjs';

run('뽑기와 쿠폰', async ({ open, check, eq }) => {
  const draw = '#gacha-draw';
  const openFlame = async (p) => { await p.click('#gacha-btn'); await p.click('#gacha-tabs button[data-faction="flame"]'); };
  const owned = (p) => p.locator('#gacha-cards .main-item.owned').count();
  const waitDone = (p) => p.waitForSelector('#gacha-show.done');

  const p = await open();
  await openFlame(p);
  check('첫 방문은 무료 뽑기', (await p.innerText(draw)).includes('무료 뽑기'));
  eq('메인 5종이 보인다', await p.locator('#gacha-cards .main-item').count(), 5);
  eq('아직 모두 흐리다', await owned(p), 0);
  check('흐린 카드는 회색', await p.evaluate(() => getComputedStyle(document.querySelector('.main-item .card')).filter.includes('grayscale')));
  await p.shot('02-gacha');

  // 두 번 빠르게 누르기
  const t0 = Date.now();
  await p.evaluate((d) => { const b = document.querySelector(d); b.click(); b.click(); }, draw);
  eq('두 번 빨리 눌러도 저장된 메인 1장', (await p.save()).owned.length, 1);
  await p.waitForTimeout(500); await p.shot('02-gacha-chest');
  await waitDone(p);
  check('연출은 2초 안쪽', Date.now() - t0 < 2500, `${Date.now() - t0}ms`);
  await p.waitForTimeout(350); await p.shot('02-gacha-result');
  await p.click('#gacha-show');
  eq('가진 메인 1장이 또렷', await owned(p), 1);
  check('뽑기권 0장이면 꺼짐', await p.isDisabled(draw) && (await p.innerText(draw)).includes('뽑기권 0장'));
  check('얻는 방법 안내', (await p.innerText('#gacha-note')).includes('AI에게 이기면 1장 받아요'));

  // 연출 중 새로 열기
  const q = await open({ storage: { 's2:save': { v: 1, owned: [], freeUsed: ['flame'], tickets: 6, decks: [], draft: null } } });
  await openFlame(q);
  check('뽑기권 6장 표시', (await q.innerText(draw)).includes('뽑기권 6장'));
  await q.click(draw);
  await q.reload();
  const s = await q.save();
  eq('연출 중 새로 열어도 카드가 남고 뽑기권은 1장만 줄었다', [s.owned.length, s.tickets], [1, 5]);
  await openFlame(q);
  eq('다시 열면 그 카드가 또렷', await owned(q), 1);
  // 눌러서 건너뛰기, 끝까지 모으기
  for (let i = 0; i < 4; i++) {
    await q.click(draw);
    await q.click('#gacha-show');
    await q.waitForSelector('#gacha-show.done', { timeout: 400 });
    await q.click('#gacha-show');
  }
  eq('5종 모두 중복 없이 모음', new Set((await q.save()).owned).size, 5);
  check('모두 모았어요', (await q.innerText('#gacha')).includes('모두 모았어요!') && await q.isDisabled(draw));

  // 쿠폰
  await p.click('#coupon-btn');
  await p.fill('#coupon-code', 'abc');
  await p.click('#coupon-ok');
  eq('틀린 쿠폰', await p.innerText('#coupon-msg'), '없는 쿠폰이에요');
  await p.fill('#coupon-code', ' vvvvvv ');
  await p.press('#coupon-code', 'Enter');
  eq('맞는 쿠폰', await p.innerText('#coupon-msg'), '모든 메인 카드를 얻었어요!');
  await p.shot('02-coupon');
  await p.click('#coupon-reset');
  eq('초기화는 한 번 더 묻는다', (await p.save()).allCards, true);
  await p.click('#coupon-reset-no');
  await p.click('#coupon-close');
  eq('5종 모두 또렷', await owned(p), 5);
  await p.click('#coupon-btn');
  await p.click('#coupon-reset');
  await p.click('#coupon-reset-yes');
  await p.click('#coupon-close');
  check('초기화하면 다시 무료 뽑기', (await p.innerText(draw)).includes('무료 뽑기') && (await owned(p)) === 0);
  await p.click('#gacha-close');
  check('닫으면 시작 화면', await p.isVisible('#start') && !(await p.isVisible('#gacha')));

  // 승리 보상
  const winner = ({ engine, me, foe }) => {
    const c = engine.makeCrew('t_fire'); c.canAttack = true; me.board = [c]; foe.board = []; foe.hull = 1;
  };
  const strike = async (g) => { await g.click('#my-board .card'); await g.click('#foe-hud'); };
  const g = await open();
  await g.battle(winner);
  await strike(g);
  await g.waitForSelector('#gameover', { state: 'visible' });
  eq('이기면 뽑기권 1장', (await g.save()).tickets, 1);
  check('승리 화면에 표시', (await g.innerText('#gameover-reward')).includes('뽑기권 +1'));
  await g.shot('02-win');
  await g.evaluate(() => { for (let i = 0; i < 4; i++) document.getElementById('restart-btn').click(); });
  eq('버튼을 여러 번 눌러도 1장', (await g.save()).tickets, 1);
  await g.reload();
  eq('새로 열어도 1장', (await g.save()).tickets, 1);
  await g.battle(winner);
  await strike(g);
  await g.waitForFunction(() => JSON.parse(localStorage.getItem('s2:save')).tickets === 2);
  await g.reload();
  eq('승리 직후 새로 열어도 보상은 남는다', (await g.save()).tickets, 2);

  await g.battle(({ me }) => { me.hull = 1; me.deck = []; me.fatigue = 5; me.hand = []; });
  await g.evaluate(async () => { const e = await import('./src/engine.js'); const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`); ui.state.players[1].board = [Object.assign(e.makeCrew('t_fire'), { canAttack: true })]; ui.render(); });
  await g.tap('#end-btn');
  await g.waitForSelector('#gameover', { state: 'visible', timeout: 15000 });
  check('패배', (await g.innerText('#gameover-title')).includes('패배'));
  eq('지면 그대로', (await g.save()).tickets, 2);
  check('진 화면에는 보상 표시 없음', !(await g.isVisible('#gameover-reward')));
  await g.click('#restart-btn');

  await g.battle(winner);
  await g.click('#home-btn'); await g.click('#quit-yes');
  eq('그만두면 그대로', (await g.save()).tickets, 2);
  await g.click('#mode-list button:has-text("친구")');
  await g.battle(winner);
  await g.click('#handoff-btn'); await g.waitForTimeout(1000);
  await strike(g);
  await g.waitForSelector('#gameover', { state: 'visible' });
  eq('친구와 대결은 그대로', (await g.save()).tickets, 2);

  for (const viewport of [undefined, SMALL]) {
    const m = await open({ viewport });
    await openFlame(m);
    const at = viewport ? '667×375' : '844×390';
    eq(`${at} 가로 넘침 없음`, await m.overflowX(), 0);
    eq(`${at} 버튼 크기와 가림`, await m.badButtons('#gacha'), []);
    await m.shot(`02-gacha-${viewport ? 667 : 844}`);
    await m.click('#coupon-btn');
    eq(`${at} 쿠폰 버튼 크기와 가림`, await m.badButtons('#coupon'), []);
  }
});
