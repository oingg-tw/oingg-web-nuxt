// 一個鄉鎮市區裡的社區，和離它多近的設施。條件比的是「成交過的房子」：同一筆成交要同時符合總價、坪數、房數、每坪，社區才亮
// 一區一個檔（make/make-blocks.mjs 算的）：list 社區 { a 門牌, nm 名稱, o 幾個門牌, k 大樓 e／公寓 p／透天 h, n 樓層, y 完工年月, x、z 位置, s 成交, gap 透天離最近的門牌幾公尺, org 有沒有管理組織, v 成交行情, odd、pre 哪幾筆是特殊交易、預售 }，一區的 trend 是每個月的行情（make/make-worth.mjs）；
// 一筆成交 [第幾個月（2023-12 是 0）, 樓層, 坪數, 房數, 總價, 每坪, 車位, 1 是那個門號有一層 3 戶以上, 室內幾坪, 其中陽台幾坪（0 是沒有分開寫）, 公設比 %]，總價與車位是萬元；室內是主建物加陽台，算不出來的就沒有後三個，公設比算不出來的沒有最後一個；車位 0 是沒有、-1 是有但價錢沒分開寫，這種每坪是 0
// 二房東走進去看的是租約（make/lease.mjs）：一個門牌一個，s 換成租約，第五個是月租、第六個是租什麼
import type { Cond, Deal, Fact, Home, Level, Option, Place, Renewal, Scene, School, Spot, Summed, Town, Way, WayPage } from './types.ts'
import { APART, FAR, FEW, KINDS, KINDS_OF, REG, STOPS, TYPE, WAYS, fmt, from, int, on, renting, start, state } from './ways.ts'

/* ---------- 圖層 ---------- */
// 名稱、地圖上的字、顏色。前面是「離它多近」，FAR 那幾個是嫌惡設施，「離它多遠以外」
export const LAYERS: Record<string, [name: string, sign: string, color: string]> = {
  seen: ['外國客景點', '景', '#1c4e80'],
  inn: ['登記的民宿', '宿', '#8a4b1f'],
  mrt: ['捷運', '捷', '#2b6a99'],
  rail: ['火車站', '火', '#4a4a4a'],
  hsr: ['高鐵站', '鐵', '#a35200'],
  renew: ['都更案', '更', '#6a6a12'],
  hosp: ['醫院', '醫', '#b0443a'],
  el: ['國小', '小', '#3b7a49'],
  jr: ['國中', '中', '#1f7774'],
  hi: ['高中', '高', '#6656a3'],
  care: ['日照中心', '日', '#a34d7c'],
  nurse: ['安養護理', '養', '#3a4699'],
  lot: ['停車場', 'P', '#4c6177'],
  indu: ['工業區', '工', '#5f4a86'],
  tomb: ['殯葬設施', '殯', '#5a3247'],
  shrine: ['宮廟', '廟', '#5a3247'],
  gas: ['加油站', '油', '#5a3247'],
  sub: ['變電所', '變', '#5a3247'],
  tower: ['高壓電塔', '塔', '#5a3247'],
  waste: ['垃圾處理場', '垃', '#5a3247'],
  dirt: ['污染場址', '污', '#5a3247'],
  lpg: ['瓦斯分裝場', '瓦', '#5a3247'],
  sewage: ['污水處理廠', '水', '#5a3247']
}
// 災害範圍：可以一起開，只畫出來，不當條件。範圍的檔打開才讀
export const RISKS: Record<string, string> = { flood: '淹水模擬', wet: '淹水紀錄', fault: '斷層', slide: '山崩', sink: '地層下陷', salt: '海砂屋' }
export const SPOTS = new Set(['salt']) // 一點一點的，不是一塊範圍
export const inRisk = (g: Home, k: string) =>
  k === 'flood'
    ? g.f! > 0
    : k === 'fault'
      ? typeof g.q === 'string'
      : k === 'sink'
        ? g.s2! > 0
        : k === 'wet'
          ? Array.isArray(g.e)
          : k === 'slide' && g.l! > 0
