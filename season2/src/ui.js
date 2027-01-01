// 화면 그리기, 연출, 입력 처리. 규칙 판단은 모두 engine.js에 맡긴다.
import { CARDS, FACTIONS, KEYWORDS } from './cards.js';
import { ATTRS, REACTIONS } from './attrs.js';
import { SYNERGIES } from './synergies.js';
import { RULES, STUN, reactionOf, makeCrew, createGame, applyAction, canPlay, canUseSkill, legalAttackTargets, hasKeyword, targetable } from './engine.js';
import { aiNextAction } from './ai.js';
import { mainsOf, poolFor } from './deck.js';
import { RECOMMENDED } from './decks.js';
import { DIFFICULTIES } from './difficulty.js';
import { openStats, recordResult } from './stats.js';
import { cardCondition, skillCondition } from './conditions.js';
import { playAttackFx, playRubberFx, hasAttackFx, playReactionFx, playSynergyFx } from './fx.js';
import { setupNotice } from './notice.js';
import { $, sleep, cardEl, stunKey, inspectCard, fullList, toast, fxEnabled, markHtml, tipHtml } from './ui-card.js';
import { autoDraft } from './draft.js';
import { loadSave, addWin, ownsMain, setDraft } from './save.js';
import { openDecks } from './ui-build.js';
import { openDraft, draftCount } from './ui-draft.js';
import { openGacha, canDrawFree, anyFree } from './ui-gacha.js';

// 화면 아래쪽(나)과 위쪽(상대)에 놓일 플레이어. 친구 모드에서는 턴마다 뒤바뀐다.
let ME = 0;
let FOE = 1;
const AI_DELAY = 550;

export let state = null;
export let decks = []; // 이번 판의 덱 둘. state.players와 같은 순서
let selected = null; // {kind:'hand', index} | {kind:'attacker', uid}
let busy = false; // 연출 중이거나 AI 차례
export const isBusy = () => busy;
let session = 0; // 판마다 바뀐다. 홈으로 나가면 진행 중이던 연출과 AI 턴을 멈추는 데 쓴다.
let difficulty = loadDifficulty();
let mode = loadMode(); // 'ai' | 'duo'(친구와 한 폰에서 번갈아)
let rivalMode = loadRivalMode(); // AI 대전에서 상대 해적단: 'random' | 'choose'
let order = loadOrder(); // AI 대전에서 내 순서: 'random' | 'first'(선공) | 'second'(후공)
let firstDeck = null; // 두 번 고르는 흐름(친구 모드, AI 상대 직접 고르기)에서 먼저 정한 덱
let play = loadPlay(); // 'deck'(내 덱) | 'draft'(드래프트)

function loadPlay() {
  try { if (localStorage.getItem('s2:play') === 'draft') return 'draft'; } catch {}
  return 'deck';
}
function loadMode() {
  try { if (localStorage.getItem('s2:mode') === 'duo') return 'duo'; } catch {}
  return 'ai';
}
// 공격 연출(해적단별 이펙트) 켬/끔. 끄면 모든 공격이 가볍게 돌진만 한다.
let fxOn = fxEnabled();
function renderFxBtn() {
  $('fx-btn').innerHTML = fxOn ? '<i>✨</i>연출 켬' : '<i>💤</i>연출 끔';
  $('fx-btn').setAttribute('aria-pressed', String(fxOn));
}

function loadOrder() {
  try { const v = localStorage.getItem('s2:order'); if (v === 'first' || v === 'second') return v; } catch {}
  return 'random';
}
function loadRivalMode() {
  try { if (localStorage.getItem('s2:rival') === 'choose') return 'choose'; } catch {}
  return 'random';
}
const isDuo = () => mode === 'duo' && !tutorialOn;
let tutorialOn = false; // 튜토리얼 판: 쉬운 AI, 전적에 남기지 않는다
// 해적단을 두 번 고르는가: 친구 모드(1P, 2P) 또는 AI 대전에서 상대를 직접 고를 때(나, 상대).
const twoPicks = () => isDuo() || rivalMode === 'choose';
const randomOf = (list) => list[Math.floor(Math.random() * list.length)];
const randomFaction = (except = null) => randomOf(Object.keys(FACTIONS).filter((f) => f !== except));
// 화면에 보일 이름: AI 대전은 나/AI, 친구 모드는 1P/2P.
const label = (pi) => (isDuo() ? state.players[pi].name : pi === ME ? '당신' : 'AI');

function loadDifficulty() {
  try {
    const saved = localStorage.getItem('s2:difficulty');
    if (saved in DIFFICULTIES) return saved;
  } catch {}
  return 'normal';
}

const skillOf = (pi) => FACTIONS[state.players[pi].factionId].skill;

// 지금 고른 카드나 스킬이 요구하는 대상 종류('foeCrew' | 'allyCrew' | undefined)
function selectedTargetKind() {
  if (selected?.kind === 'hand') return CARDS[state.players[ME].hand[selected.index].defId].target;
  if (selected?.kind === 'skill') return skillOf(ME).target;
  return undefined;
}

const compactQuery = matchMedia('(orientation: landscape) and (max-height: 520px)');
const isMyTurn = () => state && state.current === ME && state.winner === null && !busy;

// ── 그리기 ──

function hudHtml(p, mine) {
  const f = FACTIONS[p.factionId];
  const hull = Math.max(0, p.hull);
  const pct = Math.min(100, (hull / p.maxHull) * 100);
  const coins = Array.from({ length: RULES.treasureToWin }, (_, i) => `<i class="${i < p.treasure ? 'on' : ''}"></i>`).join('');
  const sails = Array.from({ length: p.maxWind }, (_, i) => `<i class="${i < p.wind ? 'on' : ''}"></i>`).join('');
  return `
    <div class="hud-top">
      <span class="emblem">${f.emblem}</span><span class="hud-name">${f.name}</span>
      <span class="tag">${isDuo() ? p.name : mine ? '나' : 'AI'}</span>
      <span class="counts">🂠 ${p.hand.length} · 덱 ${p.deck.length}</span>
    </div>
    <div class="meter" title="선체">
      <span>🚢</span><div class="bar${pct <= 35 ? ' low' : ''}"><i style="width:${pct}%"></i></div><b>${hull}</b>
    </div>
    <div class="row">
      <span class="pips coins" title="보물">💰 ${coins}<b>${p.treasure}/${RULES.treasureToWin}</b></span>
      <span class="pips sails" title="바람">⛵ ${sails}<b>${p.wind}/${p.maxWind}</b></span>
    </div>`;
}

function validTargets() {
  const none = { foeCrew: [], allyCrew: [], ship: false };
  if (!selected || !isMyTurn()) return none;
  if (selected.kind === 'attacker') {
    const attacker = state.players[ME].board.find((c) => c.uid === selected.uid);
    const legal = legalAttackTargets(state, ME, attacker);
    return { foeCrew: legal.filter((t) => t !== 'ship'), allyCrew: [], ship: legal.includes('ship') };
  }
  const kind = selectedTargetKind();
  return {
    foeCrew: kind === 'foeCrew' ? targetable(state.players[FOE].board).map((c) => c.uid) : [],
    allyCrew: kind === 'allyCrew' ? state.players[ME].board.map((c) => c.uid) : [],
    ship: false,
  };
}

// 지금 고른 공격자나 적 대상 카드가 이 선원에게 닿으면 터질 반응. 리더 스킬은 닿지 않는다.
function tipFor(crew) {
  let defId = null;
  if (selected?.kind === 'attacker') defId = state.players[ME].board.find((c) => c.uid === selected.uid)?.defId;
  else if (selected?.kind === 'hand') defId = state.players[ME].hand[selected.index]?.defId;
  return defId ? reactionOf(crew.mark, CARDS[defId].attr) : null;
}

// 이 손패를 내면 갑판의 짝과 시너지가 완성되는가
function completesSynergy(defId) {
  const me = state.players[ME];
  const there = (id) => me.board.some((c) => c.defId === id);
  return SYNERGIES.some((y) => !me.synergiesDone.includes(y.id) && ((y.a === defId && there(y.b)) || (y.b === defId && there(y.a))));
}

