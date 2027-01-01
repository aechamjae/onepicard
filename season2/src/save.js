// 시즌2 저장: 모은 메인, 뽑기권, 짠 덱, 고르던 드래프트. 이 브라우저(localStorage)에만 남는다.
// 바꾸는 함수는 받은 save를 고치지 않고, 저장까지 한 뒤 새 save를 돌려준다. 바뀐 것이 없으면 받은 save를 그대로 돌려준다.
import { FACTIONS } from './cards.js';
import { DECK_SIZE, MAX_COPIES, countCards, mainsOf, poolFor } from './deck.js';

const KEY = 's2:save';
const DECKS_PER_FACTION = 5;
const COUPON = 'vvvvvv'; // 개발자 쿠폰: 모든 메인 카드

let memory = null; // 저장소에 쓰지 못한 최신 값. 게임이 켜져 있는 동안만 남는다

function write(save) {
  const json = JSON.stringify(save);
  try {
    localStorage.setItem(KEY, json);
    memory = null;
  } catch {
    memory = json;
  }
  return save;
}

function read() {
  try { return JSON.parse(memory ?? localStorage.getItem(KEY)); } catch { return null; }
}

// ── 저장 값 확인 ──
// 깨진 값, 지금은 없는 카드를 걸러 낸다.

const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const list = (x) => (Array.isArray(x) ? x : []);
const isFaction = (id) => typeof id === 'string' && Object.hasOwn(FACTIONS, id);
const allMains = () => Object.keys(FACTIONS).flatMap(mainsOf);

function cleanDeck(raw) {
  if (!isObject(raw) || !isFaction(raw.faction)) return null;
  const pool = poolFor(raw.faction);
  const cards = Object.entries(isObject(raw.cards) ? raw.cards : {})
    .filter(([id, n]) => pool.includes(id) && Number.isInteger(n) && n > 0)
    .map(([id, n]) => [id, Math.min(n, MAX_COPIES)]);
  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    name: typeof raw.name === 'string' && raw.name ? raw.name : '내 덱',
    faction: raw.faction,
    main: mainsOf(raw.faction).includes(raw.main) ? raw.main : null,
    cards: Object.fromEntries(cards),
  };
}

function newId(decks) {
  for (let n = decks.length + 1; ; n++) if (!decks.some((d) => d.id === `d${n}`)) return `d${n}`;
}

function cleanDecks(raw) {
  const decks = [];
  for (const deck of list(raw).map(cleanDeck)) {
    if (!deck) continue;
    if (!deck.id || decks.some((d) => d.id === deck.id)) deck.id = newId(decks);
    decks.push(deck);
  }
  return decks;
}

// 드래프트는 하나라도 맞지 않으면 이어서 할 수 없으니 버린다.
function cleanDraft(raw) {
  if (!isObject(raw) || !isFaction(raw.faction) || !isObject(raw.cards)) return null;
  const { faction, main, cards, offer } = raw;
  const mains = mainsOf(faction);
  const pool = poolFor(faction);
  if (main !== null && !mains.includes(main)) return null;
  if (!Object.entries(cards).every(([id, n]) => pool.includes(id) && Number.isInteger(n) && n > 0 && n <= MAX_COPIES)) return null;
  const total = countCards(raw);
  if (main === null && total) return null;
  if (total === DECK_SIZE - 1) return offer === null ? { faction, main, cards, offer } : null;
  const choices = main === null ? mains : pool;
  if (total > DECK_SIZE - 1 || !list(offer).length || !offer.every((id) => choices.includes(id))) return null;
  return { faction, main, cards, offer };
}

export function loadSave() {
  const parsed = read();
  const raw = isObject(parsed) ? parsed : {};
  const mains = allMains();
  return {
    v: 1,
    owned: [...new Set(list(raw.owned))].filter((id) => mains.includes(id)),
    allCards: raw.allCards === true,
    freeUsed: [...new Set(list(raw.freeUsed))].filter(isFaction),
    tickets: Number.isInteger(raw.tickets) && raw.tickets > 0 ? raw.tickets : 0,
    decks: cleanDecks(raw.decks),
    draft: cleanDraft(raw.draft),
  };
}

// ── 수집 ──

export const ownsMain = (save, id) => allMains().includes(id) && (save.allCards || save.owned.includes(id));

// AI에게 이겼을 때. 모두 모았으면 뽑기권을 주지 않는다.
export function addWin(save) {
  if (allMains().every((id) => ownsMain(save, id))) return save;
  return write({ ...save, tickets: save.tickets + 1 });
}

// 아직 없는 메인 하나를 뽑는다. 해적단의 첫 무료 뽑기를 먼저 쓴다. 뽑을 수 없으면 mainId는 null.
export function drawMain(save, factionId, rng = Math.random) {
  const left = mainsOf(factionId).filter((id) => !ownsMain(save, id));
  const free = !save.freeUsed.includes(factionId);
  if (!left.length || (!free && save.tickets < 1)) return { save, mainId: null };
  const mainId = left[Math.floor(rng() * left.length)];
  const next = { ...save, owned: [...save.owned, mainId] };
  if (free) next.freeUsed = [...save.freeUsed, factionId];
  else next.tickets = save.tickets - 1;
  return { save: write(next), mainId };
}

export function redeem(save, code) {
  if (String(code ?? '').trim() !== COUPON) return { save, ok: false };
  return { save: write({ ...save, allCards: true }), ok: true };
}

// 모은 것만 지운다. 짠 덱과 고르던 드래프트는 남는다.
export const resetCollection = (save) => write({ ...save, owned: [], allCards: false, freeUsed: [], tickets: 0 });

// ── 덱과 드래프트 ──

// 덜 짠 덱도 저장한다. id가 같은 덱은 덮어쓰고, 없으면 맨 뒤에 새로 붙인다.
export function putDeck(save, deck) {
  const next = cleanDeck(deck);
  if (!next) return save;
  const others = save.decks.filter((d) => d.id !== next.id && d.faction === next.faction);
  if (others.length >= DECKS_PER_FACTION) return save;
  if (!next.id) next.id = newId(save.decks);
  const known = save.decks.some((d) => d.id === next.id);
  return write({ ...save, decks: known ? save.decks.map((d) => (d.id === next.id ? next : d)) : [...save.decks, next] });
}

export const removeDeck = (save, id) => write({ ...save, decks: save.decks.filter((d) => d.id !== id) });

export const setDraft = (save, draft) => write({ ...save, draft });
