// 七個頁面：自己住，和當房東的六種做法（自己買 buy／當二房東 rent × 不限／日租／月租）。每一頁比什麼、有什麼規定都寫在這裡。
// 瀏覽器裡的畫面和 build.mjs（資料檔）都讀這個檔，所以這裡不能碰 document
import { reactive } from 'vue'
import type { Cond, Kind, On, Option, Site, State, Town, Way, WayPage } from './types.ts'

export const fmt = (v: number) => v.toFixed(1).replace('-', '−')
export const int = (v: number) => Math.round(v).toLocaleString('en-US').replace('-', '−')
const one = (v: number) => Math.round(v * 10) / 10
const two = (v: number) => Math.round(v * 100) / 100 // 比的數字跟畫面上寫的一樣，才不會寫著 3.0 卻不算 3 以上
export const YEAR = 2026 // 三年的成交，最後一個月在哪一年
export const FEW = 10 // 不到 10 家或 10 筆的當作沒有資料
// 嫌惡設施不照路算：味道、噪音不會繞路，隔著河的焚化爐照路算反而像很遠。用直線乘 1.3，也就是一分鐘約直線 62 公尺
export const FAR = new Set(['indu', 'tomb', 'shrine', 'gas', 'sub', 'tower', 'waste', 'dirt', 'lpg', 'sewage'])
export const WALK = 80 / 1.3
export const MAPPED: Record<string, string> = { 台北市: '2025 年 1 月', 新北市: '2026 年 2 月', 台中市: '2025 年' } // 有都市計畫分區圖的縣市，和那張圖是什麼時候的。多一個縣市：make-zones.mjs 的檔名、draw.js 的 ZONED、EstateSources.vue 的出處也要加
// 淹水模擬圖（水利署的淹水潛勢圖）：水災潛勢資料公開辦法第 8 條寫「僅供防救災使用」，使用者 2026-12-28 同意放，頁面上那句限制要留著。
// 要拿掉就改成 false，重跑 make/make-risk.mjs、build.mjs，圖、社區細節、說明和出處會一起消失
export const FLOOD_SIM = true
export const TYPES: Record<Kind, string> = { e: '電梯大樓', p: '公寓', h: '透天' }
export const ROOMS = { r: '雅房', g: '套房' }
export const KINDS = ['整層', '獨立套房', '分租套房', '分租雅房']
export const LANDS = ['非都市土地', '國家公園', '休閒農業區', '國家風景區', '其他']
// block 是每一頁共用的：district 國小、國中看的是學區還是走路（homes.ts 的 zoned）、哪幾種房子（TYPES 的代號連著寫，空的是不限）、只留可能獨棟的、有沒有管理組織（y、n，空的是不限）、在都市計畫的哪一種分區（1 住宅區、2 商業區，ANY 是只塗顏色不篩，空的是沒打開）、排除同一層 3 戶以上的、租什麼（KINDS 的第幾個；這兩個只有二房東的租金地圖有）、幾房、看幾年的成交、要不要只留有機會登記民宿的；sub 是二房東租幾房來、分租成什麼。from：從哪一頁走進一區
// 選了什麼都在這裡，改了畫面就跟著變。一筆一筆比的時候先整理成一份規則（homes.ts 的 rules），不要每一筆都來讀：Vue 會記是誰在讀，幾萬筆就慢了
export const state: State = reactive({
  way: 'home',
  from: 'home',
  block: {
    inner: false,
    type: '',
    lone: false,
    org: '',
    zoning: '',
    crowd: false,
    kind: 0,
    beds: '',
    span: 3,
    reg: false,
    group: '',
    land: 0,
    quiet: false,
    jam: '',
    risk: [],
    district: { el: '', jr: '' },
    at: ''
  },
  sub: { n: 3, as: 'g' },
  tab: 'area',
  tile: '',
  sel: '',
  within: '',
  typed: {},
  on: {}
})
// 正在比哪一種做法，走進一區也不變；renting：看的是租約，不是買賣
export const from = () => (state.way === 'blocks' ? state.from : state.way)
export const renting = () => from().startsWith('rent')
export const on = (): On => state.on[from()]!

