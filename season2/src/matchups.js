// node tools/matchups.js 200 --write 로 만든 파일이다. 손으로 고치지 말고 밸런스를 바꾸면 다시 만든다.
// 견문색 AI끼리 해적단 쌍마다 200판(선후공 번갈아)을 붙인 결과. rate[a][b] = a가 b를 이긴 비율.
export const MATCHUPS = {
 "games": 200,
 "date": "2026-12-31",
 "rate": {
  "deep": {
   "flame": 0.705,
   "monkey": 0.495,
   "clock": 0.39,
   "frost": 0.695,
   "alchemy": 0.6
  },
  "flame": {
   "deep": 0.295,
   "monkey": 0.435,
   "clock": 0.495,
   "frost": 0.67,
   "alchemy": 0.67
  },
  "monkey": {
   "deep": 0.505,
   "flame": 0.565,
   "clock": 0.42,
   "frost": 0.445,
   "alchemy": 0.33
  },
  "clock": {
   "deep": 0.61,
   "flame": 0.505,
   "monkey": 0.58,
   "frost": 0.53,
   "alchemy": 0.485
  },
  "frost": {
   "deep": 0.305,
   "flame": 0.33,
   "monkey": 0.555,
   "clock": 0.47,
   "alchemy": 0.66
  },
  "alchemy": {
   "deep": 0.4,
   "flame": 0.33,
   "monkey": 0.67,
   "clock": 0.515,
   "frost": 0.34
  }
 }
};
