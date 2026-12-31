// 카드 그림과 자세히 보기. 대전·덱 짜기·드래프트·뽑기 화면이 함께 쓴다.
import { CARDS, KEYWORDS } from './cards.js';
import { SYNERGIES } from './synergies.js';
import { ATTRS, REACTIONS } from './attrs.js';
import { RULES, STUN, costOf } from './engine.js';
import { cardCondition } from './conditions.js';

export const $ = (id) => document.getElementById(id);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 받침에 맞는 조사. 예: josa('제프', '을', '를') → '제프를'
export function josa(word, withFinal, without) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code < 11172 && code % 28 ? withFinal : without);
}

// 연출 켬/끔. 끄면 공격·반응·뽑기 연출이 모두 짧아진다.
export function fxEnabled() {
  try { return localStorage.getItem('s2:fx') !== 'off'; } catch { return true; }
}

// 짧게 누르면 onTap, 길게(또는 오른쪽 버튼으로) 누르면 onHold. 스크롤로 바뀌면 둘 다 하지 않는다.
export function holdable(el, onTap, onHold) {
  let timer = null;
  let held = false;
  let at = null;
  const stop = () => { clearTimeout(timer); timer = null; };
  el.addEventListener('pointerdown', (e) => {
    held = false;
    at = { x: e.clientX, y: e.clientY };
    stop();
    timer = setTimeout(() => { held = true; timer = null; onHold(); }, 450);
  });
  el.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 10) stop(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(type, stop);
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!held) { stop(); held = true; onHold(); } });
  el.addEventListener('click', (e) => {
    if (held) { held = false; e.preventDefault(); return; }
    onTap();
  });
}

// 메인까지 넣은 { defId: 장수 }
export const fullList = (deck) => ({ [deck.main]: 1, ...deck.cards });


// ── 고무팔 그리기 ──

// (x0,y0)→(x1,y1)로 출렁이는 고무팔 경로. 양 끝은 곧고 가운데가 크게 출렁인다.
function armPath(x0, y0, x1, y1, waves, amp) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(12, Math.round(waves * 10));
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const off = Math.sin(t * waves * Math.PI * 2) * amp * Math.sin(t * Math.PI);
    d += `${i ? 'L' : 'M'}${(x0 + dx * t + nx * off).toFixed(1)} ${(y0 + dy * t + ny * off).toFixed(1)}`;
  }
  return d;
}

// 카드 그림: 얼굴 + 옆으로 뻗은 고무팔. 탄력이 쌓일수록 팔이 짧게 감겨 당겨진다.
function armArt(face, tension = 0) {
  const x1 = 88 - tension * 13;
  const d = armPath(30, 34, x1, 30, 1.5 + tension, 4 + tension * 2.5);
  return `<svg class="arm-art" viewBox="0 0 100 60" aria-hidden="true">
      <path d="${d}" class="arm-outline"/><path d="${d}" class="arm-skin"/>
      <circle cx="${x1}" cy="30" r="9" class="glove"/><path d="M${x1 - 5} 25 q4 -3 8 0" class="glove-shine"/>
    </svg><span class="face">${face}</span>`;
}

// ── 카드 ──

