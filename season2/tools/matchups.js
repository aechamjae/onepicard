// 모든 해적단 쌍(nC2)을 추천 덱으로 선후공 번갈아 N판씩 붙여 밸런스를 잰다.
// 사용: node tools/matchups.js [쌍마다 판수=200] [--write] [--mono]
// --write: 결과를 src/matchups.js에 저장해 게임 안 📊 승률·상성 화면에 보여 준다.
// --mono: 한 속성 공용 카드만으로 짠 덱 6개를 모든 추천 덱과 붙인다. 55%를 넘으면 반응의 의미가 없는 것이니 원인을 찾는다.
// 목표: 해적단 48~52%, 상성 70% 이하, 메인 45~55%, 판당 반응 3~8번, 반응마다 전체의 3% 이상.
// 판수가 적으면 오차가 크다(해적단 쌍 하나에 300판이면 ±3%). 2000판으로 확인한다.
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createGame, applyAction } from '../src/engine.js';
import { aiNextAction } from '../src/ai.js';
import { CARDS, FACTIONS } from '../src/cards.js';
import { ATTRS, REACTIONS } from '../src/attrs.js';
import { SYNERGIES } from '../src/synergies.js';
import { mainsOf } from '../src/deck.js';
import { RECOMMENDED } from '../src/decks.js';
import { score } from './cost-check.js';

const recommended = (main) => ({ faction: CARDS[main].faction, main, cards: RECOMMENDED[main].cards });

// 한 속성 공용 10종을 점수 높은 순으로 3장씩, 마지막 하나는 2장. 메인은 그 속성을 가진 것 중 가장 싼 것.
function monoDeck(attr) {
  const list = Object.keys(CARDS).filter((id) => CARDS[id].tier === 'common' && CARDS[id].attr === attr).sort((a, b) => score(b) - score(a));
  const main = Object.keys(RECOMMENDED).filter((id) => CARDS[id].attr === attr).sort((a, b) => CARDS[a].cost - CARDS[b].cost)[0];
  return { faction: CARDS[main].faction, main, cards: Object.fromEntries(list.map((id, i) => [id, i < 9 ? 3 : 2])) };
}

function playOut(first, second) {
  const s = createGame({ decks: [first, second] });
  const seen = {};
  for (let steps = 0; s.winner === null; steps++) {
    const err = applyAction(s, aiNextAction(s, 'insight'));
    if (err) throw new Error(`AI가 잘못된 행동: ${err}`);
    if (steps > 3000) throw new Error('게임이 끝나지 않음');
    for (const e of s.events) if (e.type === 'reaction') seen[e.id] = (seen[e.id] || 0) + 1;
  }
  return { winner: s.winner, turns: s.turn, seen, syn: s.players.map((p) => p.synergiesDone) };
}

