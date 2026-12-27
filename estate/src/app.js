// 畫面：地圖、條件與結果、選到的地方、試算。每一頁比什麼、規定怎麼寫都在 ways.js；數字是 data/make.mjs 算好的兩個 json
import { CHECK, FEW, LAW, ROOMS, TYPES, WAYS, cost, deal, floor, fmt, house, inn, int, kind, layer, lines, price, rent, room, state, tall, times, unit, whole } from './ways.js'
const $ = (s, root = document) => root.querySelector(s), all = (s, root = document) => [...root.querySelectorAll(s)]
state.way = document.body.dataset.way
const W = () => WAYS[state.way], on = () => state.on[state.way], day = () => state.way.endsWith('day'), buy = () => state.way.startsWith('buy')
let towns = [], county = [], dots = []
const keyOf = (t) => t.c + t.t, sel = () => towns.find((t) => keyOf(t) === state.sel), phone = () => innerWidth < 900
const focus = (s) => $(s)?.focus({ preventScroll: true })

/* ---------- 地圖 ---------- */
const land = $('.land'), names = $('.names'), canvas = $('canvas'), ink = canvas.getContext('2d')
let view = { x: 0, y: 0, k: 1 }, isHome = true // 左上角的座標、一像素是幾單位；是不是正在看整個台灣
const FULL = [20, 60, 2790, 3930]
const svg = (n, a = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e }
function draw() {
  const g = svg('g')
  for (const t of towns) { t.el = svg('path', { d: t.d, class: 't' }); t.el.t = t; g.append(t.el) }
  $('.sel').before(g, svg('path', { d: county.map((c) => c.d).join(''), class: 'county' }))
}
function show() {
  const { clientWidth: w, clientHeight: h } = land; if (!w) return
  for (const s of [land, names]) s.setAttribute('viewBox', `${view.x} ${view.y} ${w * view.k} ${h * view.k}`)
  $('#hatch').setAttribute('patternTransform', `scale(${view.k}) rotate(45)`)
  // 字的大小固定，放得下才寫：先寫縣市，放大到一個程度換成鄉鎮市區
  const px = view.k, near = px < 3.2, size = (near ? 13 : 12) * px, boxes = []
  names.replaceChildren(); names.setAttribute('font-size', size)
  const list = near ? towns.map((t) => ({ s: t.t, x: t.x, t })).sort((a, b) => b.t.hit - a.t.hit || b.t.n - a.t.n)
    : county.map((c) => ({ s: { 連江縣: '馬祖' }[c.c] ?? c.c.replace(/[縣市]$/, ''), x: { 連江縣: [860, 60], 金門縣: [330, 720], 新北市: [2480, 640], 嘉義市: [1172, 2140] }[c.c] ?? [(c.b[0] + c.b[2]) / 2, (c.b[1] + c.b[3]) / 2] }))
  for (const { s, x: [x, y], t } of list) {
    const bw = s.length * size * .56, bh = size * .7
    if (x < view.x || y < view.y || x > view.x + w * px || y > view.y + h * px) continue
    if (boxes.some(([a, b, c]) => Math.abs(a - x) < bw + c && Math.abs(b - y) < bh * 2)) continue
    boxes.push([x, y, bw]); const e = svg('text', { x, y }); if (t?.hit) e.setAttribute('class', 'hit'); e.textContent = s; names.append(e)
  }
  points(w, h)
}
// 日租的兩頁：每一家登記的民宿一個點，亮起來的地方換成反白的點
function points(w, h) {
  const r = devicePixelRatio || 1; canvas.width = w * r; canvas.height = h * r
  if (!day()) return
  ink.scale(r, r)
  const css = getComputedStyle(document.documentElement), size = Math.min(3, Math.max(.9, 2.4 / Math.sqrt(view.k)))
  for (const hit of [false, true]) {
    ink.beginPath(); ink.fillStyle = css.getPropertyValue(hit ? '--on-accent' : '--fg3'); ink.globalAlpha = hit ? .85 : .55
    towns.forEach((t, i) => { if (t.hit !== hit) return
      const d = dots[i]; for (let j = 0; j < d.length; j += 2) { const x = (d[j] - view.x) / view.k, y = (d[j + 1] - view.y) / view.k; if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue; ink.moveTo(x + size, y); ink.arc(x, y, size, 0, 7) } })
    ink.fill()
  }
}
function fit([x1, y1, x2, y2], pad = 12, min = 0) {
  const w = land.clientWidth, h = land.clientHeight; if (!w || !h) return
  const k = Math.max(min, (x2 - x1) / (w - pad * 2), (y2 - y1) / (h - pad * 2))
  view = { k, x: (x1 + x2) / 2 - w * k / 2, y: (y1 + y2) / 2 - h * k / 2 }; show()
}
const home = () => { isHome = true; fit(FULL) }
function zoom(f, cx = land.clientWidth / 2, cy = land.clientHeight / 2) {
  isHome = false
  const k = Math.min(9, Math.max(.12, view.k / f)); view.x += cx * (view.k - k); view.y += cy * (view.k - k); view.k = k; show()
}
new ResizeObserver(() => { if (towns.length) (isHome ? home : show)() }).observe(land)
$('.zoom').onclick = (e) => { const z = e.target.dataset.z; if (z === '0') home(); else if (z) zoom(+z) }
land.addEventListener('wheel', (e) => { e.preventDefault(); if (towns.length) zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.offsetX, e.offsetY) }, { passive: false })
const fingers = new Map(); let moved = 0
land.onpointerdown = (e) => { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0 }
addEventListener('pointermove', (e) => {
  const old = fingers.get(e.pointerId); if (!old) return
  if (!e.buttons) return fingers.delete(e.pointerId) // 滑鼠在視窗外放開，收不到 pointerup
  const box = land.getBoundingClientRect(), now = [e.clientX, e.clientY]
  moved += Math.hypot(now[0] - old[0], now[1] - old[1])
  if (moved < 6) return
  isHome = false
  if (fingers.size === 1) { view.x -= (now[0] - old[0]) * view.k; view.y -= (now[1] - old[1]) * view.k; show() }
  else { const other = [...fingers].find(([id]) => id !== e.pointerId)[1], d = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]); zoom(d(now) / (d(old) || 1), (now[0] + other[0]) / 2 - box.x, (now[1] + other[1]) / 2 - box.y) }
  fingers.set(e.pointerId, now)
})
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => fingers.delete(e.pointerId))
land.onclick = (e) => { if (moved < 6) { pick(e.target.t ?? null); uncover() } }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', show)

