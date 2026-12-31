# 시즌2 ② 카드 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 메인 30종, 고유 일반 30종, 공용 60종, 시너지 40쌍, 추천 덱 30개를 만들고 밸런스를 맞춘다.

**Architecture:** 카드는 데이터와 작은 효과 함수로만 쓰고, 효과는 `effectApi`를 거친다. 데이터 테스트가 설계의 숫자와 규칙을 지키는지 확인한다.

**Tech Stack:** 순수 ES 모듈, `node --test`(Node 22), 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-31-season2-design.md` (4·6·7·10·11장이 핵심)

## Global Constraints

- 시작점은 ① 세션이 올린 `season2` 브랜치의 뼈대다. **Task 1만은 뼈대가 없어도 시작할 수 있다.**
- 맡은 파일: `season2/src/cards.js synergies.js decks.js conditions.js matchups.js`, `season2/tools/`, `season2/test/cards.test.js`, `season2/CARDS.md`. 엔진에 새 기능이 필요하면 ① 세션에 요청한다.
- 해적단 속성: `flame` 🔥🌿 / `deep` 💧❄️⚡ / `frost` ❄️💧⚙️ / `alchemy` ⚡⚙️🔥 / `monkey` 🌿⚡ / `clock` ⚙️⚡.
- 비용 점수: 일반 −1~+1, 메인 0~+2. 새 키워드를 만들지 않고, 포자는 쓰지 않는다.
- 메인과 고유 카드의 id는 한번 정하면 바꾸지 않는다. 플레이어 저장에 남기 때문이다.
- 통합 브랜치는 `season2`. `main`에는 올리지 않는다.
- 기획자에게 보이는 말은 '단짝'이 아니라 **'시너지'**다.

## Review Focus

- 시너지 짝이 다른 해적단 고유 카드라 한 덱에 못 들어간다 → 데이터 테스트가 막는다. (Task 2)
- 카드 글과 실제 효과의 숫자가 다르다 → 카드마다 효과를 한 번씩 돌려 글의 숫자와 비교한다. (Task 3·4)
- 빈 갑판에서 무작위 대상 효과를 쓴다 → 오류 없이 넘어간다. (Task 2)
- 첫 카드가 늦게 나오는 추천 덱 → 비용 2 이하가 8장 이상. (Task 5)
- 한 속성만 모은 덱이 가장 세다 → 반응의 의미가 없어진다. 단일 속성 덱의 승률을 따로 잰다. (Task 6)

---

### Task 1: 메인 30종 초안과 승인

**Files:** Create `docs/season2-mains.md`

- [ ] **Step 1:** 해적단마다 메인 5종과 고유 일반 5종을 표로 쓴다. 메인 칸: 이름, 그림 이모지, 속성, 비용, 공/체, 키워드, 효과, 시너지 짝, 시너지 이름과 효과, 이 메인으로 짜는 덱의 방향 한 줄. 고유 일반 칸: 이름, 속성, 비용, 공/체, 효과.
  - 설계 4장의 기존 카드를 먼저 쓴다. 메인 5종은 덱 방향이 서로 달라야 하고, 비용도 4~8에 퍼지게 한다.
  - 해적단의 속성은 메인 5종에 모두 한 번 이상 나온다. 대표 속성은 2종 이상.
  - 짝은 고유 일반이나 공용 일반이고, 한 해적단 안에서 겹치지 않는다.
  - 머스탱+호크아이, 에드+윈리, 쿠잔+빙판 견습생은 설계 7장을 따른다.
- [ ] **Step 2:** 기획자에게 해적단별로 보여 주고 승인이나 수정을 받는다. **승인 전에는 메인을 코드에 넣지 않는다.**
- [ ] **Step 3:** 확정본을 커밋한다.

### Task 2: 데이터 테스트와 비용 점수 도구

**Files:** Modify `season2/tools/cost-check.js` · Create `season2/test/cards.test.js`

**Interfaces — Consumes:** `CARDS FACTIONS SYNERGIES RECOMMENDED validateDeck poolFor mainsOf`. **Produces:** `score(id)`(선원과 전술 모두), `EFFECT` 표.

- [ ] **Step 1:** `score`에 전술을 더한다. 전술 점수 = 효과 값 − (비용 × 2 + 1). 효과 값의 기준: 고른 적에게 피해 1 = 1.5, 무작위 적 1 = 1, 모든 적 1 = 2.5, 카드 1장 = 2, 선체 회복 1 = 0.7, 아군 공격력 1 = 1.3, 체력 1 = 1, 얼리기·묶기 = 2.5, 불붙이기 = 2.5, 보물 1 = 2. 시즌1 전술을 넣어 대부분 −2~+2에 드는지 보고 기준을 다듬는다.
- [ ] **Step 2:** 데이터 테스트를 쓴다. 카드를 다 채우기 전까지 실패하는 것이 정상이며, 남은 일을 보여 주는 목록으로 쓴다.
  - 메인 해적단마다 5, 고유 해적단마다 5, 공용 60이고 속성마다 10
  - 동전을 뺀 모든 카드에 `attr`, `tier`, `name`, `art`. 메인·고유에 `faction`이 있고 속성이 해적단 속성 안. 메인은 모두 선원
  - 전술에 `effect`와 `ai`. 이름과 키워드 id가 겹치거나 틀리지 않음
  - 시너지: 메인 30종이 정확히 한 번씩, 공용끼리 10쌍. 짝이 모두 선원이고 `poolFor`에 있음. 해적단 안에서 짝이 안 겹침
  - 추천 덱: 메인마다 하나, `validateDeck` 통과, 비용 2 이하 8장 이상, 시너지 짝 2장 이상
  - 점수가 일반 −1~+1, 메인 0~+2
  - 모든 카드를 빈 판, 적 1명, 양쪽이 가득 찬 판에서 써도 예외 없음
- [ ] **Step 3:** 커밋, 통합.

### Task 3: 공용 60종

**Files:** Modify `season2/src/cards.js`, `season2/src/synergies.js`, `season2/src/conditions.js`

- [ ] **Step 1:** 60종 목록을 만든다. 선원 40, 전술 20 안팎. 속성마다 10종이고, 비용 1·2·3을 각각 2종 이상, 5 이상을 1종 이상 둔다. 시즌1 공용과 6개 해적단에서 빠지는 카드를 먼저 쓰고, 다른 11개 해적단의 캐릭터·대표 카드는 쓰지 않는다. 속성의 느낌은 설계 6장을 따르고, 풀에는 회복·버티기를 준다. 표식을 묻히기 쉬운 싼 카드를 물·풀·얼음에 넉넉히 둔다.
- [ ] **Step 2:** 공용끼리 시너지 10쌍을 정한다. 서로 다른 속성끼리 6쌍 이상으로 해서 섞어 짤 이유를 만든다.
- [ ] **Step 3:** 카드 글에 숫자가 있는 효과마다 `effect`·`onPlay`를 돌려 결과를 확인하는 테스트를 더한다.
- [ ] **Step 4:** 구현한다. 상황에 따라 달라지는 카드는 `conditions.js`에 안내를 넣는다. 공용 관련 테스트 통과, 커밋, 통합.

### Task 4: 해적단 6개

**Files:** Modify `season2/src/cards.js`, `synergies.js`, `conditions.js`

Task 1이 승인된 해적단부터 하나씩 한다. 순서: `flame`, `deep`, `frost`, `alchemy`, `monkey`, `clock`. 튜토리얼이 `flame`을 쓰므로 먼저 한다.

- [ ] 해적단마다: 확정본대로 메인 5, 고유 5, 시너지 5를 넣고, 리더 스킬을 다시 보고, 효과 테스트를 더한 뒤 커밋·통합한다.
- [ ] 호크아이와 윈리에서 시너지로 옮긴 효과를 카드와 `conditions.js`에서 뺐는지 확인한다.
- [ ] 여섯이 끝나면 임시 카드를 모두 지운다.

### Task 5: 추천 덱 30개

**Files:** Modify `season2/src/decks.js`

- [ ] 메인마다 29장을 짠다. 확정본의 덱 방향을 따르고, 시너지 짝 2~3장, 서로 반응하는 속성 두 가지 이상을 넣는다. 같은 해적단의 추천 덱끼리 15장 이상 달라야 한다(테스트로 확인).
- [ ] `cards.test.js` 전체 통과. 커밋, 통합.

### Task 6: 밸런스

① 세션의 AI(Task 6)가 합쳐진 뒤 시작한다.

**Files:** Modify `season2/tools/matchups.js`, `season2/tools/simulate.js`, `season2/src/matchups.js`, 카드 파일들

**Interfaces — Produces:** `MATCHUPS = { games, date, rate: { [faction]: { [faction]: 비율 } }, mains: { [mainId]: 비율 } }`.

- [ ] **Step 1:** `matchups.js`를 고친다. 해적단 쌍마다 양쪽 메인을 골고루 돌려 가며 추천 덱으로 붙이고, 해적단 평균, 메인별 평균, 70% 넘는 상성, 선공 승률, 평균 턴, 판당 반응 수와 반응별 횟수, 시너지 발동률을 출력한다. `--write`는 `src/matchups.js`에 저장한다.
- [ ] **Step 2:** 한 속성만으로 짠 덱(그 속성 공용 10종 중 강한 것 위주)을 추천 덱과 붙이는 `--mono` 옵션을 넣는다. 55%를 넘으면 원인을 찾는다.
- [ ] **Step 3:** 조정한다. 순서는 ①반응 수치(`RULES`, ① 세션과 상의) → ②추천 덱 구성 → ③카드 수치. 카드를 바꿀 때마다 비용 점수도 지킨다. 목표: 해적단 48~52%, 상성 70% 이하, 메인 45~55%, 판당 반응 3~8번, 9개 반응이 모두 전체의 3% 이상.
- [ ] **Step 4:** 쌍마다 2000판으로 최종 확인하고 `--write`. `card-list.js`를 속성·시너지까지 나오게 고쳐 `season2/CARDS.md`를 만든다. 결과 숫자와 못 맞춘 항목을 그대로 기획자에게 알린다. 커밋, 통합.
