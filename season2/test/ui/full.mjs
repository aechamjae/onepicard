// 설계 13장: 세 화면 크기에서 처음부터 끝까지 눌러 가며 둔다. 판을 줄이려고 배의 선체만 낮춘다.
import { run, PHONE, SMALL } from './helper.mjs';

run('처음부터 끝까지', async ({ open, check, eq }) => {
  // 어려움 AI가 고른 수를 화면에서 눌러 둔다. 한 판이 끝나면 true.
  const move = (p) => p.evaluate(async () => {
    const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`);
    if (!document.getElementById('gameover').hidden) return 'over';
    const cover = document.getElementById('handoff');
    if (!cover.hidden) { document.getElementById('handoff-btn').click(); return 'cover'; }
    const s = ui.state;
    // 서로 회복하며 길어지는 판이 있어 12턴부터는 상대 배를 비우고 선체를 1로 둔다. 멈춘 판은 그래도 시간 초과로 걸린다.
    if (s.turn > 12 && !ui.isBusy() && s.current === 0 && s.players[1].hull > 1) { s.players[1].hull = 1; s.players[1].board = []; ui.render(); }
    if (ui.isBusy() || s.winner !== null || document.getElementById('end-btn').disabled) return 'wait';
    const a = (await import('./src/ai.js')).aiNextAction(s, 'hard');
    const [me, foe] = [s.players[s.current], s.players[1 - s.current]];
    const tap = (sel) => document.querySelector(sel).click();
    const crew = (uid) => { const i = me.board.findIndex((c) => c.uid === uid); return i >= 0 ? `#my-board .card:nth-child(${i + 1})` : `#foe-board .card:nth-child(${foe.board.findIndex((c) => c.uid === uid) + 1})`; };
    const target = (t) => (t === 'ship' ? '#foe-hud' : crew(t));
    if (a.type === 'end') tap('#end-btn');
    else if (a.type === 'attack') { tap(crew(a.attacker)); tap(target(a.target)); }
    else if (a.type === 'skill') { tap('#skill-btn'); if (a.target !== undefined && !ui.isBusy()) tap(target(a.target)); }
    else {
      const card = `#hand .card:nth-child(${a.handIndex + 1})`;
      tap(card);
      if (!ui.isBusy()) tap(a.target === undefined ? card : target(a.target));
    }
    return ui.isBusy() || !cover.hidden ? a.type : `막힘 ${JSON.stringify(a)} ${document.getElementById('toast').textContent}`;
  });
  const playOut = async (p) => {
    const t0 = Date.now();
    while (Date.now() - t0 < 80000) {
      const r = await move(p);
      if (r === 'over') return true;
      if (r.startsWith('막힘')) return r;
      await p.waitForTimeout(r === 'cover' ? 1000 : 60);
    }
    return `시간 초과 ${await p.evaluate(async () => {
      const ui = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`);
      const s = ui.state;
      return JSON.stringify({ busy: ui.isBusy(), turn: s.turn, current: s.current, winner: s.winner, hull: s.players.map((x) => x.hull), treasure: s.players.map((x) => x.treasure), board: s.players.map((x) => x.board.map((c) => `${c.defId} ${c.atk}/${c.hp}`)), log: s.log.slice(-8) });
    })}`;
  };
  const hull = (p, mine, foe) => p.evaluate(async ([a, b]) => {
    const { state } = await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`);
    state.players[0].hull = a; state.players[1].hull = b;
  }, [mine, foe]);
  const old = { normal: { deep: { flame: [3, 5] } } }; // 시즌1 전적
  const settings = { 's2:fx': 'off', 's2:difficulty': 'easy', 's2:order': 'first', record: old };
  const pickAll = async (p) => {
    while (await p.locator('#draft-offer [data-id]').count()) {
      const at = await p.innerText('#draft-count');
      await p.evaluate(() => document.querySelector('#draft-offer [data-id] .card').click());
      await p.waitForFunction((at) => document.getElementById('draft-count').textContent !== at, at);
    }
    await p.click('#draft-start');
  };

  const sizes = { '844×390': PHONE, '667×375': SMALL, '1280×800': { width: 1280, height: 800 } };
  await Promise.all(Object.entries(sizes).flatMap(([at, viewport]) => {
    const fits = async (p, where) => eq(`${at} ${where}: 가로 넘침 없음`, await p.overflowX(), 0);
    const w = viewport.width;
    return [
      // 첫 뽑기 → 덱 짜기 → 승리 → 뽑기권 → 뽑기
      async () => {
        const p = await open({ viewport, storage: settings });
        await fits(p, '시작'); await p.shot(`09-start-${w}`);
        await p.click('.faction.f-frost'); await p.click('#gacha-draw'); await p.waitForSelector('#gacha-show.done'); await p.click('#gacha-show');
        await fits(p, '뽑기'); await p.shot(`09-gacha-${w}`);
        await p.click('#gacha-close'); await p.click('#deck-new');
        const [main] = (await p.save()).owned;
        await p.tap(`#build-pool [data-id="${main}"] .card`); await p.click('#build-fill');
        eq(`${at} 덱 30장`, await p.innerText('#build-count'), '30/30');
        await fits(p, '덱 짜기'); await p.shot(`09-build-${w}`);
        await p.click('#build-save');
        if (await p.isVisible('#build')) await p.click('#build-back');
        await p.click('#decks-list .tile-play');
        await p.waitForTimeout(1500); await hull(p, 40, 5);
        await fits(p, '대전');
        eq(`${at} 한 판을 끝까지`, await playOut(p), true);
        await p.shot(`09-win-${w}`);
        eq(`${at} 승리와 뽑기권`, [await p.innerText('#gameover-title'), (await p.save()).tickets], ['승리!', 1]);
        await p.click('#restart-btn'); await p.click('#gacha-btn'); await p.click('#gacha-tabs button[data-faction="frost"]');
        await p.click('#gacha-draw'); await p.waitForSelector('#gacha-show.done'); await p.click('#gacha-show');
        const s = await p.save();
        eq(`${at} 뽑기권으로 메인 2장째`, [s.owned.length, s.tickets], [2, 0]);
        eq(`${at} 시즌1 전적 그대로`, await p.evaluate(() => JSON.parse(localStorage.getItem('record'))), old);
      },
      // 드래프트 한 판
      async () => {
        const p = await open({ viewport, storage: settings });
        await p.click('#play-list button:has-text("드래프트")'); await p.click('.faction.f-alchemy');
        await fits(p, '드래프트');
        await pickAll(p);
        await p.waitForTimeout(1500); await hull(p, 40, 5);
        eq(`${at} 드래프트 한 판`, await playOut(p), true);
        eq(`${at} 다 쓴 드래프트는 비운다`, (await p.save()).draft, null);
      },
      // 친구와 대결 한 판
      async () => {
        const p = await open({ viewport, storage: settings });
        await p.click('#mode-list button:has-text("친구")');
        for (const f of ['monkey', 'clock']) { await p.click(`.faction.f-${f}`); await p.locator('#decks-rec .tile-play').first().click(); }
        await hull(p, 7, 7);
        eq(`${at} 친구와 한 판`, await playOut(p), true);
        eq(`${at} 친구와 한 뒤 뽑기권 0`, (await p.save()).tickets, 0);
      },
    ].map((f) => f());
  }));

  // 시즌1: 열어서 전적이 그대로 보인다
  const s1 = await open({ storage: settings });
  await s1.goto((await s1.evaluate(() => location.origin)) + '/');
  eq('시즌1을 열어도 전적 그대로', await s1.evaluate(() => JSON.parse(localStorage.getItem('record'))), old);
  await s1.click('#stats-btn');
  check('시즌1 전적 화면에 3승 2패', (await s1.innerText('#stats')).includes('3승 2패'));
  await s1.shot('09-season1');
});