export function render(entered = new Set()) {
  const me = state.players[ME];
  const foe = state.players[FOE];
  const myTurn = isMyTurn();
  const targets = validTargets();

  const foeHud = $('foe-hud');
  foeHud.innerHTML = hudHtml(foe, false);
  foeHud.classList.toggle('targetable', targets.ship);
  $('my-hud').innerHTML = hudHtml(me, true);

  const drawBoard = (boardEl, player, decorate) => {
    boardEl.innerHTML = '';
    for (const c of player.board) {
      const el = cardEl(c, player.factionId, { tip: targets.foeCrew.includes(c.uid) ? tipFor(c) : null });
      if (entered.has(c.uid)) el.classList.add('enter');
      decorate(el, c);
      boardEl.append(el);
    }
  };
  // 대상을 고르는 중이면, 고를 수 없는 카드는 흐리게 해서 '칠 수 있는 카드'가 확실히 구분되게 한다.
  const aimingFoe = targets.foeCrew.length > 0 || targets.ship;
  const aimingAlly = targets.allyCrew.length > 0;
  drawBoard($('foe-board'), foe, (el, c) => {
    if (targets.foeCrew.includes(c.uid)) el.classList.add('targetable');
    else if (aimingFoe) el.classList.add('untargetable');
    el.onclick = () => onFoeCrew(c.uid);
  });
  drawBoard($('my-board'), me, (el, c) => {
    if ((myTurn || canQueue()) && c.canAttack) el.classList.add('ready');
    if (selected?.kind === 'attacker' && selected.uid === c.uid) el.classList.add('selected');
    if (targets.allyCrew.includes(c.uid)) el.classList.add('targetable');
    else if (aimingAlly) el.classList.add('untargetable');
    el.onclick = () => onMyCrew(c.uid);
  });

  const hand = $('hand');
  hand.innerHTML = '';
  let anyPlayable = false;
  me.hand.forEach((card, i) => {
    const el = cardEl(card, me.factionId, { inHand: true, owner: me, foe, link: completesSynergy(card.defId) });
    const playable = myTurn && !canPlay(state, ME, i);
    anyPlayable ||= playable;
    el.classList.add(playable ? 'playable' : 'unaffordable');
    if (selected?.kind === 'hand' && selected.index === i) el.classList.add('selected');
    el.onclick = () => onHand(i);
    hand.append(el);
  });

  const anyReady = me.board.some((c) => c.canAttack);
  const sk = skillOf(ME);
  const skillBtn = $('skill-btn');
  const skillErr = canUseSkill(state, ME);
  const skCond = skillCondition(me, foe);
  skillBtn.innerHTML = `<span class="sk-cost">${sk.cost}</span>${sk.art} ${sk.name}${sk.treasureCost ? ` <small>💰${sk.treasureCost}</small>` : ''}${skCond ? `<small class="sk-cond c-${skCond.tone}">${skCond.short}</small>` : ''}`;
  skillBtn.title = `리더 스킬: ${sk.text}${skCond ? ` · ${skCond.long}` : ''}`;
  skillBtn.disabled = !myTurn;
  skillBtn.classList.toggle('usable', myTurn && !skillErr);
  skillBtn.classList.toggle('used', me.skillUsed);
  skillBtn.classList.toggle('selected', selected?.kind === 'skill');

  const endBtn = $('end-btn');
  endBtn.disabled = !myTurn;
  endBtn.classList.toggle('nudge', myTurn && !anyPlayable && !anyReady && !!skillErr);
  $('hint').textContent = hintText(myTurn);
  const about = myTurn ? aboutText() : '';
  $('hint-card').hidden = !about;
  $('hint-card').textContent = about;

  const log = $('log');
  log.innerHTML = state.log.map((l) => `<li>${l}</li>`).join('');
  log.scrollTop = log.scrollHeight;
}

function hintText(myTurn) {
  if (state.winner !== null) return '';
  if (!myTurn) return state.current === FOE && !isDuo() ? '🤖 AI가 공격을 준비하는 중...' : '';
  if (selected?.kind === 'attacker') {
    const c = state.players[ME].board.find((c) => c.uid === selected.uid);
    return CARDS[c.defId].arm ? '🤸 팔을 뻗을 적 선원이나 적 배를 고르세요!' : '⚔ 공격할 적 선원이나 적 배를 고르세요.';
  }
  if (selected?.kind === 'skill' || selected?.kind === 'hand') {
    const kind = selectedTargetKind();
    if (!kind) return '👆 한 번 더 누르면 내요.';
    return kind === 'foeCrew' ? '🎯 대상 적 선원을 고르세요.' : '🎯 대상 아군 선원을 고르세요.';
  }
  return '카드를 내거나, 빛나는 선원을 눌러 공격하세요.';
}

// 고른 카드나 스킬의 설명
function aboutText() {
  if (selected?.kind === 'skill') {
    const sk = skillOf(ME);
    const sc = skillCondition(state.players[ME], state.players[FOE]);
    return `✨「${sk.name}」 ${sk.text}${sc ? ` 👉 ${sc.long}` : ''}`;
  }
  if (selected?.kind !== 'hand') return '';
  const card = state.players[ME].hand[selected.index];
  const d = CARDS[card.defId];
  const kws = (d.keywords || []).map((k) => KEYWORDS[k].name).join('·');
  const cond = cardCondition(state.players[ME], state.players[FOE], card);
  return [`${ATTRS[d.attr]?.icon ?? ''}「${d.name}」`, kws && `[${kws}]`, d.text, cond && `👉 ${cond.long || cond.short}`].filter(Boolean).join(' ');
}

// ── 연출 ──

const centerOf = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
const crewEl = (uid) => document.querySelector(`.deck-board [data-uid="${uid}"]`);
const hudOf = (pi) => $(pi === ME ? 'my-hud' : 'foe-hud');

function floatText(pt, text, cls = '') {
  const el = document.createElement('div');
  el.className = `float ${cls}`;
  el.textContent = text;
  el.style.left = `${pt.x}px`;
  el.style.top = `${pt.y}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 950);
}

function burst(pt, emoji = '💥') {
  const el = document.createElement('div');
  el.className = 'burst';
  el.textContent = emoji;
  el.style.left = `${pt.x}px`;
  el.style.top = `${pt.y}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 420);
}


