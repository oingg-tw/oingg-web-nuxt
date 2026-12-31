// 選家、收租的資料長什麼樣子。數字的意思寫在 ways.ts（一區）和 homes.ts（社區、成交、租約）
export type Site = 'home' | 'estate' | 'lease' // 安盈選家（自己住）、安盈收租（大房東）、安盈轉租（二房東）
export type Way = 'home' | `${'buy' | 'rent'}-${'any' | 'day' | 'month'}`
export type Kind = 'e' | 'p' | 'h' // 大樓、公寓、透天
export type Box = [left: number, top: number, right: number, bottom: number]

// 一個鄉鎮市區（towns.json）。前半是檔裡的，後半是打開網頁之後算的
export interface Town extends Record<Kind, number[]> {
  c: string
  t: string
  code: string
  d: string
  x: [number, number]
  n: number
  a: number[]
  i: number
  b: number[]
  o?: (number | null)[]
  u: number[]
  g: number[]
  r: number[]
  q: Record<Kind, number[][]>
  k: Record<Kind, [number, number]>
  z: number[][]
  s: [slug: string, homes: number, deals: number | null, lost: number, kb: number, leases?: number]
  l?: Limits
  j?: number
  v?: number // 都更案幾案
  key?: undefined
  hit: boolean
  none: '' | 'hatch' | 'bare' | 'reg'
  cnt: number | null
  tone: boolean
  look: string
  lost?: boolean
  zone: Group
  el: { t: Town }
  bb: DOMRect
  shape?: Path2D
}
export type Limits = [number, number, number, number] // 總價、每坪的拉桿在這裡從哪一格到哪一格
export interface County {
  c: string
  d: string
  b: Box
  k: number
  m: number[]
  v?: string
  l?: Limits
}
export interface Group {
  s: string
  b: Box
  x: [number, number]
  n: number | null
} // 看全台時的一個縣市

// 一筆成交，或一份租約（price 是月租，unit 是租什麼）。每一格是什麼寫在 homes.ts
export type Deal = [
  month: number,
  floor: number | string,
  size: number,
  beds: number,
  price: number,
  unit: number,
  park: number,
  crowd?: number,
  room?: number,
  balcony?: number,
  share?: number
]
// 一個社區；租金地圖上是一個門牌
export interface Home {
  key: string
  of: Place
  a: string
  nm?: string
  o?: number
  k: Kind
  n?: number
  y?: string
  x: number
  z: number
  s: Deal[]
  gap?: number
  org?: boolean
  zoning?: number | string
  c?: boolean
  v?: [middle: number, spread: number, deals: number, near?: boolean]
  odd?: Set<Deal>
  pre?: Set<Deal>
  f?: number
  w?: number[]
  e?: -1 | number[]
  q?: -1 | string
  l?: number
  s2?: number
  salt?: [far: number, rebuild: boolean, plates: string, own?: boolean]
  age: number | null
  now: Deal[]
  done: number
  spot: number | null
  near: Record<string, [minutes: number, name: string]>
  spots?: [Spot, number][]
  hit: boolean
  off: boolean
  district?: Partial<Record<Level, { at: string[]; cond?: string[]; w?: (number | null)[] | null }>> // 讀哪幾所（idOf）、哪一所還有什麼條件、走過去各幾分鐘
  saved?: unknown
  town?: undefined
  c2?: undefined
}
// 清單拉遠了，一列是一個鄉鎮市區
export interface Summed {
  t: string
  c: string
  town: Town
  k: Kind
  rent: number | null
  now: Deal[]
  near: Record<string, never>
  age: null
  key?: undefined
}
export type Row = Town | Home | Summed

// 國小、國中的學區（make/make-schools.mjs）：s 學校、of 哪幾所算一組、if 第幾組的哪一所還有什麼條件、m 每個社區是第幾組、w 走到那幾所各幾分鐘。sets 是打開網頁之後把 of 換成 idOf
export type Level = 'el' | 'jr'
export type School = [name: string, x: number, z: number]
export interface District {
  y: number | null
  s: School[]
  of: number[][]
  if: Record<number, string[]>
  m: number[]
  w?: ((number | null)[] | null)[]
  box: number[]
  bytes?: Uint8Array
  sets?: string[][]
}
// 一個都更案：n 哪一塊地、t 哪一區、d 核定年月、u 幾戶、f 樓層、c 幾個車位、l 內政部那一頁的編號
export interface Renewal {
  n: string
  x: number
  z: number
  t: number
  d: string
  u?: number
  f?: string
  c?: number
  l?: number
}

export interface Spot {
  n: string
  x?: number
  z?: number
  t?: number
  p: number[]
  g?: number[][]
  k?: string
  to?: string
  wide?: boolean
}
export interface Visitors {
  n: number
  lands: [name: string, asked: number, liked: number][]
  list: Spot[]
  shires: Record<string, number[][][]>
}
export interface Hazard {
  fault?: [string, Path2D][] | null
  been?: unknown
  at?: unknown
}
// 讀進來的一區。畫圖才用的（街道、水、公園的路徑）不列
export interface Place {
  i: number
  town: Town
  box: Box
  list: Home[]
  poi: Record<string, unknown[]>
  district?: Partial<Record<Level, District>>
  risk: string[]
  hazard?: Hazard | null
  spots?: unknown[] | null
  salt?: number
  asks?: boolean
  trend?: Partial<Record<Kind, (number | null)[]>>
  lands?: Visitors['lands']
  saw?: number
  step?: number[]
}
export interface Scene {
  parts: Place[]
  list: Home[]
  poi: Record<string, unknown[]>
  schools: Record<Level, School[]>
  risk: string[]
  spots: unknown[] | null
  step?: number[]
} // 看得到的那幾區合成一張
export interface City {
  c: string | null
  box: Box
  parts: Place[]
  v?: string
  day?: boolean
}

