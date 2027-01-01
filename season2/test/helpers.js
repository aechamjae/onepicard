// 규칙 테스트용 도구. 진짜 카드가 바뀌어도 깨지지 않게 시험용 카드를 CARDS에 등록해 쓴다.
import { CARDS } from '../src/cards.js';
import { ATTRS } from '../src/attrs.js';
import { createGame, applyAction, makeCrew } from '../src/engine.js';

// t_fire … t_steel: 1비용 2/10 선원, z_fire … z_steel: 0비용 적 선원 1 피해 전술
for (const attr of Object.keys(ATTRS)) {
  CARDS[`t_${attr}`] = { name: `시험 ${attr}`, type: 'crew', cost: 1, atk: 2, hp: 10, art: '🧪', text: '', attr, tier: 'token', faction: null };
  CARDS[`z_${attr}`] = {
    name: `시험 전술 ${attr}`, type: 'tactic', cost: 0, art: '🧪', text: '', attr, tier: 'token', faction: null,
    target: 'foeCrew', effect: (g, t) => g.damageCrew(t, 1),
  };
}

// 시험용 카드를 하나 더 등록한다. 이름을 돌려준다.
export function def(id, d) {
  CARDS[id] = { name: id, type: 'crew', cost: 0, atk: 2, hp: 10, art: '🧪', text: '', attr: 'fire', tier: 'token', faction: null, ...d };
  return id;
}

// 정해진 값이 나오는 난수(mulberry32).
export function seeded(seed = 1) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 두 갑판을 정해 놓은 판. 바람 10, 손패는 비어 있고 내 선원은 모두 공격할 수 있다. 0번이 나이고 내 차례다.
export function board(mine, theirs) {
  const deck = { faction: 'flame', main: 't_fire', cards: { t_grass: 29 } };
  const s = createGame({ decks: [deck, deck], rng: seeded(7) });
  s.players.forEach((p, i) => {
    p.hand = [];
    p.maxWind = p.wind = 10;
    p.board = (i ? theirs : mine).map((id) => Object.assign(makeCrew(id), { mark: null })); // 등장할 때의 표식은 지우고, 필요한 표식은 테스트가 직접 묻힌다
  });
  for (const c of s.players[0].board) c.canAttack = true;
  return { s, me: s.players[0].board, foe: s.players[1].board };
}

export const attack = (s, a, d) => applyAction(s, { type: 'attack', attacker: a.uid, target: d.uid ?? d });
export const end = (s) => applyAction(s, { type: 'end' });

// 손패에 넣고 바로 낸다. 낸 선원은 갑판의 마지막 자리에 있다.
export function play(s, defId, target) {
  const p = s.players[s.current];
  p.hand.push({ uid: makeCrew(CARDS[defId].type === 'crew' ? defId : 't_fire').uid, defId });
  return applyAction(s, { type: 'play', handIndex: p.hand.length - 1, target: target?.uid ?? target });
}
