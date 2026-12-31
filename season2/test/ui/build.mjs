import { run, SMALL } from './helper.mjs';

run('덱 짜기', async ({ open, check, eq }) => {
  // 해적단의 카드 이름을 박지 않으려고 화면 안에서 고른다.
  const info = (p, f = 'flame') => p.evaluate(async (f) => {
    const { mainsOf, poolFor } = await import('./src/deck.js');
    const { CARDS } = await import('./src/cards.js');
    const { SYNERGIES } = await import('./src/synergies.js');
    const { RECOMMENDED } = await import('./src/decks.js');
    const mains = mainsOf(f);
    const pool = poolFor(f);
    const y = SYNERGIES.find((y) => y.a === mains[0] || y.b === mains[0]);
    return { mains, pool, uniques: pool.filter((id) => CARDS[id].tier === 'unique'), partner: y.a === mains[0] ? y.b : y.a, synergy: y.name, rec: RECOMMENDED[mains[0]].cards, cards: Object.fromEntries(pool.map((id) => [id, { attr: CARDS[id].attr, cost: CARDS[id].cost, name: CARDS[id].name, type: CARDS[id].type }])) };
  }, f);
  const base = { v: 1, owned: [], freeUsed: ['flame', 'deep'], tickets: 0, decks: [], draft: null };
  const probe = await open();
  const I = await info(probe);
  const [m0, m1, m2] = I.mains;
  const pc = (id) => `#build-pool [data-id="${id}"] .card`;
  const row = (id) => `#build-list [data-id="${id}"]`;
  const count = (p) => p.innerText('#build-count');

  // 첫 방문이면 무료 뽑기부터
  await probe.click('.faction.f-flame');
  check('첫 방문은 뽑기 화면', await probe.isVisible('#gacha'));
  await probe.click('#gacha-draw'); await probe.click('#gacha-show'); await probe.click('#gacha-show');
  await probe.click('#gacha-close');
  check('닫으면 덱 화면', await probe.isVisible('#decks'));

  const p = await open({ storage: { 's2:save': { ...base, owned: [m0, m1] } } });
  await p.click('.faction.f-flame');
  check('갔던 해적단은 바로 덱 화면', await p.isVisible('#decks') && !(await p.isVisible('#gacha')));
  await p.shot('03-decks-empty');
  await p.click('#deck-new');
  await p.tap(pc(m2));
  eq('안 가진 메인은 못 고른다', await count(p), '0/30');
  check('안 가진 메인이라고 알려 준다', (await p.innerText('#toast')).includes('아직 없'));
  await p.click('#build-fill');
  eq('메인 없이 추천 채우기는 안 된다', await count(p), '0/30');
  await p.click(pc(m0));
  eq('메인을 고르면 1/30', await count(p), '1/30');

  // 넣고 빼기
  const odd = I.pool.find((id) => !I.rec[id]);
  await p.tap(pc(odd));
  eq('누르면 +1', await count(p), '2/30');
  await p.tap(row(odd));
  eq('덱 목록에서 누르면 −1', await count(p), '1/30');
  for (let i = 0; i < 4; i++) await p.tap(pc(odd));
  eq('3장까지만', await count(p), '4/30');
  check('3장이라고 알려 준다', (await p.innerText('#toast')).includes('3장'));
  await p.shot('03-build-start');
  const box = await p.locator(`#build-pool [data-id="${I.pool.find((id) => id !== odd)}"]`).first();
  await box.scrollIntoViewIfNeeded();
  const b = await box.boundingBox();
  await p.mouse.move(b.x + 30, b.y + 40); await p.mouse.down(); await p.waitForTimeout(650); 
  check('길게 누르면 자세히 보기', await p.isVisible('#inspect'));
  await p.shot('03-inspect');
  await p.mouse.up();
  eq('길게 눌러도 추가되지 않는다', await count(p), '4/30');
  if (await p.isVisible('#inspect')) await p.click('#inspect');

  // 추천 채우기, 요약
  const summary = () => p.evaluate(() => ['build-curve', 'build-reactions', 'build-synergies'].map((id) => document.getElementById(id).textContent + document.getElementById(id).innerHTML.length));
  const before = await summary();
  await p.click('#build-fill');
  eq('추천 채우기로 30/30', await count(p), '30/30');
  check('넣어 둔 카드는 그대로 3장', (await p.locator(row(odd)).innerText()).includes('3'));
  const after = await summary();
  check('비용 그래프가 바뀐다', before[0] !== after[0]);
  await p.shot('03-build-full');
  await p.click('#build-tab-info');
  await p.shot('03-build-info');

  // 반응과 시너지
  const q = await open({ storage: { 's2:save': { ...base, owned: [m0, m1] } } });
  await q.click('.faction.f-flame'); await q.click('#deck-new'); await q.click(pc(m0));
  await q.click('#build-tab-info');
  const syn = () => q.innerText('#build-synergies');
  check('짝이 빠진 시너지', (await syn()).includes(I.synergy) && (await q.locator('#build-synergies .syn.missing').count()) >= 1);
  await q.tap(pc(I.partner));
  check('짝을 넣으면 완성', (await q.locator('#build-synergies .syn.done').innerText()).includes(I.synergy));
  check('풀에서 짝에 🔗', await q.locator(`#build-pool [data-id="${I.partner}"] .link`).count() === 1);
  const want = await q.evaluate(async ([m, list]) => {
    const { REACTIONS } = await import('./src/attrs.js'); const { CARDS } = await import('./src/cards.js');
    const has = new Set([m, ...list].map((id) => CARDS[id].attr));
    return Object.values(REACTIONS).filter((r) => has.has(r.mark) && has.has(r.attr)).map((r) => r.name).sort();
  }, [m0, [I.partner]]);
  eq('덱의 반응 (2장)', (await q.locator('#build-reactions .re b').allInnerTexts()).sort(), want);
  for (const attr of ['water', 'ice', 'bolt', 'grass', 'steel', 'fire']) await q.tap(pc(I.pool.find((id) => I.cards[id].attr === attr && I.cards[id].type === 'crew' && id !== I.partner)));
  eq('여섯 속성이 다 있으면 9개 반응', await q.locator('#build-reactions .re').count(), 9);

  // 거르기
  await q.click('#build-attrs [data-attr="water"]');
  await q.selectOption('#build-cost', '2');
  const shown = await q.evaluate(() => [...document.querySelectorAll('#build-pool [data-id]')].map((e) => e.dataset.id));
  eq('속성·비용 거르기가 함께', shown.sort(), I.pool.filter((id) => I.cards[id].attr === 'water' && I.cards[id].cost === 2).sort());

  // 메인을 바꿔도 일반 카드는 남는다
  const n = await count(q);
  await q.click('#build-main');
  await q.click(pc(m1));
  eq('메인을 바꿔도 장수 그대로', await count(q), n);

  // 저장 안 하고 나가기
  await q.click('#build-back');
  check('저장할지 묻는다', await q.isVisible('#build-leave'));
  await q.shot('03-leave');
  await q.click('#leave-stay');
  eq('계속 고치기', await count(q), n);
  await q.fill('#build-name', '물불 덱');
  await q.click('#build-save');
  await q.click('#build-back');
  check('저장했으면 안 묻는다', await q.isVisible('#decks') && !(await q.isVisible('#build')));
  const tile = q.locator('.deck-tile').first();
  check('덜 짠 덱도 저장되고 이유가 보인다', (await tile.innerText()).includes('물불 덱') && (await tile.innerText()).includes('29장이어야'));
  check('덜 짠 덱은 대전 불가', await tile.locator('.tile-play').isDisabled());
  await tile.locator('.tile-edit').click();
  await q.click(row(I.partner));
  await q.click('#build-back'); await q.click('#leave-drop');
  eq('그냥 나가면 저장된 것 그대로', (await q.save()).decks[0].cards[I.partner], 1);
  await q.locator('.tile-edit').first().click();
  await q.click('#build-fill');
  await q.click('#build-back'); await q.click('#leave-save');
  check('저장하고 나가면 대전 가능', !(await q.locator('.tile-play').first().isDisabled()));

  // 5개까지, 지우기
  for (let i = 0; i < 4; i++) { await q.click('#deck-new'); await q.click('#build-save'); await q.click('#build-back'); }
  eq('덱 5개', await q.locator('.deck-tile').count(), 5);
  check('5개면 새 덱 없음', !(await q.isVisible('#deck-new')) || await q.isDisabled('#deck-new'));
  await q.shot('03-decks');
  await q.locator('.tile-del').nth(4).click();
  eq('지우기는 한 번 더 묻는다', (await q.save()).decks.length, 5);
  await q.locator('.tile-del').nth(4).click();
  eq('두 번 누르면 지운다', (await q.save()).decks.length, 4);

  // 대전
  await q.locator('.tile-play').first().click();
  await q.waitForSelector('#game', { state: 'visible' });
  const used = await q.evaluate(async () => { const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`); return ui.state.players.map((x) => [x.factionId, x.mainId]); });
  check('고른 덱으로 대전', used.some(([f, m]) => f === 'flame' && m === m1), JSON.stringify(used));

  // 메인이 없는 덱
  const z = await open({ storage: { 's2:save': { ...base, decks: [{ id: 'd1', name: '옛 덱', faction: 'flame', main: m0, cards: I.rec }] } } });
  await z.click('.faction.f-flame');
  check('메인이 없는 덱의 이유', (await z.innerText('.deck-tile')).includes('이 메인 카드가 아직 없어요'));
  check('메인이 없는 덱은 대전 불가', await z.isDisabled('.tile-play'));

  for (const [at, viewport] of [['844×390', undefined], ['667×375', SMALL]]) {
    const m = await open({ viewport, storage: { 's2:save': { ...base, owned: I.mains, decks: [{ id: 'd1', name: '덱', faction: 'flame', main: m0, cards: I.rec }] } } });
    await m.click('.faction.f-flame');
    eq(`${at} 덱 목록 버튼`, await m.badButtons('#decks'), []);
    await m.click('.tile-edit');
    eq(`${at} 가로 넘침 없음`, await m.overflowX(), 0);
    eq(`${at} 덱 짜기 버튼`, await m.badButtons('#build'), []);
    await m.shot(`03-build-${m.viewportSize().width}`);
  }
});
