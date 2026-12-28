// 畫面：地圖、條件與結果、選到的地方、試算。每一頁比什麼、規定怎麼寫都在 ways.js；數字是 data/make.mjs 算好的兩個 json。
// 電腦：條件和清單在左邊，選到的地方浮在地圖上。手機：地圖佔滿，底下只有一排條件，清單、規定、細節點了才整頁打開
import { CHECK, FEW, LANDS, LAW, ROOMS, TYPES, WAYS, cost, deal, floor, fmt, house, inn, int, kind, layer, lines, loose, newer, price, rent, room, state, tall, times, unit, whole } from './ways.js'
import { GROUPS, LAYERS, RISKS, groupOf, inPlace, inRisk, match, paint, prepare, prepareRisk, riskKey, sheet, shades, title } from './blocks.js'
const $ = (s, root = document) => root.querySelector(s), all = (s, root = document) => [...root.querySelectorAll(s)]
state.way = document.body.dataset.way
const member = null // 登入版出檔時，build.mjs 把這一行換成 import
const FIRST = Object.fromEntries(Object.entries(state.on).map(([k, o]) => [k, Object.keys(o)])) // 每一頁一開始列哪幾個條件
// 調過的條件、填過的數字、打過的勾：同一個分頁裡重新整理、換頁都還在，關掉就沒了。改了這幾樣的長相就換一個名字
const KEEP = ['block', 'on', 'live', 'flat', 'sub', 'typed', 'ticked', 'tab', 'tile'], BOX = 'estate-3'
try { const old = JSON.parse(sessionStorage.getItem(BOX)); if (old) for (const k of KEEP) state[k] = old[k] ?? state[k]; else member?.kept() } catch { /* 瀏覽器不給存就用一開始的 */ }
for (const n of ['visibilitychange', 'pagehide']) addEventListener(n, () => { try { sessionStorage.setItem(BOX, JSON.stringify(Object.fromEntries(KEEP.map((k) => [k, state[k]])))) } catch { /* 同上 */ } })
const W = () => WAYS[state.way], on = () => state.on[state.way], day = () => state.way.endsWith('day'), buy = () => state.way.startsWith('buy')
let towns = [], county = [], dots = [], hits = [], place = null // place：正在看哪一區的社區
const inside = () => state.way === 'blocks'
const keyOf = (t) => t.key ?? t.c + t.t, sel = () => (inside() ? place.list : towns).find((t) => keyOf(t) === state.sel), called = (t) => t.key ? title(t) : t.c + t.t
const wide = matchMedia('(min-width: 900px) and (min-height: 480px)'), phone = () => !wide.matches, still = matchMedia('(prefers-reduced-motion: reduce)') // 跟 site.css 的斷點一樣
const focus = (s) => (typeof s === 'string' ? $(s) : s)?.focus({ preventScroll: true })