export const groupOf = (k: string) => (FAR.has(k) ? 'far' : k in LAYERS || k === 'spot' ? 'near' : 'house')
// 國道塞車的四個時段
export const SLOTS: [string, string][] = [
  ['am', '平日上午'],
  ['pm', '平日下午'],
  ['sat', '週六'],
  ['sun', '週日']
]
// 這一區有沒有這一層：附近兩公里內一個都沒有，或那個縣市沒有公布，按鈕還是在，寫著附近沒有
export const inPlace = (d: Place | Scene, k: string) => (k === 'spot' ? !!d.spots : !!d.poi[k])
// 都更案在圖上、清單裡寫什麼：要蓋幾戶，還沒有戶數的寫哪一年核定
export const planned = (o: Pick<Renewal, 'u' | 'd'>) => (o.u ? `${int(o.u)} 戶` : `${o.d.slice(0, 4)} 核定`)
// 國小、國中可以改看學區：state.block.district 空的是看走路幾分鐘，ANY 是看學區、還沒選哪一所，其他是選好的那一所。同名的學校很多，連位置一起認
export const ANY = '?'
export const LEVELS: Level[] = ['el', 'jr']
export const idOf = ([n, x, z]: School) => `${n}@${x},${z}`
export const schoolOf = (id: string) => id.split('@')[0]!
export const zoned = (k: string) => state.block.district[k as Level] ?? ''
export const attending = (k: string) => (zoned(k) === ANY ? '' : zoned(k))
// 都市計畫的分區，只有台北市、新北市有圖（make/make-zones.mjs）。選了哪一種，沒選、只塗顏色是 0；社區的 g.zoning 是 1～3，其他的是分區的名字，0 是圖上沒有，沒有資料的縣市是空的
export const ZONES = ['圖上查不到', '住宅區', '商業區', '工業區']
export const zoning = () => +state.block.zoning || 0
export const zoningFact = (g: Home): Fact[] =>
  g.zoning === undefined
    ? []
    : [['都市計畫', typeof g.zoning === 'string' ? g.zoning : ZONES[g.zoning]!, `${g.of.town.c}${g.of.town.c === '台北市' ? ' 2025 年 1 月' : ' 2026 年 2 月'}的分區圖`]]
// 外國客去過的景點（data/visitors.json，跟選區的地圖共用）：p 是比例，第一個是全部旅客，後面照 lands 的順序；g 是範圍或路段，沒有的只有中心點
export const pct = (o: Spot) => Math.round(o.p[state.block.land]!)
export const CUT = 5 // 5% 以上才拿來量離多遠

/* ---------- 一個社區的數字 ---------- */
const MONTHS = 36
export const med = (a: number[]) => {
  const s = a.filter((v) => v).sort((x, y) => x - y)
  const n = s.length
  return n ? (n % 2 ? s[n >> 1]! : (s[n / 2 - 1]! + s[n / 2]!) / 2) : null
}
export const one = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10)
const whole = (v: number | null) => (v === null ? null : Math.round(v))
export const DEAL = ['total', 'size', 'unit', 'age']
export const LETS = ['rent', 'size', 'age', 'lift', 'stairs']
export const house = () => (renting() ? LETS : DEAL) // 房子的條件：看全台、看一區是同一套，拿同一筆成交（二房東是同一份租約）來比
export const liftOf = (g: Home) => (g.k === 'e' ? 'lift' : 'stairs')
export const storey = (v: number | string) => (typeof v === 'number' ? v : v.startsWith('地下') ? 0 : Infinity) // 沒寫樓層的，選了幾樓以下就不算
// 二房東的租金地圖：正在看租約，不是買賣。kind：租什麼；分租和套房沒有「幾房」（寫的是整戶有幾房）
export const leasing = () => state.way === 'blocks' && renting()
export const kind = () => state.block.kind
export const roomed = () => !renting() || !kind()
// 坪數看哪一種：權狀（含公設）或室內。租約只有一種
export const inner = () => state.block.inner && !renting()
// 好幾個門牌合起來的月租：不到 10 份、或同一個門牌占了三分之一以上，不當行情
export const fair = (l: Home[]) => {
  const n = l.reduce((s, g) => s + g.now.length, 0)
  return n < FEW || l.some((g) => g.now.length * 3 >= n) ? null : whole(med(l.flatMap((g) => g.now.map((s) => s[4]))))
}
// 第幾個月完工；一筆成交為什麼不算行情（算的是空的）。make/make-worth.mjs 也是這樣分
export const finished = (g: Home) => (g.y ? (+g.y.slice(0, 4) - 2023) * 12 + +g.y.slice(5, 7) - 12 : -Infinity)
export const apart = (g: Home, s: Deal) =>
  s[0] < g.done || g.pre?.has(s)
    ? '預售約'
    : g.odd?.has(s)
      ? '親友這類特殊交易'
      : g.k === 'h' || +s[1] > 1
        ? ''
        : s[1] === 1
          ? '一樓'
          : '地下室或沒寫樓層'
