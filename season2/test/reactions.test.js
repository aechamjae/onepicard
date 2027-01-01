import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTIONS } from '../src/cards.js';
import { REACTIONS } from '../src/attrs.js';
import { reactionOf, hasKeyword, legalAttackTargets, applyAction, makeCrew, RULES } from '../src/engine.js';
import { board, attack, play, end, def } from './helpers.js';

const reactions = (s) => s.events.filter((e) => e.type === 'reaction').map((e) => e.id);
const hps = (list) => list.map((c) => c.hp);

// 표식이 있는 적 하나를 정해진 속성으로 때린 직후.
function react(mark, attr, over = {}, theirs = ['t_grass']) {
  const { s, me, foe } = board([`t_${attr}`, 't_steel'], theirs);
  Object.assign(foe[0], { mark }, over);
  assert.equal(attack(s, me[0], foe[0]), null);
  return { s, me, d: foe[0], foe };
}

// ── 표 ──

test('reactionOf는 표에 있는 방향만 돌려준다', () => {
  for (const [id, r] of Object.entries(REACTIONS)) {
    assert.equal(reactionOf(r.mark, r.attr), id);
    assert.equal(reactionOf(r.attr, r.mark), null);
  }
  assert.equal(reactionOf(null, 'fire'), null);
  assert.equal(reactionOf('fire', null), null);
  assert.equal(reactionOf('fire', 'fire'), null);
});

for (const [id, r] of Object.entries(REACTIONS)) {
  test(`${r.name}: 바른 순서로 치면 터진다`, () => {
    const { s, me, foe } = board([`t_${r.mark}`, `t_${r.attr}`], ['t_grass']);
    attack(s, me[0], foe[0]);
    assert.equal(foe[0].mark, r.mark);
    assert.deepEqual(s.events, [{ type: 'mark', uid: foe[0].uid, attr: r.mark }]);
    attack(s, me[1], foe[0]);
    assert.deepEqual(reactions(s), [id]);
    assert.equal(s.events.find((e) => e.type === 'reaction').uid, foe[0].uid);
  });
  test(`${r.name}: 반대 순서로는 터지지 않는다`, () => {
    const { s, me, foe } = board([`t_${r.attr}`, `t_${r.mark}`], ['t_grass']);
    attack(s, me[0], foe[0]);
    assert.deepEqual(reactions(s), []);
    attack(s, me[1], foe[0]);
    assert.deepEqual(reactions(s), []);
    assert.equal(foe[0].mark, r.mark);
  });
}

// ── 반응별 효과 ──

test('증기: 이번 턴에는 누가 때려도 반격하지 못하고, 불이 꺼진다', () => {
  const { s, me, d } = react('fire', 'water', { burning: true });
  assert.equal(d.burning, false);
  assert.equal(d.mark, null);
  assert.equal(me[0].hp, 10);
  attack(s, me[1], d);
  assert.equal(me[1].hp, 10);
  end(s); end(s);
  attack(s, me[0], d);
  assert.equal(me[0].hp, 8, '다음 턴에는 다시 반격한다');
});

test('증기: 가시도 막는다', () => {
  const { me } = react('fire', 'water', {}, [def('t_thorns', { keywords: ['thorns'] })]);
  assert.equal(me[0].hp, 10);
});

test('융해: 공격 피해 +2, 얼음은 녹는다', () => {
  const { d } = react('ice', 'fire', { frozen: true, frozenBy: 'ice' });
  assert.equal(d.hp, 6);
  assert.equal(d.frozen, false);
  assert.equal(d.mark, null);
});

test('융해: 닻에 묶인 것은 풀지 못한다', () => {
  const { d } = react('ice', 'fire', { frozen: true, frozenBy: 'anchor' });
  assert.equal(d.frozen, true);
});

test('융해: 전술 피해에도 +2, 피해가 없는 효과면 2 피해', () => {
  const { s, foe } = board([], ['t_grass', 't_grass']);
  foe[0].mark = foe[1].mark = 'ice';
  play(s, 'z_fire', foe[0]);
  assert.equal(foe[0].hp, 7);
  play(s, def('z_bind', { type: 'tactic', attr: 'fire', target: 'foeCrew', effect: (g, t) => g.freeze(t, 'anchor') }), foe[1]);
  assert.equal(foe[1].hp, 8);
  assert.equal(foe[1].frozenBy, 'anchor');
  assert.equal(foe[1].frozen, true, '원래 효과는 녹은 뒤에 들어간다');
});

