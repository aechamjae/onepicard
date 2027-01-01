// 📢 공지사항: 버전별로 바뀐 점. 새 버전을 아직 안 봤으면 버튼에 빨간 점을 띄운다.
// 새 버전을 낼 때 NOTES 맨 앞에 항목을 하나 추가한다.

export const NOTES = [
  {
    version: '3.0.0',
    items: [
      '원피카 2가 열렸어요! 이제 덱을 직접 짜요. 뽑기로 얻은 메인 카드 1장에 일반 카드 29장을 더해 30장을 만들어요.',
      '해적단마다 첫 뽑기는 무료예요. AI에게 이기면 뽑기권을 1장 받아요.',
      '모든 카드에 속성이 생겼어요. 적 선원에게 묻은 표식에 다른 속성이 닿으면 반응이 터져요. 순서가 중요해요.',
      '정해진 두 선원이 내 갑판에 함께 서면 🔗 시너지가 발동해요.',
      '🎴 드래프트: 카드 3장 중 1장씩 11번만 고르면 덱이 완성돼요. 고른 카드는 3장씩 들어가요.',
      '시즌1은 그대로 있어요. 시작 화면의 ⛵ 시즌1 버튼으로 갈 수 있고, 시즌1 전적도 남아 있어요.',
    ],
  },
];

const $ = (id) => document.getElementById(id);
const KEY = 's2:noticeSeen';

function seen() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export function renderNoticeDot() {
  $('notice-btn').querySelector('.dot').hidden = seen() === NOTES[0].version;
}

export function openNotice() {
  $('notice-body').innerHTML = NOTES.map((n, i) => `
    <section class="notice-ver">
      <h3>v${n.version}${i === 0 ? ' <span class="new">최신</span>' : ''}</h3>
      <ul>${n.items.map((t) => `<li>${t}</li>`).join('')}</ul>
    </section>`).join('');
  $('notice').hidden = false;
  try { localStorage.setItem(KEY, NOTES[0].version); } catch {}
  renderNoticeDot();
}

export function setupNotice() {
  $('notice-btn').onclick = openNotice;
  $('notice-close').onclick = () => { $('notice').hidden = true; };
  $('notice').onclick = (e) => { if (e.target.id === 'notice') $('notice').hidden = true; };
  renderNoticeDot();
}
