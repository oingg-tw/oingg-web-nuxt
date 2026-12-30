// 畫面：地圖、條件與結果、選到的地方、試算。每一頁比什麼、規定怎麼寫都在 ways.js；數字是 make/make.mjs 算好的兩個 json。
// 電腦：左邊一欄是清單，點了換成那個地方，條件排在地圖上面。手機：地圖佔滿，底下一張寫有幾筆、排條件；調條件、選到地方、清單都在那一張裡，來源和細節才整頁打開
import { APART, FEW, FLOOD_SIM, LANDS, MAYBE, ROOMS, STOPS, SUB, TYPES, WAYS, cost, floor, fmt, from, house as wholeRent, inn, int, islands, layer, leased, liked, lines, loose, newer, notch, ping, price, reg, rent, renting, room, siteOf, sole, state, sublet, times, wanted, quarters } from './ways.js'
import { CUT, dim, FAR, LAYERS, NETS, RISKS, SLOTS, SPOTS, setJams, setNet, setRings, bunches, CELLS, crowded, groupOf, house, inPlace, inRisk, inner, isDark, jamAt, jamRoad, jamSpot, jams, join, kin, kind, leasing, liftOf, look, match, nets, patch, pct, pins, prepare, prepareRisk, reach, riskKey, riskMark, roomed, scatter, sheet, shades, shires, storey, streets, strewn, summed, tags, TINY, title, veils } from './blocks.js'
const $ = (s, root = document) => root.querySelector(s), all = (s, root = document) => [...root.querySelectorAll(s)]
state.way = document.body.dataset.way
const member = null // 登入版出檔時，build.mjs 把這一行換成 import
const FIRST = Object.fromEntries(Object.entries(state.on).map(([k, o]) => [k, Object.keys(o)])) // 每一頁一開始列哪幾個條件
// 調過的條件、填過的數字、打過的勾：同一個分頁裡重新整理、換頁都還在，關掉就沒了。改了這幾樣的長相就換一個名字
const KEEP = ['block', 'on', 'sub', 'typed', 'tab', 'tile'], BOX = 'estate-12'
try { const old = JSON.parse(sessionStorage.getItem(BOX)); if (old) for (const k of KEEP) state[k] = old[k] ?? state[k]; else member?.kept() } catch { /* 瀏覽器不給存就用一開始的 */ }
for (const n of ['visibilitychange', 'pagehide']) addEventListener(n, () => { try { sessionStorage.setItem(BOX, JSON.stringify(Object.fromEntries(KEEP.map((k) => [k, state[k]])))) } catch { /* 同上 */ } })
const W = () => WAYS[state.way], on = () => state.on[from()], day = () => state.way.endsWith('day'), buy = () => state.way.startsWith('buy'), sub = () => state.way.startsWith('rent')
let term = '', ends = [], towns = [], county = [], dots = [], hits = [], place = null, sides = [], scene = null, glow = [] // place：正在看哪一區的社區；sides：看得到的隔壁，也讀進來了；scene：合成一張圖；glow：亮起來的社區，不管哪一區（hits 只有正在看的那一區）
let city = null // 下載了整個城市的，正在看的那個城市：parts 是每一區。二房東的租金地圖不分區，固定是 RENTAL：看得到哪幾區就讀哪幾區
const RENTAL = { c: null, box: [-1e6, -1e6, 1e6, 1e6] }
const zone = () => city ? scene : place // 條件和清單比的是哪些社區
const inside = () => state.way === 'blocks', own = () => state.way === 'home', deals = () => own() || buy(), inns = () => /day|any/.test(from()), abroad = () => from() !== 'home' // deals：看全台時每一區都寫有幾筆成交（要買的）；inns：有沒有在看日租，看得到登記的民宿；abroad：看得到外國客景點（安盈收租每一頁都有）
const towny = (k) => !house().includes(k) && !W().conds[k].layer // 比的是鄉鎮市區的數字，不是一筆一筆的房子
const areas = () => Object.keys(on()).filter((k) => used(k) && towny(k))
const picky = () => Object.keys(on()).some((k) => used(k) && !towny(k)) || !!state.block.type || !!state.block.org || (renting() ? state.block.crowd || !!kind() : state.block.span !== 3) || (!!state.block.beds && roomed()) // 要一筆一筆比的條件（房子、離設施幾分鐘）有沒有動過
const counted = () => deals() || (!inside() && picky()), unit = () => renting() ? '份' : '筆' // counted：看全台時數得出每一區有幾筆成交、幾份租約
const big = (n) => n >= 1e4 ? `${fmt(n / 1e4)}萬` : int(n)
const keyOf = (t) => t.key ?? t.c + t.t, sel = () => (inside() ? zone().list : towns).find((t) => keyOf(t) === state.sel), called = (t) => t.key ? title(t) : t.c + t.t
const wide = matchMedia('(min-width: 900px) and (min-height: 480px)'), phone = () => !wide.matches, still = matchMedia('(prefers-reduced-motion: reduce)') // 跟 site.css 的斷點一樣
if (!phone()) state.tile = state.block.group = '' // 電腦打開的條件是浮在地圖上的，重新整理就收起來
const focus = (s) => (typeof s === 'string' ? $(s) : s)?.focus({ preventScroll: true })