/* ---------- 條件與結果 ---------- */
const select = ({ id, name, list, now }) => `<label>${name}<select id="${id}">${list.map(([v, text]) => `<option value="${v}"${String(v) === String(now) ? ' selected' : ''}>${text}</option>`).join('')}</select></label>`
function chip(text, onclick, id) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = text; b.onclick = onclick; if (id) b.id = id; return b }
function conditions() {
  const c = W().conds, o = on(), picks = W().pick?.() ?? [], redo = () => { conditions(); update(); card() }
  $('.pick').hidden = !picks.length; $('.pick').innerHTML = picks.map(select).join('')
  for (const p of picks) $(`#${p.id}`).onchange = (e) => { p.set(e.target.value); redo(); focus(`#${p.id}`) }
  $('.conds').replaceChildren(...Object.keys(o).map((k) => {
    const d = document.createElement('div'); d.className = 'cond'
    d.innerHTML = `<div class="cond__top"><label for="c-${k}">${c[k].name()}</label><b aria-hidden="true"></b><button type="button" aria-label="拿掉「${c[k].name()}」">×</button></div><input id="c-${k}" type="range" min="${c[k].range[0]}" max="${c[k].range[1]}" step="${c[k].range[2]}" value="${o[k]}">`
    const slider = $('input', d), say = () => { $('b', d).textContent = c[k].text(o[k]); slider.setAttribute('aria-valuetext', c[k].text(o[k])) }; say()
    slider.oninput = () => { o[k] = +slider.value; say(); update() }
    $('button', d).onclick = () => { delete o[k]; redo(); focus(`#a-${k}`) }
    return d
  }))
  const rest = Object.keys(c).filter((k) => !(k in o)); $('.add').hidden = !rest.length
  $('.add .chips').replaceChildren(...rest.map((k) => chip(`＋ ${c[k].name()}`, () => { o[k] = c[k].start; redo(); focus(`#c-${k}`) }, `a-${k}`)))
}
function update() {
  if (!towns.length) return []
  const w = W(), c = w.conds, o = on(), keys = Object.keys(o); let few = 0
  for (const t of towns) {
    const ok = keys.map((k) => { const v = c[k].get(t); return v === null ? null : c[k].max ? v <= o[k] : v >= o[k] })
    t.hit = keys.length > 0 && ok.every(Boolean)
    t.none = ok.includes(null) && !(w.hatch && ok.includes(false)); few += t.none // 畫斜線的那一頁只算別的條件都符合、就差這個數字的
    t.el.setAttribute('class', t.hit ? 't hit' : 't'); t.el.style.fill = w.hatch && t.none ? 'url(#hatch)' : ''
  }
  const first = c[keys[0]], hits = towns.filter((t) => t.hit).sort((a, b) => (first.get(a) - first.get(b)) * (first.max ? 1 : -1)), cols = keys.slice(0, 3)
  $('.head h2').innerHTML = keys.length ? `<b>${hits.length}</b> 個鄉鎮市區符合` : '先加一個條件'
  $('.note').textContent = few ? w.few(few, keys) : ''; $('.note').hidden = !few
  $('.legend').innerHTML = `<li><i></i>符合</li>${day() ? '<li><i class="dot"></i>登記的民宿</li>' : ''}${w.hatch && few ? '<li><i class="hatch"></i>不到 10 筆或沒有資料</li>' : ''}<li><a href="#sources">資料來源</a></li>`
  $('.peek').replaceChildren(...[...w.what ? [[w.what(), '#type']] : [], ...keys.map((k) => [`${c[k].short ?? c[k].name()} ${c[k].text(o[k])}`, `#c-${k}`])].map(([text, to]) => chip(text, () => { open(true); focus(to) })))
  $('thead').innerHTML = hits.length ? `<tr><th scope="col">鄉鎮市區</th>${cols.map((k) => `<th scope="col">${c[k].col()}</th>`).join('')}</tr>` : ''
  $('tbody').replaceChildren(...hits.slice(0, 60).map((t) => {
    const r = document.createElement('tr'); r.innerHTML = `<th scope="row"><button type="button">${t.t}<small>${t.c}</small></button></th>${cols.map((k) => `<td>${c[k].cell(c[k].get(t))}</td>`).join('')}`
    $('button', r).onclick = () => { open(false); pick(t); focus('.card h2'); requestAnimationFrame(() => go(t)) }; return r
  }))
  $('.more').hidden = hits.length <= 60
  show(); return hits
}
const panel = $('.panel'), toggle = $('.toggle')
function open(v) { panel.classList.toggle('open', v); toggle.textContent = v ? '看地圖' : '調條件'; panel.style.height = v && phone() ? '68%' : ''; toggle.setAttribute('aria-expanded', v) }
toggle.onclick = () => open(!panel.classList.contains('open'))
$('.legend').onclick = (e) => { if (e.target.closest('a')) open(true) } // 資料來源在條件底下，手機要先打開才捲得到
addEventListener('resize', () => open(panel.classList.contains('open')))
open(false)

