// 덱 규칙. 덱 = { faction, main, cards: { defId: 장수 } }. 메인 1장 + 일반 29장, 같은 일반 카드는 3장까지.
import { CARDS, FACTIONS } from './cards.js';
import { RECOMMENDED } from './decks.js';

export const DECK_SIZE = 30; // 메인 포함
export const MAX_COPIES = 3;
const NORMALS = DECK_SIZE - 1;

const has = (obj, key) => Object.hasOwn(obj, key);
export const countCards = (deck) => Object.values(deck.cards).reduce((n, x) => n + x, 0);

export const mainsOf = (factionId) => Object.keys(CARDS).filter((id) => CARDS[id].tier === 'main' && CARDS[id].faction === factionId);

const fits = (id, factionId) => has(CARDS, id)
  && (CARDS[id].tier === 'common' || (CARDS[id].tier === 'unique' && CARDS[id].faction === factionId));

// 이 해적단 덱에 넣을 수 있는 일반 카드(고유 + 공용).
export const poolFor = (factionId) => Object.keys(CARDS).filter((id) => fits(id, factionId));

// 덱의 문제를 문장으로 돌려준다. 비어 있으면 대전에 쓸 수 있다.
export function validateDeck(deck) {
  if (!has(FACTIONS, deck.faction)) return ['해적단을 골라야 해요.'];
  const errors = [];
  if (!deck.main) errors.push('메인 카드를 골라야 해요.');
  else if (!mainsOf(deck.faction).includes(deck.main)) errors.push('이 해적단의 메인 카드가 아니에요.');
  for (const [id, n] of Object.entries(deck.cards)) {
    if (!has(CARDS, id)) errors.push('지금은 없는 카드가 들어 있어요.');
    else if (!fits(id, deck.faction)) errors.push(`「${CARDS[id].name}」은(는) 이 덱에 넣을 수 없어요.`);
    else if (!Number.isInteger(n) || n < 1) errors.push(`「${CARDS[id].name}」의 장수가 잘못됐어요.`);
    else if (n > MAX_COPIES) errors.push(`「${CARDS[id].name}」은(는) ${MAX_COPIES}장까지만 넣을 수 있어요.`);
  }
  const total = countCards(deck);
  if (total !== NORMALS) errors.push(`일반 카드는 ${NORMALS}장이어야 해요. (지금 ${total}장)`);
  return errors;
}

// 넣은 카드는 그대로 두고, 남은 자리를 고른 메인의 추천 덱으로 채운 새 덱. 그래도 모자라면 싼 카드부터 넣는다.
export function fillDeck(deck) {
  const next = { ...deck, cards: { ...deck.cards } };
  if (!deck.main) return next;
  let room = NORMALS - countCards(next);
  const fillTo = (id, n) => {
    const add = Math.min(room, n - (next.cards[id] || 0));
    if (add <= 0) return;
    next.cards[id] = (next.cards[id] || 0) + add;
    room -= add;
  };
  for (const [id, n] of Object.entries(RECOMMENDED[deck.main]?.cards ?? {})) fillTo(id, n);
  for (const id of poolFor(deck.faction).sort((a, b) => CARDS[a].cost - CARDS[b].cost)) fillTo(id, MAX_COPIES);
  return next;
}