// 고무팔이 아닌 선원은 몸으로 돌진한다.
function lunge(el, from, to) {
  const dx = (to.x - from.x) * 0.6;
  const dy = (to.y - from.y) * 0.6;
  setTimeout(() => burst(to), 210);
  return el.animate(
    [{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(1.1)`, offset: 0.55 }, { transform: 'none' }],
    { duration: 400, easing: 'ease-in-out' },
  ).finished;
}

async function animateAttack(action) {
  const pi = state.current;
  const crew = state.players[pi].board.find((c) => c.uid === action.attacker);
  const attackerEl = crewEl(action.attacker);
  const targetEl = action.target === 'ship' ? hudOf(1 - pi) : crewEl(action.target);
  if (!crew || !attackerEl || !targetEl) return;
  const from = centerOf(attackerEl);
  const to = centerOf(targetEl);
  const factionId = state.players[pi].factionId;
  if (!fxOn) {
    await lunge(attackerEl, from, to);
  } else if (CARDS[crew.defId].arm) {
    await playRubberFx({ from, to, aEl: attackerEl, tEl: targetEl, tension: crew.tension || 0 });
  } else if (hasAttackFx(factionId) && CARDS[crew.defId].tier !== 'common') { // 공용 카드는 해적단 연출 없이 가볍게 돌진한다
    await playAttackFx(factionId, { from, to, aEl: attackerEl, tEl: targetEl });
  } else {
    await lunge(attackerEl, from, to);
  }
}

function showBanner(html, ms = 1100) {
  const b = $('banner');
  b.innerHTML = html;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
  return sleep(ms * 0.8);
}

async function showCast(card, pi) {
  const wrap = document.createElement('div');
  wrap.append(cardEl(card, state.players[pi].factionId, { inHand: true }));
  wrap.insertAdjacentHTML('beforeend', `<span class="who">${pi === ME ? '사용!' : `${label(pi)}이(가) 냈다!`}</span>`);
  await showBanner(wrap.innerHTML, 1000);
}

function snapshot() {
  const crews = new Map();
  state.players.forEach((p, pi) => p.board.forEach((c) => crews.set(c.uid, {
    hp: c.hp, maxHp: c.maxHp, atk: c.atk, pi, elastic: hasKeyword(c, 'elastic'), shield: c.shield,
    stun: stunKey(c), burning: c.burning, stealth: c.stealth, gained: (c.gained || []).length, tension: c.tension || 0,
  })));
  return { crews, hull: state.players.map((p) => p.hull), treasure: state.players.map((p) => p.treasure) };
}

// 행동 전후를 비교해 피해 숫자, 침몰, 보물 획득을 아직 남아 있는 옛 화면 위에 보여 준다.
async function showAftermath(before) {
  let wait = 0;
  const now = new Map();
  state.players.forEach((p) => p.board.forEach((c) => now.set(c.uid, c)));
  for (const [uid, b] of before.crews) {
    const el = crewEl(uid);
    if (!el) continue;
    const c = now.get(uid);
    if (!c) {
      const bounced = state.players[b.pi].hand.some((h) => h.uid === uid);
      el.classList.add(bounced ? 'yeet' : 'dying');
      floatText(centerOf(el), bounced ? '휘익~' : '☠', 'word');
      wait = 430;
    } else if (c.hp < b.hp) {
      floatText(centerOf(el), `-${b.hp - c.hp}`);
      el.classList.add(b.elastic ? 'boing' : 'hit');
      wait = Math.max(wait, 220);
    } else if (b.shield && !c.shield) {
      floatText(centerOf(el), '🛡 막았다!', 'word');
      el.classList.add('boing');
      wait = Math.max(wait, 220);
    } else if (c.hp > b.hp) {
      floatText(centerOf(el), `+${c.hp - b.hp}`, 'heal');
    }
    if (c) wait = Math.max(wait, showChanges(el, b, c));
  }
  state.players.forEach((p, pi) => {
    const hud = hudOf(pi);
    const dh = p.hull - before.hull[pi];
    if (dh < 0) {
      floatText(centerOf(hud), `${dh}`);
      hud.classList.remove('hit');
      void hud.offsetWidth;
      hud.classList.add('hit');
      wait = Math.max(wait, 220);
    } else if (dh > 0) floatText(centerOf(hud), `+${dh}`, 'heal');
    const dt = p.treasure - before.treasure[pi];
    if (dt > 0) {
      const pt = centerOf(hud);
      setTimeout(() => floatText({ x: pt.x + 40, y: pt.y }, `+💰${dt}`, 'gold'), 150);
    }
  });
  if (wait) await sleep(wait);
}

// 피해 말고 바뀐 것(공격력, 상태이상, 불, 보호막, 얻은 키워드…)을 카드 위에 차례로 띄운다.
// 등장 효과나 전술이 어디에 걸렸는지 한눈에 보이게 한다. 기다릴 시간(ms)을 돌려준다.
function showChanges(el, b, c) {
  const notes = [];
  if (c.atk !== b.atk) notes.push([`공격력 ${c.atk > b.atk ? '+' : ''}${c.atk - b.atk}`, c.atk > b.atk ? 'buff' : 'debuff']);
  if (c.maxHp > b.maxHp) notes.push([`최대 체력 +${c.maxHp - b.maxHp}`, 'heal']);
  const st = stunKey(c);
  if (st && st !== b.stun) notes.push([`${STUN[st].icon} ${STUN[st].name}`, `status stun-${st}`]);
  if (c.burning && !b.burning) notes.push(['🔥 불붙음', 'status burn']);
  if (!c.burning && b.burning) notes.push(['💧 불 꺼짐', 'status']);
  if (c.shield && !b.shield) notes.push(['🛡 보호막', 'status']);
  if (c.stealth && !b.stealth) notes.push(['🌫 안개', 'status']);
  if ((c.gained || []).length > b.gained) notes.push([`+ ${KEYWORDS[c.gained[c.gained.length - 1]].name}`, 'buff']);
  if ((c.tension || 0) > b.tension) notes.push([`탄력 +${c.tension - b.tension}`, 'buff']);
  if (!notes.length) return 0;
  el.classList.remove('affected');
  void el.offsetWidth;
  el.classList.add('affected');
  const pt = centerOf(el);
  notes.forEach(([t, cls], i) => setTimeout(() => floatText({ x: pt.x, y: pt.y - 10 - i * 4 }, t, `note ${cls}`), i * 220));
  return 300 + notes.length * 160;
}

// 방금 생긴 표식·반응·시너지를 일어난 순서대로 보여 준다. 숫자는 아직 옛 화면 그대로다.
async function playEvents(events, game) {
  for (const e of events) {
    if (game !== session) return;
    if (e.type === 'mark') {
      const el = crewEl(e.uid);
      el?.querySelector('.mark')?.remove();
      el?.querySelector('.art')?.insertAdjacentHTML('beforeend', markHtml(e.attr));
    } else if (e.type === 'reaction') {
      const el = crewEl(e.uid);
      el?.querySelector('.mark')?.remove();
      await playReactionFx(e.id, { fromEl: el, toEls: e.hits.map(crewEl).filter(Boolean), fx: fxOn });
    } else if (e.type === 'synergy') {
      const y = SYNERGIES.find((y) => y.id === e.id);
      e.uids.forEach(showNewcomer);
      await playSynergyFx(...e.uids.map(crewEl), y.name, { fx: fxOn });
    }
  }
}

// 방금 낸 선원은 옛 화면에 없다. 시너지 줄을 이을 수 있게 먼저 갑판에 올려 보여 준다.
function showNewcomer(uid) {
  if (crewEl(uid)) return;
  const pi = state.players.findIndex((p) => p.board.some((c) => c.uid === uid));
  if (pi < 0) return;
  const el = cardEl(state.players[pi].board.find((c) => c.uid === uid), state.players[pi].factionId);
  el.classList.add('enter');
  $(pi === ME ? 'my-board' : 'foe-board').append(el);
  shown.add(uid);
}
const shown = new Set();

// 한 행동을 연출과 함께 실행한다. 성공하면 true.
async function perform(action) {
  const game = session;
  const pi = state.current;
  const before = snapshot();
  if (action.type === 'attack') {
    const a = state.players[pi].board.find((c) => c.uid === action.attacker);
    if (a?.canAttack && legalAttackTargets(state, pi, a).includes(action.target)) await animateAttack(action);
  } else if (action.type === 'skill') {
    if (!canUseSkill(state, pi)) {
      const sk = skillOf(pi);
      await showBanner(`✨ ${sk.art} ${sk.name}<span class="who">${pi === ME ? '리더 스킬!' : `${label(pi)} 리더 스킬!`}</span>`, 900);
    }
  } else if (action.type === 'play') {
    const card = state.players[pi].hand[action.handIndex];
    if (card && !canPlay(state, pi, action.handIndex) && (pi === FOE || CARDS[card.defId].type === 'tactic')) {
      await showCast(card, pi);
    }
  }
  if (game !== session) return false; // 연출 도중 홈으로 나갔다
  const err = applyAction(state, action);
  if (err) {
    toast(err);
    render();
    return false;
  }
  if (state.winner !== null) settle();
  shown.clear();
  await playEvents(state.events, game);
  if (game !== session) return false;
  await showAftermath(before);
  if (game !== session) return false;
  const entered = new Set();
  state.players.forEach((p) => p.board.forEach((c) => { if (!before.crews.has(c.uid) && !shown.has(c.uid)) entered.add(c.uid); }));
  render(entered);
  if (state.winner !== null) showGameOver();
  return true;
}

// ── 입력 ──

// 내 행동이 연출 중일 때 다음 공격을 미리 골라 둘 수 있다(연타). 연출이 끝나면 바로 이어서 친다.
let acting = false;
let queued = null;
const canQueue = () => acting && state && state.current === ME && state.winner === null;

async function act(action) {
  if (tutBlocks(action)) { selected = null; render(); return; }
  busy = true;
  acting = true;
  selected = null;
  render();
  await perform(action);
  acting = false;
  busy = false;
  const next = queued;
  queued = null;
  if (next && isMyTurn()) {
    const a = state.players[ME].board.find((c) => c.uid === next.attacker);
    if (a?.canAttack && legalAttackTargets(state, ME, a).includes(next.target)) { act(next); return; }
    // 미리 눌러 둔 대상이 그사이 쓰러졌으면, 공격자는 고른 채로 두고 새 대상만 누르게 한다.
    selected = a?.canAttack ? { kind: 'attacker', uid: a.uid } : null;
  }
  render();
}

// 연출 중에 다음 공격자를 고른다. 판을 다시 그리지 않고 표시만 바꾼다(그리면 연출이 끊긴다).
function preselect(uid) {
  document.querySelectorAll('.card.selected').forEach((el) => el.classList.remove('selected'));
  selected = { kind: 'attacker', uid };
  crewEl(uid)?.classList.add('selected');
  document.querySelectorAll('.re-tip').forEach((el) => el.remove());
  const legal = legalAttackTargets(state, ME, state.players[ME].board.find((c) => c.uid === uid));
  for (const c of state.players[FOE].board) {
    const tip = legal.includes(c.uid) && tipFor(c);
    if (tip) crewEl(c.uid)?.insertAdjacentHTML('beforeend', tipHtml(tip));
  }
}

function onHand(i) {
  if (!isMyTurn()) return;
  const d = CARDS[state.players[ME].hand[i].defId];
  const again = selected?.kind === 'hand' && selected.index === i;
  if (again && (d.target || !compactQuery.matches)) { selected = null; render(); return; }
  const err = canPlay(state, ME, i);
  if (err) { toast(err); return; }
  // 카드가 작은 화면에서는 첫 번째 누름에 설명을 보여 주고, 두 번째에 낸다.
  if (d.target || (compactQuery.matches && !again)) { selected = { kind: 'hand', index: i }; render(); return; }
  act({ type: 'play', handIndex: i });
}

// 고른 카드나 스킬을 대상에게 쓴다.
function useOn(uid) {
  if (selected.kind === 'skill') act({ type: 'skill', target: uid });
  else act({ type: 'play', handIndex: selected.index, target: uid });
}

function onSkill() {
  if (!isMyTurn()) return;
  if (selected?.kind === 'skill') { selected = null; render(); return; }
  const err = canUseSkill(state, ME);
  if (err) { toast(err); return; }
  if (skillOf(ME).target) { selected = { kind: 'skill' }; render(); return; }
  act({ type: 'skill' });
}

function onMyCrew(uid) {
  const c = state.players[ME].board.find((c) => c.uid === uid);
  if (canQueue() && c?.canAttack && !queued) { preselect(uid); return; }
  if (!isMyTurn()) { inspect(c, ME); return; }
  if (selectedTargetKind() === 'allyCrew') { useOn(uid); return; }
  // 고른 선원을 한 번 더 누르면 그 선원의 상태와 정보를 보여 준다.
  if (selected?.kind === 'attacker' && selected.uid === uid) { selected = null; render(); inspect(c, ME); return; }
  if (!c.canAttack) { inspect(c, ME); return; }
  selected = { kind: 'attacker', uid };
  render();
}

function onFoeCrew(uid) {
  const c = state.players[FOE].board.find((c) => c.uid === uid);
  if (canQueue() && selected?.kind === 'attacker') { queued = { type: 'attack', attacker: selected.uid, target: uid }; return; }
  if (!isMyTurn() || !selected) { inspect(c, FOE); return; }
  if (selected.kind === 'attacker') {
    act({ type: 'attack', attacker: selected.uid, target: uid });
  } else if (selectedTargetKind() === 'foeCrew') {
    if (c.stealth) { toast('안개 속에 숨어 있어 고를 수 없다.'); return; }
    useOn(uid);
  }
}

function onFoeShip() {
  if (canQueue() && selected?.kind === 'attacker') { queued = { type: 'attack', attacker: selected.uid, target: 'ship' }; return; }
  if (!isMyTurn() || selected?.kind !== 'attacker') return;
  act({ type: 'attack', attacker: selected.uid, target: 'ship' });
}

async function endTurn() {
  if (!isMyTurn() || tutBlocks({ type: 'end' })) return;
  selected = null;
  busy = true;
  await perform({ type: 'end' });
  if (isDuo()) handOff();
  else await runAI();
}

// 친구 모드: 화면을 가린다. 넘겨받은 사람이 누르면 onReady.
let onReady = null;
function cover(who, emoji, ready) {
  $('handoff-title').textContent = `${who} 차례`;
  $('handoff-emoji').textContent = emoji;
  $('handoff').hidden = false;
  onReady = ready;
}

// 넘겨받은 사람 시점으로 뒤집는다.
function handOff(banner) {
  if (state.winner !== null) { busy = false; return; }
  const p = state.players[state.current];
  cover(p.name, FACTIONS[p.factionId].emblem, () => takeOver(banner));
}

function takeOver(banner = '') {
  ME = state.current;
  FOE = 1 - ME;
  busy = false;
  render();
  showBanner(`${banner || '⚓'} ${state.players[ME].name} 차례!`, 900);
}

async function runAI() {
  const game = session;
  if (state.winner !== null) { busy = false; return; }
  render();
  await showBanner('🤖 AI의 차례', 900);
  for (let steps = 0; state.current === FOE && state.winner === null; steps++) {
    await sleep(AI_DELAY);
    if (game !== session) return; // 홈으로 나갔다
    const action = steps > 40 || (tut && !TUT_STEPS[tut.i].last) ? { type: 'end' } : aiNextAction(state, tutorialOn ? 'easy' : DIFFICULTIES[difficulty].ai);
    const ok = await perform(action);
    if (game !== session) return;
    if (!ok) await perform({ type: 'end' }); // 안전장치
  }
  if (game !== session) return;
  busy = false;
  render();
  if (state.winner === null) showBanner('⚓ 내 차례!', 900);
}

// 판 위 선원이나 덱의 카드를 크게 보여 준다.
function inspect(card, pi, factionId = state.players[pi].factionId) {
  if (!card) return;
  inspectCard(card, factionId);
}

// 메인의 추천 덱. 메인을 안 주면 추천 덱이 있는 메인 중 무작위.
function recommendedDeck(faction, main = randomOf(mainsOf(faction).filter((id) => RECOMMENDED[id]))) {
  return { faction, main, cards: { ...RECOMMENDED[main].cards } };
}
// 내 덱: 덱에 넣은 카드마다 원래 모습과, 덱에 몇 장 남았는지 보여 준다. 누르면 키워드 설명까지 크게 본다.
function openDeck() {
  const p = state.players[ME];
  const f = FACTIONS[p.factionId];
  const sk = f.skill;
  $('deck-desc').innerHTML = `${f.emblem} <b>${f.name}</b> — ${f.desc} 남은 덱 ${p.deck.length}장 · 손패 ${p.hand.length}장.`
    + `<span class="dex-skill">✨ 리더 스킬 ${sk.art} <b>${sk.name}</b> (바람 ${sk.cost}${sk.treasureCost ? ` · 보물 ${sk.treasureCost}` : ''}) — ${sk.text}</span>`;
  const box = $('deck-cards');
  box.innerHTML = '';
  const list = fullList(decks[ME]);
  const ids = Object.keys(list).sort((a, b) => CARDS[a].cost - CARDS[b].cost || CARDS[a].name.localeCompare(CARDS[b].name));
  for (const id of ids) {
    const left = p.deck.filter((c) => c.defId === id).length;
    const inHand = p.hand.filter((c) => c.defId === id).length;
    const wrap = document.createElement('div');
    wrap.className = `dex-item${left ? '' : ' spent'}`;
    const el = cardEl({ uid: id, defId: id }, p.factionId, { inHand: true });
    el.onclick = () => inspect({ uid: id, defId: id }, ME, p.factionId);
    el.style.cursor = 'pointer';
    wrap.append(el);
    wrap.insertAdjacentHTML('beforeend', `<span class="dex-count">덱에 ${left} / ${list[id]}장${inHand ? ` · 손패 ${inHand}` : ''}</span>`);
    box.append(wrap);
  }
  $('deck-ov').hidden = false;
}

// ── 카드 도감 ──

let dexTab = Object.keys(FACTIONS)[0]; // 해적단 | 'neutral' | 'all'
let dexAttr = 'all';

function openDex() {
  const tabs = (boxId, items, on, pick) => {
    const box = $(boxId);
    box.innerHTML = '';
    for (const [id, icon, name] of items) {
      const b = document.createElement('button');
      b.className = `dex-tab${id === on ? ' on' : ''}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', id === on);
      b.dataset.id = id;
      b.innerHTML = `<i>${icon}</i> <span>${name}</span>`;
      b.onclick = () => { pick(id); openDex(); };
      box.append(b);
    }
  };
  tabs('dex-tabs', [['all', '🗂️', '전체'], ...Object.entries(FACTIONS).map(([id, f]) => [id, f.emblem, f.name]), ['neutral', '🃏', '공용']], dexTab, (id) => { dexTab = id; });
  tabs('dex-attrs', [['all', '✳️', '모든 속성'], ...Object.entries(ATTRS).map(([id, a]) => [id, a.icon, a.name])], dexAttr, (id) => { dexAttr = id; });
  const f = FACTIONS[dexTab];
  $('dex-desc').innerHTML = f
    ? `${f.desc}<span class="dex-skill">✨ 리더 스킬 ${f.skill.art} <b>${f.skill.name}</b> (바람 ${f.skill.cost}${f.skill.treasureCost ? ` · 보물 ${f.skill.treasureCost}` : ''}) — ${f.skill.text}</span>`
    : dexTab === 'neutral' ? '어느 해적단이나 덱에 넣을 수 있는 카드예요.' : '카드를 누르면 자세히 볼 수 있어요.';
  const save = loadSave();
  const RANK = ['main', 'unique', 'common', 'token'];
  const ids = Object.keys(CARDS)
    .filter((id) => id !== 'coin' && (dexTab === 'all' || (CARDS[id].faction ?? 'neutral') === dexTab) && (dexAttr === 'all' || CARDS[id].attr === dexAttr))
    .sort((a, b) => RANK.indexOf(CARDS[a].tier) - RANK.indexOf(CARDS[b].tier) || CARDS[a].cost - CARDS[b].cost);
  const box = $('dex-cards');
  box.innerHTML = ids.length ? '' : '<p class="stats-empty">여기에 맞는 카드가 없어요.</p>';
  for (const id of ids) {
    const { tier, faction } = CARDS[id];
    const has = tier !== 'main' || ownsMain(save, id);
    const wrap = document.createElement('div');
    wrap.className = `dex-item${has ? '' : ' locked'}`;
    wrap.dataset.id = id;
    const card = { uid: id, defId: id };
    const el = cardEl(card, faction ?? 'flame', { inHand: true });
    el.onclick = () => inspectCard(card, faction ?? 'flame');
    wrap.append(el);
    wrap.insertAdjacentHTML('beforeend', `<span class="dex-count">${tier === 'main' ? (has ? '★ 메인 · 보유' : '🔒 아직 없어요') : tier === 'token' ? '불려 나오는 카드' : tier === 'common' ? '공용' : '고유'}</span>`);
    box.append(wrap);
  }
  $('dex').hidden = false;
}

// ── 시작과 끝 ──

// 하나만 고르는 버튼 줄. items: [값, 글자, 설명?]
function choices(boxId, items, current, onPick) {
  const box = $(boxId);
  box.innerHTML = '';
  for (const [id, text, title = ''] of items) {
    const b = document.createElement('button');
    b.className = `diff${id === current ? ' on' : ''}`;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === current));
    b.textContent = text;
    b.title = title;
    b.onclick = () => { onPick(id); showStart(); };
    box.append(b);
  }
}
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch {} };

