// 一排條件。看全台、看一個縣市、走進一區都是同一排（使用者 2026-12-30：「所以根據焦距調整UI? 我認為這會造成誤導」），check/check-features.mjs 會檢查少了哪一個。
// 沒設的只寫名字，設了的填滿顏色、寫上數字。電腦在地圖上面，點一個就在它底下打開；手機在最底下那張裡，點了就在同一張裡換成拉桿，地圖一直都在。
// state.tile 是打開的那一個。好幾個條件合成一組的（GROUP，還有附近、嫌惡設施、災害），電腦一次列出來；手機走進那一組（state.block.group），一個一個點
import { nextTick } from 'vue'
import { wantSeen } from './cities.ts'
import { update } from './found.ts'
import { lift, ride, slide, switchTo } from './go.ts'
import { ANY, RISKS, SLOTS, conds, groupOf, house, inPlace, inner, picks, zoned } from './homes.ts'
import { isDark, veils } from './map/draw.js'
import { calm, openLayers, show } from './map/map.js'
import { $, flow, focus, hazy, hush, inside, jam, jammed, phone, quiet, risky, says, ui, unlay, used, zone } from './store.ts'
import type { Level, Option, Way } from './types.ts'
import { FAR, FLOOD_SIM, SUB, WAYS, from, loose, on, renting, state } from './ways.ts'

// 一格：一個條件、一種設施、一種災害、用選的（list），或好幾個合成的一組（items）。must：一定要選一個，不算在篩
export interface Tile extends Partial<Omit<Option, 'id' | 'name'>> {
  id: string
  name: string
  items?: Tile[]
  must?: boolean
  risk?: boolean
  price?: boolean
  jam?: boolean
}
export type Picker = Tile & Option

const GROUP: Record<string, [name: string, of: string[]]> = {
  people: ['住的人', ['years', 'pop', 'kid', 'mid', 'old', 'income']],
  let: ['月租', ['yield', 'rent', 'lease']],
  sub: ['分租', ['n', 'as', 'times', 'floor', 'room']],
  stay: ['民宿', ['rev', 'inns', 'nights', 'adr']],
  floors: ['樓層', ['lift', 'stairs']]
}
const ORDER = [
  'own',
  'mode',
  'near',
  'far',
  'risk',
  'kind',
  'rent',
  'reg',
  'type',
  'floors',
  'crowd',
  'total',
  'age',
  'beds',
  'size',
  'unit',
  'zoning',
  'org',
  'more',
  'span'
]
const ALONE = new Set(['own', 'mode', 'kind', 'type', 'crowd', 'beds', 'zoning', 'span']) // ALONE：答案自己就看得懂，不寫名字
export const FOLD = ['org', 'unit', 'size', 'zoning', 'beds', 'crowd', 'age', 'type', 'total', 'rent'] // 電腦排不下的時候，照這個順序收進「更多」
export const rank = ({ id }: Tile) => (ORDER.indexOf(id) + 99) % 99
export const LAST = 98 // LAST：排在一條線後面的那幾組
const cond = (id: string): Tile => ({ id, name: conds()[id]!.short ?? conds()[id]!.name() })
export function items(): Tile[] {
  const [get, mode] = from().split('-') as [string, string?]
  const c = conds()
  const small = phone()
  const subs: Tile[] = SUB().map((p) => ({ ...p, must: true }))
  const ways: Picker[] =
    small && mode
      ? [
          {
            id: 'own',
            name: '怎麼來',
            must: true,
            list: [
              ['buy', '自己買'],
              ['rent', '當二房東']
            ],
            now: get,
            set: (v) => switchTo(`${v}-${mode}` as Way)
          },
          {
            id: 'mode',
            name: '怎麼租',
            must: true,
            list: [
              ['any', '不限'],
              ['day', '日租'],
              ['month', '月租']
            ],
            now: mode,
            set: (v) => switchTo(`${get}-${v}` as Way)
          }
        ]
      : []
  const price: Tile = { id: 'price', name: renting() ? '租金' : '房價', price: true }
  const group = (id: string, name: string) => ({
    id,
    name,
    items: [
      price,
      ...Object.keys(c)
        .filter((k) => c[k]!.layer && groupOf(k) === id)
        .map(cond)
    ]
  })
  const near = group('near', '附近')
  near.items.splice(near.items.findIndex((x) => x.id === 'hsr') + 1, 0, {
    id: 'jam',
    name: '國道塞車',
    jam: true,
    list: SLOTS,
    now: state.block.jam,
    set: (v) => {
      state.block.jam = v
      ui.road = null
      openLayers()
      nextTick(show)
    }
  })
  const risk: Tile = {
    id: 'risk',
    name: '災害',
    items: [
      price,
      ...Object.keys(RISKS)
        .filter((k) => k !== 'flood' || FLOOD_SIM)
        .map((id) => ({ id, name: RISKS[id]!, risk: true }))
    ]
  }
  const one: Tile[] = [
    ...picks().filter((p) => small || p.id !== 'span'),
    ...house()
      .filter((k) => !GROUP.floors![1].includes(k))
      .map(cond)
  ]
  const some = Object.entries(GROUP)
    .filter(([id]) => id !== 'let' || c.yield)
    .map(([id, [name, l]]) => ({
      id,
      name,
      items: l.filter((k) => k in c || (id === 'sub' && c.times)).map((k) => subs.find((p) => p.id === k) ?? cond(k))
    }))
    .filter((g) => g.items.length)
  return [...ways, near, group('far', '嫌惡設施'), risk, ...one, ...some].sort((a, b) => rank(a) - rank(b))
}
// 這一區沒有的，按鈕還是在，寫著沒有，不是壞掉
export const lacks = (x: Tile) =>
  !inside()
    ? ''
    : x.risk || x.id === 'zoning'
      ? zone().risk.includes(x.id)
        ? ''
        : x.id === 'zoning'
          ? '這裡沒有資料'
          : x.id === 'salt'
            ? '只有台北市有名冊'
            : '圖上沒有'
      : x.jam
        ? jammed()
          ? ''
          : '這一帶沒有列'
        : !conds()[x.id]?.layer || inPlace(zone(), x.id) || (x.id === 'seen' && !ui.visitors)
          ? ''
          : /^(lot|spot)$/.test(x.id) || (x.id === 'indu' && !zone().risk.includes('zoning'))
            ? '這裡沒有資料'
            : FAR.has(x.id) || x.id === 'renew'
              ? '圖上沒有'
              : '附近沒有'