/* ---------- 地圖 ---------- */
const land = $('.land'), names = $('.names'), canvas = $('.map > canvas'), ink = canvas.getContext('2d'), sheets = all('.streets canvas').map((c) => ({ c, ink: c.getContext('2d'), v: null })) // sheets：街道的底圖，兩張輪流，第一張是最新的、蓋在上面
let view = { x: 0, y: 0, k: 1 }, isHome = true, afar = false, base = 1, groups = [], flight = 0 // 左上角的座標、一像素是幾單位；是不是正在看整個台灣（走進一區是整區，afar 是整個城市）、看整個台灣時的一像素；縣市（新竹縣市、嘉義縣市各合成一塊）；flight：正在飛過去
const TAIWAN = [20, 60, 2790, 3930], extent = () => city ? city.box : place.box, full = () => inside() ? afar ? extent() : place.box : TAIWAN, SPOT = { 馬祖: [900, 60], 金門: [330, 700], 台北: [2270, 330], 新北: [2560, 620], 基隆: [2560, 250], 新竹: [1800, 760], 桃園: [1840, 520] } // 名字擺哪裡，沒有列的擺正中間
const svg = (n, a = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e }
const short = (c) => c === '連江縣' ? '馬祖' : c.replace(/[縣市]$/, '')
function draw() {
  const g = svg('g')
  for (const { c, b } of county) { const s = short(c), o = groups.find((x) => x.s === s), a = o?.b ?? b, u = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; if (o) o.b = u; else groups.push({ s, b: u, n: 0 }) }
  for (const o of groups) o.x = SPOT[o.s] ?? [(o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2]
  for (const t of towns) { t.el = svg('path', { d: t.d, class: 't' }); t.el.t = t; t.zone = groups.find((o) => o.s === short(t.c)); g.append(t.el) }
  $('.sel').before(g, svg('path', { d: county.map((c) => c.d).join(''), class: 'county' })); for (const t of towns) t.bb = t.el.getBBox()
}
const near = () => view.k < (phone() ? base * .62 : 3.2) // 放大到分得出鄉鎮市區
const MID = 1.9 // 再縮小，一半以上的鄉鎮市區就寫不下筆數了，改寫每個縣市共幾筆
// 手機底下那條蓋住地圖多高（橫放時在旁邊，沒有蓋住）
function cover() { if (!phone()) return 0; const e = $(state.sel ? '.spot' : '.tune'); return e.offsetLeft < land.clientWidth - 1 ? Math.max(0, land.clientHeight - e.offsetTop) : 0 }
// 一張地圖有四層：鄉鎮市區的色塊、街道、點和牌子、地名。moving 是手指、滾輪還在動，或正在飛過去：每一格都畫，但街道只搬動畫好的那張圖，牌子隔一會兒才重挑放得下的，不然舊手機跟不上
const FADE = 200, ratio = () => Math.min(devicePixelRatio || 1, 2), appear = (e) => { if (!still.matches) e.animate({ opacity: [0, 1] }, FADE) }, vanish = (e, then) => { const gone = () => { e.remove(); then() }; if (still.matches) gone(); else e.animate({ opacity: 0 }, { duration: FADE, fill: 'forwards' }).onfinish = gone }
let field = { w: 0, h: 0 }, settle = 0, middle = null // middle：停下來時畫面正中間是哪一區
function show(moving) {
  const { clientWidth: w, clientHeight: h } = land; if (!w || held) return; const low = h - cover() // 先量完再改畫面，不然瀏覽器要重排好幾次
  cancelAnimationFrame(waiting); waiting = 0; dirty = false; clearTimeout(settle); if (moving && !flight) settle = setTimeout(show, 90); field = { w, h }
  land.setAttribute('viewBox', `${view.x} ${view.y} ${w * view.k} ${h * view.k}`)
  $('#hatch').setAttribute('patternTransform', `scale(${view.k}) rotate(45)`); $('.all').hidden = isHome || inside()
  if (inside() && !moving) { clearTimeout(behind); behind = setTimeout(backdrop, 40); flank(); if (city && sift()) { count(); recount() } }
  const v = ease(blend()); for (const e of [$('.streets'), $('.legend')]) { e.classList.toggle('near', v > 0); e.style.setProperty('--veil', v) }
  if (v && (!moving || (!flight && bare()))) { if (!inside()) backdrop(); pave() }
  for (const { c, v } of sheets) if (v) c.style.transform = `translate(${(v.x - view.x) / view.k}px, ${(v.y - view.y) / view.k}px) scale(${v.k / view.k})`
  if (!moving) middle = facing(null) || null
  if (!moving || (!flight && stale())) choose(low)
  label(low, moving); stamp()
}
// 一格最多畫一次，兩指放大時一格會來好幾個事件；dirty 是位置變了，沒有變的只是有東西還在淡入淡出
let waiting = 0, dirty = false, held = false // held：位置還沒擺好，先不畫，不然大的一區要白畫一次
const tick = () => { waiting = 0; if (dirty) show(true); else stamp() }, redraw = () => { dirty = true; waiting ||= requestAnimationFrame(tick) }
const layers = () => Object.keys(W().conds).filter((k) => W().conds[k].layer && (!inside() || inPlace(zone(), k))), shownLayers = () => layers().filter((k) => k in on())
// 正在看哪幾種災害範圍，可以一起開
const risky = () => state.block.risk ?? [], risks = () => Object.keys(RISKS).filter((k) => risky().includes(k) && (!inside() || zone().risk.includes(k))), hazy = (k) => { const l = risky(); state.block.risk = l.includes(k) ? l.filter((x) => x !== k) : [...l, k] }
// 國道塞車：這一帶有哪幾個時段（build.mjs 寫在 towns.json 的 j），打開時從有的那個開始；road 是點開的那一段
const jammed = () => (inside() ? (city ? scene.parts : [place]).map((p) => p.town) : towns).reduce((m, t) => m | (t.j ?? 0), 0), jam = () => jammed() ? state.block.jam ?? '' : '', flow = (on) => { state.block.jam = on ? (SLOTS.find((_, i) => jammed() >> i & 1) ?? SLOTS[0])[0] : ''; road = null }
let road = null
function openJams() { if (!jam() || jams.asked) return; jams.asked = true; get('/freeway.json').then((o) => { setJams(o); jams.lost = false }, () => { jams.asked = false; jams.lost = true }).then(() => { tune(); show() }) }
const forecast = () => { const [y, m] = jams.month.split('-'); return jams.lost ? '沒有載入，請再按一次' : !jams.list ? '讀取中' : `${y} 年 ${+m} 月預測` }
// 點開一段；手機換掉底下那張，電腦在「附近」底下。null 是收起來
function ride(o) {
  if (o && phone() && state.sel) pick(null)
  if (o) { if (phone()) { state.block.group = 'near'; state.tile = 'jam' } else state.tile = 'near' }
  road = o; slide(tune); show(); focus(o ? '.road b' : '[name=e-jam]:checked')
}
const FAINT = .16, inSight = (p, v = view) => p.box[0] < v.x + field.w * v.k && p.box[1] < v.y + field.h * v.k && p.box[2] > v.x && p.box[3] > v.y // FAINT：整個城市都在圖上時，比這個遠就只畫圈圈，走得到的範圍不塗
// 街道：換了位置就畫在另一張上，蓋著舊的淡入；位置沒變（調條件）就畫在同一張
const fits = (c, w, h) => { const a = Math.round(w * ratio()), b = Math.round(h * ratio()); if (c.width !== a || c.height !== b) { c.width = a; c.height = b } }
const wipe = () => { for (const s of sheets) { s.v = s.key = null; s.c.width = 0 } } // 金門、馬祖的位置跟別的地方不一樣，上次的不能透出來
const PAD = 96, bare = () => { const { v, c } = sheets[0], { w, h } = field; if (!v) return true; const x = (v.x - view.x) / view.k, y = (v.y - view.y) / view.k, f = v.k / view.k / ratio(); return Math.max(x, y, w - x - c.width * f, h - y - c.height * f) > -24 } // PAD：街道比畫面多畫一圈，拖的時候邊上才不會空空的。快要用完了，不等停下來就補一次
let shade = 0, eased = 0 // 街道現在透出來多少。正中間換成另一區，該透多少會跳，最快 0.4 秒從沒有到全部，掉一格也不會看到顏色跳
const ease = (to) => { const now = performance.now(), step = Math.min(32, now - eased) / 400; eased = now; shade = still.matches || inside() || Math.abs(to - shade) <= step ? to : shade + Math.sign(to - shade) * step; if (shade !== to) redraw(); return shade }
let fading = 0, later = 0 // fading：最上面那張街道淡入到什麼時候
const BARE = join([]), blend = () => inside() ? 1 : Math.min(1, Math.max(0, 1 - Math.log2(view.k / gate(facing(null))))) // 還在選區、快要換成街道：色塊照比例慢慢退掉、街道慢慢出來，換過去的時候才不會整張跳掉（使用者 2026-12-30：「放大到區域租金時，視覺有明顯段差」）
// 沒讀進來的區也看得到街道，壓暗而已：10 公里一格，附近的才讀；拉遠了格子太多，換成全台的大路和河。先畫成一張比畫面大一圈的底圖（haze），滑的時候只搬動它，停下來才重畫，舊手機才跟得上
const rims = new Map, ROOM = .3; let grid = new Set, shore, haze = { n: 0 }, tiles = { n: 0, l: [] }, behind = 0 // tiles：租金地圖的街道，不壓暗，跟著每一次停下來重畫
const coast = () => shore ??= new Path2D(towns.filter((t) => !isle(t)).map((t) => t.d).join('')) // 全台的海岸線和每一區的界線
const rim = (k) => { rims.set(k, null); return get(`/base/${k}.json`).then((d) => rims.set(k, Object.assign(patch(d), { at: k === 'far' ? null : k.split('-').map(parseFloat) })), () => rims.delete(k) && null) }
function backdrop(v = view) {
  if (inside() ? isle(place.town) : !blend()) return // 金門、馬祖在選區的地圖上移過位置
  const { clientWidth: a, clientHeight: b } = land, loaded = inside() ? scene.parts.map((p) => p.town) : [], at = [.01, .2, .4, .6, .8, .99], lets = renting(), room = lets ? .1 : ROOM
  if (!lets && at.every((i) => at.every((j) => loaded.some((t) => pen.isPointInPath(shape(t), v.x + a * v.k * i, v.y + b * v.k * j, 'evenodd'))))) return // 整個畫面都在讀進來的區裡
  const k = v.k, p = PAD * k, x = v.x - a * k * room - p, y = v.y - b * k * room - p, w = Math.round(a * (1 + room * 2) + PAD * 2), h = Math.round(b * (1 + room * 2) + PAD * 2); let want = []
  for (let i = Math.floor(x / 100); i * 100 < x + w * k; i++) for (let j = Math.floor(y / 100); j * 100 < y + h * k; j++) if (grid.has(`${i}-${j}`)) want.push(`${i}-${j}`)
  const soon = want.length > 12 ? ['far'] : []; if (want.length > 30 || !inside()) want = ['far']; else if (k < .11) want = want.flatMap((k) => [k, k + 's'])
  const miss = [...new Set([...want, ...soon])].filter((k) => !rims.has(k)), wait = miss.map(rim)
  if (rims.size > 90) for (const k of rims.keys()) if (k !== 'far' && !want.includes(k)) rims.delete(k)
  // 一起到了才重畫，不要一格一格跳出來；讀不到的先不畫，下次移動再試
  if (wait.length) Promise.all(wait).then((l) => { if (l.some(Boolean) && !fingers.size && !flight) backdrop() })
  let got = want.filter((k) => rims.get(k)); if (got.length < want.length && rims.get('far')) got = ['far', ...got]
  if (lets) { if (tiles.key === `${got}` || !got.length) return; tiles = { key: `${got}`, n: tiles.n + 1, l: got.map((k) => rims.get(k)) }; return show() }
  const key = [got, isDark(), ratio()].join(); if (haze.key === key && haze.k === k && v.x - p >= haze.x && v.y - p >= haze.y && v.x + a * k + p <= haze.x + haze.w * k && v.y + b * k + p <= haze.y + haze.h * k) return
  haze = { n: haze.n + 1, c: haze.c ?? document.createElement('canvas'), key, x, y, k, w, h }; dim(haze, ratio(), coast(), got.map((k) => rims.get(k))); show()
}
function pave(v = view) {
  v = { k: v.k, x: v.x - PAD * v.k, y: v.y - PAD * v.k }; const w = land.clientWidth + PAD * 2, h = land.clientHeight + PAD * 2, there = inside(), p = there ? scene : BARE, old = sheets[0], turn = old.v && (old.v.k !== v.k || old.v.x !== v.x || old.v.y !== v.y || old.p !== p), s = turn ? sheets[1] : old, shown = there ? shownLayers() : [], set = city && v.k > FAINT ? [] : shown.filter((k) => k in LAYERS && used(k)), risk = there ? risks() : [], left = fading - performance.now()
  // 上一張還在淡入，就等它淡完。這時候換，會擦掉底下還看得到的那一張，整張街道閃一下（使用者 2026-12-30：「手機版拖曳地圖時會閃動」）
  if (turn && left > 0) { clearTimeout(later); later = setTimeout(() => fingers.size || flight ? redraw() : show(), left + 10); return }
  // 走得到的範圍，設了條件才讀；讀不到就不塗，亮起來的社區還是對的
  for (const q of p.parts) if (inSight(q, v)) for (const k of set) if (!FAR.has(k)) for (const [f, o] of reach(q, k)) if (!o.asked) { o.asked = true; raw(`/walk/${q.town.s[0].replace('/', '-')}-${f}.bin`).then((b) => { if (b.length !== o.box[2] * o.box[3]) return /* 下載的城市是舊的一期，格子對不上 */; o.bytes = b; if (inside() && scene.parts.includes(q)) show() }, () => {}) }
  // 跟畫好的一樣（拉總價、點了一個社區）就不重畫
  const key = JSON.stringify([v, w, h, ratio(), isDark(), shown, set.map((k) => [on()[k], !FAR.has(k) && p.parts.map((q) => reach(q, k).filter(([, o]) => o.bytes).length)]), risk, p.parts.map((q) => !!q.hazard?.at), state.block.land, haze.n, tiles.n, Object.keys(NETS).map((k) => !!nets[k])]); if (!turn && s.key === key) return
  s.c.style.width = `${w}px`; s.c.style.height = `${h}px`; fits(s.c, w, h); streets(s.ink, p, v, w, h, ratio(), { shown, set, risk, ...there && isle(place.town) ? {} : renting() ? { tiles, coast: coast() } : { back: haze } }); s.v = { ...v }; s.p = p; s.key = key
  if (turn) { sheets.reverse(); s.c.parentNode.append(s.c); if (old.v.k !== v.k || old.p !== p) { appear(s.c); fading = still.matches ? 0 : performance.now() + FADE } } // 只是滑動，重疊的地方一模一樣，直接換
}
// 點和牌子：挑一次哪些放得下。跟上一次一樣的留著，新的淡入，不要的淡出；位置沒變的（調條件、點了一個社區）直接換
let marks = [], picked = null, covered = new Set()
// 圖層清單裡的「房價」關掉：圓點、圈、牌子都收起來，只看地圖和災害、設施。條件、筆數和清單不變；清單裡選的那一個還是會標出來
const quiet = () => state.block.quiet, hush = () => { state.block.quiet = !state.block.quiet }
const stale = () => { const p = picked; return !p || p.near !== near() || (performance.now() - p.t > 100 && (view.k > p.k * 1.12 || view.k < p.k / 1.25 || Math.hypot(view.x - p.x, view.y - p.y) / view.k > 80)) }
function choose(low) {
  const { w, h } = field, now = performance.now(), p = inside() && scene, same = still.matches || (picked && picked.p === p && picked.k === view.k && picked.x === view.x && picked.y === view.y); covered = new Set(); let list
  const words = () => planned('in').filter((a) => view.k <= a.k && seat(a)).map((a) => { const [x, y] = seat(a); return [(x - view.x) / view.k, (y - view.y) / view.k, a.w + 2, 8] }).filter(([x, y]) => x > -40 && y > -20 && x < w + 40 && y < h + 20)
  if (p) { const o = pins(ink, p, view, w, h, { shown: shownLayers(), sel: state.sel, hits: glow, risk: risks(), names: words, quiet: quiet(), jam: jam(), low, held: [...words() /* 路名、站名讓開區名 */, ...phone() ? [[52, 34, 54, 30], [w / 2, low + 20, w / 2, 32]] : [[w - 34, h - 78, 30, 74]]] }); list = o.list; $('.legend').classList.toggle('many', o.many); $('.legend').classList.toggle('hush', quiet()); } else list = points(low)
  const old = new Map(marks.filter((m) => !m.gone).map((m) => [m.key, m])); for (const m of list) { m.born = old.get(m.key)?.born ?? (same ? 0 : now); old.delete(m.key) }
  legendSeen(); marks = [...marks.filter((m) => m.gone), ...same ? [] : [...old.values()].map((m) => { m.gone = now; return m }), ...list]; picked = { ...view, p, near: near(), t: now }
}
function stamp() {
  const { w, h } = field, now = performance.now(), v = { ...view, w, h }, at = (x, y) => [(x - v.x) / v.k, (y - v.y) / v.k]; let more = false
  fits(canvas, w, h); ink.setTransform(ratio(), 0, 0, ratio(), 0, 0); ink.globalAlpha = 1; ink.clearRect(0, 0, w, h); ink.textAlign = 'center'; ink.textBaseline = 'middle'; marks = marks.filter((m) => !m.gone || now - m.gone < FADE)
  for (const m of marks) { const a = Math.min(1, (now - m.born) / FADE) * (m.gone ? 1 - (now - m.gone) / FADE : 1); if (a < 1) more = true; if (a <= 0) continue; ink.globalAlpha = a; m.draw(ink, at, v, a) }
  if (more && !flight) waiting ||= requestAnimationFrame(tick)
}
// 地名：先寫縣市，放大到一個程度換成鄉鎮市區，底下一行是符合的成交有幾筆（放 Airbnb 的還沒拉房子的條件時，鄉鎮市區寫租金或民宿的數字）；走進一區，寫隔壁叫什麼，縮小時補上隔壁的數字
// 縣市和鄉鎮市區中間還有一段（mid）：鄉鎮市區只剩名字放得下，筆數寫在縣市底下
// 放大到多少才放得下（k）、放得下底下那一行（m）先一次算好：排前面的先放，放大縮小時只看比例，不會一格出來、一格不見。條件變了（update）才重算
let plans = {}, boards = [] // boards：寫在地圖上的字，最後一塊是現在的（縣市，或鄉鎮市區），前面的正在淡出
// 比例比 clash 大，兩塊字就疊到；u 是連底下那一行一起算的寬
const clash = (a, b, w, h) => Math.max(Math.abs(a.x[0] - b.x[0]) / w, Math.abs(a.x[1] - b.x[1]) / h)
const planned = (kind) => plans[kind] ??= plan(kind)
function plan(kind) {
  const size = kind === 'far' ? 12 : 13, wide = (s) => [...s].reduce((n, c) => n + (c > '\u2000' ? 1 : .58), 0) * size / 2, low = size * .7, two = size * 1.15
  const zones = (f, cls) => [...groups].sort((a, b) => (b.n ?? 0) - (a.n ?? 0)).map((o) => { const { s, x, n } = o, t = blank() || !n ? null : counted() ? `${big(n)}${unit()}` : phone() ? int(n) : null, w = Math.max(wide(s), wide(t ?? '')) * f; return { o, s, x, n: t, w, u: w, h: (t ? two : low) * f, cls: `${cls}${n === 0 && !blank() ? ' zero' : ''}` } })
  const list = kind === 'far' ? zones(1, '') : kind === 'mid' ? [...zones(1.15, 'zone'), ...[...towns].sort((a, b) => b.hit - a.hit || b.n - a.n).map((t) => ({ o: t, s: t.t, x: t.x, w: wide(t.t), h: low, cls: t.hit && !t.tone ? 'hit' : 'dim' }))]
    : kind === 'in' ? towns.map((t) => { const w = wide(t.t); return { o: t, s: t.t, x: t.x, n: null, w, u: w, h: low, cls: '' } }).sort((a, b) => (b.o === place.town) - (a.o === place.town))
      : [...towns].sort((a, b) => b.hit - a.hit || b.n - a.n).map((t) => { const n = blank() ? null : tells(t), w = wide(t.t), u = n ? wide(n) : 0; return { o: t, s: t.t, x: t.x, n, w, h: low, cls: t.hit && !t.tone ? 'hit' : '', u: Math.max(w, u), most: n ? Math.min(t.bb.width * .47 / u, t.bb.height / size / 2.5) : 0 } })
  // 先寫齊名字，還放得下才寫底下那一行。c 是只讓開名字的話寫得到多小，正中間那一區用
  list.forEach((a, i) => { a.two = two; a.k = Infinity; for (let j = 0; j < i; j++) { const b = list[j], k = clash(a, b, a.w + b.w, a.h + b.h); if (k < b.k && k < a.k) a.k = k } })
  list.forEach((a, i) => {
    a.m = a.c = a.n ? a.k : 0; if (!a.n || a.most === undefined) return
    for (const b of list) { if (b === a) continue; const k = clash(a, b, a.u + b.w, two + b.h); if (k < b.k && k < a.c) a.c = k }
    a.m = Math.min(a.c, a.most); for (let j = 0; j < i; j++) { const b = list[j], k = clash(a, b, a.u + b.u, two + two); if (k < b.m && k < a.m) a.m = k }
  })
  return list
}
// 區名被圈蓋住的，挪到那一區裡最近的空位；圈重分、字換過才重找。沒有空位就不寫，正在看的那一區（must）挪到外面也要寫
const AROUND = [[0, 0], ...[14, 22, 30, 40, 52, 66].flatMap((r) => Array.from({ length: 12 }, (_, i) => [r * Math.cos(i * Math.PI / 6), r * Math.sin(i * Math.PI / 6)]))]
let seats = new Map, seated = []
function seat(a, must = a.o === place.town) {
  const list = plans.in; if (seated[0] !== bunches || seated[1] !== list) { seats = new Map; seated = [bunches, list] }
  const had = seats.get(a.o); if (!bunches.length) return a.x; if (had || (had === null && !must)) return had
  const k = 2 ** (Math.round(Math.log2(view.k) * 2) / 2 + .25), [u, v] = a.x, h = a.n ? a.two : a.h, by = (x, y) => Math.abs(x - u) < 160 * k && Math.abs(y - v) < 160 * k // k：這次分的圈管到的範圍裡最擠的時候
  const rounds = bunches.filter((b) => b.r > 8 && by(b.x, b.z)), words = list.filter((b) => b !== a && k <= b.k && by(...b.x)).map((b) => [...seats.get(b.o) ?? b.x, a.u + b.u, h + (b.n ? b.two : b.h)])
  const free = ([p, q], i) => { const x = u + p * k, y = v + q * k; return !rounds.some((b) => Math.hypot(Math.max(0, Math.abs(b.x - x) / k - a.u), Math.max(0, Math.abs(b.z - y) / k - h)) < b.r + 1) && (!i || !words.some(([p, q, c, e]) => Math.abs(p - x) / k < c && Math.abs(q - y) / k < e)) }
  const at = AROUND.find((d, i) => free(d, i) && (!i || pen.isPointInPath(shape(a.o), u + d[0] * k, v + d[1] * k, 'evenodd'))) ?? (must ? AROUND.find(free) ?? AROUND[0] : null), found = at && (at[0] || at[1] ? [u + at[0] * k, v + at[1] * k] : a.x)
  seats.set(a.o, found); return found
}
function label(low, moving) {
  let room = moving ? 14 : Infinity // 還在動的時候一格最多多寫幾個：第一次寫的字要排版，舊手機一次排一百個會停一下
  const k = view.k, kind = inside() ? 'in' : !near() ? 'far' : k > MID && counted() && !blank() ? 'mid' : 'near', set = kind === 'far' ? 'far' : 'near', last = boards.at(-1), fresh = last?.set !== set
  if (fresh) { const g = svg('g', { class: set }); names.append(g); boards.push({ g, set, on: new Map(), off: new Set() }); if (last) { appear(g); vanish(last.g, () => { boards = boards.filter((b) => b !== last) }) } } // 縣市和鄉鎮市區整批淡入淡出
  const { g, on, off } = boards.at(-1), list = planned(kind), M = middle && (kind === 'near' || kind === 'in') && list.find((a) => a.o === middle), told = M?.n && k <= Math.max(M.m, M.c)
  for (const t of list) {
    // 正中間那一區的名字一定寫，底下那一行放得下就先給它，擠到的是旁邊的
    const main = t === M, full = main ? Infinity : M && k > M.k ? Math.min(t.k, clash(t, M, t.w + M.w, t.h + M.h)) : t.k, both = main ? (told ? Infinity : 0) : told && k > M.m ? Math.min(t.m, clash(t, M, t.u + M.u, t.two + M.two)) : t.m
    const spot = k > full || covered.has(t.o) ? null : kind === 'in' ? seat(t, main || t.o === place.town) : t.x, [x, y] = spot ?? t.x; let was = on.get(t.o)
    if (was && spot && (was.x[0] !== spot[0] || was.x[1] !== spot[1])) { on.delete(t.o); const old = was; off.add(old); vanish(old.e, () => off.delete(old)); was = null } // 換了位置的，舊的淡出、新的淡入
    if (!spot || x < view.x - t.w * k || y < view.y - t.h * k || x > view.x + (field.w + t.w) * k || y > view.y + (low + t.h) * k) { if (was) { on.delete(t.o); off.add(was); vanish(was.e, () => off.delete(was)) } continue }
    const n = t.n && k <= both ? t.n : '', sig = `${n} ${t.cls}`; if (was?.sig === sig) continue; if (!room--) { if (!flight) redraw(); break }
    const e = was?.e ?? svg('g'), text = svg('text', { class: t.cls, dy: n ? '-.6em' : 0 }); text.textContent = t.s; if (n) { const b = svg('tspan', { x: 0, dy: '1.2em' }); b.textContent = n; text.append(b) } e.replaceChildren(text)
    if (!was) { g.append(e); if (!fresh) appear(e) } else if (!was.n !== !n && !still.matches) text.animate({ transform: [`translateY(${n ? .6 : -.6}em)`, 'none'] }, FADE)
    on.set(t.o, { e, n, sig, x: spot })
  }
  for (const b of boards) for (const l of [b.on.values(), b.off]) for (const { e, x } of l) e.setAttribute('transform', `translate(${(x[0] - view.x) / k} ${(x[1] - view.y) / k})`)
}
const lead = () => W().sets?.[0][0] ?? Object.keys(W().conds).find((k) => W().conds[k].range && towny(k) && WHY[k]) // 還沒篩的時候看哪個數字：上色、寫在地名底下
const tells = (t) => { const n = counted() && t.cnt ? `${big(t.cnt)}${unit()}` : null; if (own() || picky()) return t.hit || free() ? n : null; const c = W().conds[areas()[0] ?? lead()], v = c.get(t); return v === null ? n : `${c.cell(v)}${c.unit}` }
// 外國客去過的景點：打開那一層，或走進一區才讀。安盈收租每一頁都有
let visitors = null, missed = false, asking = false, come = new URLSearchParams(location.search).get('from') // come：從名單那一頁點過來的，是在看哪一種旅客
if (come !== null && state.way !== 'home') { on().seen ??= loose(W().conds.seen); if (phone()) { state.block.group = 'near'; state.tile = 'seen' } }
const seeing = () => !!visitors && !inside() && 'seen' in on(), gaze = () => seeing() && !used('seen'), blank = () => gaze() || quiet() // gaze：只是看外國客去哪裡，還沒拉走路幾分鐘；blank：看全台時不上色、不寫筆數，只看地圖上的點
function wantSeen() {
  if (visitors || asking || missed) return // 沒讀到的要再按一次才再讀
  asking = true; get('/visitors.json').then((v) => { visitors = v; if (come !== null) state.block.land = v.lands.findIndex(([n]) => n === come) + 1; if (inside()) relook(); if (inside() || !direct) come = null }, () => { missed = true }).then(() => { asking = false; redo() })
}
// 選哪一種旅客。有住民宿的排第二個（檔裡在最後，不然還開著舊頁的人會讀到別種旅客的數字）。手機是一排左右滑的，跟國道塞車選時段同一種（使用者 2026-12-30：「下拉選單放在那邊好醜」）；電腦夠寬，用選單
const guests = () => { const l = [['全部', visitors.n], ...visitors.lands].map(([n, c], i) => [i, n, c]); return [l[0], l.at(-1), ...l.slice(1, -1)] }, guest = (i) => { state.block.land = +i; if (inside()) relook(); redo() }
const guestName = () => { const n = state.block.land ? visitors.lands[state.block.land - 1][0] : ''; return n === '有住民宿' ? '有住民宿的' : n }
function guestRow() {
  const s = document.createElement('div'); s.className = 'seg guests'; s.setAttribute('role', 'radiogroup'); s.setAttribute('aria-label', '哪一種旅客')
  s.innerHTML = guests().map(([i, n]) => `<label><input type="radio" name="guest" value="${i}"${i === state.block.land ? ' checked' : ''}>${n}</label>`).join(''); for (const r of all('input', s)) r.onchange = () => { guest(r.value); focus('.guests :checked') }; return s
}
function guestMenu(d) {
  if (!visitors) return d.insertAdjacentHTML('beforeend', wait())
  const w = document.createElement('div'), e = document.createElement('select'); w.className = 'whom'; w.innerHTML = `<label for="guest">哪一種旅客</label><a class="brief" href="${ranking()}">看排行 ›</a>`; e.className = 'from'; e.id = 'guest'
  e.innerHTML = guests().map(([i, n, c]) => `<option value="${i}"${i === state.block.land ? ' selected' : ''}>${n}（${int(c)} 人）</option>`).join(''); e.onchange = () => { guest(e.value); focus('.from') }; w.append(e); d.append(w)
}
const wait = () => { wantSeen(); return `<p class="small">${missed ? '沒有載入，請再按一次' : '讀取中'}</p>` }, ranking = () => `/attractions${'seen' in on() && visitors && state.block.land ? `?from=${encodeURIComponent(visitors.lands[state.block.land - 1][0])}` : ''}`
// 看全台：打開的設施、災害、國道，和登記的民宿（一家一個點，亮起來的地方換成反白的點）。手機看全台時，滿街都是的不畫，點太小只會讓地圖變灰
function points(low) {
  const l = shownLayers().filter((k) => near() || !phone() || !TINY.has(k)), inn = l.includes('inn'); $('.legend .dots')?.toggleAttribute('hidden', !inn); return [...scatter({ shown: l, risk: risks(), jam: jam() }), ...inn ? [homes()] : [], ...seeing() ? spots(low) : []]
}
// 打開才讀的：設施在哪裡、捷運和鐵路的線、災害的圖
function openLayers() {
  for (const k of shownLayers()) if (k in NETS && !(k in nets)) { nets[k] = null; get(NETS[k]).then((o) => { setNet(k, o); show() }, () => {}) } else if (!inside() && !(k in NETS) && !/^(seen|inn)$/.test(k) && !(k in strewn)) { strewn[k] = null; get(`/dots/${k}.json`).then((l) => { strewn[k] = l; show() }, () => { delete strewn[k] }) }
  if (inside()) openRisk(); else for (const k of risks()) { const f = `${k}-${isDark()}`; if (veils[f]) continue; const pic = veils[f] = new Image; pic.onload = () => show(); pic.onerror = () => { delete veils[f]; for (const e of all('.key')) e.textContent = '沒有載入，請再按一次' }; pic.src = `/hazards/${f}.webp` }
  openJams()
}
// 外國客去過的景點。看全台先寫每個縣市有幾 % 的人去過，放大才是一個一個景點：去過的人多的先掛名字，擠不下的只留圈，放大就掛得上；地名讓開它。拉了走路幾分鐘，看全台就跟捷運一樣，寫各縣市有幾筆成交，景點只畫圈
function spots(low) {
  const { w, h } = field, font = getComputedStyle(document.body).fontFamily, boxes = [[w / 2, low + 60, w, 60]], at = (x, y) => [(x - view.x) / view.k, (y - view.y) / view.k]; if (!phone()) boxes.push([w - 34, h - 78, 30, 74])
  const free = (x, y, a, b) => x - a > 2 && x + a < w - 2 && y - b > 2 && !boxes.some(([p, q, c, e]) => Math.abs(p - x) < a + c && Math.abs(q - y) < b + e)
  const under = (t) => { const [x, y] = at(...t.x); return boxes.some(([p, q, c, e]) => Math.abs(p - x) < c + t.w && Math.abs(q - y) < e + t.h) }
  if (!near() && gaze()) {
    const l = shires(ink, county.map(({ c, b }) => [/新竹|嘉義/.test(c) ? c : short(c), visitors.shires[c][state.block.land], (b[0] + b[2]) / 2, (b[1] + b[3]) / 2]), at, boxes, free, font, isDark())
    for (const t of planned('far')) if (under(t) || l.some((m) => short(m.c) === t.s)) covered.add(t.o); return l
  }
  const list = tags(ink, visitors.list.filter((o) => o.x !== undefined && pct(o) >= (near() ? 1 : CUT)).map((o) => { const [f, x, y, u, v] = islands(towns[o.t]); return [o, (o.x - x) * f + u, (o.z - y) * f + v] }).filter(([, a, b]) => { const [x, y] = at(a, b); return x > -9 && y > -9 && x < w + 9 && y < low + 9 }).sort((a, b) => pct(b[0]) - pct(a[0])), at, boxes, near() ? free : () => false, font, isDark())
  if (near()) for (const t of planned('near')) if (under(t)) covered.add(t.o)
  return list
}
function homes() {
  const css = getComputedStyle(document.documentElement), ways = [false, true].map((hit) => [hit, css.getPropertyValue(hit ? '--on-accent' : '--fg3'), hit ? .85 : .55])
  return { key: 'homes', draw(ink, at, v, a) {
    const dot = Math.min(3, Math.max(.9, 2.4 / Math.sqrt(v.k)))
    for (const [hit, color, alpha] of ways) {
      ink.beginPath(); ink.fillStyle = color; ink.globalAlpha = a * alpha
      towns.forEach((t, i) => { if (t.hit !== hit) return
        const d = dots[i]; for (let j = 0; j < d.length; j += 2) { const x = (d[j] - v.x) / v.k, y = (d[j + 1] - v.y) / v.k; if (x < -4 || y < -4 || x > v.w + 4 || y > v.h + 4) continue; ink.moveTo(x + dot, y); ink.arc(x, y, dot, 0, 7) } })
      ink.fill()
    }
  } }
}
// 把一塊範圍放進看得到的地方
function frame([x1, y1, x2, y2], pad = 12, min = 0, max = Infinity) {
  const w = land.clientWidth, top = inside() && phone() ? 52 : 0, foot = phone() ? 20 : 0, h = land.clientHeight - cover() - top - foot, k = Math.min(max, Math.max(min, (x2 - x1) / (w - pad * 2), (y2 - y1) / (h - pad * 2)))
  return { k, x: (x1 + x2) / 2 - w * k / 2, y: (y1 + y2) / 2 - h * k / 2 - top * k }
}
// 飛過去，使用者設定減少動態就直接到。每一格放大的倍數一樣；走進一區的，街道先照到了的位置畫好，跟著一起放大
function fly(to, now = still.matches) {
  cancelAnimationFrame(flight); flight = 0; aim = null; if (now) { view = to; return show() }
  if (inside()) { backdrop(to); pave(to) }
  const from = view, r = to.k / from.k, long = Math.min(480, 220 + 80 * Math.abs(Math.log2(r))), start = performance.now()
  // 第一格的時間可能比 start 早，不能是負的
  const step = (t) => { const p = Math.min(1, Math.max(0, t - start) / long), s = p * p * (3 - 2 * p), e = Math.abs(r - 1) < .01 ? s : (r ** s - 1) / (r - 1); if (p === 1) { flight = 0; view = to; return show() } view = { k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }; flight = requestAnimationFrame(step); show(true) }
  flight = requestAnimationFrame(step)
}
function home(now) { if (!land.clientHeight) return; const to = frame(full()); isHome = true; if (!inside()) base = to.k; fly(to, now) }
// 沒有給位置（按鈕）就以畫面中間為準；給了的（滾輪、兩指），放大後就看那裡是哪一區
function zoom(f, cx, cy) {
  isHome = false; cancelAnimationFrame(flight); flight = 0; eye = cx === undefined ? null : [cx, cy]; const [x, y] = eye ?? [land.clientWidth / 2, land.clientHeight / 2]
  const k = Math.min(inside() && isle(place.town) ? frame(extent()).k * 1.3 : Math.max(9, base), Math.max(inside() ? .012 : .02, view.k / f)); view = { k, x: view.x + x * (view.k - k), y: view.y + y * (view.k - k) }
  if (inside() && f < 1 && live() && !isle(place.town) && k > widest() && k > gate(facing(null))) return leavePlace(true, true)
  redraw(); if (f > 1) { soon(); approach() }
}
// 滾輪、按鈕一下是一大步，分成好幾格走完；還沒走完又來一下，就接著往前
let aim = null
function glide(f, ...at) {
  if (still.matches) return zoom(f, ...at)
  const now = performance.now(); if (!aim) requestAnimationFrame(chase); aim = { k: (aim?.k ?? view.k) / f, t: aim?.t ?? now, at }
}
function chase(t) {
  if (!aim) return; const was = view.k, left = Math.log(was / aim.k), near = Math.abs(left) < .01, f = Math.exp(near ? left : left * (1 - Math.exp(-Math.max(1, t - aim.t) / 70))); aim.t = t; zoom(f, ...aim.at)
  if (near || view.k === was) aim = null; if (aim) requestAnimationFrame(chase)
}

/* 看得到的隔壁區也讀進來，用同一套條件一起亮：路的兩邊常常是兩區，縮小以後畫面上有好幾區。只亮幾區的話，中間那一區會暗掉（使用者 2026-12-29：中正、板橋、三重都看得到，萬華暗掉） */
let looked = '' // 上一次是照哪個畫面找的
const packs = new Map, street = () => view.k < fit(place.town) * .85
// 一區的檔整理成可以畫、可以篩的樣子；有在看日租的，登記的民宿也是一層
function unpack(d, t) {
  if (inns()) { const l = dots[d.i], [f, x, y, u, v] = islands(t), p = d.poi.inn = []; for (let i = 0; i < l.length; i += 2) p.push(['登記的民宿', (l[i] - u) / f + x, (l[i + 1] - v) / f + y]); if (!p.length) delete d.poi.inn }
  if (!isle(t)) d.names = d.names.map(([n, big, l]) => [n, big, l.filter(([x, y]) => { const o = lies(x, y); return !o || o === t || !mapped(o) })]) // 檔裡多收了邊上一公里：隔壁區的地方由隔壁自己寫路名
  return Object.assign(prepare(d), { town: t })
}
// 照區的順序排，不照讀進來的先後：同一個地方，路名、圈圈才會每次都一樣
const compose = (l) => { sides = l; scene = join([place, ...l].sort((a, b) => a.i - b.i)); scene.step = place.step ?? scene.step }, relook = () => { for (const p of [place, ...sides]) if (p.saw !== state.block.land) { look(p, visitors); p.lands = visitors.lands; p.saw = state.block.land } compose(sides) } // 算過的、旅客沒換的不用再算
const judge = (p) => { const keys = Object.keys(on()).filter((k) => used(k) && !towny(k)), barred = (reg() && !p.town.b[0]) || suits(p.town) !== true; for (const g of p.list) { match(g, keys); if (barred) g.hit = false } return p.list.filter((g) => g.hit) }
const most = (l) => l.sort((a, b) => b.now.length - a.now.length || a.of.i - b.of.i), light = () => { glow = city ? most([place, ...sides].flatMap(judge)) : sides.length ? most([...hits, ...sides.flatMap(judge)]) : hits }
// 看得到的每一區都讀，最多 30 區：離中間最近的 4 區先亮，其他的一起到。滑出去的留著，超過 40 區才丟；下載了整個城市的，同一個城市的都在
const visible = (t) => { const [w, h] = open(), b = t.bb, x = Math.max(b.x, view.x), y = Math.max(b.y, view.y), r = Math.min(b.x + b.width, view.x + w * view.k), l = Math.min(b.y + b.height, view.y + h * view.k), at = [.5, .1, .3, .7, .9]; return x < r && y < l && at.some((i) => at.some((j) => pen.isPointInPath(shape(t), x + (r - x) * i, y + (l - y) * j, 'evenodd'))) }
async function flank() {
  const key = [state.from, place.i, view.k, view.x, view.y].join(); if (key === looked) return; looked = key; if (isle(place.town)) return; openRisk() // 災害的檔，滑到了才讀
  const want = nearest(towns.filter((t) => t !== place.town && !isle(t) && mapped(t) && visible(t))).slice(0, 30), left = want.filter((t) => !sides.some((p) => p.town === t))
  for (const t of left) if (!packs.has(t)) packs.set(t, file(t).then((d) => unpack(d, t)))
  for (const some of [left.slice(0, 4), left.slice(4)]) {
    if (!some.length) continue
    const got = (await Promise.allSettled(some.map((t) => packs.get(t)))).map((r) => r.value); some.forEach((t, i) => { if (!got[i]) packs.delete(t) }) // 讀不到的照舊壓淡，下次移動再試
    if (!inside() || key !== looked) return // 等的時候又滑走了：讀好的留在 packs，那一次會再找一遍
    some.forEach((t) => packs.delete(t)); const now = got.filter((p) => p && p.town !== place.town), rest = sides.filter((p) => !now.some((q) => q.town === p.town)), mine = rest.filter((p) => p.town.c === city?.c)
    sides = [...mine, ...[...now, ...rest.filter((p) => !mine.includes(p))].slice(0, 40)]; if (visitors && abroad()) relook(); else compose(sides); light(); if (city && sift()) { count(); recount() } if (!leasing()) for (const p of now) member?.mark(p); openRisk(); show()
  }
  if (leasing()) level()
}

/* 放大到一區差不多佔滿畫面，就換成那一區的社區；滑到隔壁換隔壁的，縮小退回選區。金門、馬祖在選區的地圖上移過位置，只能用按的走進去 */
let eye = null, resting = 0, coming = null // eye：滾輪或手指對著哪裡，沒有就是看得到的正中間；coming：正在讀哪一區
const mapped = (t) => from() !== 'home' || t.s[1] > 0 // 走得進去嗎：自己住要有社區可以看，放 Airbnb 的每一區都看得到週邊
const isle = (t) => /金門|連江/.test(t.c), pen = document.createElement('canvas').getContext('2d')
const shape = (t) => t.shape ??= new Path2D(t.d), under = (x, y, t) => pen.isPointInPath(shape(t), view.x + x * view.k, view.y + y * view.k, 'evenodd')
const open = () => [land.clientWidth, land.clientHeight - cover()] // 沒有被底下那張蓋住的
const fit = (t) => Math.max(t.bb.width / (Math.max(320, land.clientWidth) - 24), t.bb.height / (land.clientHeight - cover() - 76)) // 那一區剛好放得進去的比例
const lies = (a, b) => towns.find((t) => a >= t.bb.x && b >= t.bb.y && a <= t.bb.x + t.bb.width && b <= t.bb.y + t.bb.height && !isle(t) && pen.isPointInPath(shape(t), a, b, 'evenodd')) // 地圖上的一點在哪一區
const facing = (at = eye) => { const [w, h] = open(), [x, y] = at ?? [w / 2, h / 2]; return lies(view.x + x * view.k, view.y + y * view.k) }
const soon = () => { clearTimeout(resting); resting = setTimeout(level, 160) }
// 街道和鄉鎮市區在多大的時候換：只看比例和正中間是哪一區，放大、縮小在同一個地方換（使用者 2026-12-30：「明明是同樣焦距，只是因為方向不同，看到的就不同？」）。
// 一個畫面最多三十區左右：租金地圖的檔小，可以比較早換；買賣的檔大，手機一次讀太多會卡。整區放進來還是比較大的（和平、恆春），看得到整區、再縮小一點都算（從士林縮小一下，要點得到大同）；下載了整個城市的，看得到整個城市都算
const widest = () => { const room = Math.sqrt(land.clientWidth * open()[1]); return renting() ? Math.min(.42, 212 / room) : Math.min(.25, 200 / room) }
const gate = (t) => { if (!t) return widest(); const c = !renting() && have.has(area(t)) && county.find((c) => c.c === t.c)?.b; return Math.max(widest(), fit(t) * 1.3, c ? fit({ bb: { width: c[2] - c[0], height: c[3] - c[1] } }) * 1.3 : 0) }
// 對著的那一區沒有社區（石碇、深坑），就算看得到的裡面離中間最近、有社區的那一區：滑過去的時候還是同一張街道圖，不會跳回色塊
const host = (t) => !t || mapped(t) ? t : nearest(towns.filter((o) => mapped(o) && !isle(o) && visible(o)))[0], nearest = (l) => { const [w, h] = open(), far = (t) => Math.hypot(t.x[0] - view.x - w * view.k / 2, t.x[1] - view.y - h * view.k / 2); return l.sort((a, b) => far(a) - far(b)) }
// 還在放大就先把對著的那一區讀好，夠近了馬上換，不等手停下來
let ready = null
const live = () => where === 'map' || (where === 'list' && !tall) // 地圖看得到、摸得到
function approach() {
  if (inside() || !live() || view.k > 4) return; const at = gate(facing(null)); if (view.k < at * 4 && !rims.has('far')) rim('far').then(() => fingers.size || flight || backdrop()); if (view.k > at * 2) return; const t = host(facing()); if (!t || t.lost) return
  if (view.k < at) level(); else if (!have.has(area(t)) && (ready?.t !== t || ready.way !== from())) { ready = { t, way: from(), got: file(t) }; ready.got.catch(() => {}); ringed().catch(() => {}) }
}
const fills = (t) => { const [w, h] = open(), at = [.1, .3, .5, .7, .9]; return at.flatMap((a) => at.map((b) => under(w * a, h * b, t))).filter(Boolean).length > 8 } // 還佔著畫面三成以上
function level() {
  if (leasing()) { eye = null; const t = live() && !isHome && !isle(place.town) && facing(); return t && !fills(place.town) && follow(t) } // 中間剛好落在隔壁的（士林、北投），整區看得到就還是那一區
  const at = live() && facing(), t = at && host(at); if (!at) return; if (city && city.c === t?.c) return follow(t)
  const has = t && !t.lost
  if (!inside()) { if (has && view.k < gate(facing(null)) * (fingers.size ? .97 : 1)) enterPlace(t, false, true); return } // 兩指按著不動也會抖，差 3% 才不會兩種畫面一直換
  // 還看得到選起來的那個社區，或原來那一區還佔著三成，就先不換
  if (t === place.town || isle(place.town)) return
  const [w, h] = open(), g = sel(), x = g && (g.x - view.x) / view.k, y = g && (g.z - view.y) / view.k; if (g && x > 0 && y > 0 && x < w && y < h) return
  if (!eye && fills(place.town)) return
  if (has && view.k < gate(facing(null))) enterPlace(t, false, true); else leavePlace(true, true)
}
// 整個城市都在圖上：滑到別區只換網址，畫面和清單都不用重來
function follow(t) {
  const p = t !== place.town && sides.find((p) => p.town === t); if (!p) return
  sides = [place, ...sides.filter((q) => q !== p)]; place = p; state.block.at = t.s[0]; WAYS.blocks.at(t); document.title = W().title; history.replaceState(history.state, '', W().path); if (leasing()) $('.ask h1').textContent = W().h1
}

/* 下載整個城市：一區一個檔存進瀏覽器的 Cache，有存就用、沒有就跟網站拿。沒下載完的再按一次，接著下載還沒有的；有新的一期要按了才換，換好之前舊的照用 */
const SHELF = 'estate-cities', shelf = (async () => caches.open(SHELF))().catch(() => null) // 不給存的瀏覽器就沒有這個按鈕
let storable = false, kept = null // kept：讀過的那個城市，退回選區再進來不用重讀
const have = new Map, loads = new Map // 照網址裡的縣市（taipei）記。have：下載好的是哪一版；loads：正在下載、或沒下載完的 { kb, stop, why }
const area = (t) => t.s[0].split('/')[0], code = (c) => area(towns.find((t) => t.c === c)), filed = (t) => `/blocks/${t.s[0].replace('/', '-')}.json`, mates = (c) => towns.filter((t) => t.c === c && mapped(t)), mb = (kb) => (kb / 1000).toFixed(1), heft = (c) => mates(c).reduce((n, t) => n + t.s[4], 0)
const stocked = shelf.then(async (box) => { for (const { url } of await box?.keys() ?? []) { const { pathname: p, search } = new URL(url); if (p.startsWith('/city/')) have.set(p.slice(6), search.slice(1)) } storable = !!box }).catch(() => {})
const leaseOf = (at) => get(`/lease/${at.replace('/', '-')}.json`)
let centers = null; const ringed = () => centers ??= get('/rings.json').then(setRings).catch((e) => { centers = null; throw e }) // 合成圈的中心
const file = async (t) => { if (renting()) return leaseOf(t.s[0]); const v = have.get(area(t)), r = v && await (await shelf).match(`${filed(t)}?${v}`); return r ? r.json() : get(filed(t)) }
async function whole(c, had = []) {
  const v = have.get(code(c)), day = inns(); if (kept?.c === c && kept.v === v && kept.day === day) return kept
  const parts = []; for (const t of mates(c)) parts.push(had.find((p) => p.town === t) ?? unpack(await file(t), t))
  const [a, b, x, y] = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...parts.filter((p) => p.list.length).map((p) => p.box[i]))) // 沒有社區的離島不算，不然本島只剩一點點
  return kept = { c, v, day, parts, box: [a, b, x, y], bb: { width: x - a, height: y - b } }
}
// 收拾：過期的、欄位跟現在不一樣的，和 gone 那個縣市的，都丟掉
async function sweep(gone) {
  const now = new Map(county.filter((c) => c.v).map((c) => [code(c.c), c.v])), form = (v) => v?.split('.')[0]; for (const [a, v] of have) if (form(v) !== form(now.get(a))) have.delete(a)
  const whose = new Map(towns.flatMap((t) => [[filed(t), area(t)], [`/city/${area(t)}`, area(t)]])), box = await shelf
  for (const r of await box?.keys() ?? []) { const { pathname: p, search } = new URL(r.url), a = whose.get(p), v = search.slice(1); if (a === gone || (v !== have.get(a) && (v !== now.get(a) || p.startsWith('/city/')))) await box.delete(r) }
}
async function take(c) {
  const a = code(c), { v } = county.find((x) => x.c === c), old = have.get(a), box = await shelf, left = mates(c), was = view, stop = new AbortController, job = { kb: 0, stop }; loads.set(a, job); offer(); focus('.fetch .x')
  try {
    await Promise.all(Array.from({ length: 4 }, async () => { for (let t; !stop.signal.aborted && (t = left.shift());) { const key = `${filed(t)}?${v}`; if (!await box.match(key)) await box.put(key, await load(filed(t), { signal: stop.signal, cache: 'no-cache' })); job.kb += t.s[4]; offer() } }))
    if (stop.signal.aborted) throw null
    await box.put(`/city/${a}?${v}`, new Response('')); have.set(a, v); loads.delete(a); sweep().catch(() => {})
  } catch (e) { // 自己按停的不用說
    if (loads.get(a) !== job) return; stop.abort(); job.stop = null; job.why = !e || e.name === 'AbortError' ? '' : e.name === 'QuotaExceededError' ? '這台裝置的空間不夠' : '沒有下載完'
    const held = $('.fetch').contains(document.activeElement); offer(); if (held) focus('.fetch .take'); if (job.why) $('[role=status]').textContent = `${c}${job.why}，可以再按一次接著下載`; return
  }
  $('[role=status]').textContent = `${c}下載好了`; const held = $('.fetch').contains(document.activeElement); shelved(); await adopt(c, old, was); offer(); if (held && $('.fetch').hidden) focus(phone() ? '.go' : '.head h2')
}
// 下載好的時候還在那個城市：換成整個城市；沒有動過地圖的，拉遠到看得到全部
async function adopt(c, old, was) {
  if (!inside() || leasing() || place.town.c !== c) return
  const w = await whole(c, old ? [] : [place, ...sides]).catch(() => null); await new Promise((r) => setTimeout(r)) // 讓畫面喘一口氣再換
  if (!w || !inside() || leasing() || place.town.c !== c) return
  if (old) state.sel = ''; city = w; place = w.parts.find((p) => p.town === place.town); compose(w.parts.filter((p) => p !== place)); if (visitors && abroad()) relook(); w.parts.forEach((p) => member?.mark(p))
  const wide = !state.sel && (isHome || view === was); looked = ''; plans = {}; held = wide; change('blocks', true); held = false; if (wide) { afar = true; home() }
}
async function drop(c) {
  const a = code(c); loads.get(a)?.stop?.abort(); loads.delete(a); have.delete(a); if (kept?.c === c) kept = null; shelved(); focus('.panel h2'); await sweep(a).catch(() => {})
  if (city?.c !== c) return offer(); city = null; afar = false; looked = ''; plans = {}; compose([]); if (!sel()) state.sel = ''; change('blocks', true)
}
// 清單最上面那一條：下載好就不見了，有新的一期才再出現
function offer() {
  const e = $('.fetch'), c = storable && inside() && !leasing() && county.find((x) => x.c === place.town.c), a = c && code(c.c), job = loads.get(a), on = !!job?.stop, all = c && heft(c.c); e.hidden = !c?.v || (have.get(a) === c.v && !job); if (e.hidden) return
  e.style.setProperty('--p', `${job ? job.kb / all * 100 : 0}%`); $('.take', e).disabled = on; $('.x', e).hidden = !on
  $('span', e).textContent = on ? `正在下載${c.c}` : job ? job.why ? `${job.why}，再按一次` : `繼續下載${c.c}` : have.has(a) ? `${c.c}有新資料，更新` : `下載整個${c.c}`; $('small', e).textContent = job ? `${mb(job.kb)}／${mb(all)} MB` : `${mb(all)} MB`
}
$('.fetch .take').onclick = () => take(place.town.c); $('.fetch .x').onclick = () => loads.get(area(place.town))?.stop?.abort()
// 說明那一頁最上面：下載了哪些、占多少、刪除
function shelved() {
  const l = [...have.keys()].map((a) => towns.find((t) => area(t) === a).c); $('.kept').hidden = !l.length
  $('.kept ul').replaceChildren(...l.map((c) => { const e = document.createElement('li'), b = document.createElement('button'); e.innerHTML = `<b>${c}</b><span>${mb(heft(c))} MB</span>`; Object.assign(b, { type: 'button', textContent: '刪除', onclick: () => drop(c) }); b.setAttribute('aria-label', `刪除${c}`); e.append(b); return e }))
}
let wasWide = 0
new ResizeObserver(() => {
  if (!phone() && wasWide !== land.clientWidth) tune(); wasWide = land.clientWidth // 一排條件放得下幾個
  if (!towns.length || tall) return; if (!isHome) return show(); const soft = performance.now() - slid < 300; if (soft) show(true); home(!soft)
}).observe(land)
$('.zoom').onclick = (e) => { const z = e.target.dataset.z; if (z === '0') { afar = !!city && !leasing(); home() } else if (z) glide(+z) }
$('.all').onclick = () => home()
land.addEventListener('wheel', (e) => { e.preventDefault(); if (towns.length) glide(Math.exp(-Math.max(-200, Math.min(200, e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 6 : 1))) * .0018), e.offsetX, e.offsetY) }, { passive: false })
const fingers = new Map(); let moved = 0, tapped = null
// 滑動：中心不離開台灣，才不會滑到一片海
function drag(dx, dy) {
  const [x1, y1, x2, y2] = inside() && isle(place.town) ? extent() : TAIWAN, w = land.clientWidth * view.k / 2, h = (land.clientHeight - cover()) * view.k / 2, stay = (v, half, a, b) => Math.min(b, Math.max(a, v + half)) - half
  isHome = false; eye = null; aim = null; cancelAnimationFrame(flight); flight = 0; view = { k: view.k, x: stay(view.x - dx * view.k, w, x1, x2), y: stay(view.y - dy * view.k, h, y1, y2) }
}
land.onpointerdown = (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0 }
addEventListener('pointermove', (e) => {
  const old = fingers.get(e.pointerId); if (!old) return
  if (!e.buttons) return fingers.delete(e.pointerId) // 滑鼠在視窗外放開，收不到 pointerup
  const box = land.getBoundingClientRect(), now = [e.clientX, e.clientY]
  moved += Math.hypot(now[0] - old[0], now[1] - old[1])
  if (moved < 6) return
  if (fingers.size === 1) { drag(now[0] - old[0], now[1] - old[1]); redraw(); soon() }
  else { const other = [...fingers].find(([id]) => id !== e.pointerId)[1], d = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]); drag((now[0] - old[0]) / 2, (now[1] - old[1]) / 2); zoom(d(now) / (d(old) || 1), (now[0] + other[0]) / 2 - box.x, (now[1] + other[1]) / 2 - box.y) }
  fingers.set(e.pointerId, now)
})
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => fingers.delete(e.pointerId))
// 同一個地方連點兩下：拉近，放在看得到的正中間。選區時是走進那一區；看全台的手機點一下就已經拉近那個縣市，第二下不用再做什麼；走進一區以後，拉近點的那裡
const deep = (t) => { const { x, y, width, height } = t.bb; isHome = false; eye = null; fly(frame([x, y, x + width, y + height], 24)); if (mapped(t)) enterPlace(t) }
// 飛到看得到整區，不換清單
const cross = (t, close = Infinity) => { const { x, y, width, height } = t.bb; isHome = false; follow(t); fly(frame([x, y, x + width, y + height], 24, 0, close)) }
// 在一區裡點隔壁：走進那一區。那裡沒有社區、或讀不到的，退回選區，選到那裡，寫著原因
async function beyond(t) { t.lost = false; if (mapped(t) && (await enterPlace(t) || !t.lost)) return; leavePlace(true, true); state.within = t.c; pick(t); go(t); if (t.lost) again() }
land.onclick = (e) => {
  if (moved >= 6 || !towns.length) return
  const two = tapped && e.timeStamp - tapped.t < 350 && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 30 && tapped, tap = tapped = two ? null : { t: e.timeStamp, x: e.clientX, y: e.clientY }; if (two) return two.more?.()
  const box = land.getBoundingClientRect(), way = jam() && jamAt(jam(), e.clientX - box.x, e.clientY - box.y, (x, z) => [(x - view.x) / view.k, (z - view.y) / view.k], view.k); if (way && way[1] < 0) return ride(way[0])
  if (inside()) { const lets = leasing(), m = land.getBoundingClientRect(), b = bunches.find((b) => Math.hypot((b.x - view.x) / view.k - e.clientX + m.x, (b.z - view.y) / view.k - e.clientY + m.y) < Math.max(b.r, lets ? 14 : 0) + 4); if (b) { isHome = false; return fly(frame(b.box, 40, .03, view.k / 2)) }
    const far = (g) => Math.hypot((g.x - view.x) / view.k - e.clientX + m.x, (g.z - view.y) / view.k - e.clientY + m.y) + (g.hit ? 0 : 12), l = scene.list.filter((g) => !g.off || g.saved), g = quiet() || (lets && bunches.length) ? null : l.reduce((a, b) => a && far(a) <= far(b) ? a : b, null); state.within = ''; const x = view.x + (e.clientX - m.x) * view.k, y = view.y + (e.clientY - m.y) * view.k, other = isle(place.town) ? [] : towns.filter((t) => (city || t !== place.town) && !isle(t)), named = (t) => { const at = boards.at(-1).on.get(t)?.x; return at && Math.abs((at[0] - view.x) / view.k - e.clientX + m.x) < 26 && Math.abs((at[1] - view.y) / view.k - e.clientY + m.y) < 16 }, name = other.find(named), t = name ?? other.find((t) => under(e.clientX - m.x, e.clientY - m.y, t)), on = g && far(g) < 16 && !(name && view.k > .16), next = on ? g.of.town : t
    if (way && way[1] < 14 && !(on && far(g) <= way[1])) return ride(way[0])
    if (city && !on && name && (lets || name === place.town)) return cross(name)
    // 拉遠了每個點都擠在一起，點到區名算區名。點到隔壁區，或它的名字（頭城有龜山島，名字落在海上）。已經亮著的隔壁，點到社區、或放大了在看街道，就在原地換成那一區
    if (!lets && next && next !== place.town && !(city && next.c === city.c && (on || !name))) { if (!sides.some((p) => p.town === next) || !(on || (street() && !name))) return beyond(next); enterPlace(next, false, true) }
    tap.more = () => { isHome = false; fly(frame([x, y, x, y], 0, Math.max(.012, view.k / 2))) }; return pick(g && far(g) < 28 && (city || g.of === place) ? g : null) }
  if (phone() && !near()) { const g = countyAt(e); if (g) { isHome = false; fly(frame(g.b, 20, .7)) } return }
  if (way && way[1] < 8) return ride(way[0])
  const t = e.target.t; if (t) tap.more = () => deep(t); state.within = t?.c ?? ''; pick(t ?? null)
}
// 手機看全台時鄉鎮只有幾個像素，點哪個縣市就放大到哪個縣市；台北、基隆這種小的，點到名字旁邊也算
function countyAt(e) {
  const m = land.getBoundingClientRect(), far = (g) => Math.hypot((g.x[0] - view.x) / view.k - e.clientX + m.x, (g.x[1] - view.y) / view.k - e.clientY + m.y), g = groups.reduce((a, b) => far(b) < far(a) ? b : a)
  return far(g) < 20 ? g : e.target.t?.zone ?? (far(g) < 44 ? g : null)
}
addEventListener('look', () => { openLayers(); show() }) // 換了深淺色（look.js）