function renderSettings() {
  choices('play-list', [['deck', '🃏 내 덱'], ['draft', '🎴 드래프트']], play, (id) => { play = id; firstDeck = null; remember('s2:play', id); });
  choices('mode-list', [['ai', '🤖 AI와 대결'], ['duo', '👥 친구와 대결']], mode, (id) => { mode = id; firstDeck = null; remember('s2:mode', id); });
  choices('diff-list', Object.entries(DIFFICULTIES).map(([id, d]) => [id, `${d.emoji} ${d.name}`, d.desc]), difficulty, (id) => { difficulty = id; remember('s2:difficulty', id); });
  choices('rival-list', [['random', '🎲 무작위'], ['choose', '🎯 직접 고르기']], rivalMode, (id) => { rivalMode = id; firstDeck = null; remember('s2:rival', id); });
  choices('order-list', [
    ['random', '🎲 무작위', '선공·후공을 무작위로 정해요.'],
    ['first', '⚔️ 선공', '먼저 시작하지만 시작 카드가 1장 적어요.'],
    ['second', '🪙 후공', '후공은 카드 1장을 더 받고 행운의 동전을 받아요.'],
  ], order, (id) => { order = id; remember('s2:order', id); });
  $('play-desc').textContent = play === 'deck' ? '뽑은 메인 카드로 짠 덱을 써요.' : '카드를 3장 중 1장씩 골라 그 자리에서 덱을 만들어요.';
  $('diff-desc').textContent = DIFFICULTIES[difficulty].desc;
  for (const id of ['diff-wrap', 'diff-desc', 'rival-wrap', 'order-wrap']) $(id).hidden = isDuo();
  const title = $('pick-title');
  if (!firstDeck) {
    title.innerHTML = `<span>${isDuo() ? '<b>1P</b>가 먼저 해적단을 고르세요' : '내 해적단을 고르세요'}</span>`;
    return;
  }
  const f = FACTIONS[firstDeck.faction];
  title.innerHTML = `<span>${isDuo() ? '1P' : '나'}: ${f.emblem} ${f.name} · 이제 <b>${isDuo() ? '2P' : '상대'}</b> 해적단을 고르세요</span><button id="repick" class="ghost">다시 고르기</button>`;
  $('repick').onclick = () => { firstDeck = null; showStart(); };
}

