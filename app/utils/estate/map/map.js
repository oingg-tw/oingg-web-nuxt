// 安盈選家、安盈收租、安盈轉租的地圖：畫在 <svg> 和 <canvas> 上，自己管位置、放大縮小和手指，不經過 Vue（使用者 2026-12-31：「唯一例外的只有地圖邏輯」）。
// 選了什麼條件、讀進來的資料在 ways.ts 的 state 和 store.ts 的 ui；要告訴畫面的（放大到哪裡、合成圈了沒有）也寫進 ui，元件跟著變
// start：地圖那幾塊掛上去以後叫一次，回傳的那個在離開時叫；stage：總表到了，把鄉鎮市區放上去。伺服器也會讀這個檔，所以讀進來的時候不能碰 document
import { CUT, LAYERS, attending, conds, idOf, leasing, pct, zoned } from '../homes.ts'
import { area, compose, file, prefetch, recount, relook, unpack } from '../cities.ts'
import { light } from '../found.ts'
import { enterPlace, follow, go, leavePlace, pick, ride } from '../go.ts'
import {
  $,
  abroad,
  areas,
  big,
  blank,
  counted,
  free,
  fresh,
  gaze,
  get,
  inside,
  isle,
  jam,
  mapped,
  own,
  phone,
  picky,
  quiet,
  raw,
  painted,
  risks,
  seeing,
  sel,
  shownLayers,
  ui,
  unit,
  used
} from '../store.ts'
import { attend } from '../tiles.ts'
import { FAR, int, islands, on, renting, state } from '../ways.ts'
import { lead } from '../why.ts'
import {
  NETS,
  TINY,
  bunches,
  dim,
  isDark,
  jamAt,
  jams,
  join,
  nets,
  once,
  patch,
  pins,
  prepareRisk,
  reach,
  scatter,
  setJams,
  setNet,
  shires,
  streets,
  strewn,
  tags,
  veils
} from './draw.js'
export let land // 地圖那一塊 <svg>，別的檔要量它多大
let names
let canvas
let ink
let sheets = []
let still = { matches: false } // sheets：街道的底圖，兩張輪流，第一張是最新的、蓋在上面；still：要不要少一點動態
export let view = { x: 0, y: 0, k: 1 }
let isHome = true
let afar = false
let base = 1
let groups = []
let flight = 0 // 左上角的座標、一像素是幾單位；是不是正在看整個台灣（走進一區是整區，afar 是整個城市）、看整個台灣時的一像素；縣市（新竹縣市、嘉義縣市各合成一塊）；flight：正在飛過去
const TAIWAN = [20, 60, 2790, 3930]
const extent = () => (ui.city ? ui.city.box : ui.place.box)
const full = () => (inside() ? (afar ? extent() : ui.place.box) : TAIWAN)
const SPOT = { 馬祖: [900, 60], 金門: [330, 700], 台北: [2270, 330], 新北: [2560, 620], 基隆: [2560, 250], 新竹: [1800, 760], 桃園: [1840, 520] } // 名字擺哪裡，沒有列的擺正中間
const svg = (n, a = {}) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', n)
  for (const k in a) e.setAttribute(k, a[k])
  return e
}
const short = (c) => (c === '連江縣' ? '馬祖' : c.replace(/[縣市]$/, ''))
function draw() {
  const g = svg('g')
  for (const { c, b } of ui.county) {
    const s = short(c)
    const o = groups.find((x) => x.s === s)
    const a = o?.b ?? b
    const u = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]
    if (o) o.b = u
    else groups.push({ s, b: u, n: 0 })
  }
  for (const o of groups) o.x = SPOT[o.s] ?? [(o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2]
  for (const t of ui.towns) {
    t.el = svg('path', { d: t.d, class: 't' })
    t.el.t = t
    t.zone = groups.find((o) => o.s === short(t.c))
    g.append(t.el)
  }
  $('.sel', land).before(g, svg('path', { d: ui.county.map((c) => c.d).join(''), class: 'county' }))
  for (const t of ui.towns) t.bb = t.el.getBBox()
}
const near = () => view.k < (phone() ? base * 0.62 : 3.2) // 放大到分得出鄉鎮市區
const MID = 1.9 // 再縮小，一半以上的鄉鎮市區就寫不下筆數了，改寫每個縣市共幾筆
// 手機底下那條蓋住地圖多高（橫放時在旁邊，沒有蓋住）
const cover = () => {
  if (!phone()) return 0
  const e = [...land.closest('.body').querySelectorAll('.spot, .tune')].find((e) => !e.hidden)
  return e && e.offsetLeft < land.clientWidth - 1 ? Math.max(0, land.clientHeight - e.offsetTop) : 0
}
// 一張地圖有四層：鄉鎮市區的色塊、街道、點和牌子、地名。moving 是手指、滾輪還在動，或正在飛過去：每一格都畫，但街道只搬動畫好的那張圖，牌子隔一會兒才重挑放得下的，不然舊手機跟不上
const FADE = 200
const ratio = () => Math.min(devicePixelRatio || 1, 2)
const appear = (e) => {
  if (!still.matches) e.animate({ opacity: [0, 1] }, FADE)
}
const vanish = (e, then) => {
  const gone = () => {
    e.remove()
    then()
  }
  if (still.matches) gone()
  else e.animate({ opacity: 0 }, { duration: FADE, fill: 'forwards' }).onfinish = gone
}
let field = { w: 0, h: 0 }
let settle = 0
let center = null // center：停下來時畫面正中間是哪一區
export const middle = () => center
export function show(moving) {
  if (!land || held) return
  const { clientWidth: w, clientHeight: h } = land
  if (!w || !ui.towns.length) return
  const low = h - cover()
  const seep = blend()
  const mid = moving ? center : facing(null) || null // 先量完再改畫面，不然瀏覽器要重排好幾次
  cancelAnimationFrame(waiting)
  waiting = 0
  dirty = false
  clearTimeout(settle)
  if (moving && !flight) settle = setTimeout(show, 90)
  field = { w, h }
  land.setAttribute('viewBox', `${view.x} ${view.y} ${w * view.k} ${h * view.k}`)
  $('#hatch', land).setAttribute('patternTransform', `scale(${view.k}) rotate(45)`)
  ui.far = !near()
  ui.away = !isHome && !inside()
  if (inside() && !moving) {
    clearTimeout(behind)
    behind = setTimeout(backdrop, 40)
    flank()
    recount()
  }
  const v = ease(seep)
  ui.seep = v > 0
  for (const e of veiled) e.style.setProperty('--veil', v)
  if (v && (!moving || (!flight && bare()))) {
    if (!inside()) backdrop()
    pave()
  }
  for (const { c, v } of sheets)
    if (v) c.style.transform = `translate(${(v.x - view.x) / view.k}px, ${(v.y - view.y) / view.k}px) scale(${v.k / view.k})`
  center = mid
  if (!moving || (!flight && stale())) choose(low)
  label(low, moving)
  stamp()
}
// 一格最多畫一次，兩指放大時一格會來好幾個事件；dirty 是位置變了，沒有變的只是有東西還在淡入淡出
let waiting = 0
let dirty = false
let held = false // held：位置還沒擺好，先不畫，不然大的一區要白畫一次
const tick = () => {
  waiting = 0
  if (dirty) show(true)
  else stamp()
}
const redraw = () => {
  dirty = true
  waiting ||= requestAnimationFrame(tick)
}
let jamming = false
function openJams() {
  if (!jam() || jamming) return
  jamming = true
  get('/freeway.json')
    .then(
      (o) => {
        setJams(o)
        ui.jamsLost = false
      },
      () => {
        jamming = false
        ui.jamsLost = true
      }
    )
    .then(() => show())
}
const FAINT = 0.16
const inSight = (p, v = view) => p.box[0] < v.x + field.w * v.k && p.box[1] < v.y + field.h * v.k && p.box[2] > v.x && p.box[3] > v.y // FAINT：整個城市都在圖上時，比這個遠就只畫圈圈，走得到的範圍不塗
// 街道：換了位置就畫在另一張上，蓋著舊的淡入；位置沒變（調條件）就畫在同一張
const fits = (c, w, h) => {
  const a = Math.round(w * ratio())
  const b = Math.round(h * ratio())
  if (c.width !== a || c.height !== b) {
    c.width = a
    c.height = b
  }
}
export const wipe = () => {
  for (const s of sheets) {
    s.v = s.key = null
    s.c.width = 0
  }
} // 金門、馬祖的位置跟別的地方不一樣，上次的不能透出來
const PAD = 96
const bare = () => {
  const { v, c } = sheets[0]
  const { w, h } = field
  if (!v) return true
  const x = (v.x - view.x) / view.k
  const y = (v.y - view.y) / view.k
  const f = v.k / view.k / ratio()
  return Math.max(x, y, w - x - c.width * f, h - y - c.height * f) > -24
} // PAD：街道比畫面多畫一圈，拖的時候邊上才不會空空的。快要用完了，不等停下來就補一次
let veiled = []
let shade = 0
let eased = 0 // 街道現在透出來多少。正中間換成另一區，該透多少會跳，最快 0.4 秒從沒有到全部，掉一格也不會看到顏色跳
const ease = (to) => {
  const now = performance.now()
  const step = Math.min(32, now - eased) / 400
  eased = now
  shade = still.matches || inside() || Math.abs(to - shade) <= step ? to : shade + Math.sign(to - shade) * step
  if (shade !== to) redraw()
  return shade
}
let fading = 0
let later = 0 // fading：最上面那張街道淡入到什麼時候
const BARE = once(() => join([]))
const blend = () => (inside() ? 1 : Math.min(1, Math.max(0, 1 - Math.log2(view.k / gate(facing(null)))))) // 還在選區、快要換成街道：色塊照比例慢慢退掉、街道慢慢出來，換過去的時候才不會整張跳掉（使用者 2026-12-30：「放大到區域租金時，視覺有明顯段差」）
// 沒讀進來的區也看得到街道，壓暗而已：10 公里一格，附近的才讀；拉遠了格子太多，換成全台的大路和河。先畫成一張比畫面大一圈的底圖（haze），滑的時候只搬動它，停下來才重畫，舊手機才跟得上
const rims = new Map()
const ROOM = 0.3
let grid = new Set()
let shore
let haze = { n: 0 }
let tiles = { n: 0, l: [] }
let behind = 0 // tiles：租金地圖的街道，不壓暗，跟著每一次停下來重畫
const coast = () =>
  (shore ??= new Path2D(
    ui.towns
      .filter((t) => !isle(t))
      .map((t) => t.d)
      .join('')
  )) // 全台的海岸線和每一區的界線