test('융해로 쓰러질 적의 공격력과 체력을 뒤바꿔도 오류가 없다', () => {
  const { s, foe } = board([], ['t_grass']);
  Object.assign(foe[0], { mark: 'ice', hp: 2 });
  play(s, def('z_swap', { type: 'tactic', attr: 'fire', target: 'foeCrew', effect: (g, t) => g.swapStats(t) }), foe[0]);
  assert.equal(s.players[1].board.length, 0);
});

test('연소: 불이 붙고 표식은 불이 된다', () => {
  const { s, d } = react('grass', 'fire');
  assert.equal(d.burning, true);
  assert.equal(d.mark, 'fire');
  end(s);
  assert.equal(d.hp, 10 - 2 - RULES.burnDamage);
});

test('물 다음 번개: 양옆 1 피해, 표식 소모', () => {
  const { s, me, foe } = board(['t_water', 't_bolt'], ['t_grass', 't_grass', 't_grass']);
  attack(s, me[0], foe[1]);
  assert.equal(foe[1].mark, 'water');
  attack(s, me[1], foe[1]);
  assert.equal(foe[1].mark, null);
  assert.deepEqual(hps(foe), [9, 6, 9]);
  const e = s.events.find((e) => e.type === 'reaction');
  assert.equal(e.id, 'shock');
  assert.deepEqual(e.hits, [foe[0].uid, foe[2].uid]);
  assert.deepEqual(foe.map((c) => c.mark), [null, null, null], '반응 피해로는 속성이 닿지 않는다');
});

test('빙결: 얼고 표식은 얼음이 되며, 이어서 강철이 닿으면 파쇄', () => {
  const { s, me, d } = react('water', 'ice', { shield: false });
  assert.equal(d.frozen, true);
  assert.equal(d.frozenBy, 'ice');
  assert.equal(d.mark, 'ice');
  attack(s, me[1], d);
  assert.deepEqual(reactions(s), ['shatter']);
  assert.equal(d.frozen, true, '파쇄 뒤에도 얼어 있다');
  assert.equal(d.mark, null);
});

test('벼락: 다른 적 하나에게 2 피해, 다른 적이 없으면 아무 일도 없다', () => {
  const two = react('grass', 'bolt', {}, ['t_grass', 't_grass']);
  assert.deepEqual(hps(two.foe), [8, 8]);
  assert.deepEqual(two.s.events.find((e) => e.type === 'reaction').hits, [two.foe[1].uid]);
  const one = react('grass', 'bolt');
  assert.equal(one.d.hp, 8);
  assert.deepEqual(one.s.events.find((e) => e.type === 'reaction').hits, []);
});

test('방전: 공격력 -1이 이번 반격부터 줄고 0 밑으로는 안 내려간다', () => {
  const { me, d } = react('steel', 'bolt');
  assert.equal(d.atk, 1);
  assert.equal(me[0].hp, 9);
  assert.equal(react('steel', 'bolt', { atk: 0 }).d.atk, 0);
});

test('파쇄는 이번 공격을 막을 보호막을 먼저 없앤다', () => {
  const { s, me, foe } = board(['t_steel'], ['t_grass']);
  Object.assign(foe[0], { mark: 'ice', shield: true });
  attack(s, me[0], foe[0]);
  assert.equal(foe[0].hp, 8);
});

test('파쇄: 수호를 잃고, 다시 얻을 수 있다', () => {
  const { s, me, d } = react('ice', 'steel', {}, [def('t_guard', { keywords: ['guard'] }), 't_grass']);
  assert.equal(hasKeyword(d, 'guard'), false);
  assert.ok(legalAttackTargets(s, 0, me[1]).includes('ship'));
  s.current = 1;
  play(s, def('z_grant', { type: 'tactic', target: 'allyCrew', effect: (g, t) => g.grant(t, 'guard') }), d);
  assert.equal(hasKeyword(d, 'guard'), true);
});

test('수확: 터뜨린 쪽 선체 2 회복, 최대를 넘지 않는다', () => {
  for (const [hull, want] of [[10, 12], [19, 20], [20, 20]]) {
    const { s, me, foe } = board(['t_steel'], ['t_grass']);
    foe[0].mark = 'grass';
    s.players[0].hull = hull;
    attack(s, me[0], foe[0]);
    assert.equal(s.players[0].hull, want);
  }
});

// ── 표식 ──

