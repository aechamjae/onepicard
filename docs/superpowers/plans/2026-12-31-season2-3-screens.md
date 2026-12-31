# 시즌2 ③ 화면 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 뽑기, 덱 짜기, 드래프트, 반응이 보이는 대전 화면, 튜토리얼을 만들고 시즌1과 연결한다.

**Architecture:** 대전 화면은 시즌1 `ui.js`를 이어받고, 새 화면은 파일을 나눈다. 규칙과 저장은 ① 세션의 함수만 부르고 화면에서 다시 계산하지 않는다.

**Tech Stack:** 순수 ES 모듈·CSS, 미리 깔린 Playwright(확인용), 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-31-season2-design.md` (8·9·10장이 핵심)

## Global Constraints

- 시작점은 ① 세션이 올린 `season2` 브랜치의 뼈대다. 뼈대가 없으면 기다린다.
- 맡은 파일: `season2/index.html style.css`, `season2/src/ui.js ui-gacha.js ui-build.js ui-draft.js fx.js stats.js notice.js`, `season2/test/ui/`. `deck.js`·`draft.js`·`save.js`가 아직 없으면 설계 10장의 형식으로 임시 값을 넣어 화면부터 만들고, 합쳐지면 바꾼다.
- 폰 가로 화면이 기본이다. 844×390과 667×375에서 가로 넘침이 없어야 하고, 누르는 곳은 40px 이상.
- localStorage 키는 모두 `s2:`로 시작한다. 새 의존성을 넣지 않는다.
- 글은 시즌1처럼 짧은 존댓말. '단짝'이 아니라 **'시너지'**라고 쓴다.
- 카드 개수나 이름을 코드에 박지 않는다. ② 세션이 바꾼다.
- 통합 브랜치는 `season2`. `main`에는 기획자가 허락한 뒤에만 올린다.

## Review Focus

- 뽑기 버튼을 연달아 누르거나 연출 중에 새로 연다 → 한 장만 나오고 결과가 남는다. (Task 2)
- 덱을 고치다가 저장하지 않고 나간다 → 저장할지 묻는다. (Task 3)
- 수집을 초기화해 메인이 없어진 덱을 고른다 → 이유를 알려 주고 대전은 막는다. (Task 3)
- 드래프트 중에 홈으로 가거나 새로 연다 → 이어서 고른다. (Task 4)
- 이긴 뒤 승리 화면에서 새로 열거나 버튼을 여러 번 누른다 → 뽑기권은 정확히 1장. (Task 2)

---

모든 Task의 확인: `season2/test/ui/<이름>.mjs`(Playwright, 844×390)를 `node`로 돌려 통과하고 콘솔 오류가 없어야 한다. 스크린샷을 직접 보고, 새 화면은 기획자에게 보낸다. 끝나면 커밋하고 통합한다.

### Task 1: 시작 화면

**Files:** Modify `season2/index.html`, `style.css`, `src/ui.js` · Test `season2/test/ui/start.mjs`

**Interfaces — Produces:** `startGame({ myDeck, foeDeck, tutorial })`. 덱은 설계 10장의 형식이고, 선공·난이도·친구 여부는 지금처럼 설정에서 읽는다.

- [ ] 확인 스크립트를 쓴다: **내 덱 / 드래프트**와 **AI / 친구**를 고를 수 있고, 새로 열어도 남는다. 난이도·순서·상대 줄은 AI일 때만 보인다. 해적단은 6개와 무작위가 나온다. **시즌1** 버튼이 `../`로 간다. `localStorage`에 `s2:`로 시작하지 않는 키가 새로 생기지 않는다.
- [ ] 구현한다. 제목은 "onepicard 시즌2", 버전은 `3.0.0`, 공지는 시즌2 첫 항목 하나로 새로 쓴다.

### Task 2: 뽑기와 쿠폰

**Files:** Create `season2/src/ui-gacha.js` · Modify `src/ui.js`, `index.html`, `style.css` · Test `season2/test/ui/gacha.mjs`

**Interfaces — Consumes:** `loadSave drawMain redeem addWin resetCollection ownsMain mainsOf`. **Produces:** `openGacha(factionId, { onClose })`.

- [ ] 확인 스크립트를 쓴다.
  - 첫 방문 해적단은 "무료 뽑기", 그 뒤에는 "뽑기권 N장". 뽑기권이 0이면 버튼이 꺼지고 "AI에게 이기면 1장 받아요"
  - 두 번 빠르게 눌러도 메인 1장. 연출 중 새로 열어도 그 카드를 갖고 있음
  - 못 가진 메인은 흐리게, 가진 메인은 또렷하게. 모두 모으면 "모두 모았어요!"
  - 쿠폰 `vvvvvv` → "모든 메인 카드를 얻었어요!", 5종 모두 또렷. 틀린 코드 → "없는 쿠폰이에요"
  - 수집 초기화는 한 번 더 물어보고, 확인하면 다시 "무료 뽑기"
  - AI에게 이기면 뽑기권이 정확히 1장 늘고 승리 화면에 표시. 패배·튜토리얼·친구·그만두기는 그대로
- [ ] 구현한다. 먼저 `drawMain`으로 저장하고 연출을 튼다. 연출은 2초 안쪽(보물 상자가 열리며 카드가 뒤집힘), 누르면 건너뛴다. 승리 보상은 승패가 정해지는 순간 `addWin`을 한 번만 부른다.

### Task 3: 덱 짜기

**Files:** Create `season2/src/ui-build.js` · Test `season2/test/ui/build.mjs`

**Interfaces — Consumes:** `poolFor mainsOf validateDeck fillDeck putDeck removeDeck ownsMain SYNERGIES REACTIONS`. **Produces:** `openDecks(factionId, { onPlay(deck), allowRecommended })`.

- [ ] 확인 스크립트를 쓴다.
  - 가진 메인만 고를 수 있다. 메인을 고르고 **추천 채우기** → 30/30, 넣어 둔 카드는 그대로
  - 카드를 누르면 +1, 덱 목록에서 누르면 −1. 3장이면 더 안 들어가고 알려 준다. 길게 누르면 자세히 보기
  - 속성·비용 거르기가 함께 적용된다
  - 비용 그래프, 덱 안에서 낼 수 있는 반응, 시너지(완성된 것과 짝이 빠진 것)가 덱을 바꿀 때마다 바뀐다
  - 메인을 바꿔도 일반 카드는 남는다
  - 23장짜리도 저장되지만 대전 버튼은 꺼지고 `validateDeck`의 첫 이유가 보인다
  - 저장 안 하고 나가면 묻는다. 덱은 해적단마다 5개까지이고 이름 바꾸기·지우기가 된다
  - 메인이 없는 덱은 "이 메인 카드가 아직 없어요"라고 나오고 대전할 수 없다
- [ ] 설계 9장의 그림대로 구현한다. AI 상대는 상대 해적단의 메인을 무작위로 골라 `RECOMMENDED`를 쓴다.

### Task 4: 드래프트

**Files:** Create `season2/src/ui-draft.js` · Test `season2/test/ui/draft.mjs`

**Interfaces — Consumes:** `startDraft pickDraft autoDraft setDraft`. **Produces:** `openDraft(factionId, { onDone(deck) })`.

- [ ] 확인 스크립트를 쓴다: 메인 3장 → 일반 29번 → 대전 시작. 위에 "12/30"과 지금까지의 비용 그래프·속성·시너지. 메인의 시너지 짝에는 🔗. 중간에 새로 열면 같은 후보로 이어짐. 대전을 시작하면 저장된 드래프트가 비워짐. 해적단 고르기에 "고르던 드래프트 이어 하기"와 "버리기".
- [ ] 구현한다. 고르면 0.3초 안에 다음 후보가 나온다. AI 상대는 `autoDraft`를 쓴다.

### Task 5: 대전 화면

**Files:** Modify `season2/src/ui.js`, `fx.js`, `index.html`, `style.css` · Test `season2/test/ui/battle.mjs`

**Interfaces — Consumes:** `ATTRS REACTIONS reactionOf crew.mark state.events`. **Produces:** `playReactionFx(id, { fromEl, toEls })`, `playSynergyFx(aEl, bEl, name)`.

- [ ] 확인 스크립트를 쓴다. 상태를 직접 만들어 확인한다.
  - 모든 카드에 자체 속성 아이콘, 표식이 묻은 선원에는 모양이 다른 표식 배지. 둘을 헷갈리지 않게 표식은 "💧 묻음"처럼 읽힌다
  - 공격자나 적 대상 카드를 고르면, 반응이 날 적 위에 반응 이름이 미리 뜬다
  - `state.events` 순서대로 연출하고, 이름과 효과가 뜬 뒤 숫자가 바뀐다
  - 연출을 끄면 글자만 짧게 나온다. 연타와 미리 고르기가 시즌1처럼 된다
  - 반응표 버튼: `REACTIONS`에서 만든 9줄, **표식 ← 속성** 방향
  - 손패의 시너지 짝이 갑판에 있으면 🔗 표시
- [ ] 구현한다. 반응 연출은 0.5초, 시너지는 0.8초 안쪽. 아이콘과 글자를 함께 써서 색만으로 구분하지 않는다. `STUN`·상태 꼬리표와 겹치지 않게 배치한다.

### Task 6: 친구와 대결

**Files:** Modify `season2/src/ui.js`, `ui-build.js`, `ui-draft.js` · Test `season2/test/ui/duo.mjs`

- [ ] 확인 스크립트를 쓴다: 내 덱 모드는 1P·2P가 차례로 해적단과 덱(저장된 덱 또는 추천 덱, 안 가진 메인의 추천 덱도 가능)을 고른다. 드래프트는 1P가 끝나면 가림 화면을 거쳐 2P가 고른다. 2P 화면에 1P가 고른 카드가 보이지 않는다. 혼자 하던 드래프트 저장은 건드리지 않는다. 끝나도 뽑기권과 전적은 그대로.
- [ ] 구현한다.

### Task 7: 도감과 전적

**Files:** Modify `season2/src/ui.js`, `stats.js` · Test `season2/test/ui/dex.mjs`

**Interfaces — Consumes:** ②의 `MATCHUPS`(`rate`, `mains`).

- [ ] 확인 스크립트를 쓴다: 도감을 해적단별·속성별로 볼 수 있고, 메인은 보유 여부, 카드 자세히 보기에는 시너지가 나온다. 전적은 `s2:record`에 모드별로 쌓이고 난이도로 거를 수 있다. 상성표는 6×6, 메인별 승률은 30줄. 데이터가 비어 있어도 화면이 깨지지 않는다. 규칙 창에 속성·표식·반응·시너지 설명이 있다.
- [ ] 구현한다.

### Task 8: 튜토리얼

②의 `flame` 카드가 합쳐진 뒤 시작한다.

**Files:** Modify `season2/src/ui.js` · Test `season2/test/ui/tutorial.mjs`

- [ ] 고정 덱·손패·상대로 이 순서를 밟는다: 이기는 법과 바람 → 선원 내기 → 자체 속성 → 풀로 쳐서 🌿 표식 묻히기 → 불로 쳐서 **연소** 터뜨리기 → 순서가 반대면 안 터진다는 설명 → 시너지 완성 → 반응표 버튼 → 끝까지 두거나 마치기 → `flame` 무료 뽑기.
- [ ] 확인 스크립트로 처음부터 끝까지 밟고, 중간에 건너뛰기도 확인한다. 뽑기권과 전적은 그대로다. 단계마다 나오는 카드 이름은 `CARDS`에서 읽는다.

### Task 9: 마무리와 공개

①의 Task 7과 ②의 Task 6이 끝난 뒤 한다.

**Files:** Modify `season2/version.json`, `README.md`, (마지막에) 시즌1 `index.html`, `style.css`

- [ ] 설계 13장의 확인을 844×390, 667×375, 1280×800에서 모두 해 본다. `node --test "season2/test/*.test.js"`도 통과해야 한다.
- [ ] 시즌1을 열어 한 판 두고 기존 전적(`record` 키)이 남아 있는지 본다.
- [ ] 스크린샷과 못 맞춘 항목을 기획자에게 보내고, 직접 해 볼 수 있게 `main`에 `season2/`만 먼저 올려도 되는지 묻는다. 허락하면 `node season2/tools/bump-version.js` 뒤에 올린다. 이때 시즌1에는 버튼이 없어 주소를 아는 사람만 들어온다.
- [ ] 기획자가 해 보고 공개하자고 하면 시즌1 시작 화면에 **시즌2** 버튼을 넣고, 시즌1 버전을 올려 배포한다. README에 시즌2 설명을 더한다.
