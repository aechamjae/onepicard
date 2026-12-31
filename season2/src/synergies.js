// 시너지: 정해진 두 선원이 내 갑판에 함께 있게 되는 순간 한 판에 한 번 발동한다. 배열 순서가 발동 순서다.
// { id, a: defId, b: defId, name, text, effect: (g, crewA, crewB) => {} }
const topFoe = (g) => g.foe.board.filter((c) => !c.stealth && !c.submerged).sort((x, y) => y.atk - x.atk)[0];

export const SYNERGIES = [
  // ── 공용끼리 ──
  { id: 'birds', a: 'gull', b: 'parrot', name: '하늘 정찰대', text: '두 새가 앞바다를 살피고 온다. 카드 1장을 뽑는다.', effect: (g) => g.draw(1) },
  { id: 'training', a: 'veteran', b: 'deckhand', name: '현장 교육', text: '선배가 일을 가르친다. 갑판 견습생에게 공격력 +2, 체력 +2.', effect: (g, a, b) => g.buff(b.uid, 2, 2) },
  { id: 'drydock', a: 'carpenter', b: 'turtle', name: '철갑 수리', text: '목수가 철갑을 덧댄다. 거북 철갑선에게 체력 +2와 보호막.', effect: (g, a, b) => { g.buff(b.uid, 0, 2); g.shield(b.uid); } },
  { id: 'fishthief', a: 'shipcat', b: 'icefisher', name: '생선 도둑', text: '고양이가 갓 낚은 생선을 훔쳐 먹는다. 뱃고양이에게 공격력 +2, 체력 +2.', effect: (g, a) => g.buff(a.uid, 2, 2) },
  { id: 'spikes', a: 'cactus', b: 'puffer', name: '가시밭', text: '갑판이 가시로 뒤덮인다. 모든 적 선원에게 1 피해.', effect: (g) => g.damageAllFoes(1) },
  { id: 'sabotage', a: 'fogscout', b: 'fuse', name: '안개 속 폭파', text: '척후병이 안개로 가린 사이 적 배에 폭약을 붙인다. 적 배에 3 피해.', effect: (g) => g.damageFoeShip(3) },
  { id: 'doublewall', a: 'sentinel', b: 'chainguard', name: '이중 방벽', text: '집게발과 쇠사슬을 엮어 막아선다. 두 선원 모두 체력 +2.', effect: (g, a, b) => { g.buff(a.uid, 0, 2); g.buff(b.uid, 0, 2); } },
  { id: 'kindling', a: 'ember', b: 'grill', name: '불씨 옮기기', text: '잿불을 화로에 옮겨 키운다. 무작위 적 선원에게 불을 붙인다.', effect: (g) => { const t = g.randomFoeCrew(); if (t) g.burn(t.uid); } },
  { id: 'swordduet', a: 'twins', b: 'boltsword', name: '합동 검무', text: '세 칼이 한 적에게 모인다. 공격력이 가장 높은 적 선원에게 3 피해.', effect: (g) => { const t = topFoe(g); if (t) g.damageCrew(t.uid, 3); } },
  { id: 'elders', a: 'gorilla', b: 'orangutan', name: '숲의 어른들', text: '어른들이 모이자 새끼도 따라온다. 꼬마 원숭이(1/1 돌격) 1마리를 부른다.', effect: (g) => g.summon('monkey', 1) },
];
