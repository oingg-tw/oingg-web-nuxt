// 新手專區的插畫（2026-12-04，第 1 堂「巷口咖啡」）。從設計畫布那一套零件搬來，同一組線寬、大小、顏色：每一步都是同一個杯子，
// 付一筆錢就倒掉一層。畫法是示意不是寫實（使用者 12-04：「圖示本身也要維持乾淨喔，畢竟要的是示意不是逼真」）：杯子一條外框、
// 把手一條線，沒有杯盤、蒸氣、反光；每個圖示一個外框，裡面最多一個記號；錢是圓圈、股是方形。
// 顏色是插畫自己的一組，不跟深色模式換：圖放在固定淺色的底板上（.learn-plate），同公司 logo 的白底與 QR 碼的白色方塊。
// 只輸出 learnPicture 與 learnPathIcon：這個資料夾的匯出會自動匯入全站，畫圖用的小函式（text、path、coin…）不能外流。

const C = {
  ink: '#4d3b26', // outlines
  coffee: '#8a6823', // the coffee in the cup: the money from one cup
  gold: '#c8a75e', goldEdge: '#8a6823', // money earned this year
  light: '#e9d9ac', lightEdge: '#b39554', // money kept in the shop
  beige: '#efe3c8', beigeEdge: '#b5a88c', // 股本 and shares
  paper: '#fffbf3', white: '#ffffff', glass: '#fdfaf3',
  hatch: '#cdbd9b', hatchBg: '#f4ecdd',
  label: '#66686d', value: '#3d4046', strong: '#22252a', accent: '#7a5c1f',
  mute: '#b5a88c', faint: '#d9cdb3', bulb: '#f5e5b0', metal: '#ddd3c2'
}

