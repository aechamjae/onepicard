// node tools/matchups.js 2000 --write 로 만든 파일이다. 손으로 고치지 말고 밸런스를 바꾸면 다시 만든다.
// 견문색 AI끼리 해적단 쌍마다 2000판(선후공 번갈아)을 추천 덱으로 붙인 결과. rate[a][b] = a가 b를 이긴 비율, mains[id] = 그 메인 추천 덱의 승률.
export const MATCHUPS = {
 "games": 2000,
 "date": "2027-01-01",
 "rate": {
  "deep": {
   "flame": 0.572,
   "monkey": 0.487,
   "clock": 0.504,
   "frost": 0.467,
   "alchemy": 0.5
  },
  "flame": {
   "deep": 0.429,
   "monkey": 0.367,
   "clock": 0.535,
   "frost": 0.645,
   "alchemy": 0.476
  },
  "monkey": {
   "deep": 0.513,
   "flame": 0.633,
   "clock": 0.465,
   "frost": 0.525,
   "alchemy": 0.467
  },
  "clock": {
   "deep": 0.496,
   "flame": 0.465,
   "monkey": 0.535,
   "frost": 0.509,
   "alchemy": 0.507
  },
  "frost": {
   "deep": 0.534,
   "flame": 0.356,
   "monkey": 0.476,
   "clock": 0.491,
   "alchemy": 0.627
  },
  "alchemy": {
   "deep": 0.5,
   "flame": 0.524,
   "monkey": 0.533,
   "clock": 0.493,
   "frost": 0.373
  }
 },
 "mains": {
  "jinbe": 0.49,
  "usopp": 0.449,
  "cachalot": 0.539,
  "sanji": 0.489,
  "flotsam": 0.518,
  "chopper": 0.489,
  "abyss": 0.46,
  "ace": 0.498,
  "seakraken": 0.524,
  "inferno": 0.528,
  "donkeykong": 0.511,
  "electivire": 0.55,
  "wukong": 0.532,
  "kingkong": 0.526,
  "kraken": 0.485,
  "vegapunk": 0.508,
  "ironman": 0.495,
  "golem": 0.5,
  "optimus": 0.525,
  "bigben": 0.484,
  "scrat": 0.498,
  "sid": 0.507,
  "diego": 0.484,
  "frostqueen": 0.473,
  "jarul": 0.52,
  "edward": 0.497,
  "armstrong": 0.447,
  "kimblee": 0.49,
  "alphonse": 0.504,
  "mustang": 0.486
 }
};