// 상대 해적단이 정해졌을 때 AI가 쓸 덱.
const aiDeck = (faction) => (play === 'draft' ? autoDraft(faction) : recommendedDeck(faction));

// id가 'random'이면 무작위로 정한다. AI 상대를 무작위로 고를 때는 내 해적단과 겹치지 않게 한다.
function pickFaction(id) {
  if (firstDeck && !isDuo()) {
    startGame({ myDeck: firstDeck, foeDeck: aiDeck(id === 'random' ? randomFaction(firstDeck.faction) : id) });
    return;
  }
  chooseDeck(id === 'random' ? randomFaction() : id, onDeck);
}

// 해적단을 고른 사람이 덱을 정한다. 정해지면 onDone(deck).
function chooseDeck(faction, onDone) {
  if (play === 'draft') { chooseDraft(faction, onDone); return; }
  const decks = () => openDecks(faction, {
    onPlay: onDone, onBack: showStart, allowRecommended: isDuo(),
    who: isDuo() ? (firstDeck ? '2P' : '1P') : '',
    playLabel: twoPicks() && !firstDeck ? '✔ 이 덱으로' : '⚔️ 대전',
  });
  // 처음 고른 해적단이면 무료 뽑기부터 한다.
  const save = loadSave();
  if (!isDuo() && canDrawFree(faction) && !mainsOf(faction).some((id) => ownsMain(save, id))) openGacha(faction, { onClose: decks });
  else decks();
}

function chooseDraft(faction, onDone) {
  // 친구와 대결은 저장하지 않는다. 혼자 하던 드래프트는 그대로 남는다.
  if (isDuo()) {
    openDraft(faction, { onDone, onBack: showStart, keep: false, who: firstDeck ? '2P' : '1P', startLabel: firstDeck ? '⚔️ 대전 시작' : '✔ 이 덱으로' });
    return;
  }
  const saved = loadSave().draft;
  if (saved && saved.faction !== faction) { toast('고르던 드래프트가 있어요. 이어 하거나 버린 뒤 새로 시작해 주세요.'); return; }
  openDraft(faction, { onDone, onBack: showStart, startLabel: twoPicks() ? '✔ 이 덱으로' : '⚔️ 대전 시작' });
}

// 고르던 드래프트가 있으면 해적단 고르기 위에 이어 하기 줄을 보여 준다.
function renderResume() {
  const saved = play === 'draft' && !isDuo() && !firstDeck ? loadSave().draft : null;
  const box = $('draft-resume');
  box.hidden = !saved;
  $('pick-title').hidden = !!saved;
  if (!saved) return;
  const f = FACTIONS[saved.faction];
  box.innerHTML = `<span>고르던 드래프트<br><b>${f.emblem} ${f.name} ${draftCount(saved)}/30</b></span><button class="go">이어 하기</button><button class="ghost drop">버리기</button>`;
  box.querySelector('.go').onclick = () => chooseDraft(saved.faction, onDeck);
  box.querySelector('.drop').onclick = () => { setDraft(loadSave(), null); showStart(); };
}