// 社區寫的總價（4）、每坪（5）看哪幾筆：不算行情的先拿掉，近一年有三筆以上就只看近一年；拿掉就沒有了的才照原來的
export const core = (g: Home | Summed, i: 4 | 5) => {
  if (g.town) return g.now
  const l = g.now.filter((s) => s[i])
  const a = l.filter((s) => !apart(g, s))
  const y = a.filter((s) => s[0] >= MONTHS - 12)
  return y.length >= 3 ? y : a.length ? a : l
}
// 坪數寫哪一筆：算得出公設比的裡面，室內大小排在正中間的那一筆（都算不出來就看全部）。權狀、室內是同一間的，才對得起來
export const middle = (g: Home | Summed) => {
  const l = g.now.filter((s) => s[8])
  const k = l.filter((s) => s.length > 10)
  const p = (k.length ? k : l).sort((a, b) => a[8]! - b[8]!)
  return p[(p.length - 1) >> 1]
}
// 清單拉遠了一列是一個鄉鎮市區
export const summed = (town: Town, l: Home[]): Summed => ({
  t: town.t,
  c: town.c,
  town,
  k: KINDS_OF.reduce((a, k) => (l.filter((g) => g.k === k).length > l.filter((g) => g.k === a).length ? k : a)),
  rent: fair(l),
  now: l.flatMap((g) => g.now),
  near: {},
  age: null
})
// 租金地圖放大到一個門牌寫一個月租的比例；圈圈太多就還是一列一個鄉鎮市區
export const CELLS = 0.075
export const crowded = (l: Home[], { x, y, k }: { x: number; y: number; k: number }, w: number, h: number) =>
  k > CELLS && l.reduce((n, g) => n + +(g.x > x && g.z > y && g.x < x + w * k && g.z < y + h * k), 0) > 40
export const title = (g: Home) => g.nm ?? g.a
export const plates = (g: Home) => (g.o! > 1 ? `${g.a}等 ${g.o} 個門牌` : g.a)
// 距離都寫成走路幾分鐘，一分鐘 80 公尺，出檔前就算好。附近的照街道實際走的路（d.walk，make/make-walk.py），不滿一分鐘算一分鐘；嫌惡設施照直線估（d.far，build.mjs），捨去零頭
export const mins = (v: number | null) => (v ? `${v} 分鐘` : '不到 1 分鐘')
export const ym = (m: number) => `${2023 + Math.floor((m + 11) / 12)}/${((m + 11) % 12) + 1}` // 0 是 2023/12
// 近一年的，算行情時用
export const lately = (s: Deal) => s[0] >= MONTHS - 12
export const SPAN = MONTHS