/* ---------- 條件與結果 ---------- */
const used = (k) => k in on() && on()[k] !== loose(W().conds[k]), says = (k) => used(k) ? W().conds[k].text(on()[k]) : '不限'
const passes = (k, v) => W().conds[k].max ? v <= on()[k] : v >= on()[k]
// 清單列三個數字、手機選到的地方列四個：正在篩的先，不夠再補
const cols = (n = 3) => { if (leasing()) { const near = layers().find(used) ?? 'age'; return n > 3 ? ['rent', 'size', near, 'cnt'] : ['rent', summary ? 'size' : near, 'cnt'] } if (inside()) { const near = layers().find(used); return n === 3 ? ['unit', 'total', near ?? (used('size') ? 'size' : 'age')] : ['total', 'unit', 'age', near ?? (zone().spots ? 'spot' : 'size')] } const skip = (k) => k !== 'cnt' && towny(k), a = Object.keys(on()).filter(skip); return [...new Set([...counted() ? ['cnt'] : [], ...a.filter(used), ...a, ...Object.keys(W().conds).filter(skip)])].slice(0, n) }
// 鄉鎮市區自己的條件（人口、月租行情、民宿）合不合，null 是差一個數字。有兩組的（日租、月租不限），有一組都符合就算；沒動過的那一組不算
function suits(t) {
  const keys = areas(), c = W().conds, l = (WAYS[from()].sets ?? [keys]).map((s) => keys.filter((k) => s.includes(k))).filter((s) => s.length), r = l.map((s) => s.map((k) => { const v = c[k].get(t); return v === null ? null : passes(k, v) }))
  return !l.length || r.some((s) => s.every(Boolean)) ? true : r.some((s) => !s.includes(false)) ? null : false
}
// 走進一區，一筆都沒有是因為整個鄉鎮市區不合：說是哪一個條件
const barring = () => { if (!inside() || hits.length) return ''; const t = place.town, c = W().conds; return reg() && !t.b[0] ? `${t.t}還沒有登記的民宿` : suits(t) === true ? '' : `${t.t}的${areas().filter((k) => { const v = c[k].get(t); return v === null || !passes(k, v) }).map((k) => c[k].short ?? c[k].name()).join('、')}不符合` }
const redo = () => { tune(); update(); card(); const a = $('header a[href^="/attractions"]'); if (a) a.href = ranking() } // 上面的「觀光客」帶著選好的旅客過去
let speak
function update() {
  if (!towns.length) return
  if (inside()) return updateBlocks()
  if ('seen' in on()) wantSeen() // 重新整理
  plans = {}
  share(); openLayers(); const w = W(), c = w.conds, keys = areas(), deal = picky(), must = reg(), first = c[keys[0]], some = !!first || deal || must, base = c[lead()]; let few = 0
  if (!tally()) return // 筆數的檔還沒到，到了會再叫一次
  for (const t of towns) {
    if (!some) { t.hit = false; t.none = base.get(t) === null ? 'bare' : ''; few += !!t.none; continue }
    if (must && !t.b[0]) { t.hit = false; t.none = 'reg'; continue }
    const ok = [suits(t), !deal || (t.cnt === null ? null : t.cnt > 0)]
    t.hit = ok.every(Boolean); t.none = !t.hit && !ok.includes(false) ? 'hatch' : '' // 畫斜線：別的條件都符合，就差這個數字
    few += !!t.none
  }
  // 什麼都還沒篩：不說哪裡符合，地圖照第一個條件的數字分四階，看得出行情；拉了房子的條件，照符合的筆數分
  const tone = quiet() ? null : deal ? (t) => t.hit ? t.cnt : null : some || seeing() ? null : base.get, step = tone && [...new Set(quarters(towns.map(tone), deal ? 0 : base.range[2]))]
  for (const g of groups) g.n = counted() || some ? 0 : null
  for (const t of towns) {
    const v = tone ? tone(t) : null; t.tone = v !== null; t.zone.n += counted() ? t.hit || !some ? t.cnt ?? 0 : 0 : some && t.hit
    const look = `${v !== null ? `t s${3 - step.length + step.filter((x) => v >= x).length}` : t.hit && !quiet() ? 't hit' : 't'}|${t.none === 'hatch' && !quiet() ? 'url(#hatch)' : ''}`
    if (look !== t.look) { t.look = look; const [name, fill] = look.split('|'); t.el.setAttribute('class', name); t.el.style.fill = fill }
  }
  const pool = some ? towns.filter((t) => t.hit) : [...towns]
  hits = pool.sort(first && !deal ? (a, b) => ((first.get(a) ?? 0) - (first.get(b) ?? 0)) * (first.max ? 1 : -1) : counted() ? (a, b) => (b.cnt ?? -1) - (a.cnt ?? -1) : (a, b) => (base.get(b) !== null) - (base.get(a) !== null) || b.n - a.n)
  const sum = counted() && hits.reduce((n, t) => n + (t.cnt ?? 0), 0)
  clearTimeout(speak); speak = setTimeout(() => { $('[role=status]').textContent = `${hits.length} 區${some ? '符合' : ''}${counted() ? `，${int(sum)} ${renting() ? '份租約' : '筆成交'}` : ''}` }, 400) // 手停下來才念，不要拉一格念一次
  usual = first && !deal ? { k: keys[0], up: !!first.max } : counted() ? { k: 'cnt', up: false } : null; rows = arrange(hits); tell(some, sum)
  $('.note').textContent = !few || (blank() && !some) ? '' : some ? w.few(few) : `其中 ${few} 個${own() ? '成交太少或集中在同一棟' : w.sets ? '月租的資料不夠' : '的資料太少'}，沒有上色`
  $('.legend').classList.toggle('scaled', !!tone); $('.legend').classList.remove('many')
  $('.legend').innerHTML = `${tone ? `<li class="scale"><span>${deal ? `符合幾${unit()}` : `${base.short ?? base.name()}（${base.unit}）`}</span><i class="s${3 - step.length}"></i>${step.map((x, i) => `${tidy(x)}<i class="s${4 - step.length + i}"></i>`).join('')}</li>` : some && !phone() && !quiet() ? '<li><i></i>符合</li>' : ''}${'inn' in on() ? '<li class="dots"><i class="dot"></i>登記的民宿</li>' : ''}${few && !quiet() && (some || !seeing()) ? some ? '<li class="lack"><i class="hatch"></i>資料不夠</li>' : `<li class="lack"><i class="bare"></i>${w.sets && !phone() ? '月租的' : ''}資料不夠</li>` : ''}${credit(seeing() || shownLayers().some((k) => k !== 'inn'))}` // 走幾分鐘是照 OpenStreetMap 的路算的，鐵路、公墓、電塔也是它的
  if (!phone() || where === 'list') table()
  member?.changed(); hazards(); legendSeen(); show()
}
// 圖例最後那一格：街道是 OpenStreetMap 的，照它的規定連到授權頁；資料來源在同一頁，停在清單那裡
const credit = (on) => `<li><span class="osm${on ? ' on' : ''}"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap<span class="vh">（另開新視窗）</span></a>・</span><a href="#credits">資料來源</a></li>`
// 看全台時每一區有幾筆成交（二房東是幾份租約）符合：房子的條件，和離設施走路幾分鐘。沒動過的不用讀檔，總表裡有；動過才讀要用到的那幾個，一筆拆開來比（都是 build.mjs 做的）
// sold.bin 一筆六個位元組：前四個合成 bin，第五個 more（1、2 是有、沒有管理組織，4 是可能獨棟，8 是查不到離門牌多遠），第六個 core 是室內幾坪，0 是算不出來。near/、let/ 一種設施一個檔，一筆一個位元組：255 附近沒有，254 附近沒有的嫌惡設施，253 不知道
const planes = new Map; let lost = false // planes：讀好的檔，正在讀的是 null；lost：剛才沒讀到
const SOLD = '/sold.bin', LET = '/let.bin', BLIND = 253, byKind = (k) => `/${renting() ? 'let' : 'near'}/${k === 'seen' ? `seen${state.block.land}` : k}.bin`
function fetched(list) {
  const miss = list.filter((f) => !planes.has(f)); if (miss.length) { lost = false; for (const f of miss) load1(f) } else if (lost) unread()
  return list.every((f) => planes.get(f))
}
async function load1(f) {
  planes.set(f, null); busy(true)
  try { let a = await raw(f); if (f === SOLD) { const n = a.length / 6, bin = new Uint32Array(n); for (let i = 0; i < n; i++) bin[i] = a[i] << 24 | a[i + n] << 16 | a[i + 2 * n] << 8 | a[i + 3 * n]; a = { bin, more: a.subarray(4 * n, 5 * n), core: a.subarray(5 * n) } } else if (f === LET) { const n = a.length / 6; a = Array.from({ length: 6 }, (_, i) => a.subarray(i * n, i * n + n)) } planes.set(f, a) }
  catch { lost = true; unread(); setTimeout(() => planes.delete(f), 2000) } // 讀不到就等人再拉一次
  if (![...planes.values()].includes(null) || lost) busy(false)
  if (planes.get(f)) { if (!inside() && picky()) { update(); card() } grow() }
}
// 要的那一種房子、那幾年的成交
function alike() { const { bin, more } = planes.get(SOLD), ok = kinds(), { org, span, lone } = state.block; return (i) => { const v = bin[i], e = more[i]; return ok[v >>> 28] && (!lone || v >>> 28 < 10 || (e & 4) > 0) && (!org || (e & 3) === (org === 'y' ? 1 : 2)) && (span === 3 || v >>> 27 & 1) } }
// 一筆成交、一份租約符不符合房子的條件。跟走進一區的 match（blocks.js）是同一套規則，check/check-features.mjs 會對
function fitting() {
  const { type, beds, org, crowd } = state.block, o = on(), least = (k, none) => used(k) ? o[k] : none
  if (renting()) {
    const [what, rent, size, age, floor, own] = planes.get(LET), r = used('rent') ? o.rent / 1000 : 999, s = least('size', 0), y = least('age', 999), cap = [least('lift', 999), least('stairs', 999)]
    return (i) => { const w = what[i], h = w >> 4 & 3, c = cap[+(h > 0)]; return w >> 6 === kind() && (!type || type.includes('eph'[h])) && (!crowd || !(w & 8)) && (!beds || !roomed() || beds.includes(w & 7)) && (!org || own[i] === (org === 'y' ? 1 : 2)) && rent[i] <= r && size[i] >= s && age[i] <= y && (c > 99 || (c > 0 && (h === 2 || floor[i] <= c))) }
  }
  const { bin, core } = planes.get(SOLD), ok = alike(), total = used('total') ? notch(STOPS.total, o.total) : 99, size = least('size', 0), unit = used('unit') ? notch(STOPS.unit, o.unit) : 255, age = least('age', 99)
  return (i) => { const v = bin[i]; return ok(i) && (v >>> 21 & 63) <= total && (v >>> 15 & 63) <= age && (inner() ? core[i] : v >>> 8 & 127) >= size && (v & 255) <= unit }
}
function tally() {
  const lets = renting(), of = (t) => (lets ? t.s[5] || null : t.s[2]); if (!picky()) { for (const t of towns) t.cnt = lets ? null : of(t); return true }
  const far = Object.keys(on()).filter((k) => used(k) && W().conds[k].layer), o = on(), { type, beds, org, span } = state.block, plain = !lets && !house().some(used) && !type && !beds && !org && span === 3 // plain：只看設施的，不用讀成交
  if (!fetched([...plain ? [] : [lets ? LET : SOLD], ...far.map(byKind)])) return false
  const ok = plain ? () => true : fitting(), rules = far.map((k) => [planes.get(byKind(k)), k === 'spot' ? o[k] / 10 : o[k], FAR.has(k)]), more = state.block.lone && !lets && planes.get(SOLD).more
  let i = 0; for (const t of towns) {
    if (of(t) === null) { t.cnt = null; continue }
    let n = 0, blind = false; for (const end = i + of(t); i < end; i++) { if (more && more[i] & 8) blind = true; if (!ok(i)) continue
      let yes = 1; for (const [a, v, away] of rules) { const b = a[i]; if (b === BLIND) yes = -1; else if (away ? b < v : b > v) { yes = 0; break } } if (yes > 0) n++; else if (yes) blind = true }
    t.cnt = reg() && !t.b[0] ? 0 : !n && blind ? null : n
  }
  return true
}
const unread = () => { if (picky()) { amount = '沒有載入，再拉一次'; $('.sum p').innerHTML = '<b>沒有載入</b><span>再拉一次</span>'; many(); $('[role=status]').textContent = '符合幾筆沒有載入，請再拉一次條件' } }
const busy = (on) => $('.map').classList.toggle('busy', on)
const tidy = (v) => Number.isInteger(v) ? int(v) : fmt(v)
const free = () => !Object.keys(on()).some(used) && !picky() && !reg()
// 換一頁還在的：附近和嫌惡設施每一頁共用；房子的條件，自己買的三頁共用，二房東的三頁共用
function share() { const a = from(), kin = (w) => w.split('-')[0]; for (const b of Object.keys(state.on)) if (b !== a && siteOf(b) === siteOf(a)) for (const k of Object.keys(WAYS[b].conds)) if (k in W().conds && (W().conds[k].layer || (kin(a) === kin(b) && house().includes(k)))) { if (k in on()) state.on[b][k] = on()[k]; else delete state.on[b][k] } }
function updateBlocks() {
  plans = {}; share(); if (leasing() && state.sel && sel()?.s.every((s) => s[5] !== state.block.kind)) state.sel = '' // 換了租什麼，那個門牌沒有這一種
  if (!city) hits = most(judge(place)); light(); if (city) sift()
  if (leasing()) $('.legend').innerHTML = `${zone().list.length ? `<li class="homes">${phone() ? '' : '數字是'}月租（萬元）<span class="cells">${phone() ? '' : '，圈越大租約越多'}</span><span class="doors">${phone() ? '・幾份租約' : '和租約份數'}</span></li>` : ''}${credit()}`
  else $('.legend').innerHTML = `${!zone().list.length ? '' : phone() ? '<li class="homes unit">數字是每坪（萬元）</li>' : `<li class="homes"><i></i>${free() ? '' : '符合的'}社區<span class="unit">，數字是每坪（萬元）</span></li>`}${credit()}`; count()
  member?.changed(); show()
}
// 份數和清單
function count() {
  const sum = hits.reduce((n, g) => n + g.now.length, 0), bare = !zone().list.length
  clearTimeout(speak); speak = setTimeout(() => { $('[role=status]').textContent = `${whereAt()}，${leasing() ? `${int(sum)} 份租約${free() ? '' : '符合'}` : `${hits.length} 個社區${free() ? '' : '符合'}，${int(sum)} 筆成交`}` }, 400)
  usual = null; rows = arrange(hits); tell(!free(), sum); $('.note').textContent = bare ? leasing() ? '沒有租約，或沒有門牌位置' : '成交太少，或沒有門牌位置' : barring(); legend()
  if (!phone() || where === 'list') table()
}
// 下載了整個城市的，只算畫面上看得到的，看得到全部就是整個城市。選著一個社區的時候先不換，上一個、下一個才翻得下去；手機打開清單、條件會蓋住地圖，照沒打開的時候算
let lens = null, glass = null, sifted = []
const whereAt = () => !city ? place.town.t : lens.all ? city.c : '畫面上'
let summary = false // 租金地圖拉遠了，清單一列是一個鄉鎮市區（跟地圖上寫圈圈還是門牌一致）
function sift() {
  if (!lens || lens.c !== city.c || !state.sel || (leasing() && summary)) { // 重新整理：先整區、再飛到選著的門牌，近了要換成一個門牌一列
    if (!glass || !phone() || (where === 'map' && !state.tile) || glass[0] !== land.clientWidth) glass = open()
    const [a, b, x, y] = city.box, k = view.k, [w, h] = glass, m = 12 * k, more = h - open()[1], top = view.y - (more > 100 ? more / 2 * k : 0) // top：蓋住很多的時候地圖往上挪了一半（slide），算的還是原來那一塊。一打開就有選起來的（重新整理、剛下載完）：從整個城市算，它才排得進去
    lens = { c: city.c, x: view.x, y: top, r: view.x + w * k, b: top + h * k, k, all: !leasing() && !!state.sel || view.x < a + m && top < b + m && view.x + w * k > x - m && top + h * k > y - m }
  }
  const key = JSON.stringify(lens); if (sifted[0] === glow && sifted[1] === key) return false
  sifted = [glow, key]; if (leasing()) { hits = glow.filter((g) => (g.x > lens.x && g.x < lens.r && g.z > lens.y && g.z < lens.b) || g.key === state.sel); summary = crowded(hits, lens, (lens.r - lens.x) / lens.k, (lens.b - lens.y) / lens.k); if (summary) hits = towns.flatMap((t) => { const l = hits.filter((g) => g.of.town === t); return l.length ? summed(t, l) : [] }).sort((a, b) => b.now.length - a.now.length); return true }
  hits = lens.all ? glow.filter((g) => g.of.town.c === city.c) : glow.filter((g) => g.x > lens.x && g.x < lens.r && g.z > lens.y && g.z < lens.b); return true
}
// 災害範圍的檔打開才讀，讀不到就再按一次
function openRisk() {
  const l = risks(); if (l.length) for (const p of scene.parts) if (!p.hazard && l.some((k) => p.risk.includes(k)) && inSight(p)) loadRisk(p)
}
function loadRisk(p) {
  p.hazard = {}; get(`/risk/${p.town.s[0].replace('/', '-')}.json`).then((h) => { p.hazard = prepareRisk(h); if (!inside() || !scene.parts.includes(p)) return; if (city || place === p) legend(); show() }, () => { p.hazard = null; if (place !== p) return; if (!phone()) { state.block.risk = []; tune() } for (const e of all('.key')) e.textContent = '沒有載入，請再按一次' })
}
// 打開車位價格、災害範圍時，圖例寫顏色的意思；災害範圍的，手機寫在底下那張
function legend() {
  if (!inside()) return hazards()
  const l = risks(), faults = city && scene.parts.flatMap((p) => p.hazard?.fault ?? []), z = city ? { hazard: { fault: faults.length ? [...new Map(faults)] : null, been: scene.parts.some((p) => p.hazard?.been) }, town: place.town } : place, some = zone().list.length && !leasing(), n = (ks) => int(hits.filter((g) => ks.some((k) => inRisk(g, k))).length), area = l.filter((k) => !SPOTS.has(k) && (k !== 'wet' || z.hazard?.been)); for (const e of all('.legend .key')) e.remove()
  // 手機先寫要看深淺、看數字才懂的，不到三行才寫其他的，它們的顏色就在按鈕上；矮的手機，地圖不到六成五就從最後一行拿掉
  if (phone()) { const e = $('.edit .key'); if (e) { const w = []; for (const k of ['flood', 'wet', 'sink', 'salt', 'fault', 'slide']) if (l.includes(k) && (['flood', 'wet', 'sink'].includes(k) || w.length < 3)) w.push(...riskKey(k, z).split('<br>')); e.innerHTML = w.join('<br>') || '點一種，就畫在地圖上'; $('.say b').textContent = some && area.length ? `${n(area)} 個在範圍裡` : ''; while (w.length > 1 && $('.map').getBoundingClientRect().top + $('.tune').offsetHeight > innerHeight * .35) { w.pop(); e.innerHTML = w.join('<br>') } } }
  else $('.legend').prepend(...l.map((k) => { const e = document.createElement('li'); e.className = 'key'; e.innerHTML = `${riskKey(k, z)}${some && area.includes(k) ? `・${n([k])} 個社區在範圍裡` : ''}`; return e }))
  openLayers(); parking(); legendSeen()
}
// 看全台的
function hazards() {
  for (const e of all('.legend .key')) e.remove(); const l = risks().map((k) => riskKey(k)); if (!phone()) return $('.legend').prepend(...l.map((t) => { const e = document.createElement('li'); e.className = 'key'; e.innerHTML = t; return e }))
  const e = $('.edit .key'); if (e) e.innerHTML = l.at(-1) ?? '點一種，就畫在地圖上'
}
function parking() { const l = $('.legend'), on = inside() && shownLayers().includes('spot'); $('.scale', l)?.remove(); l.classList.toggle('scaled', on); if (on) { const e = document.createElement('li'); e.className = 'scale'; e.innerHTML = `車位幾萬${shades(zone()).map(([, a, b, t]) => `<i style="--a:${a};--b:${b}"></i>${t}`).join('')}`; l.prepend(e) } }
// 清單照哪一欄排：平常照正在比的那一個（usual），點欄名就照那一欄，再點反過來，第三下回到平常的
let by = null, usual = null, rows = [] // rows：排好的，上一個、下一個也照這個；hits 的順序還是給地圖用（先掛哪些牌子）
const sorted = () => by?.at === state.way + from() && cols().includes(by.k) ? by : null
function arrange(list) {
  const s = sorted(); if (!s) return list; list = [...list]
  const at = new Map(list.map((t) => [t, W().conds[s.k].get(t)])), low = s.up ? Infinity : -Infinity, v = (t) => at.get(t) ?? low
  return list.sort((a, b) => v(a) === v(b) ? 0 : (v(a) < v(b)) === s.up ? -1 : 1) // 沒有數字的都在最後面
}
function table() {
  offer()
  const c = W().conds, l = cols(), s = sorted() ?? usual, lets = leasing()
  $('.head h2').innerHTML = inside() && !zone().list.length ? '只看得到週邊' : lets ? `<b>${int(hits.reduce((n, g) => n + g.now.length, 0))}</b> 份租約${free() ? '' : '符合'} <small>畫面上</small>` : `<b>${int(hits.length)}</b> ${inside() ? '個社區' : '區'}${free() ? '' : '符合'}`; $('.note').hidden = !$('.note').textContent
  $('.hits thead').innerHTML = hits.length ? `<tr><th scope="col">${lets && !summary ? '門牌' : inside() && !lets ? '社區' : '鄉鎮市區'}</th>${l.map((k) => `<th scope="col"${s?.k === k ? ` aria-sort="${s.up ? 'ascending' : 'descending'}"` : ''}><button type="button" data-k="${k}">${c[k].col()}</button></th>`).join('')}</tr>` : ''
  for (const b of all('.hits thead button')) b.onclick = () => {
    const { k } = b.dataset, first = !!c[k].max; by = s?.k !== k ? { at: state.way + from(), k, up: first } : s === usual || s.up === first ? { at: state.way + from(), k, up: !s.up } : null
    update(); focus(`.hits [data-k="${k}"]`)
  }
  $('.hits tbody').replaceChildren(...rows.slice(0, 60).map((t) => {
    const r = document.createElement('tr'); r.innerHTML = `<th scope="row"><button type="button">${t.key ? title(t) : t.t}<small>${t.key ? `${city ? `${t.of.town.t}・` : ''}${lets && t.nm ? `${t.a}・` : sole() ? t.nm ? `${t.a}・` : '' : `${TYPES[t.k]}・`}${lets ? '' : `${t.now.length} 筆`}`.replace(/・$/, '') : t.town ? `${t.c}・${TYPES[t.k]}` : t.c}</small></button></th>${l.map((k) => { const v = c[k].get(t); return `<td>${v === null ? '－' : c[k].cell(v)}</td>` }).join('')}`
    $('button', r).onclick = () => { if (t.town) return cross(t.town, CELLS * .9); state.within = ''; pick(t); go(t); focus(phone() ? '.spot h2' : '.card h2') }; return r
  }))
  $('.more').hidden = hits.length <= 60
}