export const isSet = (x: Tile): boolean =>
  x.items ? x.items.some(isSet) : x.must || x.risk || x.price || x.jam ? false : x.list ? (x.id === 'span' ? x.now !== 3 : !!x.now) : used(x.id)
// 只是畫在地圖上，沒有拿來篩
export const isLit = (x: Tile): boolean =>
  x.price
    ? !quiet()
    : x.id === 'zoning'
      ? !!state.block.zoning
      : x.jam
        ? !!jam()
        : x.risk
          ? risky().includes(x.id)
          : x.items
            ? x.items.some((i) => !i.price && isLit(i))
            : !!conds()[x.id]?.layer && x.id in on()
export const value = (k: string) => says(k).replace('走路 ', '')
// 名字後面寫什麼。alone：只寫答案，名字給讀屏器；any：不限，也只給讀屏器
export function face(x: Tile): { text?: string; alone?: boolean; any?: boolean } {
  if (x.items) {
    const l = x.items.filter(isSet)
    const some = risky()
    return {
      text: l.length
        ? l.length > 1
          ? `${l.length} 項`
          : l[0]!.name /* 一組的名字一直在，不換成裡面那一個的 */
        : x.id === 'risk' && some.length
          ? some.length > 1
            ? `${some.length} 種`
            : RISKS[some[0]!]
          : ''
    }
  }
  if (x.risk || x.price || x.jam || conds()[x.id]?.flat) return {}
  const now = String(x.now ?? '')
  const v = !x.list
    ? value(x.id)
    : x.id === 'beds' && now
      ? `${[...now].join('、')} 房${now.includes('4') ? '以上' : ''}`
      : x.multi && now.length > 1
        ? `${now.length} 種`
        : x.list.find(([k]) => String(k) === now)![1]
  return v === '不限' ? { any: true } : { text: v, alone: ALONE.has(x.id) && !(x.id === 'type' && now.length > 1) }
}