const rim = (k) => {
  rims.set(k, null)
  return get(`/base/${k}.json`).then(
    (d) => rims.set(k, Object.assign(patch(d), { at: k === 'far' ? null : k.split('-').map(parseFloat) })),
    () => rims.delete(k) && null
  )
}
function backdrop(v = view) {
  if (inside() ? isle(ui.place.town) : !blend()) return // 金門、馬祖在選區的地圖上移過位置
  const { clientWidth: a, clientHeight: b } = land
  const loaded = inside() ? ui.scene.parts.map((p) => p.town) : []
  const at = [0.01, 0.2, 0.4, 0.6, 0.8, 0.99]
  const lets = renting()
  const room = lets ? 0.1 : ROOM
  if (!lets && at.every((i) => at.every((j) => loaded.some((t) => pen().isPointInPath(shape(t), v.x + a * v.k * i, v.y + b * v.k * j, 'evenodd')))))
    return // 整個畫面都在讀進來的區裡
  const k = v.k
  const p = PAD * k
  const x = v.x - a * k * room - p
  const y = v.y - b * k * room - p
  const w = Math.round(a * (1 + room * 2) + PAD * 2)
  const h = Math.round(b * (1 + room * 2) + PAD * 2)
  let want = []
  for (let i = Math.floor(x / 100); i * 100 < x + w * k; i++)
    for (let j = Math.floor(y / 100); j * 100 < y + h * k; j++) if (grid.has(`${i}-${j}`)) want.push(`${i}-${j}`)
  const soon = want.length > 12 ? ['far'] : []
  if (want.length > 30 || !inside()) want = ['far']
  else if (k < 0.11) want = want.flatMap((k) => [k, k + 's'])
  const miss = [...new Set([...want, ...soon])].filter((k) => !rims.has(k))
  const wait = miss.map(rim)
  if (rims.size > 90) for (const k of rims.keys()) if (k !== 'far' && !want.includes(k)) rims.delete(k)
  // 一起到了才重畫，不要一格一格跳出來；讀不到的先不畫，下次移動再試
  if (wait.length)
    Promise.all(wait).then((l) => {
      if (l.some(Boolean) && !fingers.size && !flight) backdrop()
    })
  let got = want.filter((k) => rims.get(k))
  if (got.length < want.length && rims.get('far')) got = ['far', ...got]
  if (lets) {
    if (tiles.key === `${got}` || !got.length) return
    tiles = { key: `${got}`, n: tiles.n + 1, l: got.map((k) => rims.get(k)) }
    return show()
  }
  const key = [got, isDark(), ratio()].join()
  if (
    haze.key === key &&
    haze.k === k &&
    v.x - p >= haze.x &&
    v.y - p >= haze.y &&
    v.x + a * k + p <= haze.x + haze.w * k &&
    v.y + b * k + p <= haze.y + haze.h * k
  )
    return
  haze = { n: haze.n + 1, c: haze.c ?? document.createElement('canvas'), key, x, y, k, w, h }
  dim(
    haze,
    ratio(),
    coast(),
    got.map((k) => rims.get(k))
  )
  show()
}
function pave(v = view) {
  v = { k: v.k, x: v.x - PAD * v.k, y: v.y - PAD * v.k }
  const w = land.clientWidth + PAD * 2
  const h = land.clientHeight + PAD * 2
  const there = inside()
  const p = there ? ui.scene : BARE()
  const old = sheets[0]
  const turn = old.v && (old.v.k !== v.k || old.v.x !== v.x || old.v.y !== v.y || old.p !== p)
  const s = turn ? sheets[1] : old
  const shown = there ? shownLayers() : []
  const set = ui.city && v.k > FAINT ? [] : shown.filter((k) => k in LAYERS && used(k))
  const risk = there ? painted() : []
  const left = fading - performance.now()
  // 上一張還在淡入，就等它淡完。這時候換，會擦掉底下還看得到的那一張，整張街道閃一下（使用者 2026-12-30：「手機版拖曳地圖時會閃動」）
  if (turn && left > 0) {
    clearTimeout(later)
    later = setTimeout(() => (fingers.size || flight ? redraw() : show()), left + 10)
    return
  }
  // 走得到的範圍，設了條件才讀；讀不到就不塗，亮起來的社區還是對的
  for (const q of p.parts)
    if (inSight(q, v))
      for (const k of set)
        if (!FAR.has(k))
          for (const [f, o] of reach(q, k))
            if (!o.asked) {
              o.asked = true
              raw(`/walk/${q.town.s[0].replace('/', '-')}-${f}.bin`).then(
                (b) => {
                  if (b.length !== o.box[2] * o.box[3]) return /* 下載的城市是舊的一期，格子對不上 */
                  o.bytes = b
                  if (inside() && ui.scene.parts.includes(q)) show()
                },
                () => {}
              )
            }
  // 跟畫好的一樣（拉總價、點了一個社區）就不重畫
  const key = JSON.stringify([
    v,
    w,
    h,
    ratio(),
    isDark(),
    shown,
    set.map((k) => [on()[k], attending(k), !FAR.has(k) && p.parts.map((q) => reach(q, k).filter(([, o]) => o.bytes).length)]),
    risk,
    p.parts.map((q) => !!q.hazard?.at),
    state.block.land,
    haze.n,
    tiles.n,
    Object.keys(NETS).map((k) => !!nets[k])
  ])
  if (!turn && s.key === key) return
  s.c.style.width = `${w}px`
  s.c.style.height = `${h}px`
  fits(s.c, w, h)
  streets(s.ink, p, v, w, h, ratio(), {
    shown,
    set,
    risk,
    ...(there && isle(ui.place.town) ? {} : renting() ? { tiles, coast: coast() } : { back: haze })
  })
  s.v = { ...v }
  s.p = p
  s.key = key
  if (turn) {
    sheets.reverse()
    s.c.parentNode.append(s.c)
    if (old.v.k !== v.k || old.p !== p) {
      appear(s.c)
      fading = still.matches ? 0 : performance.now() + FADE
    }
  } // 只是滑動，重疊的地方一模一樣，直接換
}
// 點和牌子：挑一次哪些放得下。跟上一次一樣的留著，新的淡入，不要的淡出；位置沒變的（調條件、點了一個社區）直接換
let marks = []
let picked = null
let covered = new Set()
const stale = () => {
  const p = picked
  return (
    !p ||
    p.near !== near() ||
    (performance.now() - p.t > 100 && (view.k > p.k * 1.12 || view.k < p.k / 1.25 || Math.hypot(view.x - p.x, view.y - p.y) / view.k > 80))
  )
}
function choose(low) {
  const { w, h } = field
  const now = performance.now()
  const p = inside() && ui.scene
  const same = still.matches || (picked && picked.p === p && picked.k === view.k && picked.x === view.x && picked.y === view.y)
  covered = new Set()
  let list
  const words = () =>
    planned('in')
      .filter((a) => view.k <= a.k && seat(a))
      .map((a) => {
        const [x, y] = seat(a)
        return [(x - view.x) / view.k, (y - view.y) / view.k, a.w + 2, 8]
      })
      .filter(([x, y]) => x > -40 && y > -20 && x < w + 40 && y < h + 20)
  if (p) {
    const o = pins(ink, p, view, w, h, {
      shown: shownLayers(),
      sel: state.sel,
      hits: ui.glow,
      risk: risks(),
      names: words,
      quiet: quiet(),
      jam: jam(),
      low,
      held: [
        ...words() /* 路名、站名讓開區名 */,
        ...(phone()
          ? [
              [52, 34, 54, 30],
              [w / 2, low + 20, w / 2, 32]
            ]
          : [[w - 34, h - 78, 30, 74]])
      ]
    })
    list = o.list
    ui.many = o.many
  } else {
    list = points(low)
    ui.many = false
  }
  const old = new Map(marks.filter((m) => !m.gone).map((m) => [m.key, m]))
  for (const m of list) {
    m.born = old.get(m.key)?.born ?? (same ? 0 : now)
    old.delete(m.key)
  }
  marks = [
    ...marks.filter((m) => m.gone),
    ...(same
      ? []
      : [...old.values()].map((m) => {
          m.gone = now
          return m
        })),
    ...list
  ]
  picked = { ...view, p, near: near(), t: now }
}
function stamp() {
  const { w, h } = field
  const now = performance.now()
  const v = { ...view, w, h }
  const at = (x, y) => [(x - v.x) / v.k, (y - v.y) / v.k]
  let more = false
  fits(canvas, w, h)
  ink.setTransform(ratio(), 0, 0, ratio(), 0, 0)
  ink.globalAlpha = 1
  ink.clearRect(0, 0, w, h)
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  marks = marks.filter((m) => !m.gone || now - m.gone < FADE)
  for (const m of marks) {
    const a = Math.min(1, (now - m.born) / FADE) * (m.gone ? 1 - (now - m.gone) / FADE : 1)
    if (a < 1) more = true
    if (a <= 0) continue
    ink.globalAlpha = a
    m.draw(ink, at, v, a)
  }
  if (more && !flight) waiting ||= requestAnimationFrame(tick)
}
// 地名：先寫縣市，放大到一個程度換成鄉鎮市區，底下一行是符合的成交有幾筆（放 Airbnb 的還沒拉房子的條件時，鄉鎮市區寫租金或民宿的數字）；走進一區，寫隔壁叫什麼，縮小時補上隔壁的數字
// 縣市和鄉鎮市區中間還有一段（mid）：鄉鎮市區只剩名字放得下，筆數寫在縣市底下
// 放大到多少才放得下（k）、放得下底下那一行（m）先一次算好：排前面的先放，放大縮小時只看比例，不會一格出來、一格不見。條件變了（update）才重算
let plans = {}
let boards = [] // boards：寫在地圖上的字，最後一塊是現在的（縣市，或鄉鎮市區），前面的正在淡出
// 比例比 clash 大，兩塊字就疊到；u 是連底下那一行一起算的寬
const clash = (a, b, w, h) => Math.max(Math.abs(a.x[0] - b.x[0]) / w, Math.abs(a.x[1] - b.x[1]) / h)
const planned = (kind) => (plans[kind] ??= plan(kind))
function plan(kind) {
  const size = kind === 'far' ? 12 : 13
  const wide = (s) => ([...s].reduce((n, c) => n + (c > '\u2000' ? 1 : 0.58), 0) * size) / 2
  const low = size * 0.7
  const two = size * 1.15
  const zones = (f, cls) =>
    [...groups]
      .sort((a, b) => (b.n ?? 0) - (a.n ?? 0))
      .map((o) => {
        const { s, x, n } = o
        const t = blank() || !n ? null : counted() ? `${big(n)}${unit()}` : phone() ? int(n) : null
        const w = Math.max(wide(s), wide(t ?? '')) * f
        return { o, s, x, n: t, w, u: w, h: (t ? two : low) * f, cls: `${cls}${n === 0 && !blank() ? ' zero' : ''}` }
      })
  const list =
    kind === 'far'
      ? zones(1, '')
      : kind === 'mid'
        ? [
            ...zones(1.15, 'zone'),
            ...[...ui.towns]
              .sort((a, b) => b.hit - a.hit || b.n - a.n)
              .map((t) => ({ o: t, s: t.t, x: t.x, w: wide(t.t), h: low, cls: t.hit && !t.tone ? 'hit' : 'dim' }))
          ]
        : kind === 'in'
          ? ui.towns
              .map((t) => {
                const w = wide(t.t)
                return { o: t, s: t.t, x: t.x, n: null, w, u: w, h: low, cls: '' }
              })
              .sort((a, b) => (b.o === ui.place.town) - (a.o === ui.place.town))
          : [...ui.towns]
              .sort((a, b) => b.hit - a.hit || b.n - a.n)
              .map((t) => {
                const n = blank() ? null : tells(t)
                const w = wide(t.t)
                const u = n ? wide(n) : 0
                return {
                  o: t,
                  s: t.t,
                  x: t.x,
                  n,
                  w,
                  h: low,
                  cls: t.hit && !t.tone ? 'hit' : '',
                  u: Math.max(w, u),
                  most: n ? Math.min((t.bb.width * 0.47) / u, t.bb.height / size / 2.5) : 0
                }
              })
  // 先寫齊名字，還放得下才寫底下那一行。c 是只讓開名字的話寫得到多小，正中間那一區用
  list.forEach((a, i) => {
    a.two = two
    a.k = Infinity
    for (let j = 0; j < i; j++) {
      const b = list[j]
      const k = clash(a, b, a.w + b.w, a.h + b.h)
      if (k < b.k && k < a.k) a.k = k
    }
  })
  list.forEach((a, i) => {
    a.m = a.c = a.n ? a.k : 0
    if (!a.n || a.most === undefined) return
    for (const b of list) {
      if (b === a) continue
      const k = clash(a, b, a.u + b.w, two + b.h)
      if (k < b.k && k < a.c) a.c = k
    }
    a.m = Math.min(a.c, a.most)
    for (let j = 0; j < i; j++) {
      const b = list[j]
      const k = clash(a, b, a.u + b.u, two + two)
      if (k < b.m && k < a.m) a.m = k
    }
  })
  return list
}
// 區名被圈蓋住的，挪到那一區裡最近的空位；圈重分、字換過才重找。沒有空位就不寫，正在看的那一區（must）挪到外面也要寫
const AROUND = [
  [0, 0],
  ...[14, 22, 30, 40, 52, 66].flatMap((r) => Array.from({ length: 12 }, (_, i) => [r * Math.cos((i * Math.PI) / 6), r * Math.sin((i * Math.PI) / 6)]))
]
let seats = new Map()
let seated = []
function seat(a, must = a.o === ui.place.town) {
  const list = plans.in
  if (seated[0] !== bunches || seated[1] !== list) {
    seats = new Map()
    seated = [bunches, list]
  }
  const had = seats.get(a.o)
  if (!bunches.length) return a.x
  if (had || (had === null && !must)) return had
  const k = 2 ** (Math.round(Math.log2(view.k) * 2) / 2 + 0.25)
  const [u, v] = a.x
  const h = a.n ? a.two : a.h
  const by = (x, y) => Math.abs(x - u) < 160 * k && Math.abs(y - v) < 160 * k // k：這次分的圈管到的範圍裡最擠的時候
  const rounds = bunches.filter((b) => b.r > 8 && by(b.x, b.z))
  const words = list.filter((b) => b !== a && k <= b.k && by(...b.x)).map((b) => [...(seats.get(b.o) ?? b.x), a.u + b.u, h + (b.n ? b.two : b.h)])
  const free = ([p, q], i) => {
    const x = u + p * k
    const y = v + q * k
    return (
      !rounds.some((b) => Math.hypot(Math.max(0, Math.abs(b.x - x) / k - a.u), Math.max(0, Math.abs(b.z - y) / k - h)) < b.r + 1) &&
      (!i || !words.some(([p, q, c, e]) => Math.abs(p - x) / k < c && Math.abs(q - y) / k < e))
    )
  }
  const at =
    AROUND.find((d, i) => free(d, i) && (!i || pen().isPointInPath(shape(a.o), u + d[0] * k, v + d[1] * k, 'evenodd'))) ??
    (must ? (AROUND.find(free) ?? AROUND[0]) : null)
  const found = at && (at[0] || at[1] ? [u + at[0] * k, v + at[1] * k] : a.x)
  seats.set(a.o, found)
  return found
}
function label(low, moving) {
  let room = moving ? 14 : Infinity // 還在動的時候一格最多多寫幾個：第一次寫的字要排版，舊手機一次排一百個會停一下
  const k = view.k
  const kind = inside() ? 'in' : !near() ? 'far' : k > MID && counted() && !blank() ? 'mid' : 'near'
  const set = kind === 'far' ? 'far' : 'near'
  const last = boards.at(-1)
  const fresh = last?.set !== set
  if (fresh) {
    const g = svg('g', { class: set })
    names.append(g)
    boards.push({ g, set, list: null, on: new Map(), off: new Set() })
    if (last) {
      appear(g)
      vanish(last.g, () => {
        boards = boards.filter((b) => b !== last)
      })
    }
  } // 縣市和鄉鎮市區整批淡入淡出
  const board = boards.at(-1)
  const { g, on, off } = board
  const list = planned(kind)
  if (board.list !== list) {
    const mine = new Set(list.map((t) => t.o))
    for (const [o, was] of on)
      if (!mine.has(o)) {
        on.delete(o)
        off.add(was)
        vanish(was.e, () => off.delete(was))
      }
    board.list = list
  } // mid 換到 near：縣市的字不在新的名單裡，要收掉，不然留在鄉鎮市區的字底下
  const M = center && (kind === 'near' || kind === 'in') && list.find((a) => a.o === center)
  const told = M?.n && k <= Math.max(M.m, M.c)
  for (const t of list) {
    // 正中間那一區的名字一定寫，底下那一行放得下就先給它，擠到的是旁邊的
    const main = t === M
    const full = main ? Infinity : M && k > M.k ? Math.min(t.k, clash(t, M, t.w + M.w, t.h + M.h)) : t.k
    const both = main ? (told ? Infinity : 0) : told && k > M.m ? Math.min(t.m, clash(t, M, t.u + M.u, t.two + M.two)) : t.m
    const spot = k > full || covered.has(t.o) ? null : kind === 'in' ? seat(t, main || t.o === ui.place.town) : t.x
    const [x, y] = spot ?? t.x
    let was = on.get(t.o)
    if (was && spot && (was.x[0] !== spot[0] || was.x[1] !== spot[1])) {
      on.delete(t.o)
      const old = was
      off.add(old)
      vanish(old.e, () => off.delete(old))
      was = null
    } // 換了位置的，舊的淡出、新的淡入
    if (!spot || x < view.x - t.w * k || y < view.y - t.h * k || x > view.x + (field.w + t.w) * k || y > view.y + (low + t.h) * k) {
      if (was) {
        on.delete(t.o)
        off.add(was)
        vanish(was.e, () => off.delete(was))
      }
      continue
    }
    const n = t.n && k <= both ? t.n : ''
    const sig = `${n} ${t.cls}`
    if (was?.sig === sig) continue
    if (!room--) {
      if (!flight) redraw()
      break
    }
    const e = was?.e ?? svg('g')
    const text = svg('text', { class: t.cls, dy: n ? '-.6em' : 0 })
    text.textContent = t.s
    if (n) {
      const b = svg('tspan', { x: 0, dy: '1.2em' })
      b.textContent = n
      text.append(b)
    }
    e.replaceChildren(text)
    if (!was) {
      g.append(e)
      if (!fresh) appear(e)
    } else if (!was.n !== !n && !still.matches) text.animate({ transform: [`translateY(${n ? 0.6 : -0.6}em)`, 'none'] }, FADE)
    on.set(t.o, { e, n, sig, x: spot })
  }
  for (const b of boards)
    for (const l of [b.on.values(), b.off])
      for (const { e, x } of l) e.setAttribute('transform', `translate(${(x[0] - view.x) / k} ${(x[1] - view.y) / k})`)
}
const tells = (t) => {
  const n = counted() && t.cnt ? `${big(t.cnt)}${unit()}` : null
  if (own() || picky()) return t.hit || free() ? n : null
  const c = conds()[areas()[0] ?? lead()]
  const v = c.get(t)
  return v === null ? n : `${c.cell(v)}${c.unit}`
}
// 看全台：打開的設施、災害、國道，和登記的民宿（一家一個點，亮起來的地方換成反白的點）。手機看全台時，滿街都是的不畫，點太小只會讓地圖變灰
function points(low) {
  const l = shownLayers().filter((k) => near() || !phone() || !TINY.has(k))
  const inn = l.includes('inn')
  return [...scatter({ shown: l, risk: painted(), jam: jam() }), ...(inn ? [homes()] : []), ...(seeing() ? spots(low) : [])]
}
// 打開才讀的：設施在哪裡、捷運和鐵路的線、災害的圖
export function openLayers() {
  for (const k of shownLayers())
    if (k in NETS && !(k in nets)) {
      nets[k] = null
      get(NETS[k]).then(
        (o) => {
          setNet(k, o)
          show()
        },
        () => {}
      )
    } else if (!inside() && !(k in NETS) && !/^(seen|inn)$/.test(k) && !(k in strewn)) {
      strewn[k] = null
      get(`/dots/${k}.json`).then(
        (l) => {
          strewn[k] = l
          show()
        },
        () => {
          delete strewn[k]
        }
      )
    }
  if (inside()) openRisk()
  else
    for (const k of painted()) {
      const f = `${k}-${isDark()}`
      if (veils[f]) continue
      const pic = (veils[f] = new Image())
      pic.onload = () => show()
      pic.onerror = () => {
        delete veils[f]
        ui.riskLost = true
      }
      pic.src = `${ui.base}/hazards/${f}.webp`
    }
  openJams()
}
// 外國客去過的景點。看全台先寫每個縣市有幾 % 的人去過，放大才是一個一個景點：去過的人多的先掛名字，擠不下的只留圈，放大就掛得上；地名讓開它。拉了走路幾分鐘，看全台就跟捷運一樣，寫各縣市有幾筆成交，景點只畫圈
function spots(low) {
  const { w, h } = field
  const font = getComputedStyle(document.body).fontFamily
  const boxes = [[w / 2, low + 60, w, 60]]
  const at = (x, y) => [(x - view.x) / view.k, (y - view.y) / view.k]
  if (!phone()) boxes.push([w - 34, h - 78, 30, 74])
  const free = (x, y, a, b) =>
    x - a > 2 && x + a < w - 2 && y - b > 2 && !boxes.some(([p, q, c, e]) => Math.abs(p - x) < a + c && Math.abs(q - y) < b + e)
  const under = (t) => {
    const [x, y] = at(...t.x)
    return boxes.some(([p, q, c, e]) => Math.abs(p - x) < c + t.w && Math.abs(q - y) < e + t.h)
  }
  if (!near() && gaze()) {
    const l = shires(
      ink,
      ui.county.map(({ c, b }) => [
        /新竹|嘉義/.test(c) ? c : short(c),
        ui.visitors.shires[c][state.block.land],
        (b[0] + b[2]) / 2,
        (b[1] + b[3]) / 2
      ]),
      at,
      boxes,
      free,
      font,
      isDark()
    )
    for (const t of planned('far')) if (under(t) || l.some((m) => short(m.c) === t.s)) covered.add(t.o)
    return l
  }
  const list = tags(
    ink,
    ui.visitors.list
      .filter((o) => o.x !== undefined && pct(o) >= (near() ? 1 : CUT))
      .map((o) => {
        const [f, x, y, u, v] = islands(ui.towns[o.t])
        return [o, (o.x - x) * f + u, (o.z - y) * f + v]
      })
      .filter(([, a, b]) => {
        const [x, y] = at(a, b)
        return x > -9 && y > -9 && x < w + 9 && y < low + 9
      })
      .sort((a, b) => pct(b[0]) - pct(a[0])),
    at,
    boxes,
    near() ? free : () => false,
    font,
    isDark()
  )
  if (near()) for (const t of planned('near')) if (under(t)) covered.add(t.o)
  return list
}
function homes() {
  const css = getComputedStyle(document.documentElement)
  const ways = [false, true].map((hit) => [hit, css.getPropertyValue(hit ? '--on-accent' : '--fg3'), hit ? 0.85 : 0.55])
  return {
    key: 'homes',
    draw(ink, at, v, a) {
      const dot = Math.min(3, Math.max(0.9, 2.4 / Math.sqrt(v.k)))
      for (const [hit, color, alpha] of ways) {
        ink.beginPath()
        ink.fillStyle = color
        ink.globalAlpha = a * alpha
        ui.towns.forEach((t, i) => {
          if (t.hit !== hit) return
          const d = ui.dots[i]
          for (let j = 0; j < d.length; j += 2) {
            const x = (d[j] - v.x) / v.k
            const y = (d[j + 1] - v.y) / v.k
            if (x < -4 || y < -4 || x > v.w + 4 || y > v.h + 4) continue
            ink.moveTo(x + dot, y)
            ink.arc(x, y, dot, 0, 7)
          }
        })
        ink.fill()
      }
    }
  }
}
// 把一塊範圍放進看得到的地方
export function frame([x1, y1, x2, y2], pad = 12, min = 0, max = Infinity) {
  const w = land.clientWidth
  const top = inside() && phone() ? 52 : 0
  const foot = phone() ? 20 : 0
  const h = land.clientHeight - cover() - top - foot
  const k = Math.min(max, Math.max(min, (x2 - x1) / (w - pad * 2), (y2 - y1) / (h - pad * 2)))
  return { k, x: (x1 + x2) / 2 - (w * k) / 2, y: (y1 + y2) / 2 - (h * k) / 2 - top * k }
}
// 飛過去，使用者設定減少動態就直接到。每一格放大的倍數一樣；走進一區的，街道先照到了的位置畫好，跟著一起放大
export function fly(to, now = still.matches) {
  cancelAnimationFrame(flight)
  flight = 0
  aim = null
  if (now) {
    view = to
    return show()
  }
  if (inside()) {
    backdrop(to)
    pave(to)
  }
  const from = view
  const r = to.k / from.k
  const long = Math.min(480, 220 + 80 * Math.abs(Math.log2(r)))
  const start = performance.now()
  // 第一格的時間可能比 start 早，不能是負的
  const step = (t) => {
    const p = Math.min(1, Math.max(0, t - start) / long)
    const s = p * p * (3 - 2 * p)
    const e = Math.abs(r - 1) < 0.01 ? s : (r ** s - 1) / (r - 1)
    if (p === 1) {
      flight = 0
      view = to
      return show()
    }
    view = { k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }
    flight = requestAnimationFrame(step)
    show(true)
  }
  flight = requestAnimationFrame(step)
}
export function home(now) {
  if (!land.clientHeight) return
  const to = frame(full())
  isHome = true
  if (!inside()) base = to.k
  fly(to, now)
}
// 沒有給位置（按鈕）就以畫面中間為準；給了的（滾輪、兩指），放大後就看那裡是哪一區
function zoom(f, cx, cy) {
  isHome = false
  cancelAnimationFrame(flight)
  flight = 0
  eye = cx === undefined ? null : [cx, cy]
  const [x, y] = eye ?? [land.clientWidth / 2, land.clientHeight / 2]
  const k = Math.min(inside() && isle(ui.place.town) ? frame(extent()).k * 1.3 : Math.max(9, base), Math.max(inside() ? 0.012 : 0.02, view.k / f))
  view = { k, x: view.x + x * (view.k - k), y: view.y + y * (view.k - k) }
  if (inside() && f < 1 && live() && !isle(ui.place.town) && k > widest() && k > gate(facing(null))) return leavePlace(true, true)
  redraw()
  if (f > 1) {
    soon()
    approach()
  }
}
// 滾輪、按鈕一下是一大步，分成好幾格走完；還沒走完又來一下，就接著往前
let aim = null
export function glide(f, ...at) {
  if (still.matches) return zoom(f, ...at)
  const now = performance.now()
  if (!aim) requestAnimationFrame(chase)
  aim = { k: (aim?.k ?? view.k) / f, t: aim?.t ?? now, at }
}
function chase(t) {
  if (!aim) return
  const was = view.k
  const left = Math.log(was / aim.k)
  const near = Math.abs(left) < 0.01
  const f = Math.exp(near ? left : left * (1 - Math.exp(-Math.max(1, t - aim.t) / 70)))
  aim.t = t
  zoom(f, ...aim.at)
  if (near || view.k === was) aim = null
  if (aim) requestAnimationFrame(chase)
}