/* ---------- 一排條件 ---------- */
// 看全台、看一個縣市、走進一區都是同一排（使用者 2026-12-30：「所以根據焦距調整UI? 我認為這會造成誤導」），check/check-features.mjs 會檢查少了哪一個。
// 沒設的只寫名字，設了的填滿顏色、寫上數字。電腦在地圖上面，點一個就在它底下打開；手機在最底下那張裡，點了就在同一張裡換成拉桿，地圖一直都在。
// state.tile 是打開的那一個。好幾個條件合成一組的（GROUP，還有一區裡的附近、嫌惡設施、災害），電腦一次列出來；手機走進那一組（state.block.group），一個一個點
const GROUP = { people: ['住的人', ['years', 'pop', 'kid', 'mid', 'old', 'income']], let: ['月租', ['yield', 'rent', 'lease']], sub: ['分租', ['n', 'as', 'times', 'floor', 'room']], stay: ['民宿', ['rev', 'inns', 'nights', 'adr']], floors: ['樓層', ['lift', 'stairs']] }
const ORDER = ['own', 'mode', 'near', 'far', 'risk', 'kind', 'rent', 'reg', 'type', 'floors', 'crowd', 'total', 'age', 'beds', 'size', 'unit', 'org', 'more', 'span'], ALONE = new Set(['own', 'mode', 'kind', 'type', 'crowd', 'beds', 'span']) // ALONE：答案自己就看得懂，不寫名字
const FOLD = ['org', 'unit', 'size', 'beds', 'crowd', 'age', 'type', 'total', 'rent'] // 電腦排不下的時候，照這個順序收進「更多」
const rank = ({ id }) => (ORDER.indexOf(id) + 99) % 99, plain = (x) => x.name.replace(/<i.*?<\/i>/, '')
const glyph = (k) => LAYERS[k] ? `<i class="glyph" style="background:${LAYERS[k][2]}" aria-hidden="true">${LAYERS[k][1]}</i>` : k === 'spot' ? '<i class="glyph price"></i>' : k === 'jam' ? '<i class="glyph" style="background:#c2410c" aria-hidden="true">塞</i>' : ''
let laid = [], amount = '' // laid：現在排出來的；amount：有幾筆（只比租金的是幾區，一區裡是幾個社區）
function items() {
  const [get, mode] = from().split('-'), c = W().conds, small = phone(), cond = (id) => ({ id, name: glyph(id) + (c[id].short ?? c[id].name()) }), pick = (p) => ({ ...p, set: (v) => { p.set(v); redo() } }), subs = SUB().map((p) => ({ ...pick(p), must: true }))
  const ways = small && mode ? [{ id: 'own', name: '怎麼來', must: true, list: [['buy', '自己買'], ['rent', '當二房東']], now: get, set: (v) => switchTo(`${v}-${mode}`) }, { id: 'mode', name: '怎麼租', must: true, list: [['any', '不限'], ['day', '日租'], ['month', '月租']], now: mode, set: (v) => switchTo(`${get}-${v}`) }] : []
  const price = { id: 'price', name: `<i class="glyph" style="background:var(--accent);color:var(--on-accent)" aria-hidden="true">${renting() ? '租' : '價'}</i>${renting() ? '租金' : '房價'}`, price: true }, group = (id, name) => ({ id, name, items: [price, ...Object.keys(c).filter((k) => c[k].layer && groupOf(k) === id).map(cond)] }), near = group('near', '附近')
  near.items.splice(near.items.findIndex((x) => x.id === 'hsr') + 1, 0, { id: 'jam', name: `${glyph('jam')}國道塞車`, jam: true, list: SLOTS, now: state.block.jam, set: (v) => { state.block.jam = v; road = null; openJams(); tune(); show() } })
  const risk = { id: 'risk', name: '災害', items: [price, ...Object.keys(RISKS).filter((k) => k !== 'flood' || FLOOD_SIM).map((id) => ({ id, name: riskMark(id) + RISKS[id], risk: true }))] }
  const one = [...WAYS[from()].pick().filter((p) => small || p.id !== 'span').map(pick), ...house().filter((k) => !GROUP.floors[1].includes(k)).map(cond)]
  const some = Object.entries(GROUP).filter(([id]) => id !== 'let' || c.yield).map(([id, [name, l]]) => ({ id, name, items: l.filter((k) => k in c || (id === 'sub' && c.times)).map((k) => subs.find((p) => p.id === k) ?? cond(k)) })).filter((g) => g.items.length)
  return [...ways, near, group('far', '嫌惡設施'), risk, ...one, ...some].sort((a, b) => rank(a) - rank(b))
}
// 換做法：在一區裡就留在那一區
const switchTo = (way) => { if (!inside()) return change(way); state.from = way; enterPlace(place.town, false) }
// 這一區沒有的，按鈕還是在，寫著沒有，不是壞掉
const lacks = (x) => !inside() ? '' : x.risk ? zone().risk.includes(x.id) ? '' : x.id === 'salt' ? '只有台北市有名冊' : '圖上沒有' : x.jam ? jammed() ? '' : '這一帶沒有列' : !W().conds[x.id]?.layer || inPlace(zone(), x.id) || (x.id === 'seen' && !visitors) ? '' : /^(lot|spot)$/.test(x.id) ? '這裡沒有資料' : FAR.has(x.id) ? '圖上沒有' : '附近沒有'
const isSet = (x) => x.items ? x.items.some(isSet) : x.must || x.risk || x.price || x.jam ? false : x.list ? x.id === 'span' ? x.now !== 3 : !!x.now : used(x.id)
// 只是畫在地圖上，沒有拿來篩
const isLit = (x) => x.price ? !quiet() : x.jam ? !!jam() : x.risk ? risky().includes(x.id) : x.items ? x.items.some((i) => !i.price && isLit(i)) : !!W().conds[x.id]?.layer && x.id in on()
function face(x) {
  if (x.items) { const l = x.items.filter(isSet), more = l.length ? l.length > 1 ? `${l.length} 項` : plain(l[0]) /* 一組的名字一直在，不換成裡面那一個的 */ : x.id === 'risk' && risky().length ? risky().length > 1 ? `${risky().length} 種` : RISKS[risky()[0]] : ''; return `<span>${x.name}</span>${more && ` <b>${more}</b>`}` }
  if (x.risk || x.price || x.jam) return `<span>${x.name}</span>`
  const v = !x.list ? says(x.id).replace('走路 ', '') : x.id === 'beds' && x.now ? `${[...x.now].join('、')} 房${x.now.includes('4') ? '以上' : ''}` : x.multi && x.now.length > 1 ? `${x.now.length} 種` : x.list.find(([k]) => String(k) === String(x.now))[1]
  return v === '不限' ? `<span>${x.name}</span><b class="vh">不限</b>` : `<span${ALONE.has(x.id) && !(x.id === 'type' && x.now.length > 1) ? ' class="vh"' : ''}>${x.name}</span> <b>${v}</b>`
}
// 手機打開的那一個，數字寫在底下，不寫兩次
const dress = (b, x) => { b.className = `tile${isSet(x) ? ' on' : isLit(x) ? ' lit' : ''}${lacks(x) ? ' none' : ''}`; b.innerHTML = phone() && x.id === state.tile ? `<span>${x.name}</span>` : face(x); if (x.risk || x.price) b.setAttribute('aria-pressed', isLit(x)) }
const chip = (x) => { const b = document.createElement('button'); b.type = 'button'; b.id = `t-${x.id}`; dress(b, x); b.onclick = () => press(x, true); return b }
const seek = () => { const box = $('.tiles'), now = $(`#t-${state.tile}`), edge = $('.out', box) ? 68 : 16; if (now?.offsetWidth && (now.offsetLeft < box.scrollLeft + edge || now.offsetLeft + now.offsetWidth > box.scrollLeft + box.clientWidth - 20)) box.scrollLeft = now.offsetLeft - edge }
let folded = []
function tune() {
  if (direct && !towns.length) return // 直接打開某一區的：那一區讀好才知道有哪些條件，先排會把剛才打開的那一組忘掉
  const box = $('.tiles'), left = box.scrollLeft, small = phone(), all = items(), group = small && all.find((x) => x.items && x.id === state.block.group), span = $('.span'), years = small ? null : WAYS[from()].pick().find((p) => p.id === 'span')
  span.hidden = !years; if (years) { span.innerHTML = years.list.map(([v, text]) => `<option value="${v}"${v === years.now ? ' selected' : ''}>${text}</option>`).join(''); span.onchange = () => { years.set(span.value); redo(); focus('.span') } }
  const lay = (l) => { laid = l; const rest = small ? 0 : l.findIndex((x) => rank(x) > 97); box.replaceChildren(...l.flatMap((x, i) => i && i === rest ? [document.createElement('hr'), chip(x)] : chip(x))) }
  if (!group) state.block.group = ''; lay(group ? group.items : all)
  if (group) { const b = document.createElement('button'); Object.assign(b, { type: 'button', className: 'tile out', onclick: () => { const was = state.tile; state.block.group = state.tile = ''; turned(was); focus(`#t-${group.id}`) } }); b.setAttribute('aria-label', '回到全部的條件'); box.prepend(b) }
  let list = all, more = null; const stay = state.tile === 'more' ? folded : [], out = (x) => isSet(x) && !stay.includes(x.id) // 選好的排到外面；正開著「更多」的時候先不動，不然剛選的那一格會從手底下不見
  if (!small) for (const x of FOLD.map((id) => all.find((i) => i.id === id)).filter(Boolean).sort((a, b) => out(a) - out(b))) {
    if (box.scrollWidth <= box.clientWidth) break
    more ??= { id: 'more', name: '更多', items: [] }; more.items.push(x); more.items.sort((a, b) => rank(a) - rank(b)); list = list.filter((i) => i !== x); const at = list.filter((i) => rank(i) < 98).length; lay([...list.slice(0, at), more, ...list.slice(at)])
  }
  folded = more?.items.map((x) => x.id) ?? []
  if (!laid.some((x) => x.id === state.tile)) state.tile = more?.items.some((x) => x.id === state.tile) ? 'more' : ''
  for (const x of laid) if (!x.risk && !x.price) $(`#t-${x.id}`).setAttribute('aria-expanded', x.id === state.tile)
  box.scrollLeft = left; seek(); edit()
}
// 點一個條件：打開，再點一次收起來。手機點開設施就從預設值篩，沒動過拉桿的，再點一次（tapped）跟著拿掉；往下滑收起來的留著
function press(x, tapped) {
  if (x.price) { hush(); dress($('#t-price'), x); return inside() ? show() : update() } // 手機的
  const was = state.tile, start = W().conds[x.id]?.start, undo = tapped && phone() && was === x.id && start && on()[x.id] === start, retry = (x.id === 'seen' && missed) || (x.risk && (inside() ? !place.hazard : !veils[`${x.id}-${isDark()}`])); missed = false
  if (x.risk && !(retry && isLit(x))) hazy(x.id) // 手機：點一下打開，再點一下拿掉；上一次沒讀到的，再點是重讀
  if (x.items && phone()) { state.block.group = x.id; const l = x.items.filter((i) => !i.price); state.tile = (l.find(isSet) ?? l.find(isLit) ?? (/near|far/.test(x.id) ? null : l[0]))?.id ?? ''; if (x.id === 'risk' && !risky().length) hazy(state.tile); $('.tiles').scrollLeft = 0 } else state.tile = was === x.id && !retry && !x.risk ? '' : x.id
  if (undo) delete on()[x.id]
  turned(was, undo); const now = $(`#t-${state.tile || x.id}`) ?? $('.tiles .out')
  if (state.tile && !phone()) return focus($('.edit :checked') ?? $('.edit :is(input, select)') ?? now)
  focus(now); if (phone() && now) { const box = $('.tiles'); box.scrollTo({ left: now.offsetLeft - (box.clientWidth - now.offsetWidth) / 2, behavior: still.matches ? 'auto' : 'smooth' }) } // 不用 scrollIntoView：那張還在往上滑，會把整頁一起捲走
}
const shut = () => road && phone() ? ride(null) : press(laid.find((x) => x.id === state.tile))
// 手機打開一層就畫在地圖上，設施從它的預設值開始篩；拉回不限的，換別的、收起來就拿掉
const lift = (k) => { if (phone() && k === 'jam') flow(false); if (phone() && W().conds[k]?.layer && !used(k)) delete on()[k] }
function turned(was, undo) {
  const k = state.tile, c = W().conds[k], sifts = undo || (phone() && c?.start && !(k in on())); if (was !== k) lift(was); road = null; if (phone()) { if (c?.layer) on()[k] ??= c.start ?? loose(c); if (k === 'jam' && !jam()) flow(true) }
  slide(tune); if (sifts || !inside()) update(); else { legend(); show() }
}
// 底下那張的高度變了：從原來的位置滑過去，不要一格就換掉；地圖跟著挪，看著的地方不會被蓋住
let slid = -1e4
function slide(act) {
  const s = $('.tune'), was = s.hidden ? null : s.offsetTop, room = land.clientHeight - cover(), full = tall; slid = performance.now(); act(); if (!phone() || tall || full || !towns.length) return
  const d = was === null || s.hidden ? 0 : was - s.offsetTop, less = room - (land.clientHeight - cover()); if (d && !still.matches) for (const e of [s, $('.panel'), $('.legend')]) e.animate({ transform: [`translateY(${d}px)`, 'none'] }, { duration: 220, easing: 'ease-out' })
  if (isHome && !(inside() && leasing())) { if (Math.abs(less) > (inside() ? 100 : 0)) home() } else if (Math.abs(less) > 100) fly({ ...view, y: view.y + less / 2 * view.k })
}
// 總價、每坪拉的是第幾格，只有這個地方用得到的那幾格（build.mjs 算好的），最後一格是不限。看全台時照畫面正中間的縣市。已經拉好的數字不在裡面就多一格，換一區意思不變
const region = () => inside() ? city?.c : near() && middle?.c, placed = () => (inside() && !city?.c ? place.town : county.find((c) => c.c === region()))?.l ?? ends
const local = (k) => { const c = W().conds[k], [lo, hi] = placed().slice(k === 'total' ? 0 : 2), top = loose(c), v = on()[k]; return Object.assign([...c.stops.filter((s) => s < top && ((s >= lo && s < hi) || s === v)), top], { hi }) }
const track = (c, l) => l ? [0, l.length - 1, 1] : c.range
function range(k, after) {
  const c = W().conds[k], i = document.createElement('input'), o = on(), l = c.stops && local(k), [min, max, step] = track(c, l)
  Object.assign(i, { type: 'range', id: `c-${k}`, min, max, step, className: c.max ? 'max' : '' }); i.value = l ? notch(l, o[k] ?? loose(c)) : o[k] ?? loose(c); i.setAttribute('aria-label', c.name())
  const say = () => { const at = (i.value - min) / (max - min); i.setAttribute('aria-valuetext', says(k)); i.style.setProperty('--at', at); after(at) }; i.stops = l; say()
  let wait = 0; i.addEventListener('input', () => { o[k] = l ? l[i.value] : +i.value; say(); cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { update(); if (state.sel) card() }) })
  i.onchange = () => { const box = $('.tiles'); if (!phone() && box.scrollWidth > box.clientWidth) { tune(); focus(`#c-${k}`) } } // 寫上數字的那一格變寬，排不下了
  return i
}
// 打開的那一個：名字、數字、有幾筆，底下是拉桿或選項
function edit() {
  const x = laid.find((i) => i.id === state.tile), box = $('.drop'), top = box.scrollTop, say = $('.say'), e = $('.edit'), small = phone(); $('.guests', box)?.remove(); if (!x || !jam()) road = null; jams.sel = road; $('.tune').classList.toggle('open', !!x); $('.tune').classList.toggle('riding', !!road); box.hidden = !x; e.className = `edit${road ? '' : x?.list || x?.risk ? ' line' : x?.id === 'size' && !renting() ? ' both' : ''}`; e.replaceChildren(); if (!x) return
  const c = W().conds[x.id], b = $(`#t-${x.id}`), tour = small && x.id === 'seen' && !!visitors; box.classList.toggle('tour', tour); box.setAttribute('aria-label', plain(x)); say.hidden = !!road || !!x.items
  say.innerHTML = `<span>${lacks(x) || (x.jam ? jams.list && !(jammed() >> SLOTS.findIndex(([k]) => k === x.now) & 1) ? '這一帶沒有列' : forecast() : x.risk ? '災害<small class="hint">可多選</small>' : !small && c ? c.name() : c?.layer && x.id !== 'spot' ? '走路' : plain(x))}${x.multi ? '<small>可多選</small>' : ''}</span><b${c ? ' aria-hidden="true"' : ''}></b>${tour ? '' : small ? '<button type="button" class="sold"></button>' : '<span class="sold"></span>'}`; many(); if (small && !tour) $('.sold').onclick = () => enter('list')
  if (tour) { const s = guestRow(), i = box.prepend(s) ?? $(':checked', s).parentNode; s.scrollLeft = i.offsetLeft - (s.clientWidth - i.offsetWidth) / 2 }
  if (road) ticket(e)
  else if (x.items) { e.append(...x.items.map((m) => item(m, x))); if (x.id === 'risk') e.insertAdjacentHTML('beforeend', '<a class="brief" href="#risk">範圍怎麼看 ›</a>'); if (x.id === 'floors') e.insertAdjacentHTML('beforeend', '<p class="small">透天是整棟，算在沒電梯，不看樓層。</p>') }
  else if (x.list) { options(x, e); if (x.jam) aloud(e) }
  else if (x.risk) { e.innerHTML = '<p class="key"></p><button type="button" class="brief">怎麼看 ›</button>'; $('.brief').onclick = () => about('risk') }
  else {
    const h = document.createElement('div'), [min, max] = c.range, mark = (v) => `${tidy(v)}${c.unit === '%' ? '' : ' '}${c.unit}`, l = c.stops && local(x.id), ends = c.open ? ['不限', c.text(max).replace('走路 ', '')] : [c.least ?? (c.max ? mark(l?.[0] ?? min) : '不限'), c.least ? '不限' : `${mark(l?.hi ?? max)}${c.unit === '%' ? ' ' : ''}以上`]
    if (!c.layer) { h.className = 'hist'; h.setAttribute('aria-hidden', 'true'); e.append(h) }
    e.append(range(x.id, (at) => { $('b', say).textContent = says(x.id).replace('走路 ', ''); dress(b, x); tint(h, c, at) })); e.insertAdjacentHTML('beforeend', `<div class="ends" aria-hidden="true"><span>${ends[0]}</span><span>${ends[1]}</span></div>`); if (x.id === 'seen' && !visitors) e.insertAdjacentHTML('beforeend', wait()); if (x.id === 'size' && !renting()) e.append(whichArea(true)); grow()
  }
  if (!small) box.style.left = `${Math.max(12, Math.min($('.tune').clientWidth - box.offsetWidth - 12, b.offsetLeft - 4))}px`; box.scrollTop = top
}
const many = () => { const m = $('.sold'); if (m) { m.textContent = free() || !amount ? '' : `符合 ${amount}${phone() && hits.length ? ' ›' : ''}`; m.disabled = !hits.length; m.hidden = !m.textContent } } // 什麼都沒篩的時候不寫：那是全台的總數，跟打開的這一個沒有關係（使用者 2026-12-30：「46.4萬筆放在那裏意義不明」）
// 有幾個地方、幾筆：手機底下那張的第一行，和打開條件時的右上角
function tell(some, sold) {
  if (leasing() && zone().list.length) { amount = `${int(sold)} 份租約`; $('.sum p').innerHTML = `<b>${amount}${some ? '符合' : ''}</b><span>${some && barring() || '畫面上'}</span>`; $('.go').disabled = !hits.length && where !== 'list'; $('.wipe').hidden = free(); return many() }
  const n = inside() ? `${int(hits.length)} 個社區` : `${hits.length} 區`, deal = sold === false ? '' : sold >= 1e4 ? `${fmt(sold / 1e4)} 萬${unit()}` : `${int(sold)} ${unit()}`, bare = inside() && !zone().list.length; amount = bare ? '' : inside() ? n : deal ? deal + (renting() ? '租約' : '成交') : n
  $('.sum p').innerHTML = bare ? `<b>${place.town.t}</b><span>只看得到週邊</span>` : `<b>${n}${some ? '符合' : ''}</b><span>${some && barring() ? barring() : city ? whereAt() : inside() && !some ? place.town.t : ''}${inside() && !some ? '・' : ''}${city && some ? '' : deal}</span>`; $('.go').disabled = !hits.length && where !== 'list'; $('.wipe').hidden = free(); many()
}
// 選項底下那一句，選了才寫；手機寫在資料來源那一頁
const HINT = { reg: MAYBE, type: `離最近的門牌 ${APART} 公尺以上。用門牌的位置算的，不是保證。`, crowd: '拿掉登錄過同一層 3 戶以上的門號。沒看到的不代表戶數少。', org: '實價登錄寫的，有也不一定有警衛。' }, about = (id) => { enter('src'); $(`#${id}`).scrollIntoView() }
function options(x, e) {
  const s = document.createElement('div'); s.className = 'seg'; s.setAttribute('role', x.multi ? 'group' : 'radiogroup'); s.setAttribute('aria-label', plain(x)); s.innerHTML = x.list.map(([v, text]) => `<label><input type="${x.multi ? 'checkbox' : 'radio'}" name="e-${x.id}" value="${v}"${(x.multi && v ? x.now.includes(v) : String(v) === String(x.now)) ? ' checked' : ''}>${text}</label>`).join('')
  for (const r of all('input', s)) r.onchange = () => { x.set(r.value); focus(`[name=e-${x.id}][value="${r.value}"]`) }
  e.append(s); e.insertAdjacentHTML('beforeend', x.id === 'mode' ? `<a class="brief" href="/rules${WAYS[from()].law}">${WAYS[from()].brief} ›</a>` : !HINT[x.id] || (x.id === 'type' ? !x.now.includes('d') : !phone() && !x.now) ? '' : !phone() ? `<p class="small">${HINT[x.id]}</p>` : x.id === 'reg' ? '<a class="brief" href="/rules#reg">不是保證 ›</a>' : `<button type="button" class="brief">${x.id === 'type' ? '不是<wbr>保證' : '怎麼看'} ›</button>`)
  const b = $('button.brief', e); if (b) b.onclick = () => about(x.id)
}
// 點開的一段國道：平日、週六、週日各幾點塞
function ticket(e) {
  const { r, h, w, a, b, q, m, t } = road, d = document.createElement('div'); d.className = 'road'
  d.innerHTML = `<header><p><b tabindex="-1">國道${r}號${h ? '高架' : ''}${w}，${m ? jamSpot(road) : `${a}到${b}`}</b><span>${q ? '出口回堵・' : ''}${forecast()}</span></p><button type="button" class="x" aria-label="關閉">×</button></header><dl>${[['平日', t.am, t.pm], ['週六', t.sat], ['週日', t.sun]].map(([n, ...l]) => `<div><dt>${n}</dt><dd>${l.filter(Boolean).join('、').replaceAll('、', '<br>') || '<i>沒列</i>'}</dd></div>`).join('')}</dl>`
  $('.x', d).onclick = shut; e.append(d)
}
// 地圖上點得到的那幾段，給讀屏器念
function aloud(e) {
  const [x, y, u, v] = inside() ? place.box : [view.x, view.y, view.x + field.w * view.k, view.y + field.h * view.k], l = (jams.list ?? []).filter((o) => o.t[jam()] && o.box[0] < u + 10 && o.box[1] < v + 10 && o.box[2] > x - 10 && o.box[3] > y - 10); if (l.length) e.insertAdjacentHTML('beforeend', `<ul class="vh">${l.map((o) => `<li>${jamRoad(o)}${o.w}，${o.m ? jamSpot(o) : `${o.a}到${o.b}`}，${o.t[jam()]}</li>`).join('')}</ul>`)
}
// 一組裡的一個。圖層有開關：打開就看得到位置，拉桿從預設值開始，拉回最左邊就只看位置、不篩；災害可以一起開
function item(x, g) {
  const c = W().conds[x.id], o = on(), lit = x.risk || x.price || x.jam ? isLit(x) : x.id in o, switched = x.risk || x.price || x.jam || c?.layer, d = document.createElement('div'), top = document.createElement(switched ? 'label' : 'div'), slider = !x.risk && !x.price && !x.list && (lit || !switched); d.className = 'lay'
  top.innerHTML = `<span>${x.name}</span>${lacks(x) ? `<small>${lacks(x)}</small>` : ''}${slider ? '<b aria-hidden="true"></b>' : ''}`; d.append(top)
  if (switched) top.append(toggle(x.id, lit, () => { if (x.price) hush(); else if (x.risk) hazy(x.id); else if (x.jam) flow(!lit); else if (lit) delete o[x.id]; else o[x.id] = c.start ?? loose(c) }))
  if (x.jam && lit) { options(x, d); d.insertAdjacentHTML('beforeend', `<p class="small">${forecast()}</p>`); aloud(d) } else if (x.list && !x.jam) options(x, d); if (slider) { if (x.id === 'seen') guestMenu(d); d.append(range(x.id, () => { const b = $('b', top); b.textContent = says(x.id); b.className = used(x.id) ? '' : 'none'; dress($(`#t-${g.id}`), g) })); if (x.id === 'size' && !renting()) top.after(whichArea()) }
  return d
}
// 坪數看權狀還是室內：拉好的數字留著，換一種看差多少
const whichArea = (tight) => { const d = document.createElement('div'); options({ id: 'inner', name: '哪一種坪數', list: [['', tight ? '權狀' : '權狀坪數'], ['1', tight ? '室內' : '室內坪數']], now: inner() ? '1' : '', set: (v) => { const was = used('size') && on().size; state.block.inner = !!v; delete on().size; if (was) on().size = Math.min(was, W().conds.size.range[1]); redo() } }, d); return d.firstChild }
function toggle(id, now, act) { const i = document.createElement('input'); Object.assign(i, { type: 'checkbox', id: `a-${id}`, checked: now, onchange: () => { act(); redo(); focus(`#a-${id}`) } }); i.setAttribute('role', 'switch'); return i }
// 分布圖：三十根以內，跟拉桿對齊。房子的條件數成交，其他的數有幾區
const kinds = () => { const { type, beds } = state.block; return Array.from({ length: 15 }, (_, i) => (!type || type.includes('eph'[Math.floor(i / 5)])) && (!beds || beds.includes(i % 5))) }
function spread(k, l) {
  const c = W().conds[k], [min, max, step] = track(c, l), steps = Math.round((max - min) / step), n = Math.min(30, steps), out = Array(n).fill(0), { beds, span } = state.block, bar = (v) => Math.max(0, Math.min(n - 1, Math.floor((v - min + (c.max ? -.5 : .5) * step) / (max - min) * n)))
  // 一根代表幾格、一格多寬不一定一樣，除過才比得出高低；最後「以上」那一格當作跟前一格一樣寬
  const wide = Array(n).fill(0), gap = (j) => l ? j < 1 ? l[1] - l[0] : j < steps ? l[j] - l[j - 1] : gap(j - 1) : 1, put = (v) => { const b = bar(v); out[b] += 1 / wide[b] }; for (let j = 0; j <= steps; j++) wide[bar(min + j * step)] += gap(j)
  if (!house().includes(k)) { for (const t of towns) { const v = c.get(t); if (v !== null) put(v) } return out }
  if (renting() && !inside()) {
    if (!fetched([LET])) return null; const b = planes.get(LET), { type } = state.block, of = b[{ rent: 1, size: 2, age: 3 }[k] ?? 4]
    for (let i = 0; i < of.length; i++) { const h = b[0][i] >> 4 & 3; if (b[0][i] >> 6 === kind() && of[i] < 255 && (!type || type.includes('eph'[h])) && (!c.least || (h < 2 && (h === 0) === (k === 'lift')))) put(k === 'rent' ? of[i] * 1000 : of[i]) } return out
  }
  if (c.least) { for (const g of zone().list) if (liftOf(g) === k && g.k !== 'h' && kin(g)) for (const s of g.s) if (storey(s[1]) < Infinity && s[5] === kind()) put(storey(s[1])); return out }
  if (leasing()) { for (const g of zone().list) if (kin(g)) for (const s of g.s) if (s[5] === kind()) { const v = k === 'age' ? g.age : s[c.of]; if (v !== null) put(v) } return out }
  if (inside()) { for (const g of zone().list) if (kin(g)) for (const s of g.s) { const v = k === 'age' ? g.age : s[c.of]; if (v !== null && (v || k === 'age') && s[0] >= 36 - span * 12 && (!beds || beds.includes(Math.min(4, s[3])))) put(l ? notch(l, v) : v) } return out }
  if (!fetched([SOLD])) return null
  const { bin, core } = planes.get(SOLD), ok = alike(), [shift, mask, none] = { total: [21, 63, 63], age: [15, 63, 63], size: [8, 127, 127], unit: [0, 255, 255] }[k], to = l && c.stops.map((s) => notch(l, s))
  const area = l && region(); let i = 0; for (const t of towns) for (const end = i + (t.s[2] ?? 0); i < end; i++) { const v = bin[i], x = k === 'size' && inner() ? core[i] || none : v >>> shift & mask; if ((!area || t.c === area) && x !== none && ok(i)) put(to ? to[x] ?? max : x) }
  return out
}
function grow() {
  const h = $('.edit > .hist'), i = $(`#c-${state.tile}`), l = h && spread(state.tile, i.stops); if (!l) return
  const m = Math.max(...l, 1); h.innerHTML = l.map((n) => `<i style="height:${n ? Math.max(4, n / m * 100) : 0}%"></i>`).join(''); tint(h, W().conds[state.tile], (i.value - i.min) / (i.max - i.min))
}
const tint = (h, c, at) => [...h.children].forEach((e, j, l) => { const x = (j + .5) / l.length; e.className = (c.max ? x <= at : x >= at) ? '' : 'past' })
addEventListener('pointerdown', (e) => { if (!phone() && state.tile && !e.target.closest('.drop, .tiles')) shut() })
const legendSeen = () => {
  const old = $('.legend .round'), far = !near() && gaze(), say = far ? `<span>受訪旅客去過${phone() ? '' : '幾'} %</span>${state.block.land ? `<i class="hot"></i>${phone() ? '比其他人常去' : '比其他旅客常去'}` : ''}` : seeing() || (inside() && shownLayers().includes('seen')) ? '<i></i>受訪旅客去過幾 %，圈越大越多' : ''
  if ((old?.say ?? '') === say) return; old?.remove(); if (!say) return; const e = document.createElement('li'); e.className = 'round'; e.say = say; e.innerHTML = say; $('.legend').prepend(e)
}

