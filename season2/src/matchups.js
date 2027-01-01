// node tools/matchups.js 2000 --write 로 만든 파일이다. 손으로 고치지 말고 밸런스를 바꾸면 다시 만든다.
// 견문색 AI끼리 해적단 쌍마다 2000판(선후공 번갈아)을 추천 덱으로 붙인 결과. rate[a][b] = a가 b를 이긴 비율, mains[id] = 그 메인 추천 덱의 승률.
export const MATCHUPS = {
 "games": 2000,
 "date": "2027-01-01",
 "rate": {
  "deep": {
   "flame": 0.508,
   "monkey": 0.531,
   "clock": 0.509,
   "frost": 0.467,
   "alchemy": 0.501
  },
  "flame": {
   "deep": 0.492,
   "monkey": 0.402,
   "clock": 0.545,
   "frost": 0.66,
   "alchemy": 0.488
  },
  "monkey": {
   "deep": 0.469,
   "flame": 0.599,
   "clock": 0.48,
   "frost": 0.526,
   "alchemy": 0.441
  },
  "clock": {
   "deep": 0.491,
   "flame": 0.456,
   "monkey": 0.521,
   "frost": 0.488,
   "alchemy": 0.484
  },
  "frost": {
   "deep": 0.534,
   "flame": 0.341,
   "monkey": 0.474,
   "clock": 0.513,
   "alchemy": 0.653
  },
  "alchemy": {
   "deep": 0.499,
   "flame": 0.513,
   "monkey": 0.56,
   "clock": 0.517,
   "frost": 0.348
  }
 },
 "mains": {
  "jinbe": 0.52,
  "usopp": 0.544,
  "cachalot": 0.492,
  "sanji": 0.527,
  "flotsam": 0.488,
  "chopper": 0.516,
  "abyss": 0.509,
  "ace": 0.519,
  "seakraken": 0.507,
  "inferno": 0.481,
  "donkeykong": 0.449,
  "electivire": 0.53,
  "wukong": 0.514,
  "kingkong": 0.527,
  "kraken": 0.494,
  "vegapunk": 0.513,
  "ironman": 0.515,
  "golem": 0.474,
  "optimus": 0.473,
  "bigben": 0.465,
  "scrat": 0.475,
  "sid": 0.533,
  "diego": 0.51,
  "frostqueen": 0.488,
  "jarul": 0.507,
  "edward": 0.5,
  "armstrong": 0.497,
  "kimblee": 0.471,
  "alphonse": 0.471,
  "mustang": 0.497
 }
};