/* ---------- 條件 ---------- */
const high = (v: number) => (v ? `${v} 樓以下` : '不要')
// start：打開那一種設施，拉桿先停在這裡（使用者 2026-12-30：「就是只給預設值，不說為什麼」）。數字是趨勢實驗室給的：捷運走路超過 20 分鐘、公墓超過 6 分鐘房價就沒差（公墓 12-31 改的），其他量不出來的一律 10；工業區是設計圖上定的 5。宮廟、加油站滿街都是，10 分鐘外板橋只剩 1%、37% 的社區，從 3 開始。外國客景點、民宿不在他給的裡面，打開只看位置，不篩；都更案永遠只看位置（flat）
const by = (k: string): Cond => ({
  start: { mrt: 20, indu: 5, tomb: 6, shrine: 3, gas: 3, seen: 0, inn: 0, renew: 0 }[k] ?? 10,
  flat: k === 'renew',
  name: () => `離${LAYERS[k]![0]}`,
  short: LAYERS[k]![0],
  unit: '分鐘',
  layer: k,
  col: () => `${LAYERS[k]![0]}\n（分鐘）`,
  get: (g: Home) => g.near[k]?.[0] ?? null,
  cell: int,
  ...(FAR.has(k)
    ? { range: [0, 15, 1], text: (v: number) => `走路 ${v} 分鐘外` }
    : { max: true, open: true, range: [0, 30, 1], text: (v: number) => `走路 ${v} 分鐘內` })
})
const CONDS: Record<string, Cond> = {
  // 整層九成五在 8 萬以下，套房、雅房在 5 萬以下，再過去的收在最後一格
  rent: {
    name: () => '月租',
    unit: '元',
    col: () => '月租\n（元）',
    of: 4,
    get: (g: Home | Summed) => (g.town ? g.rent : whole(med(g.now.map((s) => s[4])))),
    max: true,
    get range(): Cond['range'] {
      return kind() ? [5000, 50000, 1000] : [10000, 80000, 1000]
    },
    text: (v) => `${int(v)} 元以下`,
    cell: int
  },
  total: {
    name: () => '總價',
    unit: '萬',
    col: () => '總價\n（萬元）',
    of: 4,
    get: (g: Home) => whole(med(core(g, 4).map((s) => s[4]))),
    max: true,
    range: [100, 10000, 50],
    stops: STOPS.total,
    text: (v) => `${int(v)} 萬元以下`,
    cell: int
  },
  size: {
    name: () => (inner() ? '室內坪數' : renting() ? '坪數' : '權狀坪數'),
    get short() {
      return inner() ? '室內坪數' : '坪數'
    },
    unit: '坪',
    col: () => `${inner() ? '室內' : renting() ? '坪數' : '權狀'}\n（坪）`,
    get of() {
      return inner() ? 8 : 2
    },
    get: (g: Home) =>
      leasing() ? one(med(g.now.map((s) => s[2]))) : (middle(g)?.[inner() ? 8 : 2] ?? (inner() ? null : one(med(g.now.map((s) => s[2]))))),
    get range(): Cond['range'] {
      return inner() ? [5, 50, 1] : [8, 70, 1]
    },
    text: (v) => `${v} 坪以上`,
    cell: fmt
  },
  unit: {
    name: () => '每坪',
    unit: '萬',
    col: () => '每坪\n（萬元）',
    of: 5,
    get: (g: Home) => one(med(core(g, 5).map((s) => s[5]))),
    max: true,
    range: [2, 250, 1],
    stops: STOPS.unit,
    text: (v) => `${v} 萬元以下`,
    cell: fmt
  },
  age: {
    name: () => '屋齡',
    unit: '年',
    col: () => '屋齡\n（年）',
    get: (g: Home) => g.age,
    max: true,
    range: [1, 55, 1],
    text: (v) => `${v} 年以內`,
    cell: int
  },
  // 二房東的：有電梯、沒電梯各自選幾樓以下，一起算；拉到 0 是那一種不要。透天整棟算沒電梯，不看樓層
  lift: {
    name: () => '有電梯的幾樓以下',
    short: '有電梯',
    unit: '樓',
    least: '不要',
    max: true,
    range: [0, 20, 1],
    text: high,
    col: () => '',
    get: () => null,
    cell: int
  },
  stairs: {
    name: () => '沒電梯的幾樓以下',
    short: '沒電梯',
    unit: '樓',
    least: '不要',
    max: true,
    range: [0, 6, 1],
    text: high,
    col: () => '',
    get: () => null,
    cell: int
  },
  // 幾筆（幾份）：一個社區的，或一個鄉鎮市區的。只列出來，不能拉
  cnt: {
    name: () => (state.way === 'blocks' ? '租約' : renting() ? '符合的租約' : '符合的成交'),
    get short() {
      return renting() ? '租約' : '成交'
    },
    get unit() {
      return renting() ? '份' : '筆'
    },
    col: () => (renting() ? '租約\n（份）' : '成交\n（筆）'),
    get: (g: Home | Town) => ('now' in g ? g.now.length : g.cnt),
    range: [0, 0, 1],
    text: int,
    cell: int
  },
  ...Object.fromEntries(Object.keys(LAYERS).map((k) => [k, by(k)])),
  spot: {
    name: () => '車位價格',
    short: '車位價格',
    unit: '萬',
    layer: 'spot',
    col: () => '車位\n（萬元）',
    get: (g: Home) => g.spot,
    max: true,
    range: [50, 450, 10],
    text: (v) => `${v} 萬元以下`,
    cell: int
  }
}
// 用選的條件，每一頁共用
export const picks = (): Option[] => [
  ...(/day|any/.test(from()) ? [REG()] : []),
  ...(renting()
    ? [
        {
          id: 'kind',
          name: '租什麼',
          list: KINDS.map((n, i) => [i, n] as const),
          now: kind(),
          set: (v: string) => {
            if (!+v !== !kind()) delete on().rent
            state.block.kind = +v
          }
        }
      ]
    : []),
  TYPE(!renting()),
  ...(renting()
    ? [
        {
          id: 'crowd',
          name: '一層幾戶',
          list: [
            ['', '不限'],
            ['1', '排除 3 戶以上']
          ],
          now: state.block.crowd ? '1' : '',
          set: (v: string) => {
            state.block.crowd = !!v
          }
        } satisfies Option
      ]
    : []),
  ...(roomed()
    ? [
        {
          id: 'beds',
          name: '幾房',
          multi: true,
          list: [
            ['', '不限'],
            ['1', '1'],
            ['2', '2'],
            ['3', '3'],
            ['4', '4 以上']
          ],
          now: state.block.beds,
          set: (v: string) => {
            const l = state.block.beds
            state.block.beds = !v ? '' : l.includes(v) ? l.replace(v, '') : [...l, v].sort().join('')
          }
        } satisfies Option
      ]
    : []),
  {
    id: 'org',
    name: '管理組織',
    list: [
      ['', '不限'],
      ['y', '有'],
      ['n', '沒有']
    ],
    now: state.block.org,
    set: (v) => {
      state.block.org = v
    }
  },
  {
    id: 'zoning',
    name: '分區',
    list: [
      ['', '不限'],
      [1, '住宅區'],
      [2, '商業區']
    ],
    now: zoning() || '',
    // 打開就塗顏色，選回不限也還塗著
    set: (v) => {
      state.block.zoning = v || ANY
    }
  },
  ...(renting()
    ? []
    : [
        {
          id: 'span',
          name: '成交',
          list: [
            [1, '近 1 年'],
            [3, '近 3 年']
          ],
          now: state.block.span,
          set: (v: string) => {
            state.block.span = +v
          }
        } satisfies Option
      ])
]
// 每一頁的條件，看全台和走進一區是同一套（使用者 2026-12-30：「所以根據焦距調整UI? 我認為這會造成誤導」）：房子的、這一頁自己比的（鄉鎮市區的數字）、附近和嫌惡設施。外國客景點只有安盈收租有，登記的民宿只有看得到日租的有
for (const [way, w] of Object.entries(WAYS))
  w.conds = Object.fromEntries([
    ['cnt', CONDS.cnt!],
    ...(way.startsWith('rent') ? LETS : DEAL).map((k): [string, Cond] => [k, CONDS[k]!]),
    ...Object.entries(w.conds),
    ...Object.entries(CONDS).filter(([k, c]) => c.layer && !(k === 'seen' && way === 'home') && !(k === 'inn' && !/day|any/.test(way)))
  ])
