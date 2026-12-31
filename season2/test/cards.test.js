// 카드 데이터가 설계의 숫자와 규칙을 지키는지, 카드 글의 숫자와 실제 효과가 같은지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, FACTIONS, KEYWORDS } from '../src/cards.js';
import { ATTRS } from '../src/attrs.js';
import { SYNERGIES } from '../src/synergies.js';
import { RECOMMENDED } from '../src/decks.js';
import { mainsOf, poolFor, validateDeck } from '../src/deck.js';
import { score } from '../tools/cost-check.js';
import { board, play, def } from './helpers.js';

// 메인 30종이 승인되어 카드에 들어갈 때까지는 실패해도 되는 '남은 일' 목록이다. 다 채우면 false로 바꾼다.
const WAITING = '메인·고유 카드가 확정되면 채운다';

const FACTION_ATTRS = {
  flame: ['fire', 'grass'], deep: ['water', 'ice', 'bolt'], frost: ['ice', 'water', 'steel'],
  alchemy: ['bolt', 'steel', 'fire'], monkey: ['grass', 'bolt'], clock: ['steel', 'bolt'],
};
const real = Object.keys(CARDS).filter((id) => !/^[tz]_/.test(id) && id !== 'coin');
const tier = (t) => real.filter((id) => CARDS[id].tier === t);
const commons = tier('common');

test('공용 60종: 속성마다 10종, 선원 40 · 전술 20, 비용이 고르다', () => {
  assert.equal(commons.length, 60);
  assert.equal(commons.filter((id) => CARDS[id].type === 'crew').length, 40);
  for (const a of Object.keys(ATTRS)) {
    const list = commons.filter((id) => CARDS[id].attr === a).map((id) => CARDS[id].cost);
    assert.equal(list.length, 10, a);
    for (const c of [1, 2, 3]) assert.ok(list.filter((x) => x === c).length >= 2, `${a} ${c}비용`);
    assert.ok(list.some((x) => x >= 5), `${a} 5비용 이상`);
  }
});

test('모든 카드에 필요한 값이 있고, 이름이 겹치지 않고, 키워드가 실제로 있다', () => {
  const names = new Set();
  for (const id of real) {
    const d = CARDS[id];
    assert.ok(d.attr in ATTRS && d.tier && d.name && d.art, id);
    assert.ok(!names.has(d.name), `이름 겹침: ${d.name}`);
    names.add(d.name);
    for (const k of d.keywords || []) assert.ok(k in KEYWORDS && k !== 'spore', `${id} ${k}`);
    if (d.type === 'tactic') assert.ok(d.effect && d.ai, `${id} effect·ai`);
    if (d.tier === 'common') assert.ok(!d.faction, id);
  }
});

test('메인과 고유는 해적단마다 5종이고 해적단 속성 안에 있다', { todo: WAITING }, () => {
  for (const [f, attrs] of Object.entries(FACTION_ATTRS)) {
    const mains = mainsOf(f);
    assert.equal(mains.length, 5, f);
    assert.equal(tier('unique').filter((id) => CARDS[id].faction === f).length, 5, f);
    for (const id of real.filter((id) => CARDS[id].faction === f)) assert.ok(attrs.includes(CARDS[id].attr), id);
    assert.ok(mains.every((id) => CARDS[id].type === 'crew'));
    for (const a of attrs) assert.ok(mains.some((id) => CARDS[id].attr === a), `${f} ${a}`);
    assert.ok(mains.filter((id) => CARDS[id].attr === attrs[0]).length >= 2, `${f} 대표 속성`);
  }
});

const isCommon = (id) => CARDS[id]?.tier === 'common';
const commonPairs = SYNERGIES.filter((x) => isCommon(x.a) && isCommon(x.b));

test('공용끼리 시너지 10쌍: 모두 선원이고 서로 다른 속성이 6쌍 이상', () => {
  assert.equal(commonPairs.length, 10);
  assert.ok(commonPairs.filter((x) => CARDS[x.a].attr !== CARDS[x.b].attr).length >= 6);
  assert.equal(new Set(SYNERGIES.map((x) => x.id)).size, SYNERGIES.length);
  assert.equal(new Set(SYNERGIES.map((x) => x.name)).size, SYNERGIES.length);
  for (const x of SYNERGIES) {
    assert.notEqual(x.a, x.b);
    for (const id of [x.a, x.b]) assert.equal(CARDS[id]?.type, 'crew', `${x.id} ${id}`);
    assert.ok(x.name && x.text && typeof x.effect === 'function', x.id);
  }
});

