// 🃏 덱 고르기와 덱 짜기 화면. 규칙은 deck.js, 저장은 save.js에 맡긴다.
import { CARDS, FACTIONS } from './cards.js';
import { ATTRS, REACTIONS } from './attrs.js';
import { SYNERGIES } from './synergies.js';
import { RECOMMENDED } from './decks.js';
import { DECK_SIZE, MAX_COPIES, countCards, fillDeck, mainsOf, poolFor, validateDeck } from './deck.js';
import { loadSave, ownsMain, putDeck, removeDeck } from './save.js';
import { $, cardEl, inspectCard, holdable, toast, josa } from './ui-card.js';
import { openGacha } from './ui-gacha.js';

const LIMIT = 5; // 해적단마다 저장할 수 있는 덱 수(save.js와 같다)

let faction = null;
let opts = {};
let deck = null; // 고치는 중인 덱
let savedJson = ''; // 마지막으로 저장한 모습. 다르면 나갈 때 묻는다
let filter = { attr: 'all', cost: 'all' }; // attr: 'main' | 'all' | 속성
let infoTab = false; // 오른쪽 아래: 카드 목록 | 반응·시너지

const byCost = (a, b) => CARDS[a].cost - CARDS[b].cost || CARDS[a].name.localeCompare(CARDS[b].name);
const total = (d) => countCards(d) + (d.main ? 1 : 0);
export const isPartner = (a, b) => SYNERGIES.some((y) => (y.a === a && y.b === b) || (y.a === b && y.b === a));

// ── 덱의 요약. 드래프트 화면도 함께 쓴다 ──

// 이 덱 안에서 낼 수 있는 반응. 선원은 공격으로, 적을 고르는 전술은 효과로 속성을 묻힌다.
export function reactionsIn(d) {
  const attrs = new Set([d.main, ...Object.keys(d.cards)].filter(Boolean).map((id) => CARDS[id])
    .filter((c) => c.type === 'crew' || c.target === 'foeCrew').map((c) => c.attr));
  return Object.entries(REACTIONS).filter(([, r]) => attrs.has(r.mark) && attrs.has(r.attr)).map(([id]) => id);
}

// 시너지: 완성된 것(done)과 한쪽만 있는 것(missing). 이 덱에 넣을 수 없는 짝은 뺀다.
export function synergiesIn(d) {
  const has = (id) => id === d.main || d.cards[id] > 0;
  const pool = poolFor(d.faction);
  const can = (id) => has(id) || pool.includes(id);
  const done = SYNERGIES.filter((y) => has(y.a) && has(y.b));
  const missing = SYNERGIES.filter((y) => has(y.a) !== has(y.b) && can(y.a) && can(y.b));
  return { done, missing };
}

export function curveHtml(d) {
  const bins = Array(8).fill(0); // 0~6, 7 이상
  for (const [id, n] of [...(d.main ? [[d.main, 1]] : []), ...Object.entries(d.cards)]) bins[Math.min(7, CARDS[id].cost)] += n;
  const max = Math.max(4, ...bins);
  return bins.map((n, c) => `<span title="비용 ${c}${c === 7 ? ' 이상' : ''}: ${n}장"><b>${n || ''}</b><i style="height:${(n / max) * 100}%"></i><small>${c}${c === 7 ? '+' : ''}</small></span>`).join('');
}

export const reactionsHtml = (d) => reactionsIn(d).map((id) => {
  const r = REACTIONS[id];
  return `<span class="re" title="${r.text}">${ATTRS[r.mark].icon}←${ATTRS[r.attr].icon} <b>${r.name}</b></span>`;
}).join('') || '<span class="none">아직 낼 수 있는 반응이 없어요.</span>';

export function synergiesHtml(d) {
  const { done, missing } = synergiesIn(d);
  const has = (id) => id === d.main || d.cards[id] > 0;
  const line = (y, cls) => `<div class="syn ${cls}" title="${y.text}">🔗 <b>${y.name}</b> ${[y.a, y.b].map((id) => (has(id) ? CARDS[id].name : `<em>${CARDS[id].name}</em>`)).join(' + ')}</div>`;
  return done.map((y) => line(y, 'done')).join('') + missing.map((y) => line(y, 'missing')).join('')
    || '<span class="none">시너지가 될 카드가 아직 없어요.</span>';
}