/* ---------- 地圖 ---------- */
const land = $('.land'), names = $('.names'), canvas = $('canvas'), ink = canvas.getContext('2d')
let view = { x: 0, y: 0, k: 1 }, isHome = true, base = 1, groups = [], flight = 0 // 左上角的座標、一像素是幾單位；是不是正在看整個台灣、那時的一像素；縣市（新竹縣市、嘉義縣市各合成一塊）
const TAIWAN = [20, 60, 2790, 3930], full = () => inside() ? place.box : TAIWAN, SPOT = { 馬祖: [900, 60], 金門: [330, 700], 台北: [2270, 330], 新北: [2560, 620], 基隆: [2560, 250], 新竹: [1800, 760], 桃園: [1880, 500] } // 名字擺哪裡，沒有列的擺正中間
const svg = (n, a = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e }
const short = (c) => c === '連江縣' ? '馬祖' : c.replace(/[縣市]$/, '')
function draw() {
  const g = svg('g')
  for (const { c, b } of county) { const s = short(c), o = groups.find((x) => x.s === s), a = o?.b ?? b, u = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; if (o) o.b = u; else groups.push({ s, b: u, n: 0 }) }
  for (const o of groups) o.x = SPOT[o.s] ?? [(o.b[0] + o.b[2]) / 2, (o.b[1] + o.b[3]) / 2]
  for (const t of towns) { t.el = svg('path', { d: t.d, class: 't' }); t.el.t = t; t.zone = groups.find((o) => o.s === short(t.c)); g.append(t.el) }
  $('.sel').before(g, svg('path', { d: county.map((c) => c.d).join(''), class: 'county' }))
}
const near = () => view.k < (phone() ? base * .62 : 3.2) // 放大到分得出鄉鎮市區
// 手機底下那條蓋住地圖多高（橫放時在旁邊，沒有蓋住）
function cover() { if (!phone()) return 0; const m = land.getBoundingClientRect(), p = $(state.sel ? '.spot' : '.tune').getBoundingClientRect(); return p.left < m.right - 1 ? Math.max(0, m.bottom - p.top) : 0 }
function show(moving) {
  const { clientWidth: w, clientHeight: h } = land; if (!w) return
  for (const s of [land, names]) s.setAttribute('viewBox', `${view.x} ${view.y} ${w * view.k} ${h * view.k}`)
  $('#hatch').setAttribute('patternTransform', `scale(${view.k}) rotate(45)`)
  $('.all').hidden = isHome || inside(); names.replaceChildren(); if (inside()) return paintBlocks(w, h, moving); if (!moving) label(w, h - cover()); points(w, h)
}
const layers = () => Object.keys(W().conds).filter((k) => W().conds[k].layer && inPlace(place, k)), shownLayers = () => phone() ? layers().filter((k) => used(k) || (state.block.group !== 'house' && state.tile === k)) : layers().filter((k) => k in on())
// 正在看哪一種災害範圍：手機是打開的那一格，電腦是按下去的那一個
const risk = () => { const k = phone() ? state.block.group === 'risk' && state.tile : state.block.risk; return place.risk.includes(k) ? k : '' }
// 手指還在動的時候只搬動畫好的那張圖，停下來才重畫：街道很多，舊手機一秒畫不了幾次
let drawn = null, settle = 0
function paintBlocks(w, h, moving) {
  clearTimeout(settle)
  if (moving && drawn) {
    const x = (drawn.x - view.x) / view.k, y = (drawn.y - view.y) / view.k, f = drawn.k / view.k
    if (Math.max(x, y, w - x - w * f, h - y - h * f) < 110) { canvas.style.transform = `translate(${x}px, ${y}px) scale(${f})`; settle = setTimeout(show, 90); return } // 邊上空出太多就先補一次
  }
  canvas.style.transform = ''; drawn = { ...view }; const r = Math.min(devicePixelRatio || 1, 2); if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r) }
  const shown = shownLayers(); paint(ink, place, view, w, h, r, { shown, set: shown.filter((k) => k in LAYERS && used(k)), sel: state.sel, hits, risk: risk(), taken: phone() ? [[w / 2, 26, w / 2, 30], [w / 2, h - cover() + 20, w / 2, 32]] : [[30, 80, 34, 84]] })
}
// 字的大小固定，放得下才寫：先寫縣市（手機連同符合幾個），放大到一個程度換成鄉鎮市區
function label(w, h) {
  const px = view.k, size = (near() ? 13 : 12) * px, boxes = []; names.setAttribute('font-size', size)
  const list = near() ? towns.map((t) => ({ s: t.t, x: t.x, hit: t.hit, t })).sort((a, b) => b.hit - a.hit || b.t.n - a.t.n)
    : phone() ? [...groups].sort((a, b) => b.n - a.n) : groups.map(({ s, x }) => ({ s, x }))
  for (const { s, x: [x, y], hit, n } of list) {
    const bw = (s.length + (n ? .4 + String(n).length * .6 : 0)) * size * .56, bh = size * .7
    if (x < view.x || y < view.y || x > view.x + w * px || y > view.y + h * px) continue
    if (boxes.some(([a, b, c]) => Math.abs(a - x) < bw + c && Math.abs(b - y) < bh * 2)) continue
    boxes.push([x, y, bw]); const e = svg('text', { x, y, class: hit ? 'hit' : n === 0 ? 'zero' : '' }); e.textContent = s; names.append(e)
    if (n) { const b = svg('tspan', { dx: size * .25 }); b.textContent = n; e.append(b) }
  }
}
// 日租的兩頁：每一家登記的民宿一個點，亮起來的地方換成反白的點。手機看全台時不畫，點太小只會讓地圖變灰
function points(w, h) {
  const r = devicePixelRatio || 1, off = !day() || (phone() && !near()); $('.legend .dots')?.toggleAttribute('hidden', off)
  canvas.width = w * r; canvas.height = h * r; if (off) return
  ink.scale(r, r)
  const css = getComputedStyle(document.documentElement), size = Math.min(3, Math.max(.9, 2.4 / Math.sqrt(view.k)))
  for (const hit of [false, true]) {
    ink.beginPath(); ink.fillStyle = css.getPropertyValue(hit ? '--on-accent' : '--fg3'); ink.globalAlpha = hit ? .85 : .55
    towns.forEach((t, i) => { if (t.hit !== hit) return
      const d = dots[i]; for (let j = 0; j < d.length; j += 2) { const x = (d[j] - view.x) / view.k, y = (d[j + 1] - view.y) / view.k; if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue; ink.moveTo(x + size, y); ink.arc(x, y, size, 0, 7) } })
    ink.fill()
  }
}
// 把一塊範圍放進看得到的地方；手機用滑過去的，使用者設定減少動態就直接到
function frame([x1, y1, x2, y2], pad = 12, min = 0) {
  const w = land.clientWidth - (inside() && !phone() ? 416 : 0), top = inside() && phone() ? 52 : 0, h = land.clientHeight - cover() - top, k = Math.max(min, (x2 - x1) / (w - pad * 2), (y2 - y1) / (h - pad * 2))
  return { k, x: (x1 + x2) / 2 - w * k / 2, y: (y1 + y2) / 2 - h * k / 2 - top * k }
}
function fly(to, now = !phone() || still.matches) {
  cancelAnimationFrame(flight); if (now) { view = to; return show() }
  const from = view, start = performance.now()
  // 第一格的時間可能比 start 早，不能是負的
  const step = (t) => { const p = Math.min(1, Math.max(0, t - start) / 320), e = 1 - (1 - p) ** 3; view = p < 1 ? { k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e } : to; show(p < 1); if (p < 1) flight = requestAnimationFrame(step) }
  flight = requestAnimationFrame(step)
}
function home(now) { if (!land.clientHeight) return; const to = frame(full()); isHome = true; base = to.k; fly(to, now) }
const closest = () => inside() ? .012 : .12
function zoom(f, cx = land.clientWidth / 2, cy = land.clientHeight / 2) {
  isHome = false; cancelAnimationFrame(flight)
  const k = Math.min(inside() ? base * 1.3 : Math.max(9, base), Math.max(closest(), view.k / f)); view = { k, x: view.x + cx * (view.k - k), y: view.y + cy * (view.k - k) }; show(inside())
}
new ResizeObserver(() => { if (!towns.length) return; if (isHome) home(true); else show() }).observe(land)
$('.zoom').onclick = (e) => { const z = e.target.dataset.z; if (z === '0') home(); else if (z) zoom(+z) }
$('.all').onclick = () => home()
land.addEventListener('wheel', (e) => { e.preventDefault(); if (towns.length) zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.offsetX, e.offsetY) }, { passive: false })
const fingers = new Map(); let moved = 0
land.onpointerdown = (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0 }
addEventListener('pointermove', (e) => {
  const old = fingers.get(e.pointerId); if (!old) return
  if (!e.buttons) return fingers.delete(e.pointerId) // 滑鼠在視窗外放開，收不到 pointerup
  const box = land.getBoundingClientRect(), now = [e.clientX, e.clientY]
  moved += Math.hypot(now[0] - old[0], now[1] - old[1])
  if (moved < 6) return
  if (fingers.size === 1) { // 中心不離開台灣，才不會滑到一片海
    const w = land.clientWidth * view.k / 2, h = (land.clientHeight - cover()) * view.k / 2, stay = (v, half, a, b) => Math.min(b, Math.max(a, v + half)) - half
    isHome = false; cancelAnimationFrame(flight); view = { k: view.k, x: stay(view.x - (now[0] - old[0]) * view.k, w, full()[0], full()[2]), y: stay(view.y - (now[1] - old[1]) * view.k, h, full()[1], full()[3]) }; show(inside())
  } else { const other = [...fingers].find(([id]) => id !== e.pointerId)[1], d = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]); zoom(d(now) / (d(old) || 1), (now[0] + other[0]) / 2 - box.x, (now[1] + other[1]) / 2 - box.y) }
  fingers.set(e.pointerId, now)
})
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => fingers.delete(e.pointerId))
land.onclick = (e) => {
  if (moved >= 6 || !towns.length) return
  if (inside()) { const m = land.getBoundingClientRect(), far = (g) => Math.hypot((g.x - view.x) / view.k - e.clientX + m.x, (g.z - view.y) / view.k - e.clientY + m.y) + (g.hit ? 0 : 12), l = place.list.filter((g) => !g.off || g.saved), g = l.reduce((a, b) => far(b) < far(a) ? b : a); state.within = ''; return pick(far(g) < 28 ? g : null) }
  if (phone() && !near()) { const g = countyAt(e); if (g) { isHome = false; fly(frame(g.b, 20, .7)) } return }
  state.within = e.target.t?.c ?? ''; pick(e.target.t ?? null)
}
// 手機看全台時鄉鎮只有幾個像素，點哪個縣市就放大到哪個縣市；台北、基隆這種小的，點到名字旁邊也算
function countyAt(e) {
  const m = land.getBoundingClientRect(), far = (g) => Math.hypot((g.x[0] - view.x) / view.k - e.clientX + m.x, (g.x[1] - view.y) / view.k - e.clientY + m.y), g = groups.reduce((a, b) => far(b) < far(a) ? b : a)
  return far(g) < 20 ? g : e.target.t?.zone ?? (far(g) < 44 ? g : null)
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => show())

