// 條件一變就重算：每一區有幾筆符合、哪些社區亮起來、清單照什麼排
import { nextTick } from 'vue'
import { attending, conds, crowded, house, idOf, inner, kin, kind, leasing, liftOf, match, roomed, rules, storey, summed, zoning } from './homes.ts'
import { wantSeen } from './cities.ts'
import { land, middle, open, openLayers, paint, replan, show, view } from './map/map.js'
import {
  areas,
  counted,
  free,
  fresh,
  gaze,
  get,
  inside,
  layers,
  own,
  passes,
  phone,
  picky,
  quiet,
  raw,
  seeing,
  sel,
  towny,
  ui,
  unit,
  used,
  whereIs,
  zone
} from './store.ts'
import type { Home, Level, Place, Row, School, Sort, Town, Way } from './types.ts'
import { FAR, STOPS, WAYS, fmt, from, int, notch, on, quarters, reg, renting, siteOf, state } from './ways.ts'
import { lead } from './why.ts'

/* ---------- 筆數 ---------- */
// 看全台時每一區有幾筆成交（二房東是幾份租約）符合：房子的條件，和離設施走路幾分鐘。沒動過的不用讀檔，總表裡有；動過才讀要用到的那幾個，一筆拆開來比（都是 build.mjs 做的）
// sold.bin 一筆六個位元組：前四個合成 bin，第五個 more（1、2 是有、沒有管理組織，4 是可能獨棟，8 是查不到離門牌多遠），第六個 core 是室內幾坪，0 是算不出來。near/、let/ 一種設施一個檔，一筆一個位元組：255 附近沒有，254 附近沒有的嫌惡設施，253 不知道
interface Sold {
  bin: Uint32Array
  more: Uint8Array
  core: Uint8Array
}
const SOLD = '/sold.bin'
const LET = '/let.bin'
const BLIND = 253
// 選了學區的（zone-el、zone-jr），一筆兩個位元組：schools.json 的第幾組學校加 1，0 是不知道
const SCHOOLS = '/schools.json'
type Zones = Record<Level, { s: School[]; of: number[][] }>
const byKind = (k: string) => `/${renting() ? 'let' : 'near'}/${attending(k) ? `zone-${k}` : k === 'seen' ? `seen${state.block.land}` : k}.bin`
const planes = new Map<string, Uint8Array | Uint16Array | Uint8Array[] | Sold | Zones | null>()
let lost = false // planes：讀好的檔，正在讀的是 null；lost：剛才沒讀到
const sold = () => planes.get(SOLD) as Sold
const lets = () => planes.get(LET) as Uint8Array[]
function fetched(list: string[]) {
  const miss = list.filter((f) => !planes.has(f))
  if (miss.length) {
    lost = false
    for (const f of miss) take(f)
  } else if (lost) unread()
  return list.every((f) => planes.get(f))
}
async function take(f: string) {
  planes.set(f, null)
  ui.busy = true
  try {
    const a = f === SCHOOLS ? new Uint8Array() : await raw(f)
    const n = a.length / 6
    if (f === SCHOOLS) planes.set(f, await get<Zones>(f))
    else if (f === SOLD) {
      const bin = new Uint32Array(n)
      for (let i = 0; i < n; i++) bin[i] = (a[i]! << 24) | (a[i + n]! << 16) | (a[i + 2 * n]! << 8) | a[i + 3 * n]!
      planes.set(f, { bin, more: a.subarray(4 * n, 5 * n), core: a.subarray(5 * n) })
    } else planes.set(f, f === LET ? Array.from({ length: 6 }, (_, i) => a.subarray(i * n, i * n + n)) : f.includes('/zone-') ? new Uint16Array(a.buffer) : a)
  } catch {
    lost = true
    unread()
    setTimeout(() => planes.delete(f), 2000)
  } // 讀不到就等人再拉一次
  if (![...planes.values()].includes(null) || lost) ui.busy = false
  if (planes.get(f)) {
    if (!inside() && picky()) update()
    ui.loads++
  }
}
const unread = () => {
  if (picky()) {
    ui.unread = true
    ui.status = '符合幾筆沒有載入，請再拉一次條件'
  }
}
// 大樓、公寓、透天 × 0～4 房，要的是哪幾種
const kinds = () => {
  const { type, beds } = state.block
  return Array.from({ length: 15 }, (_, i) => (!type || type.includes('eph'[Math.floor(i / 5)]!)) && (!beds || beds.includes(String(i % 5))))
}
// 要的那一種房子、那幾年的成交
function alike() {
  const { bin, more } = sold()
  const ok = kinds()
  const { org, span, lone } = state.block
  const has = org === 'y' ? 1 : 2
  return (i: number) => {
    const v = bin[i]!
    const e = more[i]!
    return ok[v >>> 28] && (!lone || v >>> 28 < 10 || (e & 4) > 0) && (!org || (e & 3) === has) && (span === 3 || (v >>> 27) & 1)
  }
}
// 一筆成交、一份租約符不符合房子的條件。跟走進一區的 match（homes.ts）是同一套規則，check/check-features.mjs 會對
function fitting(): (i: number) => unknown {
  const { type, beds, org, crowd } = state.block
  const o = { ...on() }
  const least = (k: string, none: number) => (used(k) ? o[k]! : none)
  if (renting()) {
    const [what, rent, size, age, floor, own] = lets() as [Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array]
    const r = used('rent') ? o.rent! / 1000 : 999
    const s = least('size', 0)
    const y = least('age', 999)
    const cap = [least('lift', 999), least('stairs', 999)]
    const as = kind()
    const few = roomed() ? beds : ''
    const has = org === 'y' ? 1 : 2
    return (i) => {
      const w = what[i]!
      const h = (w >> 4) & 3
      const c = cap[+(h > 0)]!
      return (
        w >> 6 === as &&
        (!type || type.includes('eph'[h]!)) &&
        (!crowd || !(w & 8)) &&
        (!few || few.includes(String(w & 7))) &&
        (!org || own[i] === has) &&
        rent[i]! <= r &&
        size[i]! >= s &&
        age[i]! <= y &&
        (c > 99 || (c > 0 && (h === 2 || floor[i]! <= c)))
      )
    }
  }
  const { bin, core } = sold()
  const ok = alike()
  const total = used('total') ? notch(STOPS.total, o.total!) : 99
  const size = least('size', 0)
  const unit = used('unit') ? notch(STOPS.unit, o.unit!) : 255
  const age = least('age', 99)
  const room = inner()
  return (i) => {
    const v = bin[i]!
    return ok(i) && ((v >>> 21) & 63) <= total && ((v >>> 15) & 63) <= age && (room ? core[i]! : (v >>> 8) & 127) >= size && (v & 255) <= unit
  }
}
// 每一筆在不在選好的那一所的學區、那一種分區：在是 1，不在是 255，跟走路幾分鐘的檔一樣比。換一所才重算
const belong = new Map<string, { id: string; l: Uint8Array }>()
function lying(want: number) {
  const f = byKind('zoning')
  const old = belong.get(f)
  if (old?.id === String(want)) return old.l
  const l = (planes.get(f) as Uint8Array).map((v) => (v === BLIND ? BLIND : v === want ? 1 : 255))
  belong.set(f, { id: String(want), l })
  return l
}
function within(k: Level, id: string) {
  const f = byKind(k)
  const old = belong.get(f)
  if (old?.id === id) return old.l
  const { s, of } = (planes.get(SCHOOLS) as Zones)[k]
  const ok = of.map((g) => g.some((i) => idOf(s[i]!) === id))
  const l = Uint8Array.from(planes.get(f) as Uint16Array, (v) => (v && ok[v - 1] ? 1 : 255))
  belong.set(f, { id, l })
  return l
}
function tally() {
  const leased = renting()
  const of = (t: Town) => (leased ? t.s[5] || null : t.s[2])
  if (!picky()) {
    for (const t of ui.towns) t.cnt = leased ? null : of(t)
    return true
  }
  const far = Object.keys(on()).filter((k) => used(k) && conds()[k]!.layer)
  const o = { ...on() }
  const { type, beds, org, span } = state.block
  const plain = !leased && !house().some(used) && !type && !beds && !org && span === 3 // plain：只看設施的，不用讀成交
  const area = zoning()
  if (!fetched([...(plain ? [] : [leased ? LET : SOLD]), ...far.map(byKind), ...(far.some(attending) ? [SCHOOLS] : []), ...(area ? [byKind('zoning')] : [])]))
    return false
  const ok = plain ? () => true : fitting()
  const set = far.map((k) =>
    attending(k)
      ? ([within(k as Level, attending(k)), 1, false] as const)
      : ([planes.get(byKind(k)) as Uint8Array, k === 'spot' ? o[k]! / 10 : o[k]!, FAR.has(k)] as const)
  )
  if (area) set.push([lying(area), 1, false])
  const more = state.block.lone && !leased && sold().more
  const must = reg()
  let i = 0
  for (const t of ui.towns) {
    const all = of(t)
    if (all === null) {
      t.cnt = null
      continue
    }
    let n = 0
    let blind = false
    for (const end = i + all; i < end; i++) {
      if (more && more[i]! & 8) blind = true
      if (!ok(i)) continue
      let yes = 1
      for (const [a, v, away] of set) {
        const b = a[i]!
        if (b === BLIND) yes = -1
        else if (away ? b < v : b > v) {
          yes = 0
          break
        }
      }
      if (yes > 0) n++
      else if (yes) blind = true
    }
    t.cnt = must && !t.b[0] ? 0 : !n && blind ? null : n
  }
  return true
}

