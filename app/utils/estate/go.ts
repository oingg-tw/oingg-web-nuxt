// 換頁和手機的每一層：走進一區、退回選區、換做法、選一個地方、拉開清單。網址和上一頁都從這裡改，走 Nuxt 的路由
import { nextTick } from 'vue'
import type { Router } from 'vue-router'
import { RENTAL, area, comeFrom, compose, file, fileAt, openShelf, prefetched, ringed, seenHere, sweep, unpack, whole } from './cities.ts'
import { queue, refocus, update } from './found.ts'
import { conds, restart } from './homes.ts'
import {
  calm,
  closeUp,
  facing,
  fly,
  frame,
  hold,
  home,
  host,
  land,
  live,
  open,
  packs,
  renew,
  roam,
  show,
  sliding,
  stage,
  start,
  stray,
  view,
  wipe
} from './map/map.js'
import { $, W, flow, focus, fresh, get, inside, isle, keyOf, mapped, own, phone, recall, sel, ui, unlay, used } from './store.ts'
import { shut } from './tiles.ts'
import type { City, Home, Level, Limits, Place, Renewal, Road, Row, State, Town, Way, Where } from './types.ts'
import { WAYS, from, loose, on, renting, siteOf, state } from './ways.ts'

export const PAGE = 'estate-map' // 地圖頁的 key：換一區、換做法是同一頁，不重新掛

/* ---------- 網址 ---------- */
// 每一筆上一頁記著打開哪一層、選了什麼。一個接一個排隊，不然後面那一個會把前面還沒寫好的蓋掉
interface Entry {
  at: Where
  sel: string
}
let router: Router
let last: Promise<unknown> = Promise.resolve()
let entry: Entry = { at: 'map', sel: '' }
const saved = (): Entry => ({ at: 'map', sel: '', ...(history.state as Partial<Entry> | null) })
function rewrite(how: 'push' | 'replace', next = entry.at, key = entry.sel) {
  entry = { at: next, sel: key }
  const { path, query } = router.resolve(W().path)
  const to = { path, query, state: { ...entry }, force: true }
  last = last.then(() => router[how](to)).catch(() => {})
}
const undo = () => {
  last = last.then(() => router.back())
}
// 網址是哪一區：安盈選家一區一頁，安盈收租、安盈轉租在後面加 ?at=縣市/鄉鎮
const slug = () => {
  const { path, query } = router.currentRoute.value
  return typeof query.at === 'string' ? query.at : path.replace(/^\/home\/?/, '')
}
const here = () => ui.towns.find((t) => t.s[0] === slug() && mapped(t))