/* ---------- 條件與結果 ---------- */
const used = (k) => k in on() && on()[k] !== loose(W().conds[k]) && !(inside() && W().conds[k].layer && !inPlace(place, k)), says = (k) => used(k) ? W().conds[k].text(on()[k]) : '不限'
const passes = (k, v) => W().conds[k].max ? v <= on()[k] : v >= on()[k]
// 清單和手機那張卡片列哪三個數字：正在篩的先，不夠再補
const cols = () => { if (inside()) return ['unit', 'total', phone() ? 'age' : layers().find(used) ?? 'age']; const a = Object.keys(on()); return [...new Set([...a.filter(used), ...a, ...phone() || !a.length ? Object.keys(W().conds) : []])].slice(0, 3) }
const redo = () => { conditions(); update(); card() }
let speak
function update() {
  if (!towns.length) return
  if (inside()) return updateBlocks()
  const w = W(), c = w.conds, keys = Object.keys(on()).filter(used), first = c[keys[0]], base = Object.keys(c)[0]; let few = 0
  for (const g of groups) g.n = first ? 0 : null
  // 什麼都還沒篩：不說哪裡符合，地圖照第一個條件的數字分四階，看得出行情
  const step = first ? null : quarters(towns.map(c[base].get), c[base].range[2])
  for (const t of towns) {
    const v = c[base].get(t), ok = first ? keys.map((k) => { const v = c[k].get(t); return v === null ? null : passes(k, v) }) : [v === null ? null : false]
    t.hit = ok.every(Boolean); t.none = ok.includes(null) && !(w.hatch && ok.includes(false)); // 畫斜線的那一頁只算別的條件都符合、就差這個數字的
    few += t.none; if (first) t.zone.n += t.hit; const look = `${t.hit ? 't hit' : step && v !== null ? `t s${step.filter((x) => v >= x).length}` : 't'}|${first && w.hatch && t.none ? 'url(#hatch)' : ''}`
    if (look !== t.look) { t.look = look; const [name, fill] = look.split('|'); t.el.setAttribute('class', name); t.el.style.fill = fill }
  }
  hits = first ? towns.filter((t) => t.hit).sort((a, b) => (first.get(a) - first.get(b)) * (first.max ? 1 : -1)) : [...towns].sort((a, b) => (c[base].get(b) !== null) - (c[base].get(a) !== null) || b.n - a.n)
  clearTimeout(speak); speak = setTimeout(() => { $('[role=status]').textContent = `${hits.length} 個鄉鎮市區${first ? '符合' : ''}` }, 400) // 手停下來才念，不要拉一格念一次
  $('.go').innerHTML = `<span>${first ? '符合' : '全部'}</span><b>${hits.length} 個${hits.length ? ' ›' : ''}</b>`; $('.go').disabled = !hits.length
  $('.note').textContent = !few ? '' : first ? w.few(few, keys) : `其中 ${few} 個${w.hatch ? '成交太少或集中在同一棟' : '的資料太少'}，沒有顏色`
  $('.legend').classList.toggle('scaled', !first)
  $('.legend').innerHTML = `${first ? '<li class="lit"><i></i>符合</li>' : `<li class="scale"><span>${c[base].short ?? c[base].name()}（${c[base].unit}）</span><i class="s0"></i>${step.map((x, i) => `${tidy(x)}<i class="s${i + 1}"></i>`).join('')}</li>`}${day() ? '<li class="dots"><i class="dot"></i>登記的民宿</li>' : ''}${first && w.hatch && few ? `<li><i class="hatch"></i>資料不夠</li>` : ''}<li><a href="#sources">資料來源</a></li>`
  if (!phone() || where === 'list') table()
  member?.changed(); show()
}
// 分四階的三個界線，照拉桿一格的大小取整
const quarters = (list, step) => { const a = list.filter((v) => v !== null).sort((x, y) => x - y); return [.25, .5, .75].map((p) => +(Math.round(a[Math.floor((a.length - 1) * p)] / step) * step).toFixed(1)) }
const tidy = (v) => Number.isInteger(v) ? int(v) : fmt(v)
const free = () => !Object.keys(on()).some(used) && !(inside() && state.block.beds)
function updateBlocks() {
  const keys = Object.keys(on()).filter(used); for (const g of place.list) match(g, keys)
  hits = place.list.filter((g) => g.hit).sort((a, b) => b.now.length - a.now.length)
  clearTimeout(speak); speak = setTimeout(() => { $('[role=status]').textContent = `${hits.length} 個社區${free() ? '' : '符合'}` }, 400)
  $('.go').innerHTML = `<span>${free() ? '全部' : '符合'}</span><b>${int(hits.length)} 個${hits.length ? ' ›' : ''}</b>`; $('.go').disabled = !hits.length; $('.note').textContent = ''
  $('.legend').innerHTML = `<li class="lit"><i></i>${free() ? '' : '符合的'}社區，數字是每坪（萬元）</li>${phone() ? '<li>數字是每坪（萬元）</li>' : ''}<li><a href="#sources">© OpenStreetMap・資料來源</a></li>`; legend()
  if (!phone() || where === 'list') table()
  member?.changed(); show()
}
// 災害範圍的檔打開才讀，讀不到就再按一次
function openRisk() {
  const p = place, k = risk(); if (!k || p.hazard) return
  p.hazard = {}; get(`/risk/${p.town.s[0].replace('/', '-')}.json`).then((h) => { p.hazard = prepareRisk(h); if (place !== p) return; legend(); show() }, () => { p.hazard = null; if (place === p) for (const e of all('.key')) e.textContent = '沒有載入，請再按一次' })
}
// 打開車位價格、災害範圍時，圖例寫顏色的意思；災害範圍的，手機寫在底下那條
function legend() {
  if (!inside()) return
  const k = risk(), n = k && k !== 'sink' && k !== 'wet' ? `${int(hits.filter((g) => inRisk(g, k)).length)} 個社區` : ''; $('.legend .key')?.remove()
  if (phone()) { for (const i of place.risk) if (i !== 'sink' && i !== 'wet' && $(`#t-${i} b`)) $(`#t-${i} b`).textContent = `${int(hits.filter((g) => inRisk(g, i)).length)} 個社區`; if (k && $('.edit .key')) $('.edit .key').innerHTML = riskKey(k, place) }
  else if (k) { const e = document.createElement('li'); e.className = 'key'; e.innerHTML = `${riskKey(k, place)}${n && `<br>${n}在範圍裡`}`; $('.legend').prepend(e) }
  openRisk(); parking()
}
function parking() { const l = $('.legend'), on = inside() && shownLayers().includes('spot'); $('.scale', l)?.remove(); l.classList.toggle('scaled', on); if (on) { const e = document.createElement('li'); e.className = 'scale'; e.innerHTML = `車位幾萬${shades(place).map(([, a, b, t]) => `<i style="--a:${a};--b:${b}"></i>${t}`).join('')}`; l.prepend(e) } }
function table() {
  const c = W().conds, l = cols()
  $('.head h2').innerHTML = `<b>${int(hits.length)}</b> 個${inside() ? '社區' : '鄉鎮市區'}${free() ? '' : '符合'}`; $('.note').hidden = !$('.note').textContent
  $('thead').innerHTML = hits.length ? `<tr><th scope="col">${inside() ? '社區' : '鄉鎮市區'}</th>${l.map((k) => `<th scope="col">${c[k].col()}</th>`).join('')}</tr>` : ''
  $('tbody').replaceChildren(...hits.slice(0, 60).map((t) => {
    const r = document.createElement('tr'); r.innerHTML = `<th scope="row"><button type="button">${t.key ? title(t) : t.t}<small>${t.key ? `${t.nm ? `${t.a}・` : ''}${t.now.length} 筆` : t.c}</small></button></th>${l.map((k) => { const v = c[k].get(t); return `<td>${v === null ? '－' : c[k].cell(v)}</td>` }).join('')}`
    $('button', r).onclick = () => { state.within = ''; pick(t); go(t); focus(phone() ? '.spot h2' : '.card h2') }; return r
  }))
  $('.more').hidden = hits.length <= 60
}
const conditions = () => phone() ? tune() : sliders()
// 電腦：加了哪些條件就列哪些。剛加的是不限，拉了才開始篩
const select = ({ id, name, list, now }) => `<label>${name}<select id="${id}">${list.map(([v, text]) => `<option value="${v}"${String(v) === String(now) ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`
function range(k, id) {
  const c = W().conds[k], i = document.createElement('input'), o = on(), [min, max, step] = c.range
  Object.assign(i, { type: 'range', id, min, max, step }); i.value = o[k] ?? loose(c); i.setAttribute('aria-label', c.name())
  const say = () => { i.setAttribute('aria-valuetext', says(k)); i.style.setProperty('--at', (i.value - min) / (max - min)) }; say(); i.className = c.max ? 'max' : ''
  let wait = 0; i.addEventListener('input', () => { o[k] = +i.value; say(); cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { update(); if (state.sel) card() }) })
  return i
}
function sliders() {
  const c = W().conds, o = on(), picks = W().pick?.() ?? []
  $('.pick').hidden = !picks.length; $('.pick').innerHTML = picks.map(select).join('')
  for (const p of picks) $(`#${p.id}`).onchange = (e) => { p.set(e.target.value); redo(); focus(`#${p.id}`) }
  $('.conds').replaceChildren(...Object.keys(o).filter((k) => !inside() || !c[k].layer || inPlace(place, k)).map((k) => {
    const d = document.createElement('div'), i = range(k, `c-${k}`); d.className = 'cond'; d.innerHTML = `<div class="cond__top"><label for="c-${k}">${c[k].name()}</label><b aria-hidden="true">${says(k)}</b><button type="button" aria-label="拿掉「${c[k].name()}」">×</button></div>`; d.append(i)
    i.addEventListener('input', () => { $('b', d).textContent = says(k) })
    $('button', d).onclick = () => { delete o[k]; redo(); focus(`#a-${k}`) }
    return d
  }))
  const rest = Object.keys(c).filter((k) => !(k in o) && !(inside() && c[k].layer)); $('.add').hidden = !rest.length && !inside(); layerChips(c, o)
  $('.add .chips').replaceChildren(...rest.map((k) => { const b = document.createElement('button'); Object.assign(b, { type: 'button', className: 'chip', id: `a-${k}`, textContent: `＋ ${c[k].name()}`, onclick: () => { o[k] = loose(c[k]); redo(); focus(`#c-${k}`) } }); return b }))
}
// 電腦的圖層：一排開關，打開就看得到位置，拉桿決定要多近、多遠
function layerChips(c, o) {
  $('.layers')?.remove(); if (!inside()) return
  const box = document.createElement('div'); box.className = 'layers'; $('.add').after(box)
  const chips = (name, l) => { box.insertAdjacentHTML('beforeend', `<p>${name}</p><div class="chips"></div>`); box.lastChild.append(...l) }, chip = (k, html, on, click) => { const b = document.createElement('button'); Object.assign(b, { type: 'button', className: 'chip', id: `a-${k}`, innerHTML: html, onclick: () => { click(); redo(); focus(`#a-${k}`) } }); b.setAttribute('aria-pressed', on); return b }
  for (const [group, name] of Object.entries(GROUPS)) { const l = layers().filter((k) => groupOf(k) === group); if (!l.length) continue
    chips(name, l.map((k) => chip(k, `${glyph(k)}${c[k].short}`, k in o, () => { if (k in o) delete o[k]; else o[k] = loose(c[k]) })))
  }
  if (place.risk.length) chips('災害範圍，一次看一種', place.risk.map((k) => chip(k, RISKS[k], risk() === k, () => { state.block.risk = risk() === k ? '' : k })))
}
const glyph = (k) => LAYERS[k] ? `<i class="glyph" style="background:${LAYERS[k][2]}">${LAYERS[k][1]}</i>` : k === 'spot' ? '<i class="glyph price"></i>' : ''
// 手機：一排條件，點哪一個，底下就換成那一個的拉桿或選項，地圖一直都在
const ORDER = ['type', 'total', 'beds', 'size', 'age', 'unit', 'span']
function tiles() {
  if (inside() && state.block.group === 'risk') return place.risk.map((k) => ({ id: k, name: RISKS[k], text: k === 'sink' ? '一年幾公分' : k === 'wet' ? `${place.wet} 處` : '－' }))
  const [own, mode] = state.way.split('-'), w = W(), group = inside() ? state.block.group : 'house'
  return [...mode ? [{ id: 'own', name: '怎麼來', list: [['buy', '自己買'], ['rent', '當二房東']], now: own, set: (v) => change(`${v}-${mode}`) }, { id: 'mode', name: '怎麼租', list: [['day', '日租'], ['month', '月租']], now: mode, set: (v) => change(`${own}-${v}`) }] : [],
    ...(group !== 'house' ? [] : w.pick?.() ?? []).map((p) => ({ ...p, set: (v) => { p.set(v); redo() } })), ...Object.entries(w.conds).filter(([k]) => !inside() || (groupOf(k) === group && (group === 'house' || inPlace(place, k)))).map(([id, c]) => ({ id, name: glyph(id) + (c.short ?? c.name()) }))].sort((a, b) => inside() && group === 'house' ? ORDER.indexOf(a.id) - ORDER.indexOf(b.id) : 0)
}
function tune() {
  const box = $('.tiles'), left = box.scrollLeft, l = tiles(); if (!l.some((x) => x.id === state.tile)) state.tile = l.find((x) => !x.list || x.id === 'own').id
  box.replaceChildren(...l.map((x) => { const b = document.createElement('button'), off = !x.list && !x.text && !used(x.id); Object.assign(b, { type: 'button', className: `tile${off ? ' off' : ''}`, id: `t-${x.id}`, innerHTML: `<span>${x.name}</span><b>${x.text ?? (x.list ? x.list.find(([v]) => String(v) === String(x.now))[1] : says(x.id))}</b>` }); b.setAttribute('aria-pressed', x.id === state.tile)
    b.onclick = () => { state.tile = x.id; tune(); if (inside()) { legend(); show() } const now = $(`#t-${x.id}`); focus(now); now.scrollIntoView({ block: 'nearest', inline: 'center', behavior: still.matches ? 'auto' : 'smooth' }) }; return b })); member?.tile(box)
  box.scrollLeft = left
  const x = l.find((i) => i.id === state.tile), edit = $('.edit')
  if (x.text) { edit.innerHTML = '<p class="key"></p><button type="button" class="brief">怎麼看 ›</button>'; $('.brief').onclick = () => { enter('src'); $('#risk').scrollIntoView() }; return }
  if (!x.list) { const i = range(x.id, 'e-range'), b = $(`#t-${x.id}`); i.addEventListener('input', () => { $('b', b).textContent = says(x.id); b.classList.toggle('off', !used(x.id)) }); return edit.replaceChildren(i) }
  edit.innerHTML = `<div class="seg" role="radiogroup" aria-label="${x.name}">${x.list.map(([v, text]) => `<label><input type="radio" name="e-${x.id}" value="${v}"${String(v) === String(x.now) ? ' checked' : ''}>${text}</label>`).join('')}</div>${x.id === 'own' || x.id === 'mode' ? `<button type="button" class="brief">${W().brief} ›</button>` : ''}`
  for (const r of all('input', edit)) r.onchange = () => { x.set(r.value); focus('.edit :checked') }
  if ($('.brief')) $('.brief').onclick = () => enter('law')
}