test('번개는 표식을 남기지도 지우지도 않는다', () => {
  const { s, me, foe } = board(['t_fire', 't_bolt'], ['t_grass']);
  attack(s, me[0], foe[0]); attack(s, me[1], foe[0]);
  assert.equal(foe[0].mark, 'fire');
  assert.deepEqual(s.events, []);
});

test('반응이 없으면 새 표식이 덮고, 붙은 불과 얼음은 그대로다', () => {
  const { d } = react('fire', 'grass', { burning: true, frozen: true, frozenBy: 'ice' });
  assert.equal(d.mark, 'grass');
  assert.equal(d.burning, true);
  assert.equal(d.frozen, true);
});

test('반격으로는 속성이 닿지 않는다', () => {
  const { s, me, foe } = board(['t_fire'], ['t_water']);
  me[0].mark = 'fire';
  attack(s, me[0], foe[0]);
  assert.equal(me[0].mark, 'fire');
  assert.deepEqual(reactions(s), []);
});

test('배 공격은 아무 표식도 남기지 않는다', () => {
  const { s, me, foe } = board(['t_fire'], ['t_water']);
  assert.equal(attack(s, me[0], 'ship'), null);
  assert.equal(foe[0].mark, null);
  assert.deepEqual(s.events, []);
});

test('뻗기의 옆 피해로는 닿지 않는다', () => {
  const { s, me, foe } = board([def('t_reach', { attr: 'bolt', keywords: ['reach'] })], ['t_grass', 't_grass']);
  foe[1].mark = 'water';
  attack(s, me[0], foe[0]);
  assert.equal(foe[1].hp, 9);
  assert.equal(foe[1].mark, 'water');
});

// 리더 스킬 시험용 해적단
const useSkill = (s, effect, target) => {
  FACTIONS.t_faction = { name: '시험', emblem: '🧪', desc: '', skill: { name: '시험', art: '🧪', cost: 0, target: 'foeCrew', text: '', effect } };
  s.players[0].factionId = 't_faction';
  try { return applyAction(s, { type: 'skill', target: target.uid }); } finally { delete FACTIONS.t_faction; }
};

test('리더 스킬: 피해는 닿지 않고, 불과 얼음은 표식만 남긴다', () => {
  const { s, foe } = board([], ['t_grass']);
  foe[0].mark = 'grass';
  assert.equal(useSkill(s, (g, t) => { g.damageCrew(t, 1); g.burn(t); }, foe[0]), null);
  assert.equal(foe[0].hp, 9);
  assert.equal(foe[0].mark, 'fire');
  assert.equal(foe[0].burning, true);
  assert.deepEqual(reactions(s), []);
  s.players[0].skillUsed = false;
  useSkill(s, (g, t) => g.freeze(t), foe[0]);
  assert.equal(foe[0].mark, 'ice');
  assert.deepEqual(reactions(s), []);
});

test('한 카드의 효과가 같은 적을 두 번 때려도 한 번만 닿는다', () => {
  const { s, foe } = board([], ['t_grass']);
  play(s, def('z_twice', { type: 'tactic', attr: 'fire', target: 'foeCrew', effect: (g, t) => { g.damageCrew(t, 1); foe[0].mark = 'ice'; g.damageCrew(t, 1); } }), foe[0]);
  assert.deepEqual(reactions(s), []);
  assert.equal(foe[0].hp, 8);
});

test('같은 카드를 다시 내면 다시 닿고, 연타는 공격마다 닿는다', () => {
  const { s, me, foe } = board([def('t_double', { attr: 'fire', keywords: ['double'] })], ['t_grass']);
  play(s, 'z_water', foe[0]); play(s, 'z_ice', foe[0]);
  assert.deepEqual(reactions(s), ['freeze']);
  attack(s, me[0], foe[0]);
  assert.deepEqual(reactions(s), ['melt']);
  foe[0].mark = 'grass';
  attack(s, me[0], foe[0]);
  assert.deepEqual(reactions(s), ['blaze']);
});

test('모두에게 주는 피해는 적마다 한 번 닿고, 아군에는 닿지 않는다', () => {
  for (const fn of ['damageAllFoes', 'damageAll', 'damageOthers']) {
    const { s, me, foe } = board(['t_grass'], ['t_grass', 't_grass']);
    foe[0].mark = 'ice'; me[0].mark = 'ice';
    play(s, def('z_all', { type: 'tactic', attr: 'fire', effect: (g) => (fn === 'damageOthers' ? g[fn](-1, 1) : g[fn](1)) }));
    assert.deepEqual(hps(foe), [7, 9], fn);
    assert.deepEqual(foe.map((c) => c.mark), [null, 'fire'], fn);
    assert.equal(me[0].mark, 'ice', fn);
    assert.equal(me[0].hp, fn === 'damageAllFoes' ? 10 : 9, fn);
  }
});

