// 畫面共用的資料：讀進來的、算好的、打開了什麼。選了什麼條件在 ways.ts 的 state。
// ui 裡的東西整個換掉，畫面才會跟著變；只改了裡面的數字（一區有幾筆符合、災害的檔讀好了），就叫一次 fresh
// 檔案的層次：ways → homes → store → why，底下的不叫上面的；found、cities、tiles、go 和 map/map.js 是最上面一層，彼此會互相叫（地圖一動要重算，算完要重畫），所以載入的時候不能互叫
import { nextTick, shallowReactive } from 'vue'
import { ANY, RISKS, SLOTS, SPOTS, attending, conds, house, inPlace, inRisk, kind, placePage, roomed, schoolOf, title, zoned, zoning } from './homes.ts'
import type { Home, Level, Place, Road, Row, Scene, Town, Ui, Way, WayPage } from './types.ts'
import { WAYS, fmt, from, int, loose, on, reg, renting, siteOf, state } from './ways.ts'

export const ui = shallowReactive<Ui>({
  ready: false,
  phone: false,
  base: '',
  arriving: false,
  failed: false,
  towns: [],
  county: [],
  dots: [],
  ends: [],
  term: '',
  place: null,
  sides: [],
  scene: null,
  city: null,
  glow: [],
  hits: [],
  rows: [],
  found: { some: false, sum: false, note: '', legend: {} },
  by: null,
  summary: false,
  whole: false,
  visitors: null,
  missed: false,
  jams: null,
  jamsLost: false,
  road: null,
  riskLost: false,
  unread: false,
  far: false,
  away: false,
  seep: false,
  many: false,
  where: 'map',
  tall: false,
  busy: false,
  coming: null,
  status: '',
  storable: false,
  jobs: new Map(),
  have: new Map(),
  tick: 0,
  loads: 0
})
export const fresh = () => {
  ui.tick++
}
export const phone = () => ui.phone

/* ---------- 讀檔、找畫面上的東西 ---------- */
export const load = (f: string, o?: RequestInit) => fetch(ui.base + f, o).then((r) => (r.ok ? r : Promise.reject(new Error(`${f} ${r.status}`))))
export const get = <T = any>(f: string): Promise<T> => load(f).then((r) => r.json())
export const raw = async (f: string) => new Uint8Array(await (await load(f)).arrayBuffer())
export const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)
// 畫面換好了才找得到要聚焦的東西
export const focus = (s: string | HTMLElement | null | undefined) =>
  nextTick(() => (typeof s === 'string' ? $(s) : s)?.focus({ preventScroll: true }))

/* ---------- 在看哪裡 ---------- */
export const inside = () => state.way === 'blocks'
export const own = () => state.way === 'home'
export const buy = () => state.way.startsWith('buy')
export const sub = () => state.way.startsWith('rent')
export const day = () => state.way.endsWith('day')
export const W = (): WayPage => (inside() ? { ...placePage(ui.place!.town), desc: '', few: () => '', conds: conds() } : WAYS[state.way as Way])
export const zone = (): Place | Scene => (ui.city ? ui.scene : ui.place)! // 條件和清單比的是哪些社區
export const deals = () => own() || buy()
export const inns = () => /day|any/.test(from())
export const abroad = () => from() !== 'home' // deals：看全台時每一區都寫有幾筆成交（要買的）；inns：有沒有在看日租，看得到登記的民宿；abroad：看得到外國客景點（安盈收租、安盈轉租每一頁都有）
export const whereIs = () => (!ui.city ? ui.place!.town.t : ui.whole ? ui.city.c! : '畫面上') // 清單和筆數算的是哪裡
export const unit = () => (renting() ? '份' : '筆')
export const big = (n: number) => (n >= 1e4 ? `${fmt(n / 1e4)}萬` : int(n))
export const tidy = (v: number) => (Number.isInteger(v) ? int(v) : fmt(v))
export const keyOf = (t: Row) => t.key ?? t.c + t.t
export const isHome = (t: Row): t is Home => !!t.key
export const called = (t: Row) => (isHome(t) ? title(t) : t.c + t.t)
export const sel = () => (inside() ? (zone().list as Row[]) : (ui.towns as Row[])).find((t) => keyOf(t) === state.sel) as Town | Home | undefined
export const isle = (t: Town) => /金門|連江/.test(t.c)
export const mapped = (t: Town) => from() !== 'home' || t.s[1] > 0 // 走得進去嗎：自己住要有社區可以看，放 Airbnb 的每一區都看得到週邊

