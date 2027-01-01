import { run, SMALL } from './helper.mjs';

run('친구와 대결', async ({ open, check, eq }) => {
  const save = (draft = null) => ({ v: 1, owned: [], freeUsed: [], tickets: 3, decks: [], draft });
  const record = { 'normal:flame:frost': { w: 1, l: 2 } };
  const start = async (play, o) => {
    const p = await open(o);
    await p.click('#mode-list button:has-text("친구와 대결")');
    await p.click(`#play-list button:has-text("${play}")`);
    return p;
  };
  const hidden = (p, sel) => p.evaluate((s) => document.querySelector(s).hidden, sel);
  const ui = (p, f) => p.evaluate(async (src) => { const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`); return eval(`(${src})`)(ui); }, f.toString());
  const pickAll = async (p) => {
    for (let n = 0; n < 40 && await p.locator('#draft-offer [data-id]').count(); n++) {
      const at = await p.innerText('#draft-count');
      await p.evaluate(() => document.querySelector('#draft-offer [data-id] .card').click());
      await p.waitForFunction((at) => document.getElementById('draft-count').textContent !== at, at);
    }
  };
  // 이겼을 때 저장이 그대로인지: 상대 선체를 1로 만들고 친다
  const winNow = async (p) => {
    await p.evaluate(async () => {
      const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`);
      const engine = await import('./src/engine.js'); await import('./test/helpers.js');
      const [me, foe] = ui.state.players;
      me.board = [Object.assign(engine.makeCrew('t_fire'), { canAttack: true })]; foe.board = []; foe.hull = 1; ui.render();
    });
    await p.tap('#my-board .card'); await p.tap('#foe-hud');
    await p.waitForSelector('#gameover:not([hidden])');
  };

  // ── 내 덱 ──
  const p = await start('내 덱', { storage: { 's2:save': save(), 's2:record': record } });
  const saveBefore = await p.evaluate(() => localStorage.getItem('s2:save'));
  await p.click('.faction.f-flame');
  check('1P 덱 고르기', (await p.innerText('#decks-title')).includes('1P'));
  check('안 가진 메인의 추천 덱도 고를 수 있다', await p.locator('#decks-rec .tile-play:enabled').count() >= 5);
  await p.shot('06-duo-decks');
  await p.locator('#decks-rec .tile-play').nth(1).click();
  check('2P 차례로 넘어간다', (await p.innerText('#pick-title')).includes('2P'));
  await p.click('.faction.f-frost');
  check('2P 덱 고르기', (await p.innerText('#decks-title')).includes('2P'));
  await p.locator('#decks-rec .tile-play').nth(0).click();
  check('대전 전에 1P에게 넘긴다', await p.isVisible('#handoff') && (await p.innerText('#handoff-title')).includes('1P'));
  await p.shot('06-handoff-start');
  check('가림 화면이 비치지 않는다', await p.evaluate(() => { const s = getComputedStyle(document.getElementById('handoff')); return /^rgb\(/.test(s.backgroundColor) && s.opacity === '1'; }));
  await p.click('#handoff-btn');
  eq('두 사람의 덱으로 시작', await ui(p, (ui) => ui.state.players.map((x) => x.factionId)), ['flame', 'frost']);
  await p.waitForTimeout(1400);
  await p.tap('#end-btn');
  await p.waitForSelector('#handoff:not([hidden])');
  check('턴이 끝나면 2P에게', (await p.innerText('#handoff-title')).includes('2P'));
  await p.click('#handoff-btn');
  await p.waitForTimeout(1000);
  await p.tap('#end-btn'); await p.waitForSelector('#handoff:not([hidden])'); await p.click('#handoff-btn');
  await p.waitForTimeout(1000);
  await winNow(p);
  check('이긴 사람 이름', (await p.innerText('#gameover-title')).includes('1P'));
  check('뽑기권 안내가 없다', await hidden(p, '#gameover-reward'));
  eq('저장(뽑기권)은 그대로', await p.evaluate(() => localStorage.getItem('s2:save')), saveBefore);
  eq('전적은 그대로', await p.evaluate(() => JSON.parse(localStorage.getItem('s2:record'))), record);

  // ── 드래프트 ──
  const mine = await open();
  const draft = await mine.evaluate(async () => (await import('./src/draft.js')).startDraft('frost'));
  const d = await start('드래프트', { storage: { 's2:save': save(draft) } });
  const kept = JSON.stringify((await d.save()).draft);
  check('혼자 하던 드래프트 이어 하기는 안 보인다', !(await d.isVisible('#draft-resume')));
  await d.click('.faction.f-flame');
  check('1P 드래프트', (await d.innerText('#draft-title')).includes('1P') && await d.innerText('#draft-count') === '0/11');
  await d.evaluate(() => document.querySelector('#draft-offer [data-id] .card').click());
  await d.waitForFunction(() => document.getElementById('draft-count').textContent === '1/11');
  await d.click('#draft-back');
  check('나가기 전에 한 번 묻는다', await d.isVisible('#draft'));
  await d.click('#draft-detail'); await d.click('#draft-list-close'); // 고른 카드 목록도 열어 둔 적이 있다
  await pickAll(d);
  eq('1P 11번', await d.innerText('#draft-count'), '11/11');
  await d.click('#draft-start');
  check('가림 화면에 2P', await d.isVisible('#handoff') && (await d.innerText('#handoff-title')).includes('2P'));
  await d.waitForTimeout(200); await d.shot('06-handoff-draft');
  await d.click('#handoff-btn');
  const leak = () => d.evaluate(async () => {
    const { CARDS } = await import('./src/cards.js');
    const old = document.querySelector('#draft-list-body').textContent.trim() + document.querySelector('#draft-curve').textContent.replace(/[0-7]\+?/g, '').trim();
    return old + Object.values(CARDS).filter((c) => c.tier === 'main' && document.querySelector('#start').innerText.includes(c.name)).map((c) => c.name).join();
  });
  eq('2P가 볼 화면에 1P 카드가 없다', await leak(), '');
  await d.shot('06-pick2');
  await d.click('.faction.f-monkey');
  check('2P 드래프트는 처음부터', (await d.innerText('#draft-title')).includes('2P') && await d.innerText('#draft-count') === '0/11');
  await pickAll(d);
  await d.click('#draft-start');
  check('2P가 끝나면 1P에게 넘긴다', await d.isVisible('#handoff') && (await d.innerText('#handoff-title')).includes('1P'));
  await d.click('#handoff-btn');
  eq('드래프트 덱으로 시작', await ui(d, (ui) => ui.state.players.map((x) => x.factionId)), ['flame', 'monkey']);
  await d.waitForTimeout(1400);
  await winNow(d);
  eq('혼자 하던 드래프트는 그대로', JSON.stringify((await d.save()).draft), kept);
  eq('뽑기권은 그대로', (await d.save()).tickets, 3);
  eq('전적이 생기지 않는다', await d.evaluate(() => localStorage.getItem('s2:record')), null);

  // 나가기를 두 번 누르면 나간다. 작은 화면
  const s = await start('드래프트', { viewport: SMALL });
  await s.click('.faction.f-flame');
  await s.click('#draft-back');
  check('아직 고르지 않았으면 바로 나간다', !(await s.isVisible('#draft')));
  await s.click('.faction.f-flame');
  await s.evaluate(() => document.querySelector('#draft-offer [data-id] .card').click());
  await s.waitForFunction(() => document.getElementById('draft-count').textContent === '1/11');
  await s.click('#draft-back'); await s.click('#draft-back');
  check('두 번 누르면 나간다', !(await s.isVisible('#draft')) && await s.isVisible('#start'));
  eq('가로 넘침 없음', await s.overflowX(), 0);
});
