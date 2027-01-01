// AI: 낼 수 있는 카드를 비싼 것부터 내고, 리더 스킬을 쓰고, 공격은 후보마다 미리 쳐 보고 레이스·갑판을 평가해 고른다.
// 난이도가 낮을수록 정해진 확률로 아무 행동이나 골라 실수한다.
import { CARDS, FACTIONS } from './cards.js';
import { RULES, bracing, cyclePick, returnPick, applyAction, canPlay, canUseSkill, costOf, legalAttackTargets, hasKeyword, targetable, hasRoom } from './engine.js';

export const AI_LEVELS = {
  easy: { mistake: 0.55 },
  normal: { mistake: 0.35 },
  hard: { mistake: 0 },
  insight: { mistake: 0, lookahead: true }, // 견문색: 턴을 마치기 전에 상대 반격까지 내다본다
};

// 지금 생각 중인 AI가 한 수 앞을 보는지(aiNextAction이 정한다).
let lookahead = false;

const value = (c) => c.atk + c.hp;
const dmg = (n, target) => {
  if (target.shield) return 0;
  const blunt = bracing(target) ? Math.ceil(n / 2) : n;
  return hasKeyword(target, 'elastic') ? Math.max(0, blunt - 1) : blunt;
};

// 카드별 사용 판단. 대상(uid)을 돌려주거나, 대상 없는 카드면 true, 쓰지 않으려면 false.
const TACTIC_AI = {
  cannon: (me, foe) => {
    const killable = foe.board.filter((c) => c.hp <= 3).sort((a, b) => value(b) - value(a));
    if (killable.length) return killable[0].uid;
    const big = foe.board.filter((c) => c.atk >= 4).sort((a, b) => b.atk - a.atk);
    return big.length ? big[0].uid : false;
  },
  repair: (me) => me.hull <= RULES.startHull - 5,
  map: (me) => me.hand.length <= 5,
  rum: (me) => {
    const ready = me.board.filter((c) => c.canAttack).sort((a, b) => b.atk - a.atk);
    return ready.length ? ready[0].uid : false;
  },
  raid: () => true,
  coin: () => false, // 아래 choosePlay에서 따로 판단

  anchor: (me, foe) => {
    const t = foe.board.filter((c) => c.atk >= 3).sort((a, b) => b.atk - a.atk);
    return t.length ? t[0].uid : false;
  },
  slingshot: (me) => {
    // 아직 공격 못 하는 선원 중 가장 센 선원의 팔을 당긴다.
    const sleepy = me.board.filter((c) => !c.canAttack && !c.frozen).sort((a, b) => b.atk - a.atk);
    return sleepy.length ? sleepy[0].uid : false;
  },
  grab: (me, foe) => {
    const t = foe.board.filter((c) => CARDS[c.defId].cost >= 4).sort((a, b) => CARDS[b.defId].cost - CARDS[a.defId].cost);
    return t.length ? t[0].uid : false;
  },
  volley: (me, foe) => foe.board.filter((c) => c.hp <= 2).length >= 2 || foe.board.length >= 4,
  tsunami: (me, foe) => foe.board.length >= 3 || foe.board.filter((c) => c.hp <= 3).length >= 2,
  hotpot: (me, foe) => foe.board.length >= 3,
  maelstrom: (me, foe) => foe.board.reduce((n, c) => n + value(c), 0) >= me.board.reduce((n, c) => n + value(c), 0) + 6,
  barrel: (me, foe) => strongest(foe.board, (c) => (c.hp <= 1 ? 10 : 0) + c.atk),
  bounty: (me, foe) => strongest(foe.board.filter((c) => dmg(4, c) >= c.hp), value),
  firebomb: (me, foe) => strongest(foe.board, value),
  curse: (me, foe) => strongest(foe.board.filter((c) => c.atk >= 3), (c) => c.atk),
  bananapeel: (me, foe) => strongest(foe.board.filter((c) => c.atk >= 3), (c) => c.atk),
  oil: (me) => strongest(me.board, (c) => c.atk),
  overclock: (me, foe) => strongest(me.board.filter((c) => !c.canAttack && !c.frozen), (c) => c.atk) || (foe.hull <= 6 && strongest(me.board, (c) => c.atk)),
  flag: (me) => me.board.length >= 2,
  drum: (me) => me.board.length >= 2,
  grog: (me) => me.board.filter((c) => c.canAttack).length >= 2,
  feast: (me) => me.board.length >= 2 || me.hull <= 15,
  bigbounce: (me) => me.board.length >= 2,
  seance: (me) => me.board.length <= RULES.boardLimit - 2,
  troop: (me) => me.board.length <= RULES.boardLimit - 2,
  blueprint: (me) => me.hand.length <= 4 && me.hull > 6,
  slashcut: (me, foe) => strongest(foe.board.filter((c) => dmg(2, c) >= c.hp), value) || strongest(foe.board.filter((c) => c.atk >= 4), (c) => c.atk),
  meditate: (me) => strongest(me.board, (c) => c.atk + (hasKeyword(c, 'guard') ? 3 : 0)),
  bladestorm: (me, foe) => foe.board.filter((c) => dmg(2, c) >= c.hp).length >= 2 || foe.board.length >= 4,
  unfurl: (me) => me.hand.length <= 6,
  headwind: (me, foe) => strongest(foe.board.filter((c) => CARDS[c.defId].cost >= 3), (c) => CARDS[c.defId].cost + c.atk),
  goldrain: (me) => me.board.length >= 2,
  // 뒤바꾼 뒤 1 피해: 공격력이 1 이하면 쓰러지고, 아니면 공격력이 체력보다 큰 선원일수록 이득이다.
  incision: (me, foe) => strongest(foe.board.filter((c) => c.atk <= 1 || c.atk - c.hp >= 1), (c) => (c.atk <= 1 ? 20 + value(c) : c.atk - c.hp)),
  transplant: (me) => strongest(me.board.filter((c) => c.hp - c.atk >= 2 && !hasKeyword(c, 'guard')), (c) => c.hp - c.atk),
  surgery: (me) => strongest(me.board.filter((c) => c.maxHp - c.hp >= 2), (c) => c.maxHp - c.hp + c.atk),
  supply: (me) => me.hull <= RULES.startHull - 3 || me.hand.length <= 4,
  bigball: (me, foe) => TACTIC_AI.cannon(me, foe),
  plank: (me, foe) => strongest(foe.board.filter((c) => c.atk <= 3), value) || strongest(foe.board.filter((c) => dmg(2, c) >= c.hp), value),
  pressure: (me, foe) => strongest(foe.board.filter((c) => c.hp >= 4), (c) => c.hp + c.atk),
  deadmarch: (me) => me.board.length >= 2 && me.board.length < RULES.boardLimit,
  volcano: (me, foe) => foe.board.some((c) => c.burning),
  rewind: (me) => me.board.filter((c) => hasKeyword(c, 'grow')).length >= 2,
  crescent: (me, foe) => {
    const best = Math.max(0, ...me.board.map((c) => c.atk));
    if (best < 2) return false;
    return strongest(foe.board.filter((c) => dmg(best, c) >= c.hp), value) || strongest(foe.board, (c) => c.atk);
  },
  heartrip: (me, foe) => strongest(foe.board.filter((c) => dmg(c.atk, c) >= c.hp), value) || strongest(foe.board.filter((c) => c.atk >= 4), (c) => c.atk),
  goldbar: (me, foe) => (me.treasure > 0 ? strongest(foe.board, value) : strongest(foe.board.filter((c) => dmg(3, c) >= c.hp), value)),
  logbook: (me) => me.hand.length <= 7,
  fullsail: (me) => me.board.length >= 3,
  takt: (me, foe) => TACTIC_AI.cannon(me, foe),
  icicle: (me, foe) => strongest(foe.board.filter((c) => dmg(c.frozen ? 3 : 1, c) >= c.hp), value) || strongest(foe.board.filter((c) => c.frozen), value),
  shatter: (me, foe) => foe.board.filter((c) => c.frozen).length >= 2 || foe.board.some((c) => c.frozen && dmg(3, c) >= c.hp && value(c) >= 5),
  blizzard: (me, foe) => foe.board.length >= 3 || foe.board.filter((c) => c.atk >= 3).length >= 2,
  watermelon: (me, foe) => strongest(foe.board, value),
  compost: (me) => me.hand.some((c) => (CARDS[c.defId].keywords || []).includes('ripen') && (c.ripe || 0) < RULES.ripenLimit) || me.hand.length <= 4,
  safaribus: (me) => me.board.length <= RULES.boardLimit - 2,
  freshgrass: (me) => me.board.length >= 2,
  wither: (me, foe) => strongest(foe.board.filter((c) => dmg(3, c) >= c.hp), value) || strongest(foe.board, value),
  sporecloud: (me, foe) => foe.board.length <= RULES.boardLimit - 2,
  mushsoup: (me) => me.hull <= RULES.startHull - 3 || me.hand.length <= 5,
  insurance: (me) => me.hull <= RULES.startHull - 4,
  flare: (me) => strongest(me.board.filter((c) => !c.canAttack && !c.attacked && !c.held && !c.frozen && c.atk >= 2), (c) => c.atk),
  thunderspear: (me, foe) => strongest(foe.board.filter((c) => dmg(c.hp >= 5 ? 6 : 4, c) >= c.hp), value) || strongest(foe.board.filter((c) => c.atk >= 4), (c) => c.atk),
  sasageyo: (me) => me.board.length >= 2,
  expedition: (me) => me.hand.length <= 5 && me.hull > 8,
  circle: (me) => me.hand.length <= 6 && me.hand.some((c) => c.defId !== 'coin'),
  stonepiece: () => false, // 재료로 버려질 때 터지는 쪽이 더 값지다
  philostone: (me) => me.hull > 8 && strongest(me.board, (c) => c.atk),
  normalpunch: (me, foe) => foe.board.length > 0,
  willpower: (me) => strongest(me.board, (c) => c.hp + (hasKeyword(c, 'awaken') ? 0 : 5)),
  thelog: (me, foe) => foe.board.length >= 3 || foe.board.some((c) => dmg(1, c) >= c.hp),
  fireball: (me, foe) => TACTIC_AI.cannon(me, foe),
  goblinbarrel: (me) => me.board.length <= RULES.boardLimit - 2,
  buyout: (me, foe) => {
    if (me.treasure > 0 && me.board.length < RULES.boardLimit) {
      const t = strongest(foe.board.filter((c) => c.atk <= 4 && !CARDS[c.defId].token), value);
      if (t) return t;
    }
    return strongest(foe.board.filter((c) => dmg(2, c) >= c.hp), value);
  },
};

