// 속성과 반응표. 엔진과 화면이 함께 쓴다.

export const ATTRS = {
  fire: { name: '불', icon: '🔥' },
  water: { name: '물', icon: '💧' },
  ice: { name: '얼음', icon: '❄️' },
  bolt: { name: '번개', icon: '⚡' },
  grass: { name: '풀', icon: '🌿' },
  steel: { name: '강철', icon: '⚙️' },
};

// 적에게 묻은 표식(mark)에 속성(attr)이 닿으면 터진다. 반대 순서로는 터지지 않는다.
export const REACTIONS = {
  steam: { mark: 'fire', attr: 'water', name: '증기', icon: '♨️', text: '그 선원은 이번 턴이 끝날 때까지 반격하지 못한다(가시 포함). 붙은 불은 꺼진다.' },
  melt: { mark: 'ice', attr: 'fire', name: '융해', icon: '🫠', text: '이번 공격이나 효과의 피해 +2. 피해가 없는 효과라면 2 피해. 얼어 있었다면 녹는다.' },
  blaze: { mark: 'grass', attr: 'fire', name: '연소', icon: '🔥', text: '불이 붙는다(주인 턴이 시작될 때마다 2 피해).' },
  shock: { mark: 'water', attr: 'bolt', name: '감전', icon: '⚡', text: '양옆 선원에게 1 피해씩.' },
  freeze: { mark: 'water', attr: 'ice', name: '빙결', icon: '❄️', text: '얼어서 다음 턴에 공격할 수 없다.' },
  thunder: { mark: 'grass', attr: 'bolt', name: '벼락', icon: '🌩️', text: '다른 무작위 적 선원 하나에게 2 피해. 없으면 아무 일도 없다.' },
  discharge: { mark: 'steel', attr: 'bolt', name: '방전', icon: '🔋', text: '공격력 -1(0 밑으로는 안 내려간다).' },
  shatter: { mark: 'ice', attr: 'steel', name: '파쇄', icon: '🔨', text: '보호막과 수호를 잃는다. 얼어 있었다면 그대로 얼어 있다.' },
  harvest: { mark: 'grass', attr: 'steel', name: '수확', icon: '🌾', text: '반응을 터뜨린 쪽 배의 선체 2 회복.' },
};
