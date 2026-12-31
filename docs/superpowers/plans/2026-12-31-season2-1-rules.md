# 시즌2 ① 규칙 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 시즌2의 뼈대, 속성·반응·시너지 엔진, 덱·드래프트·저장, 반응을 쓸 줄 아는 AI를 만든다.

**Architecture:** 시즌1을 `season2/`로 복사하고, 화면과 독립된 규칙 모듈을 고치거나 더한다. 속성 닿기는 `effectApi`와 공격 처리 안에서만 일어난다.

**Tech Stack:** 순수 ES 모듈, `node --test`(Node 22), 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-31-season2-design.md` (6·7·8·10장이 핵심)

## Global Constraints

- `season2/` 밖의 게임 파일은 고치지 않는다. `season2/`는 시즌1의 `src/`를 import하지 않는다.
- localStorage 키는 모두 `s2:`로 시작한다.
- 새 의존성과 빌드 과정을 넣지 않는다.
- 설계 10장의 이름과 형식을 그대로 쓴다. 바꿔야 하면 설계 문서를 먼저 고치고 다른 두 세션에 알린다.
- 맡은 파일: `season2/src/attrs.js engine.js ai.js deck.js draft.js save.js difficulty.js`, `season2/test/`. 뼈대(Task 1)를 올린 뒤에는 나머지 파일을 고치지 않는다.
- 통합 브랜치는 `season2`. 작업이 하나 끝날 때마다 테스트를 통과시키고 합친다. `main`에는 올리지 않는다.

## Review Focus

- 저장된 덱에 이제 없는 카드가 들어 있다 → 그 카드만 빠지고 게임은 켜진다. (Task 5)
- localStorage가 막혔거나 값이 깨졌다 → 빈 저장으로 시작하고, 그 판 동안은 메모리에 기억한다. (Task 5)
- 반응 피해로 공격 대상이나 옆 선원이 먼저 쓰러진다 → 오류 없이 공격이 끝나고 유언도 한 번만 터진다. (Task 2)
- AI가 미리 두어 본 수가 실제 판의 표식·시너지·키워드를 바꾼다 → 바뀌면 안 된다. (Task 6)
- 시너지 짝이 등장하자마자 쓰러진다 → 시너지는 발동하지 않고 기회도 남는다. (Task 3)

---

### Task 1: 뼈대

**Files:**
- Create: `season2/`(시즌1에서 복사), `season2/src/attrs.js`, `season2/src/deck.js`, `season2/src/synergies.js`, `season2/src/decks.js`, `season2/test/helpers.js`, `season2/test/game.test.js`
- Modify: `season2/src/{cards,engine,ui,conditions}.js`, `season2/index.html`, `season2/manifest.webmanifest`, `season2/tools/*.js`

**Interfaces — Produces:** 설계 10장의 `ATTRS`, `REACTIONS`, `FACTIONS`, `SYNERGIES`(빈 배열), `RECOMMENDED`, `mainsOf`, `validateDeck`, `poolFor`, `fillDeck`, `createGame({ decks, names, handicap, rng })`. 플레이어에는 `factionId`와 `mainId`가 있다. 테스트용으로 `export function makeCrew(defId)`.

- [ ] **Step 1:** 작업 브랜치(설계 문서가 있는 브랜치)에서 `season2` 브랜치를 만들고, `index.html style.css src tools version.json manifest.webmanifest`를 `season2/`로 복사한다. 아이콘 경로는 `../`로 바꾼다.
- [ ] **Step 2:** `attrs.js`를 설계 6장 표 그대로 쓴다.
- [ ] **Step 3:** 임시 카드를 만든다. `cards.js`에서 6개 해적단(`flame deep frost alchemy monkey clock`)의 카드와 공용 카드, 필요한 토큰만 남긴다. `attr`은 해적단의 대표 속성으로, 공용은 6개 속성을 돌아가며 붙인다. `tier`를 붙인다. 메인은 해적단마다 기존 카드 1장씩(제프, 라분, 쿠잔, 머스탱, 거프, 커티프람)이다. `COMMON`과 `FACTIONS[].deck`은 없앤다. 카드 내용은 ② 세션이 모두 바꾼다.
- [ ] **Step 4:** 시즌1 `ai.js`의 `TACTIC_AI`를 각 전술 카드의 `ai` 필드로 옮긴다. 거기서 쓰는 도우미(`strongest`, `value`, `dmg`)는 `cards.js`에 두고 export한다.
- [ ] **Step 5:** `test/helpers.js`를 만든다. 진짜 카드가 바뀌어도 규칙 테스트가 깨지지 않도록 시험용 카드를 `CARDS`에 등록해 쓴다.

```js
// t_fire … t_steel: 1비용 2/10 선원, 속성만 다름 (tier 'token')
// z_fire … z_steel: 0비용 전술, target 'foeCrew', effect: g.damageCrew(t, 1)
export function board(mine, theirs) // → { s, me: [crew], foe: [crew] }. 바람 10, 내 선원은 모두 공격 가능
export const attack = (s, a, d) => applyAction(s, { type: 'attack', attacker: a.uid, target: d.uid });
export function play(s, defId, target) // 손패에 넣고 바로 낸다
```

- [ ] **Step 6:** 실패하는 테스트를 쓴다(`game.test.js`): 추천 덱으로 만든 플레이어의 덱+손패가 30장(동전 제외)이고 메인이 정확히 1장. `validateDeck`은 정상 덱에 `[]`, 메인 없음 / 29장 / 같은 카드 4장 / 다른 해적단 고유 카드 / 없는 카드에는 빈 배열이 아닌 값. `fillDeck`은 이미 넣은 카드를 줄이지 않고 통과하는 덱을 돌려준다. 모든 해적단 쌍의 AI 대전이 3000수 안에 끝난다.
- [ ] **Step 7:** `deck.js`와 `createGame`을 구현해 통과시킨다. 메인이 없는 덱에 `fillDeck`을 부르면 그대로 돌려준다. 추천 덱만으로 모자라면 `poolFor`의 싼 카드부터 채운다.
- [ ] **Step 8:** 화면이 켜지게 최소한만 고친다. `ui.js`의 `startGame`은 고른 해적단의 첫 메인 추천 덱을 쓴다. `index.html` importmap에 설계 12장의 새 모듈 이름을 모두 넣는다. `ui.js`, `stats.js`, `notice.js`의 localStorage 키에 `s2:`를 붙인다. 도구는 추천 덱으로 돌게 고친다.
- [ ] **Step 9:** 확인하고 `season2` 브랜치에 푸시한다.

Run: `node --test "season2/test/*.test.js"` → 모두 통과. `git diff --stat main -- src index.html style.css tools version.json` → 비어 있음. 브라우저로 `/season2/`를 열어 한 턴을 두고 콘솔 오류가 없는지 본다.

**푸시한 뒤 기획자에게 "뼈대가 올라갔으니 ②③ 세션을 시작해도 된다"고 알린다.**

### Task 2: 표식과 반응

**Files:** Modify `season2/src/engine.js`, `season2/src/attrs.js` · Test `season2/test/reactions.test.js`

**Interfaces — Produces:** `reactionOf(mark, attr)`, `crew.mark`, `state.events`, `effectApi(s, pi, source)`에서 `source`는 `{ attr }` 또는 `null`(리더 스킬·시너지). `RULES`에 `meltDamage: 2, shockDamage: 1, thunderDamage: 2, dischargeAtk: 1, harvestHeal: 2`.

- [ ] **Step 1:** 실패하는 테스트를 쓴다. 9개 반응마다 바른 방향과 반대 방향을 하나씩 확인하고, 여기에 다음을 더한다.

```js
test('물 다음 번개: 양옆 1 피해, 표식 소모', () => {
  const { s, me, foe } = board(['t_water', 't_bolt'], ['t_grass', 't_grass', 't_grass']);
  attack(s, me[0], foe[1]);
  assert.equal(foe[1].mark, 'water');
  attack(s, me[1], foe[1]);
  assert.equal(foe[1].mark, null);
  assert.deepEqual(foe.map((c) => c.hp), [9, 6, 9]);
  assert.equal(s.events.find((e) => e.type === 'reaction').id, 'shock');
});
test('번개는 표식을 남기지도 지우지도 않는다', () => {
  const { s, me, foe } = board(['t_fire', 't_bolt'], ['t_grass']);
  attack(s, me[0], foe[0]); attack(s, me[1], foe[0]);
  assert.equal(foe[0].mark, 'fire');
});
test('파쇄는 이번 공격을 막을 보호막을 먼저 없앤다', () => {
  const { s, me, foe } = board(['t_steel'], ['t_grass']);
  Object.assign(foe[0], { mark: 'ice', shield: true });
  attack(s, me[0], foe[0]);
  assert.equal(foe[0].hp, 8);
});
```

나머지 경우(이름 → 기대값):
  - 반응 없는 조합 → 새 표식으로 덮고 `burning`·`frozen`은 그대로
  - 증기 → 이번 턴 다른 선원이 때려도 반격·가시 없음, 다음 턴에는 반격함, `burning`은 꺼짐
  - 융해 → 공격 피해 4(2+2), 피해 없는 `freeze(uid, 'anchor')` 효과면 2 피해, `frozen` 풀림
  - 연소·빙결 뒤 표식 → 각각 `fire`, `ice`. 파쇄 뒤 `frozen`은 유지
  - 반격, 배 공격, 뻗기 옆 피해, 리더 스킬 → 닿지 않음
  - 리더 스킬의 `burn` → 표식은 `fire`가 되지만 `reaction` 이벤트 없음
  - 한 카드가 같은 적을 두 번 때림 → 닿기 1번. `damageAllFoes` → 적마다 1번, `damageAll` → 아군에는 안 닿음
  - 보호막에 막혀 피해 0 → 표식은 생김
  - 닻으로 묶기 → 표식은 카드 속성이고 `ice`가 되지 않음
  - 망령 부활 → 표식 유지, `cleanse` → 표식 제거
  - 감전으로 옆의 유언 선원이 쓰러짐 → 유언 1번. 벼락 대상이 없음 → 오류 없음
- [ ] **Step 2:** `node --test season2/test/reactions.test.js` → 실패 확인.
- [ ] **Step 3:** `engine.js`에 `function touch(s, pi, target, source) → { extra: number }`를 만들고 구현한다. 적을 건드리는 모든 `effectApi` 함수와 공격이 원래 효과 **전에** 부른다. 같은 `source` 객체는 닿은 uid를 기억한다. 등장·유언·턴 끝 효과의 `source`는 그 효과를 가진 카드의 속성이다. 파쇄로 잃은 수호는 `crew.lost`(배열)에 넣고 `hasKeyword`가 확인한다. 증기는 `crew.steamedTurn = s.turn`으로 표시한다.
- [ ] **Step 4:** 테스트 전체 통과를 확인하고 커밋, 통합한다.

### Task 3: 시너지

**Files:** Modify `season2/src/engine.js` · Test `season2/test/synergy.test.js`

**Interfaces — Produces:** `state.players[i].synergiesDone`, `{ type:'synergy', id, uids }` 이벤트.

- [ ] **Step 1:** 실패하는 테스트를 쓴다. 시험용 시너지를 `SYNERGIES`에 넣고 끝나면 뺀다: 둘째 선원을 내면 한 번 발동 / 손패로 돌아갔다가 다시 내도 다시 발동 안 함 / 등장 효과로 짝이 쓰러지면 발동 안 하고 `synergiesDone`도 비어 있음 / 부른 선원으로 완성돼도 발동 / 두 쌍이 동시에 완성되면 배열 순서 / 시너지로 적을 얼리면 표식 `ice`, 반응 없음 / 시너지가 부른 선원이 다른 시너지를 완성 / 상대 갑판의 시너지는 상대 것으로 발동.
- [ ] **Step 2:** `checkSynergies(s)`를 구현한다. 모든 `applyAction`이 끝날 때, 승패를 보기 전에 두 플레이어를 확인하고 더 발동할 것이 없을 때까지 되풀이한다.
- [ ] **Step 3:** 전체 테스트 통과, 커밋, 통합.

### Task 4: 드래프트

**Files:** Create `season2/src/draft.js` · Test `season2/test/draft.test.js`

**Interfaces — Consumes:** `mainsOf`, `poolFor`, `RECOMMENDED`, `SYNERGIES`. **Produces:** `startDraft`, `pickDraft`, `autoDraft`(설계 10장).

- [ ] **Step 1:** 실패하는 테스트를 쓴다: 첫 후보는 서로 다른 메인(최대 3장) / 이어서 29번 고르면 `offer`가 `null`이고 `validateDeck`이 `[]` / 후보 3장은 서로 다름 / 3장 고른 카드는 다시 안 나옴 / 후보에 없는 카드를 고르면 상태가 그대로 / 짝 카드가 첫 일반 후보에 나오는 비율이 다른 카드 평균의 1.6~2.3배(고정 시드 난수, 2만 번) / `autoDraft` 200번이 모두 유효.
- [ ] **Step 2:** 구현한다. 후보는 가중치(짝 2, 나머지 1)로 겹치지 않게 뽑는다. `autoDraft`는 후보마다 `추천 덱 장수 × 2 + (짝이면 3) − 그 비용대가 추천 덱보다 많으면 1`을 매겨 가장 높은 것을 고른다.
- [ ] **Step 3:** 전체 테스트 통과, 커밋, 통합.

### Task 5: 저장·가챠·쿠폰

**Files:** Create `season2/src/save.js` · Test `season2/test/save.test.js`

**Interfaces — Produces:** 설계 10장 `save.js`의 모든 함수. 키는 `s2:save`.

- [ ] **Step 1:** 실패하는 테스트를 쓴다. `globalThis.localStorage`를 가짜로 바꿔 끼운다.
  - 새 저장: 설계 10장의 모양이고 `v`는 1
  - 첫 뽑기는 무료(뽑기권 그대로), 같은 해적단 두 번째는 뽑기권 1장, 뽑기권이 없으면 `mainId`가 `null`이고 저장이 그대로
  - 한 해적단 메인을 끝까지 뽑으면 중복 없이 모두 나오고, 그다음은 `null`이며 뽑기권이 줄지 않음
  - `addWin`은 뽑기권 +1. 모든 메인을 가졌거나 `allCards`면 그대로
  - `redeem(save, ' vvvvvv ')` → `ok: true`, 모든 메인에 `ownsMain`이 참. 나중에 `CARDS`에 메인을 더해도 참. 틀린 코드, 대문자, 빈 칸 → `ok: false`, 저장 그대로
  - `resetCollection` → `owned`, `freeUsed`, `tickets`, `allCards`만 초기화되고 `decks`, `draft`는 유지
  - `putDeck`은 덜 짠 덱도 저장, 해적단마다 5개까지, 같은 `id`면 덮어씀
  - 깨진 JSON, `null`, 배열, 필드 빠짐 → 오류 없이 빈 값으로 채움
  - 없는 카드가 든 덱 → 그 카드만 빠짐. 없는 카드가 든 드래프트 → `null`
  - `getItem`·`setItem`이 예외를 던져도 `putDeck` 뒤 `loadSave()`에 그 덱이 있음
- [ ] **Step 2:** 구현하고 통과를 확인한다. 커밋, 통합.

### Task 6: 반응을 쓰는 AI

**Files:** Modify `season2/src/ai.js` · Test `season2/test/ai.test.js`

**Interfaces — Consumes:** `reactionOf`, `RULES`의 반응 수치. **Produces:** `aiNextAction(s, level)`(시즌1과 같음).

- [ ] **Step 1:** 실패하는 테스트를 쓴다.
  - 어려움 AI, 내 선원 `t_bolt`·`t_water`, 상대는 체력 1 옆 선원 둘을 낀 수호 선원 → 물로 먼저, 이어서 번개로 같은 선원을 침
  - 표식 `ice`에 체력 4인 적, 내 선원 `t_fire`(공격력 2) → 융해로 잡음
  - `aiNextAction` 앞뒤로 `structuredClone`한 플레이어 상태(`mark`, `lost`, `gained`, `synergiesDone` 포함)와 `events`가 같음. 난수는 비교하지 않음
  - 전술의 `ai`가 `false`면 내지 않음
- [ ] **Step 2:** `cloneState`에 새 필드의 복사를 넣는다. `chooseAttack` 점수에 반응 이득(융해는 처치 계산에 포함, 감전·벼락은 줄 피해, 빙결·방전은 막을 공격력, 증기는 안 받는 반격, 파쇄는 없앨 보호막·수호, 수확은 회복량 × 0.5)을 더하고, 이번 턴 뒤이어 칠 선원이 반응을 낼 수 있는 표식을 남기면 그 이득의 절반을 더한다. 리더 스킬과 시너지 완성은 기존처럼 미리 두어 보고 고른다.
- [ ] **Step 3:** 확인한다. 전체 테스트 통과. 같은 덱끼리 견문색과 보통을 400판 붙여 견문색 승률 65% 이상. 견문색 1판 평균 시간이 시즌1의 2배 이내.
- [ ] **Step 4:** 커밋, 통합. 기획자에게 "②의 밸런스 작업을 시작해도 된다"고 알린다.

### Task 7: 진짜 카드로 확인

②의 카드가 합쳐진 뒤에 한다.

- [ ] 추천 덱 30개의 모든 조합 10판씩, `autoDraft` 덱끼리 1000판을 오류 없이 끝낸다(`season2/test/full.test.js`, 판수는 환경 변수 `GAMES`로 줄일 수 있게 하고 기본은 1판).
- [ ] 나온 규칙 오류를 테스트로 재현한 뒤 고친다. 커밋, 통합.