// 一個條件。of：第幾個數字是一筆一筆比的；layer：離哪一種設施多近；flat：只看位置，不能篩
export interface Cond {
  name(): string
  readonly short?: string
  readonly unit: string
  col(): string
  get(t: any): number | null
  text(v: number): string
  cell(v: number): string
  readonly range: [min: number, max: number, step: number]
  max?: boolean
  open?: boolean
  least?: string
  stops?: number[]
  start?: number
  layer?: string
  flat?: boolean
  readonly of?: number
}
// 用選的條件
export interface Option {
  id: string
  name: string
  list: (readonly [value: string | number, text: string])[]
  now: string | number
  set(v: string): void
  multi?: boolean
}
export interface WayPage {
  path: string
  h1: string
  title: string
  desc: string
  rule: string
  few(n: number): string
  conds: Record<string, Cond>
  hatch?: boolean
  brief?: string
  law?: string
  fields?: string[]
  sets?: string[][]
}
export type On = Record<string, number>
export interface State {
  way: Way | 'blocks'
  from: Way
  tab: 'area' | 'sum'
  tile: string
  sel: string
  within: string
  typed: Record<string, string>
  on: Partial<Record<Way, On>>
  sub: { n: number; as: 'r' | 'g' }
  block: {
    inner: boolean
    type: string
    lone: boolean
    org: string
    zoning: string
    crowd: boolean
    kind: number
    beds: string
    span: number
    reg: boolean
    group: string
    land: number
    quiet: boolean
    jam: string
    risk: string[]
    district: Record<Level, string>
    at: string
  }
}
// 國道的一段：t 是每個時段幾點塞
export interface Road {
  r: number
  h?: boolean
  w: string
  a: string
  b: string
  q?: boolean
  m?: boolean
  box: Box
  t: Record<string, string>
}

// 手機打開的是哪一層：地圖、清單、選到的地方的細節、說明和資料來源、收藏
export type Where = 'map' | 'list' | 'area' | 'src' | 'saved'
// 算好的結果：some 有沒有在篩，sum 一共幾筆（沒有在數的是 false）
export interface Found {
  some: boolean
  sum: number | false
  note: string
  legend: Legend
}
// 圖例：tone 是分四階的顏色（字、第一階是 s 幾、界線）
export interface Legend {
  tone?: { name: string; from: number; cuts: number[] }
  hit?: boolean
  lack?: 'hatch' | 'bare'
  homes?: boolean
}
export interface Job {
  kb: number
  stop: AbortController | null
  why?: string
}

// 觀光客去的地方（server/api/estate/visits.get.ts）：p、f 是每一種旅客去過、最喜歡的 %，照 kinds 的 i 排
export interface Visits {
  n: number
  asked: number
  few: number
  taipei: string
  counties: string[]
  drawn: string[]
  kinds: { i: number; name: string; n: number; liked: number }[]
  shires: [name: string, kinds: [went: number, others: number, more: number][]][]
  spots: { name: string; where: string; at: string; p: number[]; f: (number | null)[] }[]
  trips: [name: string, county: string, share: number][]
  sources: { who: string; year: string; name: string; url: string; open: boolean }[]
}

// 畫面共用的資料（store.ts 的 ui）
export interface Ui {
  ready: boolean
  phone: boolean
  base: string // 瀏覽器接手了沒有；是不是手機的排法（跟 estate.css 的斷點一樣）；資料檔放在哪裡（自己的網址是空的，本機是 /home、/estate、/lease）
  arriving: boolean
  failed: boolean // 直接打開某一區，那一區還沒讀好；總表沒讀到
  towns: Town[]
  county: County[]
  dots: number[][]
  ends: Limits | []
  term: string // 總表；每一區登記的民宿在哪裡 [x, y, x, y…]；全台的拉桿從哪一格到哪一格；租約是哪幾個月
  place: Place | null
  sides: Place[]
  scene: Scene | null
  city: City | null // 正在看哪一區的社區；看得到的隔壁，也讀進來了；合成一張圖；下載了整個城市的那個城市
  glow: Home[]
  hits: Row[]
  rows: Row[]
  found: Found
  by: Sort | null // 亮起來的社區，不管哪一區；清單比的那些；照欄位排好的；結果；點過的欄名
  summary: boolean
  whole: boolean // 租金地圖拉遠了，清單一列是一個鄉鎮市區；畫面上看得到整個城市
  visitors: Visitors | null
  missed: boolean
  jams: { month: string; list: Road[] } | null
  jamsLost: boolean
  road: Road | Renewal | null // 外國客景點；沒讀到；國道塞車；點開的那一段，或那一個都更案
  riskLost: boolean
  unread: boolean // 災害的圖、符合幾筆，沒讀到
  far: boolean
  away: boolean
  seep: boolean
  many: boolean // 地圖拉到看縣市的大小了沒有；看全台時放大了；街道透出來了；社區合成圈了
  where: Where
  tall: boolean
  busy: boolean
  coming: Town | null // 手機打開哪一層；清單拉到滿版；正在讀；正在走進哪一區；沒讀到，請再按一次
  status: string // 念給讀屏器聽的
  storable: boolean
  jobs: Map<string, Job>
  have: Map<string, string> // 下載城市：瀏覽器給不給存；正在下載的；下載好的是哪一版
  tick: number
  loads: number // 裡面的數字變了，加一；又讀好一個檔，加一
}
export interface Sort {
  at: string
  k: string
  up: boolean
}
// 細節裡的一列：名稱、數字、怎麼來的（EstateFacts）
export type Fact = [name: string, value: string, note?: string]