/* ---------- 重算 ---------- */
let speak = 0
const say = (text: string) => {
  clearTimeout(speak)
  speak = window.setTimeout(() => {
    ui.status = text
  }, 400)
} // 手停下來才念，不要拉一格念一次
// 鄉鎮市區自己的條件（人口、月租行情、民宿）合不合，null 是差一個數字。有兩組的（日租、月租不限），有一組都符合就算；沒動過的那一組不算。要比的先列好，才一區一區比：三百多區各問一次在篩什麼，慢的手機拉起來會頓
function suiting() {
  const keys = areas()
  const c = conds()
  const o = { ...on() }
  const sets = (WAYS[from()].sets ?? [keys])
    .map((s) => keys.filter((k) => s.includes(k)).map((k) => ({ get: c[k]!.get, max: c[k]!.max, at: o[k]! })))
    .filter((s) => s.length)
  return (t: Town) => {
    if (!sets.length) return true
    const r = sets.map((s) =>
      s.map(({ get, max, at }) => {
        const v = get(t)
        return v === null ? null : max ? v <= at : v >= at
      })
    )
    return r.some((s) => s.every(Boolean)) ? true : r.some((s) => !s.includes(false)) ? null : false
  }
}
// 走進一區，一筆都沒有是因為整個鄉鎮市區不合：說是哪一個條件
export const barring = () => {
  if (!inside() || ui.hits.length) return ''
  const t = ui.place!.town
  const c = conds()
  const blind = zoning() ? '分區' : used('indu') ? '工業區' : ''
  return reg() && !t.b[0]
    ? `${t.t}還沒有登記的民宿`
    : blind && !ui.place!.risk.includes('zoning')
      ? `${t.t}沒有${blind}的資料`
    : suiting()(t) === true
      ? ''
      : `${t.t}的${areas()
          .filter((k) => {
            const v = c[k]!.get(t)
            return v === null || !passes(k, v)
          })
          .map((k) => c[k]!.short ?? c[k]!.name())
          .join('、')}不符合`
}
// 換一頁還在的：附近和嫌惡設施每一頁共用；房子的條件，自己買的三頁共用，二房東的三頁共用
function share() {
  const a = from()
  const side = (w: string) => w.split('-')[0]
  for (const b of Object.keys(state.on) as Way[])
    if (b !== a && siteOf(b) === siteOf(a))
      for (const k of Object.keys(WAYS[b].conds))
        if (k in conds() && (conds()[k]!.layer || (side(a) === side(b) && house().includes(k)))) {
          if (k in on()) state.on[b]![k] = on()[k]!
          else delete state.on[b]![k]
        }
}