/* ---------- 手機的畫面 ---------- */
// 平常是地圖和條件；選到一個地方，條件那條換成那個地方。清單、規定、來源、細節是蓋上來的整頁。返回鍵一次退一層
let where = 'map', opener
function screen(next = 'map') {
  where = phone() ? next : 'map'
  const page = where === 'map' ? null : $({ area: '.card', saved: '.saved' }[where] ?? '.panel'), t = sel()
  $('.tune').hidden = !!t; $('.spot').hidden = !t; $('.panel').dataset.part = where
  for (const s of ['.panel', '.card']) $(s).classList.toggle('open', page === $(s))
  for (const e of [$('.bar'), ...$('.body').children]) e.inert = !!page && e !== page
  if (where === 'list') table()
  if (where === 'law' || where === 'src') { $('.head h2').textContent = where === 'law' ? W().brief : '資料來源'; $('.note').hidden = true; if (where === 'law') $('details').open = true }
  if (page) $('.scroll').scrollTop = 0
  member?.screen(where)
}
const mark = (how, next, key) => { state.sel = key; history[how]({ at: next, sel: key }, '', W().path); screen(next); card(); if (inside()) show() }
function enter(next) { opener = document.activeElement; mark('pushState', next, state.sel); focus({ area: '.card h2', saved: '.saved h2' }[next] ?? '.panel h2') }
addEventListener('popstate', async () => {
  const { at: next, sel: key } = history.state ?? {}, t = here(); if (t !== (inside() ? place.town : undefined)) { if (!t) leavePlace(false); else if (!await enterPlace(t, false)) return }
  if (phone()) mark('replaceState', next ?? 'map', key ?? ''); if (where === 'map') focus(opener?.isConnected ? opener : state.sel ? '.spot h2' : '.tiles [aria-pressed=true]') })