if (!isMainThread) {
  parentPort.postMessage(workerData.map(([a, b, aFirst]) => {
    const r = playOut(...(aFirst ? [a, b] : [b, a]));
    return { ...r, aWon: (r.winner === 0) === aFirst, syn: aFirst ? r.syn : [...r.syn].reverse() };
  }));
} else {
  const args = process.argv.slice(2);
  const N = Number(args.find((a) => !a.startsWith('--')) || 200);
  const ids = Object.keys(FACTIONS);
  const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;

  const run = async (jobs) => {
    const k = Math.min(availableParallelism(), jobs.length);
    const parts = await Promise.all(Array.from({ length: k }, (_, i) => new Promise((ok, no) => {
      new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, j) => j % k === i) }).on('message', ok).on('error', no);
    })));
    return jobs.map((_, j) => parts[j % k][Math.floor(j / k)]);
  };

  if (args.includes('--mono')) {
    const mains = Object.keys(RECOMMENDED);
    for (const attr of Object.keys(ATTRS)) {
      const mono = monoDeck(attr);
      const res = await run(Array.from({ length: N }, (_, n) => [mono, recommended(mains[(n >> 1) % mains.length]), n % 2 === 0]));
      const r = res.filter((x) => x.aWon).length / N;
      console.log(`${ATTRS[attr].icon} 한 속성 덱(메인 ${CARDS[mono.main].name}): ${pct(r, 1)}${r > 0.55 ? '  ← 55% 넘음' : ''}`);
    }
  } else {
    const jobs = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const [A, B] = [mainsOf(ids[i]), mainsOf(ids[j])];
      for (let n = 0; n < N; n++) {
        const pair = n >> 1; // 두 판마다 메인 짝을 바꿔 5×5가지가 고루 나온다
        jobs.push([recommended(A[pair % A.length]), recommended(B[(pair + Math.floor(pair / A.length)) % B.length]), n % 2 === 0]);
      }
    }
    const res = await run(jobs);
    const cell = {}, main = {}, syn = {}, seen = {};
    let first = 0, turns = 0;
    const add = (o, k, won) => { (o[k] ??= [0, 0])[1]++; if (won) o[k][0]++; };
    res.forEach((r, i) => {
      const [a, b] = jobs[i];
      add(cell, `${a.faction} ${b.faction}`, r.aWon); add(cell, `${b.faction} ${a.faction}`, !r.aWon);
      add(main, a.main, r.aWon); add(main, b.main, !r.aWon);
      [a, b].forEach((d, k) => { const x = SYNERGIES.find((x) => x.a === d.main); if (x) add(syn, d.main, r.syn[k].includes(x.id)); });
      for (const [id, n] of Object.entries(r.seen)) seen[id] = (seen[id] || 0) + n;
      if (r.winner === 0) first++;
      turns += r.turns;
    });
    const rate = ([w, n]) => w / n;
    const vs = (a, b) => rate(cell[`${a} ${b}`]);
    const avg = (f) => ids.filter((x) => x !== f).reduce((n, x) => n + vs(f, x), 0) / (ids.length - 1);
    const mark = (ok) => (ok ? '' : '  ← 범위 밖');
    for (const f of [...ids].sort((a, b) => avg(b) - avg(a))) {
      console.log(`${FACTIONS[f].emblem} ${FACTIONS[f].name}: 평균 ${pct(avg(f), 1)}${mark(avg(f) >= 0.48 && avg(f) <= 0.52)}`);
      console.log(`   ${mainsOf(f).map((id) => { const r = rate(main[id]); return `${CARDS[id].name} ${pct(r)}${r < 0.45 || r > 0.55 ? '!' : ''}(🔗${pct(rate(syn[id]))})`; }).join(' · ')}`);
    }
    const skew = ids.flatMap((a) => ids.filter((b) => a !== b && vs(a, b) > 0.7).map((b) => `${FACTIONS[a].name} > ${FACTIONS[b].name} ${pct(vs(a, b))}`));
    console.log(skew.length ? `70% 넘는 상성: ${skew.join(', ')}` : '70% 넘는 상성 없음');
    const total = Object.values(seen).reduce((x, y) => x + y, 0);
    console.log(`선공 승률 ${pct(first / res.length, 1)} · 평균 ${(turns / res.length).toFixed(1)}턴 · 판당 반응 ${(total / res.length).toFixed(2)}번${mark(total / res.length >= 3 && total / res.length <= 8)}`);
    console.log(Object.keys(REACTIONS).map((id) => `${REACTIONS[id].name} ${pct((seen[id] || 0) / total, 1)}${(seen[id] || 0) / total < 0.03 ? '!' : ''}`).join(' · '));

    if (args.includes('--write')) {
      const round = (x) => Math.round(x * 1000) / 1000;
      const data = {
        games: N, date: new Date().toISOString().slice(0, 10),
        rate: Object.fromEntries(ids.map((a) => [a, Object.fromEntries(ids.filter((b) => a !== b).map((b) => [b, round(vs(a, b))]))])),
        mains: Object.fromEntries(Object.keys(main).map((id) => [id, round(rate(main[id]))])),
      };
      writeFileSync(new URL('../src/matchups.js', import.meta.url), `// node tools/matchups.js ${N} --write 로 만든 파일이다. 손으로 고치지 말고 밸런스를 바꾸면 다시 만든다.
// 견문색 AI끼리 해적단 쌍마다 ${N}판(선후공 번갈아)을 추천 덱으로 붙인 결과. rate[a][b] = a가 b를 이긴 비율, mains[id] = 그 메인 추천 덱의 승률.
export const MATCHUPS = ${JSON.stringify(data, null, 1)};
`);
      console.log(`src/matchups.js 저장 (쌍마다 ${N}판)`);
    }
  }
}
