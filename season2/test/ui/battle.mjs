import { run, SMALL } from './helper.mjs';

run('대전 화면', async ({ open, check, eq }) => {
  const crewSel = (side, i) => `#${side}-board .card:nth-child(${i + 1})`;
  // 내 선원 mine(시험용 속성들), 적 선원 theirs(표식 포함), 손패를 정한 판
  const setup = ({ engine, T, me, foe, s, arg }) => {
    const make = (x) => { const [id, mark] = Array.isArray(x) ? x : [x]; const c = engine.makeCrew(id); c.canAttack = true; c.mark = mark ?? null; return c; };
    me.board = arg.mine.map(make);
    foe.board = arg.theirs.map(make);
    me.hand = (arg.hand ?? []).map((id, i) => ({ uid: 90000 + i, defId: id }));
    me.wind = me.maxWind = 10;
    me.hull = arg.hull ?? me.hull;
    if (arg.sleep) for (const c of foe.board) c.canAttack = false;
  };
  // 화면에 뜨는 순서를 적는다: 반응·시너지 이름, 떠오르는 숫자
  const watch = (p) => p.evaluate(() => {
    window.seen = [];
    window.t0 = performance.now();
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.classList?.contains('react-label')) seen.push(['name', n.textContent.trim(), Math.round(performance.now() - t0)]);
      if (n.classList?.contains('float')) seen.push(['num', n.textContent.trim(), Math.round(performance.now() - t0)]);
    }))).observe(document.body, { childList: true });
  });
  // waitForFunction은 비동기 함수의 약속을 기다리지 않으므로 직접 돌며 본다
  const idle = async (p) => {
    for (let n = 0; n < 160; n++) {
      if (!await p.evaluate(async () => (await import(`./${document.querySelector('script[type=module]').getAttribute('src')}`)).isBusy())) return;
      await p.waitForTimeout(50);
    }
    throw new Error('연출이 끝나지 않는다');
  };

  const p = await open();
  await p.battle(setup, { arg: { mine: ['t_fire', 't_bolt', 't_grass'], theirs: [['t_steel', 'grass'], ['t_water', 'water'], 't_ice'], hand: ['z_bolt', 't_water', 'z_grass'] } });
  await p.waitForTimeout(1300);
  const noAttr = await p.evaluate(() => [...document.querySelectorAll('#game .card')].filter((c) => !c.querySelector('.attr')?.textContent.trim()).length);
  eq('모든 카드에 자체 속성 아이콘', noAttr, 0);
  eq('표식 배지는 묻은 선원에만', await p.evaluate(() => [...document.querySelectorAll('#foe-board .card')].map((c) => c.querySelector('.mark')?.textContent.replace(/\s+/g, ' ').trim() ?? null)), ['🌿 묻음', '💧 묻음', null]);
  await p.shot('05-battle');

  // 반응 미리보기
  await p.tap(crewSel('my', 0));
  const tips = () => p.evaluate(() => [...document.querySelectorAll('#foe-board .card')].map((c) => c.querySelector('.re-tip')?.textContent.trim() ?? null));
  const names = await p.evaluate(async () => { const { REACTIONS: R } = await import('./src/attrs.js'); return Object.fromEntries(Object.entries(R).map(([k, r]) => [k, `${r.icon} ${r.name}`])); });
  eq('불 공격자를 고르면 풀 표식에 연소', await tips(), [names.blaze, null, null]);
  await p.shot('05-tip');
  await p.tap(crewSel('my', 1));
  eq('번개로 바꾸면 벼락·감전', await tips(), [names.thunder, names.shock, null]);
  await p.tap(crewSel('my', 2));
  eq('풀은 반응이 없다', await tips(), [null, null, null]);
  await p.tap('#hand .card:nth-child(1)');
  eq('번개 전술도 미리보기', await tips(), [names.thunder, names.shock, null]);
  await p.shot('05-hand');
  await p.tap('#hand .card:nth-child(1)');

  // 이름이 뜬 뒤 숫자
  await watch(p);
  await p.tap(crewSel('my', 1)); await p.tap(crewSel('foe', 1));
  await p.waitForSelector('.react-label');
  check('이름이 떠 있는 동안 숫자는 그대로', (await p.innerText(`${crewSel('foe', 1)} .gem.hp`)) === '10');
  await p.waitForTimeout(80); await p.shot('05-shock');
  await idle(p);
  const seen = await p.evaluate(() => seen);
  const iName = seen.findIndex(([k, t]) => k === 'name' && t.includes('감전'));
  const iNum = seen.findIndex(([k, t]) => k === 'num' && /^-\d/.test(t));
  check('감전 이름 → 피해 숫자', iName >= 0 && iNum > iName, JSON.stringify(seen));
  check('반응 연출은 0.5초쯤', seen[iNum][2] - seen[iName][2] < 620, `${seen[iNum]?.[2] - seen[iName]?.[2]}ms`);
  eq('옆 선원도 1 피해', [await p.innerText(`${crewSel('foe', 0)} .gem.hp`), await p.innerText(`${crewSel('foe', 2)} .gem.hp`)], ['9', '9']);

  // 표식 묻히기
  await p.tap(crewSel('my', 2)); await p.tap(crewSel('foe', 2)); await idle(p);
  check('공격하면 표식이 묻는다', (await p.innerText(`${crewSel('foe', 2)} .mark`)).includes('🌿'));

  // 반응 9개 연출이 모두 오류 없이
  await p.evaluate(async () => {
    const fx = await import('./src/fx.js'); const { REACTIONS } = await import('./src/attrs.js');
    const [a, b] = document.querySelectorAll('#foe-board .card');
    for (const id of Object.keys(REACTIONS)) {
      const t = performance.now(); await fx.playReactionFx(id, { fromEl: a, toEls: [b] });
      if (performance.now() - t > 600) throw new Error(`${id} 연출이 길다`);
    }
    const t = performance.now(); await fx.playSynergyFx(a, b, '시험'); if (performance.now() - t > 850) throw new Error('시너지 연출이 길다');
    await fx.playSynergyFx(null, null, '시험');
  });
  check('반응 9개와 시너지 연출', true);

  // 시너지: 손패 🔗, 이름이 뜬 뒤 효과
  const y = await open();
  await y.battle(({ engine, T, me, foe }) => {
    T.def('s_a', { attr: 'grass' }); T.def('s_b', { attr: 'steel' });
    return import('./src/synergies.js').then(({ SYNERGIES }) => SYNERGIES.unshift({ id: 's_test', a: 's_a', b: 's_b', name: '시험 짝', text: '적 모두 3 피해.', effect: (g) => g.damageAllFoes(3) }));
  });
  await y.battle(({ engine, me, foe }) => {
    me.board = [engine.makeCrew('s_a')]; foe.board = [engine.makeCrew('t_ice')];
    me.hand = [{ uid: 90001, defId: 's_b' }, { uid: 90002, defId: 't_fire' }]; me.wind = me.maxWind = 10;
  });
  eq('짝이 갑판에 있는 손패에 🔗', await y.evaluate(() => [...document.querySelectorAll('#hand .card')].map((c) => !!c.querySelector('.link'))), [true, false]);
  await y.waitForTimeout(1200); await y.shot('05-link');
  await watch(y);
  await y.tap('#hand .card:nth-child(1)'); await y.tap('#hand .card:nth-child(1)');
  await y.waitForSelector('.react-label'); await y.waitForTimeout(250); await y.shot('05-synergy');
  await idle(y);
  const ys = await y.evaluate(() => seen);
  check('시너지 이름 → 피해 숫자', ys.findIndex(([k, t]) => k === 'name' && t.includes('시험 짝')) >= 0 && ys.findIndex(([k, t]) => t === '-3') > ys.findIndex(([k]) => k === 'name'), JSON.stringify(ys));
  eq('두 번 그려지지 않는다', await y.locator('#my-board .card').count(), 2);

  // 여러 일이 순서대로: 모든 적에게 닿는 불 전술
  const m = await open();
  await m.battle(({ T, me, foe, engine }) => {
    T.def('z_all', { type: 'tactic', cost: 0, attr: 'fire', effect: (g) => g.damageAllFoes(1), ai: () => false });
    foe.board = ['grass', 'ice', null].map((mark) => Object.assign(engine.makeCrew('t_steel'), { mark }));
    me.hand = [{ uid: 90001, defId: 'z_all' }];
  });
  await watch(m);
  await m.tap('#hand .card'); await m.tap('#hand .card');
  await idle(m);
  eq('events 순서대로', (await m.evaluate(() => seen)).filter(([k]) => k === 'name').map(([, t]) => t), [names.blaze, names.melt]);

  // 연출 끔
  const f = await open({ storage: { 's2:fx': 'off' } });
  await f.battle(setup, { arg: { mine: ['t_fire'], theirs: [['t_steel', 'grass']] } });
  await watch(f);
  await f.tap(crewSel('my', 0)); await f.tap(crewSel('foe', 0));
  await idle(f);
  const fs = await f.evaluate(() => seen);
  const [fn, fd] = [fs.find(([k]) => k === 'name'), fs.find(([k, t]) => /^-\d/.test(t))];
  check('연출을 꺼도 이름은 짧게', fn && fd && fd[2] - fn[2] < 330, JSON.stringify(fs));

  // 연타와 미리 고르기
  const c = await open();
  await c.battle(setup, { arg: { mine: ['t_fire', 't_bolt'], theirs: [['t_steel', 'grass'], ['t_steel', 'water']] } });
  await c.tap(crewSel('my', 0)); await c.tap(crewSel('foe', 0));
  await c.waitForTimeout(80);
  await c.tap(crewSel('my', 1));
  eq('미리 고를 때도 반응 미리보기', await c.locator(`${crewSel('foe', 1)} .re-tip`).count(), 1);
  await c.tap(crewSel('foe', 1));
  await c.waitForTimeout(300); await idle(c);
  eq('미리 고른 공격까지 이어서 친다', [await c.innerText(`${crewSel('foe', 0)} .gem.hp`), await c.innerText(`${crewSel('foe', 1)} .gem.hp`)], ['7', '8']); // 둘째 공격의 감전이 옆 선원에게 1 피해

  // 반응표
  await p.click('#react-btn');
  const rows = await p.evaluate(() => [...document.querySelectorAll('#react-table .react-row')].map((r) => r.textContent.replace(/\s+/g, ' ')));
  const want = await p.evaluate(async () => { const { REACTIONS: R, ATTRS: A } = await import('./src/attrs.js'); return Object.values(R).map((r) => [A[r.mark].icon, A[r.attr].icon, r.name, r.text]); });
  eq('반응표 9줄', rows.length, 9);
  check('표식 ← 속성 방향', want.every(([mk, at, n, t], i) => rows[i].indexOf(mk) >= 0 && rows[i].indexOf(mk) < rows[i].indexOf('←') && rows[i].lastIndexOf(at) > rows[i].indexOf('←') && rows[i].includes(n) && rows[i].includes(t)));
  eq('반응표가 스크롤 없이 보인다', await p.evaluate(() => { const e = document.querySelector('.react-panel'); return e.scrollHeight - e.clientHeight; }), 0);
  await p.shot('05-table');
  await p.click('#react-close');

  // 자세히 보기
  await p.tap(crewSel('foe', 2));
  const about = await p.innerText('#inspect');
  check('자세히 보기에 속성과 표식', about.includes('얼음 속성') && about.includes('풀 표식'));
  await p.shot('05-inspect'); await p.tap('#inspect');

  // 겹침과 크기
  for (const [at, viewport] of [['844×390', undefined], ['667×375', SMALL], ['1280×800', { width: 1280, height: 800 }]]) {
    const q = await open({ viewport });
    await q.battle(({ engine, me, foe, T }) => {
      T.def('kw', { keywords: ['guard', 'thorns'], name: '이름이 꽤 긴 선원' });
      const five = (ids) => ids.map((id, i) => Object.assign(engine.makeCrew(id), { canAttack: true, mark: ['fire', 'water', 'ice', 'grass', 'steel'][i], frozen: i % 2 === 0, frozenBy: 'ice', burning: i === 1, shield: i === 3 }));
      me.board = five(['t_fire', 'kw', 't_ice', 't_bolt', 't_steel']); foe.board = five(['t_fire', 't_water', 't_ice', 't_bolt', 't_steel']);
      me.hand = ['z_bolt', 't_fire', 't_water', 'z_ice', 't_steel', 'kw', 'z_fire', 'z_grass'].map((defId, i) => ({ uid: 9e4 + i, defId })); me.wind = me.maxWind = 10;
    });
    await q.waitForTimeout(1300);
    await q.tap('#hand .card:nth-child(1)');
    const hit = await q.evaluate(() => {
      // 이름은 칸이 아니라 글자가 차지한 자리로 본다
      const box = (e) => { if (!e.matches('.name')) return e.getBoundingClientRect(); const r = document.createRange(); r.selectNodeContents(e); const [t, b] = [r.getBoundingClientRect(), e.getBoundingClientRect()]; return { left: Math.max(t.left, b.left), right: Math.min(t.right, b.right), top: t.top, bottom: t.bottom }; };
      const over = (a, b) => { const [x, y] = [box(a), box(b)]; return Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1; };
      const out = [];
      for (const card of document.querySelectorAll('.deck-board .card')) {
        const parts = ['.stun-tag', '.mark', '.re-tip', '.attr', '.gem.atk', '.gem.hp', '.name'].map((s) => [s, card.querySelector(s)]).filter(([, e]) => e);
        parts.forEach(([s, a], i) => parts.slice(i + 1).forEach(([t, b]) => { if (over(a, b)) out.push(`${s}×${t}`); }));
      }
      return [...new Set(out)];
    });
    eq(`${at} 꼬리표·표식·미리보기가 겹치지 않는다`, hit, []);
    eq(`${at} 가로 넘침 없음`, await q.overflowX(), 0);
    eq(`${at} 옆줄 버튼 크기와 가림`, await q.badButtons('.side'), []);
    check(`${at} 옆줄이 화면 안에`, await q.evaluate(() => document.getElementById('my-hud').getBoundingClientRect().bottom <= innerHeight + 1 && document.getElementById('my-hud').getBoundingClientRect().top >= document.querySelector('.controls').getBoundingClientRect().bottom - 1 && document.querySelector('.controls').getBoundingClientRect().top >= document.getElementById('foe-hud').getBoundingClientRect().bottom - 1));
    const wide = await q.evaluate(() => [...document.querySelectorAll('.hud')].filter((h) => h.scrollWidth > h.clientWidth + 1).map((h) => `${h.id} ${h.scrollWidth}>${h.clientWidth}`));
    eq(`${at} 배 정보가 칸 안에`, wide, []);
    // 왼쪽·위로 얼마나 삐져나왔는지. 고른 카드의 움직임이 끝난 뒤에 잰다
    await q.waitForTimeout(300);
    const cut = await q.evaluate(() => { const [a, b] = [document.querySelector('#hand .card.selected .cost').getBoundingClientRect(), document.getElementById('hand').getBoundingClientRect()]; return [b.top - a.top, b.left - a.left].map(Math.round); });
    check(`${at} 고른 손패의 비용이 잘리지 않는다`, Math.max(...cut) <= 1, cut.join());
    await q.shot(`05-full-${q.viewportSize().width}`);
  }
});