// ── 덱 고르기 ──

// onPlay(deck): 대전에 쓸 덱을 골랐을 때. allowRecommended: 추천 덱도 고를 수 있게 한다(친구와 대결).
export function openDecks(factionId, { onPlay, onBack = () => {}, allowRecommended = false, who = '', playLabel = '⚔️ 대전' } = {}) {
  faction = factionId;
  opts = { onPlay, onBack, allowRecommended, who, playLabel };
  renderDecks();
  $('build').hidden = true;
  $('decks').hidden = false;
}

export function closeDecks() {
  $('decks').hidden = true;
  $('build').hidden = true;
  $('build-leave').hidden = true;
}

// 대전에 쓸 수 없는 이유. 쓸 수 있으면 null.
function whyNot(save, d) {
  if (d.main && !ownsMain(save, d.main)) return '이 메인 카드가 아직 없어요.';
  return validateDeck(d)[0] ?? null;
}

function playWith(d) {
  closeDecks();
  opts.onPlay({ faction: d.faction, main: d.main, cards: { ...d.cards }, name: d.name });
}

function renderDecks() {
  const save = loadSave();
  const f = FACTIONS[faction];
  $('decks-title').textContent = `${opts.who ? `${opts.who} · ` : ''}${f.emblem} ${f.name}`;
  $('decks-gacha').textContent = `🎁 뽑기 · ${save.tickets}장`;
  const box = $('decks-list');
  box.innerHTML = '';
  const mine = save.decks.filter((d) => d.faction === faction);
  for (const d of mine) {
    const why = whyNot(save, d);
    const tile = deckTile(d, why);
    const acts = tile.querySelector('.tile-acts');
    acts.append(button('tile-play', opts.playLabel, () => playWith(d), !!why));
    acts.append(button('tile-edit ghost', '✏️ 고치기', () => openBuild(d)));
    const del = button('tile-del ghost', '🗑️', () => {
      if (!del.classList.contains('sure')) { del.classList.add('sure'); del.textContent = '정말 지우기'; return; }
      removeDeck(loadSave(), d.id);
      renderDecks();
    });
    del.setAttribute('aria-label', '덱 지우기');
    acts.append(del);
    box.append(tile);
  }
  if (mine.length < LIMIT) {
    const add = button('deck-new', `<span>＋</span>새 덱 짜기<small>${mine.length} / ${LIMIT}</small>`, () => openBuild({ faction, main: null, cards: {}, name: `내 덱 ${mine.length + 1}` }));
    add.id = 'deck-new';
    box.append(add);
  }
  const rec = $('decks-rec');
  rec.innerHTML = '';
  $('decks-rec-title').hidden = !opts.allowRecommended;
  if (!opts.allowRecommended) return;
  for (const main of mainsOf(faction).filter((id) => RECOMMENDED[id])) {
    const d = { faction, main, cards: RECOMMENDED[main].cards, name: CARDS[main].name };
    const tile = deckTile(d, null);
    tile.classList.add('rec');
    tile.querySelector('.tile-acts').append(button('tile-play', opts.playLabel, () => playWith(d)));
    rec.append(tile);
  }
}

function button(cls, html, onclick, disabled = false) {
  const b = document.createElement('button');
  b.className = cls;
  b.innerHTML = html;
  b.onclick = onclick;
  b.disabled = disabled;
  return b;
}

const escape = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function deckTile(d, why) {
  const el = document.createElement('div');
  el.className = `deck-tile f-${d.faction}`;
  el.innerHTML = `<div class="tile-art">${d.main ? CARDS[d.main].art : '❔'}</div>
    <div class="tile-info"><b>${escape(d.name)}</b><span>★ ${d.main ? CARDS[d.main].name : '메인 없음'} · ${total(d)}/${DECK_SIZE}</span>
      ${why ? `<span class="why">${why}</span>` : ''}</div>
    <div class="tile-acts"></div>`;
  return el;
}

// ── 덱 짜기 ──

function openBuild(d) {
  deck = { ...d, cards: { ...d.cards } };
  savedJson = JSON.stringify(deck);
  filter = { attr: deck.main ? 'all' : 'main', cost: 'all' };
  infoTab = false;
  $('build-name').value = deck.name;
  $('decks').hidden = true;
  $('build').hidden = false;
  $('build-leave').hidden = true;
  renderFilters();
  renderPool();
  $('build-pool').scrollTop = 0;
  renderDeck();
}