/* ---------- 手機的畫面 ---------- */
// 平常是地圖，底下一張裡有幾筆和一排條件；選到一個地方，那張換成那個地方。清單在同一張裡往上拉開，地圖還看得到，再拉就滿版；來源、細節是蓋上來的整頁。返回鍵一次退一層
let where = 'map', tall = false, opener
function screen(next = 'map') {
  where = phone() ? next : 'map'; if (where !== 'list') tall = false
  const page = $({ area: '.card', saved: '.saved', src: '.panel' }[where] ?? 'none'), t = phone() && sel(), list = where === 'list', body = $('.body')
  $('.tune').hidden = !!t; $('.spot').hidden = !t; if (!t) seek(); $('.panel').dataset.part = where; body.classList.toggle('pulled', list); body.classList.toggle('tall', tall); $('.go').setAttribute('aria-expanded', list); $('.go').textContent = list ? '收起' : '清單'
  for (const s of ['.panel', '.card']) $(s).classList.toggle('open', page === $(s))
  for (const e of [$('.bar'), ...body.children]) e.inert = page ? e !== page : tall && e.matches('.map, .legend')
  if (list) table()
  if (where === 'src') { $('.head h2').textContent = '說明和資料來源'; $('.note').hidden = true }
  if (page || list) $('.scroll').scrollTop = 0
  member?.screen(where)
}
const mark = (how, next, key) => { state.sel = key; history[how]({ at: next, sel: key }, '', W().path); screen(next); card(); if (inside()) show() }
function enter(next) {
  opener = document.activeElement; const was = state.tile
  slide(() => { if (next === 'list' && was) { state.tile = state.block.group = ''; lift(was); tune() } mark('pushState', next, state.sel) }) // 清單拉開就把條件收起來，地圖才看得到
  if (next === 'list') focus('.go'); else focus({ area: '.card h2', saved: '.saved h2' }[next] ?? '.panel h2')
}
addEventListener('popstate', async () => {
  const { at: next, sel: key } = history.state ?? {}, t = here(); if (t !== (inside() ? place.town : undefined)) { if (!t) leavePlace(false); else if (!await enterPlace(t, false)) return }
  if (!phone()) return; slide(() => mark('replaceState', next ?? 'map', key ?? '')); if (where === 'map') focus(opener?.isConnected ? opener : state.sel ? '.spot h2' : `#t-${state.tile || laid[0].id}`) })