const COMBO = new Set(['navigator', 'clipper']);

// 점수가 가장 높은 선원의 uid. 없으면 false.
function strongest(list, score) {
  if (!list.length) return false;
  return [...list].sort((a, b) => score(b) - score(a))[0].uid;
}

// 리더 스킬 판단. 대상(uid), true(대상 없음), false(안 씀).
const SKILL_AI = {
  stretch: (me, foe) => strongest(foe.board.filter((c) => dmg(1, c) >= c.hp), value) || strongest(foe.board, (c) => c.atk),
  red: () => true,
  deep: (me) => strongest(me.board, (c) => (hasKeyword(c, 'guard') ? 10 : 0) + c.hp),
  ghost: (me) => hasRoom(me),
  flame: (me, foe) => strongest(foe.board.filter((c) => !c.burning), value),
  monkey: (me) => hasRoom(me),
  clock: (me) => strongest(me.board, (c) => c.atk),
  swords: (me) => strongest(me.board, (c) => (hasKeyword(c, 'slash') ? 0 : 10) + c.atk),
  guild: (me) => me.hand.length <= 6 && me.deck.length > 0,
  surgeon: (me, foe) => strongest(foe.board.filter((c) => dmg(1, c) >= c.hp), value) || strongest(foe.board, (c) => c.atk),
  scout: (me) => strongest(me.board.filter((c) => !hasKeyword(c, 'odm')), (c) => c.atk) || strongest(me.board, (c) => c.atk),
  alchemy: (me) => hasRoom(me) && me.hand.some((c) => c.defId !== 'coin'),
  frost: (me, foe) => strongest(foe.board.filter((c) => c.frozen ? dmg(2, c) >= c.hp : c.atk >= 2), (c) => (c.frozen ? 10 : 0) + c.atk),
  fruit: () => true,
  zoo: (me) => hasRoom(me),
  mush: (me, foe) => foe.board.length < RULES.boardLimit,
  hero: (me) => strongest(me.board, value),
  // 당분간 못 낼 비싼 카드를 돌리거나, 바람이 남았을 때 일반 카드를 낸 적 있는 진화 카드로 바꾼다.
  royale: (me) => {
    const pick = cyclePick(me);
    if (!pick) return false;
    const back = returnPick(me);
    return CARDS[pick.defId].cost > me.maxWind + 1 || (!CARDS[pick.defId].evolve && !!back && !!CARDS[back.defId].evolve);
  },
  merchant: (me, foe) => strongest(foe.board.filter((c) => c.atk >= 3 && !c.frozen), (c) => c.atk),
};

