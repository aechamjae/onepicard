import test from 'node:test';
import assert from 'node:assert/strict';
import { SYNERGIES } from '../src/synergies.js';
import { makeCrew } from '../src/engine.js';
import { board, attack, play, end, def } from './helpers.js';

const real = SYNERGIES.splice(0);
test.afterEach(() => { SYNERGIES.length = 0; });
test.after(() => { SYNERGIES.push(...real); });

const pair = (id, a, b, effect = () => {}) => SYNERGIES.push({ id, a, b, name: id, text: '', effect });
const fired = (s) => s.events.filter((e) => e.type === 'synergy').map((e) => e.id);
const boardOf = (s, pi) => s.players[pi].board;

test('둘째 선원을 내는 순간 한 번 발동하고 두 선원을 넘겨준다', () => {
  let got;
  pair('p1', 't_fire', 't_water', (g, a, b) => { got = [a.defId, b.defId]; g.buff(a.uid, 1, 1); });
  const { s } = board([], []);
  play(s, 't_water');
  assert.deepEqual(fired(s), []);
  play(s, 't_fire');
  const [w, f] = boardOf(s, 0);
  assert.deepEqual(got, ['t_fire', 't_water']);
  assert.deepEqual(s.events, [{ type: 'synergy', id: 'p1', uids: [f.uid, w.uid] }]);
  assert.equal(f.atk, 3);
  assert.deepEqual(s.players[0].synergiesDone, ['p1']);
  assert.deepEqual(s.players[1].synergiesDone, []);
  play(s, 't_fire');
  assert.deepEqual(fired(s), []);
});

test('손패로 돌아갔다가 다시 내도 다시 발동하지 않는다', () => {
  pair('p1', 't_fire', 't_water');
  const { s, me } = board(['t_fire'], []);
  play(s, 't_water');
  assert.deepEqual(fired(s), ['p1']);
  play(s, def('z_bounce', { type: 'tactic', target: 'allyCrew', effect: (g, t) => g.bounce(t) }), me[0]);
  play(s, 't_fire');
  assert.equal(boardOf(s, 0).length, 2);
  assert.deepEqual(fired(s), []);
});

test('등장 효과로 짝이 쓰러지면 발동하지 않고 기회도 남는다', () => {
  pair('p1', 't_fire', 't_blast');
  const { s, me } = board(['t_fire'], []);
  me[0].hp = 1;
  play(s, def('t_blast', { attr: 'steel', onPlay: (g, self) => g.damageOthers(self.uid, 1) }));
  assert.deepEqual(fired(s), []);
  assert.deepEqual(s.players[0].synergiesDone, []);
  play(s, 't_fire');
  assert.deepEqual(fired(s), ['p1']);
});

test('부른 선원으로 완성돼도 발동한다', () => {
  pair('p1', 't_fire', 't_water');
  const { s } = board(['t_fire'], []);
  play(s, def('z_call', { type: 'tactic', effect: (g) => g.summon('t_water') }));
  assert.deepEqual(fired(s), ['p1']);
});

test('두 쌍이 동시에 완성되면 배열 순서대로 발동한다', () => {
  pair('p2', 't_ice', 't_fire');
  pair('p1', 't_fire', 't_water');
  const { s } = board(['t_water', 't_ice'], []);
  play(s, 't_fire');
  assert.deepEqual(fired(s), ['p2', 'p1']);
});

test('시너지로 얼리면 표식은 얼음이 되고 반응은 없다', () => {
  pair('p1', 't_fire', 't_water', (g) => g.freeze(g.foe.board[0].uid));
  const { s, foe } = board(['t_fire'], ['t_grass']);
  foe[0].mark = 'water';
  play(s, 't_water');
  assert.equal(foe[0].mark, 'ice');
  assert.equal(foe[0].frozen, true);
  assert.deepEqual(s.events.map((e) => e.type), ['synergy', 'mark']);
});

test('시너지가 부른 선원이 다른 시너지를 완성한다(배열 앞쪽이어도)', () => {
  pair('p2', 't_ice', 't_fire');
  pair('p1', 't_fire', 't_water', (g) => g.summon('t_ice'));
  const { s } = board(['t_fire'], []);
  play(s, 't_water');
  assert.deepEqual(fired(s), ['p1', 'p2']);
});

test('앞 시너지로 짝이 쓰러지면 뒤 시너지는 발동하지 않는다', () => {
  pair('p1', 't_fire', 't_water', (g, a) => g.slay(a.uid));
  pair('p2', 't_fire', 't_ice');
  const { s } = board(['t_ice', 't_fire'], []);
  play(s, 't_water');
  assert.deepEqual(fired(s), ['p1']);
});

test('상대 갑판의 시너지는 상대 것으로 발동한다', () => {
  pair('p1', 't_fire', 't_water', (g) => g.damageFoeShip(3));
  const last = def('t_caller', { hp: 1, onDeath: (g) => g.summon('t_water') });
  const { s, me } = board(['t_steel'], ['t_fire', last]);
  attack(s, me[0], boardOf(s, 1)[1]); // 상대의 유언 선원이 짝을 부른다
  assert.deepEqual(fired(s), ['p1']);
  assert.deepEqual(s.players[1].synergiesDone, ['p1']);
  assert.deepEqual(s.players[0].synergiesDone, []);
  assert.equal(s.players[0].hull, 17);
});

test('시너지 피해로 이기면 그 행동에서 바로 끝난다', () => {
  pair('p1', 't_fire', 't_water', (g) => g.damageFoeShip(20));
  const { s } = board(['t_fire'], []);
  play(s, 't_water');
  assert.equal(s.winner, 0);
});

test('턴이 넘어가며 불에 타 완성된 짝도 발동한다', () => {
  pair('p1', 't_fire', 't_water');
  const last = def('t_caller', { hp: 1, onDeath: (g) => g.summon('t_water') });
  const { s, foe } = board([], ['t_fire']);
  foe.push(Object.assign(makeCrew(last), { burning: true }));
  end(s);
  assert.deepEqual(fired(s), ['p1']);
});