export function update() {
  if (!ui.towns.length) return
  if ('seen' in on()) wantSeen()
  if (inside()) return updateHomes()
  replan()
  share()
  openLayers()
  const w = WAYS[state.way as Way]
  const c = conds()
  const keys = areas()
  const deal = picky()
  const must = reg()
  const first = c[keys[0]!]
  const some = !!first || deal || must
  const base = c[lead()]!
  const suits = suiting()
  let few = 0
  if (!tally()) return // 筆數的檔還沒到，到了會再叫一次
  for (const t of ui.towns) {
    if (!some) {
      t.hit = false
      t.none = base.get(t) === null ? 'bare' : ''
      few += +!!t.none
      continue
    }
    if (must && !t.b[0]) {
      t.hit = false
      t.none = 'reg'
      continue
    }
    const ok = [suits(t), !deal || (t.cnt === null ? null : t.cnt > 0)]
    t.hit = ok.every(Boolean)
    t.none = !t.hit && !ok.includes(false) ? 'hatch' : '' // 畫斜線：別的條件都符合，就差這個數字
    few += +!!t.none
  }
  // 什麼都還沒篩：不說哪裡符合，地圖照第一個條件的數字分四階，看得出行情；拉了房子的條件，照符合的筆數分
  const tone = quiet() ? null : deal ? (t: Town) => (t.hit ? t.cnt : null) : some || seeing() ? null : base.get
  const cuts = tone && [...new Set(quarters(ui.towns.map(tone), deal ? 0 : base.range[2]))]
  const groups = new Set(ui.towns.map((t) => t.zone))
  const many = counted()
  for (const g of groups) g.n = many || some ? 0 : null
  for (const t of ui.towns) {
    const v = tone ? tone(t) : null
    t.tone = v !== null
    t.zone.n! += many ? (t.hit || !some ? (t.cnt ?? 0) : 0) : +(some && t.hit)
    t.look = `${v !== null ? `t s${3 - cuts!.length + cuts!.filter((x) => v >= x).length}` : t.hit && !quiet() ? 't hit' : 't'}|${t.none === 'hatch' && !quiet() ? 'url(#hatch)' : ''}`
  }
  paint()
  const pool = some ? ui.towns.filter((t) => t.hit) : [...ui.towns]
  const hits = pool.sort(
    first && !deal
      ? (a, b) => ((first.get(a) ?? 0) - (first.get(b) ?? 0)) * (first.max ? 1 : -1)
      : many
        ? (a, b) => (b.cnt ?? -1) - (a.cnt ?? -1)
        : (a, b) => +(base.get(b) !== null) - +(base.get(a) !== null) || b.n - a.n
  )
  const sum = many && hits.reduce((n, t) => n + (t.cnt ?? 0), 0)
  say(`${hits.length} 區${some ? '符合' : ''}${sum === false ? '' : `，${int(sum)} ${renting() ? '份租約' : '筆成交'}`}`)
  usual = first && !deal ? { at: '', k: keys[0]!, up: !!first.max } : many ? { at: '', k: 'cnt', up: false } : null
  publish(hits, {
    some,
    sum,
    note:
      !few || ((gaze() || quiet()) && !some)
        ? ''
        : some
          ? w.few(few)
          : `其中 ${few} 個${own() ? '成交太少或集中在同一棟' : w.sets ? '月租的資料不夠' : '的資料太少'}，沒有上色`,
    legend: {
      tone: tone
        ? { name: deal ? `符合幾${unit()}` : `${base.short ?? base.name()}（${base.unit}）`, from: 3 - cuts!.length, cuts: cuts! }
        : undefined,
      hit: !tone && some && !quiet(),
      lack: few && !quiet() && (some || !seeing()) ? (some ? 'hatch' : 'bare') : undefined
    }
  })
  nextTick(show) // 畫面換好了才量得到底下那張多高
}
function publish(hits: Row[], found: typeof ui.found) {
  ui.unread = false
  ui.hits = hits
  ui.rows = arrange(hits)
  ui.found = found
  fresh()
}

