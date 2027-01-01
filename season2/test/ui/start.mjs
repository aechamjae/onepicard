import { run, SMALL } from './helper.mjs';

run('시작 화면', async ({ open, check, eq }) => {
  const p = await open({ seen: false });
  const on = (id) => p.locator(`#${id} .on`).innerText();
  const pick = (id, text) => p.click(`#${id} button:has-text("${text}")`);
  await p.shot('01-start');

  eq('제목', (await p.innerText('#start .title')).trim(), '원피카 2');
  check('버전 3.0.0', (await p.innerText('.app-version')).includes('3.0.0'));
  const names = await p.locator('#faction-list .fname').allInnerTexts();
  const want = await p.evaluate(async () => Object.values((await import('./src/cards.js')).FACTIONS).map((f) => f.name));
  eq('해적단 6개와 무작위', [...names].sort(), [...want, '무작위'].sort());
  eq('해적단 수', want.length, 6);
  eq('시즌1 버튼이 없다', await p.evaluate(() => [...document.querySelectorAll('a, button')].filter((e) => e.textContent.includes('시즌1')).length), 0);

  check('처음은 내 덱', (await on('play-list')).includes('내 덱'));
  check('처음은 AI', (await on('mode-list')).includes('AI'));
  for (const id of ['diff-wrap', 'order-wrap', 'rival-wrap']) check(`AI일 때 ${id} 보임`, await p.isVisible(`#${id}`));
  await pick('play-list', '드래프트');
  await pick('diff-list', '어려움');
  await pick('order-list', '선공');
  await pick('rival-list', '직접');
  await pick('mode-list', '친구');
  for (const id of ['diff-wrap', 'order-wrap', 'rival-wrap']) check(`친구일 때 ${id} 숨김`, !(await p.isVisible(`#${id}`)));
  await p.shot('01-start-duo');
  await p.reload();
  check('새로 열어도 드래프트', (await on('play-list')).includes('드래프트'));
  check('새로 열어도 친구', (await on('mode-list')).includes('친구'));
  await pick('mode-list', 'AI');
  check('새로 열어도 난이도·순서·상대', (await on('diff-list')).includes('어려움') && (await on('order-list')).includes('선공') && (await on('rival-list')).includes('직접'));

  check('안 본 공지 표시', await p.isVisible('#notice-btn .dot'));
  await p.click('#notice-btn');
  eq('공지는 첫 항목 하나', await p.locator('.notice-ver').count(), 1);
  check('공지 버전', (await p.innerText('.notice-ver h3')).includes('3.0.0'));
  await p.shot('01-notice');
  await p.click('#notice-close');
  check('본 공지는 점 없음', !(await p.isVisible('#notice-btn .dot')));

  const bad = await p.evaluate(() => Object.keys(localStorage).filter((k) => !k.startsWith('s2:')));
  eq('s2:로 시작하지 않는 키 없음', bad, []);

  for (const [name, viewport] of [['844×390', undefined], ['667×375', SMALL], ['1280×800', { width: 1280, height: 800 }], ['세로 390×844', { width: 390, height: 844 }]]) {
    const q = await open({ viewport });
    eq(`${name} 가로 넘침 없음`, await q.overflowX(), 0);
    eq(`${name} 버튼 크기와 가림`, await q.badButtons('#start'), []);
    eq(`${name} 글자가 버튼 밖으로 안 나감`, await q.evaluate(() => [...document.querySelectorAll('#start .diff, #start .fname')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)), []);
    if (viewport?.height !== 844) check(`${name} 한 화면에 다 들어감`, await q.evaluate(() => { const s = document.querySelector('.start-panel'); s.scrollTop = 0; return s.scrollHeight <= s.clientHeight + 1; }));
    await q.shot(`01-start-${name.replace(/[^0-9]+/g, '-')}`);
  }

  // startGame({ myDeck, foeDeck })
  const g = await open();
  const r = await g.evaluate(async () => {
    const ui = await import(document.querySelector('script[type=module]').getAttribute('src').replace(/^/, './'));
    const { RECOMMENDED } = await import('./src/decks.js');
    const { mainsOf } = await import('./src/deck.js');
    const deck = (faction) => ({ faction, main: mainsOf(faction)[0], cards: RECOMMENDED[mainsOf(faction)[0]].cards });
    localStorage.setItem('s2:order', 'first');
    ui.startGame({ myDeck: deck('frost'), foeDeck: deck('clock') });
    return ui.state.players.map((p) => p.factionId).sort();
  });
  eq('startGame이 두 덱을 쓴다', r, ['clock', 'frost']);
  check('대전 화면이 열림', await g.isVisible('#game') && !(await g.isVisible('#start')));
});