/* ---------- 條件動過沒有 ---------- */
export const used = (k: string) => k in on() && (zoned(k) ? zoned(k) !== ANY : on()[k] !== loose(conds()[k]!))
export const says = (k: string) => (!used(k) ? '不限' : zoned(k) ? schoolOf(zoned(k)) : conds()[k]!.text(on()[k]!))
export const passes = (k: string, v: number) => (conds()[k]!.max ? v <= on()[k]! : v >= on()[k]!)
export const towny = (k: string) => !house().includes(k) && !conds()[k]!.layer // 比的是鄉鎮市區的數字，不是一筆一筆的房子
export const areas = () => Object.keys(on()).filter((k) => used(k) && towny(k))
export const picky = () =>
  Object.keys(on()).some((k) => used(k) && !towny(k)) ||
  !!state.block.type ||
  !!state.block.org ||
  !!zoning() ||
  (renting() ? state.block.crowd || !!kind() : state.block.span !== 3) ||
  (!!state.block.beds && roomed()) // 要一筆一筆比的條件（房子、離設施幾分鐘）有沒有動過
export const counted = () => deals() || (!inside() && picky()) // 看全台時數得出每一區有幾筆成交、幾份租約
export const free = () => !Object.keys(on()).some(used) && !picky() && !reg()