/* ---------- 一區裡的社區 ---------- */
const keysOf = () => Object.keys(on()).filter((k) => used(k) && !towny(k))
const judge = (p: Place, r = rules(keysOf())) => {
  const barred = (reg() && !p.town.b[0]) || suiting()(p.town) !== true
  for (const g of p.list) {
    match(g, r)
    if (barred) g.hit = false
  }
  return p.list.filter((g) => g.hit)
}
const most = (l: Home[]) => l.sort((a, b) => b.now.length - a.now.length || a.of.i - b.of.i)
export const light = (r = rules(keysOf())) => {
  ui.glow = ui.city
    ? most([ui.place!, ...ui.sides].flatMap((p) => judge(p, r)))
    : ui.sides.length
      ? most([...(ui.hits as Home[]), ...ui.sides.flatMap((p) => judge(p, r))])
      : (ui.hits as Home[])
}
function updateHomes() {
  replan()
  share()
  const g = leasing() && state.sel ? (sel() as Home | undefined) : undefined
  if (g?.s.every((s) => s[5] !== state.block.kind)) state.sel = '' // 換了租什麼，那個門牌沒有這一種
  const r = rules(keysOf())
  if (!ui.city) ui.hits = most(judge(ui.place!, r))
  light(r)
  if (ui.city) sift()
  count()
  openLayers()
  nextTick(show)
}
// 份數和清單
export function count() {
  const sum = ui.hits.reduce((n, g) => n + (g as Home).now.length, 0)
  const bare = !zone().list.length
  say(
    `${whereIs()}，${leasing() ? `${int(sum)} 份租約${free() ? '' : '符合'}` : `${ui.hits.length} 個社區${free() ? '' : '符合'}，${int(sum)} 筆成交`}`
  )
  usual = null
  publish(ui.hits, {
    some: !free(),
    sum,
    note: bare ? (leasing() ? '沒有租約，或沒有門牌位置' : '成交太少，或沒有門牌位置') : barring(),
    legend: { homes: !bare }
  })
}
// 下載了整個城市的，只算畫面上看得到的，看得到全部就是整個城市。選著一個社區的時候先不換，上一個、下一個才翻得下去；手機打開清單、條件會蓋住地圖，照沒打開的時候算
let lens: { c: string | null; x: number; y: number; r: number; b: number; k: number; all: boolean } | null = null
let glass: [number, number] | null = null
let sifted: [Home[]?, string?] = []
export const refocus = () => {
  lens = null
}
export function sift() {
  const city = ui.city!
  if (!lens || lens.c !== city.c || !state.sel || (leasing() && ui.summary)) {
    // 重新整理：先整區、再飛到選著的門牌，近了要換成一個門牌一列
    if (!glass || !phone() || (ui.where === 'map' && !state.tile) || glass[0] !== land.clientWidth) glass = open() as [number, number]
    const [a, b, x, y] = city.box
    const k: number = view.k
    const [w, h] = glass
    const m = 12 * k
    const more = h - open()[1]!
    const top = view.y - (more > 100 ? (more / 2) * k : 0) // top：蓋住很多的時候地圖往上挪了一半（slide），算的還是原來那一塊。一打開就有選起來的（重新整理、剛下載完）：從整個城市算，它才排得進去
    lens = {
      c: city.c,
      x: view.x,
      y: top,
      r: view.x + w * k,
      b: top + h * k,
      k,
      all: (!leasing() && !!state.sel) || (view.x < a + m && top < b + m && view.x + w * k > x - m && top + h * k > y - m)
    }
  }
  const key = JSON.stringify(lens)
  const { x, y, r, b, k, all } = lens
  ui.whole = all
  if (sifted[0] === ui.glow && sifted[1] === key) return false
  sifted = [ui.glow, key]
  const seen = (g: Home) => g.x > x && g.x < r && g.z > y && g.z < b
  if (!leasing()) {
    ui.hits = all ? ui.glow.filter((g) => g.of.town.c === city.c) : ui.glow.filter(seen)
    return true
  }
  const l = ui.glow.filter((g) => seen(g) || g.key === state.sel)
  ui.summary = crowded(l, lens, (r - x) / k, (b - y) / k)
  ui.hits = ui.summary
    ? ui.towns
        .flatMap((t) => {
          const some = l.filter((g) => g.of.town === t)
          return some.length ? summed(t, some) : []
        })
        .sort((a, b) => b.now.length - a.now.length)
    : l
  return true
}