$('.go').onclick = () => enter('list'); $('.panel .x').onclick = () => history.back()
$('.legend').onclick = (e) => { if (phone() && e.target.closest('a')) { e.preventDefault(); enter('src') } }
wide.onchange = () => { screen(); redo(); home(true) }

// 走進一區看社區、退回來選區。一區一個檔，走進去才讀；每一區有自己的網址
const here = () => state.way === 'home' || inside() ? towns.find((t) => t.s?.[1] && location.pathname === `/${t.s[0]}`) : undefined
let turn = 0, ahead = null
const again = () => { $('[role=status]').textContent = '社區沒有載入，請再按一次'; for (const b of all('.into')) ($('b', b) ?? b).textContent = '再試一次' }
async function enterPlace(t, push = true) {
  const now = ++turn, into = all('.into'); for (const b of into) { b.disabled = true; $('b', b)?.replaceChildren('讀取中'); if (!$('b', b)) b.textContent = '讀取中' }
  const early = ahead; ahead = null; let d; try { d = await (early ?? get(`/blocks/${t.s[0].replace('/', '-')}.json`)) } catch { /* 下面說 */ }
  if (now !== turn) return false // 等的時候又走去別的地方
  if (!d) { card(); again(); return false }
  drawn = null; place = Object.assign(prepare(d), { town: t, path: `/${t.s[0]}` }); WAYS.blocks.at(place); member?.mark(place); state.sel = ''; state.tile = 'total'
  if (push) history.pushState({ at: 'map', sel: '' }, '', place.path)
  $('.here').textContent = `${t.t}有 ${int(t.s[2])} 筆成交畫在地圖上${t.s[3] ? `，另外 ${int(t.s[3])} 筆沒有門牌位置，不在裡面` : ''}。`; $('.here').hidden = false
  change('blocks'); screen(); isHome = true; home(true); if (!phone()) pick(hits[0] ?? null); return true
}
function leavePlace(push = true) { turn++; clearTimeout(settle); canvas.style.transform = ''; const key = place.town.c + place.town.t; change('home', !push); state.sel = key; if (push) history.replaceState({ at: 'map', sel: key }, '', '/'); else document.title = W().title; $('.here').hidden = true; screen(); card(); isHome = false; go(sel()) }
const over = document.createElement('div'); over.className = 'over'; over.innerHTML = `<button type="button" class="back">‹ 選別區</button><fieldset class="seg"><legend class="vh">看哪些條件？</legend><label><input type="radio" name="group" value="house" checked>房子</label><label><input type="radio" name="group" value="near">附近</label><label><input type="radio" name="group" value="far">嫌惡</label><label><input type="radio" name="group" value="risk">災害</label></fieldset>`; $('.map').append(over)
$('.back').onclick = () => leavePlace()
for (const r of all('[name=group]')) r.onchange = () => { state.block.group = r.value; state.tile = r.value === 'risk' ? place.risk[0] : layers().find((k) => groupOf(k) === r.value) ?? 'total'; tune(); legend(); show() }
// 換做法：網址、標題、地圖、條件、卡片一起換，選到的地方不變
function change(way, first) {
  state.way = way; const w = W(), [own, mode] = way.split('-')
  for (const r of all('.ways input')) r.checked = r.value === own || r.value === mode
  $('.rule').innerHTML = lines(w.rule); $('.ask h1').textContent = w.h1; $('.map').classList.toggle('in', inside()); $('.legend').classList.toggle('in', inside()); if (inside()) { const has = (g) => g === 'house' || (g === 'risk' ? place.risk.length : layers().some((k) => groupOf(k) === g)), l = all('[name=group]'); if (!has(state.block.group)) state.block.group = 'house'; for (const r of l) { r.checked = r.value === state.block.group; r.parentNode.hidden = !has(r.value) } $('.over .seg').hidden = l.filter((r) => has(r.value)).length < 2 } if (state.way === 'home' || inside()) $('.bar > span').textContent = inside() ? '成交：2023 年 12 月～2026 年 11 月' : '行情：2025 年 9 月～2026 年 8 月'; $('.head h2').textContent = ''
  if (w.law) { $('summary').textContent = w.law[0]; $('.law').innerHTML = [w.rule, ...w.law.slice(1).map((k) => LAW[k])].map((p) => `<p>${p}</p>`).join('') }
  redo(); $('.scroll').scrollTop = 0
  if (!first) { document.title = w.title; history.replaceState(history.state, '', w.path) }
}
for (const r of all('.ways input')) r.onchange = () => change(`${$('[name=own]:checked').value}-${$('[name=mode]:checked').value}`)