/* ---------- 一區的數字（data/towns.json，make/make.mjs 算的） ----------
   e、p、h 大樓、公寓、透天 [成交筆數, 每坪, 透天總價, 租約份數, 每坪月租, 整戶月租, 租約看幾年]；k 各類每坪單價的第 25、75 百分位
   n 人口、a [五年前的人口, 0～14 歲, 30～39 歲, 65 歲以上]、i 所得中位數（千元）
   b 民宿 [家, 間, 住用率%, 每晚, 一間房一年收]、o 民宿在哪種土地（LANDS 的順序，家，一家可以同時在好幾種）；u 獨立套房（s 是 build.mjs 放的社區摘要）、g 分租套房、r 雅房 [份數, 月租, 看幾年]；q 整戶依房數（2、3、4 房以上），一樣三個
   一年不到 10 份租約的看三年；z 透天依土地 [非都市, 都市]。份數 -1 是很多都在同一棟，不當行情 */
// 選了哪幾種房子；不限是三種都看。sole：剛好只選一種的是哪一種
export const KINDS_OF = Object.keys(TYPES) as Kind[]
export const wanted = () => KINDS_OF.filter((k) => !state.block.type || state.block.type.includes(k))
export const sole = () => (state.block.type.length === 1 ? state.block.type : '') as Kind | ''
export const liked = (t: Town) => wanted().reduce((a, k) => (t[k][0]! > t[a][0]! ? k : a)) // 選了好幾種、不限的，看那一區成交最多的那一種
export const deal = (t: Town) => {
  const k = t[liked(t)]
  return k[0]! >= FEW ? k : null
}
const share = (i: number) => (t: Town) => one((t.a[i]! / t.n) * 100)
export const inn = (t: Town) => (t.b[0]! >= FEW && t.b.length > 2 ? t.b : null)
// 各區是用門牌坐標分的，新大樓的門牌還沒有坐標
export const newer = (t: Town, type: Kind) => (t.c === '新竹市' && type === 'e' ? '2024 年以後的新大樓多半沒算進來' : '')
const enough = (a?: number[]) => (a && a[0]! >= FEW ? a[1]! : null)
// 租金看哪一種房子：選了一種就看那一種；好幾種、不限的看裡面租約最多的那一種，房價也算得出來的優先
const most = (t: Town, ok: (k: Kind) => unknown) =>
  wanted()
    .filter(ok)
    .reduce<Kind | ''>((a, k) => (!a || t[k][3]! > t[a][3]! ? k : a), '')
export const leased = (t: Town) => most(t, (k) => t[k][3]! >= FEW && t[k][0]! >= FEW && t[k][4]) || most(t, (k) => t[k][3]! >= FEW) || liked(t)
export const rent = (t: Town) => {
  const k = t[leased(t)]
  return enough([k[3]!, k[5]!])
}
export const ping = (t: Town) => {
  const k = t[leased(t)]
  return k[4] ? k[5]! / k[4] : null
} // 出租的多半多大（坪）；樓上的租約不到 10 份，沒有每坪租金的，算不出來
// 同樣大小買下來多少：透天看總價，大樓、公寓是出租的坪數乘上每坪
export const cost = (t: Town) => {
  const a = leased(t)
  const k = t[a]
  const size = ping(t)
  return k[0]! < FEW || k[3]! < FEW ? null : a === 'h' ? k[2]! : size && Math.round(k[1]! * size)
}
export const price = (t: Town) => (t.h[0]! >= FEW ? t.h[2]! : null)
export const wholeRent = (t: Town) => enough([t.h[3]!, t.h[5]!])
export const sublet = (t: Town) => wanted().reduce((a, k) => (t.q[k][state.sub.n - 2]![0]! > t.q[a][state.sub.n - 2]![0]! ? k : a))
export const layer = (t: Town) => `${state.sub.n} 房${state.sub.n === 4 ? '以上' : ''}${TYPES[sublet(t)]}`
export const floor = (t: Town) => enough(t.q[sublet(t)][state.sub.n - 2])
export const room = (t: Town) => enough(t[state.sub.as])
export const times = (t: Town) => {
  const pay = floor(t)
  const get = room(t)
  return pay && get && two((state.sub.n * get) / pay)
}

