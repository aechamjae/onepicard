// 카드 정의. 선원(crew)은 바다에 남아 싸우고, 전술(tactic)은 쓰고 버린다.
// target: 'foeCrew' | 'allyCrew' — 내기 전에 대상을 골라야 하는 카드.
// attr: 자체 속성(attrs.js). tier: 'main' | 'unique' | 'common' | 'token'. faction: main·unique는 필수.
// ai: 전술 카드의 사용 판단 (me, foe) => 대상 uid | true(대상 없음) | false(쓰지 않는다).
import { RULES } from './engine.js'; // engine.js도 이 파일을 불러오므로 함수 안에서만 쓴다

export const KEYWORDS = {
  charge: { name: '돌격', desc: '낸 턴에 바로 공격할 수 있다.' },
  guard: { name: '수호', desc: '상대는 수호 선원부터 공격해야 한다.' },
  plunder: { name: '약탈', desc: '적 배를 공격하면 보물을 1개 더 얻는다.' },
  sneak: { name: '잠입', desc: '수호 선원을 무시하고 적 배를 공격할 수 있다.' },
  reach: { name: '뻗기', desc: '적 선원을 공격하면 그 양옆의 적 선원 중 무작위 하나에게도 1 피해.' },
  elastic: { name: '탄성', desc: '받는 피해가 1 줄어든다. 불에 타는 피해는 줄지 않는다.' },
  tension: { name: '탄력', desc: '공격하지 않고 턴을 마치면 팔을 당겨 탄력 +1(최대 3). 탄력만큼 공격력이 오르고(공격받아 반격할 때도 적용), 공격하면 탄력이 풀린다.' },
  ghost: { name: '망령', desc: '처음 쓰러지면 체력 1로 한 번 되살아난다. 붙어 있던 불은 꺼지지 않는다. 되살아난 뒤에는 싸울 때 주는 피해가 탄성으로 줄지 않는다.' },
  scorch: { name: '화염', desc: '공격해서 피해를 준 적 선원에게 불을 붙인다. 불붙은 선원은 주인의 턴이 시작될 때마다 2 피해.' },
  lifesteal: { name: '흡혈', desc: '이 선원이 준 피해만큼 내 배의 선체를 회복한다.' },
  double: { name: '연타', desc: '한 턴에 두 번 공격할 수 있다.' },
  shield: { name: '보호막', desc: '처음 받는 피해 한 번을 막아 낸다. 공격력 0인 선원과 싸워 맞아도 깨진다.' },
  thorns: { name: '가시', desc: '이 선원을 공격한 선원은 1 피해를 더 받는다.' },
  stealth: { name: '안개', desc: '먼저 공격하기 전까지는 공격이나 대상 지정 카드로 고를 수 없다.' },
  grow: { name: '성장', desc: '내 턴이 끝날 때마다 공격력 +1, 체력 +1 (최대 2번).' },
  slash: { name: '일섬', desc: '적 선원을 공격할 때 반격 피해(가시 포함)를 받지 않는다.' },
  tailwind: { name: '순풍', desc: '이 카드를 내면 이번 턴에 다음으로 내는 카드의 비용이 1 줄어든다. 순풍 카드를 이어서 내면 할인이 쌓인다(최대 -2).' },
  submerge: { name: '잠항', desc: '낸 뒤 내 다음 턴이 올 때까지 바닷속에 숨어, 공격이나 대상 지정 카드로 고를 수 없다.' },
  trade: { name: '거래', desc: '낼 때 보물이 있으면 1개를 자동으로 써서 카드에 적힌 추가 효과를 낸다.' },
  chill: { name: '냉기', desc: '공격해서 피해를 준 적 선원이 살아남으면 얼어붙어 다음 턴에 공격할 수 없다. 반격할 때는 얼리지 않는다.' },
  ripen: { name: '숙성', desc: '손패에 든 채로 내 턴을 맞을 때마다 비용이 1 줄어든다(최대 -2).' },
  devour: { name: '포식', desc: '낼 때 다른 아군 선원 중 가장 약한 하나를 잡아먹고 그 공격력·체력을 얻는다.' },
  odm: { name: '입체기동', desc: '적 선원의 체력이 이 선원의 공격력 이상이면, 그 선원을 공격할 때 공격력 +2.' },
  devotion: { name: '헌신', desc: '쓰러지면 공격력이 가장 높은 아군 선원의 공격력 +1.' },
  titan: { name: '거인화', desc: '처음 쓰러지면 카드에 적힌 거인이 되어 그 자리에서 다시 일어난다(쓰러진 것으로 치지 않는다).' },
  exchange: { name: '등가교환', desc: '낼 때 손패에서 재료 카드를 먼저, 없으면 가장 싼 카드 1장을 버리고 추가 효과를 낸다. 행운의 동전은 버리지 않는다. 버릴 카드가 없으면 추가 효과도 없다.' },
  material: { name: '재료', desc: '등가교환으로 버려지면 카드에 적힌 효과가 터진다.' },
};

// 카드 효과 안에서 키워드를 확인할 때 쓴다(효과로 얻은 키워드 포함).
const hasKw = (c, k) => !c.lost?.includes(k) && ((CARDS[c.defId].keywords || []).includes(k) || !!c.gained?.includes(k));

// ── 카드의 ai와 ai.js가 함께 쓰는 도우미 ──
export const value = (c) => c.atk + c.hp;
// 이 선원에게 n 피해를 주면 실제로 들어갈 피해.
export const dmg = (n, target) => {
  if (target.shield) return 0;
  return hasKw(target, 'elastic') ? Math.max(0, n - 1) : n;
};
// 점수가 가장 높은 선원의 uid. 없으면 false.
export function strongest(list, score) {
  if (!list.length) return false;
  return [...list].sort((a, b) => score(b) - score(a))[0].uid;
}