test('모두에게 불·얼음을 거는 효과도 적마다 닿는다', () => {
  const { s, foe } = board([], ['t_grass', 't_grass']);
  foe[0].mark = 'ice';
  play(s, def('z_burnall', { type: 'tactic', attr: 'fire', effect: (g) => g.burnAllFoes() }));
  assert.deepEqual(reactions(s), ['melt']);
  assert.deepEqual(hps(foe), [8, 10]);
  assert.deepEqual(foe.map((c) => c.mark), ['fire', 'fire']);
  foe[0].mark = 'water';
  play(s, def('z_iceall', { type: 'tactic', attr: 'ice', effect: (g) => g.freezeAllFoes() }));
  assert.deepEqual(reactions(s), ['freeze']);
  assert.deepEqual(foe.map((c) => [c.mark, c.frozen]), [['ice', true], ['ice', true]]);
});

test('보호막에 막혀 피해가 0이어도 표식은 생긴다', () => {
  const { s, me, foe } = board(['t_fire'], ['t_grass']);
  foe[0].shield = true;
  attack(s, me[0], foe[0]);
  assert.equal(foe[0].hp, 10);
  assert.equal(foe[0].mark, 'fire');
});

test('닻으로 묶으면 표식은 카드의 속성이고 얼음이 되지 않는다', () => {
  const { s, foe } = board([], ['t_grass']);
  play(s, def('z_anchor', { type: 'tactic', attr: 'steel', target: 'foeCrew', effect: (g, t) => g.freeze(t, 'anchor') }), foe[0]);
  assert.equal(foe[0].frozen, true);
  assert.equal(foe[0].mark, 'steel');
});

test('공격력을 깎는 효과도 닿고, 아군 강화는 닿지 않는다', () => {
  const { s, me, foe } = board(['t_grass'], ['t_grass']);
  const weaken = def('z_weaken', { type: 'tactic', attr: 'water', target: 'foeCrew', effect: (g, t) => { g.buff(t, -1, 0); g.buff(g.me.board[0].uid, 1, 1); } });
  play(s, weaken, foe[0]);
  assert.equal(foe[0].mark, 'water');
  assert.equal(me[0].mark, null);
  assert.equal(me[0].atk, 3);
});

test('화염과 냉기 키워드로 붙은 불과 얼음도 표식이 된다', () => {
  for (const [kw, mark] of [['scorch', 'fire'], ['chill', 'ice']]) {
    const { s, me, foe } = board([def('t_kw', { attr: 'steel', keywords: [kw] })], ['t_grass']);
    attack(s, me[0], foe[0]);
    assert.equal(foe[0].mark, mark);
  }
});

test('등장·유언·턴 끝 효과는 그 카드의 속성으로 닿는다', () => {
  const hit = (g) => { const t = g.foe.board[0]; if (t) g.damageCrew(t.uid, 1); };
  const { s, foe } = board([], ['t_grass']);
  play(s, def('t_enter', { attr: 'water', onPlay: hit }));
  assert.equal(foe[0].mark, 'water');
  play(s, def('t_tail', { attr: 'steel', onTurnEnd: hit }));
  end(s);
  assert.equal(foe[0].mark, 'steel');
  // 상대가 내 유언 선원을 쓰러뜨리면, 상대 턴이라도 상대 선원에게 닿는다.
  play(s, 't_fire');
  const last = def('t_last', { attr: 'ice', hp: 1, onDeath: hit });
  play(s, last); // 상대가 낸 유언 선원
  const victim = s.players[1].board.at(-1);
  end(s);
  const mine = s.players[0].board[0];
  mine.canAttack = true;
  attack(s, mine, victim);
  assert.equal(s.players[0].board[0].mark, 'ice');
});

test('등가교환으로 버린 재료는 재료 카드의 속성으로 닿는다', () => {
  const { s, foe } = board([], ['t_grass']);
  const mat = def('z_mat', { type: 'tactic', attr: 'steel', keywords: ['material'], effect: () => {}, onDiscard: (g) => g.damageCrew(foe[0].uid, 1) });
  s.players[0].hand.push({ uid: 999999, defId: mat });
  play(s, def('z_exchange', { type: 'tactic', attr: 'fire', effect: (g) => g.exchange() }));
  assert.equal(foe[0].mark, 'steel');
});