// 포자는 내가 상대 갑판에 심은 것이다. 일부러 때려 없앨 이유가 없으니 공격·대상 후보에서 뺀다.
const isSpore = (c) => !!CARDS[c.defId].noAttack;
// 공격 대상 후보: 상대 갑판의 포자는 뺀다.
const attackTargets = (s, pi, a) => legalAttackTargets(s, pi, a).filter((t) => t === 'ship' || !s.players[1 - pi].board.find((c) => c.uid === t && isSpore(c)));

// AI가 보는 상대: 안개 속 선원은 고를 수 없으니 빼고, 포자도 뺀다.
const foeView = (foe) => ({ ...foe, board: targetable(foe.board).filter((c) => !isSpore(c)) });

function chooseSkill(s) {
  const pi = s.current;
  const me = s.players[pi];
  if (canUseSkill(s, pi)) return null;
  const sk = FACTIONS[me.factionId].skill;
  const foe = foeView(s.players[1 - pi]);
  // 쓸 상황인지는 진영별 규칙으로 거르고, 대상은 미리 써 보고 고른다.
  if (SKILL_AI[me.factionId] && SKILL_AI[me.factionId](me, foe) === false) return null;
  if (sk.target) {
    const targets = (sk.target === 'foeCrew' ? foe.board : me.board).map((c) => c.uid);
    // 리더 스킬은 카드를 쓰지 않으니, 조금이라도 이득이면 쓴다.
    return searchTarget(s, (target) => ({ type: 'skill', target }), targets, 0.01);
  }
  return { type: 'skill' };
}

