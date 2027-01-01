// 🎴 드래프트 화면: 3장 중 1장씩 11번 골라 30장을 만든다. 후보는 draft.js가 정하고, 고를 때마다 저장한다.
import { CARDS, FACTIONS } from './cards.js';
import { ATTRS } from './attrs.js';
import { PICKS, copiesFor, picksDone, pickDraft, startDraft } from './draft.js';
import { loadSave, setDraft } from './save.js';
import { $, cardEl, inspectCard, holdable, josa } from './ui-card.js';
import { curveHtml, isPartner, reactionsHtml, synergiesHtml, synergiesIn } from './ui-build.js';

let draft = null;
let opts = {};
let leaving = false; // 나가기를 한 번 눌렀는가
let locked = false; // 고른 카드가 빠지는 동안 한 번 더 눌리지 않게

export const draftProgress = (d) => `${picksDone(d)}/${PICKS}`;

// 저장된 드래프트가 있으면 이어서, 없으면 새로 고른다. onDone(deck): 다 고르고 시작을 눌렀을 때.
// keep: false면 저장하지 않는다(친구와 대결). who: 화면에 적을 사람.
export function openDraft(factionId, { onDone, onBack = () => {}, keep = true, who = '', startLabel = '⚔️ 대전 시작' } = {}) {
  opts = { onDone, onBack, keep, who, startLabel };
  draft = (keep && loadSave().draft) || startDraft(factionId);
  if (keep) setDraft(loadSave(), draft);
  locked = false;
  $('draft-list').hidden = true;
  render();
  $('draft').hidden = false;
}

export function closeDraft() {
  $('draft').hidden = true;
  // 친구와 대결에서 다음 사람에게 남지 않게 모두 비운다
  $('draft-list').hidden = true;
  for (const id of ['draft-offer', 'draft-list-body', 'draft-curve', 'draft-attrs', 'draft-syn']) $(id).innerHTML = '';
}

function pick(id, item) {
  if (locked) return;
  locked = true;
  draft = pickDraft(draft, id);
  if (opts.keep) setDraft(loadSave(), draft);
  item.classList.add('picked');
  setTimeout(() => { locked = false; render(); }, 170);
}

function render() {
  leaving = false;
  $('draft-back').textContent = '🏠 홈';
  const f = FACTIONS[draft.faction];
  const mine = [draft.main, ...Object.keys(draft.cards)].filter(Boolean);
  $('draft-title').textContent = `${opts.who ? `${opts.who} · ` : ''}${f.emblem} ${f.name}`;
  $('draft-count').textContent = draftProgress(draft);
  $('draft-curve').innerHTML = curveHtml(draft);
  const attrs = {};
  for (const id of mine) attrs[CARDS[id].attr] = (attrs[CARDS[id].attr] || 0) + (draft.cards[id] || 1);
  $('draft-attrs').innerHTML = Object.keys(ATTRS).map((a) => `<span class="${attrs[a] ? '' : 'zero'}" title="${ATTRS[a].name}">${ATTRS[a].icon} ${attrs[a] || 0}</span>`).join('');
  const { done, missing } = synergiesIn(draft);
  const last = done.at(-1);
  $('draft-syn').textContent = `🔗 시너지 ${done.length}개${last ? ` · ${last.name}` : missing.length ? ` · 짝 기다리는 중 ${missing.length}개` : ''}`;
  const box = $('draft-offer');
  box.innerHTML = '';
  $('draft-start').hidden = !!draft.offer;
  $('draft-start').textContent = opts.startLabel;
  $('draft-ask').textContent = !draft.offer ? '다 골랐어요!' : draft.main ? `고른 카드가 ${Math.max(...draft.offer.map((id) => copiesFor(draft, id)))}장씩 들어가요. 길게 누르면 자세히 보여요.` : '덱의 중심이 될 메인 카드를 골라요.';
  for (const id of draft.offer ?? []) {
    const item = document.createElement('div');
    item.className = 'draft-item';
    item.dataset.id = id;
    const el = cardEl({ uid: id, defId: id }, draft.faction, { inHand: true });
    holdable(el, () => pick(id, item), () => inspectCard({ uid: id, defId: id }, draft.faction));
    item.append(el);
    const mate = mine.find((x) => x !== id && isPartner(x, id));
    const have = draft.cards[id];
    item.insertAdjacentHTML('beforeend', `<span class="draft-tag">${draft.main ? `<b class="draft-n">×${copiesFor(draft, id)}</b>` : ''}${mate ? `${josa(CARDS[mate].name, '과', '와')} 시너지` : have ? `${have}장 있어요` : ''}</span>`);
    if (mate) item.insertAdjacentHTML('beforeend', '<span class="link">🔗</span>');
    box.append(item);
  }
  if (!draft.offer) box.innerHTML = `<div class="draft-done"><span>${CARDS[draft.main].art}</span><b>★ ${CARDS[draft.main].name}</b></div>`;
}

function showList() {
  const rows = Object.keys(draft.cards).sort((a, b) => CARDS[a].cost - CARDS[b].cost)
    .map((id) => `<div class="row-card"><i>${CARDS[id].cost}</i><span>${ATTRS[CARDS[id].attr].icon}</span><b>${CARDS[id].name}</b><em>×${draft.cards[id]}</em></div>`).join('');
  $('draft-list-body').innerHTML = `<div class="re-list">${reactionsHtml(draft)}</div><div class="syn-list">${synergiesHtml(draft)}</div>
    <div class="draft-rows">${draft.main ? `<div class="row-card main-row"><i>${CARDS[draft.main].cost}</i><b>★ ${CARDS[draft.main].name}</b></div>` : ''}${rows}</div>`;
  $('draft-list').hidden = false;
}

$('draft-back').onclick = () => {
  // 저장하지 않는 드래프트는 나가면 사라지니 한 번 묻는다
  if (!opts.keep && draft.main && !leaving) { leaving = true; $('draft-back').textContent = '정말 나가기'; return; }
  closeDraft();
  opts.onBack();
};
$('draft-detail').onclick = showList;
$('draft-list-close').onclick = () => { $('draft-list').hidden = true; };
$('draft-list').onclick = (e) => { if (e.target.id === 'draft-list') $('draft-list').hidden = true; };
$('draft-start').onclick = () => {
  const deck = { faction: draft.faction, main: draft.main, cards: { ...draft.cards } };
  closeDraft();
  opts.onDone(deck);
};