$('.go').onclick = () => { if (where === 'list') history.back(); else enter('list') }; $('.panel .x').onclick = () => history.back(); $('.wipe').onclick = () => { clear(); focus(laid[0] && `#t-${laid[0].id}`) }
$('.legend').onclick = (e) => { const a = e.target.closest('a'); if (!a || a.target) return; if (phone()) { e.preventDefault(); about('credits') } else if (state.sel) pick(null) } // 電腦的細節蓋在清單上，先收起來才看得到來源
wide.onchange = () => { state.tile = state.block.group = ''; screen(); redo(); home(true) }
// 手指在底下那張往上、往下、往左右拉。拉完放手的那一下不算按
function swipe(s, act) {
  let at = null, pulled = false
  s.addEventListener('pointerdown', (e) => { pulled = false; at = e.target.closest('.tiles, .edit') ? null : [e.clientX, e.clientY] })
  s.addEventListener('pointerup', (e) => { if (!at || !phone()) return; const x = e.clientX - at[0], y = e.clientY - at[1], far = Math.abs(x) > Math.abs(y); at = null; if (Math.max(Math.abs(x), Math.abs(y)) < 36) return; pulled = true; act(far ? x < 0 ? 'left' : 'right' : y < 0 ? 'up' : 'down') })
  s.addEventListener('click', (e) => { if (pulled) { pulled = false; e.stopPropagation(); e.preventDefault() } }, true)
}
const stretch = (v) => slide(() => { tall = v; screen('list') })
swipe($('.tune'), (to) => { if (to === 'up') { if (where !== 'list') { if (hits.length) enter('list') } else if (!tall) stretch(true) } else if (to === 'down') { if (tall) stretch(false); else if (where === 'list') history.back(); else if (state.tile) shut() } })
swipe($('.spot'), (to) => { if (to === 'up') enter('area'); else if (to === 'down') pick(null); else if (sel()) step(to === 'left' ? 1 : -1) })