// 지금 할 수 있는 행동을 모두 모아 그중 하나를 무작위로 고른다(실수).
function randomAction(s) {
  const pi = s.current;
  const me = s.players[pi];
  const foe = s.players[1 - pi];
  const pick = (list) => list[Math.floor(s.rng() * list.length)];
  const targetFor = (kind) => pick((kind === 'foeCrew' ? foeView(foe).board : me.board).map((c) => c.uid));
  const options = [{ type: 'end' }];
  me.hand.forEach((card, i) => {
    if (canPlay(s, pi, i)) return;
    const d = CARDS[card.defId];
    const t = d.target ? targetFor(d.target) : null;
    if (d.target && t === undefined) return;
    options.push(d.target ? { type: 'play', handIndex: i, target: t } : { type: 'play', handIndex: i });
  });
  if (!canUseSkill(s, pi)) {
    const sk = FACTIONS[me.factionId].skill;
    const t = sk.target ? targetFor(sk.target) : null;
    if (!sk.target || t !== undefined) options.push(sk.target ? { type: 'skill', target: t } : { type: 'skill' });
  }
  for (const a of me.board.filter((c) => c.canAttack)) {
    const ts = attackTargets(s, pi, a);
    if (ts.length) options.push({ type: 'attack', attacker: a.uid, target: pick(ts) });
  }
  return pick(options);
}