// 換做法：網址、標題、地圖、條件、卡片一起換，選到的地方不變
function change(way, first) {
  state.way = way; const w = W(), [own, mode] = way.split('-')
  for (const r of all('.ways input')) r.checked = r.value === own || r.value === mode
  $('.rule').innerHTML = lines(w.rule)
  if (w.law) { $('summary').textContent = w.law[0]; $('.law').innerHTML = w.law.slice(1).map((k) => `<p>${LAW[k]}</p>`).join('') }
  conditions(); const hits = update(); $('.scroll').scrollTop = 0
  if (first) { if (!phone() && hits[0]) pick(hits[0]) } else { card(); document.title = w.title; history.replaceState(null, '', w.path) }
}
for (const r of all('.ways input')) r.onchange = () => change(`${$('[name=own]:checked').value}-${$('[name=mode]:checked').value}`)

/* ---------- 選到的地方 ---------- */
const covered = () => phone() && !$('.card').hidden ? Math.max(0, land.getBoundingClientRect().bottom - $('.card').getBoundingClientRect().top) : 0
function go(t) {
  isHome = false; if (!phone()) return fit(county.find((c) => c.c === t.c).b, 80, 1)
  view = { k: 2.2, x: t.x[0] - land.clientWidth * 1.1, y: t.x[1] - (land.clientHeight - covered()) * 1.1 }; show()
}
// 手機：卡片蓋住選到的地方時，把它移到看得到的那一塊中間
function uncover() { const t = sel(), c = covered(); if (!t || !c) return; const h = land.clientHeight - c; if ((t.x[1] - view.y) / view.k > h - 24) { isHome = false; view.y = t.x[1] - h / 2 * view.k; show() } }
function pick(t) { state.sel = t ? keyOf(t) : ''; card() }
function close() { const inside = $('.card').contains(document.activeElement); pick(null); if (inside) focus(phone() ? '.toggle' : '.scroll :is(select, button, input)') }
addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.sel) close() })
const TABS = { area: '這一區', sum: '算一算', visit: '看房子' }
function card() {
  const t = sel(), a = $('.card'); $('.sel').setAttribute('d', t?.d ?? ''); a.hidden = !t; if (!t) return
  const tabs = W().fields ? `<div class="gut"><div class="seg" role="radiogroup" aria-label="看什麼">${Object.entries(TABS).map(([k, n]) => `<label><input type="radio" name="tab" value="${k}"${k === state.tab ? ' checked' : ''}>${n}</label>`).join('')}</div></div>` : ''
  a.innerHTML = `<header class="gut"><h2 tabindex="-1">${t.c}${t.t}</h2><button type="button" class="x" aria-label="關閉">×</button></header>${tabs}<div class="pane gut" tabindex="0" role="group"></div>`
  $('.x', a).onclick = close
  for (const r of all('[name=tab]', a)) r.onchange = () => { state.tab = r.value; pane() }
  pane()
}
function pane() { const p = $('.pane'); p.scrollTop = 0; p.setAttribute('aria-label', TABS[state.tab]); ({ area: AREA[state.way], sum, visit })[state.tab](sel(), p) }