const isDirty = () => JSON.stringify(deck) !== savedJson;

function saveBuild() {
  const before = loadSave();
  const after = putDeck(before, deck);
  if (after === before) { toast(`덱은 해적단마다 ${LIMIT}개까지예요.`); return false; }
  const saved = deck.id ? after.decks.find((d) => d.id === deck.id) : after.decks.at(-1);
  deck = { ...saved, cards: { ...saved.cards } };
  savedJson = JSON.stringify(deck);
  $('build-name').value = deck.name;
  renderDeck();
  return true;
}

function leave() {
  if (isDirty()) { $('build-leave').hidden = false; return; }
  backToDecks();
}
function backToDecks() {
  $('build-leave').hidden = true;
  $('build').hidden = true;
  renderDecks();
  $('decks').hidden = false;
}

function renderFilters() {
  const box = $('build-attrs');
  box.innerHTML = '';
  for (const [id, label, name] of [['main', '★', '메인 카드'], ['all', '전체', '일반 카드 전체'], ...Object.entries(ATTRS).map(([id, a]) => [id, a.icon, `${a.name} 속성`])]) {
    const b = button(`chip-btn${filter.attr === id ? ' on' : ''}`, label, () => setFilter({ attr: id }));
    b.dataset.attr = id;
    b.setAttribute('aria-label', name);
    b.setAttribute('aria-pressed', String(filter.attr === id));
    b.title = name;
    box.append(b);
  }
  $('build-cost').value = filter.cost;
  $('build-cost').disabled = filter.attr === 'main';
}

function setFilter(change) {
  filter = { ...filter, ...change };
  renderFilters();
  renderPool();
  $('build-pool').scrollTop = 0;
}

const costMatches = (id) => filter.cost === 'all' || (filter.cost === '7' ? CARDS[id].cost >= 7 : CARDS[id].cost === Number(filter.cost));

function renderPool() {
  const box = $('build-pool');
  box.innerHTML = '';
  const save = loadSave();
  const picking = filter.attr === 'main';
  const ids = picking ? mainsOf(faction)
    : poolFor(faction).filter((id) => (filter.attr === 'all' || CARDS[id].attr === filter.attr) && costMatches(id))
      .sort((a, b) => (CARDS[a].tier === 'common') - (CARDS[b].tier === 'common') || byCost(a, b));
  for (const id of ids) {
    const item = document.createElement('div');
    item.className = 'pool-item';
    item.dataset.id = id;
    const el = cardEl({ uid: id, defId: id }, faction, { inHand: true });
    if (picking) {
      const owned = ownsMain(save, id);
      item.classList.toggle('locked', !owned);
      holdable(el, () => (owned ? setMain(id) : toast('아직 없는 메인 카드예요. 뽑기로 얻을 수 있어요.')), () => inspectCard({ uid: id, defId: id }, faction));
    } else holdable(el, () => add(id), () => inspectCard({ uid: id, defId: id }, faction));
    item.append(el);
    item.insertAdjacentHTML('beforeend', '<span class="pool-n"></span>');
    box.append(item);
  }
  if (!ids.length) box.innerHTML = '<p class="none">여기에 맞는 카드가 없어요.</p>';
  updatePool();
}

// 장수와 🔗만 고친다. 다시 그리면 스크롤과 누르던 카드가 흔들린다.
function updatePool() {
  const mine = [deck.main, ...Object.keys(deck.cards)].filter(Boolean);
  const save = loadSave();
  for (const item of $('build-pool').querySelectorAll('[data-id]')) {
    const { id } = item.dataset;
    const n = item.querySelector('.pool-n');
    if (CARDS[id].tier === 'main') {
      n.textContent = deck.main === id ? '✔ 고름' : ownsMain(save, id) ? '고르기' : '🔒 아직 없어요';
      item.classList.toggle('full', deck.main === id);
      continue;
    }
    const have = deck.cards[id] || 0;
    n.textContent = `${have}/${MAX_COPIES}`;
    item.classList.toggle('some', have > 0);
    item.classList.toggle('full', have >= MAX_COPIES);
    const link = mine.some((x) => x !== id && isPartner(x, id));
    if (link && !item.querySelector('.link')) item.insertAdjacentHTML('beforeend', '<span class="link" title="덱에 있는 카드와 시너지">🔗</span>');
    if (!link) item.querySelector('.link')?.remove();
  }
}