// 走進一區看社區和週邊、退回來選區。一區一個檔，走進去才讀。網址：安盈選家一區一頁，安盈收租在後面加 ?at=縣市/鄉鎮
const slug = () => new URLSearchParams(location.search).get('at') ?? location.pathname.slice(1)
const here = () => towns.find((t) => t.s[0] === slug() && mapped(t))
let turn = 0, ahead = null
const again = () => { $('[role=status]').textContent = '社區沒有載入，請再按一次'; for (const b of all('.into')) ($('b', b) ?? b).textContent = '再試一次' }
// stay：放大、滑過去換的，畫面不動，也不多一筆上一頁
async function enterPlace(t, push = true, stay = false) {
  if (stay && coming === t) return false
  const now = ++turn, into = all('.into'), swap = inside(), old = swap && t !== place.town && place, known = old && sides.find((p) => p.town === t); coming = t; busy(true); for (const b of into) { b.disabled = true; $('b', b)?.replaceChildren('讀取中'); if (!$('b', b)) b.textContent = '讀取中' }
  const early = ahead, round = ringed().catch(() => null), got = ready?.t === t && ready.way === from() && ready.got.catch(() => file(t)); ahead = ready = null; let d = known, w = null
  if (!renting() && have.has(area(t))) try { w = await whole(t.c); d = w.parts.find((p) => p.town === t) } catch { /* 存的讀不到，照沒下載的走 */ }
  if (!d) try { d = await early ?? await (got || file(t)) } catch { /* 下面說 */ }
  if (!known && !await round) d = null // 圈的中心沒讀到，也算沒讀到。已經亮著的隔壁不能等：點到的社區，下一行就要認得出是這一區的
  if (now !== turn) return false // 等的時候又走去別的地方
  coming = null; busy(false)
  if (!d) { t.lost = true; card(); again(); return false } // 沒讀到的，之後要用按的才再讀
  if (stay && !known && !(live() && host(facing()) === t)) { card(); return false } // 等的時候已經滑走
  state.block.at = t.s[0]; if (!swap) state.from = state.way // 打開的條件留著，看全台、看一區是同一排
  const jump = early || isle(t) || (swap && (place.town === t || isle(place.town))); // 不用飛的：換做法、直接打開網址、位置跟選區不一樣的金門和馬祖
  if (isle(t) || (place && isle(place.town))) wipe(); t.lost = false; plans = {}; afar = false; city = w ?? (renting() ? RENTAL : null); place = w ? d : known || unpack(d, t); looked = ''; if (old) packs.set(old.town, Promise.resolve(old)); else packs.clear(); compose(w ? w.parts.filter((p) => p !== place) : old && (stay || known) ? [old, ...sides.filter((p) => p !== place)].slice(0, 40) : []); if (abroad()) { missed = false; if (visitors) { relook(); come = null } else wantSeen() } WAYS.blocks.at(t); if (!renting()) for (const p of w?.parts ?? [place]) member?.mark(p); state.sel = ''
  if (push) history.pushState({ at: 'map', sel: '' }, '', WAYS.blocks.path); else if (stay) history.replaceState({ at: 'map', sel: '' }, '', WAYS.blocks.path)
  held = !stay; change('blocks'); screen(); held = false; if (stay) card(); else { if (jump || !swap || still.matches) { isHome = true; home(jump ? true : undefined) } else { isHome = false; show(); const v = view; setTimeout(() => { if (inside() && place.town === t && view === v) home() }, FADE) } /* 從隔壁來的：先在原地換成亮這一區，再飛過去 */ if (push) focus(phone() ? '.back' : '.up') } return true
}
function leavePlace(push = true, stay = false) {
  turn++; city = null; coming = null; busy(false); const t = place.town, far = isle(t) // 金門、馬祖的位置跟選區的地圖不一樣，直接到
  change(push ? state.from : Object.keys(WAYS).find((k) => siteOf(k) === siteOf(state.from) && WAYS[k].path === location.pathname) ?? state.from, !push); state.sel = stay || !phone() ? '' : keyOf(t)
  if (push) history.replaceState({ at: 'map', sel: state.sel }, '', W().path); else document.title = W().title
  $('.here').hidden = true; screen(); card(); isHome = false; if (stay) return show(); go(t, far || undefined); if (push) focus(phone() ? '.spot h2' : '.hits tbody button')
}
for (const s of ['.up', '.back']) $(s).onclick = () => leavePlace()
// 換做法：網址、標題、地圖、條件、卡片一起換，選到的地方不變
function change(way, first) {
  state.way = way; const w = W(), l = from().split('-')
  for (const r of all('.ways input')) r.checked = l.includes(r.value)
  $('.rule').innerHTML = lines(city && from() === 'home' ? '成交過符合條件的房子，那個社區就亮起來。筆數和清單算的是畫面上看得到的，看得到整個城市就是整個城市。' : w.rule); $('.ask h1').textContent = city && !leasing() ? w.h1.replace(place.town.t, city.c) : w.h1
  if (leasing()) $('.here').hidden = true; else if (inside()) { const l = city ? city.parts.map((p) => p.town) : [place.town], sum = (i) => l.reduce((n, t) => n + (t.s[i] ?? 0), 0), name = city ? city.c : place.town.t; $('.here').textContent = zone().list.length ? `${name}有 ${int(sum(2))} 筆成交畫在地圖上${sum(3) ? `，另外 ${int(sum(3))} 筆沒有門牌位置，不在裡面` : ''}。` : `${name}的成交太少，或沒有門牌位置，地圖上沒有社區，只看得到週邊。`; $('.here').hidden = false }
  $('.up').hidden = !inside(); for (const s of ['.map', '.legend']) $(s).classList.toggle('in', inside()); $('.bar > span').textContent = leasing() ? `租約：${term}` : inside() ? '成交：2023 年 12 月～2026 年 11 月' : '行情：2025 年 9 月～2026 年 8 月'
  if ('law' in w) { const a = $('.rules a'); a.href = `/rules${w.law}`; a.textContent = w.law ? `${l[1] === 'day' ? '日租' : '月租'}${w.brief} ›` : '日租和月租怎麼分？有什麼規定？ ›' }
  redo(); $('.scroll').scrollTop = 0
  if (!first) { document.title = w.title; history.replaceState(history.state, '', w.path) }
}
for (const r of all('.ways input')) r.onchange = () => {
  switchTo(`${$('[name=own]:checked').value}-${$('[name=mode]:checked').value}`)
}

/* ---------- 選到的地方 ---------- */
function go(t, now) {
  if (inside()) { isHome = false; const k = Math.min(view.k, phone() ? .045 : .035); return fly({ k, x: t.x - land.clientWidth * k / 2, y: t.z - (land.clientHeight - cover()) * k / 2 }) }
  isHome = false; if (!phone()) return fly(frame(county.find((c) => c.c === t.c).b, 80, 1), now)
  const b = t.bb, k = Math.min(3, Math.max(.7, Math.max(b.width, b.height) / land.clientWidth / .3)) // 山上的大、市區的小，都看得出形狀
  fly({ k, x: t.x[0] - land.clientWidth * k / 2, y: t.x[1] - (land.clientHeight - cover()) * k / 2 }, now)
}
function pick(t) {
  const key = t ? keyOf(t) : ''
  if (!phone()) { state.sel = key; if (inside()) show(); return card() }
  if (t) mark(state.sel || where === 'list' ? 'replaceState' : 'pushState', 'map', key); else if (history.state?.sel) history.back(); else if (state.sel) mark('replaceState', 'map', '')
}
function close() { const back = $('.card').contains(document.activeElement), i = rows.indexOf(sel()); pick(null); if (back) focus(all('.hits tbody button')[i] ?? '.hits button') }
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (state.tile && !phone()) shut(); else if (where !== 'map') history.back(); else if (state.sel) close() })
// 上一個、下一個：從地圖點的在同一個縣市裡翻，從清單點的照清單翻
const queue = () => state.within ? rows.filter((x) => x.c === state.within) : rows
const steps = (l, i) => `<button type="button" class="step" aria-label="上一個地方"${i > 0 ? '' : ' disabled'}></button><button type="button" class="step" aria-label="下一個地方"${i < l.length - 1 ? '' : ' disabled'}></button>`
const nth = (t, l, i) => i < 0 ? !inside() && (t.none === 'hatch' || areas().some((k) => W().conds[k].get(t) === null)) ? '資料不夠' : '不符合' : `${int(i + 1)}／${int(l.length)}`
function step(d) {
  const l = queue(), to = l[l.indexOf(sel()) + d]; if (!to) return; if (phone()) mark('replaceState', 'map', keyOf(to)); else pick(to); go(to)
  const at = phone() ? '.spot' : '.card', b = all(`${at} .step`)[d < 0 ? 0 : 1]; focus(b.disabled ? `${at} h2` : b)
}
// 清單換了（飛到了、隔壁區讀好了）：打開著的那一個，第幾個和上一個下一個跟著換，其他不動
function recount() { const t = sel(), box = $(phone() ? '.spot' : '.card'), n = t && $('.nth', box); if (!n) return; const l = queue(), i = l.indexOf(t); n.textContent = nth(t, l, i); all('.step', box).forEach((b, j) => { b.disabled = j ? i >= l.length - 1 : i <= 0 }) }
const veil = (on) => { for (const e of [...all('.ask > :not(h1)'), $('.panel')]) e.inert = on } // 電腦的細節蓋住左邊那一欄；大標題留給讀屏器
const flip = (box) => all('.step', box).forEach((b, i) => { b.onclick = () => step(i ? 1 : -1) })
// 手機底下那一張：名字、四個數字、上一個下一個，往上拉看細節
function spot(t) {
  const s = $('.spot'), c = W().conds, l = queue(), i = l.indexOf(t), into = !inside() && mapped(t), none = /hatch|reg/.test(t.none) || (!inside() && cols(4).every((k) => c[k].get(t) === null)) ? why(t) : ''
  s.innerHTML = `<header><div class="who"><h2 tabindex="-1">${called(t)}</h2><small><span class="nth">${nth(t, l, i)}</span>${t.key ? `・${TYPES[t.k]}${leasing() ? '' : `・${t.now.length} 筆`}` : ''}</small></div>${steps(l, i)}<button type="button" class="x" aria-label="關閉">×</button></header>
    <div class="facts">${none ? `<p class="why">${none}</p>` : cols(4).map((k) => { const v = c[k].get(t), no = used(k) && !(v !== null && passes(k, v)); return `<p${no ? ' class="no"' : ''}><span>${c[k].short ?? c[k].name()}${no ? '<span class="vh">（不符合）</span>' : ''}</span><b>${v === null ? '－' : `${c[k].cell(v)}<small>${c[k].unit}</small>`}</b></p>` }).join('')}</div>
    <div class="acts"><button type="button" class="more-of${into ? ' plain' : ''}">${t.key ? `<span class="few">看更多 ›</span><span>${leasing() ? '每一份租約、附近、嫌惡設施' : '附近、嫌惡設施、每一筆成交'} ›</span>` : into ? '看更多' : '看更多 ›'}</button>${into ? `<button type="button" class="more-of into">${INTO(t)} ›</button>` : ''}</div>`; s.classList.toggle('two', into); if (into) $('.into', s).onclick = () => enterPlace(t)
  flip(s); $('.x', s).onclick = () => pick(null); $('.more-of', s).onclick = () => enter('area'); if (inside() && !leasing()) member?.star($('header', s), t)
}
const INTO = (t) => own() ? '看社區' : sub() && t.s[5] ? '看租約' : '看週邊'
const TABS = { area: '這一區', sum: '算一算' }
function card() {
  const t = sel(), a = $('.card'), top = a.dataset.of === state.sel ? $('.pane', a)?.scrollTop : 0, l = queue(), i = l.indexOf(t); $('.sel').setAttribute('d', t?.d ?? ''); if (phone() && t) spot(t)
  a.hidden = !t || (phone() && where !== 'area'); a.dataset.of = state.sel; if (!phone() && !member?.over()) veil(!a.hidden); if (a.hidden) return // 電腦的蓋在清單上
  const tabs = W().fields ? `<div class="gut"><div class="seg" role="radiogroup" aria-label="看什麼">${Object.entries(TABS).map(([k, n]) => `<label><input type="radio" name="tab" value="${k}"${k === state.tab ? ' checked' : ''}>${n}</label>`).join('')}</div></div>` : ''
  a.innerHTML = `${phone() ? `<header class="gut"><h2 tabindex="-1">${called(t)}</h2><button type="button" class="x" aria-label="關閉">×</button></header>` : `<header class="gut"><button type="button" class="x list-back">清單</button><small class="nth">${nth(t, l, i)}</small>${steps(l, i)}</header><h2 class="gut" tabindex="-1">${called(t)}</h2>`}${tabs}<div class="pane gut" tabindex="0" role="group"></div>`
  $('.x', a).onclick = () => phone() ? history.back() : close(); flip(a); if (inside() && !leasing()) member?.star($('header', a), t)
  for (const r of all('[name=tab]', a)) r.onchange = () => { state.tab = r.value; pane() }
  pane(); $('.pane', a).scrollTop = top
}
// 自己住沒有分頁
function pane() { const p = $('.pane'), tab = W().fields ? state.tab : 'area'; p.scrollTop = 0; p.setAttribute('aria-label', TABS[tab]); const t = sel(); ({ area: AREA[state.way], sum })[tab](t, p); if (tab === 'area' && !inside()) { if (abroad() && visitors) seenIn(t, p); walk(t, p) } }
function seenIn(t, p) {
  const i = towns.indexOf(t), l = visitors.list.filter((o) => o.t === i && pct(o) >= 1).sort((a, b) => pct(b) - pct(a)), who = guestName()
  p.insertAdjacentHTML('beforeend', `<h3 class="cap">外國客去過的景點</h3>${l.length ? `<ul class="nearby">${l.slice(0, 5).map((o) => `<li><i style="background:${LAYERS.seen[2]}">景</i><span>${o.n}</span><b>${pct(o)}%</b></li>`).join('')}</ul>` : ''}<p class="small">${l.length ? `受訪的${who}旅客裡去過的比例，2025 年。${l.length > 5 ? `<a href="/attractions">另外 ${l.length - 5} 個看排行</a>` : ''}` : `這裡沒有 1% 以上受訪${who}旅客去過的景點。`}</p>`)
}

// 走進那一區的按鈕；畫斜線、沒有上色的先說為什麼
function walk(t, p) {
  const say = t.none && `<p class="say">${{ hatch: '地圖上畫斜線：', bare: '地圖上沒有上色：', reg: '地圖上沒有上色：' }[t.none]}${why(t)}。</p>`
  if (!mapped(t)) { p.insertAdjacentHTML('beforeend', `<p class="small">${t.s[3] * 2 > t.s[2] ? '這一區的成交多半沒有門牌位置，看不到各個社區。' : '這一區的成交太少，看不到各個社區。'}</p>`); return p.insertAdjacentHTML('afterbegin', say || '') }
  const b = document.createElement('button'); Object.assign(b, { type: 'button', className: 'swap into', innerHTML: `<span><small>${own() ? '這一區的社區' : sub() && t.s[5] ? '每個門牌的月租、週邊' : '捷運、醫院、學校、嫌惡設施、災害'}</small>${own() ? `${int(t.s[1])} 個有成交` : sub() && t.s[5] ? `${int(t.s[5])} 份租約` : `${t.t}的週邊`}</span><b>${INTO(t)} ›</b>`, onclick: () => enterPlace(t) }); p.prepend(b); p.insertAdjacentHTML('afterbegin', say || '')
}
// 沒有數字的原因，一個條件一句；還沒篩的看上色用的那一個
const beds = (n, y) => lack(n, '份租約', span(y)), stay = (t) => t.b[0] ? `登記的民宿只有 ${t.b[0]} 家，不到 ${FEW} 家不列` : '沒有登記的民宿'
const any = (what) => `${wanted().map((k) => TYPES[k]).join('、')}的${what}，或很多在同一棟`
const flat = (t) => { const a = leased(t); return `${TYPES[a]}${t[a][0] >= FEW ? `樓上的租約不到 ${FEW} 份，算不出每坪` : lack(t[a][0], a === 'h' ? '筆成交' : PRICED)}` }, let1 = (t) => { const a = leased(t); return sole() || t[a][3] >= FEW ? `${TYPES[a]}${beds(t[a][3], t[a][6])}` : any(`租約都不到 ${FEW} 份`) }
const paid = (t) => { const q = t.q[sublet(t)][state.sub.n - 2]; return sole() ? `${layer(t)}${beds(q[0], q[2])}` : any(` ${state.sub.n} 房租約都不到 ${FEW} 份`) }, part = (t) => `${ROOMS[state.sub.as]}${beds(t[state.sub.as][0], t[state.sub.as][2])}`
const WHY = { years: (t) => sole() ? `${TYPES[sole()]}${lack(t[sole()][0], sole() === 'h' ? '筆成交' : PRICED)}` : any(`成交都不到 ${FEW} 筆`), rev: stay, inns: stay, nights: stay, adr: stay, pay: let1, rent: let1, lease: (t) => rent(t) ? `${TYPES[leased(t)]}一年不到 ${FEW} 份租約` : let1(t), yield: (t) => rent(t) ? flat(t) : let1(t), floor: paid, room: part, times: (t) => floor(t) ? part(t) : paid(t) }
function why(t) {
  if (t.none === 'reg') return `${t.t}還沒有登記的民宿`
  if (picky() && t.cnt === null) { const n = renting() ? t.s[5] : t.s[2], what = renting() ? '租約' : '成交'; return !n ? renting() ? '近一年沒有寫了門牌的租約' : '近三年的成交太少' : state.block.lone && !renting() ? '成交沒有門牌位置，算不出離別棟多遠' : used('spot') ? '算得出車位價錢的地方太少' : used('lot') && t.s[1] ? `${t.c}沒有公布停車場在哪裡` : `${what}沒有門牌位置，算不出走路幾分鐘` }
  const c = W().conds, keys = areas(), k = (keys.length ? keys : [lead()]).find((k) => c[k].get(t) === null); return WHY[k]?.(t) ?? '資料不夠'
}