const row = (k, v, s) => `<dt>${k}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd>`
const city = (t) => t.w ? `整個${t.c}・` : ''
// 沒有數字的原因：一筆都沒有，或太少不列
const lack = (n, what, span = '一年') => n ? `${span}只有 ${n} ${what}，太少不列` : `${span === '一年' ? '這一年' : span}沒有${what.slice(1)}`
function minsu(t) {
  if (inn(t)) return ''
  const c = county.find((x) => x.c === t.c)
  return `<p class="say">${t.b[0] ? `${t.t}只有 ${t.b[0]} 家登記的民宿，太少，不列收入。` : `${t.t}沒有登記的民宿${c.k < FEW ? `，全${t.c}也只有 ${c.k} 家` : ''}。`}</p>`
}
const income = (t) => { const b = inn(t); return b ? row('一間房一年收', `${fmt(b[4])} 萬元`, `住滿 ${int(b[2] * 3.65)} 晚 × 每晚 ${int(b[3])} 元，2025 年`) + row('登記的民宿', `${int(b[0])} 家`, `${int(b[1])} 間房`) : '' }
const AREA = {
  home(t, p) {
    const h = deal(t), k = t[state.live.type], q = t.k[state.live.type], { years, pop, kid, old } = W().conds, n = pop.get(t), what = tall() ? '透天總價' : `${TYPES[state.live.type]}每坪`
    p.innerHTML = `<dl>${h ? row(what, `${tall() ? int(h[2]) : fmt(h[1])} 萬元`, `${tall() ? `每坪 ${fmt(h[1])} 萬元，含土地` : `一半落在 ${fmt(q[0])}～${fmt(q[1])} 萬元`}・${int(h[0])} 筆`) + row(years.name(), `${fmt(years.get(t))} 年`)
      : row(what, '－', t.w && k[0] >= FEW ? `整個${t.c}是 ${tall() ? int(k[2]) : fmt(k[1])} 萬元，沒有分區的` : lack(k[0], '筆成交'))}${
      row('所得中位數', `${fmt(t.i / 10)} 萬元`, '2023 年，每個報稅戶')}${row('人口', `${int(t.n)} 人`, n ? `五年${n < 0 ? '減少' : '增加'} ${fmt(Math.abs(n))}%` : '跟五年前差不多')}${
      row('0～14 歲', `${fmt(kid.get(t))}%`)}${row('65 歲以上', `${fmt(old.get(t))}%`)}</dl>`
  },
  'buy-day'(t, p) {
    const [out, town] = t.z.map((z) => z[0] >= FEW && z)
    p.innerHTML = minsu(t) + `<dl>${income(t)}${price(t) ? row('透天總價', `${int(price(t))} 萬元`, city(t) + (out && town ? `非都市土地 ${int(out[1])} 萬・${out[0]} 筆<br>都市土地 ${int(town[1])} 萬・${town[0]} 筆` : `一年成交 ${t.h[0]} 筆`)) : row('透天總價', '－', lack(t.h[0], '筆成交'))}</dl>` + months(t)
    if (t.h[3] >= FEW) swap(p, 'buy-month', '看月租', '透天整棟租出去', `一個月大約 ${int(t.h[5])} 元`, () => kind('h'))
    else if (rent(t)) swap(p, 'buy-month', '看月租', `${TYPES[state.flat.type]} ${state.flat.size} 坪`, `一個月大約 ${int(rent(t))} 元`)
  },
  'buy-month'(t, p) {
    const k = t[state.flat.type], a = cost(t), r = rent(t), y = W().conds.yield.get(t), per = !whole(), what = per ? `買 ${state.flat.size} 坪` : '透天總價'
    p.innerHTML = `<dl>${r ? row(`${unit()}月租`, `${int(r)} 元`, `${city(t)}${per ? `每坪 ${int(k[4])} 元・` : ''}${int(k[3])} 份租約`) : row(`${unit()}月租`, '－', lack(k[3], '份租約'))}${
      a ? row(what, `${int(a)} 萬元`, `${per ? `每坪 ${fmt(k[1])} 萬元・` : ''}成交 ${int(k[0])} 筆`) : row(what, '－', lack(k[0], '筆成交'))}${
      y ? row('一年租金占房價', `${fmt(y)}%`, `租滿 12 個月，還沒扣花費${per ? '' : '；買賣和出租的坪數不同，只能粗略看'}`) : ''}</dl>`
      + bars('不同房子，整間租一個月（元）', [['電梯大樓', t.e[3], t.e[5]], ['公寓', t.p[3], t.p[5]], ['透天', t.h[3], t.h[5]], ['獨立套房', ...t.s]])
    if (inn(t)) swap(p, 'buy-day', '看日租', '登記的民宿', `一間房一年收 ${fmt(t.b[4])} 萬元`)
  },
  'rent-day'(t, p) {
    const h = house(t), b = inn(t)
    p.innerHTML = minsu(t) + `<dl>${income(t)}${h ? row('透天整棟月租', `${int(h)} 元`, `${city(t)}近三年 ${t.y[0]} 份租約`) : row('透天整棟月租', '－', lack(t.y[0], '份租約', '近三年'))}${
      h && b ? row('4 間房一年收', `${int(b[4] * 4)} 萬元`, `是一年房租的 ${fmt(b[4] * 4e4 / (h * 12))} 倍，還沒扣花費`) : ''}</dl>` + months(t)
    if (times(t)) swap(p, 'rent-month', '看月租', `租 ${layer()}，分租 ${state.sub.n} 間${ROOMS[state.sub.as]}`, `收的是付的 ${fmt(times(t))} 倍`)
  },
  'rent-month'(t, p) {
    const f = floor(t), r = room(t), n = state.sub.n, as = ROOMS[state.sub.as]
    p.innerHTML = `<dl>${f ? row(`租 ${layer()}`, `${int(f)} 元`, `${city(t)}${t.q[state.sub.type][n - 2][0]} 份租約`) : row(`租 ${layer()}`, '－', lack(t.q[state.sub.type][n - 2][0], '份租約'))}${
      r ? row(`分租一間${as}`, `${int(r)} 元`, `${city(t)}${int(t[state.sub.as][0])} 份租約`) : row(`分租一間${as}`, '－', lack(t[state.sub.as][0], '份租約'))}${
      f && r ? row(`${n} 間都租出去`, `${int(n * r)} 元`, `是付給房東的 ${times(t).toFixed(2)} 倍，還沒扣花費`) : ''}</dl>`
      + bars('一間房租一個月（元）', [['雅房', ...t.r], ['分租套房', ...t.g], ['獨立套房', ...t.s]])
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
function bars(title, list) {
  const l = list.filter((x) => x[1] >= FEW), m = Math.max(...l.map((x) => x[2]))
  return l.length < 2 ? '' : `<figure><figcaption>${title}</figcaption><div class="kinds">${l.map(([n, , v]) => `<span>${n}</span><i style="width:${v / m * 100}%"></i><b>${int(v)}</b>`).join('')}</div></figure>`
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
// 條件先畫出來，數字到了再畫地圖與清單
const get = (f) => fetch(f).then((r) => r.ok ? r.json() : Promise.reject(new Error(`${f} ${r.status}`)))
change(state.way, true)
Promise.all([get('/towns.json'), state.way === 'home' ? [] : get('/dots.json')]).then(([d, p]) => {
  ({ towns, county } = d); dots = p; draw(); home(); change(state.way, true)
}, () => { $('.head h2').textContent = '資料沒有載入，請重新整理這一頁' })