// 지금 낼 만한 카드마다 정한 행동(대상 포함)을 낼 순서대로 모은다. choosePlay는 그중 첫 번째를 낸다.
function playOptions(s, firstOnly = false) {
  const pi = s.current;
  const me = s.players[pi];
  const foe = foeView(s.players[1 - pi]);
  const out = [];
  // 순풍 카드를 먼저 내 할인을 쌓고, 낸 카드 수만큼 강해지는 연쇄 카드는 마지막에 낸다. 나머지는 비싼 것부터.
  const rank = (d, id) => ((d.keywords || []).includes('tailwind') ? 0 : COMBO.has(id) ? 2 : 1);
  const order = me.hand
    .map((card, i) => ({ i, card, d: CARDS[card.defId], id: card.defId }))
    .sort((a, b) => rank(a.d, a.id) - rank(b.d, b.id) || costOf(me, b.card) - costOf(me, a.card));
  const seen = new Set();
  for (const { i, card, d, id } of order) {
    if (firstOnly && out.length) break;
    if (id === 'coin' || seen.has(id)) continue; // 같은 카드는 한 번만 따진다
    if (canPlay(s, pi, i)) {
      // 동전 1개로 낼 수 있게 되는 선원이 있으면 동전을 먼저 쓴다.
      const coinIdx = me.hand.findIndex((c) => c.defId === 'coin');
      if (coinIdx >= 0 && d.type === 'crew' && costOf(me, card) === me.wind + 1 && me.board.length < RULES.boardLimit && !seen.has('coin')) {
        seen.add('coin');
        out.push({ type: 'play', handIndex: coinIdx });
      }
      continue;
    }
    seen.add(id);
    if (d.type === 'crew') {
      // 갑판이 가득 차 포자를 밟고 들어가면 1 피해를 받는다. 체력 1 선원은 들어가자마자 쓰러지니(등장 효과가 없으면) 내지 않는다.
      if (me.board.length >= RULES.boardLimit && d.hp <= 1 && !d.onPlay && !(d.keywords || []).includes('shield')) continue;
      out.push({ type: 'play', handIndex: i });
      continue;
    }
    // 쓸 상황인지는 카드별 규칙으로 거르고, 대상은 미리 써 보고 고른다.
    if (TACTIC_AI[id] && TACTIC_AI[id](me, foe) === false) continue;
    if (d.target) {
      const targets = (d.target === 'foeCrew' ? foe.board : me.board).map((c) => c.uid);
      const pick = searchTarget(s, (target) => ({ type: 'play', handIndex: i, target }), targets, 0.3 + costOf(me, card) * COST_MARGIN);
      if (pick) out.push(pick);
      continue;
    }
    out.push({ type: 'play', handIndex: i });
  }
  return out;
}

const choosePlay = (s) => playOptions(s, true)[0] || null;

const doomed = (c) => c.burning && c.hp <= RULES.burnDamage && !c.shield && !(hasKeyword(c, 'ghost') && !c.revived);

// 선원들이 배를 때리기만 하면 몇 턴 뒤에 이기는지(선체·보물 중 빠른 쪽).
function raceTurns(attacker, victim) {
  const crews = attacker.board.filter((c) => c.atk > 0);
  if (!crews.length) return Infinity;
  const power = crews.reduce((n, c) => n + c.atk + (c.tension || 0), 0);
  const loot = crews.reduce((n, c) => n + 1 + (hasKeyword(c, 'plunder') ? 1 : 0), 0);
  return Math.min(Math.ceil(victim.hull / power), Math.ceil((RULES.treasureToWin - attacker.treasure) / loot));
}