type Attrs = Record<string, string | number | undefined>
const n = (v: number) => Math.round(v * 10) / 10
const attrs = (o: Attrs) => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}="${typeof v === 'number' ? n(v) : v}"`).join('')
const el = (tag: string, o: Attrs, inner = '') => `<${tag}${attrs(o)}>${inner}</${tag}>`
const rect = (x: number, y: number, w: number, h: number, o: Attrs = {}) => el('rect', { x, y, width: w, height: h, ...o })
const circle = (cx: number, cy: number, r: number, o: Attrs = {}) => el('circle', { cx, cy, r, ...o })
const path = (d: string, o: Attrs = {}) => el('path', { d, fill: 'none', ...o })
const line = (x1: number, y1: number, x2: number, y2: number, o: Attrs = {}) => el('line', { x1, y1, x2, y2, ...o })

interface TextOptions { size?: number, weight?: number, fill?: string, anchor?: string }
function text(x: number, y: number, s: string, o: TextOptions = {}) {
  const { size = 13, weight, fill = C.label, anchor } = o
  return el('text', { x, y, 'font-size': size, 'font-weight': weight, fill, 'text-anchor': anchor }, s)
}
// a label and its amount on one line: 「材料 30 元」
function labelValue(x: number, y: number, name: string, amount: string, o: { faded?: boolean, size?: number, valueFill?: string } = {}) {
  const { faded = false, size = 17, valueFill = C.value } = o
  return el('text', { x, y },
    el('tspan', { 'font-size': 14, fill: C.label }, name) +
    el('tspan', { dx: 5, 'font-size': size, 'font-weight': 700, fill: faded ? C.label : valueFill }, amount))
}

// A stroke with an open chevron at its end. dir: direction of travel at the end, in degrees (0 = right, 90 = down).
function arrow(d: string, end: [number, number], dir: number, o: { color?: string, width?: number, head?: number } = {}) {
  const { color = C.ink, width = 2, head = 6.5 } = o
  const a = (dir * Math.PI) / 180, spread = 0.62
  const p1 = [end[0] - head * Math.cos(a - spread), end[1] - head * Math.sin(a - spread)]
  const p2 = [end[0] - head * Math.cos(a + spread), end[1] - head * Math.sin(a + spread)]
  const s = { 'stroke': color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }
  return path(d, s) + path(`M${n(p1[0]!)} ${n(p1[1]!)}L${n(end[0])} ${n(end[1])}L${n(p2[0]!)} ${n(p2[1]!)}`, s)
}

// Money is a plain circle: gold for what was earned this year, light gold for what stays in the shop.
const coin = (cx: number, cy: number, r: number, kind: 'gold' | 'light' = 'gold') =>
  circle(cx, cy, r, { 'fill': kind === 'gold' ? C.gold : C.light, 'stroke': kind === 'gold' ? C.goldEdge : C.lightEdge, 'stroke-width': r >= 11 ? 1.6 : 1.3 })

// A share is a square: beige, or white with a gold frame for 你的一股.
const share = (x: number, y: number, s: number, mine = false) =>
  rect(x, y, s, s, { 'rx': s * 0.2, 'fill': mine ? C.white : C.beige, 'stroke': mine ? C.goldEdge : C.beigeEdge, 'stroke-width': mine ? 2 : 1.3 })

// Diagonal hatching inside a rectangle: the part of the cup this step paid out.
function hatch(x0: number, y0: number, x1: number, y1: number, gap = 5.5) {
  let d = ''
  for (let c = x0 + y0 + gap / 2; c < x1 + y1; c += gap) {
    const xs = Math.max(x0, c - y1), xe = Math.min(x1, c - y0)
    if (xe - xs > 0.5) d += `M${n(xs)} ${n(c - xs)}L${n(xe)} ${n(c - xe)}`
  }
  return rect(x0, y0, x1 - x0, y1 - y0, { fill: C.hatchBg }) + path(d, { 'stroke': C.hatch, 'stroke-width': 1.2, 'stroke-linecap': 'round' })
}

// The cup, drawn flat: one outline, the handle a single stroke on the left, the coffee filling right up to the
// outline. Straight sides, so every 元 is the same height.
// liquid: what is left, 0–100. segs: paid parts in 元 counted from the bottom (100 → 70); now = paid in this step.
interface Cup { x: number, y: number, w: number, h: number, r: number, hw: number, lw: number }
interface CupState { liquid?: number, segs?: { from: number, to: number, now?: boolean }[], label?: string, labelSize?: number, lines?: boolean }
function mug(o: Cup & CupState) {
  const { x, y, w, h, r, hw, lw, liquid = 100, segs = [], label, labelSize = 18, lines = true } = o
  const lvl = (v: number) => y + h - (v * h) / 100
  const ink = { 'stroke': C.ink, 'stroke-width': lw, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }
  const from = (top: number) => `M${n(x)} ${n(top)}V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 0 ${n(x + r)} ${n(y + h)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 0 ${n(x + w)} ${n(y + h - r)}V${n(top)}Z`
  const ht = y + h * 0.2, hb = y + h * 0.56, ko = (hw * 4) / 3
  const out = [path(`M${n(x)} ${n(ht)}C${n(x - ko)} ${n(ht)} ${n(x - ko)} ${n(hb)} ${n(x)} ${n(hb)}`, { ...ink, 'stroke-width': lw * 2 }), path(from(y), { fill: C.white })]
  for (const sg of segs) if (sg.now) out.push(hatch(x, lvl(sg.from), x + w, lvl(sg.to)))
  if (lines) for (const sg of segs) if (sg.to > liquid + 0.01) out.push(line(x, lvl(sg.to), x + w, lvl(sg.to), { 'stroke': C.mute, 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }))
  if (liquid > 0) out.push(path(from(lvl(liquid)), { fill: C.coffee }))
  out.push(path(from(y), ink))
  if (label && liquid > 0) out.push(text(x + w / 2, (lvl(liquid) + y + h) / 2 + labelSize * 0.36, label, { size: labelSize, weight: 700, fill: C.white, anchor: 'middle' }))
  return { svg: out.join(''), lvl }
}

// The cups every step shares: the big one (steps 1–4), the small one (step 5) and the tiny ones (step 1, the route).
const BIG: Cup = { x: 54, y: 29, w: 110, h: 194, r: 24, hw: 24, lw: 2.4 }
const SMALL: Cup = { x: 42, y: 72, w: 48, h: 86, r: 11, hw: 11, lw: 2 }
const TINY = { w: 19, h: 30, r: 6, hw: 6.5, lw: 1.6, lines: false }

// ---- icons, each drawn in a 28 × 28 box ----
const g = (x: number, y: number, s: number, inner: string) => `<g transform="translate(${n(x)} ${n(y)})${s !== 1 ? ` scale(${s})` : ''}">${inner}</g>`
const ik = (w = 1.5) => ({ 'stroke': C.ink, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })
const BUST = 'M4.5 27V22.5a9.5 9.5 0 0 1 19 0V27Z'
function bean(cx: number, cy: number, rx: number, ry: number, deg: number) {
  return `<g transform="rotate(${deg} ${cx} ${cy})">` + el('ellipse', { cx, cy, rx, ry, fill: C.coffee, ...ik(1.4) }) +
    path(`M${n(cx)} ${n(cy - ry + 2.2)}C${n(cx - rx * 0.75)} ${n(cy - ry * 0.3)} ${n(cx + rx * 0.75)} ${n(cy + ry * 0.3)} ${n(cx)} ${n(cy + ry - 2.2)}`, { 'stroke': '#e0c68e', 'stroke-width': 1.4, 'stroke-linecap': 'round' }) + '</g>'
}
const icons: Record<string, (x: number, y: number, s?: number, fill?: string) => string> = {
  beans: (x, y, s = 1) => g(x, y, s, bean(14, 14.5, 7.4, 10.6, 30)),
  milk: (x, y, s = 1) => g(x, y, s,
    path('M9 11L11.5 7.2V5H16.5V7.2L19 11V24.5a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 9 24.5Z', { fill: C.white, ...ik() }) +
    rect(10.6, 2.2, 6.8, 2.8, { rx: 1, fill: C.gold, ...ik(1.2) })),
  paperCup: (x, y, s = 1) => g(x, y, s,
    path('M7 9H21L19.4 25.6a1.6 1.6 0 0 1-1.6 1.4h-7.6a1.6 1.6 0 0 1-1.6-1.4Z', { fill: C.white, ...ik() }) +
    rect(5.5, 5, 17, 4, { rx: 1.6, fill: C.paper, ...ik() })),
  key: (x, y, s = 1) => g(x, y, s, path('M14.5 14H25.5M21.5 14V18M25 14V17', ik(2)) + circle(9, 14, 5.8, { fill: C.light, ...ik() })),
  // 店員: a person with an apron, the apron only a fill
  barista: (x, y, s = 1) => g(x, y, s,
    path(BUST, { fill: C.paper }) + rect(10.2, 15.4, 7.6, 11.6, { fill: C.light }) + path(BUST, ik()) + circle(14, 8.6, 4.8, { fill: C.paper, ...ik() })),
  bulb: (x, y, s = 1) => g(x, y, s,
    path('M14 2.8a8.2 8.2 0 0 0-4.8 14.9V20h9.6v-2.3A8.2 8.2 0 0 0 14 2.8Z', { fill: C.bulb, ...ik() }) +
    path('M9.6 20H18.4V22.6a2.4 2.4 0 0 1-2.4 2.4h-4a2.4 2.4 0 0 1-2.4-2.4Z', { fill: C.metal, ...ik(1.3) })),
  // 稅: a public building with a flag
  tax: (x, y, s = 1) => g(x, y, s,
    path('M14 5V-1', ik(1.3)) + path('M14 -1L19.5 0.9L14 2.8Z', { fill: C.gold, ...ik(1.1) }) +
    path('M3.5 11.5L14 5L24.5 11.5Z', { fill: C.paper, ...ik() }) + path('M8 11.5V22.5M14 11.5V22.5M20 11.5V22.5', ik(1.8)) + path('M3.5 23.5H24.5', ik(2))),
  wallet: (x, y, s = 1) => g(x, y, s,
    rect(1.5, 6, 25, 18, { rx: 3.6, fill: C.paper, ...ik(1.6) }) +
    path('M17.5 11.75H26.5V18.25H17.5a3.25 3.25 0 0 1 0-6.5Z', { fill: C.beige, ...ik(1.4) }) + circle(18.8, 15, 1.25, { fill: C.ink })),
  person: (x, y, s = 1, fill = C.paper) => g(x, y, s, path(BUST, { fill, ...ik() }) + circle(14, 8.6, 4.8, { fill: C.paper, ...ik() }))
}

// The shop: the intro's storefront, also small in step 7. Drawn in a 100 × 112 box: sign, awning, window, door.
function shop(x: number, y: number, s = 1, { sign = true, lw = 1.8 } = {}) {
  const k = ik(lw / s)
  let inner = ''
  if (sign) inner += rect(10, 0, 80, 22, { rx: 6, fill: C.paper, ...k }) + text(50, 15.5, '巷口咖啡', { size: 12.5 / s, weight: 700, fill: C.accent, anchor: 'middle' })
  inner += rect(8, 40, 84, 72, { fill: C.paper, ...k })
  const aw = 92 / 5
  for (let i = 0; i < 5; i++) {
    const ax = 4 + i * aw
    inner += path(`M${n(ax)} 26H${n(ax + aw)}V40a${n(aw / 2)} ${n(aw / 2)} 0 0 1 ${n(-aw)} 0Z`, { fill: i % 2 ? C.paper : C.gold, ...k })
  }
  inner += rect(16, 58, 36, 28, { rx: 2, fill: C.glass, ...k })
  inner += rect(62, 64, 22, 48, { rx: 2, fill: C.beige, ...k }) + circle(79, 89, 1.8, { fill: C.ink })
  return g(x, y, s, inner)
}

const svg = (w: number, h: number, label: string, inner: string) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${inner}</svg>`

// ---- 第 1 堂的圖 ----
const W = 326, H = 252
const BRACKET = 172, COL = 186

// a bracket on the cup's right edge spanning one paid part, with its label group; parts paid before this step fade
function paidPart(y0: number, y1: number, pictures: string, words: string, faded = false) {
  const mid = (y0 + y1) / 2
  const d = y1 - y0 > 12 ? `M${BRACKET - 4} ${n(y0 + 1.5)}H${BRACKET}V${n(y1 - 1.5)}H${BRACKET - 4}M${BRACKET} ${n(mid)}H${BRACKET + 7}` : `M${BRACKET - 7} ${n(mid)}H${COL - 5}`
  return path(d, { 'stroke': faded ? C.faint : C.ink, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) + (faded ? `<g opacity="0.5">${pictures}</g>` : pictures) + words
}
const iconRow = (list: string[], y: number) => list.map((name, i) => icons[name]!(COL + i * 32, y, 1.1)).join('')
type Lvl = { lvl: (v: number) => number }
const material = (m: Lvl, faded = false) => paidPart(m.lvl(100), m.lvl(70), iconRow(['beans', 'milk', 'paperCup'], m.lvl(85) - 30), labelValue(COL, m.lvl(85) + 21, '材料', '30 元', { faded }), faded)
const fees = (m: Lvl, faded = false) => paidPart(m.lvl(70), m.lvl(20), iconRow(['key', 'barista', 'bulb'], m.lvl(45) - 30), labelValue(COL, m.lvl(45) + 21, '費用', '50 元', { faded }), faded)
const tax = (m: Lvl) => paidPart(m.lvl(20), m.lvl(16), icons.tax!(COL, m.lvl(18) - 14.5, 1.1), labelValue(COL + 38, m.lvl(18) + 6, '稅', '4 元'))

// coins of step 5 and step 6 sit in the same column: x 211–283, 24 apart
const COIN_X = [211, 235, 259, 283]
const coinBlock = (y0: number) => [y0, y0 + 24].map(y => COIN_X.map(x => coin(x, y, 9)).join('')).join('')
function frame(x: number, num: string, title: string) {
  return rect(x, 2, 158, 248, { 'rx': 12, 'fill': '#fffdf8', 'stroke': '#e4d9c4', 'stroke-width': 1 }) +
    circle(x + 17, 22, 10, { fill: C.coffee }) + text(x + 17, 26.2, num, { size: 12, weight: 700, fill: C.white, anchor: 'middle' }) +
    text(x + 33, 27, title, { size: 13, weight: 700, fill: C.strong })
}
const dots = (x: number, y: number) => [0, 1, 2].map(i => circle(x + i * 5.5, y, 1.5, { fill: C.label })).join('')

const PICTURES: Record<string, () => string> = {
  intro() {
    const ground = { 'stroke': C.faint, 'stroke-width': 2, 'stroke-linecap': 'round' }
    let s = line(10, 172, 118, 172, ground) + line(192, 172, 316, 172, ground)
    s += icons.person!(10, 172 - 27 * 1.55, 1.55) + icons.person!(70, 172 - 27 * 1.55, 1.55) + icons.person!(62 - 14 * 1.85, 172 - 27 * 1.85, 1.85, C.gold)
    s += shop(204, 60, 1)
    s += arrow('M108 112C124 72 170 64 199 100', [199, 100], 52) + share(138.5, 73, 12)
    s += text(150, 62, '出錢開店', { weight: 700, fill: C.value, anchor: 'middle' })
    s += arrow('M201 152C181 196 131 196 111 154', [111, 154], -116) + coin(156, 185, 6.5)
    s += text(62, 194, '股東（包括你）', { anchor: 'middle' }) + text(254, 194, '一杯 100 元', { weight: 700, fill: C.accent, anchor: 'middle' })
    s += text(156, 213, '賺的錢，發一部分給股東', { weight: 700, fill: C.value, anchor: 'middle' })
    return svg(326, 220, '股東一起出錢開了巷口咖啡；店裡一杯咖啡賣 100 元，賺的錢發一部分給股東', s)
  },
  // the route: 一杯 → 一年 → 每一股 → 發給你
  route() {
    const arr = (x: number) => arrow(`M${x} 30H${x + 22}`, [x + 22, 30], 0, { color: C.mute, head: 5.5 })
    let s = mug({ ...TINY, x: 22, y: 13, w: 21, h: 32, hw: 7 }).svg
    s += arr(62) + [[103, 21], [119, 21], [103, 37], [119, 37]].map(([x, y]) => coin(x!, y!, 6.2)).join('')
    s += arr(140) + share(180, 14, 30, true) + coin(195, 29, 8.4) + arr(224) + icons.wallet!(258, 13, 1.55)
    s += ['一杯', '一年', '每一股', '發給你'].map((t, i) => text([31, 111, 195, 280][i]!, 72, t, { fill: C.value, anchor: 'middle' })).join('')
    return svg(326, 84, '路線：一杯咖啡，到一年賺的錢，到每一股，再到發給你的錢', s)
  },
  step1() {
    const m = mug({ ...BIG, liquid: 100, label: '100 元', labelSize: 20 })
    let tiny = ''
    for (let i = 0; i < 3; i++) tiny += mug({ ...TINY, x: COL + 8 + i * 32, y: 103 }).svg
    tiny += [0, 1, 2].map(i => circle(COL + 101 + i * 7, 118, 1.8, { fill: C.label })).join('')
    const right = text(COL, 89, '一年賣 5 萬杯') + tiny + labelValue(COL, 166, '收進', '500 萬元', { size: 18, valueFill: C.strong })
    return svg(W, H, '一杯裝滿的咖啡代表 100 元；旁邊幾個小杯子代表一年賣 5 萬杯，收進 500 萬元', m.svg + right)
  },
  step2() {
    const m = mug({ ...BIG, liquid: 70, segs: [{ from: 100, to: 70, now: true }], label: '70 元' })
    return svg(W, H, '一杯 100 元的咖啡，倒掉咖啡豆、牛奶、杯子這些材料的 30 元，還剩 70 元', m.svg + material(m))
  },
  step3() {
    const m = mug({ ...BIG, liquid: 20, segs: [{ from: 100, to: 70 }, { from: 70, to: 20, now: true }], label: '20 元', labelSize: 16 })
    return svg(W, H, '70 元再付掉房租、店員薪水、水電這些費用的 50 元，還剩 20 元', m.svg + material(m, true) + fees(m))
  },
  step4() {
    const m = mug({ ...BIG, liquid: 16, segs: [{ from: 100, to: 70 }, { from: 70, to: 20 }, { from: 20, to: 16, now: true }], label: '16 元', labelSize: 15 })
    return svg(W, H, '20 元再繳 4 元的稅，最後留下 16 元', m.svg + material(m, true) + fees(m, true) + tax(m))
  },
  step5() {
    const m = mug({ ...SMALL, liquid: 16, segs: [{ from: 100, to: 70 }, { from: 70, to: 20 }, { from: 20, to: 16 }] })
    const left = m.svg + text(66, 187, '一杯留下', { anchor: 'middle' }) + text(66, 211, '16 元', { size: 17, weight: 700, fill: C.accent, anchor: 'middle' })
    const mid = text(147, 103, '× 5 萬杯', { size: 15, weight: 700, fill: C.value, anchor: 'middle' }) + arrow('M112 116H184', [184, 116], 0, { width: 2.4, head: 7 })
    const right = coinBlock(104) + text(247, 187, '一年留下', { anchor: 'middle' }) + text(247, 213, '80 萬元', { size: 24, weight: 700, fill: C.accent, anchor: 'middle' })
    return svg(W, H, '一杯留下 16 元，乘上一年賣的 5 萬杯，一年留下 80 萬元', left + mid + right)
  },
  step6() {
    // ① the 200 萬元 block, cut into shares
    let a = frame(2, '1', '店分成幾股？')
    a += rect(36, 44, 90, 72, { 'rx': 6, 'fill': C.beige, 'stroke': C.beigeEdge, 'stroke-width': 1.3 })
    a += path('M54 44V116M72 44V116M90 44V116M108 44V116M36 62H126M36 80H126M36 98H126', { 'stroke': C.beigeEdge, 'stroke-width': 1, 'stroke-dasharray': '2.5 3' })
    a += text(81, 135, '股東拿出 200 萬元', { size: 12, anchor: 'middle' }) + arrow('M81 143V162', [81, 162], 90)
    const rowX = (cx: number) => [0, 1, 2, 3, 4].map(i => cx - 55 + i * 23)
    a += rowX(76).map(x => share(x, 170, 18)).join('') + dots(136, 179)
    a += text(81, 208, '20 萬股', { size: 12.5, weight: 700, fill: C.strong, anchor: 'middle' }) + text(81, 225, '一股 10 元', { size: 11.5, anchor: 'middle' })
    // ② the year's coins, spread over every share
    let b = frame(166, '2', '淨利攤給每一股')
    b += coinBlock(54) + text(247, 109, '淨利 80 萬元', { size: 12, weight: 700, fill: C.accent, anchor: 'middle' }) + arrow('M247 117V162', [247, 162], 90)
    const xs = rowX(242)
    b += xs.map((x, i) => share(x, 170, 18, i === 0) + coin(x + 9, 179, 4.6)).join('') + dots(302, 179)
    b += path(`M${xs[0]! + 9} 189.5L${xs[0]! + 13} 201`, { 'stroke': C.goldEdge, 'stroke-width': 1.4, 'stroke-linecap': 'round' })
    b += share(xs[0]!, 202, 38, true) + coin(xs[0]! + 19, 221, 10.5)
    b += text(xs[0]! + 46, 216, '你的一股', { size: 11.5 }) + text(xs[0]! + 46, 237, '4 元', { size: 17, weight: 700, fill: C.accent })
    return svg(W, H, '淨利 80 萬元，每一股賺多少？兩格圖：第一格，店分成幾股：股東拿出的 200 萬元一整塊切成 20 萬股，一股 10 元；第二格，淨利 80 萬元攤給每一股，每一股都分到一枚硬幣，你的一股是 4 元', a + b)
  },
  step7() {
    let s = text(54, 84, '你的一股', { anchor: 'middle' }) + share(24, 94, 60, true) + coin(54, 124, 16)
    s += text(54, 186, '4 元', { size: 22, weight: 700, fill: C.accent, anchor: 'middle' })
    s += arrow('M92 108C106 94 114 86 128 80', [128, 80], -24, { width: 2.2 })
    s += coin(150, 74, 12.4) + text(170, 80.5, '2.4 元', { size: 18, weight: 700, fill: C.accent })
    s += arrow('M226 74H242', [242, 74], 0, { color: C.mute }) + icons.wallet!(252, 48, 1.75) + text(276, 110, '發給你', { fill: C.value, anchor: 'middle' })
    s += arrow('M92 140C106 154 114 162 128 168', [128, 168], 24, { width: 2.2 })
    s += coin(150, 176, 10.1, 'light') + text(168, 182, '1.6 元', { size: 16, weight: 700, fill: C.value })
    s += arrow('M226 176H242', [242, 176], 0, { color: C.mute }) + shop(252, 146, 0.48, { sign: false, lw: 1.7 }) + text(276, 218, '留在店裡', { fill: C.value, anchor: 'middle' })
    return svg(W, H, '你的一股賺 4 元，這枚圓圈分成兩枚：2.4 元發現金給你，1.6 元留在店裡', s)
  }
}

export function learnPicture(key: string): string {
  return PICTURES[key]?.() ?? ''
}

// 小結「這堂課走過的路」每一列前面的 24px 小圖
const PATH_ICONS: Record<string, () => string> = {
  cup: () => mug({ ...TINY, x: 8, y: 3, w: 13, h: 18, r: 4, hw: 5, lw: 1.5 }).svg,
  coins: () => [[7, 7], [17, 7], [7, 17], [17, 17]].map(([x, y]) => coin(x!, y!, 4.4)).join(''),
  share: () => share(2, 2, 20, true) + coin(12, 12, 5.4),
  wallet: () => icons.wallet!(-1, -1, 0.93)
}
export function learnPathIcon(key: string): string {
  const inner = PATH_ICONS[key]?.()
  return inner ? `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>` : ''
}
