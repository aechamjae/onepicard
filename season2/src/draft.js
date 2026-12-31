// 드래프트: 메인 3장 중 1장, 이어서 일반 카드 3장 중 1장씩 29번 고른다.
// 상태 = { faction, main, cards, offer }. offer가 null이면 다 고른 것이고, 그대로 덱으로 쓸 수 있다.
import { CARDS } from './cards.js';
import { RECOMMENDED } from './decks.js';
import { SYNERGIES } from './synergies.js';
import { DECK_SIZE, MAX_COPIES, countCards, mainsOf, poolFor } from './deck.js';

const OFFER = 3;
const PARTNER_WEIGHT = 2; // 고른 메인의 짝은 두 배 자주 나온다

const isPartner = (main, id) => SYNERGIES.some((y) => (y.a === main && y.b === id) || (y.b === main && y.a === id));

// 가중치대로 겹치지 않게 뽑는다.
function sample(ids, weight, rng) {
  const left = [...ids];
  const out = [];
  while (out.length < OFFER && left.length) {
    let r = rng() * left.reduce((n, id) => n + weight(id), 0);
    let i = 0;
    while (i < left.length - 1 && (r -= weight(left[i])) >= 0) i++;
    out.push(...left.splice(i, 1));
  }
  return out;
}

export const startDraft = (faction, rng = Math.random) => ({ faction, main: null, cards: {}, offer: sample(mainsOf(faction), () => 1, rng) });

// 후보 중 하나를 고른 다음 상태. 후보에 없는 카드면 그대로 돌려준다.
export function pickDraft(draft, defId, rng = Math.random) {
  if (!draft.offer?.includes(defId)) return draft;
  const next = draft.main
    ? { ...draft, cards: { ...draft.cards, [defId]: (draft.cards[defId] || 0) + 1 } }
    : { ...draft, main: defId };
  const pool = poolFor(next.faction).filter((id) => (next.cards[id] || 0) < MAX_COPIES);
  next.offer = countCards(next) >= DECK_SIZE - 1 ? null : sample(pool, (id) => (isPartner(next.main, id) ? PARTNER_WEIGHT : 1), rng);
  return next;
}

// AI가 고른 덱. 메인은 아무거나, 일반 카드는 그 메인의 추천 덱을 닮게 고른다.
export function autoDraft(faction, rng = Math.random) {
  let draft = startDraft(faction, rng);
  draft = pickDraft(draft, draft.offer[0], rng);
  const { main } = draft;
  const wanted = RECOMMENDED[main]?.cards ?? {};
  const atCost = (cards, cost) => Object.entries(cards).reduce((n, [id, k]) => n + (CARDS[id]?.cost === cost ? k : 0), 0);
  while (draft.offer) {
    const score = (id) => {
      const { cost } = CARDS[id];
      const crowded = atCost(draft.cards, cost) >= atCost(wanted, cost);
      return (wanted[id] || 0) * 2 + (isPartner(main, id) ? 3 : 0) - (crowded ? 1 : 0);
    };
    const best = draft.offer.reduce((a, b) => (score(b) > score(a) ? b : a));
    draft = pickDraft(draft, best, rng);
  }
  return { faction, main, cards: draft.cards };
}