const row = (k, v, s) => `<dt>${k}</dt><dd>${v}${s ? `<small>${s.replaceAll(' ', '\u00a0').replace('\u00a0×', ' ×')}</small>` : ''}</dd>` // 數字不跟單位分開，只在標點後面、乘號前面折
// 沒有數字的原因：一筆都沒有、太少，或集中在同一棟
const PRICED = '筆樓上的成交算得出單價', span = (y) => y === 3 ? '近三年' : '一年', leases = (n, y) => `${y === 3 ? '近三年' : '近一年'} ${int(n)} 份租約`
const lack = (n, what, span = '一年') => n < 0 ? `很多是同一棟的${what === PRICED ? '成交' : what.slice(1)}，不列` : n ? `${span}只有 ${n} ${what}，太少不列` : `${span === '一年' ? '這一年' : span}沒有${what.slice(1)}`
function minsu(t) {
  if (inn(t)) return ''
  const c = county.find((x) => x.c === t.c)
  return `<p class="say">${t.b[0] ? `${t.t}只有 ${t.b[0]} 家登記的民宿，太少，不列收入。` : `${t.t}沒有登記的民宿${c.k < FEW ? `，全${t.c}也只有 ${c.k} 家` : ''}。`}</p>`
}
const income = (t) => { const b = inn(t); return b ? row('一間房一年收', `${fmt(b[4])} 萬元`, `住滿 ${int(b[2] * 3.65)} 晚 × 每晚 ${int(b[3])} 元，2025 年`) + row('登記的民宿', `${int(b[0])} 家`, `${int(b[1])} 間房`) : '' }
// 成交幾筆、各種房子多少錢；沒有剛好選一種的，有行情的都列
const prices = (t) => (t.cnt === null ? '' : row(picky() ? '符合的成交' : '成交', `${int(t.cnt)} 筆`, state.block.span === 1 ? '近一年' : '近三年')) + (sole() ? [sole()] : wanted().filter((k) => t[k][0] >= FEW)).map((k) => {
  const h = t[k], q = t.k[k], tall = k === 'h', what = tall ? '透天總價' : `${TYPES[k]}每坪`
  return h[0] >= FEW ? row(what, `${tall ? int(h[2]) : fmt(h[1])} 萬元`, `${tall ? `每坪 ${fmt(h[1])} 萬元，含土地` : `一半落在 ${fmt(q[0])}～${fmt(q[1])} 萬元`}・${tall ? '' : '樓上 '}${int(h[0])} 筆${newer(t, k)}`) : row(what, '－', lack(h[0], tall ? '筆成交' : PRICED))
}).join('')
const cap = (s) => `<h3 class="cap">${s}</h3>`, first = (t) => state.way === 'buy-any' ? '' : `${cap('買之前先看')}<dl>${prices(t)}</dl>`
const AREA = {
  blocks(t, p) { p.innerHTML = sheet(t, row, t.of) },
  home(t, p) {
    const { years, pop, kid, old } = W().conds, n = pop.get(t), y = years.get(t)
    p.innerHTML = `<dl>${prices(t)}${y === null ? '' : row(years.name(), `${fmt(y)} 年`, sole() ? '' : `用${TYPES[liked(t)]}算${liked(t) === 'h' ? '' : '，30 坪'}`)}${
      row('所得中位數', `${fmt(t.i / 10)} 萬元`, '2023 年報稅的，比實際領的少')}${row('人口', `${int(t.n)} 人`, n ? `五年${n < 0 ? '減少' : '增加'} ${fmt(Math.abs(n))}%` : '跟五年前差不多')}${
      row('0～14 歲', `${fmt(kid.get(t))}%`)}${row('65 歲以上', `${fmt(old.get(t))}%`)}</dl>`
  },
  // 不限：先看房子，再看兩種租法，要試算各自進去
  'buy-any'(t, p) { p.innerHTML = `${cap('買之前先看')}<dl>${prices(t)}</dl>`; both(t, p) },
  'rent-any'(t, p) { p.innerHTML = ''; both(t, p) },
  'buy-month'(t, p) {
    const a = leased(t), k = t[a], r = rent(t), c = cost(t), y = WAYS['buy-month'].conds.yield.get(t), tall = a === 'h'
    p.innerHTML = `${first(t)}${cap('租給長住的人')}<dl>${r ? row(`${TYPES[a]}整間月租`, `${int(r)} 元`, `${tall || !ping(t) ? '' : `大約 ${int(ping(t))} 坪・`}${leases(k[3], k[6])}`) : row('整間月租', '－', let1(t))}${
      y ? row('一年租金占房價', `${fmt(y)}%`, `同樣大小買下來大約 ${int(c)} 萬元；租滿 12 個月，還沒扣花費`) : r ? row('一年租金占房價', '－', flat(t)) : ''}</dl>`
      + bars('不同房子，整間租一個月（元）', [...Object.entries(TYPES).map(([k, name]) => [name, t[k][3], t[k][5], t[k][6]]), ['獨立套房', ...t.u]])
    if (inn(t)) swap(p, 'buy-day', '看日租', '登記的民宿', `一間房一年收 ${fmt(t.b[4])} 萬元`)
  },
  'buy-day'(t, p) {
    const [out, town] = t.z.map((z) => z[0] >= FEW && z)
    p.innerHTML = `${first(t)}${cap('做日租，買到再登記民宿')}${minsu(t)}<dl>${income(t)}${out && town ? row('透天，非都市土地', `${int(out[1])} 萬元`, `${out[0]} 筆；都市土地 ${int(town[1])} 萬元，${town[0]} 筆`) : ''}</dl>` + months(t) + lands(t)
    if (rent(t)) swap(p, 'buy-month', '看月租', `${TYPES[leased(t)]}整間租出去`, `一個月大約 ${int(rent(t))} 元`)
  },
  'rent-day'(t, p) {
    const a = leased(t), k = t[a], r = rent(t), h = wholeRent(t), b = inn(t)
    p.innerHTML = `${cap('做日租，要登記民宿')}${minsu(t)}<dl>${income(t)}${r ? row(`${TYPES[a]}整間月租`, `${int(r)} 元`, leases(k[3], k[6])) : row('整間月租', '－', let1(t))}${h && a !== 'h' ? row('透天整棟月租', `${int(h)} 元`, leases(t.h[3], t.h[6])) : ''}${
      h && b ? row('4 間房一年收', `${int(b[4] * 4)} 萬元`, `是透天一年房租的 ${fmt(b[4] * 4e4 / (h * 12))} 倍，還沒扣花費`) : ''}</dl>` + months(t) + lands(t)
    if (times(t)) swap(p, 'rent-month', '看月租', `租 ${layer(t)}，分租 ${state.sub.n} 間${ROOMS[state.sub.as]}`, `收的是付的 ${fmt(times(t))} 倍`)
  },
  'rent-month'(t, p) {
    const f = floor(t), r = room(t), n = state.sub.n, as = ROOMS[state.sub.as], q = t.q[sublet(t)][n - 2], g = t[state.sub.as]
    p.innerHTML = `${cap('分租給長住的人')}<dl>${f ? row(`租 ${layer(t)}`, `${int(f)} 元`, leases(q[0], q[2])) : row(`租 ${n} 房${n === 4 ? '以上' : ''}`, '－', paid(t))}${
      r ? row(`分租一間${as}`, `${int(r)} 元`, leases(g[0], g[2])) : row(`分租一間${as}`, '－', lack(g[0], '份租約', span(g[2])))}${
      f && r ? row(`${n} 間都租出去`, `${int(n * r)} 元`, `是付給房東的 ${times(t).toFixed(2)} 倍，還沒扣花費`) : ''}</dl>`
      + bars('一間房租一個月（元）', [['雅房', ...t.r], ['分租套房', ...t.g], ['獨立套房', ...t.u]])
    if (inn(t)) swap(p, 'rent-day', '看日租', '登記的民宿', `一間房一年收 ${fmt(t.b[4])} 萬元`)
  }
}
function both(t, p) {
  for (const mode of ['month', 'day']) { const d = document.createElement('div'), way = state.way.replace('any', mode); AREA[way](t, d); for (const b of all('.swap', d)) b.remove(); p.append(d); swap(d, way, '算一算', mode === 'month' ? '月租' : '日租', '收多少才打平', () => { state.tab = 'sum' }) }
}
function swap(p, way, act, a, b, before) {
  const s = document.createElement('button'); s.type = 'button'; s.className = 'swap'; s.innerHTML = `<span><small>${a}</small>${b}</span><b>${act} ›</b>`
  s.onclick = () => { before?.(); change(way); focus('.card h2') }; p.append(s)
}
function months(t) {
  const c = county.find((x) => x.c === t.c); if (!c.m.length) return ''
  const hi = Math.max(...c.m), lo = Math.min(...c.m)
  return `<figure><figcaption>${c.c}的民宿，2025 年每個月住滿多少（%）</figcaption><div class="year" role="img" aria-label="${c.m.map((v, i) => `${i + 1} 月 ${Math.round(v)}%`).join('、')}">${c.m.map((v, i) => `<div>${v === hi || v === lo ? `<span>${Math.round(v)}</span>` : ''}<i style="height:${v / 40 * 52}px"></i><span>${i + 1}</span></div>`).join('')}</div></figure>`
}
const lands = (t) => t.o?.slice(0, 4).some(Boolean) ? bars('登記的民宿在哪種土地（家，有的同時算兩種）', t.o.map((n, i) => [LANDS[i], n && FEW, n]), 1) + '<p class="small">這只看得出民宿在哪種地區，不能判斷一塊地能不能登記。全台登記的民宿有 35% 在「其他」。</p>' : ''
function bars(title, list, least = 2) {
  const l = list.filter((x) => x[1] >= FEW), m = Math.max(...l.map((x) => x[2])), old = l.filter((x) => x[3] === 3).map((x) => x[0]).join('、')
  return l.length < least ? '' : `<figure><figcaption>${title}</figcaption><div class="kinds">${l.map(([n, , v]) => `<span>${n}</span><i style="width:${v / m * 100}%"></i><b>${int(v)}</b>`).join('')}</div></figure>${old && `<p class="small">${old}一年不到 ${FEW} 份租約，取近三年的。</p>`}`
}

/* ---------- 算一算 ---------- */
// 預設值：房價、房租、每晚收用這一區的數字，花費是假設的；使用者填過的，換一區也留著。both：四種做法共用同一格
const FIELDS = {
  price: { name: '房價', unit: '萬元', of: (t) => day() ? price(t) : cost(t), hint: (t) => (day() ? price : cost)(t) === null ? '這一區的資料不夠' : day() || leased(t) === 'h' ? '這一區透天的中位數' : `這一區${TYPES[leased(t)]}，${int(ping(t))} 坪`, ph: '例如 1,000' },
  down: { name: '自備款', unit: '%', of: () => 30, hint: () => '第三間房以上最多貸四成', ph: '例如 30', both: true },
  rate: { name: '房貸利率', unit: '%', of: () => 2.36, hint: () => '2026 年 11 月新房貸的平均', ph: '例如 2.4', both: true },
  years: { name: '貸幾年', unit: '年', of: () => 30, ph: '例如 30', both: true, need: true },
  pay: { name: '付給房東的月租', unit: '元', of: (t) => day() ? wholeRent(t) : floor(t), hint: (t) => day() ? '這一區整棟透天的中位數' : `這一區 ${layer(t)}的中位數`, ph: '例如 25,000' },
  years2: { name: '租約幾年', unit: '年', of: () => 3, hint: () => '裝潢要在這幾年裡攤完', ph: '例如 3', both: true, need: true },
  fit: { name: '裝潢和家具', unit: '萬元', of: () => sub() ? day() ? 100 : state.sub.as === 'r' ? 15 : 60 : day() ? 200 : 40, hint: () => sub() ? '押金不算在裡面' : '分 10 年攤', ph: '例如 100' },
  rooms: { get name() { return state.way === 'rent-month' ? '分租幾間' : '幾間房' }, unit: '間', of: () => day() ? 4 : state.sub.n, ph: '例如 4', need: true },
  adr: { name: '每晚收', unit: '元', of: (t) => inn(t)?.[3], hint: () => '這一區 2025 年平均', ph: '例如 2,500' },
  cost: { name: '每住一晚要花', unit: '元', of: () => 600, hint: () => '清潔、備品、平台抽成', ph: '例如 600' },
  let: { name: '一年租出', unit: '個月', of: () => 11, ph: '例如 11', need: true },
  fix: { name: '每月固定花費', unit: '元', of: () => day() ? 10000 : 3000, hint: () => sub() ? day() ? '水電、保險' : '水電、網路' : day() ? '水電、保險、稅' : '管理費、保險、稅', ph: '例如 3,000' }
}
const slot = (k) => FIELDS[k].both ? k : `${state.way}-${k}`
const shown = (k, t) => state.typed[slot(k)] ?? FIELDS[k].of(t)?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? ''
const read = (k, t) => { const s = shown(k, t).replaceAll(',', '').trim(), v = Number(s); return s === '' || !(v >= 0) || (FIELDS[k].need && !v) ? null : v }
function sum(t, p) {
  p.innerHTML = `<div class="ans" aria-live="polite"></div>${W().fields.map((k) => { const f = FIELDS[k]; return `<div class="field"><label for="f-${k}">${f.name}${f.hint ? `<small>${f.hint(t)}</small>` : ''}</label><div class="box"><input id="f-${k}" inputmode="decimal" autocomplete="off" placeholder="${f.ph}"><span>${f.unit}</span></div></div>` }).join('')}<p class="small">打平是一年收的錢剛好付完${sub() ? '房租' : '房貸'}、裝潢和花費；${buy() ? '自備款' : '押金'}和所得稅沒有算進去。裝潢和花費是假設的，請改成你自己的。</p>`
  for (const k of W().fields) { const i = $(`#f-${k}`, p); i.value = shown(k, t); i.oninput = () => { state.typed[slot(k)] = i.value; answer(t) } }
  answer(t)
}
function answer(t) {
  const v = Object.fromEntries(W().fields.map((k) => [k, read(k, t)])), need = W().fields.filter((k) => v[k] === null), a = $('.ans')
  if (need.length) { a.innerHTML = `<p><strong>－</strong></p><p class="note">填上${need.map((k) => `「${FIELDS[k].name}」`).join('')}就會算</p>`; return }
  // 每個月付給銀行或房東的錢；裝潢自己買的分 10 年、二房東在租約裡攤完
  const loan = v.price * 1e4 * Math.max(0, 1 - v.down / 100), i = v.rate / 1200, n = v.years * 12
  const pay = buy() ? (i ? loan * i / (1 - (1 + i) ** -n) : loan / n) : v.pay
  const year = 12 * (pay + v.fix) + v.fit * 1e4 / (sub() ? v.years2 : 10), paid = `${sub() ? '房租' : '房貸'}一個月付 ${int(pay)} 元`
  if (day()) {
    const night = v.rooms * (v.adr - v.cost), x = Math.ceil(year / night), avg = inn(t) && Math.round(t.b[2] * 3.65)
    if (night <= 0 || x > 365) { a.innerHTML = `<p><strong>${night <= 0 ? '每晚收的沒有比花的多，住再滿也打不平' : '365 晚都住滿，也打不平'}</strong></p><p class="note">一年要付 ${int(year)} 元，${paid}</p>`; return }
    a.innerHTML = `<p><strong>每間房一年要住滿 ${x} 晚才打平</strong></p><p class="note">大約一個月 ${Math.max(1, Math.round(x / 12))} 晚，${paid}</p>${ruler(x / 365, `打平 ${x} 晚`, avg && avg / 365, `${t.t}的民宿平均 ${avg} 晚`, 'nights', `一年 365 晚的尺：打平 ${x} 晚${avg ? `，${t.t}的民宿平均 ${avg} 晚` : ''}`)}`
  } else {
    const x = year / v.let / (sub() ? v.rooms : 1), r = sub() ? room(t) : rent(t), top = Math.max(x, r ?? 0) * 1.25, what = sub() ? `${t.t}一間${ROOMS[state.sub.as]}` : `${t.t}的${TYPES[leased(t)]}`
    a.innerHTML = `<p><strong>${sub() ? '每間' : '月租'}收到 ${int(x)} 元才打平</strong></p><p class="note">${paid}，一年租出 ${v.let} 個月</p>${ruler(x / top, `打平 ${int(x)} 元`, r && r / top, `${what}大約 ${int(r ?? 0)} 元`, '', `打平要收 ${int(x)} 元${r ? `，${what}大約 ${int(r)} 元` : ''}`)}`
  }
}
const at = (r, half) => `left:clamp(${half}rem,${Math.min(100, r * 100)}%,calc(100% - ${half}rem))`
const ruler = (x, a, y, b, scale, label) => `<div class="ruler" role="img" aria-label="${label}"><span class="need" style="${at(x, 3.4)}">${a}</span><div class="ruler__bar ${scale}"><i style="width:${x * 100}%"></i></div>${y ? `<div class="ruler__mark" style="left:${Math.min(100, y * 100)}%"></div><span class="avg" style="${at(y, 6)}">${b}</span>` : ''}</div>`

/* ---------- 開始 ---------- */
// 收藏清單要等登入完才有，重新整理就從地圖開始
const back = (next) => next === 'saved' || (next === 'area' && !state.sel) ? 'map' : next
// 清掉：這一頁的條件全部回到不限；every 是每一頁
function clear(every) {
  state.tile = state.block.group = ''
  for (const way of every ? Object.keys(FIRST) : [from()]) state.on[way] = Object.fromEntries(FIRST[way].map((k) => [k, loose(WAYS[way].conds[k])]))
  Object.assign(state.block, { inner: false, type: '', lone: false, org: '', crowd: false, kind: 0, beds: '', span: 3, reg: false, jam: '' }); redo()
}
// 條件先畫出來，數字到了再畫地圖與清單；手機重新整理的時候，剛才打開的地方和那一頁還在
const load = (f, o) => fetch(f, o).then((r) => r.ok ? r : Promise.reject(new Error(`${f} ${r.status}`))), get = (f) => load(f).then((r) => r.json()), raw = async (f) => new Uint8Array(await (await load(f)).arrayBuffer())
// 直接打開某一區的網址：那一區的檔跟總表一起讀，到齊之前先不畫，才不會閃一下「選哪一區」
const direct = /^[a-z-]+\/[a-z-]+$/.test(slug()) && location.pathname + location.search !== W().path, asked = $('.ask h1').textContent, arrived = () => document.body.classList.remove('arriving')
if (direct) { document.body.classList.add('arriving'); ahead = renting() ? leaseOf(slug()) : stocked.then(() => have.has(slug().split('/')[0]) ? null : get(`/blocks/${slug().replace('/', '-')}.json`)); ahead.catch(() => {}) }
let loaded; member?.start({ loaded: new Promise((r) => { loaded = r }), phone, free, clear, redo, sel, enter, enterPlace: (t) => { if (renting()) { const to = from().replace('rent', 'buy'); if (inside()) state.from = to; else change(to) } return enterPlace(t) }, get, towns: () => towns, place: () => inside() && !leasing() ? place : null, parts: () => inside() && !leasing() ? scene.parts : [], show: () => show(), screen: () => screen(), veil, open: (g, moved) => { state.within = ''; if (phone()) mark(moved ? 'replaceState' : 'pushState', 'map', g.key); else { state.sel = g.key; card(); show() } go(g); focus(phone() ? '.spot h2' : '.card h2') } })
screen(); change(state.way, true); if (direct) $('.ask h1').textContent = asked
Promise.all([get('/towns.json'), state.way === 'home' ? [] : get('/dots.json'), stocked]).then(async ([d, p]) => {
  ({ towns, county, l: ends } = d); grid = new Set(d.base); if (d.lease) term = d.lease.map((m) => `${m.slice(0, 4)} 年 ${+m.slice(5)} 月`).join('～'); dots = p; sweep().catch(() => {}); shelved(); draw(); update(); home(true); loaded?.()
  const { at: next, sel: key } = history.state ?? {}, t = here()
  if (t) { state.sel = t.c + t.t; if (await enterPlace(t, false)) { if (phone() && (key || (next && next !== 'map'))) { state.sel = key ?? ''; if (!sel()) state.sel = ''; screen(back(next)); lens = null; redo(); if (state.sel) go(sel()) } return arrived() } arrived(); $('.ask h1').textContent = W().h1; document.title = W().title; history.replaceState(null, '', W().path); screen(); redo(); again(); return go(sel()) } // 那一區讀不到就停在選區
  arrived(); if (location.hash === '#credits') return phone() ? about('credits') : $('#credits').scrollIntoView() // 別頁的頁尾連過來看資料來源
  if (!phone()) return
  state.sel = key ?? ''; if (!sel()) state.sel = ''; screen(back(next)); card(); if (state.sel) go(sel())
}, () => { arrived(); for (const s of ['.head h2', '.sum p']) $(s).textContent = '資料沒有載入，請重新整理這一頁' })
