// 모든 카드의 능력치·키워드·효과와 속성을 CARDS.md로 뽑는다. 사용: node tools/card-list.js
import { writeFileSync } from 'node:fs';
import { CARDS, FACTIONS, KEYWORDS } from '../src/cards.js';
import { ATTRS, REACTIONS } from '../src/attrs.js';
import { SYNERGIES } from '../src/synergies.js';

const kw = (d) => (d.keywords || []).map((k) => KEYWORDS[k].name).join(', ') || '–';
const stat = (d) => (d.type === 'crew' ? `${d.atk}/${d.hp}` : '전술');
const text = (d) => (d.text || '–').replace(/\|/g, '\\|');
const TIER = { main: '★ 메인', unique: '고유', common: '공용', token: '토큰' };
const row = (id) => {
  const d = CARDS[id];
  return `| ${d.art} ${d.name} | ${TIER[d.tier]} | ${d.attr ? ATTRS[d.attr].icon : '–'} | ${d.tier === 'token' ? '–' : d.cost} | ${stat(d)} | ${kw(d)} | ${text(d)} |`;
};
const head = '| 카드 | 등급 | 속성 | 비용 | 공/체 | 키워드 | 효과 |\n|---|---|---|---|---|---|---|';
const ORDER = ['main', 'unique', 'common', 'token'];
const byCost = (a, b) => ORDER.indexOf(CARDS[a].tier) - ORDER.indexOf(CARDS[b].tier) || CARDS[a].cost - CARDS[b].cost || CARDS[a].name.localeCompare(CARDS[b].name);

const out = [];
out.push(`# onepicard 시즌2 카드 목록`, '', `해적단 ${Object.keys(FACTIONS).length}개 · 카드 ${Object.keys(CARDS).length}종. \`node tools/card-list.js\`로 만든 파일이라, 카드를 고친 뒤 다시 실행하면 됩니다.`, '');
out.push('## 키워드', '', '| 키워드 | 설명 |', '|---|---|');
for (const k of Object.values(KEYWORDS)) out.push(`| ${k.name} | ${k.desc.replace(/\|/g, '\\|')} |`);
out.push('');

out.push('## 속성 반응', '', '선원은 자기 속성을 묻힌 채 나온다(번개는 묻히지 않는다). 묻은 속성에 다른 속성이 닿으면 터진다.', '', '| 묻은 속성 ← 닿은 속성 | 반응 | 효과 |', '|---|---|---|');
for (const r of Object.values(REACTIONS)) out.push(`| ${ATTRS[r.mark].icon} ← ${ATTRS[r.attr].icon} | ${r.icon} ${r.name} | ${r.text} |`);
out.push('');

// 시너지 표. 메인이 낀 것은 해적단 아래에, 공용끼리는 공용 아래에 적는다.
const synergyTable = (list) => ['**시너지 🔗**', '', '| 짝 | 이름 | 효과 |', '|---|---|---|', ...list.map((y) => `| ${CARDS[y.a].name} + ${CARDS[y.b].name} | ${y.name} | ${y.text} |`), ''];

for (const [f, fac] of Object.entries(FACTIONS)) {
  const sk = fac.skill;
  out.push(`## ${fac.emblem} ${fac.name}`, '', fac.desc, '');
  out.push(`**리더 스킬** ${sk.art} ${sk.name} (바람 ${sk.cost}${sk.treasureCost ? ` · 보물 ${sk.treasureCost}` : ''}): ${sk.text}`, '');
  out.push(head);
  for (const id of Object.keys(CARDS).filter((id) => CARDS[id].faction === f).sort(byCost)) out.push(row(id));
  out.push('', ...synergyTable(SYNERGIES.filter((y) => CARDS[y.a].faction === f)));
}

out.push('## 🃏 공용 카드', '', head);
for (const id of Object.keys(CARDS).filter((id) => !CARDS[id].faction).sort(byCost)) out.push(row(id));
out.push('', ...synergyTable(SYNERGIES.filter((y) => !CARDS[y.a].faction)));

writeFileSync(new URL('../CARDS.md', import.meta.url), out.join('\n'));
console.log(`CARDS.md 저장 (${Object.keys(CARDS).length}종)`);