/* ---------- 手機的畫面 ---------- */
// 平常是地圖，底下一張裡有幾筆和一排條件；選到一個地方，那張換成那個地方。清單在同一張裡往上拉開，地圖還看得到，再拉就滿版；來源、細節是蓋上來的整頁。返回鍵一次退一層
let opener: Element | null = null
export function screen(next: Where = 'map') {
  ui.where = phone() ? next : 'map'
  if (ui.where !== 'list') ui.tall = false
  if (ui.where !== 'map')
    nextTick(() => {
      const s = $('.scroll')
      if (s) s.scrollTop = 0
    })
}
function mark(how: 'push' | 'replace', next: Where, key: string) {
  state.sel = key
  rewrite(how, next, key)
  screen(next)
  if (inside()) nextTick(show)
}
export async function enter(next: Where) {
  opener = document.activeElement
  const was = state.tile
  await slide(() => {
    if (next === 'list' && was) {
      state.tile = state.block.group = ''
      lift(was)
    }
    mark('push', next, state.sel)
  }) // 清單拉開就把條件收起來，地圖才看得到
  focus(next === 'list' ? '.go' : next === 'area' ? '.card h2' : '.panel h2')
}
// 說明那一頁的某一段。電腦在清單底下，細節蓋著的先收起來才看得到
export async function about(id: string) {
  if (phone()) await enter('src')
  else if (state.sel) pick(null)
  await nextTick()
  $(`#${id}`)?.scrollIntoView()
}
export const goBack = () => {
  if (ui.where === 'list' || ui.where === 'area' || ui.where === 'src') undo()
}
// 瀏覽器的上一頁、下一頁
async function returned() {
  const { at, sel: key } = (entry = saved())
  const t = here()
  const first = laidFirst()
  if (t !== (inside() ? ui.place!.town : undefined)) {
    if (!t) leavePlace(false)
    else if (!(await enterPlace(t, false))) return
  }
  if (!phone()) return
  await slide(() => mark('replace', at, key))
  if (ui.where === 'map') focus(opener?.isConnected ? (opener as HTMLElement) : state.sel ? '.spot h2' : `#t-${state.tile || first}`)
}
const laidFirst = () => $('.tiles .tile[id]')?.id.slice(2) ?? ''
// 手機打開一層就畫在地圖上，設施從它的預設值開始篩；拉回不限的，換別的、收起來就拿掉
export const lift = (k: string) => {
  if (!phone()) return
  if (k === 'jam') flow(false)
  if (conds()[k]?.layer && !used(k)) unlay(k)
}
// 底下那張的高度變了：從原來的位置滑過去，不要一格就換掉；地圖跟著挪，看著的地方不會被蓋住
export async function slide(act?: () => void) {
  const s = $('.tune')!
  const was = s.hidden ? null : s.offsetTop
  const room = open()[1]!
  const full = ui.tall
  sliding()
  act?.()
  await nextTick()
  if (!land || !phone() || ui.tall || full || !ui.towns.length) return
  const d = was === null || s.hidden ? 0 : was - s.offsetTop
  const less = room - open()[1]!
  if (d && !calm())
    for (const e of [s, $('.panel')!, $('.legend')!]) e.animate({ transform: [`translateY(${d}px)`, 'none'] }, { duration: 220, easing: 'ease-out' })
  if (!stray() && !(inside() && renting())) {
    if (Math.abs(less) > (inside() ? 100 : 0)) home()
  } else if (Math.abs(less) > 100) fly({ ...view, y: view.y + (less / 2) * view.k })
}
export const stretch = (v: boolean) =>
  slide(() => {
    ui.tall = v
    screen('list')
  })