function onDeck(deck) {
  if (firstDeck) { startGame({ myDeck: firstDeck, foeDeck: deck }); return; } // 친구 모드의 2P
  if (twoPicks()) {
    firstDeck = deck;
    showStart();
    if (isDuo() && play === 'draft') cover('2P', '🎴', () => {}); // 1P가 고른 카드가 보이지 않게 넘긴다
    return;
  }
  startGame({ myDeck: deck, foeDeck: aiDeck(randomFaction(deck.faction)) });
}

function showStart() {
  let seen = false;
  try { seen = !!localStorage.getItem('s2:tutorialSeen'); } catch {}
  $('tut-btn').classList.toggle('fresh', !seen);
  renderSettings();
  renderResume();
  const list = $('faction-list');
  list.innerHTML = '';
  const dice = document.createElement('button');
  dice.className = 'faction f-random';
  dice.innerHTML = `
    <span class="emblem">🎲</span>
    <span><div class="fname">무작위</div><div class="fdesc">해적단 하나를 골라 줘요.</div></span>`;
  dice.onclick = () => pickFaction('random');
  list.append(dice);
  const gacha = document.createElement('button');
  gacha.id = 'gacha-btn';
  gacha.className = 'faction f-gacha';
  gacha.innerHTML = `<span class="emblem">🎁</span><span><b>메인 뽑기</b><small>${anyFree() ? '무료 뽑기 있음' : `뽑기권 ${loadSave().tickets}장`}</small></span>`;
  gacha.onclick = () => {
    const ids = Object.keys(FACTIONS);
    openGacha(ids.find(canDrawFree) ?? ids[0], { onClose: showStart });
  };
  list.append(gacha);
  for (const [id, f] of Object.entries(FACTIONS)) {
    const b = document.createElement('button');
    b.className = `faction f-${id}`;
    b.innerHTML = `
      <span class="emblem">${f.emblem}</span>
      <span><div class="fname">${f.name}</div><div class="fdesc">${f.desc}</div></span>`;
    if (id === firstDeck?.faction) b.classList.add('picked');
    b.onclick = () => pickFaction(id);
    list.append(b);
  }
  $('start').hidden = false;
  $('handoff').hidden = true;
  $('gameover').hidden = true;
  $('game').hidden = true;
  document.body.classList.remove('playing');
}

// 하던 판을 버리고 시작 화면으로 간다.
function quitToHome() {
  endTutorial();
  session++;
  busy = false;
  acting = false;
  queued = null;
  selected = null;
  $('quit').hidden = true;
  $('inspect').hidden = true;
  $('log-ov').hidden = true;
  $('react-ov').hidden = true;
  $('deck-ov').hidden = true;
  showStart();
}

// myDeck은 나(친구 모드는 1P), foeDeck은 AI(친구 모드는 2P)의 덱. 순서·난이도·친구 여부는 설정에서 읽는다.
export async function startGame({ myDeck, foeDeck, tutorial = false }) {
  endTutorial();
  firstDeck = null;
  if (play === 'draft' && !tutorial && mode !== 'duo') setDraft(loadSave(), null); // 드래프트 덱은 한 판만 쓴다
  tutorialOn = tutorial;
  session++;
  const factionId = myDeck.faction;
  const foeFaction = foeDeck.faction;
  // AI 대전: 후공이면 AI가 0번 자리(선공)에 앉는다. 난이도 조건([나, AI])도 자리에 맞춰 뒤집는다.
  const meFirst = tutorial || isDuo() || order === 'first' || (order === 'random' && Math.random() < 0.5);
  const hc = DIFFICULTIES[difficulty].handicap;
  decks = meFirst ? [myDeck, foeDeck] : [foeDeck, myDeck];
  state = createGame(isDuo()
    ? { decks, names: ['1P', '2P'], handicap: DIFFICULTIES.normal.handicap }
    : meFirst
      ? { decks, handicap: hc }
      : { decks, names: ['AI', '나'], handicap: { hull: [hc.hull[1], hc.hull[0]], extraCards: [hc.extraCards[1], hc.extraCards[0]] } });
  ME = meFirst ? 0 : 1;
  FOE = 1 - ME;
  document.body.classList.add('playing');
  goLandscape();
  selected = null;
  busy = false;
  acting = false;
  queued = null;
  $('start').hidden = true;
  $('game').hidden = false;
  const all = new Set(state.players.flatMap((p) => p.board.map((c) => c.uid)));
  render(all);
  const diff = DIFFICULTIES[difficulty];
  if (isDuo()) {
    busy = true; // 방금 폰을 들고 있던 2P가 1P 손패를 보지 않게 넘기고 시작한다
    handOff(`${FACTIONS[factionId].emblem} VS ${FACTIONS[foeFaction].emblem}`);
    return;
  }
  showBanner(`🌊 VS ${FACTIONS[foeFaction].emblem} ${FACTIONS[foeFaction].name}<span class="who">${tutorial ? '🎓 튜토리얼' : `${diff.emoji} ${diff.name}`} · ${meFirst ? '내가 선공' : '내가 후공 🪙'}</span>`, 1300);
  if (!meFirst) {
    // AI가 먼저 둔다. 시작 배너가 끝난 뒤 AI 차례를 진행한다.
    busy = true;
    const game = session;
    await sleep(1400);
    if (game === session) await runAI();
  }
}

// 폰이면 전체 화면으로 바꾸고 가로로 고정해 본다. 지원하지 않는 브라우저(iOS 등)는 조용히 넘어간다.
function goLandscape() {
  if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return;
  const el = document.documentElement;
  if (!el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' })
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => {});
}

// 승패가 정해지는 순간 한 번만 전적과 뽑기권을 저장한다. 튜토리얼과 친구 모드는 남기지 않는다.
function settle() {
  if (state.settled || isDuo() || state.tutorial) return;
  state.settled = true;
  const won = state.winner === ME;
  recordResult(play, difficulty, state.players[ME].factionId, state.players[FOE].factionId, won);
  if (!won) return;
  const before = loadSave();
  const after = addWin(before);
  state.reward = after === before ? '메인 카드를 모두 모았어요!' : `🎟️ 뽑기권 +1 (모두 ${after.tickets}장)`;
}

function showGameOver() {
  const won = isDuo() || state.winner === ME;
  const winner = state.players[state.winner];
  $('gameover-emoji').textContent = won ? '🏆' : '🌊';
  $('gameover-title').textContent = isDuo() ? `${winner.name} 승리!` : won ? '승리!' : '패배...';
  $('gameover-text').textContent = winner.treasure >= RULES.treasureToWin
    ? `${label(state.winner)}이(가) 보물 ${RULES.treasureToWin}개를 모두 털었습니다.`
    : `${label(1 - state.winner)}의 배가 침몰했습니다.`;
  $('gameover-reward').hidden = !state.reward;
  $('gameover-reward').textContent = state.reward || '';
  $('restart-btn').textContent = state.tutorial && canDrawFree('flame') ? '🎁 첫 메인 뽑기' : '다시 출항';
  endTutorial(); // 이름을 다 적은 뒤에 끝낸다. 설정이 친구와 대결이면 여기서부터 친구 모드로 본다
  const game = session;
  setTimeout(() => { if (game === session) $('gameover').hidden = false; }, 700);
}

// ── 튜토리얼 ──
// 실제로 한 판을 두면서 화면 요소를 하나씩 짚어 준다. do 단계는 직접 해야 넘어간다.

let tut = null; // { i, timer, cast }
const myBoard = () => state.players[ME].board;

