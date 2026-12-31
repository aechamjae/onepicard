import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, FACTIONS } from '../src/cards.js';
import { mainsOf, poolFor } from '../src/deck.js';
import { startDraft, pickDraft } from '../src/draft.js';
import { loadSave, ownsMain, addWin, resetCollection, drawMain, redeem, putDeck, removeDeck, setDraft } from '../src/save.js';
import { seeded, def } from './helpers.js';

const EMPTY = { v: 1, owned: [], allCards: false, freeUsed: [], tickets: 0, decks: [], draft: null };
const KEY = 's2:save';
let store;
const install = (over = {}) => {
  store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    ...over,
  };
};
const stored = () => JSON.parse(store.get(KEY));
const put = (x) => store.set(KEY, typeof x === 'string' ? x : JSON.stringify(x));
const deckOf = (faction, cards = {}) => ({ name: '내 덱', faction, main: mainsOf(faction)[0], cards });

// 지금 카드 수와 상관없이 불꽃 요리단 메인이 적어도 4종 있게 한다.
const extra = [1, 2, 3].map((i) => def(`t_main${i}`, { tier: 'main', faction: 'flame' }));
test.after(() => extra.forEach((id) => delete CARDS[id]));
test.beforeEach(() => install());

test('처음에는 빈 저장이다', () => {
  assert.deepEqual(loadSave(), EMPTY);
});

test('첫 뽑기는 해적단마다 무료, 그다음은 뽑기권 1장', () => {
  const rng = seeded(1);
  let { save, mainId } = drawMain({ ...EMPTY, tickets: 1 }, 'flame', rng);
  assert.ok(mainsOf('flame').includes(mainId));
  assert.equal(save.tickets, 1);
  assert.deepEqual(save.freeUsed, ['flame']);
  assert.ok(ownsMain(save, mainId));
  assert.deepEqual(stored(), save, '결과를 바로 저장한다');
  ({ save, mainId } = drawMain(save, 'flame', rng));
  assert.ok(mainId);
  assert.equal(save.tickets, 0);
  const none = drawMain(save, 'flame', rng);
  assert.equal(none.mainId, null);
  assert.deepEqual(none.save, save);
  assert.ok(drawMain(save, 'deep', rng).mainId, '다른 해적단은 아직 무료다');
});

test('끝까지 뽑으면 중복 없이 모두 나오고, 그다음은 뽑기권이 줄지 않는다', () => {
  const rng = seeded(4);
  let save = { ...EMPTY, tickets: 50 };
  const got = [];
  for (let i = 0; i < mainsOf('flame').length; i++) {
    const r = drawMain(save, 'flame', rng);
    save = r.save;
    got.push(r.mainId);
  }
  assert.deepEqual([...got].sort(), mainsOf('flame').sort());
  const after = drawMain(save, 'flame', rng);
  assert.equal(after.mainId, null);
  assert.deepEqual(after.save, save);
});

test('이기면 뽑기권 1장. 모두 모았으면 그대로', () => {
  const save = addWin(loadSave());
  assert.equal(save.tickets, 1);
  assert.equal(loadSave().tickets, 1);
  const all = { ...EMPTY, owned: Object.keys(FACTIONS).flatMap(mainsOf) };
  assert.deepEqual(addWin(all), all);
  const coupon = { ...EMPTY, allCards: true };
  assert.deepEqual(addWin(coupon), coupon);
});

test('쿠폰은 모든 메인을 주고, 나중에 더한 메인도 포함한다', () => {
  const { save, ok } = redeem(loadSave(), ' vvvvvv ');
  assert.equal(ok, true);
  assert.ok(Object.keys(FACTIONS).flatMap(mainsOf).every((id) => ownsMain(save, id)));
  const later = def('t_later', { tier: 'main', faction: 'deep' });
  try { assert.ok(ownsMain(loadSave(), later)); } finally { delete CARDS[later]; }
  assert.equal(drawMain(save, 'flame', seeded(1)).mainId, null);
});

test('틀린 쿠폰은 저장을 바꾸지 않는다', () => {
  const before = loadSave();
  for (const code of ['VVVVVV', '', '   ', 'vvvvv', 'vvv vvv', null, undefined]) {
    assert.deepEqual(redeem(before, code), { save: before, ok: false });
  }
  assert.deepEqual(loadSave(), EMPTY);
});

test('수집 초기화는 덱과 드래프트를 남긴다', () => {
  let save = putDeck(loadSave(), deckOf('flame', { gull: 1 }));
  save = setDraft(save, startDraft('flame', seeded(1)));
  save = addWin(redeem(drawMain(save, 'flame', seeded(1)).save, 'vvvvvv').save);
  const after = resetCollection(save);
  assert.deepEqual(after, { ...EMPTY, decks: save.decks, draft: save.draft });
  assert.deepEqual(loadSave(), after);
});

test('덜 짠 덱도 저장하고, 같은 id면 덮어쓰고, 지울 수 있다', () => {
  const [a, b] = poolFor('flame');
  let save = putDeck(loadSave(), { ...deckOf('flame', { [a]: 2 }), main: null });
  save = putDeck(save, deckOf('flame', { [b]: 1 }));
  const [first, second] = save.decks;
  assert.ok(first.id && second.id && first.id !== second.id);
  assert.equal(first.main, null);
  save = putDeck(save, { ...first, name: '새 이름', cards: { [a]: 3 } });
  assert.equal(save.decks.length, 2);
  assert.deepEqual(save.decks[0], { ...first, name: '새 이름', cards: { [a]: 3 } });
  assert.deepEqual(loadSave(), save);
  save = removeDeck(save, first.id);
  assert.deepEqual(save.decks.map((d) => d.id), [second.id]);
  assert.deepEqual(loadSave(), save);
});