/* 看得到的隔壁區也讀進來，用同一套條件一起亮：路的兩邊常常是兩區，縮小以後畫面上有好幾區。只亮幾區的話，中間那一區會暗掉（使用者 2026-12-29：中正、板橋、三重都看得到，萬華暗掉） */
let looked = '' // 上一次是照哪個畫面找的
export const packs = new Map()
const street = () => view.k < fit(ui.place.town) * 0.85
// 看得到的每一區都讀，最多 30 區：離中間最近的 4 區先亮，其他的一起到。滑出去的留著，超過 40 區才丟；下載了整個城市的，同一個城市的都在
const visible = (t) => {
  const [w, h] = open()
  const b = t.bb
  const x = Math.max(b.x, view.x)
  const y = Math.max(b.y, view.y)
  const r = Math.min(b.x + b.width, view.x + w * view.k)
  const l = Math.min(b.y + b.height, view.y + h * view.k)
  const at = [0.5, 0.1, 0.3, 0.7, 0.9]
  return x < r && y < l && at.some((i) => at.some((j) => pen().isPointInPath(shape(t), x + (r - x) * i, y + (l - y) * j, 'evenodd')))
}
async function flank() {
  const key = [state.from, ui.place.i, view.k, view.x, view.y].join()
  if (key === looked) return
  looked = key
  if (isle(ui.place.town)) return
  openRisk() // 災害的檔，滑到了才讀
  const want = nearest(ui.towns.filter((t) => t !== ui.place.town && !isle(t) && mapped(t) && visible(t))).slice(0, 30)
  const left = want.filter((t) => !ui.sides.some((p) => p.town === t))
  for (const t of left)
    if (!packs.has(t))
      packs.set(
        t,
        file(t).then((d) => unpack(d, t))
      )
  for (const some of [left.slice(0, 4), left.slice(4)]) {
    if (!some.length) continue
    const got = (await Promise.allSettled(some.map((t) => packs.get(t)))).map((r) => r.value)
    some.forEach((t, i) => {
      if (!got[i]) packs.delete(t)
    }) // 讀不到的照舊壓淡，下次移動再試
    if (!inside() || key !== looked) return // 等的時候又滑走了：讀好的留在 packs，那一次會再找一遍
    some.forEach((t) => packs.delete(t))
    const now = got.filter((p) => p && p.town !== ui.place.town)
    const rest = ui.sides.filter((p) => !now.some((q) => q.town === p.town))
    const mine = rest.filter((p) => p.town.c === ui.city?.c)
    compose([...mine, ...[...now, ...rest.filter((p) => !mine.includes(p))].slice(0, 40)])
    if (ui.visitors && abroad()) relook()
    light()
    recount()
    openRisk()
    show()
  }
  if (leasing()) level()
}