// owner: 손패 카드의 주인. 주면 순풍으로 깎인 비용을 보여 준다.
// tip: 지금 고른 공격자나 전술이 닿으면 터질 반응 id. link: 시너지 짝이 갑판에 있는 손패.
export function cardEl(card, factionId, { inHand = false, showText = inHand, owner = null, foe = null, tip = null, link = false } = {}) {
  const d = CARDS[card.defId];
  const el = document.createElement('div');
  el.className = `card ${d.type} f-${factionId}`;
  el.dataset.uid = card.uid;
  const isCrew = d.type === 'crew';
  const tension = card.tension || 0;
  const atk = (card.atk ?? d.atk) + tension;
  const hp = card.hp ?? d.hp;
  const chips = [...(d.keywords || []), ...(card.gained || [])].map((k) => `<span class="chip k-${k}">${KEYWORDS[k].name}</span>`).join('');
  const cost = owner ? costOf(owner, card) : d.cost;
  // 손패: 상황에 따라 달라지는 효과가 지금 어떻게 되는지 꼬리표로 보여 준다.
  const cond = owner && foe ? cardCondition(owner, foe, card) : null;
  const condHtml = cond ? `<div class="cond c-${cond.tone}" title="${cond.long}">${cond.short}</div>` : '';
  el.innerHTML = `
    <div class="frame">
      <div class="art">${d.arm ? armArt(d.art, tension) : `<span class="emoji">${d.art}</span>`}${condHtml}${markHtml(card.mark)}</div>
      <div class="name">${d.name}</div>
      ${chips ? `<div class="chips">${chips}</div>` : ''}
      ${showText && d.text ? `<div class="text">${d.text}</div>` : ''}
      ${!isCrew ? '<div class="ribbon">전술</div>' : ''}
    </div>
    ${inHand ? `<div class="cost${cost < d.cost ? ' cheap' : ''}">${cost}</div>` : ''}
    ${isCrew ? `<div class="gem atk${tension ? ' boost' : ''}">${atk}</div>
      <div class="gem hp${card.maxHp && hp < card.maxHp ? ' hurt' : ''}">${hp}</div>` : ''}
    ${tension ? `<div class="tension">탄력+${tension}</div>` : ''}
    ${ATTRS[d.attr] ? `<div class="attr a-${d.attr}" title="${ATTRS[d.attr].name} 속성">${ATTRS[d.attr].icon}</div>` : ''}
    ${statusIcons(card)}
    ${stunKey(card) ? `<div class="stun-tag" title="${stunOf(card).name}: 공격할 수 없다">${stunOf(card).icon} ${stunOf(card).name}</div>` : ''}`;
  if (tip) el.insertAdjacentHTML('beforeend', tipHtml(tip));
  if (link) el.insertAdjacentHTML('beforeend', '<span class="link" title="갑판에 시너지 짝이 있어요">🔗</span>');
  if (card.revived) el.classList.add('revived');
  if (stunKey(card)) el.classList.add('stunned', `stun-${stunKey(card)}`);
  if (card.shield) el.classList.add('shielded');
  if (card.stealth) el.classList.add('stealthy');
  return el;
}

// 묻은 표식. 자체 속성(동그라미)과 헷갈리지 않게 네모 꼬리표에 '묻음'이라고 적는다.
export const markHtml = (mark) => (mark ? `<div class="mark a-${mark}" title="${ATTRS[mark].name} 표식이 묻음">${ATTRS[mark].icon} 묻음</div>` : '');
export const tipHtml = (id) => `<div class="re-tip" title="${REACTIONS[id].text}">${REACTIONS[id].icon} ${REACTIONS[id].name}</div>`;

// 다음 턴(또는 이번 턴) 공격을 못 하게 된 원인. 얼음, 닻, 바나나 껍질 등.
export function stunOf(card) {
  if (card.frozen) return STUN[card.frozenBy || 'ice'];
  if (card.held) return STUN[card.heldBy || 'ice'];
  return null;
}
export function stunKey(card) {
  return card.frozen ? card.frozenBy || 'ice' : card.held ? card.heldBy || 'ice' : null;
}

function statusIcons(card) {
  const icons = [];
  if (card.shield) icons.push('<span title="보호막">🛡</span>');
  if (card.stealth) icons.push('<span title="안개 속에 숨음">🌫</span>');
  if (card.burning) icons.push('<span title="불붙음: 턴 시작마다 피해">🔥</span>');
  if (card.revived) icons.push('<span title="망령으로 되살아남">👻</span>');
  if (card.submerged) icons.push('<span title="잠항 중: 공격·대상 지정 불가">🌊</span>');
  if (card.grown) icons.push(`<span title="성장">⚙${card.grown}</span>`);
  return icons.length ? `<div class="status">${icons.join('')}</div>` : '';
}