// 적 하나를 고르는 전술: n 피해로 쓰러뜨릴 수 있는 가장 좋은 적, 없으면 공격력 4 이상인 적.
const killOrBig = (foe, n) => strongest(foe.board.filter((c) => dmg(n, c) >= c.hp), value) || strongest(foe.board.filter((c) => c.atk >= 4), (c) => c.atk);
// 공격력이 가장 높은 적 선원. 안개·잠항 중이면 뺀다. 없으면 undefined.
export const topFoe = (g) => g.foe.board.filter((c) => !c.stealth && !c.submerged).sort((a, b) => b.atk - a.atk)[0];
// 서로 다른 무작위 적 선원 n명의 uid. 적이 모자라면 있는 만큼.
export function pickFoes(g, n) {
  const want = Math.min(n, g.foe.board.length);
  const picked = new Set();
  for (let i = 0; i < 30 && picked.size < want; i++) picked.add(g.randomFoeCrew().uid);
  for (const c of g.foe.board) if (picked.size < want) picked.add(c.uid);
  return [...picked];
}

export const CARDS = {
  coin: {
    name: '행운의 동전', attr: null, tier: 'token', type: 'tactic', cost: 0, art: '🪙',
    text: '이번 턴에만 바람 +1. (후공 보너스)',
    effect: (g) => g.gainWind(1),
    ai: () => false,
  },

  // ── 공용 🔥 불 ──
  ember: { name: '잿불 사환', attr: 'fire', tier: 'common', type: 'crew', cost: 1, atk: 1, hp: 2, art: '🪔', keywords: ['scorch'], text: '' },
  firebomb: {
    name: '화염병', attr: 'fire', tier: 'common', type: 'tactic', cost: 1, art: '🍾', target: 'foeCrew',
    text: '적 선원 하나에게 1 피해를 주고 불을 붙인다.',
    effect: (g, t) => { g.damageCrew(t, 1); g.burn(t); },
    ai: (me, foe) => strongest(foe.board, value),
  },
  skewer: {
    name: '숯불 꼬치꾼', attr: 'fire', tier: 'common', type: 'crew', cost: 2, atk: 2, hp: 2, art: '🍡',
    text: '등장: 불붙은 적 선원 모두에게 2 피해.',
    onPlay: (g) => g.foe.board.filter((c) => c.burning).map((c) => c.uid).forEach((uid) => g.damageCrew(uid, 2)),
  },
  cannon: {
    name: '포격', attr: 'fire', tier: 'common', type: 'tactic', cost: 2, art: '💥', target: 'foeCrew',
    text: '적 선원 하나에게 3 피해.',
    effect: (g, t) => g.damageCrew(t, 3),
    ai: (me, foe) => killOrBig(foe, 3),
  },
  fuse: { name: '도화선잡이', attr: 'fire', tier: 'common', type: 'crew', cost: 3, atk: 3, hp: 3, art: '💣', keywords: ['charge'], text: '' },
  volcano: {
    name: '화산 소스', attr: 'fire', tier: 'common', type: 'tactic', cost: 2, art: '🌋',
    text: '불붙은 적 선원 모두에게 4 피해.',
    effect: (g) => g.foe.board.filter((c) => c.burning).map((c) => c.uid).forEach((uid) => g.damageCrew(uid, 4)),
    ai: (me, foe) => foe.board.some((c) => c.burning),
  },
  grill: {
    name: '화로 수호자', attr: 'fire', tier: 'common', type: 'crew', cost: 3, atk: 2, hp: 3, art: '♨️', keywords: ['guard'],
    text: '등장: 무작위 적 선원에게 불을 붙인다.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.burn(t.uid); },
  },
  twinflame: { name: '불쇼 웍잡이', attr: 'fire', tier: 'common', type: 'crew', cost: 4, atk: 3, hp: 4, art: '🥘', keywords: ['double', 'scorch'], text: '' },
  hotpot: {
    name: '펄펄 끓는 냄비', attr: 'fire', tier: 'common', type: 'tactic', cost: 4, art: '🍲',
    text: '모든 적 선원에게 1 피해를 주고 불을 붙인다.',
    effect: (g) => { g.damageAllFoes(1); g.burnAllFoes(); },
    ai: (me, foe) => foe.board.length >= 3,
  },
  fireship: {
    name: '화포선', attr: 'fire', tier: 'common', type: 'crew', cost: 5, atk: 3, hp: 4, art: '🚢',
    text: '등장: 무작위 적 선원에게 3 피해.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 3); },
  },

  // ── 공용 💧 물 ──
  gull: {
    name: '갈매기 전령', attr: 'water', tier: 'common', type: 'crew', cost: 1, atk: 1, hp: 1, art: '🐦',
    text: '등장: 무작위 적 선원에게 1 피해.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 1); },
  },
  barrel: {
    name: '술통 굴리기', attr: 'water', tier: 'common', type: 'tactic', cost: 1, art: '🛢️', target: 'foeCrew',
    text: '적 선원 하나에게 1 피해. 카드 1장을 뽑는다.',
    effect: (g, t) => { g.damageCrew(t, 1); g.draw(1); },
    ai: (me, foe) => strongest(foe.board, (c) => (c.hp <= 1 ? 10 : 0) + c.atk),
  },
  sentinel: { name: '집게발 파수꾼', attr: 'water', tier: 'common', type: 'crew', cost: 2, atk: 2, hp: 3, art: '🦀', keywords: ['guard'], text: '' },
  fogscout: { name: '안개 척후병', attr: 'water', tier: 'common', type: 'crew', cost: 2, atk: 3, hp: 2, art: '🌫️', keywords: ['stealth'], text: '' },
  anchor: {
    name: '닻 내리기', attr: 'water', tier: 'common', type: 'tactic', cost: 2, art: '⚓', target: 'foeCrew',
    text: '적 선원 하나는 다음 턴에 공격할 수 없다. 카드 1장을 뽑는다.',
    effect: (g, t) => { g.freeze(t, 'anchor'); g.draw(1); },
    ai: (me, foe) => strongest(foe.board.filter((c) => c.atk >= 3), (c) => c.atk),
  },
  puffer: { name: '가시복어 선원', attr: 'water', tier: 'common', type: 'crew', cost: 3, atk: 2, hp: 4, art: '🐡', keywords: ['thorns'], text: '' },
  laundry: {
    name: '물벼락 빨래꾼', attr: 'water', tier: 'common', type: 'crew', cost: 3, atk: 2, hp: 3, art: '🧺',
    text: '등장: 서로 다른 무작위 적 선원 둘에게 1 피해.',
    onPlay: (g) => pickFoes(g, 2).forEach((uid) => g.damageCrew(uid, 1)),
  },
  tide: {
    name: '소라고둥 예언자', attr: 'water', tier: 'common', type: 'crew', cost: 4, atk: 4, hp: 4, art: '🐚',
    text: '등장: 내 배의 선체를 4 회복한다.',
    onPlay: (g) => g.healShip(4),
  },
  turtle: { name: '거북 철갑선', attr: 'water', tier: 'common', type: 'crew', cost: 5, atk: 5, hp: 5, art: '🐢', keywords: ['guard'], text: '' },
  tsunami: {
    name: '해일', attr: 'water', tier: 'common', type: 'tactic', cost: 6, art: '🌊',
    text: '모든 적 선원에게 3 피해.',
    effect: (g) => g.damageAllFoes(3),
    ai: (me, foe) => foe.board.length >= 3 || foe.board.filter((c) => c.hp <= 3).length >= 2,
  },

  // ── 공용 ❄️ 얼음 ──
  snowman: { name: '꼬마 눈사람', attr: 'ice', tier: 'common', type: 'crew', cost: 1, atk: 2, hp: 2, art: '☃️', text: '' },
  icicle: {
    name: '고드름 투척', attr: 'ice', tier: 'common', type: 'tactic', cost: 1, art: '🧊', target: 'foeCrew',
    text: '적 선원 하나에게 2 피해. 얼어붙은 선원이면 대신 4 피해.',
    effect: (g, t) => { const c = g.foe.board.find((c) => c.uid === t); if (c) g.damageCrew(t, c.frozen ? 4 : 2); },
    ai: (me, foe) => strongest(foe.board.filter((c) => dmg(c.frozen ? 4 : 2, c) >= c.hp), value) || strongest(foe.board.filter((c) => c.frozen), value),
  },
  sleddog: { name: '썰매개', attr: 'ice', tier: 'common', type: 'crew', cost: 2, atk: 3, hp: 1, art: '🐺', keywords: ['charge'], text: '' },
  icetrap: {
    name: '얼음 덫', attr: 'ice', tier: 'common', type: 'tactic', cost: 2, art: '🪤', target: 'foeCrew',
    text: '적 선원 하나에게 2 피해를 주고 얼린다.',
    effect: (g, t) => { g.damageCrew(t, 2); g.freeze(t); },
    ai: (me, foe) => strongest(foe.board.filter((c) => c.atk >= 3), (c) => c.atk),
  },
  icefisher: {
    name: '얼음 낚시꾼', attr: 'ice', tier: 'common', type: 'crew', cost: 3, atk: 2, hp: 2, art: '🎣',
    text: '등장: 카드 1장을 뽑는다.',
    onPlay: (g) => g.draw(1),
  },
  icepick: { name: '얼음송곳 작살꾼', attr: 'ice', tier: 'common', type: 'crew', cost: 3, atk: 3, hp: 4, art: '⛏️', keywords: ['chill'], text: '' },
  snowguard: { name: '눈벽 파수꾼', attr: 'ice', tier: 'common', type: 'crew', cost: 3, atk: 2, hp: 4, art: '⛄', keywords: ['guard', 'chill'], text: '' },
  polar: { name: '털매머드 갑판장', attr: 'ice', tier: 'common', type: 'crew', cost: 4, atk: 4, hp: 5, art: '🦣', keywords: ['chill'], text: '' },
  iceram: { name: '빙산 충각선', attr: 'ice', tier: 'common', type: 'crew', cost: 5, atk: 5, hp: 4, art: '🏔️', keywords: ['charge', 'chill'], text: '' },
  blizzard: {
    name: '눈보라', attr: 'ice', tier: 'common', type: 'tactic', cost: 4, art: '🌨️',
    text: '모든 적 선원에게 1 피해를 주고 얼린다.',
    effect: (g) => { g.damageAllFoes(1); g.freezeAllFoes(); },
    ai: (me, foe) => foe.board.length >= 3 || foe.board.filter((c) => c.atk >= 3).length >= 2,
  },

  // ── 공용 ⚡ 번개 ──
  parrot: { name: '앵무새 정찰병', attr: 'bolt', tier: 'common', type: 'crew', cost: 1, atk: 2, hp: 1, art: '🦜', keywords: ['charge'], text: '' },
  shipcat: { name: '뱃고양이', attr: 'bolt', tier: 'common', type: 'crew', cost: 1, atk: 1, hp: 1, art: '🐱', keywords: ['stealth'], text: '' },
  lookout: {
    name: '망루 감시병', attr: 'bolt', tier: 'common', type: 'crew', cost: 2, atk: 1, hp: 2, art: '🔭',
    text: '등장: 카드 1장을 뽑는다.',
    onPlay: (g) => g.draw(1),
  },
  boltarrow: {
    name: '번개 화살', attr: 'bolt', tier: 'common', type: 'tactic', cost: 2, art: '🏹',
    text: '서로 다른 무작위 적 선원 둘에게 2 피해.',
    effect: (g) => pickFoes(g, 2).forEach((uid) => g.damageCrew(uid, 2)),
    ai: (me, foe) => foe.board.length >= 2 || foe.board.some((c) => dmg(2, c) >= c.hp),
  },
  boltsword: { name: '번개 검객', attr: 'bolt', tier: 'common', type: 'crew', cost: 3, atk: 3, hp: 3, art: '🌠', keywords: ['double'], text: '' },
  map: {
    name: '보물 지도', attr: 'bolt', tier: 'common', type: 'tactic', cost: 3, art: '🗺️',
    text: '카드 2장을 뽑고 내 배의 선체를 2 회복한다.',
    effect: (g) => { g.draw(2); g.healShip(2); },
    ai: (me) => me.hand.length <= 5,
  },
  overclock: {
    name: '과부하', attr: 'bolt', tier: 'common', type: 'tactic', cost: 2, art: '🔋', target: 'allyCrew',
    text: '아군 선원 하나에게 공격력 +2. 이번 턴에 바로 공격할 수 있다.',
    effect: (g, t) => { g.buff(t, 2, 0); g.ready(t); },
    ai: (me, foe) => strongest(me.board.filter((c) => !c.canAttack && !c.frozen), (c) => c.atk) || (foe.hull <= 6 && strongest(me.board, (c) => c.atk)),
  },
  twins: { name: '칼춤 남매', attr: 'bolt', tier: 'common', type: 'crew', cost: 4, atk: 1, hp: 5, art: '👯', keywords: ['double'], text: '' },
  thunderdrum: {
    name: '천둥 북잡이', attr: 'bolt', tier: 'common', type: 'crew', cost: 4, atk: 3, hp: 4, art: '🥁',
    text: '등장: 무작위 적 선원에게 1 피해.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 1); },
  },
  stormship: {
    name: '폭풍 추적선', attr: 'bolt', tier: 'common', type: 'crew', cost: 6, atk: 4, hp: 6, art: '⛵',
    text: '등장: 모든 적 선원에게 1 피해.',
    onPlay: (g) => g.damageAllFoes(1),
  },

  // ── 공용 🌿 풀 ──
  deckhand: { name: '갑판 견습생', attr: 'grass', tier: 'common', type: 'crew', cost: 1, atk: 1, hp: 3, art: '🧹', text: '' },
  bananapeel: {
    name: '바나나 껍질', attr: 'grass', tier: 'common', type: 'tactic', cost: 1, art: '🥴', target: 'foeCrew',
    text: '적 선원 하나에게 1 피해. 그 선원은 미끄러져 다음 턴에 공격할 수 없다.',
    effect: (g, t) => { g.damageCrew(t, 1); g.freeze(t, 'slip'); },
    ai: (me, foe) => strongest(foe.board.filter((c) => c.atk >= 3), (c) => c.atk),
  },
  herbalist: {
    name: '약초 채집꾼', attr: 'grass', tier: 'common', type: 'crew', cost: 2, atk: 2, hp: 2, art: '🧑‍🌾',
    text: '등장: 내 배의 선체를 2 회복한다.',
    onPlay: (g) => g.healShip(2),
  },
  bat: { name: '흡혈 박쥐', attr: 'grass', tier: 'common', type: 'crew', cost: 2, atk: 2, hp: 2, art: '🦇', keywords: ['lifesteal', 'charge'], text: '' },
  drum: {
    name: '정글 북소리', attr: 'grass', tier: 'common', type: 'tactic', cost: 2, art: '🪘',
    text: '아군 선원 모두에게 공격력 +1, 체력 +1.',
    effect: (g) => g.buffAll(1, 1),
    ai: (me) => me.board.length >= 2,
  },
  vine: {
    name: '덩굴 그네꾼', attr: 'grass', tier: 'common', type: 'crew', cost: 3, atk: 2, hp: 3, art: '🌿', keywords: ['sneak'],
    text: '등장: 무작위 적 선원에게 1 피해.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 1); },
  },
  cactus: { name: '선인장 문지기', attr: 'grass', tier: 'common', type: 'crew', cost: 3, atk: 1, hp: 5, art: '🌵', keywords: ['guard', 'thorns'], text: '' },
  feast: {
    name: '해적 만찬', attr: 'grass', tier: 'common', type: 'tactic', cost: 3, art: '🍗',
    text: '아군 선원 모두 체력 +2. 내 배의 선체를 3 회복한다.',
    effect: (g) => { g.buffAll(0, 2); g.healShip(3); },
    ai: (me) => me.board.length >= 2 || me.hull <= RULES.startHull - 5,
  },
  gorilla: { name: '철주먹 고릴라', attr: 'grass', tier: 'common', type: 'crew', cost: 4, atk: 4, hp: 6, art: '🦍', text: '' },
  orangutan: {
    name: '오랑우탄 장로', attr: 'grass', tier: 'common', type: 'crew', cost: 5, atk: 2, hp: 5, art: '🦧',
    text: '등장: 꼬마 원숭이(1/1 돌격) 1마리를 부르고, 다른 아군 선원 모두 체력 +1.',
    onPlay: (g, self) => { g.summon('monkey', 1); g.buffAll(0, 1); g.buff(self.uid, 0, -1); },
  },

  // ── 공용 ⚙️ 강철 ──
  amulet: {
    name: '방패 부적', attr: 'steel', tier: 'common', type: 'tactic', cost: 1, art: '🧿', target: 'allyCrew',
    text: '아군 선원 하나에게 보호막을 씌우고 체력 +2.',
    effect: (g, t) => { g.shield(t); g.buff(t, 0, 2); },
    ai: (me) => strongest(me.board.filter((c) => !c.shield), value),
  },
  oil: {
    name: '기름칠', attr: 'steel', tier: 'common', type: 'tactic', cost: 1, art: '🧴', target: 'allyCrew',
    text: '아군 선원 하나에게 공격력 +1. 카드 1장을 뽑는다.',
    effect: (g, t) => { g.buff(t, 1, 0); g.draw(1); },
    ai: (me) => strongest(me.board, (c) => c.atk),
  },
  carpenter: { name: '갑판 목수', attr: 'steel', tier: 'common', type: 'crew', cost: 2, atk: 2, hp: 3, art: '🪚', text: '' },
  windup: { name: '태엽 쥐', attr: 'steel', tier: 'common', type: 'crew', cost: 2, atk: 1, hp: 2, art: '🐭', keywords: ['grow'], text: '' },
  supply: {
    name: '보급 꾸러미', attr: 'steel', tier: 'common', type: 'tactic', cost: 2, art: '📦',
    text: '내 배의 선체를 3 회복하고 카드 1장을 뽑는다.',
    effect: (g) => { g.healShip(3); g.draw(1); },
    ai: (me) => me.hull <= RULES.startHull - 3 || me.hand.length <= 4,
  },
  veteran: { name: '노련한 갑판수', attr: 'steel', tier: 'common', type: 'crew', cost: 3, atk: 3, hp: 4, art: '🧑‍✈️', text: '' },
  steamspider: { name: '증기 거미', attr: 'steel', tier: 'common', type: 'crew', cost: 3, atk: 2, hp: 3, art: '🕷️', keywords: ['grow', 'sneak'], text: '' },
  chainguard: { name: '쇠사슬 파수병', attr: 'steel', tier: 'common', type: 'crew', cost: 4, atk: 3, hp: 5, art: '⛓️', keywords: ['guard'], text: '' },
  volley: {
    name: '일제 사격', attr: 'steel', tier: 'common', type: 'tactic', cost: 3, art: '🎆',
    text: '모든 적 선원에게 2 피해.',
    effect: (g) => g.damageAllFoes(2),
    ai: (me, foe) => foe.board.filter((c) => c.hp <= 2).length >= 2 || foe.board.length >= 3,
  },
  turret: { name: '증기 포탑', attr: 'steel', tier: 'common', type: 'crew', cost: 5, atk: 1, hp: 6, art: '🗼', keywords: ['guard', 'grow'], text: '' },

  // ── 🔥 불꽃 요리단 ──
  usopp: {
    name: '우솝', attr: 'grass', tier: 'main', faction: 'flame', type: 'crew', cost: 4, atk: 3, hp: 4, art: '🎯',
    text: '씨앗탄을 쏘는 저격수. 등장: 모든 적 선원에게 1 피해.',
    onPlay: (g) => g.damageAllFoes(1),
  },
  sanji: {
    name: '상디', attr: 'fire', tier: 'main', faction: 'flame', type: 'crew', cost: 5, atk: 5, hp: 4, art: '👞', keywords: ['charge', 'scorch'],
    text: '다리에 불을 두르고 싸우는 요리사.',
  },
  chopper: {
    name: '쵸파', attr: 'grass', tier: 'main', faction: 'flame', type: 'crew', cost: 6, atk: 3, hp: 8, art: '🦌', keywords: ['guard'],
    text: '약초를 다루는 순록 선의. 내 턴이 끝날 때 내 배의 선체를 2 회복한다.',
    onTurnEnd: (g) => g.healShip(2),
  },
  ace: {
    name: '에이스', attr: 'fire', tier: 'main', faction: 'flame', type: 'crew', cost: 7, atk: 5, hp: 6, art: '🤠',
    text: '불주먹. 등장: 불붙은 적 선원 모두에게 4 피해.',
    onPlay: (g) => g.foe.board.filter((c) => c.burning).map((c) => c.uid).forEach((uid) => g.damageCrew(uid, 4)),
  },
  inferno: {
    name: '제프', attr: 'fire', tier: 'main', faction: 'flame', type: 'crew', cost: 8, atk: 7, hp: 7, art: '👹', keywords: ['scorch'],
    text: '바다 위 식당의 주방장. 등장: 모든 적 선원에게 불을 붙인다.',
    onPlay: (g) => g.burnAllFoes(),
  },
  spicy: {
    name: '청양고추 폭격수', attr: 'fire', tier: 'unique', faction: 'flame', type: 'crew', cost: 2, atk: 2, hp: 2, art: '🌶️',
    text: '등장: 무작위 적 선원에게 불을 붙인다.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.burn(t.uid); },
  },
  spicer: {
    name: '향신료 투척꾼', attr: 'grass', tier: 'unique', faction: 'flame', type: 'crew', cost: 2, atk: 2, hp: 2, art: '🧂',
    text: '등장: 무작위 적 선원에게 1 피해.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 1); },
  },
  cook: {
    name: '파티', attr: 'grass', tier: 'unique', faction: 'flame', type: 'crew', cost: 3, atk: 2, hp: 5, art: '🧑‍🍳',
    text: '등장: 내 배의 선체를 3 회복한다.',
    onPlay: (g) => g.healShip(3),
  },
  flambe: {
    name: '플람베 달인', attr: 'fire', tier: 'unique', faction: 'flame', type: 'crew', cost: 3, atk: 4, hp: 3, art: '🍳', keywords: ['scorch'],
    text: '',
  },
  sabo: {
    name: '사보', attr: 'fire', tier: 'unique', faction: 'flame', type: 'crew', cost: 4, atk: 4, hp: 4, art: '🎩', keywords: ['scorch'],
    text: '',
  },

  // ── 🐙 심해 함대 ──
  jinbe: {
    name: '징베', attr: 'water', tier: 'main', faction: 'deep', type: 'crew', cost: 4, atk: 4, hp: 4, art: '🦈',
    text: '바다의 협객. 등장: 서로 다른 무작위 적 선원 둘에게 1 피해.',
    onPlay: (g) => pickFoes(g, 2).forEach((uid) => g.damageCrew(uid, 1)),
  },
  cachalot: {
    name: '향유고래 순양함', attr: 'water', tier: 'main', faction: 'deep', type: 'crew', cost: 5, atk: 4, hp: 7, art: '🐳', keywords: ['guard'],
    text: '등장: 내 배의 선체를 3 회복한다.',
    onPlay: (g) => g.healShip(3),
  },
  flotsam: {
    name: '플로섬과 젯섬', attr: 'bolt', tier: 'main', faction: 'deep', type: 'crew', cost: 6, atk: 5, hp: 6, art: '⚡', keywords: ['double'],
    text: '바다 마녀를 따르는 전기뱀장어 두 마리.',
  },
  abyss: {
    name: '라분', attr: 'water', tier: 'main', faction: 'deep', type: 'crew', cost: 7, atk: 6, hp: 8, art: '🐋',
    text: '곶에서 동료를 기다려 온 거대 고래. 내 턴이 끝날 때 보물 1개를 얻는다.',
    onTurnEnd: (g) => g.gainTreasure(1),
  },
  seakraken: {
    name: '크라켄', attr: 'ice', tier: 'main', faction: 'deep', type: 'crew', cost: 8, atk: 7, hp: 8, art: '🦑',
    text: '노르웨이와 그린란드 사이 찬 바다의 괴물. 등장: 모든 적 선원에게 2 피해.',
    onPlay: (g) => g.damageAllFoes(2),
  },
  tom: {
    name: '톰', attr: 'water', tier: 'unique', faction: 'deep', type: 'crew', cost: 4, atk: 3, hp: 5, art: '🔨',
    text: '어인 조선공. 등장: 내 배의 선체를 3 회복한다.',
    onPlay: (g) => g.healShip(3),
  },
  smelt: {
    name: '빙어 투창병', attr: 'ice', tier: 'unique', faction: 'deep', type: 'crew', cost: 2, atk: 2, hp: 2, art: '🐟',
    text: '등장: 무작위 적 선원에게 1 피해.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 1); },
  },
  hachi: {
    name: '하찌', attr: 'water', tier: 'unique', faction: 'deep', type: 'crew', cost: 3, atk: 3, hp: 2, art: '🐙',
    text: '등장: 무작위 적 선원에게 2 피해.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 2); },
  },
  crocus: {
    name: '크로커스', attr: 'water', tier: 'unique', faction: 'deep', type: 'crew', cost: 3, atk: 2, hp: 5, art: '🌼',
    text: '등장: 무작위 다른 아군 선원에게 체력 +2.',
    onPlay: (g, self) => { const t = g.randomAllyCrew(self.uid); if (t) g.buff(t.uid, 0, 2); },
  },
  ursula: {
    name: '우르술라', attr: 'bolt', tier: 'unique', faction: 'deep', type: 'crew', cost: 3, atk: 2, hp: 3, art: '🐚',
    text: '등장: 공격력이 가장 높은 적 선원의 공격력 -2.',
    onPlay: (g) => { const t = topFoe(g); if (t) g.buff(t.uid, -2, 0); },
  },

  // ── ❄️ 아이스 에이지 ──
  scrat: {
    name: '스크랫', attr: 'steel', tier: 'main', faction: 'frost', type: 'crew', cost: 4, atk: 3, hp: 3, art: '🐿️',
    text: '도토리를 박다 빙하를 쪼개는 다람쥐. 등장: 얼어붙은 적 선원 모두에게 3 피해.',
    onPlay: (g) => g.foe.board.filter((c) => c.frozen).map((c) => c.uid).forEach((uid) => g.damageCrew(uid, 3)),
  },
  sid: {
    name: '시드', attr: 'water', tier: 'main', faction: 'frost', type: 'crew', cost: 5, atk: 4, hp: 5, art: '🦥',
    text: '녹은 빙하를 미끄러져 내려오는 나무늘보. 등장: 모든 적 선원에게 1 피해.',
    onPlay: (g) => g.damageAllFoes(1),
  },
  diego: {
    name: '디에고', attr: 'ice', tier: 'main', faction: 'frost', type: 'crew', cost: 6, atk: 5, hp: 5, art: '🐅', keywords: ['charge'],
    text: '눈밭의 검치호. 등장: 얼어붙은 적 선원 하나마다 카드 1장을 뽑는다(최대 3장).',
    onPlay: (g) => g.draw(Math.min(3, g.foe.board.filter((c) => c.frozen).length)),
  },
  frostqueen: {
    name: '쿠잔', attr: 'ice', tier: 'main', faction: 'frost', type: 'crew', cost: 7, atk: 5, hp: 6, art: '🚲', keywords: ['chill'],
    text: '바다를 얼려 자전거로 건너는 전 해군 대장. 등장: 모든 적 선원을 얼린다.',
    onPlay: (g) => g.freezeAllFoes(),
  },
  jarul: {
    name: '야를', attr: 'ice', tier: 'main', faction: 'frost', type: 'crew', cost: 8, atk: 6, hp: 10, art: '🪓', keywords: ['guard', 'chill'],
    text: '산수염. 눈 덮인 엘바프의 거인 영웅.',
  },
  camel: {
    name: '캐멀', attr: 'ice', tier: 'unique', faction: 'frost', type: 'crew', cost: 2, atk: 2, hp: 3, art: '🐧', keywords: ['chill'],
    text: '',
  },
  scratte: {
    name: '스크래티', attr: 'ice', tier: 'unique', faction: 'frost', type: 'crew', cost: 2, atk: 1, hp: 2, art: '🌰',
    text: '등장: 카드 1장을 뽑는다.',
    onPlay: (g) => g.draw(1),
  },
  shira: {
    name: '시라', attr: 'ice', tier: 'unique', faction: 'frost', type: 'crew', cost: 3, atk: 3, hp: 2, art: '🐾', keywords: ['charge', 'chill'],
    text: '',
  },
  manny: {
    name: '매니', attr: 'ice', tier: 'unique', faction: 'frost', type: 'crew', cost: 4, atk: 3, hp: 6, art: '🦣', keywords: ['guard'],
    text: '',
  },
  jorul: {
    name: '요를', attr: 'water', tier: 'unique', faction: 'frost', type: 'crew', cost: 5, atk: 5, hp: 6, art: '🛡️', keywords: ['guard'],
    text: '폭포수염.',
  },

  // ── ⚗️ 국가 연금술사 ──
  edward: {
    name: '에드', attr: 'bolt', tier: 'main', faction: 'alchemy', type: 'crew', cost: 4, atk: 4, hp: 5, art: '👏', keywords: ['exchange'],
    text: '강철의 연금술사. 등가교환: 공격력 +2, 체력 +2.',
    onPlay: (g, self) => { if (g.exchange()) g.buff(self.uid, 2, 2); },
  },
  armstrong: {
    name: '암스트롱', attr: 'bolt', tier: 'main', faction: 'alchemy', type: 'crew', cost: 5, atk: 5, hp: 6, art: '💪', keywords: ['exchange'],
    text: '강완의 연금술사. 등가교환: 적 선원 모두에게 2 피해.',
    onPlay: (g) => { if (g.exchange()) g.damageAllFoes(2); },
  },
  kimblee: {
    name: '킴블리', attr: 'fire', tier: 'main', faction: 'alchemy', type: 'crew', cost: 5, atk: 5, hp: 6, art: '🌺',
    text: '홍련의 연금술사. 유언: 적 선원 모두에게 2 피해.',
    onDeath: (g) => g.damageAllFoes(2),
  },
  alphonse: {
    name: '알', attr: 'steel', tier: 'main', faction: 'alchemy', type: 'crew', cost: 6, atk: 3, hp: 8, art: '🩶', keywords: ['guard', 'shield'],
    text: '속이 빈 갑옷 연금술사. 등장: 돌벽(0/3 수호)을 하나 세운다.',
    onPlay: (g) => g.summon('stonewall', 1),
  },
  mustang: {
    name: '머스탱', attr: 'fire', tier: 'main', faction: 'alchemy', type: 'crew', cost: 7, atk: 5, hp: 6, art: '❤️‍🔥', keywords: ['scorch'],
    text: '불꽃의 연금술사. 등장: 적 선원 모두에게 불을 붙인다.',
    onPlay: (g) => g.burnAllFoes(),
  },
  ross: {
    name: '로스', attr: 'fire', tier: 'unique', faction: 'alchemy', type: 'crew', cost: 2, atk: 2, hp: 3, art: '🪖', keywords: ['guard'],
    text: '',
  },
  winry: {
    name: '윈리', attr: 'steel', tier: 'unique', faction: 'alchemy', type: 'crew', cost: 3, atk: 2, hp: 3, art: '👩‍🏭',
    text: '등장: 카드 1장을 뽑는다.',
    onPlay: (g) => g.draw(1),
  },
  hawkeye: {
    name: '호크아이', attr: 'steel', tier: 'unique', faction: 'alchemy', type: 'crew', cost: 3, atk: 3, hp: 3, art: '👁️', keywords: ['stealth'],
    text: '',
  },
  jerso: {
    name: '제르소', attr: 'steel', tier: 'unique', faction: 'alchemy', type: 'crew', cost: 3, atk: 2, hp: 3, art: '🐸',
    text: '등장: 무작위 적 선원 하나는 침에 붙잡혀 다음 턴에 공격할 수 없다.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.freeze(t.uid, 'grab'); },
  },
  maychang: {
    name: '메이', attr: 'bolt', tier: 'unique', faction: 'alchemy', type: 'crew', cost: 3, atk: 2, hp: 4, art: '🐼',
    text: '등장: 무작위 다른 아군 선원에게 체력 +2.',
    onPlay: (g, self) => { const t = g.randomAllyCrew(self.uid); if (t) g.buff(t.uid, 0, 2); },
  },

  // ── 🐒 정글 원숭이 무리 ──
  donkeykong: {
    name: '동키콩', attr: 'grass', tier: 'main', faction: 'monkey', type: 'crew', cost: 4, atk: 3, hp: 5, art: '🦍',
    text: '가슴을 두드리는 정글의 장사. 등장: 다른 아군 선원 모두 공격력 +1.',
    onPlay: (g, self) => { g.buffAll(1, 0); g.buff(self.uid, -1, 0); },
  },
  electivire: {
    name: '에레키블', attr: 'bolt', tier: 'main', faction: 'monkey', type: 'crew', cost: 5, atk: 4, hp: 4, art: '🔌',
    text: '전기를 모으는 유인원 포켓몬. 등장: 🌿가 묻은 적 선원 모두에게 2 피해.',
    onPlay: (g) => g.foe.board.filter((c) => c.mark === 'grass').map((c) => c.uid).forEach((uid) => g.damageCrew(uid, 2)),
  },
  wukong: {
    name: '손오공', attr: 'bolt', tier: 'main', faction: 'monkey', type: 'crew', cost: 6, atk: 5, hp: 5, art: '☁️', keywords: ['charge'],
    text: '제천대성. 등장: 분신으로 꼬마 원숭이(1/1 돌격) 1마리를 부른다.',
    onPlay: (g) => g.summon('monkey', 1),
  },
  kingkong: {
    name: '거프', attr: 'grass', tier: 'main', faction: 'monkey', type: 'crew', cost: 7, atk: 6, hp: 5, art: '👑',
    text: '정글을 다스리는 원숭이 왕. 등장: 꼬마 원숭이(1/1 돌격) 2마리를 부른다.',
    onPlay: (g) => g.summon('monkey', 2),
  },
  kraken: {
    name: '로빈이', attr: 'grass', tier: 'main', faction: 'monkey', type: 'crew', cost: 8, atk: 7, hp: 10, art: '🗿', keywords: ['guard'],
    text: '원숭이들이 받드는 정글의 거대 석상.',
  },
  chimp: {
    name: '장난꾸러기 원숭이', attr: 'grass', tier: 'unique', faction: 'monkey', type: 'crew', cost: 1, atk: 1, hp: 1, art: '🙉', keywords: ['charge'],
    text: '',
  },
  banana: {
    name: '바나나 상인', attr: 'grass', tier: 'unique', faction: 'monkey', type: 'crew', cost: 2, atk: 2, hp: 2, art: '🍌',
    text: '등장: 꼬마 원숭이(1/1 돌격) 1마리를 부른다.',
    onPlay: (g) => g.summon('monkey', 1),
  },
  elekid: {
    name: '에레키드', attr: 'bolt', tier: 'unique', faction: 'monkey', type: 'crew', cost: 2, atk: 2, hp: 2, art: '🐒', keywords: ['charge'],
    text: '',
  },
  coconut: {
    name: '코코넛 투척꾼', attr: 'grass', tier: 'unique', faction: 'monkey', type: 'crew', cost: 3, atk: 2, hp: 4, art: '🥥',
    text: '등장: 무작위 적 선원에게 1 피해.',
    onPlay: (g) => { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 1); },
  },
  troop: {
    name: '원숭이 떼', attr: 'grass', tier: 'unique', faction: 'monkey', type: 'tactic', cost: 3, art: '🙈',
    text: '꼬마 원숭이(1/1 돌격) 2마리를 부른다.',
    effect: (g) => g.summon('monkey', 2),
    ai: (me) => me.board.length <= RULES.boardLimit - 2,
  },

  // ── ⚙️ 태엽 기계단 ──
  vegapunk: {
    name: '베가펑크', attr: 'steel', tier: 'main', faction: 'clock', type: 'crew', cost: 4, atk: 4, hp: 5, art: '🧠',
    text: '천재 과학자. 등장: 아군 성장 선원 모두 공격력 +1, 체력 +1.',
    onPlay: (g) => g.me.board.filter((c) => hasKw(c, 'grow')).forEach((c) => g.buff(c.uid, 1, 1)),
  },
  ironman: {
    name: '아이언맨', attr: 'bolt', tier: 'main', faction: 'clock', type: 'crew', cost: 5, atk: 4, hp: 5, art: '🦸',
    text: '아크 원자로로 움직이는 강철 슈트. 등장: 모든 적 선원에게 1 피해.',
    onPlay: (g) => g.damageAllFoes(1),
  },
  golem: {
    name: '커티프람', attr: 'steel', tier: 'main', faction: 'clock', type: 'crew', cost: 6, atk: 4, hp: 8, art: '🦾', keywords: ['grow'],
    text: '강철로 몸을 짜 맞춘 골렘.',
  },
  optimus: {
    name: '옵티머스 프라임', attr: 'steel', tier: 'main', faction: 'clock', type: 'crew', cost: 7, atk: 6, hp: 7, art: '🚛', keywords: ['charge', 'shield'],
    text: '트럭으로 변신하는 오토봇 대장.',
  },
  bigben: {
    name: '빅벤', attr: 'steel', tier: 'main', faction: 'clock', type: 'crew', cost: 8, atk: 5, hp: 8, art: '🕰️', keywords: ['guard'],
    text: '걸어 다니는 시계탑. 등장: 카드 2장을 뽑는다.',
    onPlay: (g) => g.draw(2),
  },
  cog: {
    name: '톱니 일꾼', attr: 'steel', tier: 'unique', faction: 'clock', type: 'crew', cost: 1, atk: 0, hp: 1, art: '🪛', keywords: ['grow'],
    text: '',
  },
  shielddrone: {
    name: '방패 드론', attr: 'bolt', tier: 'unique', faction: 'clock', type: 'crew', cost: 2, atk: 1, hp: 1, art: '🛸', keywords: ['shield', 'grow'],
    text: '',
  },
  rewind: {
    name: '태엽 재감기', attr: 'steel', tier: 'unique', faction: 'clock', type: 'tactic', cost: 2, art: '🔄',
    text: '아군 성장 선원 모두 공격력 +1, 체력 +1. 카드 1장을 뽑는다.',
    effect: (g) => { g.me.board.filter((c) => hasKw(c, 'grow')).forEach((c) => g.buff(c.uid, 1, 1)); g.draw(1); },
    ai: (me) => me.board.filter((c) => hasKw(c, 'grow')).length >= 2,
  },
  tinker: {
    name: '땜장이', attr: 'steel', tier: 'unique', faction: 'clock', type: 'crew', cost: 3, atk: 2, hp: 2, art: '🛠️',
    text: '등장: 무작위 다른 아군 선원에게 공격력 +2, 체력 +2.',
    onPlay: (g, self) => { const t = g.randomAllyCrew(self.uid); if (t) g.buff(t.uid, 2, 2); },
  },
  bumblebee: {
    name: '범블비', attr: 'steel', tier: 'unique', faction: 'clock', type: 'crew', cost: 3, atk: 3, hp: 2, art: '🚗', keywords: ['charge'],
    text: '',
  },

  // ── 토큰 ──
  monkey: { name: '꼬마 원숭이', attr: 'grass', tier: 'token', faction: 'monkey', type: 'crew', cost: 1, atk: 1, hp: 1, art: '🐵', keywords: ['charge'], text: '' },
  stonewall: { name: '돌벽', attr: 'steel', tier: 'token', faction: 'alchemy', type: 'crew', cost: 0, atk: 0, hp: 3, art: '🗻', keywords: ['guard'], text: '' },
};