test('덱은 해적단마다 5개까지', () => {
  let save = loadSave();
  for (let i = 0; i < 5; i++) save = putDeck(save, deckOf('flame'));
  assert.equal(putDeck(save, deckOf('flame')), save);
  assert.equal(putDeck(save, { ...save.decks[2], name: '고침' }).decks[2].name, '고침');
  save = putDeck(save, deckOf('deep'));
  assert.equal(save.decks.length, 6);
  assert.equal(new Set(save.decks.map((d) => d.id)).size, 6);
});

test('저장한 뒤 원래 덱을 고쳐도 저장은 바뀌지 않는다', () => {
  const [a] = poolFor('flame');
  const deck = deckOf('flame', { [a]: 1 });
  const save = putDeck(loadSave(), deck);
  deck.cards[a] = 3;
  assert.equal(save.decks[0].cards[a], 1);
});

test('드래프트를 저장하고 이어서 할 수 있다', () => {
  const rng = seeded(2);
  let d = startDraft('deep', rng);
  for (let i = 0; i <= 29; i++) {
    const save = setDraft(loadSave(), d);
    assert.deepEqual(loadSave().draft, d);
    assert.deepEqual(save.draft, d);
    if (d.offer) d = pickDraft(d, d.offer[0], rng);
  }
  assert.equal(setDraft(loadSave(), null).draft, null);
  assert.equal(loadSave().draft, null);
});

test('깨진 값은 오류 없이 빈 값으로 채운다', () => {
  for (const bad of ['{깨짐', 'null', '[]', '3', '"글자"', '']) {
    put(bad);
    assert.deepEqual(loadSave(), EMPTY, bad);
  }
  put({ v: 1, tickets: 3 });
  assert.deepEqual(loadSave(), { ...EMPTY, tickets: 3 });
  put({ owned: 'x', allCards: 'yes', freeUsed: { a: 1 }, tickets: -2, decks: [null, 3, {}, { faction: '없음', cards: {} }], draft: 'x' });
  assert.deepEqual(loadSave(), EMPTY);
  put({ owned: ['없는메인', null, 't_main1', 't_main1', 'gull'], freeUsed: ['flame', '없음', 'flame'], tickets: 1.5 });
  assert.deepEqual(loadSave(), { ...EMPTY, owned: ['t_main1'], freeUsed: ['flame'] });
});

test('덱에서 없는 카드와 잘못된 장수만 빠진다', () => {
  const [a, b, c] = poolFor('flame');
  put({ decks: [{ id: 'd1', name: '옛 덱', faction: 'flame', main: '없는메인', cards: { [a]: 2, 없는카드: 3, [b]: 'x', [c]: 9, toString: 1 } }] });
  assert.deepEqual(loadSave().decks, [{ id: 'd1', name: '옛 덱', faction: 'flame', main: null, cards: { [a]: 2, [c]: 3 } }]);
  put({ decks: [{ id: 'd1', faction: 'flame', main: 't_main1' }, { id: 'd1', name: 5, faction: 'flame', cards: [] }] });
  const { decks } = loadSave();
  assert.deepEqual(decks.map((d) => d.cards), [{}, {}]);
  assert.notEqual(decks[0].id, decks[1].id);
  assert.ok(decks.every((d) => typeof d.name === 'string' && d.name));
});

test('이어서 할 수 없는 드래프트는 버린다', () => {
  const good = { faction: 'flame', main: 't_main1', cards: { gull: 1 }, offer: poolFor('flame').slice(0, 3) };
  put({ draft: good });
  assert.deepEqual(loadSave().draft, good);
  for (const bad of [
    { cards: { 없는카드: 1 } }, { cards: null }, { main: '없는메인' }, { faction: '없음' }, { cards: { gull: 4 } },
    { offer: ['없는카드'] }, { offer: [] }, { offer: null }, { offer: ['t_main2'] }, { main: null }, { offer: 'x' },
  ]) {
    put({ draft: { ...good, ...bad } });
    assert.equal(loadSave().draft, null, JSON.stringify(bad));
  }
});

test('localStorage가 막혀 있어도 그동안은 기억한다', () => {
  const boom = () => { throw new Error('막힘'); };
  const [a] = poolFor('flame');
  // 쓰기만 막힘(용량 초과): 옛 값을 읽어 오면 안 된다
  install({ setItem: boom });
  put({ tickets: 7 });
  let save = putDeck(loadSave(), deckOf('flame', { [a]: 1 }));
  assert.equal(loadSave().decks.length, 1);
  assert.deepEqual(loadSave(), save);
  // 읽기와 쓰기 모두 막힘
  install({ getItem: boom, setItem: boom });
  save = putDeck(loadSave(), deckOf('deep'));
  assert.deepEqual(loadSave(), save);
  // localStorage 자체가 없음
  delete globalThis.localStorage;
  assert.deepEqual(addWin(loadSave()).tickets, save.tickets + 1);
  // 다시 쓸 수 있게 되면 저장소에 남는다
  install();
  const back = addWin(loadSave());
  assert.deepEqual(stored(), back);
});
