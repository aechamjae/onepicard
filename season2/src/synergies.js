// 시너지: 정해진 두 선원이 내 갑판에 함께 있게 되는 순간 한 판에 한 번 발동한다. 배열 순서가 발동 순서다.
// { id, a: defId, b: defId, name, text, effect: (g, crewA, crewB) => {} }
import { topFoe, pickFoes } from './cards.js';

export const SYNERGIES = [
  // ── 🔥 불꽃 요리단 ──
  { id: 'usopp', a: 'usopp', b: 'spicer', name: '필살 초록섬', text: '향신료로 자극한 씨앗이 적 갑판에서 한꺼번에 자란다. 모든 적 선원에게 1 피해.', effect: (g) => g.damageAllFoes(1) },
  { id: 'sanji', a: 'sanji', b: 'flambe', name: '디아블 잠브', text: '플람베 불로 다리를 달군다. 상디의 공격력 +3.', effect: (g, a) => g.buff(a.uid, 3, 0) },
  { id: 'chopper', a: 'chopper', b: 'herbalist', name: '럼블볼', text: '캐 온 약초로 럼블볼을 만들어 삼킨다. 쵸파에게 공격력 +2, 체력 +2.', effect: (g, a) => g.buff(a.uid, 2, 2) },
  { id: 'ace', a: 'ace', b: 'sabo', name: '형제의 잔', text: '의형제가 다시 나란히 서서 서로를 북돋운다. 두 선원 모두 공격력 +2.', effect: (g, a, b) => { g.buff(a.uid, 2, 0); g.buff(b.uid, 2, 0); } },
  { id: 'inferno', a: 'inferno', b: 'cook', name: '발라티에', text: '주방장이 나서자 식당 요리사 파티도 칼을 들고 싸운다. 파티가 공격력 +3을 얻고 이번 턴에 바로 공격할 수 있다.', effect: (g, a, b) => { g.buff(b.uid, 3, 0); g.ready(b.uid); } },

  // ── 🐙 심해 함대 ──
  { id: 'jinbe', a: 'jinbe', b: 'hachi', name: '태양 해적단', text: '같은 배를 탔던 어인 동료가 다시 손을 잡는다. 두 선원 모두 공격력 +1, 체력 +1.', effect: (g, a, b) => { g.buff(a.uid, 1, 1); g.buff(b.uid, 1, 1); } },
  { id: 'cachalot', a: 'cachalot', b: 'tom', name: '톰즈 워커즈', text: '조선공 톰이 배를 튼튼하게 고친다. 향유고래 순양함에게 체력 +3과 보호막.', effect: (g, a) => { g.buff(a.uid, 0, 3); g.shield(a.uid); } },
  { id: 'flotsam', a: 'flotsam', b: 'ursula', name: '불쌍한 영혼', text: '우르술라가 가리킨 적을 두 뱀장어가 함께 지진다. 공격력이 가장 높은 적 선원에게 3 피해.', effect: (g) => { const t = topFoe(g); if (t) g.damageCrew(t.uid, 3); } },
  { id: 'abyss', a: 'abyss', b: 'crocus', name: '쌍둥이 곶', text: '오랫동안 라분을 돌봐 온 등대지기 의사가 상처를 고친다. 라분의 체력을 모두 회복하고 보호막.', effect: (g, a) => { a.hp = Math.max(a.hp, a.maxHp); g.shield(a.uid); } },
  { id: 'seakraken', a: 'seakraken', b: 'smelt', name: '크라켄을 풀어라!', text: '얼음 창에 꿰인 적을 촉수가 붙잡아 얼린다. 무작위 적 선원 하나를 얼린다.', effect: (g) => { const t = g.randomFoeCrew(); if (t) g.freeze(t.uid); } },

  // ── ❄️ 아이스 에이지 ──
  { id: 'scrat', a: 'scrat', b: 'scratte', name: '내 도토리!', text: '둘이 도토리를 두고 다투다 얼음판이 갈라진다. 얼어붙은 적 선원 모두에게 2 피해.', effect: (g) => g.foe.board.filter((c) => c.frozen).map((c) => c.uid).forEach((uid) => g.damageCrew(uid, 2)) },
  { id: 'sid', a: 'sid', b: 'manny', name: '우린 한 무리', text: '사고뭉치 시드를 매니가 또 지켜 준다. 두 선원 모두 보호막.', effect: (g, a, b) => { g.shield(a.uid); g.shield(b.uid); } },
  { id: 'diego', a: 'diego', b: 'shira', name: '검치호의 사냥', text: '서로 짝이 된 두 검치호가 함께 덮친다. 두 선원 모두 이번 턴에 바로 공격할 수 있다.', effect: (g, a, b) => { g.ready(a.uid); g.ready(b.uid); } },
  { id: 'frostqueen', a: 'frostqueen', b: 'camel', name: '아이스 에이지', text: '캐멀을 타고 다가가 적 하나를 더 얼린다. 무작위 적 선원 하나를 얼린다.', effect: (g) => { const t = g.randomFoeCrew(); if (t) g.freeze(t.uid); } },
  { id: 'jarul', a: 'jarul', b: 'jorul', name: '엘바프의 전설', text: '거인 해적단을 함께 이끌던 두 선장이 나란히 선다. 두 선원 모두 체력 +3.', effect: (g, a, b) => { g.buff(a.uid, 0, 3); g.buff(b.uid, 0, 3); } },

  // ── ⚗️ 국가 연금술사 ──
  { id: 'edward', a: 'edward', b: 'winry', name: '등가교환이다!', text: '정비사 윈리가 망가진 의수를 고친다. 에드의 체력을 모두 회복하고 보호막.', effect: (g, a) => { a.hp = Math.max(a.hp, a.maxHp); g.shield(a.uid); } },
  { id: 'armstrong', a: 'armstrong', b: 'ross', name: '대대로 내려온 비기', text: '부하 로스 소위가 앞장서 소령을 지킨다. 암스트롱에게 보호막. 로스의 공격력 +2.', effect: (g, a, b) => { g.shield(a.uid); g.buff(b.uid, 2, 0); } },
  { id: 'kimblee', a: 'kimblee', b: 'jerso', name: '아름다운 폭발음', text: '제르소가 끈끈한 침으로 붙잡은 적을 킴블리가 터뜨린다. 공격력이 가장 높은 적 선원에게 2 피해를 주고, 다음 턴에 공격할 수 없게 한다.', effect: (g) => { const t = topFoe(g); if (t) { g.damageCrew(t.uid, 2); g.freeze(t.uid, 'grab'); } } },
  { id: 'alphonse', a: 'alphonse', b: 'maychang', name: '연단술', text: '메이가 연단술로 돕고 알이 메이를 지킨다. 알의 체력 +3. 메이에게 보호막.', effect: (g, a, b) => { g.buff(a.uid, 0, 3); g.shield(b.uid); } },
  { id: 'mustang', a: 'mustang', b: 'hawkeye', name: '매의 눈', text: '부관 호크아이가 뒤를 지키며 가장 위험한 적을 쏜다. 공격력이 가장 높은 적 선원에게 3 피해.', effect: (g) => { const t = topFoe(g); if (t) g.damageCrew(t.uid, 3); } },

  // ── 🐒 정글 원숭이 무리 ──
  { id: 'donkeykong', a: 'donkeykong', b: 'banana', name: '바나나는 내 거야!', text: '좋아하는 바나나를 먹고 힘이 솟는다. 동키콩에게 공격력 +2, 체력 +2.', effect: (g, a) => g.buff(a.uid, 2, 2) },
  { id: 'electivire', a: 'electivire', b: 'elekid', name: '10만 볼트', text: '어린 에레키드가 모은 전기를 에레키블이 한꺼번에 쏟는다. 무작위 적 선원에게 1 피해를 세 번.', effect: (g) => { for (let i = 0; i < 3; i++) { const t = g.randomFoeCrew(); if (t) g.damageCrew(t.uid, 1); } } },
  { id: 'wukong', a: 'wukong', b: 'fogscout', name: '근두운', text: '척후병이 피운 안개구름을 타고 다시 덮친다. 손오공이 보호막을 얻고 이번 턴에 바로 공격할 수 있다.', effect: (g, a) => { g.shield(a.uid); g.ready(a.uid); } },
  { id: 'kingkong', a: 'kingkong', b: 'chimp', name: '사랑의 주먹', text: '말썽쟁이를 손주처럼 혹독하게 단련시킨다. 장난꾸러기 원숭이에게 공격력 +3, 체력 +3.', effect: (g, a, b) => g.buff(b.uid, 3, 3) },
  { id: 'kraken', a: 'kraken', b: 'coconut', name: '석상의 가호', text: '공양을 받은 석상이 배를 지켜 준다. 내 배의 선체를 5 회복한다.', effect: (g) => g.healShip(5) },

  // ── ⚙️ 태엽 기계단 ──
  { id: 'vegapunk', a: 'vegapunk', b: 'cog', name: '과학의 힘', text: '가장 단순한 기계를 걸작으로 고쳐 놓는다. 톱니 일꾼에게 공격력 +2, 체력 +2.', effect: (g, a, b) => g.buff(b.uid, 2, 2) },
  { id: 'ironman', a: 'ironman', b: 'shielddrone', name: '리펄서 레이', text: '드론이 표적을 잡아 주면 양손에서 광선을 쏜다. 서로 다른 무작위 적 선원 둘에게 2 피해.', effect: (g) => pickFoes(g, 2).forEach((uid) => g.damageCrew(uid, 2)) },
  { id: 'golem', a: 'golem', b: 'tinker', name: '슈퍼!', text: '땜장이가 새 무기를 달아 준다. 커티프람에게 공격력 +2, 체력 +2.', effect: (g, a) => g.buff(a.uid, 2, 2) },
  { id: 'optimus', a: 'optimus', b: 'bumblebee', name: '오토봇, 출동!', text: '부하 범블비가 길을 열어 주자 대장이 전속력으로 들이받는다. 옵티머스 프라임의 공격력 +3.', effect: (g, a) => g.buff(a.uid, 3, 0) },
  { id: 'bigben', a: 'bigben', b: 'lookout', name: '종소리', text: '감시병이 꼭대기에서 종을 울려 적을 얼빠지게 한다. 서로 다른 무작위 적 선원 둘은 다음 턴에 공격할 수 없다.', effect: (g) => pickFoes(g, 2).forEach((uid) => g.freeze(uid, 'grab')) },

  // ── 공용끼리 ──
  { id: 'birds', a: 'gull', b: 'parrot', name: '새 정찰대', text: '두 새가 앞바다를 살피고 온다. 카드 1장을 뽑는다.', effect: (g) => g.draw(1) },
  { id: 'training', a: 'veteran', b: 'deckhand', name: '일 배우기', text: '선배가 일을 가르친다. 갑판 견습생에게 공격력 +2, 체력 +2.', effect: (g, a, b) => g.buff(b.uid, 2, 2) },
  { id: 'drydock', a: 'carpenter', b: 'turtle', name: '철갑 수리', text: '목수가 철갑을 덧댄다. 거북 철갑선에게 체력 +2와 보호막.', effect: (g, a, b) => { g.buff(b.uid, 0, 2); g.shield(b.uid); } },
  { id: 'fishthief', a: 'shipcat', b: 'icefisher', name: '생선 도둑', text: '고양이가 갓 낚은 생선을 훔쳐 먹는다. 뱃고양이에게 공격력 +2, 체력 +2.', effect: (g, a) => g.buff(a.uid, 2, 2) },
  { id: 'spikes', a: 'cactus', b: 'puffer', name: '가시밭', text: '갑판이 가시로 뒤덮인다. 모든 적 선원에게 1 피해.', effect: (g) => g.damageAllFoes(1) },
  { id: 'sabotage', a: 'fogscout', b: 'fuse', name: '몰래 폭파', text: '척후병이 안개로 가린 사이 적 배에 폭약을 붙인다. 적 배에 3 피해.', effect: (g) => g.damageFoeShip(3) },
  { id: 'doublewall', a: 'sentinel', b: 'chainguard', name: '이중 방벽', text: '집게발과 쇠사슬을 엮어 막아선다. 두 선원 모두 체력 +2.', effect: (g, a, b) => { g.buff(a.uid, 0, 2); g.buff(b.uid, 0, 2); } },
  { id: 'kindling', a: 'ember', b: 'grill', name: '불씨 옮기기', text: '잿불을 화로에 옮겨 키운다. 무작위 적 선원에게 불을 붙인다.', effect: (g) => { const t = g.randomFoeCrew(); if (t) g.burn(t.uid); } },
  { id: 'swordduet', a: 'twins', b: 'boltsword', name: '칼춤', text: '세 칼이 한 적에게 모인다. 공격력이 가장 높은 적 선원에게 3 피해.', effect: (g) => { const t = topFoe(g); if (t) g.damageCrew(t.uid, 3); } },
  { id: 'elders', a: 'gorilla', b: 'orangutan', name: '유인원 모임', text: '어른들이 모이자 새끼도 따라온다. 꼬마 원숭이(1/1 돌격) 1마리를 부른다.', effect: (g) => g.summon('monkey', 1) },
];