// col 是清單的欄名，\n 是換行。條件拉到最寬的那一頭就是不限，不拿來篩。數字有長尾的，拉桿只到九成五左右的地方為止，再過去的收在最後一格（畫面上寫「以上」），一般人在比的那一段才拉得細
// open：拉桿從左邊的「不限」開始，往右範圍越大（離捷運幾分鐘內，使用者 2026-12-30），其他「幾以下」的不限在右邊
export const loose = (c: Cond) => c.range[c.max && !c.open ? 1 : 0]
// 總價、每坪：多數地方擠在低的那一段，台北又差好幾倍。低的一格小、高的一格大，拉桿兩頭都夠用（使用者 2026-12-29：「每坪 選項的長尾也滿嚴重的」「總價也是」）。同一個數字在每個地方的長尾又不一樣，拉桿只用當地最便宜的 2% 到九成五那幾格，每一區、每個縣市是哪幾格由 build.mjs 先算好（「這個能有個算法自動調整嗎?」）。sales.bin 存的是第幾格，總價最多 62 格，改了要重新出檔
const steps = (...l: [number, number, number][]) => [
  ...l.flatMap(([a, b, s]) => Array.from({ length: (b - a) / s }, (_, i) => a + i * s)),
  l.at(-1)![1]
]
export const STOPS = {
  total: steps([100, 2000, 50], [2000, 3000, 100], [3000, 6000, 500], [6000, 10000, 1000]),
  unit: steps([2, 60, 1], [60, 200, 5], [200, 250, 10])
}
// 分四階的三個界線，照拉桿一格的大小取整；筆數（step 是 0）留一兩位數字，最少是 1
export const quarters = (list: (number | null)[], step: number) => {
  const a = list.filter((v) => v !== null).sort((x, y) => x - y)
  return a.length
    ? [0.25, 0.5, 0.75].map((p) => {
        const v = a[Math.floor((a.length - 1) * p)]!
        return step ? +(Math.round(v / step) * step).toFixed(1) : Math.max(1, +v.toPrecision(v < 100 ? 1 : 2))
      })
    : []
}
export const notch = (l: number[], v: number) => {
  const i = l.findIndex((s) => s >= v)
  return i < 0 ? l.length : i
} // 第幾格才包得住這個數字；超過最後一格的是格數

