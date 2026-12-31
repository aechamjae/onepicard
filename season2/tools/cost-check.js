// 카드의 비용 대비 값 점검. 사용: node tools/cost-check.js [--all]
// 선원 점수 = 공격력 + 체력 + 키워드 값 + 효과 값 − (비용 × 2 + 1). 전술 점수 = 효과 값 − (비용 × 2 + 1).
// 목표는 일반 −1 ~ +1, 메인 0 ~ +2. 키워드 값과 효과 값은 어림값이다. 카드를 새로 만들거나 효과를 바꾸면 EFFECT에 값을 적는다.
import { CARDS, FACTIONS } from '../src/cards.js';

export const KW_VALUE = {
  charge: 1, guard: 1, plunder: 1, sneak: 1, reach: 1, elastic: 1, tension: 1, ghost: 2, scorch: 1,
  lifesteal: 1, double: 2, shield: 1, thorns: 1, stealth: 1, grow: 2, slash: 1, tailwind: 1, submerge: 1,
  trade: 0, chill: 1, ripen: 2, devour: 1, spore: 1, odm: 1, devotion: 1, titan: 2,
  exchange: 0, material: 0,
};

// 등장·유언·턴 끝 같은 효과의 값(키워드 말고 카드 글에 적힌 효과).
export const EFFECT = {
  lookout: 2, powder: 2, gunner: 1, harpoon: 2, tide: 1, pearl: 1, abyss: 3, pinball: 2,
  lantern: 3, banshee: 1, phantom: 1, spicy: 2, cook: 1, grill: 2, inferno: 4,
  banana: 2, tamer: 2, kingkong: 4, tinker: 3, iai: 1, sensei: 2, swordsaint: 4,
  surveyor: 2, compass: 2, guildmaster: 4, admiral: 4, navigator: 2, clipper: 3,
  pennykid: 2, bodyguard: 1, shady: 2, mercenary: 1, usurer: 3, armsdealer: 1, vaultkeeper: 2, goldcaptain: 2, changer: 1,
  headnurse: 1, sedative: 2, incisor: 3, chiefsurgeon: 4, anatomist: 2,
  gull: 1, cachalot: 1, ghostrats: 2, skewer: 1, coconut: 1, orangutan: 3,
  frostmage: 2, frostqueen: 4, greenapple: 1, cherry: 2, peach: 1, mango: 2, orchardboss: 3, mandarin: 1, lemon: 2,
  panda: 1, elephant: 2, culturist: 2, mykos: 3, troll: 1,
  sasha: 1, jean: 1, hange: 2, armin: 2, erwin: 2,
  fuery: 1, hughes: 1, hawkeye: 3, winry: 3, edward: 2, armstrong: 2, kimblee: 2, mustang: 4,
};

// 전술의 효과 값. 기준: 고른 적 1 피해 1.5, 무작위 적 1 피해 1, 모든 적 1 피해 4, 카드 1장 2.5, 선체 회복 1당 0.7,
// 아군 공격력 1.3, 체력 1, 바로 공격 3, 보호막 1, 얼리기·묶기 2.5, 불붙이기 2.5(모두에게 5), 모두 얼리기 6, 아군 모두는 2.5명으로 친다.
// 계획의 첫 기준(모든 적 2.5, 카드 2)으로는 시즌1의 광역·뽑기 전술이 모두 −3 밑이라 올려 잡았다.
const T = { aim: 1.5, rand: 1, all: 4, draw: 2.5, heal: 0.7, atk: 1.3, hp: 1, ready: 3, shield: 1, stun: 2.5, burn: 2.5, burnAll: 5, freezeAll: 6, team: 2.5 };
Object.assign(EFFECT, {
  laundry: 2, icefisher: 2, thunderdrum: 1, stormship: 2.5, herbalist: 1, vine: 1, fireship: 3,
  firebomb: T.aim + T.burn, cannon: 3 * T.aim, volcano: 6.5, hotpot: T.all + T.burnAll,
  barrel: T.aim + T.draw, anchor: T.stun + T.draw, tsunami: 3 * T.all,
  icicle: 3, icetrap: T.aim + T.stun, blizzard: T.all + T.freezeAll,
  boltarrow: 4 * T.rand, map: 2 * T.draw + 2 * T.heal, overclock: 3 * T.atk + T.ready,
  bananapeel: T.stun, drum: T.team * (T.atk + T.hp), feast: T.team * 2 * T.hp + 3 * T.heal,
  amulet: T.shield + T.draw, oil: T.atk + T.draw, supply: 3 * T.heal + T.draw, volley: 2 * T.all,
});

export function score(id) {
  const d = CARDS[id];
  const kw = (d.keywords || []).reduce((n, k) => n + (KW_VALUE[k] ?? 0), 0);
  const body = d.type === 'crew' ? d.atk + d.hp + kw : 0;
  return Math.round((body + (EFFECT[id] ?? 0) - (d.cost * 2 + 1)) * 100) / 100;
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  const all = process.argv.includes('--all');
  const range = (d) => (d.tier === 'main' ? [0, 2] : [-1, 1]);
  const rows = Object.keys(CARDS)
    .filter((id) => CARDS[id].tier !== 'token')
    .map((id) => [id, score(id)])
    .filter(([id, sc]) => all || sc < range(CARDS[id])[0] || sc > range(CARDS[id])[1])
    .sort((a, b) => a[1] - b[1]);
  for (const [id, sc] of rows) {
    const d = CARDS[id];
    const home = d.tier === 'common' ? '공용' : FACTIONS[d.faction].name;
    const stat = d.type === 'crew' ? `${d.atk}/${d.hp}` : '전술';
    console.log(`${sc > 0 ? '+' : ''}${sc}\t${d.name} (${home}) ${d.cost}비용 ${stat} ${(d.keywords || []).join(',')}`);
  }
  if (!all) console.log(rows.length ? `범위 밖 ${rows.length}장` : '모든 카드가 목표 안');
}