function setMain(id) {
  deck.main = id;
  setFilter({ attr: 'all' });
  renderDeck();
}

function add(id) {
  const n = deck.cards[id] || 0;
  if (n >= MAX_COPIES) { toast(`같은 카드는 ${MAX_COPIES}장까지예요.`); return; }
  if (countCards(deck) >= DECK_SIZE - 1) { toast(`일반 카드는 ${DECK_SIZE - 1}장까지예요. 덱 목록에서 눌러 빼세요.`); return; }
  deck.cards[id] = n + 1;
  changed();
}

function removeOne(id) {
  if (--deck.cards[id] < 1) delete deck.cards[id];
  changed();
}

function changed() {
  updatePool();
  renderDeck();
}

function renderDeck() {
  $('build-count').textContent = `${total(deck)}/${DECK_SIZE}`;
  $('build-count').classList.toggle('ok', !validateDeck(deck).length);
  const main = deck.main && CARDS[deck.main];
  $('build-main').innerHTML = main ? `<span class="mini-art">${main.art}</span><b>★ ${main.name}</b><i>${main.cost}</i>` : '<b>★ 메인 카드를 고르세요</b>';
  $('build-curve').innerHTML = curveHtml(deck);
  const { done } = synergiesIn(deck);
  $('build-tab-list').textContent = `카드 ${countCards(deck)}`;
  $('build-tab-info').textContent = `반응 ${reactionsIn(deck).length} · 🔗 ${done.length}`;
  for (const [id, on] of [['build-tab-list', !infoTab], ['build-tab-info', infoTab]]) {
    $(id).classList.toggle('on', on);
    $(id).setAttribute('aria-selected', String(on));
  }
  $('build-list').hidden = infoTab;
  $('build-info').hidden = !infoTab;
  $('build-reactions').innerHTML = reactionsHtml(deck);
  $('build-synergies').innerHTML = synergiesHtml(deck);
  const list = $('build-list');
  const scroll = list.scrollTop;
  list.innerHTML = '';
  for (const id of Object.keys(deck.cards).sort(byCost)) {
    const d = CARDS[id];
    const b = button('row-card', `<i>${d.cost}</i><span>${ATTRS[d.attr]?.icon ?? ''}</span><b>${d.name}</b><em>×${deck.cards[id]}</em>`, () => {});
    b.dataset.id = id;
    b.title = '누르면 1장 빼요';
    holdable(b, () => removeOne(id), () => inspectCard({ uid: id, defId: id }, faction));
    list.append(b);
  }
  if (!list.children.length) list.innerHTML = '<p class="none">왼쪽 카드를 누르면 1장씩 들어가요. 길게 누르면 자세히 보여요.</p>';
  list.scrollTop = scroll;
}

$('decks-back').onclick = () => { closeDecks(); opts.onBack(); };
$('decks-gacha').onclick = () => openGacha(faction, { onClose: renderDecks });
$('build-back').onclick = leave;
$('build-save').onclick = () => { if (saveBuild()) toast('덱을 저장했어요.'); };
$('build-fill').onclick = () => {
  if (!deck.main) { toast('메인 카드를 먼저 골라 주세요.'); return; }
  deck = fillDeck(deck);
  changed();
  toast(`${josa(CARDS[deck.main].name, '과', '와')} 어울리는 카드로 채웠어요.`);
};
$('build-main').onclick = () => setFilter({ attr: 'main' });
$('build-name').oninput = (e) => { deck.name = e.target.value.trim() || '내 덱'; };
$('build-cost').onchange = (e) => setFilter({ cost: e.target.value });
$('build-tab-list').onclick = () => { infoTab = false; renderDeck(); };
$('build-tab-info').onclick = () => { infoTab = true; renderDeck(); };
$('leave-save').onclick = () => { if (saveBuild()) backToDecks(); else $('build-leave').hidden = true; };
$('leave-drop').onclick = backToDecks;
$('leave-stay').onclick = () => { $('build-leave').hidden = true; };
