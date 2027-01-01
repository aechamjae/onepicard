// 진짜 카드로 끝까지 가는지 본다. 판수를 늘리려면: GAMES=10 node --test season2/test/full.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, FACTIONS } from '../src/cards.js';
import { RECOMMENDED } from '../src/decks.js';
import { autoDraft } from '../src/draft.js';
import { createGame, applyAction, RULES } from '../src/engine.js';
import { aiNextAction } from '../src/ai.js';
import { seeded } from './helpers.js';

const GAMES = Number(process.env.GAMES || 1);
const MARKS = ['fire', 'water', 'ice', 'grass', 'steel', null];

// 한 판을 끝까지 두면서 수마다 판이 규칙에 맞는지 본다. seed만 알면 같은 판을 다시 만들 수 있다.
function playOut(decks, seed) {
  const s = createGame({ decks, rng: seeded(seed) });
  const label = `${decks.map((d) => d.main).join(' vs ')} (seed ${seed})`;
  for (let steps = 0; s.winner === null; steps++) {
    assert.ok(steps < 3000, `${label}: 끝나지 않음`);
    const action = aiNextAction(s, 'hard');
    assert.equal(applyAction(s, action), null, `${label}: ${JSON.stringify(action)}`);
    for (const p of s.players) {
      assert.ok(p.board.length <= RULES.boardLimit && p.hand.length <= RULES.handLimit + 1, `${label}: 자리 초과`);
      assert.equal(new Set(p.synergiesDone).size, p.synergiesDone.length, `${label}: 시너지 중복`);
      for (const c of p.board) assert.ok(c.hp > 0 && c.atk >= 0 && Number.isInteger(c.hp + c.atk) && MARKS.includes(c.mark), `${label}: ${CARDS[c.defId].name} ${JSON.stringify(c)}`);
    }
  }
}

test('추천 덱의 모든 조합이 끝까지 간다', () => {
  const mains = Object.keys(RECOMMENDED);
  const deckOf = (main) => ({ faction: CARDS[main].faction, main, cards: RECOMMENDED[main].cards });
  mains.forEach((a, i) => mains.slice(i).forEach((b, j) => {
    for (let n = 0; n < GAMES; n++) playOut(n % 2 ? [deckOf(b), deckOf(a)] : [deckOf(a), deckOf(b)], i * 10000 + j * 100 + n);
  }));
});

test('드래프트 덱끼리 끝까지 간다', () => {
  const ids = Object.keys(FACTIONS);
  for (let n = 0; n < 100 * GAMES; n++) {
    const rng = seeded(500000 + n);
    playOut([autoDraft(ids[n % ids.length], rng), autoDraft(ids[Math.floor(n / ids.length) % ids.length], rng)], n);
  }
});