/* ---------- 選到的地方 ---------- */
function go(t) {
  if (inside()) { isHome = false; const k = Math.min(view.k, phone() ? .045 : .035); return fly({ k, x: t.x - land.clientWidth * k / 2 - (phone() ? 0 : -190 * k), y: t.z - (land.clientHeight - cover()) * k / 2 }) }
  isHome = false; if (!phone()) return fly(frame(county.find((c) => c.c === t.c).b, 80, 1))
  const b = t.el.getBBox(), k = Math.min(3, Math.max(.7, Math.max(b.width, b.height) / land.clientWidth / .3)) // 山上的大、市區的小，都看得出形狀
  fly({ k, x: t.x[0] - land.clientWidth * k / 2, y: t.x[1] - (land.clientHeight - cover()) * k / 2 })
}
function pick(t) {
  const key = t ? keyOf(t) : ''
  if (!phone()) { state.sel = key; return card() }
  if (t) mark(state.sel || where === 'list' ? 'replaceState' : 'pushState', 'map', key); else if (history.state?.sel) history.back(); else if (state.sel) mark('replaceState', 'map', '')
}
function close() { const inside = $('.card').contains(document.activeElement); pick(null); if (inside) focus('.scroll :is(select, button, input)') }
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (where !== 'map') history.back(); else if (state.sel) close() })
// 手機底下那一條：名字、三個數字、上一個下一個；從地圖點的在同一個縣市裡翻，從清單點的照清單翻
function spot(t) {
  const s = $('.spot'), c = W().conds, l = hits.filter((x) => !state.within || x.c === state.within), i = l.indexOf(t), lack = Object.keys(on()).some((k) => used(k) && c[k].get(t) === null)
  s.innerHTML = `<header><h2 tabindex="-1">${called(t)}</h2><small>${i < 0 ? lack && !inside() ? '資料不夠' : '不符合' : `${int(i + 1)}／${int(l.length)}`}</small><button type="button" class="step" aria-label="上一個地方"${i > 0 ? '' : ' disabled'}>‹</button><button type="button" class="step" aria-label="下一個地方"${i < l.length - 1 ? '' : ' disabled'}>›</button><button type="button" class="x" aria-label="關閉">×</button></header>
    <div class="facts">${cols().map((k) => { const v = c[k].get(t), no = used(k) && !(v !== null && passes(k, v)); return `<p${no ? ' class="no"' : ''}><span>${c[k].short ?? c[k].name()}${no ? '<span class="vh">（不符合）</span>' : ''}</span><b>${v === null ? '－' : `${c[k].cell(v)}<small>${c[k].unit}</small>`}</b></p>` }).join('')}${!inside() && t.s?.[1] && state.way === 'home' ? '<button type="button" class="tile more-of plain">看更多</button><button type="button" class="tile more-of into">看社區 ›</button>' : '<button type="button" class="tile more-of">看更多 ›</button>'}</div>`; s.classList.toggle('two', !!$('.into', s)); if ($('.into', s)) $('.into', s).onclick = () => enterPlace(t)
  const [back, next] = all('.step', s), step = (d) => { const to = l[i + d]; if (!to) return; mark('replaceState', 'map', keyOf(to)); go(to); const b = all('.spot .step')[d < 0 ? 0 : 1]; focus(b.disabled ? '.spot h2' : b) }
  back.onclick = () => step(-1); next.onclick = () => step(1); $('.x', s).onclick = () => pick(null); $('.more-of', s).onclick = () => enter('area'); if (inside()) member?.star($('header', s), t)
  let x = null; s.onpointerdown = (e) => { x = e.clientX }; s.onpointerup = (e) => { if (x !== null && Math.abs(e.clientX - x) > 48) step(e.clientX < x ? 1 : -1); x = null }
}
const TABS = { area: '這一區', sum: '算一算', visit: '看房子' }
function card() {
  const t = sel(), a = $('.card'); $('.sel').setAttribute('d', t?.d ?? ''); if (phone() && t) spot(t)
  a.hidden = !t || (phone() && where !== 'area'); if (a.hidden) return
  const tabs = W().fields ? `<div class="gut"><div class="seg" role="radiogroup" aria-label="看什麼">${Object.entries(TABS).map(([k, n]) => `<label><input type="radio" name="tab" value="${k}"${k === state.tab ? ' checked' : ''}>${n}</label>`).join('')}</div></div>` : ''
  a.innerHTML = `<header class="gut"><h2 tabindex="-1">${called(t)}</h2><button type="button" class="x" aria-label="關閉">×</button></header>${tabs}<div class="pane gut" tabindex="0" role="group"></div>`
  $('.x', a).onclick = () => phone() ? history.back() : close(); if (inside()) member?.star($('header', a), t)
  for (const r of all('[name=tab]', a)) r.onchange = () => { state.tab = r.value; pane() }
  pane()
}
function pane() { const p = $('.pane'), tab = W().fields ? state.tab : 'area'; p.scrollTop = 0; p.setAttribute('aria-label', TABS[tab]); ({ area: AREA[state.way], sum, visit })[tab](sel(), p) } // 自己住沒有分頁