const FIRST: Record<Way, string[]> = {
  home: ['total', 'age', 'years'],
  'buy-any': ['total', 'yield', 'rev', 'inn'],
  'buy-day': ['total', 'rev', 'inns', 'inn'],
  'buy-month': ['total', 'yield', 'rent'],
  'rent-any': ['rent', 'times', 'rev', 'floor', 'inn'],
  'rent-day': ['rent', 'rev', 'inn'],
  'rent-month': ['rent', 'times', 'floor', 'room']
}
// 回到一打開的樣子：這一頁，或每一頁
export const restart = (ways = Object.keys(FIRST) as Way[]) => {
  for (const way of ways) start(way, FIRST[way])
}
restart()
export const conds = () => WAYS[from()].conds

// 正在看的是一區的時候，標題、網址、規定換成那一區的
const own = () => from() === 'home'
export const placePage = (t: Town): Pick<WayPage, 'path' | 'h1' | 'title' | 'rule'> => {
  const w = WAYS[from()]
  const ask = own() ? '選哪個社區？' : renting() ? '月租多少？' : '週邊有什麼？'
  const near = renting() ? '附近' : ''
  return {
    path: own() ? `/home/${t.s[0]}` : `${w.path}?at=${t.s[0]}`,
    h1: `${t.t}${near}，${ask}`,
    title: `${t.c}${t.t}${near}，${ask}`,
    rule: own() ? '成交過符合條件的房子，那個社區就亮起來，看得到的隔壁區也一起。滑到隔壁，清單換成那一區的。' : w.rule
  }
}