function chooseAttack(s) {
  const pi = s.current;
  const me = s.players[pi];
  const foe = s.players[1 - pi];
  // 내가 먼저 움직이니 같은 턴 수면 내가 이긴다. 상대가 더 빠르면 배 대신 공격 선원을 끊는다.
  const losingRace = raceTurns(foe, me) < raceTurns(me, foe);
  const attackers = me.board.filter((c) => c.canAttack).sort((a, b) => b.atk - a.atk);
  for (const a of attackers) {
    const power = a.atk + (a.tension || 0) + (CARDS[a.defId].powerShot || 0);
    const legal = attackTargets(s, pi, a);
    const canHitShip = legal.includes('ship');
    const loot = 1 + (hasKeyword(a, 'plunder') ? 1 : 0);
    if (canHitShip && (foe.hull - power <= 0 || me.treasure + loot >= RULES.treasureToWin)) {
      return { type: 'attack', attacker: a.uid, target: 'ship' };
    }
    let best = null;
    let bestScore = 0;
    for (const uid of legal) {
      if (uid === 'ship') continue;
      const d = foe.board.find((c) => c.uid === uid);
      // 불붙어 곧 타 죽을 선원은 주인 턴 시작에 쓰러지니 굳이 칠 필요가 없다.
      if (doomed(d)) continue;
      const slash = hasKeyword(a, 'slash');
      const back = slash ? 0 : d.atk + (d.tension || 0) + (hasKeyword(d, 'thorns') ? 1 : 0);
      const bite = (hasKeyword(a, 'odm') && d.hp >= a.atk ? 2 : 0);
      const hit = dmg(power + bite, d);
      const kills = hit >= d.hp || (hit > 0 && hasKeyword(a, 'onepunch'));
      const survives = a.hp - dmg(back, a) > (a.burning ? RULES.burnDamage : 0);
      let score = 0;
      if (kills && doomed(a)) score = 5 + value(d); // 어차피 타 죽을 선원은 마지막으로 하나 데려간다
      else if (kills && survives) score = 10 + value(d);
      else if (kills && value(d) >= value(a)) score = 5 + value(d) - value(a);
      else if (kills && losingRace) score = 3 + d.atk + (hasKeyword(d, 'plunder') ? 2 : 0);
      // 수호를 깎아 둔다: 실제로 피해가 들어가거나(뻗기로 옆을 치는 것 포함) 보호막을 벗길 때만.
      // 피해 0으로 반격만 맞는 공격(공격력 0 선원, 탄성에 막히는 1 공격 등)은 하지 않는다.
      else if (!canHitShip && survives && (dmg(power + bite, d) > 0 || d.shield || (hasKeyword(a, 'reach') && foe.board.length > 1))) score = 1;
      if (score > bestScore) { bestScore = score; best = uid; }
    }
    if (best !== null) return { type: 'attack', attacker: a.uid, target: best };
    // 탄력이 덜 찼으면 팔을 더 당기며 기다린다.
    if (hasKeyword(a, 'tension') && a.tension < 1 && !canHitShip) continue;
    if (canHitShip) return { type: 'attack', attacker: a.uid, target: 'ship' };
  }
  return null;
}

// ── 공격 탐색 ──
// 공격 후보마다 판을 복제해 실제로 쳐 보고, 남은 공격은 위의 규칙대로 마저 친 뒤 결과를 평가한다.

function cloneState(s) {
  return {
    ...s,
    log: [],
    players: s.players.map((p) => ({
      ...p,
      deck: [...p.deck],
      hand: [...p.hand],
      board: p.board.map((c) => ({ ...c, gained: [...(c.gained || [])] })),
    })),
  };
}

// 상대 턴 시작에 살아 있을 선원들만으로, 배만 때리면 몇 턴에 이기는지. 수호 선원의 체력은 배를 지키는 몫으로 친다.
function clock(attacker, victim) {
  const crews = attacker.board.filter((c) => c.atk > 0 && !doomed(c) && !c.frozen);
  if (!crews.length) return 99;
  const guardHp = victim.board.filter((c) => hasKeyword(c, 'guard') && !doomed(c)).reduce((n, c) => n + c.hp, 0);
  const power = crews.reduce((n, c) => n + c.atk + (c.tension || 0), 0);
  const loot = crews.reduce((n, c) => n + 1 + (hasKeyword(c, 'plunder') ? 1 : 0), 0);
  return Math.min(
    Math.ceil(Math.max(1, victim.hull + guardHp) / power),
    Math.ceil(Math.max(1, RULES.treasureToWin - attacker.treasure) / loot),
  );
}