const row = (k, v, s) => `<dt>${k}</dt><dd>${v}${s ? `<small>${s.replaceAll(' ', '\u00a0')}</small>` : ''}</dd>` // 數字不跟單位分開，只在標點後面折
// 沒有數字的原因：一筆都沒有、太少，或集中在同一棟
const PRICED = '筆算得出單價的成交', span = (y) => y === 3 ? '近三年' : '一年', leases = (n, y) => `${y === 3 ? '近三年' : '近一年'} ${int(n)} 份租約`
const lack = (n, what, span = '一年') => n < 0 ? `很多是同一棟的${what === PRICED ? '成交' : what.slice(1)}，不列` : n ? `${span}只有 ${n} ${what}，太少不列` : `${span === '一年' ? '這一年' : span}沒有${what.slice(1)}`
function minsu(t) {
  if (inn(t)) return ''
  const c = county.find((x) => x.c === t.c)
  return `<p class="say">${t.b[0] ? `${t.t}只有 ${t.b[0]} 家登記的民宿，太少，不列收入。` : `${t.t}沒有登記的民宿${c.k < FEW ? `，全${t.c}也只有 ${c.k} 家` : ''}。`}</p>`
}
const income = (t) => { const b = inn(t); return b ? row('一間房一年收', `${fmt(b[4])} 萬元`, `住滿 ${int(b[2] * 3.65)} 晚 × 每晚 ${int(b[3])} 元，2025 年`) + row('登記的民宿', `${int(b[0])} 家`, `${int(b[1])} 間房`) : '' }
const AREA = {
  blocks(t, p) { p.innerHTML = sheet(t, row, place) },
  home(t, p) {
    const h = deal(t), k = t[state.live.type], q = t.k[state.live.type], { years, pop, kid, old } = W().conds, n = pop.get(t), what = tall() ? '透天總價' : `${TYPES[state.live.type]}每坪`
    p.innerHTML = `<dl>${h ? row(what, `${tall() ? int(h[2]) : fmt(h[1])} 萬元`, `${tall() ? `每坪 ${fmt(h[1])} 萬元，含土地` : `一半落在 ${fmt(q[0])}～${fmt(q[1])} 萬元`}・${int(h[0])} 筆${newer(t, state.live.type)}`) + row(years.name(), `${fmt(years.get(t))} 年`)
      : row(what, '－', lack(k[0], tall() ? '筆成交' : PRICED))}${
      row('所得中位數', `${fmt(t.i / 10)} 萬元`, '2023 年報稅的，比實際領的少')}${row('人口', `${int(t.n)} 人`, n ? `五年${n < 0 ? '減少' : '增加'} ${fmt(Math.abs(n))}%` : '跟五年前差不多')}${
      row('0～14 歲', `${fmt(kid.get(t))}%`)}${row('65 歲以上', `${fmt(old.get(t))}%`)}</dl>`
    if (t.s?.[1]) { const b = document.createElement('button'); Object.assign(b, { type: 'button', className: 'swap into', innerHTML: `<span><small>這一區的社區</small>${int(t.s[1])} 個有成交</span><b>看社區 ›</b>`, onclick: () => enterPlace(t) }); p.append(b) } else p.insertAdjacentHTML('beforeend', `<p class="small">${t.s?.[2] ? '這一區的成交多半沒有門牌位置，看不到各個社區。' : '這一區的成交太少，看不到各個社區。'}</p>`)
  },
  'buy-day'(t, p) {
    const [out, town] = t.z.map((z) => z[0] >= FEW && z)
    p.innerHTML = minsu(t) + `<dl>${income(t)}${price(t) ? row('透天總價', `${int(price(t))} 萬元`, out && town ? `非都市土地 ${int(out[1])} 萬・${out[0]} 筆<br>都市土地 ${int(town[1])} 萬・${town[0]} 筆` : `一年成交 ${t.h[0]} 筆`) : row('透天總價', '－', lack(t.h[0], '筆成交'))}</dl>` + months(t) + lands(t)
    if (t.h[3] >= FEW) swap(p, 'buy-month', '看月租', '透天整棟租出去', `一個月大約 ${int(t.h[5])} 元`, () => kind('h'))
    else if (rent(t)) swap(p, 'buy-month', '看月租', `${TYPES[state.flat.type]} ${state.flat.size} 坪`, `一個月大約 ${int(rent(t))} 元`)
  },
  'buy-month'(t, p) {
    const k = t[state.flat.type], a = cost(t), r = rent(t), y = W().conds.yield.get(t), per = !whole(), what = per ? `買 ${state.flat.size} 坪` : '透天總價'
    p.innerHTML = `<dl>${r ? row(`${unit()}月租`, `${int(r)} 元`, `${per ? `每坪 ${int(k[4])} 元・` : ''}${leases(k[3], k[6])}`) : row(`${unit()}月租`, '－', lack(k[3], '份租約', span(k[6])))}${
      a ? row(what, `${int(a)} 萬元`, `${per ? `每坪 ${fmt(k[1])} 萬元・` : ''}成交 ${int(k[0])} 筆${newer(t, state.flat.type)}`) : row(what, '－', lack(k[0], per ? PRICED : '筆成交'))}${
      y ? row('一年租金占房價', `${fmt(y)}%`, `租滿 12 個月，還沒扣花費${per ? '' : '；買賣和出租的坪數不同，只能粗略看'}`) : ''}</dl>`
      + bars('不同房子，整間租一個月（元）', [...Object.entries(TYPES).map(([k, name]) => [name, t[k][3], t[k][5], t[k][6]]), ['獨立套房', ...t.u]])
    if (inn(t)) swap(p, 'buy-day', '看日租', '登記的民宿', `一間房一年收 ${fmt(t.b[4])} 萬元`)
  },
  'rent-day'(t, p) {
    const h = house(t), b = inn(t)
    p.innerHTML = minsu(t) + `<dl>${income(t)}${h ? row('透天整棟月租', `${int(h)} 元`, leases(t.h[3], t.h[6])) : row('透天整棟月租', '－', lack(t.h[3], '份租約', span(t.h[6])))}${
      h && b ? row('4 間房一年收', `${int(b[4] * 4)} 萬元`, `是一年房租的 ${fmt(b[4] * 4e4 / (h * 12))} 倍，還沒扣花費`) : ''}</dl>` + months(t) + lands(t)
    if (times(t)) swap(p, 'rent-month', '看月租', `租 ${layer()}，分租 ${state.sub.n} 間${ROOMS[state.sub.as]}`, `收的是付的 ${fmt(times(t))} 倍`)
  },
  'rent-month'(t, p) {
    const f = floor(t), r = room(t), n = state.sub.n, as = ROOMS[state.sub.as], q = t.q[state.sub.type][n - 2], g = t[state.sub.as]
    p.innerHTML = `<dl>${f ? row(`租 ${layer()}`, `${int(f)} 元`, leases(q[0], q[2])) : row(`租 ${layer()}`, '－', lack(q[0], '份租約', span(q[2])))}${
      r ? row(`分租一間${as}`, `${int(r)} 元`, leases(g[0], g[2])) : row(`分租一間${as}`, '－', lack(g[0], '份租約', span(g[2])))}${
      f && r ? row(`${n} 間都租出去`, `${int(n * r)} 元`, `是付給房東的 ${times(t).toFixed(2)} 倍，還沒扣花費`) : ''}</dl>`
      + bars('一間房租一個月（元）', [['雅房', ...t.r], ['分租套房', ...t.g], ['獨立套房', ...t.u]])
    if (inn(t)) swap(p, 'rent-day', '看日租', '登記的民宿', `一間房一年收 ${fmt(t.b[4])} 萬元`)
  }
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
  price: { name: '房價', unit: '萬元', of: (t) => day() ? price(t) : cost(t), hint: () => day() ? '這一區透天的中位數' : `這一區 ${unit()}的中位數`, ph: '例如 1,000' },
  down: { name: '自備款', unit: '%', of: () => 30, hint: () => '第二間房最多貸七成', ph: '例如 30', both: true },
  rate: { name: '房貸利率', unit: '%', of: () => 2.36, hint: () => '2026 年 11 月新房貸的平均', ph: '例如 2.4', both: true },
  years: { name: '貸幾年', unit: '年', of: () => 30, ph: '例如 30', both: true, need: true },
  pay: { name: '付給房東的月租', unit: '元', of: (t) => day() ? house(t) : floor(t), hint: () => day() ? '這一區整棟透天的中位數' : `這一區 ${layer()}的中位數`, ph: '例如 25,000' },
  years2: { name: '租約幾年', unit: '年', of: () => 3, hint: () => '裝潢要在這幾年裡攤完', ph: '例如 3', both: true, need: true },
  fit: { name: '裝潢和家具', unit: '萬元', of: () => ({ 'buy-day': 200, 'buy-month': 40, 'rent-day': 100, 'rent-month': state.sub.as === 'r' ? 15 : 60 })[state.way], hint: () => buy() ? '分 10 年攤' : '押金不算在裡面', ph: '例如 100' },
  rooms: { get name() { return state.way === 'rent-month' ? '分租幾間' : '幾間房' }, unit: '間', of: () => day() ? 4 : state.sub.n, ph: '例如 4', need: true },
  adr: { name: '每晚收', unit: '元', of: (t) => inn(t)?.[3], hint: () => '這一區 2025 年平均', ph: '例如 2,500' },
  cost: { name: '每住一晚要花', unit: '元', of: () => 600, hint: () => '清潔、備品、平台抽成', ph: '例如 600' },
  let: { name: '一年租出', unit: '個月', of: () => 11, ph: '例如 11', need: true },
  fix: { name: '每月固定花費', unit: '元', of: () => day() ? 10000 : 3000, hint: () => ({ 'buy-day': '水電、保險、稅', 'buy-month': '管理費、保險、稅', 'rent-day': '水電、保險', 'rent-month': '水電、網路' })[state.way], ph: '例如 3,000' }
}
const slot = (k) => FIELDS[k].both ? k : `${state.way}-${k}`
const shown = (k, t) => state.typed[slot(k)] ?? (FIELDS[k].of(t) ? FIELDS[k].of(t).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '')
const read = (k, t) => { const s = shown(k, t).replaceAll(',', '').trim(), v = Number(s); return s === '' || !(v >= 0) || (FIELDS[k].need && !v) ? null : v }
function sum(t, p) {
  p.innerHTML = `<div class="ans" aria-live="polite"></div>${W().fields.map((k) => { const f = FIELDS[k]; return `<div class="field"><label for="f-${k}">${f.name}${f.hint ? `<small>${f.hint()}</small>` : ''}</label><div class="box"><input id="f-${k}" inputmode="decimal" autocomplete="off" placeholder="${f.ph}"><span>${f.unit}</span></div></div>` }).join('')}<p class="small">打平是一年收的錢剛好付完${buy() ? '房貸' : '房租'}、裝潢和花費；${buy() ? '自備款' : '押金'}和所得稅沒有算進去。裝潢和花費是假設的，請改成你自己的。</p>`
  for (const k of W().fields) { const i = $(`#f-${k}`, p); i.value = shown(k, t); i.oninput = () => { state.typed[slot(k)] = i.value; answer(t) } }
  answer(t)
}
function answer(t) {
  const v = Object.fromEntries(W().fields.map((k) => [k, read(k, t)])), need = W().fields.filter((k) => v[k] === null), a = $('.ans')
  if (need.length) { a.innerHTML = `<p><strong>－</strong></p><p class="note">填上${need.map((k) => `「${FIELDS[k].name}」`).join('')}就會算</p>`; return }
  // 每個月付給銀行或房東的錢；裝潢自己買的分 10 年、二房東在租約裡攤完
  const loan = v.price * 1e4 * Math.max(0, 1 - v.down / 100), i = v.rate / 1200, n = v.years * 12
  const pay = buy() ? (i ? loan * i / (1 - (1 + i) ** -n) : loan / n) : v.pay
  const year = 12 * (pay + v.fix) + v.fit * 1e4 / (buy() ? 10 : v.years2), paid = `${buy() ? '房貸' : '房租'}一個月付 ${int(pay)} 元`
  if (day()) {
    const night = v.rooms * (v.adr - v.cost), x = Math.ceil(year / night), avg = inn(t) && Math.round(t.b[2] * 3.65)
    if (night <= 0 || x > 365) { a.innerHTML = `<p><strong>${night <= 0 ? '每晚收的沒有比花的多，住再滿也打不平' : '365 晚都住滿，也打不平'}</strong></p><p class="note">一年要付 ${int(year)} 元，${paid}</p>`; return }
    a.innerHTML = `<p><strong>每間房一年要住滿 ${x} 晚才打平</strong></p><p class="note">大約一個月 ${Math.max(1, Math.round(x / 12))} 晚，${paid}</p>${ruler(x / 365, `打平 ${x} 晚`, avg && avg / 365, `${t.t}的民宿平均 ${avg} 晚`, 'nights', `一年 365 晚的尺：打平 ${x} 晚${avg ? `，${t.t}的民宿平均 ${avg} 晚` : ''}`)}`
  } else {
    const x = year / v.let / (buy() ? 1 : v.rooms), r = buy() ? rent(t) : room(t), top = Math.max(x, r ?? 0) * 1.25, what = buy() ? `${t.t} ${unit()}` : `${t.t}一間${ROOMS[state.sub.as]}`
    a.innerHTML = `<p><strong>${buy() ? '月租' : '每間'}收到 ${int(x)} 元才打平</strong></p><p class="note">${paid}，一年租出 ${v.let} 個月</p>${ruler(x / top, `打平 ${int(x)} 元`, r && r / top, `${what}大約 ${int(r ?? 0)} 元`, '', `打平要收 ${int(x)} 元${r ? `，${what}大約 ${int(r)} 元` : ''}`)}`
  }
}
const at = (r, half) => `left:clamp(${half}rem,${Math.min(100, r * 100)}%,calc(100% - ${half}rem))`
const ruler = (x, a, y, b, scale, label) => `<div class="ruler" role="img" aria-label="${label}"><span class="need" style="${at(x, 3.4)}">${a}</span><div class="ruler__bar ${scale}"><i style="width:${x * 100}%"></i></div>${y ? `<div class="ruler__mark" style="left:${Math.min(100, y * 100)}%"></div><span class="avg" style="${at(y, 6)}">${b}</span>` : ''}</div>`