// 가르칠 카드를 지금 있는 카드에서 고른다: 1턴에 낼 풀 선원, 2턴에 낼 불 선원, 3턴에 내면 시너지가 되는 짝.
function tutCast() {
  const crew = (f) => poolFor(f).filter((id) => CARDS[id].type === 'crew').sort((a, b) => CARDS[a].cost - CARDS[b].cost);
  const plain = (id) => !CARDS[id].keywords?.length;
  const mine = crew('flame');
  const mates = (id) => SYNERGIES.filter((y) => y.a === id || y.b === id).map((y) => ({ y, mate: y.a === id ? y.b : y.a }))
    .filter(({ mate }) => mine.includes(mate) && CARDS[mate].cost <= 3);
  const grass = mine.find((id) => CARDS[id].attr === 'grass' && CARDS[id].cost === 1 && plain(id) && mates(id).length);
  const fire = mine.find((id) => CARDS[id].attr === 'fire' && CARDS[id].cost <= 2 && CARDS[id].tier === 'common' && plain(id));
  const { y, mate } = mates(grass)[0];
  // 연습 상대: 두 번 맞아도 버티는 평범한 선원
  const target = crew('deep').filter((id) => CARDS[id].hp >= 5 && plain(id)).sort((a, b) => CARDS[a].atk - CARDS[b].atk)[0];
  return { grass, fire, mate, synergy: y, target };
}

const tutName = (key) => `「${CARDS[tut.cast[key]].name}」`;
const tutHand = (key) => document.querySelector(`#hand .card:nth-child(${state.players[ME].hand.findIndex((c) => c.defId === tut.cast[key]) + 1})`);
const tutCrew = (key) => crewEl(myBoard().find((c) => c.defId === tut.cast[key])?.uid);
const tutTarget = () => state.players[FOE].board.find((c) => c.uid === tut.target);
const tutPlay = (key) => ({
  do: true, el: () => tutHand(key), done: () => !busy && myBoard().some((c) => c.defId === tut.cast[key]),
  allow: (a) => a.type === 'play' && state.players[ME].hand[a.handIndex].defId === tut.cast[key],
});
const tutAttack = (key) => ({
  do: true, side: true, el: () => (selected?.kind === 'attacker' ? crewEl(tut.target) : tutCrew(key)),
  allow: (a) => a.type === 'attack' && a.target === tut.target && myBoard().find((c) => c.uid === a.attacker)?.defId === tut.cast[key],
});
const tutEnd = { do: true, el: '#end-btn', done: () => state.current !== ME, allow: (a) => a.type === 'end' };
const tutWait = { wait: true, title: '상대 차례', text: '상대가 두는 동안 잠깐 기다려 주세요.', done: () => isMyTurn() };

// do: 직접 해야 넘어간다. allow: 그 단계에서 할 수 있는 행동. 그 밖의 행동은 막는다.
const TUT_STEPS = [
  { id: 'hello', title: '어서 와요, 선장님!', text: 'onepicard는 해적단끼리 싸우는 카드게임이에요. 직접 두면서 속성과 반응, 시너지를 배워 봐요.' },
  { id: 'win', el: '#foe-hud', title: '이기는 방법', text: '상대 배예요. 선체 🚢 를 0으로 만들거나, 상대 배를 쳐서 보물 💰 12개를 먼저 모으면 이겨요.' },
  { id: 'wind', el: '#my-hud .sails', title: '바람 ⛵', text: '카드를 내려면 바람을 써요. 내 차례마다 최대치가 1씩 늘고(최대 10) 다시 가득 차요. 첫 턴에는 1이에요.' },
  { id: 'read', el: () => tutHand('grass'), title: '카드 읽는 법', text: '왼쪽 위는 비용(바람), 왼쪽 아래는 공격력, 오른쪽 아래는 체력이에요.' },
  { id: 'play', ...tutPlay('grass'), title: '선원 내기', text: () => `비용 1인 ${tutName('grass')} 카드를 눌러 갑판에 내 보세요. 화면이 작으면 한 번 더 눌러야 나가요.` },
  { id: 'attr', side: true, el: () => tutCrew('grass'), title: '카드의 속성', text: () => `카드 아래 가운데 동그라미가 속성이에요. ${tutName('grass')} 카드는 ${ATTRS.grass.icon} 풀이에요. 속성은 ${Object.values(ATTRS).map((a) => `${a.icon}${a.name}`).join(' ')}, 모두 여섯 가지예요.` },
  { id: 'end1', ...tutEnd, title: '턴 종료', text: '방금 낸 선원은 다음 턴부터 공격할 수 있어요. ⚓ 턴 종료를 눌러 차례를 넘기세요.' },
  { id: 'wait1', ...tutWait },
  { id: 'play2', ...tutPlay('fire'), title: '불 선원 내기', text: () => `바람이 2가 됐어요. ${ATTRS.fire.icon} 불 속성 ${tutName('fire')} 카드를 내 보세요.` },
  { id: 'mark', ...tutAttack('grass'), done: () => !busy && tutTarget()?.mark === 'grass', title: '표식 묻히기', text: () => `반짝이는 ${tutName('grass')} 선원을 누르고, 적 선원을 눌러 공격하세요.` },
  { id: 'marked', side: true, el: () => crewEl(tut.target), title: '풀 표식이 묻었어요', text: () => `선원은 자기 속성을 묻힌 채 나와요. 이 적은 ${ATTRS[CARDS[tut.cast.target].attr].icon} 표식이었는데, 공격이 닿아 「${ATTRS.grass.icon} 묻음」으로 바뀌었어요. 표식은 다음 턴에도 남아 있어요.` },
  { id: 'end2', ...tutEnd, title: '턴 종료', text: '다음 턴에 불 선원으로 이 표식을 터뜨릴 거예요. 턴을 종료하세요.' },
  { id: 'wait2', ...tutWait },
  { id: 'blaze', ...tutAttack('fire'), done: () => !busy && !!tutTarget()?.burning, title: () => `${REACTIONS.blaze.name} 터뜨리기`, text: () => `이번에는 ${tutName('fire')} 선원으로 같은 적을 치세요. 선원을 고르면 터질 반응이 적 위에 미리 보여요.` },
  { id: 'order', side: true, el: () => crewEl(tut.target), title: () => `${REACTIONS.blaze.icon} ${REACTIONS.blaze.name}!`, text: () => `풀 표식에 불이 닿아 반응이 터졌어요. ${REACTIONS.blaze.text} 순서가 중요해요. 불 표식에 풀이 닿으면 반응 없이 풀 표식으로 바뀌기만 해요.` },
  { id: 'synergy', ...tutPlay('mate'), title: '시너지 🔗', text: () => `${tutName('mate')} 카드에 🔗가 붙었죠? 갑판의 ${tutName('grass')} 선원과 짝이라는 뜻이에요. 내면 「${tut.cast.synergy.name}」 시너지가 터져요.` },
  { id: 'table', do: true, el: '#react-btn', done: () => tut.table && $('react-ov').hidden, title: '반응표', text: '반응은 모두 9가지예요. ⚗️ 반응표를 눌러 언제든 볼 수 있어요. 한번 열었다가 닫아 보세요.' },
  { id: 'skill', el: '#skill-btn', title: '리더 스킬 ✨', text: () => `해적단마다 스킬이 하나 있어요. 한 턴에 한 번, 바람을 써서 써요. 지금은 「${skillOf(ME).name}」: ${skillOf(ME).text}` },
  { id: 'last', title: '준비 끝!', text: '쉬운 AI와 이 판을 끝까지 둬도 되고, 여기서 마쳐도 돼요.', last: true },
];

function startTutorial() {
  try { localStorage.setItem('s2:tutorialSeen', '1'); } catch {}
  startGame({ myDeck: recommendedDeck('flame', mainsOf('flame')[0]), foeDeck: recommendedDeck('deep', mainsOf('deep')[0]), tutorial: true });
  state.tutorial = true;
  const cast = tutCast();
  // 손패를 정해 둔다. 원래 손패는 덱 바닥으로 보내고, 덱에 있는 카드는 꺼내고 없으면 새로 만든다.
  const me = state.players[ME];
  me.deck.unshift(...me.hand);
  me.hand = [];
  let uid = Math.max(...state.players.flatMap((p) => [...p.deck, ...p.hand]).map((c) => c.uid)) + 1;
  for (const id of [cast.grass, cast.fire, cast.mate]) {
    const di = me.deck.findIndex((c) => c.defId === id);
    me.hand.push(di >= 0 ? me.deck.splice(di, 1)[0] : { uid: uid++, defId: id });
  }
  // 연습 상대는 미리 갑판에 서 있다. 반격에 내 선원이 쓰러지지 않게 공격력은 1로 둔다.
  const target = makeCrew(cast.target, uid++);
  target.atk = 1;
  state.players[FOE].board = [target];
  render();
  tut = { i: 0, timer: setInterval(tutTick, 250), cast, target: target.uid, table: false };
  const mine = tut;
  $('coach').hidden = true;
  setTimeout(() => { if (tut === mine) { $('coach').hidden = false; showTutStep(); } }, 1400); // 시작 배너가 지나간 뒤
}