// 有幾個地方、幾筆：手機底下那張的第一行（head、tail），和打開條件時的右上角（amount）
export function tell(): { head: string; tail: string; amount: string } {
  const { some, sum } = ui.found
  const n = ui.hits.length
  const all = some ? '符合' : ''
  if (ui.unread) return { head: '沒有載入', tail: '再拉一次', amount: '沒有載入，再拉一次' }
  if (inside() && !zone().list.length) return { head: ui.place!.town.t, tail: '只看得到週邊', amount: '' }
  const why = some ? barring() : ''
  if (leasing()) {
    const amount = `${int(sum || 0)} 份租約`
    return { head: amount + all, tail: why || '畫面上', amount }
  }
  const count = inside() ? `${int(n)} 個社區` : `${n} 區`
  const deal = sum === false ? '' : sum >= 1e4 ? `${fmt(sum / 1e4)} 萬${unit()}` : `${int(sum)} ${unit()}`
  const where = ui.city ? whereIs() : inside() && !some ? ui.place!.town.t : ''
  return {
    head: count + all,
    tail: why || `${where}${inside() && !some ? '・' : ''}${ui.city && some ? '' : deal}`,
    amount: inside() || !deal ? count : deal + (renting() ? '租約' : '成交')
  }
}

/* ---------- 清單 ---------- */
// 列三個數字、手機選到的地方列四個：正在篩的先，不夠再補
export function cols(n = 3) {
  const close = layers().find((k) => used(k) && !attending(k)) // 選了學區的，每一個都是同一所，不用列
  if (leasing()) {
    const near = close ?? 'age'
    return n > 3 ? ['rent', 'size', near, 'cnt'] : ['rent', ui.summary ? 'size' : near, 'cnt']
  }
  if (inside()) {
    const near = close
    return n === 3 ? ['unit', 'total', near ?? (used('size') ? 'size' : 'age')] : ['total', 'unit', 'age', near ?? (zone().spots ? 'spot' : 'size')]
  }
  const skip = (k: string) => k !== 'cnt' && towny(k)
  const a = Object.keys(on()).filter(skip)
  return [...new Set([...(counted() ? ['cnt'] : []), ...a.filter(used), ...a, ...Object.keys(conds()).filter(skip)])].slice(0, n)
}
// 照哪一欄排：平常照正在比的那一個（usual），點欄名就照那一欄（ui.by），再點反過來，第三下回到平常的
let usual: Sort | null = null
const here = () => state.way + from()
const picked = () => (ui.by?.at === here() && cols().includes(ui.by.k) ? ui.by : null)
export const sorted = () => picked() ?? usual
export function sortBy(k: string) {
  const s = sorted()
  const first = !!conds()[k]!.max
  ui.by = s?.k !== k ? { at: here(), k, up: first } : s === usual || s.up === first ? { at: here(), k, up: !s.up } : null
  update()
}
function arrange(l: Row[]) {
  const s = picked()
  if (!s) return l
  const at = new Map(l.map((t) => [t, conds()[s.k]!.get(t)]))
  const low = s.up ? Infinity : -Infinity
  const v = (t: Row) => at.get(t) ?? low
  return [...l].sort((a, b) => (v(a) === v(b) ? 0 : v(a) < v(b) === s.up ? -1 : 1)) // 沒有數字的都在最後面
}
// 上一個、下一個：從地圖點的在同一個縣市裡翻，從清單點的照清單翻
export const queue = () => (state.within ? ui.rows.filter((x) => 'c' in x && x.c === state.within) : ui.rows)
export const nth = (t: Row, l: Row[], i: number) =>
  i < 0
    ? !inside() && ((t as Town).none === 'hatch' || areas().some((k) => conds()[k]!.get(t) === null))
      ? '資料不夠'
      : '不符合'
    : `${int(i + 1)}／${int(l.length)}`