/* ---------- 看房子 ---------- */
function visit(t, p) {
  const { head, groups, end } = W().visit, list = groups.map(([title, items]) => [title, items.map((x) => typeof x === 'string' ? [x, ...CHECK[x]] : [x[0], ...x])]), total = list.flatMap(([, l]) => l)
  p.innerHTML = `<p class="done" aria-live="polite"></p><div class="list">${list.map(([title, l], g) => `${title ? `<h3>${title}</h3>` : ''}${l.map(([k, a, b], i) => `<label><input type="checkbox" id="v-${g}-${i}"${state.ticked[k] ? ' checked' : ''}><span><b>${a}</b><small>${b}</small></span></label>`).join('')}`).join('')}</div>${end ? `<p class="small">${end}</p>` : ''}`
  const count = () => { const n = total.filter(([k]) => state.ticked[k]).length; $('.done', p).textContent = n === total.length ? `${n} 件都確認了` : `${head}這 ${total.length} 件，已經確認 ${n} 件` }
  list.forEach(([, l], g) => l.forEach(([k], i) => { $(`#v-${g}-${i}`, p).onchange = (e) => { state.ticked[k] = e.target.checked; count() } })); count()
}

/* ---------- 開始 ---------- */
// 收藏清單要等登入完才有，重新整理就從地圖開始
const back = (next) => next === 'saved' || (next === 'area' && !state.sel) ? 'map' : next
// 清掉：這一頁的條件全部回到不限；every 是每一頁
function clear(every) {
  for (const way of every ? Object.keys(FIRST) : [state.way]) state.on[way] = Object.fromEntries(FIRST[way].map((k) => [k, loose(WAYS[way].conds[k])]))
  if (every || inside()) Object.assign(state.block, { beds: 0, span: 3 }); redo()
}
// 條件先畫出來，數字到了再畫地圖與清單；手機重新整理的時候，剛才打開的地方和那一頁還在
const get = (f) => fetch(f).then((r) => r.ok ? r.json() : Promise.reject(new Error(`${f} ${r.status}`)))
// 直接打開某一區的網址：那一區的檔跟總表一起讀，到齊之前先不畫，才不會閃一下「選哪一區」
const direct = state.way === 'home' && location.pathname !== '/', asked = $('.ask h1').textContent, arrived = () => document.body.classList.remove('arriving')
if (direct) { document.body.classList.add('arriving'); ahead = get(`/blocks/${location.pathname.slice(1).replace('/', '-')}.json`); ahead.catch(() => {}) }
let loaded; member?.start({ loaded: new Promise((r) => { loaded = r }), phone, free, clear, redo, sel, enter, enterPlace, get, towns: () => towns, place: () => inside() ? place : null, show: () => show(), screen: () => screen(), open: (g, moved) => { state.within = ''; if (phone()) mark(moved ? 'replaceState' : 'pushState', 'map', g.key); else { state.sel = g.key; card(); show() } go(g); focus(phone() ? '.spot h2' : '.card h2') } })
screen(); change(state.way, true); if (direct) $('.ask h1').textContent = asked
Promise.all([get('/towns.json'), state.way === 'home' ? [] : get('/dots.json')]).then(async ([d, p]) => {
  ({ towns, county } = d); dots = p; draw(); update(); home(true); loaded?.()
  const { at: next, sel: key } = history.state ?? {}, t = here()
  if (t) { state.sel = t.c + t.t; if (await enterPlace(t, false)) { if (phone() && key) { state.sel = key; if (!sel()) state.sel = ''; screen(back(next)); card(); if (state.sel) go(sel()) } return arrived() } arrived(); $('.ask h1').textContent = W().h1; document.title = W().title; history.replaceState(null, '', '/'); screen(); card(); again(); return go(sel()) } // 那一區讀不到就停在選區
  arrived(); if (!phone()) return pick(hits[0] ?? null)
  state.sel = key ?? ''; if (!sel()) state.sel = ''; screen(back(next)); card(); if (state.sel) go(sel())
}, () => { arrived(); for (const s of ['.head h2', '.edit']) $(s).textContent = '資料沒有載入，請重新整理這一頁' })