/* 放大到一區差不多佔滿畫面，就換成那一區的社區；滑到隔壁換隔壁的，縮小退回選區。金門、馬祖在選區的地圖上移過位置，只能用按的走進去 */
let eye = null
let resting = 0 // eye：滾輪或手指對著哪裡，沒有就是看得到的正中間
const pen = once(() => document.createElement('canvas').getContext('2d'))
const shape = (t) => (t.shape ??= new Path2D(t.d))
const under = (x, y, t) => pen().isPointInPath(shape(t), view.x + x * view.k, view.y + y * view.k, 'evenodd')
export const open = () => [land.clientWidth, land.clientHeight - cover()] // 沒有被底下那張蓋住的
const fit = (t) => Math.max(t.bb.width / (Math.max(320, land.clientWidth) - 24), t.bb.height / (land.clientHeight - cover() - 76)) // 那一區剛好放得進去的比例
export const lies = (a, b) =>
  ui.towns.find(
    (t) =>
      a >= t.bb.x &&
      b >= t.bb.y &&
      a <= t.bb.x + t.bb.width &&
      b <= t.bb.y + t.bb.height &&
      !isle(t) &&
      pen().isPointInPath(shape(t), a, b, 'evenodd')
  ) // 地圖上的一點在哪一區
export const facing = (at = eye) => {
  const [w, h] = open()
  const [x, y] = at ?? [w / 2, h / 2]
  return lies(view.x + x * view.k, view.y + y * view.k)
}
const soon = () => {
  clearTimeout(resting)
  resting = setTimeout(level, 160)
}
// 街道和鄉鎮市區在多大的時候換：只看比例和正中間是哪一區，放大、縮小在同一個地方換（使用者 2026-12-30：「明明是同樣焦距，只是因為方向不同，看到的就不同？」）。
// 一個畫面最多三十區左右：租金地圖的檔小，可以比較早換；買賣的檔大，手機一次讀太多會卡。整區放進來還是比較大的（和平、恆春），看得到整區、再縮小一點都算（從士林縮小一下，要點得到大同）；下載了整個城市的，看得到整個城市都算
const widest = () => {
  const room = Math.sqrt(land.clientWidth * open()[1])
  return renting() ? Math.min(0.42, 212 / room) : Math.min(0.25, 200 / room)
}
const gate = (t) => {
  if (!t) return widest()
  const c = !renting() && ui.have.has(area(t)) && ui.county.find((c) => c.c === t.c)?.b
  return Math.max(widest(), fit(t) * 1.3, c ? fit({ bb: { width: c[2] - c[0], height: c[3] - c[1] } }) * 1.3 : 0)
}
// 對著的那一區沒有社區（石碇、深坑），就算看得到的裡面離中間最近、有社區的那一區：滑過去的時候還是同一張街道圖，不會跳回色塊
export const host = (t) => (!t || mapped(t) ? t : nearest(ui.towns.filter((o) => mapped(o) && !isle(o) && visible(o)))[0])
export const nearest = (l) => {
  const [w, h] = open()
  const far = (t) => Math.hypot(t.x[0] - view.x - (w * view.k) / 2, t.x[1] - view.y - (h * view.k) / 2)
  return l.sort((a, b) => far(a) - far(b))
}
export const live = () => ui.where === 'map' || (ui.where === 'list' && !ui.tall) // 地圖看得到、摸得到
function approach() {
  if (inside() || !live() || view.k > 4) return
  const at = gate(facing(null))
  if (view.k < at * 4 && !rims.has('far')) rim('far').then(() => fingers.size || flight || backdrop())
  if (view.k > at * 2) return
  const t = host(facing())
  if (!t || t.lost) return
  if (view.k < at) level()
  else prefetch(t)
}
const fills = (t) => {
  const [w, h] = open()
  const at = [0.1, 0.3, 0.5, 0.7, 0.9]
  return at.flatMap((a) => at.map((b) => under(w * a, h * b, t))).filter(Boolean).length > 8
} // 還佔著畫面三成以上
function level() {
  if (leasing()) {
    eye = null
    const t = live() && !isHome && !isle(ui.place.town) && facing()
    return t && !fills(ui.place.town) && follow(t)
  } // 中間剛好落在隔壁的（士林、北投），整區看得到就還是那一區
  const at = live() && facing()
  const t = at && host(at)
  if (!at) return
  if (ui.city && ui.city.c === t?.c) return follow(t)
  const has = t && !t.lost
  if (!inside()) {
    if (has && view.k < gate(facing(null)) * (fingers.size ? 0.97 : 1)) enterPlace(t, false, true)
    return
  } // 兩指按著不動也會抖，差 3% 才不會兩種畫面一直換
  // 還看得到選起來的那個社區，或原來那一區還佔著三成，就先不換
  if (t === ui.place.town || isle(ui.place.town)) return
  const [w, h] = open()
  const g = sel()
  const x = g && (g.x - view.x) / view.k
  const y = g && (g.z - view.y) / view.k
  if (g && x > 0 && y > 0 && x < w && y < h) return
  if (!eye && fills(ui.place.town)) return
  if (has && view.k < gate(facing(null))) enterPlace(t, false, true)
  else leavePlace(true, true)
}
const fingers = new Map()
let moved = 0
let tapped = null
// 滑動：中心不離開台灣，才不會滑到一片海
function drag(dx, dy) {
  const [x1, y1, x2, y2] = inside() && isle(ui.place.town) ? extent() : TAIWAN
  const w = (land.clientWidth * view.k) / 2
  const h = ((land.clientHeight - cover()) * view.k) / 2
  const stay = (v, half, a, b) => Math.min(b, Math.max(a, v + half)) - half
  isHome = false
  eye = null
  aim = null
  cancelAnimationFrame(flight)
  flight = 0
  view = { k: view.k, x: stay(view.x - dx * view.k, w, x1, x2), y: stay(view.y - dy * view.k, h, y1, y2) }
}
function press(e) {
  fingers.set(e.pointerId, [e.clientX, e.clientY])
  if (fingers.size === 1) moved = 0
}
function slip(e) {
  const old = fingers.get(e.pointerId)
  if (!old) return
  if (!e.buttons) return fingers.delete(e.pointerId) // 滑鼠在視窗外放開，收不到 pointerup
  const box = land.getBoundingClientRect()
  const now = [e.clientX, e.clientY]
  moved += Math.hypot(now[0] - old[0], now[1] - old[1])
  if (moved < 6) return
  if (fingers.size === 1) {
    drag(now[0] - old[0], now[1] - old[1])
    redraw()
    soon()
  } else {
    const other = [...fingers].find(([id]) => id !== e.pointerId)[1]
    const d = (p) => Math.hypot(p[0] - other[0], p[1] - other[1])
    drag((now[0] - old[0]) / 2, (now[1] - old[1]) / 2)
    zoom(d(now) / (d(old) || 1), (now[0] + other[0]) / 2 - box.x, (now[1] + other[1]) / 2 - box.y)
  }
  fingers.set(e.pointerId, now)
}
// 同一個地方連點兩下：拉近，放在看得到的正中間。選區時是走進那一區；看全台的手機點一下就已經拉近那個縣市，第二下不用再做什麼；走進一區以後，拉近點的那裡
const deep = (t) => {
  const { x, y, width, height } = t.bb
  isHome = false
  eye = null
  fly(frame([x, y, x + width, y + height], 24))
  if (mapped(t)) enterPlace(t)
}
// 飛到看得到整區，不換清單
export const cross = (t, close = Infinity) => {
  const { x, y, width, height } = t.bb
  isHome = false
  follow(t)
  fly(frame([x, y, x + width, y + height], 24, 0, close))
}
// 在一區裡點隔壁：走進那一區。那裡沒有社區、或讀不到的，退回選區，選到那裡，寫著原因
async function beyond(t) {
  t.lost = false
  if (mapped(t) && ((await enterPlace(t)) || !t.lost)) return
  leavePlace(true, true)
  state.within = t.c
  pick(t)
  go(t)
  if (t.lost) ui.again = true
}
function tap(e) {
  if (moved >= 6 || !ui.towns.length) return
  const two = tapped && e.timeStamp - tapped.t < 350 && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 30 && tapped
  const touch = (tapped = two ? null : { t: e.timeStamp, x: e.clientX, y: e.clientY })
  if (two) return two.more?.()
  const box = land.getBoundingClientRect()
  const way = jam() && jamAt(jam(), e.clientX - box.x, e.clientY - box.y, (x, z) => [(x - view.x) / view.k, (z - view.y) / view.k], view.k)
  if (way && way[1] < 0) return ride(way[0])
  if (inside()) {
    const lets = leasing()
    const m = land.getBoundingClientRect()
    const sign = signAt(e.clientX - m.x, e.clientY - m.y)
    if (sign) return sign()
    const b = bunches.find(
      (b) => Math.hypot((b.x - view.x) / view.k - e.clientX + m.x, (b.z - view.y) / view.k - e.clientY + m.y) < Math.max(b.r, lets ? 14 : 0) + 4
    )
    if (b) {
      isHome = false
      return fly(frame(b.box, 40, 0.03, view.k / 2))
    }
    const far = (g) => Math.hypot((g.x - view.x) / view.k - e.clientX + m.x, (g.z - view.y) / view.k - e.clientY + m.y) + (g.hit ? 0 : 12)
    const l = ui.scene.list.filter((g) => !g.off || g.saved)
    const g = quiet() || (lets && bunches.length) ? null : l.reduce((a, b) => (a && far(a) <= far(b) ? a : b), null)
    state.within = ''
    const x = view.x + (e.clientX - m.x) * view.k
    const y = view.y + (e.clientY - m.y) * view.k
    const other = isle(ui.place.town) ? [] : ui.towns.filter((t) => (ui.city || t !== ui.place.town) && !isle(t))
    const named = (t) => {
      const at = boards.at(-1).on.get(t)?.x
      return at && Math.abs((at[0] - view.x) / view.k - e.clientX + m.x) < 26 && Math.abs((at[1] - view.y) / view.k - e.clientY + m.y) < 16
    }
    const name = other.find(named)
    const t = name ?? other.find((t) => under(e.clientX - m.x, e.clientY - m.y, t))
    const on = g && far(g) < 16 && !(name && view.k > 0.16)
    const next = on ? g.of.town : t
    if (way && way[1] < 14 && !(on && far(g) <= way[1])) return ride(way[0])
    if (ui.city && !on && name && (lets || name === ui.place.town)) return cross(name)
    // 拉遠了每個點都擠在一起，點到區名算區名。點到隔壁區，或它的名字（頭城有龜山島，名字落在海上）。已經亮著的隔壁，點到社區、或放大了在看街道，就在原地換成那一區
    if (!lets && next && next !== ui.place.town && !(ui.city && next.c === ui.city.c && (on || !name))) {
      if (!ui.sides.some((p) => p.town === next) || !(on || (street() && !name))) return beyond(next)
      enterPlace(next, false, true)
    }
    touch.more = () => {
      isHome = false
      fly(frame([x, y, x, y], 0, Math.max(0.012, view.k / 2)))
    }
    return pick(g && far(g) < 28 && (ui.city || g.of === ui.place) ? g : null)
  }
  if (phone() && !near()) {
    const g = countyAt(e)
    if (g) {
      isHome = false
      fly(frame(g.b, 20, 0.7))
    }
    return
  }
  if (way && way[1] < 8) return ride(way[0])
  const t = e.target.t
  if (t) touch.more = () => deep(t)
  state.within = t?.c ?? ''
  pick(t ?? null)
}
// 點到學校（看學區的時候）就選那一所，點到都更案就打開它。社區的點離手指更近的，算點社區
function signAt(x, y) {
  const far = (a, b) => Math.hypot((a - view.x) / view.k - x, (b - view.y) / view.k - y)
  const l = shownLayers().flatMap((k) =>
    k === 'renew'
      ? ui.scene.poi.renew.map(([n, a, b, , o]) => [far(a, b), () => ride({ ...o, n, x: a, z: b })])
      : zoned(k)
        ? ui.scene.schools[k].map((s) => [far(s[1], s[2]), () => attend(k, idOf(s))])
        : []
  )
  const best = l.reduce((a, b) => (b[0] < a[0] ? b : a), [16])
  return best[1] && (quiet() || bunches.length || !ui.scene.list.some((g) => g.hit && far(g.x, g.z) < best[0])) ? best[1] : null
}
// 手機看全台時鄉鎮只有幾個像素，點哪個縣市就放大到哪個縣市；台北、基隆這種小的，點到名字旁邊也算
function countyAt(e) {
  const m = land.getBoundingClientRect()
  const far = (g) => Math.hypot((g.x[0] - view.x) / view.k - e.clientX + m.x, (g.x[1] - view.y) / view.k - e.clientY + m.y)
  const g = groups.reduce((a, b) => (far(b) < far(a) ? b : a))
  return far(g) < 20 ? g : (e.target.t?.zone ?? (far(g) < 44 ? g : null))
}