test('메인마다 시너지 짝이 하나씩 있고, 해적단 안에서 겹치지 않는다', { todo: WAITING }, () => {
  const pairs = SYNERGIES.filter((x) => !commonPairs.includes(x));
  assert.deepEqual(pairs.map((x) => x.a).sort(), tier('main').sort());
  assert.equal(pairs.length, 30);
  for (const x of pairs) assert.ok(poolFor(CARDS[x.a].faction).includes(x.b), x.id);
  for (const f of Object.keys(FACTIONS)) assert.equal(new Set(pairs.filter((x) => CARDS[x.a].faction === f).map((x) => x.b)).size, 5, f);
});

test('추천 덱: 메인마다 하나, 규칙 통과, 비용 2 이하 8장 이상, 짝 2장 이상', { todo: WAITING }, () => {
  assert.equal(tier('main').length, 30);
  assert.deepEqual(Object.keys(RECOMMENDED).sort(), tier('main').sort());
  for (const [main, { cards }] of Object.entries(RECOMMENDED)) {
    assert.deepEqual(validateDeck({ faction: CARDS[main].faction, main, cards }), [], main);
    assert.ok(Object.entries(cards).reduce((n, [id, k]) => n + (CARDS[id].cost <= 2 ? k : 0), 0) >= 8, `${main} 싼 카드`);
    assert.ok((cards[SYNERGIES.find((x) => x.a === main)?.b] ?? 0) >= 2, `${main} 짝`);
  }
});

const inRange = (ids, lo, hi) => {
  const out = ids.map((id) => [CARDS[id].name, score(id)]).filter(([, n]) => !(n >= lo && n <= hi));
  assert.deepEqual(out, []);
};
test('공용 카드의 비용 점수는 −1 ~ +1', () => inRange(commons, -1, 1));
test('고유 −1 ~ +1, 메인 0 ~ +2', { todo: WAITING }, () => { inRange(tier('unique'), -1, 1); inRange(tier('main'), 0, 2); });

test('모든 카드를 빈 판, 적 1명, 가득 찬 판에서 내도 오류가 나지 않는다', () => {
  const full = Array(5).fill('t_fire');
  for (const id of real) for (const [mine, theirs] of [[[], []], [[], ['t_fire']], [full.slice(1), full], [full, full]]) {
    const { s, me, foe } = board(mine, theirs);
    const t = { foeCrew: foe[0], allyCrew: me[0] }[CARDS[id].target];
    assert.doesNotThrow(() => play(s, id, t), id);
  }
});

test('시너지 효과는 어떤 판에서도 오류가 나지 않는다', () => {
  // 엔진이 시너지를 부르는 것과 같은 도구로 부르려고, 효과를 시험용 전술로 감싼다.
  for (const x of SYNERGIES) for (const n of [0, 1, 5]) {
    const { s, me } = board([x.a, x.b, 't_fire', 't_fire', 't_fire'], Array(n).fill('t_fire'));
    def('t_syn', { type: 'tactic', effect: (g) => x.effect(g, me[0], me[1]) });
    assert.doesNotThrow(() => play(s, 't_syn'), x.id);
  }
});

