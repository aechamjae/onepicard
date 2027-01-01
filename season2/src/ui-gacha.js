// 🎁 뽑기 화면: 메인 카드 뽑기, 모은 메인 보기, 쿠폰. 무엇이 나오는지는 save.js가 정하고 먼저 저장한다.
import { CARDS, FACTIONS } from './cards.js';
import { mainsOf } from './deck.js';
import { loadSave, ownsMain, drawMain, redeem, resetCollection } from './save.js';
import { $, cardEl, inspectCard, fxEnabled, josa } from './ui-card.js';

let faction = null;
let onClose = null;
let timer = null;

const isFree = (save, id) => !save.freeUsed.includes(id);
export const canDrawFree = (id) => { const save = loadSave(); return isFree(save, id) && mainsOf(id).some((m) => !ownsMain(save, m)); };
export const anyFree = () => Object.keys(FACTIONS).some(canDrawFree);

export function openGacha(factionId, { onClose: done = null } = {}) {
  faction = factionId;
  onClose = done;
  $('gacha-show').hidden = true;
  render();
  $('gacha').hidden = false;
}

function close() {
  $('gacha').hidden = true;
  onClose?.();
}

function render() {
  const save = loadSave();
  $('gacha-tickets').textContent = `🎟️ ${save.tickets}장`;
  const tabs = $('gacha-tabs');
  tabs.innerHTML = '';
  for (const [id, f] of Object.entries(FACTIONS)) {
    const b = document.createElement('button');
    b.className = `gacha-tab${id === faction ? ' on' : ''}`;
    b.dataset.faction = id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(id === faction));
    b.setAttribute('aria-label', f.name);
    b.title = f.name;
    b.innerHTML = `${f.emblem}${canDrawFree(id) ? '<span class="dot"></span>' : ''}`;
    b.onclick = () => { faction = id; render(); };
    tabs.append(b);
  }
  const mains = mainsOf(faction);
  const have = mains.filter((id) => ownsMain(save, id));
  const all = have.length === mains.length;
  $('gacha-name').innerHTML = `${FACTIONS[faction].emblem} ${FACTIONS[faction].name} <small>메인 ${have.length} / ${mains.length}</small>`;
  const box = $('gacha-cards');
  box.innerHTML = '';
  for (const id of mains) {
    const owned = have.includes(id);
    const item = document.createElement('div');
    item.className = `main-item${owned ? ' owned' : ''}`;
    const el = cardEl({ uid: id, defId: id }, faction, { inHand: true });
    el.onclick = () => inspectCard({ uid: id, defId: id }, faction);
    item.append(el);
    item.insertAdjacentHTML('beforeend', `<span class="main-state">${owned ? '✔ 가졌어요' : '🔒 아직 없어요'}</span>`);
    box.append(item);
  }
  const btn = $('gacha-draw');
  const free = isFree(save, faction);
  btn.textContent = all ? '모두 모았어요!' : free ? '🎁 무료 뽑기' : `🎁 뽑기 · 뽑기권 ${save.tickets}장`;
  btn.disabled = all || (!free && save.tickets < 1);
  $('gacha-note').textContent = all ? '이 해적단의 메인 카드를 전부 가졌어요.'
    : free ? '해적단마다 첫 뽑기는 무료예요.'
      : save.tickets < 1 ? 'AI에게 이기면 1장 받아요.' : '아직 없는 메인 중에서 하나가 나와요.';
}

// 결과를 먼저 저장하고 연출을 보여 준다. 연출 중에 새로 열어도 카드는 남아 있다.
function draw() {
  if (!$('gacha-show').hidden) return;
  const { mainId } = drawMain(loadSave(), faction);
  if (!mainId) { render(); return; }
  const show = $('gacha-show');
  show.className = 'gacha-show';
  const card = $('gacha-card');
  card.innerHTML = '';
  card.append(cardEl({ uid: mainId, defId: mainId }, faction, { inHand: true }));
  $('gacha-got').innerHTML = `<b>${josa(CARDS[mainId].name, '을', '를')}</b> 얻었어요!<small>누르면 닫혀요</small>`;
  show.hidden = false;
  if (!fxEnabled()) { finish(); return; }
  void show.offsetWidth;
  show.classList.add('play');
  timer = setTimeout(finish, 1700);
}

function finish() {
  clearTimeout(timer);
  $('gacha-show').classList.remove('play');
  $('gacha-show').classList.add('done');
}

function tapShow() {
  const show = $('gacha-show');
  if (!show.classList.contains('done')) { finish(); return; }
  show.hidden = true;
  render();
}

// ── 쿠폰과 초기화 ──

function openCoupon() {
  $('coupon-code').value = '';
  $('coupon-msg').textContent = '';
  askReset(false);
  $('coupon').hidden = false;
}

function askReset(asking) {
  $('coupon-reset').hidden = asking;
  $('coupon-ask').hidden = !asking;
}

$('gacha-draw').onclick = draw;
$('gacha-show').onclick = tapShow;
$('gacha-close').onclick = close;
$('coupon-btn').onclick = openCoupon;
$('coupon-close').onclick = () => { $('coupon').hidden = true; render(); };
$('coupon-form').onsubmit = (e) => {
  e.preventDefault();
  const { ok } = redeem(loadSave(), $('coupon-code').value);
  $('coupon-msg').textContent = ok ? '모든 메인 카드를 얻었어요!' : '없는 쿠폰이에요';
  render();
};
$('coupon-reset').onclick = () => askReset(true);
$('coupon-reset-no').onclick = () => askReset(false);
$('coupon-reset-yes').onclick = () => {
  resetCollection(loadSave());
  askReset(false);
  $('coupon-msg').textContent = '모은 메인과 뽑기권을 비웠어요.';
  render();
};