// 선원 하나의 값어치. 망령(한 번 더 일어남), 보호막, 유언처럼 숫자에 안 보이는 값도 더한다.
function crewWorth(c) {
  const d = CARDS[c.defId];
  if (d.noAttack) return -2.5; // 적 포자: 자리를 막고 매 턴 배를 갉아먹는다
  let w = c.atk * 1.2 + c.hp * 0.8;
  if (hasKeyword(c, 'ghost') && !c.revived) w += c.atk * 1.2 + 0.8;
  if (c.shield) w += c.atk;
  if (hasKeyword(c, 'awaken') && !c.awakened && (c.hp > 1 || c.shield)) w += 1;
  if (hasKeyword(c, 'onepunch')) w += 3;
  if (d.onDeath) w += 2;
  if (d.onAllyDeath) w += 2;
  if (d.titan) w += 5; // 쓰러져도 거인이 되어 일어난다
  if (d.onTurnEnd) w += 3;
  if (d.onKill || d.brace) w += 2;
  if (d.powerShot) w += d.powerShot;
  if (hasKeyword(c, 'grow') && c.grown < RULES.growLimit) w += 2;
  if (c.burning) w -= 2.5; // 불이 꺼지지 않아 매 턴 체력이 깎인다
  return w;
}

// 내 턴이 끝난 뒤 판을 내 입장에서 점수로 매긴다. 다음은 상대 차례다.
function evaluate(s, pi) {
  if (s.winner !== null) return s.winner === pi ? 1e6 : -1e6;
  const me = s.players[pi];
  const foe = s.players[1 - pi];
  const strength = (p) => p.board.filter((c) => !doomed(c)).reduce((n, c) => n + crewWorth(c), 0);
  // 상대가 먼저 움직이니, 내 시계가 상대 시계보다 짧아야 레이스에서 이긴다.
  const margin = Math.max(-4, Math.min(4, clock(foe, me) - clock(me, foe)));
  return margin * 6 + (margin > 0 ? 10 : 0)
    + strength(me) - strength(foe)
    + (me.hull - foe.hull) * 0.5
    + (me.treasure - foe.treasure) * 0.8
    + (Math.min(me.hand.length, RULES.handLimit) - Math.min(foe.hand.length, RULES.handLimit)) * HAND_VALUE;
}

const HAND_VALUE = 0.8;
const COST_MARGIN = 0.6; // 손패 한 장의 값. 카드를 써서 이보다 이득이어야 낸다.

// 대상을 고르는 카드·스킬: 대상마다 판을 복제해 실제로 써 보고, 남은 공격까지 친 결과로 고른다.
// 비싼 카드일수록 더 큰 이득이 있어야 쓴다(판 평가는 이번 턴 끝만 보니 아껴 둔 카드의 값을 모른다).
// 안 쓰는 쪽보다 그만큼 나은 대상이 없으면 null(아껴 둔다).
function searchTarget(s, makeAction, targets, margin) {
  const pi = s.current;
  let best = null;
  let bestScore = rollout(cloneState(s), pi) + margin;
  for (const target of targets) {
    const action = makeAction(target);
    const t = cloneState(s);
    if (applyAction(t, action)) continue;
    const score = rollout(t, pi);
    if (score > bestScore) { bestScore = score; best = action; }
  }
  return best;
}

function rollout(s, pi) {
  for (let i = 0; i < 12 && s.winner === null; i++) {
    const a = chooseAttack(s);
    if (!a || applyAction(s, a)) break;
  }
  return evaluate(s, pi);
}