// ── 카드 글의 숫자와 실제 효과 ──
// 적 셋(2/10)과 아군 둘(2/10)이 있는 판에 카드를 내고, 달라진 값을 모두 모은다. 적지 않은 값은 0이어야 한다.
function effectOf(id, setup = () => {}) {
  const { s, me: mine, foe: theirs } = board(['t_steel', 't_steel'], ['t_fire', 't_fire', 't_fire']);
  const [me, foe] = [[...mine], [...theirs]]; // 갑판 배열은 카드를 내면 바뀌므로 처음 있던 선원만 따로 둔다
  s.players[0].hull = 10;
  setup(me, foe, s);
  const p = s.players[0];
  const q = s.players[1];
  const b = { me: me.map((c) => ({ ...c })), foe: foe.map((c) => ({ ...c })), deck: p.deck.length, hull: p.hull, foeHull: q.hull, treasure: p.treasure, n: p.board.length };
  const d = CARDS[id];
  assert.equal(play(s, id, { foeCrew: foe[0], allyCrew: me[0] }[d.target]), null, id);
  const sum = (list, f) => list.reduce((n, c, i) => n + f(c, i), 0);
  return {
    dmg: foe.map((c, i) => b.foe[i].hp - c.hp).sort((x, y) => y - x).join(),
    burn: sum(foe, (c, i) => +c.burning - +b.foe[i].burning),
    freeze: sum(foe, (c, i) => +c.frozen - +b.foe[i].frozen),
    atk: me.map((c, i) => c.atk - b.me[i].atk).join(),
    hp: me.map((c, i) => c.hp - b.me[i].hp).join(),
    shield: sum(me, (c) => +c.shield),
    draw: b.deck - p.deck.length,
    heal: p.hull - b.hull,
    foeShip: b.foeHull - q.hull,
    treasure: p.treasure - b.treasure,
    joined: p.board.length - b.n - (d.type === 'crew' ? 1 : 0),
  };
}
const NONE = { dmg: '0,0,0', burn: 0, freeze: 0, atk: '0,0', hp: '0,0', shield: 0, draw: 0, heal: 0, foeShip: 0, treasure: 0, joined: 0 };
const burnTwo = (me, foe) => { foe[0].burning = foe[1].burning = true; };
const EXPECT = {
  firebomb: { dmg: '1,0,0', burn: 1 },
  cannon: { dmg: '3,0,0' },
  skewer: [{ dmg: '1,1,0' }, burnTwo],
  volcano: [{ dmg: '4,4,0' }, burnTwo],
  grill: { burn: 1 },
  hotpot: { dmg: '1,1,1', burn: 3 },
  fireship: { dmg: '3,0,0' },
  gull: { dmg: '1,0,0' },
  barrel: { dmg: '1,0,0', draw: 1 },
  anchor: { freeze: 1, draw: 1 },
  laundry: { dmg: '1,1,0' },
  tide: { heal: 4 },
  tsunami: { dmg: '3,3,3' },
  icicle: { dmg: '1,0,0' },
  icetrap: { dmg: '1,0,0', freeze: 1 },
  icefisher: { draw: 1 },
  blizzard: { dmg: '1,1,1', freeze: 3 },
  lookout: { draw: 1 },
  boltarrow: { dmg: '2,2,0' },
  map: { draw: 2, heal: 2 },
  overclock: { atk: '3,0' },
  thunderdrum: { dmg: '1,0,0' },
  stormship: { dmg: '1,1,1' },
  bananapeel: { freeze: 1 },
  herbalist: { heal: 2 },
  drum: { atk: '1,1', hp: '1,1' },
  vine: { dmg: '1,0,0' },
  feast: { hp: '2,2', heal: 3 },
  orangutan: { joined: 1, hp: '1,1' },
  amulet: { shield: 1, draw: 1 },
  oil: { atk: '1,0', draw: 1 },
  supply: { heal: 3, draw: 1 },
  volley: { dmg: '2,2,2' },
};
test('공용 카드의 효과가 카드 글의 숫자와 같다', () => {
  for (const [id, e] of Object.entries(EXPECT)) {
    const [want, setup] = Array.isArray(e) ? e : [e];
    assert.deepEqual(effectOf(id, setup), { ...NONE, ...want }, CARDS[id]?.name ?? id);
  }
});
test('효과가 있는 공용 카드는 모두 숫자를 확인한다', () => {
  const has = commons.filter((id) => ['onPlay', 'effect', 'onDeath', 'onTurnEnd', 'onAllyDeath'].some((k) => CARDS[id][k]));
  assert.deepEqual(has.filter((id) => !EXPECT[id]), []);
  for (const id of commons.filter((id) => !has.includes(id))) assert.equal(CARDS[id].text, '', id);
});
test('고드름 투척은 얼어붙은 적에게 3 피해', () => {
  const freeze = (me, foe) => { foe[0].frozen = true; };
  assert.deepEqual(effectOf('icicle', freeze), { ...NONE, dmg: '3,0,0' });
});
test('과부하를 받은 선원은 바로 공격할 수 있다', () => {
  const { s, me } = board(['t_steel'], []);
  me[0].canAttack = false;
  assert.equal(play(s, 'overclock', me[0]), null);
  assert.equal(me[0].canAttack, true);
});