// skill: 리더 스킬. 한 턴에 한 번, 바람을 써서 쓴다.
export const FACTIONS = {
  deep: {
    name: '심해 함대',
    emblem: '🐙',
    desc: '수비형. 수호 선원으로 버티고 거대한 함장으로 누른다.',
    skill: {
      name: '산호 갑옷', art: '🪸', cost: 2, target: 'allyCrew',
      text: '아군 선원 하나에게 체력 +2.',
      effect: (g, t) => g.buff(t, 0, 2),
    },
  },
  flame: {
    name: '불꽃 요리단',
    emblem: '🔥',
    desc: '지속 피해형. 적에게 불을 붙여 매 턴 태우고, 요리로 배를 고친다.',
    skill: {
      name: '불씨 던지기', art: '🧯', cost: 3, target: 'foeCrew',
      text: '적 선원 하나에게 불을 붙인다.',
      effect: (g, t) => g.burn(t),
    },
  },
  monkey: {
    name: '정글 원숭이 무리',
    emblem: '🐒',
    desc: '물량형. 원숭이 떼를 불러 갑판을 채우고 한꺼번에 강해진다.',
    skill: {
      name: '휘파람', art: '🎶', cost: 3, summons: true,
      text: '꼬마 원숭이(1/1 돌격) 1마리를 부른다.',
      effect: (g) => g.summon('monkey', 1),
    },
  },
  clock: {
    name: '태엽 기계단',
    emblem: '⚙️',
    desc: '성장형. 약하게 시작하지만 턴마다 태엽이 감겨 점점 강해진다.',
    skill: {
      name: '태엽 감기', art: '🔑', cost: 2, target: 'allyCrew',
      text: '아군 선원 하나에게 공격력 +1.',
      effect: (g, t) => g.buff(t, 1, 0),
    },
  },
  frost: {
    name: '아이스 에이지',
    emblem: '❄️',
    desc: '빙결형. 냉기로 적 선원을 얼려 공격을 막고, 얼어붙은 적을 깨부순다.',
    skill: {
      name: '서리 입김', art: '💠', cost: 2, target: 'foeCrew',
      text: '적 선원 하나를 얼린다. 이미 얼어붙어 있으면 대신 2 피해.',
      effect: (g, t) => { const c = g.foe.board.find((c) => c.uid === t); if (c?.frozen) g.damageCrew(t, 2); else g.freeze(t); },
    },
  },
  alchemy: {
    name: '국가 연금술사',
    emblem: '⚗️',
    desc: '등가교환형. 손패를 바쳐 카드를 강화하고, 연금술사와 동료들이 함께 싸운다.',
    skill: {
      name: '손뼉 연성', art: '🏛️', cost: 3, summons: true, discards: true,
      text: '손패에서 가장 싼 카드 1장을 버리고 돌벽(0/3 수호)을 세운다. 카드 1장을 뽑는다.',
      effect: (g) => { if (g.exchange()) { g.summon('stonewall', 1); g.draw(1); } },
    },
  },
};
