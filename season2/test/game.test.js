import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, FACTIONS } from '../src/cards.js';
import { ATTRS } from '../src/attrs.js';
import { RECOMMENDED } from '../src/decks.js';
import { mainsOf, poolFor, validateDeck, fillDeck } from '../src/deck.js';
import { createGame, applyAction } from '../src/engine.js';
import { aiNextAction } from '../src/ai.js';
import { seeded } from './helpers.js';

const factions = Object.keys(FACTIONS);
const recommended = (main) => ({ faction: CARDS[main].faction, main, cards: { ...RECOMMENDED[main].cards } });
const recOf = (f) => recommended(mainsOf(f)[0]);
const count = (deck) => Object.values(deck.cards).reduce((n, x) => n + x, 0);

test('카드마다 속성과 등급이 맞게 붙어 있다', () => {
  for (const [id, d] of Object.entries(CARDS)) {
    assert.ok(id === 'coin' ? d.attr === null : d.attr in ATTRS, `${id} 속성`);
    assert.ok(['main', 'unique', 'common', 'token'].includes(d.tier), `${id} 등급`);
    if (d.tier === 'main' || d.tier === 'unique') assert.ok(d.faction in FACTIONS, `${id} 해적단`);
  }
});

test('추천 덱으로 만든 플레이어는 30장이고 메인이 정확히 1장', () => {
  for (const main of Object.keys(RECOMMENDED)) {
    const deck = recommended(main);
    const s = createGame({ decks: [deck, deck] });
    for (const p of s.players) {
      const all = [...p.deck, ...p.hand].map((c) => c.defId).filter((id) => id !== 'coin');
      assert.equal(all.length, 30, main);
      assert.equal(all.filter((id) => id === main).length, 1, main);
      assert.equal(p.mainId, main);
      assert.equal(p.factionId, deck.faction);
    }
  }
});

test('후공만 행운의 동전을 받고, 이름과 선체를 정할 수 있다', () => {
  const s = createGame({ decks: [recOf('flame'), recOf('deep')], names: ['1P', '2P'], handicap: { hull: [20, 15], extraCards: [0, 1] } });
  assert.deepEqual(s.players.map((p) => p.hand.filter((c) => c.defId === 'coin').length), [0, 1]);
  assert.deepEqual(s.players.map((p) => p.name), ['1P', '2P']);
  assert.deepEqual(s.players.map((p) => p.hull), [20, 15]);
  assert.deepEqual(s.players.map((p) => p.hand.length), [4, 6]);
});

test('해적단마다 메인이 있고, 넣을 수 있는 카드는 고유와 공용뿐', () => {
  for (const f of factions) {
    assert.ok(mainsOf(f).length >= 1, f);
    assert.ok(mainsOf(f).every((id) => CARDS[id].tier === 'main' && CARDS[id].faction === f));
    const pool = poolFor(f);
    assert.ok(pool.length * 3 >= 29);
    assert.ok(pool.every((id) => CARDS[id].tier === 'common' || (CARDS[id].tier === 'unique' && CARDS[id].faction === f)));
  }
});

test('추천 덱은 모두 규칙에 맞는다', () => {
  for (const main of Object.keys(RECOMMENDED)) assert.deepEqual(validateDeck(recommended(main)), [], main);
});

test('규칙에 어긋난 덱은 이유를 돌려준다', () => {
  const change = (fn) => { const d = recOf('flame'); fn(d); return validateDeck(d); };
  const [three] = Object.entries(recOf('flame').cards).find(([, n]) => n === 3);
  const alien = Object.keys(CARDS).find((id) => CARDS[id].tier === 'unique' && CARDS[id].faction === 'deep');
  const otherMain = mainsOf('deep')[0];
  assert.notDeepEqual(change((d) => { d.main = null; }), []);
  assert.notDeepEqual(change((d) => { d.main = otherMain; }), []);
  assert.notDeepEqual(change((d) => { d.main = three; }), []);
  assert.notDeepEqual(change((d) => { d.cards[three]--; }), []);
  // 장수 합계는 29로 맞추고 한 가지만 어긴다.
  const other = Object.keys(recOf('flame').cards).find((id) => id !== three);
  const swap = (id, n) => change((d) => { d.cards[id] = (d.cards[id] || 0) + n; d.cards[other] -= n; if (!d.cards[other]) delete d.cards[other]; });
  assert.notDeepEqual(swap(three, 1), []);
  assert.notDeepEqual(swap(alien, 1), []);
  assert.notDeepEqual(swap('없는카드', 1), []);
  assert.notDeepEqual(swap('toString', 1), []);
  assert.notDeepEqual(swap('coin', 1), []);
  assert.notDeepEqual(change((d) => { d.cards[d.main] = 1; d.cards[three]--; }), []);
  assert.notDeepEqual(change((d) => { d.cards[three] = 1.5; d.cards[other] += 1.5; }), []);
  assert.notDeepEqual(change((d) => { d.faction = '없는해적단'; }), []);
});

test('추천 채우기는 넣은 카드를 줄이지 않고 규칙에 맞는 덱을 만든다', () => {
  for (const main of Object.keys(RECOMMENDED)) {
    const faction = CARDS[main].faction;
    // 추천 덱에 없는 카드를 먼저 넣어 둔다.
    const extra = poolFor(faction).filter((id) => !RECOMMENDED[main].cards[id]).slice(0, 2);
    const deck = { id: 'd1', name: '내 덱', faction, main, cards: Object.fromEntries(extra.map((id) => [id, 3])) };
    const before = structuredClone(deck);
    const full = fillDeck(deck);
    assert.deepEqual(validateDeck(full), [], main);
    for (const id of extra) assert.equal(full.cards[id], 3);
    assert.equal(full.name, '내 덱');
    assert.deepEqual(deck, before, '원래 덱은 바뀌지 않는다');
  }
});

test('추천 덱만으로 모자라면 싼 카드부터 채운다', () => {
  const main = mainsOf('flame')[0];
  const saved = RECOMMENDED[main];
  RECOMMENDED[main] = { cards: {} };
  try {
    const full = fillDeck({ faction: 'flame', main, cards: {} });
    assert.deepEqual(validateDeck(full), []);
    const used = Math.max(...Object.keys(full.cards).map((id) => CARDS[id].cost));
    const unused = Math.min(...poolFor('flame').filter((id) => !full.cards[id]).map((id) => CARDS[id].cost));
    assert.ok(used <= unused);
  } finally { RECOMMENDED[main] = saved; }
});

test('메인이 없으면 추천 채우기는 그대로 돌려주고, 이미 찬 덱도 그대로다', () => {
  const empty = { faction: 'flame', main: null, cards: { gull: 1 } };
  assert.deepEqual(fillDeck(empty), empty);
  const full = recOf('flame');
  assert.equal(count(fillDeck(full)), 29);
  assert.deepEqual(fillDeck(full), full);
});

test('모든 해적단 쌍의 AI 대전이 끝까지 간다', () => {
  for (const a of factions) for (const b of factions) {
    const s = createGame({ decks: [recOf(a), recOf(b)], rng: seeded(factions.indexOf(a) * 10 + factions.indexOf(b)) });
    let steps = 0;
    while (s.winner === null) {
      const err = applyAction(s, aiNextAction(s, 'hard'));
      assert.equal(err, null, `${a} vs ${b}`);
      assert.ok(++steps < 3000, `${a} vs ${b} 끝나지 않음`);
    }
  }
});