// 안내대로만 둘 수 있게 막는다. 막았으면 true.
function tutBlocks(action) {
  const st = tut && TUT_STEPS[tut.i];
  if (!st || st.last || st.allow?.(action)) return false;
  toast(st.do ? '👉 안내에 나온 대로 먼저 해 보세요.' : '설명을 읽고 「다음」을 눌러 주세요.');
  return true;
}

// 튜토리얼을 마치면 아직 안 쓴 불꽃 요리단 무료 뽑기로 이어진다.
function finishTutorial() {
  quitToHome();
  if (canDrawFree('flame')) openGacha('flame', { onClose: showStart });
}

function endTutorial() {
  if (!tut && !tutorialOn) return;
  if (tut) clearInterval(tut.timer);
  tut = null;
  tutorialOn = false;
  $('coach').hidden = true;
}

function tutNext() {
  if (!tut) return;
  tut.i++;
  showTutStep();
}

// 안내만 끝낸다. 판은 계속 이어서 둔다.
function tutClose() {
  clearInterval(tut.timer);
  tut = null;
  $('coach').hidden = true;
}

function showTutStep() {
  if (!tut) return;
  const st = TUT_STEPS[tut.i];
  const say = (x) => (typeof x === 'function' ? x() : x);
  const bubble = document.querySelector('.coach-bubble');
  bubble.dataset.step = st.id;
  bubble.innerHTML = `<h4>${say(st.title)}</h4><p>${say(st.text)}</p>
    <div class="nav"><span class="step">${tut.i + 1} / ${TUT_STEPS.length}</span>
      ${st.do ? '<span class="doit">👉 직접 해 보세요</span>' : st.wait ? '<span class="doit">⏳ 기다려 주세요</span>' : ''}
      <span>${st.last ? '<button class="finish" type="button">마치기</button>' : '<button class="skip" type="button">건너뛰기</button>'}
      ${st.do || st.wait ? '' : `<button class="go" type="button">${st.last ? '끝까지 두기' : '다음'}</button>`}</span></div>`;
  bubble.querySelector('.go')?.addEventListener('click', st.last ? tutClose : tutNext);
  bubble.querySelector('.finish')?.addEventListener('click', finishTutorial);
  bubble.querySelector('.skip')?.addEventListener('click', () => { tut.i = TUT_STEPS.length - 1; showTutStep(); });
  tutPlace();
}

// 스포트라이트와 말풍선 위치를 맞춘다. 판이 다시 그려져도 따라가도록 주기적으로 부른다.
function tutPlace() {
  if (!tut) return;
  const st = TUT_STEPS[tut.i];
  const spot = document.querySelector('.coach-spot');
  const bubble = document.querySelector('.coach-bubble');
  const overlayOpen = ['inspect', 'log-ov', 'react-ov', 'deck-ov', 'rules', 'quit', 'gameover'].some((id) => !$(id).hidden);
  const el = typeof st.el === 'function' ? st.el() : st.el && document.querySelector(st.el);
  const r = el?.getBoundingClientRect();
  const visible = r && r.width > 0 && r.height > 0;
  spot.classList.toggle('off', !visible);
  spot.classList.toggle('clear', overlayOpen || !!st.wait);
  if (visible) {
    const pad = 6;
    Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
  }
  const bw = bubble.offsetWidth;
  const bh = bubble.offsetHeight;
  let x = (innerWidth - bw) / 2;
  let y = (innerHeight - bh) / 2;
  if (visible) {
    x = Math.min(Math.max(12, r.left + r.width / 2 - bw / 2), innerWidth - bw - 12);
    // 아래에 자리가 있으면 아래, 아니면 위, 둘 다 없으면 옆
    if (!st.side && r.bottom + 14 + bh < innerHeight) y = r.bottom + 14;
    else if (!st.side && r.top - 14 - bh > 0) y = r.top - 14 - bh;
    else {
      y = Math.min(Math.max(12, r.top + r.height / 2 - bh / 2), innerHeight - bh - 12);
      x = r.right + 14 + bw < innerWidth ? r.right + 14 : Math.max(12, r.left - 14 - bw);
    }
  }
  bubble.style.visibility = overlayOpen ? 'hidden' : ''; // 열린 창의 닫기 버튼을 가리지 않게
  bubble.style.left = `${x}px`;
  bubble.style.top = `${y}px`;
}

function tutTick() {
  if (!tut || !state) return;
  const st = TUT_STEPS[tut.i];
  if ((st.do || st.wait) && st.done?.()) { tutNext(); return; }
  tutPlace();
}

// ── 연결 ──
$('foe-hud').onclick = onFoeShip;
$('end-btn').onclick = endTurn;
$('skill-btn').onclick = onSkill;
$('restart-btn').onclick = () => (state.tutorial ? finishTutorial() : showStart());
$('handoff-btn').onclick = () => { $('handoff').hidden = true; onReady(); };
$('home-btn').onclick = () => { $('quit').hidden = false; };
$('quit-yes').onclick = quitToHome;
$('quit-no').onclick = () => { $('quit').hidden = true; };
$('quit').onclick = (e) => { if (e.target.id === 'quit') $('quit').hidden = true; };
$('rules-btn').onclick = () => { $('rules').hidden = false; };
$('rules-btn2').onclick = () => { $('rules').hidden = false; };
$('attr-rules').innerHTML = Object.values(ATTRS).map((a) => `<span>${a.icon} ${a.name}</span>`).join('');
for (const id of ['react-table', 'react-rules']) $(id).innerHTML = Object.values(REACTIONS).map((r) => `<div class="react-row">
  <span class="react-dir"><span class="mark a-${r.mark}">${ATTRS[r.mark].icon} 묻음</span> ← <span class="attr-dot a-${r.attr}" title="${ATTRS[r.attr].name} 속성">${ATTRS[r.attr].icon}</span></span>
  <b>${r.icon} ${r.name}</b><span>${r.text}</span></div>`).join('');
$('react-btn').onclick = () => { $('react-ov').hidden = false; if (tut) tut.table = true; };
$('react-close').onclick = () => { $('react-ov').hidden = true; };
$('react-ov').onclick = (e) => { if (e.target.id === 'react-ov') $('react-ov').hidden = true; };
$('log-btn').onclick = () => { $('log-ov').hidden = false; $('log').scrollTop = $('log').scrollHeight; };
$('deck-btn').onclick = openDeck;
$('fx-btn').onclick = () => {
  fxOn = !fxOn;
  try { localStorage.setItem('s2:fx', fxOn ? 'on' : 'off'); } catch {}
  renderFxBtn();
};
renderFxBtn();
$('deck-close').onclick = () => { $('deck-ov').hidden = true; };
$('deck-ov').onclick = (e) => { if (e.target.id === 'deck-ov') $('deck-ov').hidden = true; };
$('log-close').onclick = () => { $('log-ov').hidden = true; };
$('log-ov').onclick = (e) => { if (e.target.id === 'log-ov') $('log-ov').hidden = true; };
$('portrait-btn').onclick = () => document.body.classList.add('allow-portrait');
$('rules-close').onclick = () => { $('rules').hidden = true; };
$('rules').onclick = (e) => { if (e.target.id === 'rules') $('rules').hidden = true; };
$('inspect').onclick = () => { $('inspect').hidden = true; };
$('dex-btn').onclick = openDex;
$('tut-btn').onclick = startTutorial;
$('dex-close').onclick = () => { $('dex').hidden = true; };
$('stats-btn').onclick = openStats;
$('stats-close').onclick = () => { $('stats').hidden = true; };
$('stats').onclick = (e) => { if (e.target.id === 'stats') $('stats').hidden = true; };
$('kw-rules').innerHTML = Object.values(KEYWORDS).map((k) => `<li><b>${k.name}</b> ${k.desc}</li>`).join('');
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('inspect').hidden) { $('inspect').hidden = true; return; }
  $('deck-ov').hidden = true;
  if (selected) { selected = null; render(); }
});

setupNotice();
showStart();
