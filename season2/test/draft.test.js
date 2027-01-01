import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, FACTIONS } from '../src/cards.js';
import { SYNERGIES } from '../src/synergies.js';
import { mainsOf, poolFor, validateDeck } from '../src/deck.js';
import { PICKS, startDraft, pickDraft, autoDraft, copiesFor, picksDone } from '../src/draft.js';
import { seeded, def } from './helpers.js';

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

test('첫 후보는 그 해적단의 서로 다른 메인, 최대 3장', () => {
  for (const f of Object.keys(FACTIONS)) {
    const d = startDraft(f, seeded(1));
    assert.equal(d.faction, f);
    assert.equal(d.main, null);
    assert.deepEqual(d.cards, {});
    assert.equal(d.offer.length, Math.min(3, mainsOf(f).length));
    assert.equal(new Set(d.offer).size, d.offer.length);
    assert.ok(d.offer.every((id) => mainsOf(f).includes(id)));
  }
});

test('메인이 5종이어도 3장만 나오고 모두 나올 수 있다', () => {
  const extra = [1, 2, 3, 4].map((i) => def(`t_main${i}`, { tier: 'main', faction: 'flame' }));
  try {
    const seen = new Set();
    const rng = seeded(3);
    for (let i = 0; i < 100; i++) {
      const { offer } = startDraft('flame', rng);
      assert.equal(new Set(offer).size, 3);
      offer.forEach((id) => seen.add(id));
    }
    assert.equal(seen.size, mainsOf('flame').length);
  } finally { extra.forEach((id) => delete CARDS[id]); }
});

test('메인 한 번, 일반 열 번 고르면 끝나고 규칙에 맞는 덱이 된다', () => {
  for (const f of Object.keys(FACTIONS)) {
    const rng = seeded(5);
    let d = startDraft(f, rng);
    assert.equal(picksDone(d), 0);
    d = pickDraft(d, d.offer[0], rng);
    assert.equal(CARDS[d.main].tier, 'main');
    for (let i = 1; i <= 10; i++) {
      assert.equal(picksDone(d), i);
      assert.equal(d.offer.length, 3);
      assert.equal(new Set(d.offer).size, 3);
      assert.ok(d.offer.every((id) => poolFor(f).includes(id) && !d.cards[id]), '이미 고른 카드는 다시 나오지 않는다');
      const before = structuredClone(d);
      const id = pick(d.offer, rng);
      const next = pickDraft(d, id, rng);
      assert.deepEqual(d, before, '원래 상태는 바뀌지 않는다');
      assert.equal(copiesFor(d, id), i < 10 ? 3 : 2);
      assert.equal(next.cards[id], i < 10 ? 3 : 2);
      d = next;
    }
    assert.equal(d.offer, null);
    assert.equal(picksDone(d), PICKS);
    assert.equal(PICKS, 11);
    assert.deepEqual(validateDeck(d), []);
    assert.equal(pickDraft(d, 'gull', rng), d, '끝난 드래프트는 그대로');
  }
});

test('한 장씩 고르던 옛 드래프트도 이어서 끝낼 수 있다', () => {
  for (let total = 0; total < 29; total++) {
    const rng = seeded(total + 1);
    const pool = poolFor('deep');
    const cards = {};
    for (let i = 0; i < total; i++) { const id = pool[i % 13]; cards[id] = (cards[id] || 0) + 1; }
    const offer = pool.filter((id) => (cards[id] || 0) < 3).slice(0, 3);
    let d = { faction: 'deep', main: mainsOf('deep')[0], cards, offer };
    for (let n = 0; d.offer; n++) {
      assert.ok(n < 29);
      assert.ok(picksDone(d) >= 1 && picksDone(d) < PICKS, `${total}장: ${picksDone(d)}`);
      const id = d.offer[0];
      const want = Math.min(3, (d.cards[id] || 0) + 29 - Object.values(d.cards).reduce((a, b) => a + b, 0));
      d = pickDraft(d, id, rng);
      assert.equal(d.cards[id], want);
    }
    assert.deepEqual(validateDeck(d), []);
  }
});

test('메인의 짝을 아직 못 골랐으면 다섯 번째 일반 후보에는 반드시 있다', () => {
  let forced = 0;
  for (const f of Object.keys(FACTIONS)) {
    for (const main of mainsOf(f)) {
      const mates = poolFor(f).filter((id) => SYNERGIES.some((y) => (y.a === main && y.b === id) || (y.b === main && y.a === id)));
      if (!mates.length) continue;
      for (let seed = 0; seed < 20; seed++) {
        const rng = seeded(seed * 31 + 7);
        let d = pickDraft({ faction: f, main: null, cards: {}, offer: [main] }, main, rng);
        for (let i = 1; i < 5; i++) d = pickDraft(d, d.offer.find((id) => !mates.includes(id)), rng);
        assert.ok(d.offer.some((id) => mates.includes(id)), `${main} ${seed}`);
        assert.equal(new Set(d.offer).size, 3);
        forced++;
      }
    }
  }
  assert.ok(forced > 0);
});

test('후보에 없는 카드를 고르면 상태가 그대로다', () => {
  const rng = seeded(2);
  const d = startDraft('flame', rng);
  assert.equal(pickDraft(d, 'gull', rng), d);
  assert.equal(pickDraft(d, undefined, rng), d);
});

test('고른 메인의 짝은 두 배쯤 자주 나온다', () => {
  const main = mainsOf('flame')[0];
  const pool = poolFor('flame');
  const saved = SYNERGIES.splice(0, SYNERGIES.length, { id: 't', a: pool[0], b: main, name: '', text: '', effect: () => {} });
  try {
    const rng = seeded(11);
    const count = {};
    for (let i = 0; i < 20000; i++) {
      for (const id of pickDraft({ faction: 'flame', main: null, cards: {}, offer: [main] }, main, rng).offer) count[id] = (count[id] || 0) + 1;
    }
    const others = pool.slice(1).map((id) => count[id] || 0);
    const ratio = count[pool[0]] / (others.reduce((a, b) => a + b, 0) / others.length);
    assert.ok(ratio > 1.6 && ratio < 2.3, `비율 ${ratio}`);
  } finally { SYNERGIES.splice(0, SYNERGIES.length, ...saved); }
});

test('AI 드래프트 200번이 모두 규칙에 맞는다', () => {
  const rng = seeded(13);
  const ids = Object.keys(FACTIONS);
  for (let i = 0; i < 200; i++) {
    const deck = autoDraft(ids[i % ids.length], rng);
    assert.deepEqual(validateDeck(deck), []);
    assert.deepEqual(Object.keys(deck).sort(), ['cards', 'faction', 'main']);
  }
});

test('AI 드래프트는 추천 덱에 든 카드를 아무 카드보다 자주 고른다', async () => {
  const { RECOMMENDED } = await import('../src/decks.js');
  const rng = seeded(17);
  const share = (deck) => Object.entries(deck.cards).reduce((n, [id, k]) => n + (RECOMMENDED[deck.main].cards[id] ? k : 0), 0);
  let ai = 0;
  let random = 0;
  for (let i = 0; i < 30; i++) {
    ai += share(autoDraft('flame', rng));
    let d = startDraft('flame', rng);
    while (d.offer) d = pickDraft(d, pick(d.offer, rng), rng);
    random += share(d);
  }
  assert.ok(ai > random * 1.2, `${ai} / ${random}`);
});