/* ---------- 分布圖 ---------- */
// 總價、每坪拉的是第幾格，只有這個地方用得到的那幾格（build.mjs 算好的），最後一格是不限。看全台時照畫面正中間的縣市。已經拉好的數字不在裡面就多一格，換一區意思不變
export const region = () => (inside() ? ui.city?.c : !ui.far && middle() ? middle()!.c : undefined)
const placed = () => (inside() && !ui.city?.c ? ui.place!.town : ui.county.find((c) => c.c === region()))?.l ?? ui.ends
export interface Stops extends Array<number> {
  hi?: number
}
export const local = (k: string): Stops => {
  const c = conds()[k]!
  const [lo, hi] = placed().slice(k === 'total' ? 0 : 2) as [number, number]
  const top = c.range[c.max && !c.open ? 1 : 0]
  const v = on()[k]
  return Object.assign([...c.stops!.filter((s) => s < top && ((s >= lo && s < hi) || s === v)), top], { hi })
}
export const track = (k: string, l?: number[]): [number, number, number] => (l ? [0, l.length - 1, 1] : conds()[k]!.range)
// 三十根以內，跟拉桿對齊。房子的條件數成交，其他的數有幾區。還沒讀到檔的是 null
export function spread(k: string, l?: number[]) {
  const c = conds()[k]!
  const [min, max, step] = track(k, l)
  const steps = Math.round((max - min) / step)
  const n = Math.min(30, steps)
  const out: number[] = Array(n).fill(0)
  const { beds, span, type } = state.block
  const bar = (v: number) => Math.max(0, Math.min(n - 1, Math.floor(((v - min + (c.max ? -0.5 : 0.5) * step) / (max - min)) * n)))
  // 一根代表幾格、一格多寬不一定一樣，除過才比得出高低；最後「以上」那一格當作跟前一格一樣寬
  const wide: number[] = Array(n).fill(0)
  const gap = (j: number): number => (l ? (j < 1 ? l[1]! - l[0]! : j < steps ? l[j]! - l[j - 1]! : gap(j - 1)) : 1)
  const put = (v: number, n = 1) => {
    const b = bar(v)
    out[b]! += n / wide[b]!
  }
  for (let j = 0; j <= steps; j++) wide[bar(min + j * step)]! += gap(j)
  if (!house().includes(k)) {
    for (const t of ui.towns) {
      const v = c.get(t)
      if (v !== null) put(v)
    }
    return out
  }
  const as = kind()
  if (renting() && !inside()) {
    if (!fetched([LET])) return null
    const b = lets()
    const what = b[0]!
    const of = b[{ rent: 1, size: 2, age: 3 }[k] ?? 4]!
    for (let i = 0; i < of.length; i++) {
      const h = (what[i]! >> 4) & 3
      if (what[i]! >> 6 === as && of[i]! < 255 && (!type || type.includes('eph'[h]!)) && (!c.least || (h < 2 && (h === 0) === (k === 'lift'))))
        put(k === 'rent' ? of[i]! * 1000 : of[i]!)
    }
    return out
  }
  if (inside()) {
    const r = rules()
    const mine = zone().list.filter((g) => kin(g, r))
    const since = 36 - span * 12
    const at = c.of
    if (c.least)
      for (const g of mine) {
        if (liftOf(g) === k && g.k !== 'h') for (const s of g.s) if (storey(s[1]) < Infinity && s[5] === as) put(storey(s[1]))
      }
    else
      for (const g of mine)
        for (const s of g.s) {
          const v = k === 'age' ? g.age : (s[at!] as number)
          if (r.lets) {
            if (s[5] === as && v !== null) put(v)
          } else if (v !== null && (v || k === 'age') && s[0] >= since && (!beds || beds.includes(String(Math.min(4, s[3])))))
            put(l ? notch(l, v) : v)
        }
    return out
  }
  if (!fetched([SOLD])) return null
  const { bin, core } = sold()
  const ok = alike()
  const [shift, mask, none] = (
    { total: [21, 63, 63], age: [15, 63, 63], size: [8, 127, 127], unit: [0, 255, 255] } as Record<string, [number, number, number]>
  )[k]!
  const to = l && c.stops!.map((s) => notch(l, s))
  const room = k === 'size' && inner()
  const area = l && region()
  const times = new Uint32Array(256)
  let i = 0
  for (const t of ui.towns)
    for (const end = i + (t.s[2] ?? 0); i < end; i++) {
      const v = bin[i]!
      const x = room ? core[i] || none : (v >>> shift) & mask
      if ((!area || t.c === area) && x !== none && ok(i)) times[x]!++
    }
  times.forEach((n, x) => {
    if (n) put(to ? (to[x] ?? max) : x, n)
  }) // 全台四十幾萬筆：先數每一種有幾筆，再算落在哪一根
  return out
}