// 공격 후보 평가. 손에 쓸 카드가 있거나 리더 스킬이 남았으면 공격 뒤의 카드·스킬까지 이번 턴 끝까지 해 본다
// (냉기로 얼려 두고 고드름, 이미 친 선원에게 과부하처럼 때린 다음 이어지는 수를 보려고).
function searchAttack(s) {
  const pi = s.current;
  const me = s.players[pi];
  const more = (!canUseSkill(s, pi) || me.hand.some((_, i) => !canPlay(s, pi, i)));
  const rollout2 = more ? finishTurn : (t, p) => { rollout(t, p); return evaluateWithReply(t, p); };
  let best = null;
  let bestScore = rollout2(cloneState(s), pi); // 규칙대로만 쳤을 때가 기준
  for (const a of me.board.filter((c) => c.canAttack)) {
    for (const target of attackTargets(s, pi, a)) {
      const action = { type: 'attack', attacker: a.uid, target };
      const t = cloneState(s);
      if (applyAction(t, action)) continue;
      const score = rollout2(t, pi);
      if (score > bestScore + 0.01) { bestScore = score; best = action; }
    }
  }
  return best || chooseAttack(s);
}

// ── 순서 정하기 ──
// 카드·스킬을 먼저 쓸지, 먼저 칠지. 때린 다음에야 쓸모가 커지는 카드가 많다.
// (냉기로 얼린 뒤 고드름·서리 입김, 이미 친 선원에게 과부하, 친 선원을 잡아먹고 포식 돌격)
// 두 갈래를 판을 복제해 이번 턴 끝까지 해 보고, 끝난 판이 나은 쪽을 고른다.

// 이번 턴 남은 행동을 규칙대로 끝까지 해 본 뒤 판 점수.
function finishTurn(s, pi) {
  for (let i = 0; i < 30 && s.winner === null && s.current === pi; i++) {
    const a = choosePlay(s) || chooseSkill(s) || chooseAttack(s);
    if (!a || applyAction(s, a)) break;
  }
  return evaluateWithReply(s, pi);
}

// 턴을 마친 뒤 상대가 바로 칠 수 있는 공격까지 해 보고 판을 평가한다(한 수 앞 보기).
// 내 선원을 무방비로 두거나 상대에게 쉽게 잡히는 수를 피하려고. s는 버려도 되는 복제본이어야 한다.
function evaluateWithReply(s, pi) {
  if (!lookahead || s.winner !== null || s.current !== pi) return evaluate(s, pi);
  if (applyAction(s, { type: 'end' })) return evaluate(s, pi);
  for (let i = 0; i < 12 && s.winner === null && s.current !== pi; i++) {
    const a = chooseAttack(s);
    if (!a || applyAction(s, a)) break;
  }
  return evaluate(s, pi);
}

function tryFirst(s, action) {
  const t = cloneState(s);
  if (applyAction(t, action)) return -Infinity;
  return finishTurn(t, s.current);
}

// 낼 만한 카드 하나하나, 리더 스킬, 공격 중 무엇을 먼저 할지 정한다.
// (불을 붙인 뒤 화산 소스·꼬치꾼, 메스로 깎은 뒤 잡기처럼 순서가 중요한 수를 찾으려고)
function chooseAction(s) {
  const skill = chooseSkill(s);
  const uses = [...playOptions(s), ...(skill ? [skill] : [])];
  if (!uses.length) return searchAttack(s);
  // 비교는 모두 같은 규칙(chooseAttack)으로 이어 가야 공평하다. 먼저 치기로 하면 그때 가장 좋은 공격을 찾는다.
  const attack = chooseAttack(s);
  let best = uses[0];
  let bestScore = tryFirst(s, best);
  for (const a of uses.slice(1)) {
    const score = tryFirst(s, a);
    if (score > bestScore + 0.01) { bestScore = score; best = a; }
  }
  if (attack && tryFirst(s, attack) > bestScore + 0.01) return searchAttack(s);
  return best;
}

export function aiNextAction(s, level = 'hard') {
  const { mistake, lookahead: see = false } = AI_LEVELS[level] ?? AI_LEVELS.hard;
  lookahead = see;
  if (mistake && s.rng() < mistake) return randomAction(s);
  return chooseAction(s) || { type: 'end' };
}