// 災害範圍、都市計畫分區的檔打開才讀，讀不到就再按一次
function openRisk() {
  const l = painted()
  if (l.length) for (const p of ui.scene.parts) if (!p.hazard && l.some((k) => p.risk.includes(k)) && inSight(p)) loadRisk(p)
}
function loadRisk(p) {
  p.hazard = {}
  get(`/risk/${p.town.s[0].replace('/', '-')}.json`).then(
    (h) => {
      p.hazard = prepareRisk(h)
      if (inside() && ui.scene.parts.includes(p)) {
        fresh()
        show()
      }
    },
    () => {
      p.hazard = null
      if (ui.place !== p) return
      if (!phone()) state.block.risk = []
      ui.riskLost = true
    }
  )
}

/* ---------- 給其他檔用的 ---------- */
export const paint = () => {
  for (const t of ui.towns) {
    if (t.el.look === t.look) continue
    t.el.look = t.look
    const [name, fill] = t.look.split('|')
    t.el.setAttribute('class', name)
    t.el.style.fill = fill
  }
} // 鄉鎮市區的顏色（found.ts 算好的 look）
export const replan = () => {
  plans = {}
}
export const renew = () => {
  plans = {}
  looked = ''
} // 條件變了，地名重排；換了一區，隔壁也重找
export const hold = (yes) => {
  held = yes
}
export const stray = () => !isHome
export const roam = () => {
  isHome = false
} // 位置還沒擺好先不畫；自己拖走了沒有；接下來不是在看整區、整個台灣
export const overview = () => {
  afar = !!ui.city && !leasing()
  home()
}
export const closeUp = () => {
  afar = false
} // 看得到全部：整個台灣、整區，下載了的是整個城市
let slid = -1e4
export const sliding = () => {
  slid = performance.now()
} // 底下那張正在滑
export const calm = () => still.matches
export const inView = () => {
  if (inside()) return ui.place.box
  const { x, y, k } = view
  return [x, y, x + field.w * k, y + field.h * k]
} // 看得到哪一塊
export const stage = (base) => {
  grid = new Set(base)
  draw()
}
export function start(root) {
  const stop = new AbortController()
  const at = (e, n, f, o) => e.addEventListener(n, f, { signal: stop.signal, ...o })
  CanvasRenderingContext2D.prototype.roundRect ??= function (x, y, w, h) {
    this.rect(x, y, w, h)
  } // iOS 15 沒有圓角的方塊，畫直角的
  land = $('.land', root)
  land.jams = jams
  names = $('.names', root)
  canvas = $('.map > canvas', root)
  ink = canvas.getContext('2d')
  sheets = [...root.querySelectorAll('.streets canvas')].map((c) => ({ c, ink: c.getContext('2d'), v: null }))
  veiled = [$('.streets', root), $('.legend', root)]
  still = matchMedia('(prefers-reduced-motion: reduce)')
  view = { x: 0, y: 0, k: 1 }
  isHome = true
  afar = held = dirty = false
  base = 1
  groups = []
  marks = []
  boards = []
  seated = []
  plans = {}
  picked = center = eye = aim = tapped = null
  flight = waiting = fading = shade = 0
  looked = ''
  packs.clear()
  fingers.clear()
  at(
    land,
    'wheel',
    (e) => {
      e.preventDefault()
      if (ui.towns.length)
        glide(Math.exp(-Math.max(-200, Math.min(200, e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 6 : 1))) * 0.0018), e.offsetX, e.offsetY)
    },
    { passive: false }
  )
  at(land, 'pointerdown', press)
  at(land, 'click', tap)
  at(window, 'pointermove', slip)
  for (const n of ['pointerup', 'pointercancel']) at(window, n, (e) => fingers.delete(e.pointerId))
  at(window, 'look', () => {
    openLayers()
    show()
  }) // 換了深淺色（public/look.js）
  const size = new ResizeObserver(() => {
    if (!ui.towns.length || ui.tall) return
    if (!isHome) return show()
    const soft = performance.now() - slid < 300
    if (soft) show(true)
    home(!soft)
  })
  size.observe(land)
  return () => {
    stop.abort()
    size.disconnect()
    for (const n of [flight, waiting]) cancelAnimationFrame(n)
    for (const n of [settle, resting, later, behind]) clearTimeout(n)
    land = null
  }
}