/* ---------- 點一個條件 ---------- */
// 打開，再點一次收起來。手機點開設施就從預設值篩，沒動過拉桿的，再點一次跟著拿掉；往下滑收起來的留著
export async function press(x: Tile) {
  if (x.price) {
    hush()
    return inside() ? nextTick(show) : update()
  } // 手機的
  const was = state.tile
  const from = conds()[x.id]?.start
  const undo = phone() && was === x.id && !!from && on()[x.id] === from && !zoned(x.id)
  const retry =
    (x.id === 'seen' && ui.missed) || (!!x.risk && (inside() ? !ui.place!.hazard : !(veils as Record<string, unknown>)[`${x.id}-${isDark()}`]))
  ui.riskLost = false
  if (ui.missed) {
    ui.missed = false
    if ('seen' in on()) wantSeen()
  }
  if (x.risk && !(retry && isLit(x))) hazy(x.id) // 手機：點一下打開，再點一下拿掉；上一次沒讀到的，再點是重讀
  if (x.items && phone()) {
    state.block.group = x.id
    const l = x.items.filter((i) => !i.price)
    state.tile = (l.find(isSet) ?? l.find(isLit) ?? (/near|far/.test(x.id) ? null : l[0]))?.id ?? ''
    if (x.id === 'risk' && !risky().length) hazy(state.tile)
    $('.tiles')!.scrollLeft = 0
  } else state.tile = was === x.id && !retry && !x.risk ? '' : x.id
  if (undo) unlay(x.id)
  if (x.id === 'zoning' && was === x.id && state.block.zoning === ANY) state.block.zoning = ''
  turned(was, undo)
  await nextTick()
  const now = $(`#t-${state.tile || x.id}`) ?? $('.tiles .out')
  if (state.tile && !phone()) return focus($('.edit :checked') ?? $('.edit :is(input, select)') ?? now)
  focus(now)
  if (phone() && now) {
    const box = $('.tiles')!
    box.scrollTo({ left: now.offsetLeft - (box.clientWidth - now.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' })
  } // 不用 scrollIntoView：那張還在往上滑，會把整頁一起捲走
}
// 收起打開的那一個（手指往下滑、按 Esc、點旁邊、國道那一張的 ×）
export function shut() {
  if (ui.road && phone()) return ride(null)
  const was = state.tile
  if (was) {
    state.tile = ''
    turned(was)
    focus(`#t-${was}`)
  }
}
// 手機從一組回到全部的條件
export function leaveGroup() {
  const {
    tile: was,
    block: { group }
  } = state
  state.block.group = state.tile = ''
  turned(was)
  focus(`#t-${group}`)
}
function turned(was: string, undo = false) {
  const k = state.tile
  const c = conds()[k]
  const sifts = undo || (phone() && !!c?.start && !(k in on()))
  if (was !== k) lift(was)
  ui.road = null
  if (phone()) {
    if (c?.layer) on()[k] ??= c.start ?? loose(c)
    if (k === 'jam' && !jam()) flow(true)
  }
  // 分區打開就塗顏色，沒選哪一種的，再點一次跟著拿掉；點旁邊、往下滑收起來的留著
  if (k === 'zoning') state.block.zoning ||= ANY
  slide()
  if (sifts || !inside()) update()
  else {
    openLayers()
    nextTick(show)
  }
}
// 電腦的開關：打開就看得到位置，拉桿從預設值開始，拉回最左邊就只看位置、不篩；災害可以一起開
export function toggle(x: Tile) {
  const o = on()
  const k = x.id
  if (k === 'seen') ui.missed = false
  if (x.price) hush()
  else if (x.risk) hazy(k)
  else if (x.jam) flow(!jam())
  else if (k === 'zoning') state.block.zoning = state.block.zoning ? '' : ANY
  else if (k in o) unlay(k)
  else o[k] = conds()[k]!.start ?? loose(conds()[k]!)
  update()
}
// 國小、國中：看走路幾分鐘，還是看學區；選一所（空的是不限）
export function zoneBy(k: string, yes: boolean) {
  state.block.district[k as Level] = yes ? ANY : ''
  update()
}
export function attend(k: string, id: string) {
  state.block.district[k as Level] = id || ANY
  update()
}
// 拉桿的 key：換了地方、換了一種坪數就重開一根，刻度照新的
export const rail = (k: string) => [k, state.way, from(), ui.place?.i, ui.city?.c, inner(), state.block.kind].join()
export const years = () => picks().find((p) => p.id === 'span')
export const guide = () => WAYS[from()] // 這一種做法的規定