test('망령으로 되살아나면 표식이 남고, 거인화하면 새 몸의 속성으로 바뀐다', () => {
  def('t_titan2', { attr: 'ice' });
  const { s, me, foe } = board(['t_fire', 't_fire'], [def('t_ghost', { hp: 1, keywords: ['ghost'] }), def('t_titan', { hp: 1, keywords: ['titan'], titan: 't_titan2' })]);
  attack(s, me[0], foe[0]); attack(s, me[1], foe[1]);
  const [g, t] = s.players[1].board;
  assert.equal(g.hp, 1);
  assert.equal(g.mark, 'fire');
  assert.equal(t.defId, 't_titan2');
  assert.equal(t.mark, 'ice');
});

test('선원은 자기 속성을 묻힌 채 나온다. 번개와 속성 없는 선원은 묻히지 않는다', () => {
  for (const attr of ['fire', 'water', 'ice', 'grass', 'steel', 'bolt']) {
    const { s } = board([], []);
    play(s, `t_${attr}`);
    assert.equal(s.players[0].board[0].mark, attr === 'bolt' ? null : attr);
  }
  const { s } = board([], []);
  play(s, def('t_none', { attr: undefined }));
  assert.equal(s.players[0].board[0].mark, null);
});

test('카드로 부른 선원도 자기 속성을 묻힌 채 나오고, 첫 공격에 바로 반응이 터진다', () => {
  const { s, me } = board(['t_water'], []);
  play(s, def('t_call', { attr: 'bolt', onPlay: (g) => g.summon('t_fire', 1) }));
  assert.equal(s.players[0].board.find((c) => c.defId === 't_fire').mark, 'fire');
  s.players[1].board = [makeCrew('t_fire')];
  attack(s, me[0], s.players[1].board[0]);
  assert.deepEqual(reactions(s), ['steam']);
});

test('상태이상을 없애면 표식도 사라진다', () => {
  const { s, me } = board(['t_fire'], []);
  me[0].mark = 'water';
  play(s, def('z_cleanse', { type: 'tactic', target: 'allyCrew', effect: (g, t) => g.cleanse(t) }), me[0]);
  assert.equal(me[0].mark, null);
});

// ── 쓰러짐 ──

test('감전으로 옆의 유언 선원과 맞은 선원이 함께 쓰러져도 유언은 한 번씩', () => {
  let died = 0;
  const last = def('t_will', { hp: 1, onDeath: (g) => { died++; g.damageAllFoes(1); } });
  const { s, me, foe } = board(['t_bolt'], [last, last, last]);
  foe[1].mark = 'water';
  assert.equal(attack(s, me[0], foe[1]), null);
  assert.equal(died, 3);
  assert.equal(s.players[1].board.length, 0);
});

test('모두에게 번개: 쓰러진 선원을 치우기 전 자리로 양옆을 정한다', () => {
  const { s, foe } = board([], ['t_grass', 't_grass', 't_grass']);
  foe[1].mark = 'water'; foe[1].hp = 1;
  play(s, def('z_storm', { type: 'tactic', attr: 'bolt', effect: (g) => g.damageAllFoes(1) }));
  assert.deepEqual(hps(foe), [8, 0, 8]);
  assert.equal(s.players[1].board.length, 2);
});

test('events는 행동마다 비운다', () => {
  const { s, me, foe } = board(['t_fire'], ['t_grass']);
  attack(s, me[0], foe[0]);
  assert.equal(s.events.length, 1);
  end(s);
  assert.deepEqual(s.events, []);
});


test('카드 효과는 갑판에서 표식을 읽을 수 있고, 읽은 뒤에 닿는다', () => {
  const seen = [];
  const { s, me, foe } = board(['t_grass'], ['t_grass', 't_grass']);
  me[0].mark = 'fire';
  foe[0].mark = 'water';
  play(s, def('z_read', { type: 'tactic', attr: 'bolt', effect: (g) => {
    seen.push(g.me.board[0].mark, ...g.foe.board.map((c) => c.mark));
    g.foe.board.filter((c) => c.mark === 'water').forEach((c) => g.damageCrew(c.uid, 1));
    seen.push(g.foe.board[0].mark);
  } }));
  assert.deepEqual(seen, ['fire', 'water', null, null]);
  assert.deepEqual(reactions(s), ['shock']);
});