// 手指在底下那張往上、往下、往左右拉。拉完放手的那一下不算按
export function swipe(s: HTMLElement, act: (to: 'left' | 'right' | 'up' | 'down') => void) {
  let at: [number, number] | null = null
  let pulled = false
  s.addEventListener('pointerdown', (e) => {
    pulled = false
    at = (e.target as Element).closest('.tiles, .edit') ? null : [e.clientX, e.clientY]
  })
  s.addEventListener('pointerup', (e) => {
    if (!at || !phone()) return
    const x = e.clientX - at[0]
    const y = e.clientY - at[1]
    const far = Math.abs(x) > Math.abs(y)
    at = null
    if (Math.max(Math.abs(x), Math.abs(y)) < 36) return
    pulled = true
    act(far ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down')
  })
  s.addEventListener(
    'click',
    (e) => {
      if (pulled) {
        pulled = false
        e.stopPropagation()
        e.preventDefault()
      }
    },
    true
  )
}

/* ---------- 走進一區、退回來 ---------- */
let turn = 0
let ahead: Promise<any> | null = null // ahead：直接打開某一區的網址，那一區的檔先讀著
// 走進一區看社區和週邊。一區一個檔，走進去才讀。stay：放大、滑過去換的，畫面不動，也不多一筆上一頁；way：同時換做法（檔到了才換，畫面上才不會拿買賣的當租約）
export async function enterPlace(t: Town, push = true, stay = false, way = from()): Promise<boolean> {
  if (stay && ui.coming === t) return false
  const now = ++turn
  const lets = way.startsWith('rent')
  const swap = inside()
  const before = swap ? ui.place! : null
  const old = before && t !== before.town ? before : null
  const known = old && ui.sides.find((p) => p.town === t)
  ui.coming = t
  ui.busy = true
  const early = ahead
  const round = ringed().then(
    () => true,
    () => false
  )
  const got = prefetched(t)
  ahead = null
  let d: any = known
  let w: City | null = null
  if (!lets && ui.have.has(area(t)))
    try {
      w = await whole(t.c, [], /day|any/.test(way))
      d = w.parts.find((p) => p.town === t)
    } catch {
      /* 存的讀不到，照沒下載的走 */
    }
  if (!d)
    try {
      d = (await early) ?? (await (got ?? file(t, lets)))
    } catch {
      /* 下面說 */
    }
  if (!known && !(await round)) d = null // 圈的中心沒讀到，也算沒讀到。已經亮著的隔壁不能等：點到的社區，下一行就要認得出是這一區的
  if (now !== turn || !land) return false // 等的時候又走去別的地方
  ui.coming = null
  ui.busy = false
  if (!d) {
    t.lost = true
    ui.status = '社區沒有載入，請再按一次'
    fresh()
    return false
  } // 沒讀到的，之後要用按的才再讀
  if (stay && !known && !(live() && host(facing()) === t)) return false // 等的時候已經滑走
  const jump = early || isle(t) || (swap && (before!.town === t || isle(before!.town))) // 不用飛的：換做法、直接打開網址、位置跟選區不一樣的金門和馬祖
  if (isle(t) || (ui.place && isle(ui.place.town))) wipe()
  t.lost = false
  state.block.at = t.s[0]
  state.from = way
  renew()
  closeUp()
  ui.city = w ?? (lets ? RENTAL : null)
  ui.place = w ? (d as Place) : known || unpack(d, t)
  if (old) packs.set(old.town, Promise.resolve(old))
  else packs.clear()
  compose(w ? w.parts.filter((p) => p !== ui.place) : old && (stay || known) ? [old, ...ui.sides.filter((p) => p !== ui.place)].slice(0, 40) : [])
  state.sel = ''
  state.way = 'blocks'
  seenHere()
  hold(!stay)
  if (push || stay) rewrite(push ? 'push' : 'replace', 'map', '')
  change('blocks', push || stay)
  screen()
  if (stay) return true // 打開的條件留著，看全台、看一區是同一排
  await nextTick()
  hold(false)
  if (!land) return false
  // 從隔壁來的：先在原地換成亮這一區，再飛過去
  if (jump || !swap || calm()) home(jump ? true : undefined)
  else {
    roam()
    show()
    const v = view
    setTimeout(() => {
      if (land && inside() && ui.place!.town === t && view === v) home()
    }, 200)
  }
  if (push) focus(phone() ? '.back' : '.up')
  return true
}
export function leavePlace(push = true, stay = false) {
  turn++
  const t = ui.place!.town
  const far = isle(t)
  const { path } = router.currentRoute.value // 金門、馬祖的位置跟選區的地圖不一樣，直接到
  ui.city = null
  ui.coming = null
  ui.busy = false
  state.sel = stay || !phone() ? '' : keyOf(t)
  roam()
  change(
    push ? state.from : ((Object.keys(WAYS) as Way[]).find((k) => siteOf(k) === siteOf(state.from) && WAYS[k].path === path) ?? state.from),
    true
  )
  if (push) rewrite('replace', 'map', state.sel)
  screen()
  if (stay) return
  go(t, far || undefined)
  if (push) focus(phone() ? '.spot h2' : '.hits tbody button')
}
// 整個城市都在圖上：滑到別區只換網址，畫面和清單都不用重來
export function follow(t: Town) {
  const p = t !== ui.place!.town && ui.sides.find((p) => p.town === t)
  if (!p) return
  ui.sides = [ui.place!, ...ui.sides.filter((q) => q !== p)]
  ui.place = p
  state.block.at = t.s[0]
  rewrite('replace')
}
// 換做法：網址、標題、地圖、條件、卡片一起換，選到的地方不變。still：網址不動
export function change(way: State['way'], still = false) {
  state.way = way
  update()
  nextTick(() => {
    const s = $('.scroll')
    if (s) s.scrollTop = 0
  })
  if (!still) rewrite('replace')
}
export const switchTo = (way: Way) => {
  if (inside()) enterPlace(ui.place!.town, false, false, way)
  else change(way)
} // 在一區裡就留在那一區

/* ---------- 選到的地方 ---------- */
export async function go(t: Row, now?: boolean) {
  roam()
  await nextTick()
  if (!land) return
  const w = land.clientWidth
  const h = open()[1]! // 底下那張換好了，才知道蓋住多少
  if (inside()) {
    const g = t as Home
    const k = Math.min(view.k, phone() ? 0.045 : 0.035)
    return fly({ k, x: g.x - (w * k) / 2, y: g.z - (h * k) / 2 })
  }
  const { c, bb, x } = t as Town
  if (!phone()) return fly(frame(ui.county.find((o) => o.c === c)!.b, 80, 1), now)
  const k = Math.min(3, Math.max(0.7, Math.max(bb.width, bb.height) / w / 0.3)) // 山上的大、市區的小，都看得出形狀
  fly({ k, x: x[0] - (w * k) / 2, y: x[1] - (h * k) / 2 }, now)
}
export function pick(t: Row | null) {
  const key = t ? keyOf(t) : ''
  if (!phone()) {
    state.sel = key
    if (inside()) nextTick(show)
  } else if (t) mark(state.sel || ui.where === 'list' ? 'replace' : 'push', 'map', key)
  else if (entry.sel) undo()
  else if (state.sel) mark('replace', 'map', '')
}
export function close() {
  const held = $('.card')?.contains(document.activeElement)
  const i = ui.rows.indexOf(sel()!)
  pick(null)
  if (held) nextTick(() => focus(document.querySelectorAll<HTMLElement>('.hits tbody button')[i] ?? '.hits button'))
}
export function step(d: number) {
  const l = queue()
  const to = l[l.indexOf(sel()!) + d]
  if (!to) return
  if (phone()) mark('replace', 'map', keyOf(to))
  else pick(to)
  go(to)
  nextTick(() => {
    const at = phone() ? '.spot' : '.card'
    const b = document.querySelectorAll<HTMLButtonElement>(`${at} .step`)[d < 0 ? 0 : 1]!
    focus(b.disabled ? `${at} h2` : b)
  })
}
// 從清單選了一所學校：學區整塊放進畫面。在地圖上點「小」「中」選的不動
export async function survey(k: Level, id: string) {
  const l = ui.scene!.list.filter((g) => g.district?.[k]?.at.includes(id))
  if (!l.length) return
  roam()
  await nextTick()
  const [x, z] = [l.map((g) => g.x), l.map((g) => g.z)]
  fly(frame([Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)], 40, 0.02))
}
// 點開國道的一段、一個都更案；手機換掉底下那張，電腦在「附近」底下。null 是收起來
export function ride(o: Road | Renewal | null) {
  if (o && phone() && state.sel) pick(null)
  if (o) {
    if (phone()) {
      state.block.group = 'near'
      state.tile = 'r' in o ? 'jam' : 'renew'
    } else state.tile = 'near'
  }
  const was = ui.road
  ui.road = o
  slide()
  nextTick(show)
  focus(o ? '.road b' : was && 'r' in was ? '[name=e-jam]:checked' : phone() ? '#t-renew' : '#a-renew')
}
// 清掉：這一頁的條件全部回到不限
export function clear() {
  state.tile = state.block.group = ''
  restart([from()])
  Object.assign(state.block, { inner: false, type: '', lone: false, org: '', zoning: '', crowd: false, kind: 0, beds: '', span: 3, reg: false, jam: '', district: { el: '', jr: '' } })
  update()
}