// 카드를 크게 보여 준다. 판 위 선원이면 원래 수치와 달라진 점도 함께 보여 준다.
export function inspectCard(card, factionId) {
  const d = CARDS[card.defId];
  const box = document.createElement('div');
  box.className = 'inspect-box';
  box.append(cardEl(card, factionId, { showText: true, inHand: !('hp' in card) }));
  box.insertAdjacentHTML('beforeend', origHtml(card));
  const kws = [
    ...(d.keywords || []).map((k) => `<li><b>${KEYWORDS[k].name}</b> ${KEYWORDS[k].desc}</li>`),
    ...(card.gained || []).filter((k) => !(d.keywords || []).includes(k)).map((k) => `<li><b>${KEYWORDS[k].name}</b> <i>(효과로 얻음)</i> ${KEYWORDS[k].desc}</li>`),
  ];
  if (card.tension) kws.push(`<li><b>탄력 ${card.tension}</b> 공격력 +${card.tension} (반격 포함, 공격하면 풀림)</li>`);
  const st = stunOf(card);
  if (st) kws.push(`<li><b>${st.icon} ${st.name}</b> ${card.frozen ? '다음 턴에 공격할 수 없다.' : '이번 턴에 공격할 수 없다.'}</li>`);
  if (card.burning) kws.push(`<li><b>🔥 불붙음</b> 주인의 턴이 시작될 때마다 ${RULES.burnDamage} 피해.</li>`);
  if (card.revived) kws.push('<li><b>👻 되살아남</b> 이미 한 번 되살아났다.</li>');
  if (card.submerged) kws.push('<li><b>🌊 잠항 중</b> 내 다음 턴이 올 때까지 공격하거나 대상으로 고를 수 없다.</li>');
  if (card.grown) kws.push(`<li><b>⚙ 성장 ${card.grown}</b> 태엽이 감겨 강해졌다.</li>`);
  if (ATTRS[d.attr]) kws.unshift(`<li><b>${ATTRS[d.attr].icon} ${ATTRS[d.attr].name} 속성</b> 적 선원에게 닿으면 ${d.attr === 'bolt' ? '표식은 남기지 않고 반응만 터뜨려요.' : '이 속성의 표식을 묻혀요.'}</li>`);
  if (card.mark) kws.push(`<li><b>${ATTRS[card.mark].icon} ${ATTRS[card.mark].name} 표식</b> ${reactionsOn(card.mark)}</li>`);
  for (const y of SYNERGIES.filter((y) => y.a === card.defId || y.b === card.defId)) {
    kws.push(`<li><b>🔗 ${y.name}</b> 「${CARDS[y.a === card.defId ? y.b : y.a]?.name ?? '?'}」와(과) 갑판에 함께 있으면: ${y.text}</li>`);
  }
  if (kws.length) box.insertAdjacentHTML('beforeend', `<ul class="kw-list">${kws.join('')}</ul>`);
  const ov = $('inspect');
  ov.innerHTML = '';
  ov.append(box);
  ov.hidden = false;
}

// 이 표식 위에서 터질 수 있는 반응들
const reactionsOn = (mark) => Object.values(REACTIONS).filter((r) => r.mark === mark)
  .map((r) => `${ATTRS[r.attr].icon} ${r.name}`).join(', ') || '반응이 없어요.';

// 원래 카드 수치. 판 위에서 달라졌으면 지금 수치와 나란히 보여 준다.
function origHtml(card) {
  const d = CARDS[card.defId];
  const base = d.type === 'crew' ? `비용 ${d.cost} · 공격력 ${d.atk} · 체력 ${d.hp}` : `비용 ${d.cost} · 전술 카드`;
  const rows = [`<div><b>원래 카드</b> ${base}</div>`];
  if (d.type === 'crew' && 'hp' in card) {
    const changes = [];
    if (card.atk !== d.atk) changes.push(`공격력 ${d.atk} → ${card.atk}`);
    if (card.maxHp !== d.hp) changes.push(`최대 체력 ${d.hp} → ${card.maxHp}`);
    if (card.hp < card.maxHp) changes.push(`피해 ${card.maxHp - card.hp} 입음`);
    if (changes.length) rows.push(`<div><b>지금</b> ${changes.join(' · ')}</div>`);
  }
  return `<div class="orig">${rows.join('')}</div>`;
}

let toastTimer;
export function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}