/* ---------- 每一頁 ---------- */
const INN: Record<string, Cond> = {
  rev: {
    name: () => '一間房一年收',
    short: '一間房年收',
    unit: '萬',
    col: () => '一間房\n一年收\n（萬元）',
    get: (t) => inn(t)?.[4] ?? null,
    range: [5, 35, 1],
    text: (v) => `${v} 萬元以上`,
    cell: fmt
  },
  inns: {
    name: () => '登記的民宿',
    short: '民宿',
    unit: '家',
    col: () => '民宿\n（家）',
    get: (t) => inn(t)?.[0] ?? null,
    range: [10, 300, 10],
    text: (v) => `${v} 家以上`,
    cell: int
  },
  nights: {
    name: () => '一年住滿幾晚',
    short: '住滿',
    unit: '晚',
    col: () => '住滿\n（晚）',
    get: (t) => inn(t) && Math.round(t.b[2]! * 3.65),
    range: [30, 180, 5],
    text: (v) => `${v} 晚以上`,
    cell: int
  },
  adr: {
    name: () => '每晚收多少',
    short: '每晚',
    unit: '元',
    col: () => '每晚\n（元）',
    get: (t) => inn(t)?.[3] ?? null,
    range: [1000, 4000, 100],
    text: (v) => `${int(v)} 元以上`,
    cell: int
  }
}
const { rev, ...inns } = INN as { rev: Cond } & Record<string, Cond>
const age = (i: number, name: string, range: Cond['range'], max?: boolean): Cond => ({
  name: () => `${name}的人`,
  short: name,
  unit: '%',
  col: () => `${name}\n（%）`,
  get: share(i),
  max,
  range,
  text: (v) => `占 ${v}% ${max ? '以下' : '以上'}`,
  cell: fmt
})
// 房子可以選好幾種。可能獨棟（lone）是透天裡離最近的門牌 15 公尺以上的，所以跟透天只能選一個；要一筆一筆比，只有數得出成交的地方才有這一格
export const APART = 15
export const TYPE = (lone: boolean): Option => {
  const now = lone && state.block.lone ? state.block.type.replace('h', 'd') : state.block.type
  const set = (v: string) => {
    const other = { h: 'd', d: 'h' }[v]
    const l = !v ? '' : now.includes(v) ? now.replace(v, '') : (other ? now.replace(other, '') : now) + v
    state.block.lone = l.includes('d')
    state.block.type = KINDS_OF.filter((k) => l.replace('d', 'h').includes(k)).join('')
    if (state.block.type !== 'h') state.block.reg = false
  }
  return {
    id: 'type',
    name: '房子',
    multi: true,
    list: [['', '不限'], ...Object.entries(TYPES), ...(lone ? [['d', '可能獨棟'] as const] : [])],
    now,
    set
  }
}
// 民宿登記是一個選項，預設不限，什麼都看得到。選了只留透天、而且那一區已經有登記的民宿；看得到日租的頁面才有
export const reg = () => state.block.reg && /day|any/.test(from())
export const REG = (): Option => ({
  id: 'reg',
  name: '民宿登記',
  list: [
    ['', '不限'],
    ['1', '有機會']
  ],
  now: state.block.reg ? '1' : '',
  set: (v) => {
    state.block.reg = !!v
    state.block.type = v ? 'h' : ''
    state.block.lone &&= !!v
  }
})
export const MAYBE = '只留透天，而且那一區已經有登記的民宿。這不是保證，要縣市政府看過土地和執照才算數。'
// 分租怎麼算：租幾房來、分租成什麼
export const SUB = (): Option[] => [
  {
    id: 'n',
    name: '租幾房來',
    list: [
      [2, '2 房'],
      [3, '3 房'],
      [4, '4 房以上']
    ],
    now: state.sub.n,
    set: (v) => {
      state.sub.n = +v
    }
  },
  {
    id: 'as',
    name: '分租成',
    list: Object.entries(ROOMS),
    now: state.sub.as,
    set: (v) => {
      state.sub.as = v as 'r' | 'g'
    }
  }
]
const few = (what: string) => (n: number) => `另外 ${n} 個地方的${what}，沒拿來比`
// 三個站：自己住的安盈選家、大房東的安盈收租、二房東的安盈轉租（使用者 2026-12-31：「我們確實可能要拆開」）。程式和資料同一份；to、ask 是右上角連到哪一站、怎麼問。網址在 shared/utils/sub-sites.ts，站內的路徑一律帶 /home、/estate、/lease
export const SITES: Record<Site, { name: string; to: Site; ask: string }> = {
  home: { name: '安盈選家', to: 'estate', ask: '想出租？' },
  estate: { name: '安盈收租', to: 'lease', ask: '租來再分租？' },
  lease: { name: '安盈轉租', to: 'estate', ask: '自己有房子？' }
}
export const siteOf = (way: Way): Site => (way === 'home' ? 'home' : way.startsWith('buy') ? 'estate' : 'lease')
const H1 = { buy: '買房子收租，選哪裡？', rent: '當二房東，選哪裡？' }
export const WAYS = {
  home: {
    path: '/home',
    h1: '想買房子住，選哪一區？',
    title: '想買房子住，選哪一區？',
    desc: '拉總價、坪數、屋齡，每個鄉鎮市區有幾筆成交符合就寫在地圖上，放大就看得到是哪些社區。也比買房要幾年所得、人口增減、年齡和所得。',
    rule: '拉條件，地圖上寫每一區有幾筆成交符合。放大，就看得到是哪些社區。',
    hatch: true,
    few: (n) => `另外 ${n} 個的資料不夠，沒拿來比`,
    conds: {
      // 房子的條件（總價、坪數、每坪、屋齡）和這幾樣排在一起，在 blocks.js
      years: {
        name: () => (/^[ep]+$/.test(state.block.type) ? '買 30 坪要幾年所得' : '買一間要幾年所得'),
        short: '幾年所得',
        unit: '年',
        col: () => '幾年\n所得',
        get: (t) => {
          const k = deal(t)
          return k && one((k === t.h ? k[2]! : k[1]! * 30) / (t.i / 10))
        },
        max: true,
        range: [10, 40, 1],
        text: (v) => `${v} 年以內`,
        cell: fmt
      },
      pop: {
        name: () => '這五年的人口',
        short: '五年人口',
        unit: '%',
        col: () => '五年人口\n（%）',
        get: (t) => one((t.n / t.a[0]! - 1) * 100),
        range: [-15, 15, 1],
        text: (v: number) => (v < 0 ? `減少不到 ${-v}%` : v ? `增加 ${v}% 以上` : '沒有減少'),
        cell: fmt
      },
      kid: age(1, '0～14 歲', [4, 18, 1]),
      mid: age(2, '30～39 歲', [9, 20, 1]),
      old: age(3, '65 歲以上', [11, 38, 1], true),
      income: {
        name: () => '所得中位數',
        unit: '萬',
        col: () => '所得\n（萬元）',
        get: (t) => one(t.i / 10),
        range: [37, 67, 1],
        text: (v) => `${v} 萬元以上`,
        cell: fmt
      }
    }
  },
  'buy-day': {
    path: '/estate/buy-day',
    h1: H1.buy,
    title: '買房子做日租，選哪裡？',
    desc: '各鄉鎮市區的民宿一間房一年收多少、住滿幾晚，又有幾筆成交符合你的預算，再算要住滿幾晚才打平。日租要先登記民宿，公寓大廈的一戶不能登記。',
    brief: '要登記、自己經營',
    rule: '要登記民宿：本人實際使用、自己經營，一人一家。公寓大廈的一戶不能登記。',
    few: few('民宿或成交太少'),
    law: '#day',
    conds: { rev, ...inns }, // 自己買的還有房子的條件（總價、坪數、每坪、屋齡），在 blocks.js
    fields: ['price', 'down', 'rate', 'years', 'fit', 'rooms', 'adr', 'cost', 'fix']
  },
  'buy-month': {
    path: '/estate/buy-month',
    h1: H1.buy,
    title: '買房子收月租，選哪裡？',
    desc: '租給要長住的人，哪裡的租金占房價比較高？看各鄉鎮市區的月租，又有幾筆成交符合你的預算，再算月租收多少才打平。',
    brief: '只租給長住的人',
    rule: '租給要長住的人，每次簽 30 天以上。租給旅客，按月訂房也可能被當成沒登記的旅館。',
    few: few('成交或租約太少、或集中在同一棟'),
    law: '#month',
    conds: {
      yield: {
        name: () => '一年租金占房價',
        short: '租金占房價',
        unit: '%',
        col: () => '一年租金\n占房價\n（%）',
        get: (t) => {
          const r = rent(t)
          const c = cost(t)
          return r && c && one((r * 12) / c / 100)
        },
        range: [1, 4, 0.1],
        text: (v) => `${fmt(v)}% 以上`,
        cell: fmt
      },
      rent: {
        name: () => '整間月租',
        unit: '元',
        col: () => '整間\n月租\n（元）',
        get: rent,
        range: [10000, 40000, 1000],
        text: (v) => `${int(v)} 元以上`,
        cell: int
      },
      lease: {
        name: () => '一年簽了幾份租約',
        short: '租約',
        unit: '份',
        col: () => '租約\n（份）',
        get: (t) => {
          const k = t[leased(t)]
          return k[3]! >= FEW && k[6] === 1 ? k[3]! : null
        },
        range: [10, 300, 10],
        text: (v) => `${v} 份以上`,
        cell: int
      }
    },
    fields: ['price', 'down', 'rate', 'years', 'fit', 'let', 'fix']
  },
  'rent-day': {
    path: '/lease/rent-day',
    h1: H1.rent,
    title: '當二房東做日租，選哪裡？',
    desc: '跟房東租房子、登記民宿來日租，哪裡收得回房租？看各鄉鎮市區的整間月租和民宿收入，再算要住滿幾晚才打平。',
    brief: '要登記、自己經營',
    rule: '要登記民宿：房東出同意書，本人實際使用、自己經營。公寓大廈的一戶不能登記。',
    few: few('民宿或租約太少、或集中在同一棟'),
    law: '#day',
    conds: {
      rev,
      pay: {
        name: () => '整間月租',
        unit: '元',
        col: () => '整間\n月租\n（元）',
        get: rent,
        range: [0, 0, 1],
        text: int,
        cell: int
      } /* 只列在清單，要篩的是「月租」 */,
      ...inns
    },
    fields: ['pay', 'years2', 'fit', 'rooms', 'adr', 'cost', 'fix']
  },
  'rent-month': {
    path: '/lease/rent-month',
    h1: H1.rent,
    title: '當二房東收月租，選哪裡？',
    desc: '房東書面同意轉租，一間一間分租出去，收的是付的幾倍？看各鄉鎮市區的整戶月租和雅房、套房月租，再算每間收多少才打平。',
    brief: '只租長住、房東要同意',
    rule: '房東書面同意轉租，租給要長住的人，每次 30 天以上。租給旅客，按月訂房也可能被當成沒登記的旅館。長期當生意做，要開公司、領包租業許可。',
    few: few('租約太少或集中在同一棟'),
    law: '#sublet',
    conds: {
      times: {
        name: () => '收的是付的幾倍',
        short: '收的是付的',
        unit: '倍',
        col: () => '收的是\n付的\n（倍）',
        get: times,
        range: [0.8, 2.4, 0.1],
        text: (v) => `${fmt(v)} 倍以上`,
        cell: (v) => v.toFixed(2)
      },
      floor: {
        name: () => '付給房東',
        unit: '元',
        col: () => '付給\n房東\n（元）',
        get: floor,
        max: true,
        range: [10000, 40000, 1000],
        text: (v) => `${int(v)} 元以下`,
        cell: int
      },
      room: {
        name: () => `分租一間${ROOMS[state.sub.as]}`,
        get short() {
          return `一間${ROOMS[state.sub.as]}`
        },
        unit: '元',
        col: () => '分租\n一間\n（元）',
        get: room,
        range: [5000, 20000, 500],
        text: (v) => `${int(v)} 元以上`,
        cell: int
      }
    },
    fields: ['pay', 'years2', 'fit', 'rooms', 'let', 'fix']
  }
} satisfies Partial<Record<Way, WayPage>> as unknown as Record<Way, WayPage>
// 日租、月租不限：兩邊的條件都列，有一種符合就亮；規定兩邊都寫
const both = (own: 'buy' | 'rent', o: Pick<WayPage, 'path' | 'title' | 'desc' | 'rule'>): WayPage => {
  const m = WAYS[`${own}-month`]
  const d = WAYS[`${own}-day`]
  return {
    h1: H1[own],
    brief: '日租、月租怎麼分？',
    few: few('資料不夠'),
    conds: { ...m.conds, ...d.conds },
    sets: [m, d].map((w) => Object.keys(w.conds)),
    law: '',
    ...o
  }
}
WAYS['buy-any'] = both('buy', {
  path: '/estate/buy',
  title: '買房子收租，選哪裡？',
  desc: '先看房價、成交和月租，買到再決定要不要登記民宿。各鄉鎮市區的租金占房價多少、民宿一間房一年收多少，放大就看得到社區和週邊。',
  rule: '大樓、公寓、透天都先看，買到再決定怎麼租。月租租給要長住的人，每次簽 30 天以上；租給旅客，按月訂房也可能被當成沒登記的旅館。日租要先登記民宿：本人實際使用、自己經營，一人一家，公寓大廈的一戶不能登記。'
})
WAYS['rent-any'] = both('rent', {
  path: '/lease/rent',
  title: '當二房東，選哪裡？',
  desc: '日租和月租一起看：分租收的是付的幾倍、登記的民宿一間房一年收多少，還有付給房東的月租。放大到一區，看週邊有什麼。',
  rule: '日租要登記民宿：房東出同意書，本人實際使用、自己經營，公寓大廈的一戶不能登記。月租要房東書面同意轉租，租給要長住的人，每次 30 天以上；租給旅客，按月訂房也可能被當成沒登記的旅館。長期當生意做，要開公司、領包租業許可。'
})
export const wayAt = (path: string) => (Object.keys(WAYS) as Way[]).find((way) => WAYS[way].path === path)
// 一打開列出哪幾個條件，全部不限：先幫人設一個數字，沒亮的地方看起來就像不能買。每一頁列哪幾個在 blocks.js
export const start = (way: Way, keys: string[]) => {
  state.on[way] = Object.fromEntries(keys.map((k) => [k, loose(WAYS[way].conds[k]!)]))
}
// 離島在選區的地圖上移過位置（make/make.mjs 的 PLACE）：[放大幾倍, 原來的 x、y, 移到的 x、y]，其他地方沒有移
const MOVED: Record<string, [number, number, number, number, number]> = {
  金門縣: [1.6, -950, 1080, 330, 900],
  烏坵鄉: [3, 154, 454, 640, 700],
  連江縣: [2.6, 646, -841, 620, 400],
  東引鄉: [2.6, 1213, -1079, 1150, 300],
  莒光鄉: [2.6, 687, -624, 960, 640]
}
export const islands = (t: { c: string; t: string }) => MOVED[t.t] ?? MOVED[t.c] ?? [1, 0, 0, 0, 0]