/* ---------- 一個社區符不符合 ---------- */
// 現在的條件整理成一份，一個一個比的時候不用再問。keys 是動過的條件
export interface Rules {
  o: Record<string, number>
  c: Record<string, Cond>
  used: string[]
  floors: string[]
  type: string
  lone: boolean
  org: string
  zoning: number
  beds: string
  crowd: boolean
  lets: boolean
  what: number
  since: number
  of: Record<string, number | undefined>
  schools: Record<string, string>
}
export function rules(keys: string[] = []): Rules {
  const { type, lone, org, beds, crowd, span } = state.block
  const c = conds()
  const lets = leasing()
  const used = keys.filter((k) => k !== 'lift' && k !== 'stairs')
  return {
    o: { ...on() },
    c,
    used,
    floors: keys.filter((k) => k === 'lift' || k === 'stairs'),
    type,
    lone: lone && !lets,
    org,
    zoning: zoning(),
    beds: roomed() ? beds : '',
    crowd: crowd && lets,
    lets,
    what: kind(),
    since: MONTHS - span * 12,
    of: Object.fromEntries(used.map((k) => [k, c[k]!.of])),
    schools: Object.fromEntries(used.flatMap((k) => (attending(k) ? [[k, attending(k)]] : [])))
  }
}
// 是不是要的那一種房子
export const kin = (g: Home, r: Rules) =>
  (!r.type || r.type.includes(g.k)) && (!r.lone || g.k !== 'h' || g.gap! >= APART) && (!r.org || g.org === (r.org === 'y')) && (!r.zoning || g.zoning === r.zoning)
export function match(g: Home, r: Rules) {
  const { o, c, used, of } = r
  const cap = r.floors.includes(liftOf(g)) ? o[liftOf(g)]! : Infinity
  const ok = (k: string, v: number | null) =>
    v === null
      ? FAR.has(k) && (k !== 'indu' || g.zoning !== undefined) /* 隔壁區附近一處都沒有的嫌惡設施，算夠遠；沒有分區圖的縣市不知道哪裡是工業區 */
      : c[k]!.max
        ? v <= o[k]!
        : v >= o[k]!
  const lately = g.s.filter(r.lets ? (s) => s[5] === r.what : (s) => s[0] >= r.since)
  g.off = !kin(g, r) || (r.lets && !lately.length)
  if (g.off) {
    g.hit = false
    return
  }
  const l = lately.filter(
    (s) =>
      (!r.crowd || !(s[7] || g.c)) &&
      (cap === Infinity || (cap && (g.k === 'h' || storey(s[1]) <= cap))) &&
      (!r.beds || r.beds.includes(String(Math.min(4, s[3])))) &&
      used.every((k) => {
        const i = of[k]
        return !i || (s[i] && ok(k, s[i] as number))
      })
  )
  g.now = l.length ? l : lately.length ? lately : g.s
  g.hit =
    l.length > 0 &&
    used.every((k) => of[k] || (r.schools[k] ? !!g.district?.[k as Level]?.at.includes(r.schools[k]) : ok(k, c[k]!.get(g))))
}