/* ---------- 畫在地圖上的 ---------- */
export const layers = () => Object.keys(conds()).filter((k) => conds()[k]!.layer && (!inside() || inPlace(zone(), k)))
export const shownLayers = () => layers().filter((k) => k in on())
// 拿掉一種設施；看的是學區的，下次打開回到走路幾分鐘
export const unlay = (k: string) => {
  delete on()[k]
  if (zoned(k)) state.block.district[k as Level] = ''
}
// 正在看的是哪幾區：一區，或下載了的整個城市、租金地圖讀進來的那幾區
const around = (): Place[] => (ui.city ? ui.scene!.parts : [ui.place!])
// 走進一區，那裡沒有公布學區（七個縣市才有，臺中只有國中）
export const unzoned = (k: string) => inside() && !around().some((p) => p.district?.[k as Level])
// 可以選的學校，和學區裡有幾個社區（租金地圖是幾個門牌），多的在前面。選好的那一所在別區的，也留在最前面
export const schools = (k: string) => {
  const n = new Map<string, number>()
  if (inside()) for (const g of ui.place!.list) for (const id of g.district?.[k as Level]?.at ?? []) n.set(id, (n.get(id) ?? 0) + 1)
  const l = [...n].sort((a, b) => b[1] - a[1])
  const now = attending(k)
  return (now && !n.has(now) ? [[now, null] as const, ...l] : l).map(([id, n]) => ({ id, name: schoolOf(id), n }))
}
// 地圖上看得到的這一帶有幾個都更案；看全台是全台
export const renewals = () => (inside() ? around().map((p) => p.town) : ui.towns).reduce((n, t) => n + (t.v ?? 0), 0)
// 圖層清單裡的「房價」關掉：圓點、圈、牌子都收起來，只看地圖和災害、設施。條件、筆數和清單不變；清單裡選的那一個還是會標出來
export const quiet = () => state.block.quiet
export const hush = () => {
  state.block.quiet = !state.block.quiet
}
// 正在看哪幾種災害範圍，可以一起開
export const risky = () => state.block.risk
export const risks = () => Object.keys(RISKS).filter((k) => risky().includes(k) && (!inside() || zone().risk.includes(k)))
// 底圖上塗顏色的：災害範圍，和打開了的都市計畫分區
export const painted = () => [...risks(), ...(state.block.zoning && (!inside() || zone().risk.includes('zoning')) ? ['zoning'] : [])]
export const hazy = (k: string) => {
  const l = risky()
  ui.riskLost = false
  state.block.risk = l.includes(k) ? l.filter((x) => x !== k) : [...l, k]
}
// 圖例要說的：這一帶有哪幾條斷層、有沒有畫過淹水的範圍、是不是台北市；這幾種災害的範圍裡有幾個社區
export const hazard = () => {
  if (!inside()) return null
  const l = ui.city ? ui.scene!.parts : [ui.place!]
  const f = l.flatMap((p) => p.hazard?.fault ?? [])
  return {
    faults: f.length || (!ui.city && ui.place!.hazard?.fault) ? [...new Set(f.map(([n]) => n))] : null,
    been: l.some((p) => p.hazard?.been),
    taipei: ui.place!.town.c === '台北市'
  }
}
export const areal = () => risks().filter((k) => !SPOTS.has(k) && (k !== 'wet' || hazard()!.been))
export const caught = (l: string[]) => ui.hits.filter((g) => l.some((k) => inRisk(g as Home, k))).length
// 國道塞車：這一帶有哪幾個時段（build.mjs 寫在 towns.json 的 j），打開時從有的那個開始
export const jammed = () => (inside() ? (ui.city ? ui.scene!.parts : [ui.place!]).map((p) => p.town) : ui.towns).reduce((m, t) => m | (t.j ?? 0), 0)
export const jam = () => (jammed() ? state.block.jam : '')
export const flow = (yes: boolean) => {
  state.block.jam = yes ? (SLOTS.find((_, i) => (jammed() >> i) & 1) ?? SLOTS[0]!)[0] : ''
  ui.road = null
}
export const forecast = () => {
  const [y, m] = ui.jams?.month.split('-') ?? []
  return ui.jamsLost ? '沒有載入，請再按一次' : !ui.jams ? '讀取中' : `${y} 年 ${+m!} 月預測`
}
export const highway = (o: Road) => `國${o.r}${o.h ? '高架' : ''}`
export const exit = (o: Road) => `${o.b}${o.q ? '出口' : ''}`
// 外國客去過的景點，看全台的時候。gaze：只是看外國客去哪裡，還沒拉走路幾分鐘；blank：不上色、不寫筆數，只看地圖上的點
export const seeing = () => !!ui.visitors && !inside() && 'seen' in on()
export const gaze = () => seeing() && !used('seen')
export const blank = () => gaze() || quiet()
// 選哪一種旅客。有住民宿的排第二個（檔裡在最後，不然還開著舊頁的人會讀到別種旅客的數字）
export const guests = () => {
  const v = ui.visitors!
  const l = [['全部', v.n] as const, ...v.lands].map(([name, n], i) => ({ i, name, n }))
  return [l[0]!, l.at(-1)!, ...l.slice(1, -1)]
}
export const guestName = () => {
  const n = state.block.land ? ui.visitors!.lands[state.block.land - 1]![0] : ''
  return n === '有住民宿' ? '有住民宿的' : n
}
export const ranking = () =>
  `/${siteOf(from())}/attractions${'seen' in on() && ui.visitors && state.block.land ? `?from=${encodeURIComponent(ui.visitors.lands[state.block.land - 1]![0])}` : ''}`

/* ---------- 記住調過的條件 ---------- */
// 調過的條件、填過的數字、打過的勾：同一個分頁裡重新整理、換頁都還在，關掉就沒了。改了這幾樣的長相就換一個名字
const KEEP = ['block', 'on', 'sub', 'typed', 'tab', 'tile'] as const
const BOX = 'estate-12'
export function recall(signal: AbortSignal) {
  let old = null
  try {
    old = JSON.parse(sessionStorage.getItem(BOX)!)
    if (old)
      for (const k of KEEP)
        if (k === 'block') Object.assign(state.block, old.block)
        else if (old[k] !== undefined) (state as any)[k] = old[k]
  } catch {
    /* 瀏覽器不給存就用一開始的 */
  }
  for (const n of ['visibilitychange', 'pagehide'])
    addEventListener(
      n,
      () => {
        try {
          sessionStorage.setItem(BOX, JSON.stringify(Object.fromEntries(KEEP.map((k) => [k, state[k]]))))
        } catch {
          /* 同上 */
        }
      },
      { signal }
    )
  return !!old
}