/* ---------- 開始 ---------- */
// 地圖那一頁掛上去以後叫一次，回傳的那個在離開時叫。條件先畫出來，數字到了再畫地圖與清單；手機重新整理的時候，剛才打開的地方和那一頁還在
export function begin(root: HTMLElement, r: Router, base: string) {
  const stop = new AbortController()
  const { signal } = stop
  const wide = matchMedia('(min-width: 900px) and (min-height: 480px)') // 跟 estate.css 的斷點一樣
  router = r
  entry = saved()
  ui.base = base
  ui.phone = !wide.matches
  let popped = false
  // failed：剛按進一區、網址還在寫就按上一頁，被取消的是前面那次換頁，不是上一頁
  const off = [
    r.options.history.listen(() => {
      popped = true
    }),
    r.afterEach((to, _, failed) => {
      if (!popped || failed) return
      popped = false
      if (to.meta.key === PAGE) returned()
    }),
    start(root)
  ]
  recall(signal)
  if (!phone()) state.tile = state.block.group = '' // 電腦打開的條件是浮在地圖上的，重新整理就收起來
  // 從名單那一頁點過來的，是在看哪一種旅客
  const { from: who } = r.currentRoute.value.query
  if (typeof who === 'string' && !own()) {
    comeFrom(who)
    on().seen ??= loose(conds().seen!)
    if (phone()) {
      state.block.group = 'near'
      state.tile = 'seen'
    }
  }
  // 直接打開某一區的網址：那一區的檔跟總表一起讀，到齊之前先不畫，才不會閃一下「選哪一區」
  const stocked = openShelf()
  const direct = /^[a-z-]+\/[a-z-]+$/.test(slug())
  ui.arriving = direct
  if (direct) ahead = fileAt(slug(), stocked)
  screen()
  ui.ready = true
  wide.addEventListener(
    'change',
    async () => {
      ui.phone = !wide.matches
      state.tile = state.block.group = ''
      screen()
      update()
      await nextTick()
      home(true)
    },
    { signal }
  )
  addEventListener(
    'pointerdown',
    (e) => {
      if (!phone() && state.tile && !(e.target as Element).closest('.drop, .tiles')) shut()
    },
    { signal }
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return
      if (state.tile && !phone()) shut()
      else if (ui.where !== 'map') undo()
      else if (state.sel) close()
    },
    { signal }
  )
  Promise.all([get('/towns.json'), own() ? [] : get('/dots.json'), stocked]).then(
    ([d, p]) => {
      if (!signal.aborted) return arrive(d, p)
    },
    () => {
      ui.arriving = false
      ui.failed = true
    }
  )
  return () => {
    stop.abort()
    for (const f of off) f()
    turn++
    Object.assign(ui, {
      ready: false,
      towns: [],
      place: null,
      sides: [],
      scene: null,
      city: null,
      hits: [],
      rows: [],
      glow: [],
      coming: null,
      arriving: false,
      where: 'map',
      tall: false
    })
    state.sel = ''
    packs.clear()
  }
}
interface Table {
  towns: Town[]
  county: typeof ui.county
  l: Limits
  base: string[]
  lease?: [string, string]
}
async function arrive(d: Table, dots: number[][]) {
  Object.assign(ui, {
    towns: d.towns,
    county: d.county,
    ends: d.l,
    dots,
    term: d.lease ? d.lease.map((m) => `${m.slice(0, 4)} 年 ${+m.slice(5)} 月`).join('～') : ''
  })
  sweep().catch(() => {})
  stage(d.base)
  update()
  await nextTick()
  home(true)
  const { at, sel: key } = entry
  const t = here()
  const layer = () => (at === 'area' && !state.sel ? 'map' : at)
  const chosen = () => {
    state.sel = key
    if (!sel()) state.sel = ''
    screen(layer())
  }
  if (t) {
    if (await enterPlace(t, false)) {
      if (phone() && (key || at !== 'map')) {
        chosen()
        refocus()
        update()
        if (state.sel) go(sel()!)
      }
      ui.arriving = false
      return
    }
    // 那一區讀不到就停在選區
    ui.arriving = false
    state.sel = t.c + t.t
    rewrite('replace', 'map', phone() ? state.sel : '')
    screen()
    update()
    return go(t)
  }
  ui.arriving = false
  if (location.hash === '#credits') return about('credits') // 別頁的頁尾連過來看資料來源
  if (phone()) {
    chosen()
    if (state.sel) go(sel()!)
  }
}
