// 新手專區的插畫（2026-12-04，七堂課的「巷口咖啡」）。從設計畫布那一套零件搬來，同一組線寬、大小、顏色：每一步都是同一個杯子，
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

// Money is a circle: gold for what was earned this year, light gold for what stays in the shop. A circle big enough on a phone carries a $
// (2026-12-07，使用者：「圓圈圈icon能不能標上金錢符號? 比如$」「只在圓圈圈夠大的時候標上就好」，例子是第 1 堂第 6 步淨利 80 萬元那八枚)：
// 圖在手機上最寬 300px，那八枚畫出來半徑 8.3px；8px 以上才標，小的只是一個圓。一股（方形）裡那一枚也標（同日，使用者：
// 「盈餘發放率是什麼 你的一股 4 元 裡面的圓圈圈現在沒有 $ ，請補上」），只看大小
let pxPerUnit = 1
const DOLLAR_MIN_PX = 8
const coin = (cx: number, cy: number, r: number, kind: 'gold' | 'light' = 'gold') =>
  circle(cx, cy, r, { 'fill': kind === 'gold' ? C.gold : C.light, 'stroke': kind === 'gold' ? C.goldEdge : C.lightEdge, 'stroke-width': r >= 11 ? 1.6 : 1.3 }) +
  (r * pxPerUnit < DOLLAR_MIN_PX ? '' : text(cx, cy + r * 0.42, '$', { size: r * 1.2, weight: 700, fill: kind === 'gold' ? C.ink : C.goldEdge, anchor: 'middle' }))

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
interface CupState { liquid?: number, segs?: { from: number, to: number, now?: boolean }[], label?: string, labelSize?: number, lines?: boolean, handle?: number }
function mug(o: Cup & CupState) {
  const { x, y, w, h, r, hw, lw, liquid = 100, segs = [], label, labelSize = 18, lines = true, handle = lw * 2 } = o
  const lvl = (v: number) => y + h - (v * h) / 100
  const ink = { 'stroke': C.ink, 'stroke-width': lw, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }
  const from = (top: number) => `M${n(x)} ${n(top)}V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 0 ${n(x + r)} ${n(y + h)}H${n(x + w - r)}A${n(r)} ${n(r)} 0 0 0 ${n(x + w)} ${n(y + h - r)}V${n(top)}Z`
  const ht = y + h * 0.2, hb = y + h * 0.56, ko = (hw * 4) / 3
  const out = [path(`M${n(x)} ${n(ht)}C${n(x - ko)} ${n(ht)} ${n(x - ko)} ${n(hb)} ${n(x)} ${n(hb)}`, { ...ink, 'stroke-width': handle }), path(from(y), { fill: C.white })]
  for (const sg of segs) if (sg.now) out.push(hatch(x, lvl(sg.from), x + w, lvl(sg.to)))
  if (lines) for (const sg of segs) if (sg.to > liquid + 0.01) out.push(line(x, lvl(sg.to), x + w, lvl(sg.to), { 'stroke': C.mute, 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }))
  if (liquid > 0) out.push(path(from(lvl(liquid)), { fill: C.coffee }))
  out.push(path(from(y), ink))
  if (label && liquid > 0) out.push(text(x + w / 2, (lvl(liquid) + y + h) / 2 + labelSize * 0.36, label, { size: labelSize, weight: 700, fill: C.white, anchor: 'middle' }))
  return { svg: out.join(''), lvl }
}

// The cups every step shares: the big one (steps 1–4), the small one (step 5) and the tiny ones (step 1, the cup icon of the route and the recap).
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

// The shop, drawn in a 100 × 112 box with its base on y = 112: a coffee-coloured sign band with the name in white across the
// top of the front, a window and a door. Big on the intro, small (no words on the band) in step 7 and lesson 2.
// 2026-12-05 重畫（使用者：「我嫌那個咖啡廳的圖示醜」）：原本是五片半圓的波浪遮雨棚，招牌是浮在屋頂上的一塊白牌子，看起來像市場的攤位。
// 現在招牌就是門面上緣那條橫幅（咖啡色、白字），窗戶放大；每一塊都是一個外框，沒有重複的花紋。四個版本並排給使用者挑
// （直條紋遮雨棚、只有橫幅、橫幅加一片細遮雨棚、原本的），他選只有橫幅的：「請改成只有招牌橫幅的版本」。
// sign: the words on the band (the shop's name by default, another word such as 分店, or false for none). cup: a cup in the
// window (the intro only; at the small size it would be a speck).
function shop(x: number, y: number, s = 1, { sign = '巷口咖啡', lw = 1.8, cup = false, signSize = 13 }: { sign?: string | false, lw?: number, cup?: boolean, signSize?: number } = {}) {
  const k = ik(lw / s)
  let inner = rect(9, 50, 82, 62, { fill: C.paper, ...k })
  inner += rect(3, 26, 94, 26, { rx: 5, fill: C.coffee, ...k })
  if (sign) inner += text(50, 39 + (signSize / s) * 0.36, sign, { size: signSize / s, weight: 700, fill: C.white, anchor: 'middle' })
  inner += rect(16, 61, 43, 31, { rx: 2, fill: C.glass, ...k })
  if (cup) inner += mug({ ...TINY, x: 32.5, y: 69, w: 10, h: 14, r: 3.2, hw: 3.8, lw: 1.3 / s, handle: 1.8 / s }).svg
  inner += rect(66, 65, 18, 47, { rx: 2, fill: C.beige, ...k }) + circle(70.5, 90, 1.8, { fill: C.ink })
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
  // 開場的大圖：你和其他股東在左、店在右，中間兩條直線箭頭上下並排（2026-12-05 重畫，使用者：「圖例說明有點醜」「我想改的是上面那張比較大的圖」）。
  // 原本是兩條弧線夾在人和店中間：說明只能擠在圖的上下緣（底下一度三行字、三種字樣），上面三分之一是空的。三種構圖並排給他挑：
  // 甲 直的迴圈（店在上、人在下，弧線一左一右）、乙 這一版、丙 原本的弧線只挪字；先上了甲，他看過之後回：「開場大圖請改為乙版本」。
  // 每一句說明就在自己那條箭頭旁邊：「出錢開店」在上面那條的上方，「賺的錢，發一部分」在下面那條的下方；人和店底下各一行。
  // 上面的箭頭帶一股（方形），下面的帶一枚錢（圓形）；櫥窗裡放一杯，這家店才看得出是咖啡廳
  intro() {
    // 人和店排在同一條水平的軸線上（y = A，店的正中間），兩條箭頭在軸線上下各 14：人的圖示原本貼著底、比箭頭低一截，
    // 使用者 2026-12-05：「你和其他股東的圖示，請做垂直置中」。人不站在地上了，兩條地面線一起拿掉。
    // 人底下那行字留在最底下、跟「一杯 100 元」同一行：跟著人往上的話，會跟「賺的錢，發一部分」排成一行，讀起來像同一句話
    const A = 53, base = 96, people = A + 19.4
    let s = icons.person!(4, people - 27 * 1.4, 1.4) + icons.person!(58, people - 27 * 1.4, 1.4) + icons.person!(50.6 - 14 * 1.67, people - 27 * 1.67, 1.67, C.gold)
    s += shop(223, base - 112, 1, { cup: true })
    s += arrow(`M104 ${A - 14}H220`, [220, A - 14], 0) + share(122, A - 20, 12)
    s += arrow(`M220 ${A + 14}H104`, [104, A + 14], 180) + coin(196, A + 14, 6.5)
    s += text(162, A - 28, '出錢開店', { weight: 700, fill: C.value, anchor: 'middle' })
    s += text(162, A + 35, '賺的錢，發一部分', { weight: 700, fill: C.value, anchor: 'middle' })
    s += text(50.6, base + 21, '你和其他股東', { anchor: 'middle' }) + text(273, base + 21, '一杯 100 元', { weight: 700, fill: C.accent, anchor: 'middle' })
    // 招牌橫幅頂端在 y 10、最底下那行字到 base + 25：上下各留約 8
    return svg(W, base + 32, '你和其他股東出錢開了巷口咖啡；店裡一杯咖啡賣 100 元，賺的錢發一部分給股東', s)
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
    a += text(81, 135, '假設股東拿出 200 萬元', { size: 12, anchor: 'middle' }) + arrow('M81 143V162', [81, 162], 90)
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
    return svg(W, H, '淨利 80 萬元，每一股賺多少？兩格圖：第一格，店分成幾股：假設股東拿出 200 萬元，一整塊切成 20 萬股，一股 10 元；第二格，淨利 80 萬元攤給每一股，每一股都分到一枚硬幣，你的一股是 4 元', a + b)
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

// ---- 第 2～7 堂的圖（2026-12-04 從設計畫布 v3 的分鏡搬來，同一組零件；畫在 248 × 164 裡，底板上照寬度放大）----
const iconsMore: Record<string, (x: number, y: number, s?: number) => string> = {
  // 咖啡機：設備。上面那一條只是底色
  machine: (x, y, s = 1) => g(x, y, s,
    rect(4, 2.5, 20, 23.5, { rx: 2.5, fill: C.paper }) + path('M4 9V5a2.5 2.5 0 0 1 2.5-2.5h15A2.5 2.5 0 0 1 24 5V9Z', { fill: C.beige }) +
    rect(4, 2.5, 20, 23.5, { rx: 2.5, fill: 'none', ...ik() }) + path('M14 11.5V15', ik(1.4)) +
    path('M10.5 17.5H17.5V21.5a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2Z', { fill: C.white, ...ik(1.2) })),
  // 收銀機：現金
  register: (x, y, s = 1) => g(x, y, s,
    rect(8, 4.5, 12, 7, { rx: 1.2, fill: C.beige, ...ik(1.3) }) +
    path('M5 11.5H23L25 21H3Z', { fill: C.paper, ...ik() }) + [9.5, 14, 18.5].map(cx => circle(cx, 16.2, 1.2, { fill: C.ink })).join('') +
    rect(3, 21, 22, 5, { rx: 1, fill: C.light, ...ik(1.3) })),
  // 銀行：公家的建築加一枚硬幣
  bank: (x, y, s = 1) => g(x, y, s,
    path('M3.5 11.5L14 4L24.5 11.5Z', { fill: C.paper, ...ik() }) + circle(14, 8.7, 2, { fill: C.gold, ...ik(1.1) }) +
    path('M8 11.5V22.5M14 11.5V22.5M20 11.5V22.5', ik(1.8)) + path('M3.5 23.5H24.5', ik(2)))
}
type Opts = TextOptions
const cap = (x: number, y: number, s: string, o: Opts = {}) => text(x, y, s, { size: 12, fill: C.value, anchor: 'middle', ...o })
const small = (x: number, y: number, s: string, o: Opts = {}) => text(x, y, s, { size: 11, anchor: 'middle', ...o })
const bold = (x: number, y: number, s: string, o: Opts = {}) => text(x, y, s, { size: 13, weight: 700, fill: C.value, anchor: 'middle', ...o })
const gold = (x: number, y: number, s: string, o: Opts = {}) => text(x, y, s, { size: 13, weight: 700, fill: C.accent, anchor: 'middle', ...o })
const ink = (w = 1.8) => ({ 'stroke': C.ink, 'stroke-width': w, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })
const ground = (x0: number, x1: number, y: number) => line(x0, y, x1, y, { 'stroke': C.faint, 'stroke-width': 2, 'stroke-linecap': 'round' })
// a side view of a coin stack, bottom at y
function stack(cx: number, y: number, count: number, { w = 40, h = 6, ghost = false } = {}) {
  let s = ''
  for (let i = 0; i < count; i++) s += rect(cx - w / 2, y - (i + 1) * (h - 0.6), w, h, { 'rx': h / 2, 'fill': ghost ? C.paper : C.gold, 'stroke': ghost ? C.mute : C.goldEdge, 'stroke-width': 1.1 })
  return s
}
function priceTag(x: number, y: number, w: number, h: number, words: string, size = 20) {
  const k = h / 2
  const hx = x + w - k + 1, hy = y + k
  return path(`M${x + 6} ${y}H${x + w - k}L${x + w} ${y + k}L${x + w - k} ${y + h}H${x + 6}a6 6 0 0 1-6-6V${y + 6}a6 6 0 0 1 6-6Z`, { fill: C.paper, ...ink(2) }) +
    circle(hx, hy, 3.2, { fill: '#efe8da', ...ink(1.5) }) +
    text(x + (w - k) / 2 + 2, y + k + size * 0.36, words, { size, weight: 700, fill: C.accent, anchor: 'middle' })
}
const doc = (x: number, y: number, w: number, h: number) =>
  path(`M${x} ${y}H${x + w - 9}L${x + w} ${y + 9}V${y + h}H${x}Z`, { fill: C.paper, ...ink(1.8) }) + path(`M${x + w - 9} ${y}V${y + 9}H${x + w}`, ink(1.4))
function bars(list: [number, string?][], { base, x0, pitch, w, scale }: { base: number, x0: number, pitch: number, w: number, scale: number }) {
  return list.map(([v, kind], i) => {
    const x = x0 + i * pitch, h = v * scale
    return rect(x, base - h, w, h, { 'rx': 3, 'fill': kind === 'now' ? C.coffee : C.light, 'stroke': kind === 'now' ? 'none' : C.lightEdge, 'stroke-width': 1 })
  }).join('') + line(x0 - 12, base, x0 + (list.length - 1) * pitch + w + 12, base, { 'stroke': C.mute, 'stroke-width': 1.4 })
}
const people = (cx: number, bottom: number, s = 0.9) => [-20, 0, 20].map(dx => icons.person!(cx + dx - 14 * s, bottom - 27 * s, s)).join('')
function grid(x0: number, y0: number, kind: 'coin' | 'share', cols = 5, rows = 4, t = 12, pitch = 14) {
  let s = ''
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = x0 + c * pitch, y = y0 + r * pitch
    s += kind === 'coin' ? coin(x + t / 2, y + t / 2, t / 2, 'light') : share(x, y, t)
  }
  return s
}
// 股東的錢 320 萬元：這些年留下的 120 萬元（12 枚淡金圓圈）疊在開店拿出的股本 200 萬元（20 格米色）上面，一個 10 萬元
const equity = (x0: number, y0: number) => grid(x0, y0, 'coin', 4, 3) + grid(x0, y0 + 46, 'share', 4, 5)
const OWE = '#bdb5a8'
const coinRows = (x0: number, y0: number, cols: number, step: number, r: number) => [0, 1].map(row => Array.from({ length: cols }, (_, c) => coin(x0 + c * step, y0 + row * step, r)).join('')).join('')
// 名稱小字接金額粗字，置中（第 2 堂第 1 步、第 4 堂第 1 步）
const amount = (x: number, y: number, name: string, value: string, valueFill: string = C.value, nameSize = 11, valueSize = 13) =>
  el('text', { x, y, 'text-anchor': 'middle' }, el('tspan', { 'font-size': nameSize, fill: C.label }, name) + el('tspan', { 'dx': 4, 'font-size': valueSize, 'font-weight': 700, fill: valueFill }, value))
// 一股的價錢，第 4 堂本益比與股價淨值比兩張圖同一個畫法（2026-12-08，使用者：「一股的價錢 在 本益比 與 淨值比 於 圖上的呈現 請一致」）：
// 上面正中間一個價錢牌、左邊寫一股的價錢，下面一個括號接到它等於幾個什麼
const priceOnTop = () => priceTag(84, 18, 80, 36, '40 元', 15) + small(76, 40.5, '一股的價錢', { anchor: 'end' })
const braceUnder = (x0: number, x1: number, y: number) =>
  path(`M${x0} ${y + 4}V${y}H${x1}V${y + 4}M${(x0 + x1) / 2} ${y}V${y - 8}`, { 'stroke': C.mute, 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })

// 第 5 堂的收銀機（2026-12-09 重新排：從一年賣的 500 萬元一筆一筆扣到能自由運用的錢）：第 1 堂的杯子拿掉把手，咖啡色是還在手上的錢，
// 每付一筆倒掉一層（斜線是這一步付的，虛線是之前付的）。數字都是萬元，top 是整個筒子代表多少
function cashBox(x: number, y: number, w: number, h: number, top: number, left: number, paid: { from: number, to: number, now?: boolean }[], label: string, labelSize = 13) {
  const pct = (v: number) => (v / top) * 100
  const m = mug({ x, y, w, h, r: 10, hw: 0, lw: 2, handle: 0, liquid: pct(left), segs: paid.map(seg => ({ from: pct(seg.from), to: pct(seg.to), now: seg.now })), label, labelSize })
  return { svg: m.svg, lvl: (v: number) => m.lvl(pct(v)) }
}
// 筒子右邊的括號，框住付掉的那一層；之前付的變淡（同第 1 堂的 paidPart）
const cashBracket = (bx: number, y0: number, y1: number, faded = false) =>
  path(`M${bx - 4} ${n(y0 + 1.5)}H${bx}V${n(y1 - 1.5)}H${bx - 4}M${bx} ${n((y0 + y1) / 2)}H${bx + 6}`, { 'stroke': faded ? C.faint : C.ink, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
// 第 2、3 步右邊：帳上賺的 80 萬元畫成 10 枚淡色硬幣，旁邊是收銀機裡的錢，一枚 8 萬元
const cashCompare = (coins: number, label: string) =>
  stack(140, 130, 10, { ghost: true, w: 34 }) + stack(212, 130, coins, { w: 34 }) + line(118, 130, 238, 130, { 'stroke': C.mute, 'stroke-width': 1.4 }) +
  cap(140, 150, '帳上 80 萬元', { size: 11 }) + gold(212, 150, label, { size: 11 })

const STORY: Record<string, [string, () => string]> = {
  // 第 2 堂：配息穩不穩
  'dividends-intro': ['一年賺的錢，一部分分給股東，一部分留在店裡', () =>
    coinRows(33, 72, 4, 18, 7.2) + small(60, 122, '一年賺的錢', { size: 12, fill: C.value }) +
    arrow('M104 74C116 64 126 56 140 50', [140, 50], -28) + arrow('M104 96C116 106 126 114 140 120', [140, 120], 28) +
    people(191, 52) + small(191, 70, '分給股東', { fill: C.value }) +
    ground(160, 222, 141.5) + shop(169, 92, 0.44, { sign: false, lw: 1.6 }) + small(191, 157, '留在店裡', { fill: C.value })],
  // 每賺 100 元＝一排 10 枚（一枚 10 元）：6 枚金色往下到股東、4 枚淡金往下到店，60% 數得出來（2026-12-08，使用者說原本的圖「邏輯不明確」，
  // 看過三案選甲）。原本上下兩列：你的一股 4 元與每賺 100 元畫成一樣大的圓、換算要讀者自己做，分成兩份排成一串像接力，去向只靠圖例
  'dividends-1': ['每賺 100 元畫成 10 枚圓圈：6 枚發給股東，是 60 元；4 枚留在店裡，是 40 元', () => {
    const r = 8, pitch = 20, gap = 8, y = 58
    const gx = [0, 1, 2, 3, 4, 5].map(i => 30 + i * pitch)
    const lx = [0, 1, 2, 3].map(i => gx[5]! + pitch + gap + i * pitch)
    const brace = (x0: number, x1: number) => path(`M${x0} ${y + 12}V${y + 16}H${x1}V${y + 12}M${(x0 + x1) / 2} ${y + 16}V${y + 22}`, { 'stroke': C.mute, 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
    const gMid = (gx[0]! + gx[5]!) / 2, lMid = (lx[0]! + lx[3]!) / 2
    return amount(124, 32, '每賺', '100 元', C.value, 12, 14) +
      gx.map(x => coin(x, y, r)).join('') + lx.map(x => coin(x, y, r, 'light')).join('') +
      brace(gx[0]! - r, gx[5]! + r) + brace(lx[0]! - r, lx[3]! + r) +
      people(gMid, 122) + shop(lMid - 17, 84, 0.34, { sign: false, lw: 1.6 }) +
      amount(gMid, 144, '發給股東', '60 元', C.accent) + amount(lMid, 144, '留在店裡', '40 元')
  }],
  'dividends-2': ['留下的錢，拿去換新咖啡機、存起來開分店', () =>
    coin(112, 24, 9, 'light') + text(126, 28.5, '留下的錢', { size: 11 }) +
    arrow('M104 36C96 46 90 52 82 58', [82, 58], 145, { color: C.mute, width: 1.8, head: 5 }) + arrow('M120 36C134 46 152 52 166 58', [166, 58], 25, { color: C.mute, width: 1.8, head: 5 }) +
    ground(36, 102, 125) + iconsMore.machine!(45, 68, 2.05) + cap(69, 148, '換新咖啡機') +
    ground(150, 216, 125) + shop(158, 69, 0.5, { sign: '分店', lw: 1.6, signSize: 10 }) +
    cap(183, 148, '存著開分店')],
  'dividends-3': ['開店 5 年，每年都有發', () => {
    const xs = [32, 78, 124, 170, 216]
    return xs.map(x => coin(x, 58, 12)).join('') +
      line(16, 88, 232, 88, { 'stroke': C.mute, 'stroke-width': 1.4, 'stroke-linecap': 'round' }) + xs.map(x => line(x, 84, x, 92, { 'stroke': C.mute, 'stroke-width': 1.4 })).join('') +
      xs.map((x, i) => small(x, 108, `第 ${i + 1} 年`)).join('') + cap(124, 146, '開店 5 年，每年都有發', { size: 13 })
  }],
  // 第 3 堂：會不會用錢賺錢
  'equity-intro': ['股東放在店裡的錢，加上一年賺的錢', () =>
    equity(37, 14) + cap(64, 150, '股東的錢') + bold(127, 82, '＋', { size: 18 }) +
    coinRows(167, 68, 4, 16, 6) + gold(191, 150, '一年賺多少？', { size: 12 })],
  'equity-1': ['股東的錢 320 萬元：上面 12 枚圓圈是這些年留下的 120 萬元，下面 20 格是開店拿出的股本 200 萬元', () =>
    equity(34, 14) + path('M98 15H102V53H98M98 61H102V127H98', { 'stroke': C.ink, 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) +
    text(112, 30, '這些年留下的', { size: 11 }) + text(112, 48, '120 萬元', { size: 13, weight: 700, fill: C.value }) +
    text(112, 90, '開店拿出的股本', { size: 11 }) + text(112, 108, '200 萬元', { size: 13, weight: 700, fill: C.value }) +
    bold(61, 152, '股東的錢 320 萬元', { size: 12 })],
  // 一排 4 格旁邊 1 枚，四分之一數得出來（2026-12-27，使用者：「圖文要再順過」）；原本是 320 萬元一個箭頭指到 80 萬元，讀起來像只剩 80 萬
  'equity-2': ['股東的錢 320 萬元排成 8 排，一排 4 格；每一排旁邊有 1 枚一年賺的錢，8 枚一共 80 萬元', () =>
    equity(34, 14) + [20, 34, 48, 66, 80, 94, 108, 122].map(y => coin(108, y, 6)).join('') +
    path('M120 15H124V127H120', { 'stroke': C.ink, 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) +
    text(134, 58, '一年賺的', { size: 11 }) + text(134, 76, '80 萬元', { size: 13, weight: 700, fill: C.accent }) + text(134, 94, '每 4 格，賺 1 枚', { size: 11 }) +
    bold(61, 152, '股東的錢 320 萬元', { size: 12 })],
  'equity-3': ['股東的錢 320 萬元攤給 20 萬股，你的一股 16 元：股本 10 元加上留下的 6 元', () =>
    equity(29, 14) + gold(56, 150, '320 萬元', { size: 12, fill: C.value }) +
    bold(118, 68, '÷ 20 萬股', { size: 11 }) + bold(118, 88, '＝', { size: 18 }) +
    text(176, 40, '你的一股', { size: 11, weight: 700, fill: C.value, anchor: 'middle' }) +
    // 一股的 16 元照比例：上面留下的 6、下面股本 10
    path('M154 66.5V58a8 8 0 0 1 8-8H190a8 8 0 0 1 8 8V66.5Z', { fill: C.light }) + path('M154 66.5H198V86a8 8 0 0 1-8 8H162a8 8 0 0 1-8-8Z', { fill: C.beige }) +
    line(156, 66.5, 196, 66.5, { 'stroke': C.lightEdge, 'stroke-width': 1, 'stroke-dasharray': '2 2' }) +
    rect(154, 50, 44, 44, { 'rx': 8, 'fill': 'none', 'stroke': C.goldEdge, 'stroke-width': 2.2 }) +
    gold(176, 120, '一股 16 元', { size: 12 }) + small(176, 137, '股本 10＋留下 6', { size: 10.5 })],
  // 第 4 堂：現在貴不貴
  'valuation-intro': ['巷口咖啡的股票，一股 40 元', () => priceTag(62, 52, 112, 52, '40 元', 22) + cap(118, 140, '巷口咖啡一股')],
  // 用年數講本益比（2026-12-08 提案，使用者：「要改成過了"幾年"，公司可以賺夠股東的投資成本」）：一年一枚 4 元，十枚合起來是一股的 40 元
  'valuation-1': ['一股 40 元；每股一年賺 4 元，一年畫一枚，要 10 年才賺回 40 元', () => {
    const r = 8, pitch = 20, y = 86
    const xs = Array.from({ length: 10 }, (_, i) => 34 + i * pitch)
    return priceOnTop() + braceUnder(xs[0]! - r, xs[9]! + r, y - 16) +
      xs.map(x => coin(x, y, r)).join('') +
      small(xs[0]!, y + 26, '第 1 年') + small(xs[9]!, y + 26, '第 10 年') +
      amount(124, 146, '一枚是一年賺的', '4 元', C.accent)
  }],
  // 股價是幾個每股淨值（2026-12-08，使用者：「這邊圖示說明我看不懂」，看過三案選甲）：跟本益比那張同一個畫法，價錢牌下面的括號接到
  // 兩格半；每股淨值是第 3 堂那個方形，16＋16＋8 剛好 40 元。原本是前面沒出現過的房子，加一個指到價錢牌的箭頭，讀起來像房子「變成」40
  'valuation-2': ['一股 40 元，等於兩個半每股淨值 16 元：16＋16＋8', () => {
    const s = 32, y = 78, r = s * 0.2
    const label = (x: number, words: string) => text(x, y + s / 2 + 4.6, words, { size: 13, weight: 700, fill: C.value, anchor: 'middle' })
    const whole = (x: number) => rect(x, y, s, s, { 'rx': r, 'fill': C.beige, 'stroke': C.goldEdge, 'stroke-width': 2 }) + label(x + s / 2, '16')
    // 半個：整格畫虛線，左半邊填起來
    const half = (x: number) => rect(x, y, s, s, { 'rx': r, 'fill': 'none', 'stroke': C.mute, 'stroke-width': 1.3, 'stroke-dasharray': '3 3' }) +
      path(`M${x + s / 2} ${y}H${x + r}a${r} ${r} 0 0 0-${r} ${r}V${y + s - r}a${r} ${r} 0 0 0 ${r} ${r}H${x + s / 2}Z`, { 'fill': C.beige, 'stroke': C.goldEdge, 'stroke-width': 2, 'stroke-linejoin': 'round' }) +
      label(x + s / 4, '8')
    // 括號只蓋到填起來的兩格半（78～170），虛線的半格露在外面
    return priceOnTop() + braceUnder(78, 170, y - 8) + whole(78) + whole(116) + half(154) + amount(124, 146, '一格是每股淨值', '16 元')
  }],
  // 河流圖在兩個倍數之後（2026-12-08 提案）：本益比、股價淨值比都畫得出來，所以寫「倍數」。一條線在河裡走、河分成五條河道
  //（2026-12-08，使用者選「股價走在河裡」，再說「河流圖也要河道」）：五條跟個股頁的河流圖一樣，交錯填色分開；線是折線，
  // 平滑的波浪放在河裡會被看成水紋。最後一點落在下面第二條河道，接上點開的「落在河的下面」
  'valuation-3': ['把過去幾年的倍數畫成一條河，分成五條河道；一條線在河裡上下走，最後一點是現在，落在下面第二條河道', () => {
    // 線用折線、河道一深一淺交錯、不畫分隔線（2026-12-09，使用者看過平滑的曲線與細線、交錯＋細線兩種分法後：「維持甲＋交錯」）
    // 上下岸都由左往右寫，河道線是兩岸的控制點照比例內插
    const top: [number, number][] = [[22, 46], [60, 30], [92, 52], [130, 40], [168, 28], [196, 26], [226, 36]]
    const bottom: [number, number][] = [[22, 108], [60, 118], [100, 112], [130, 104], [160, 96], [196, 108], [226, 98]]
    const at = (f: number) => top.map(([x, y], i) => `${n(x + (bottom[i]![0] - x) * f)} ${n(y + (bottom[i]![1] - y) * f)}`)
    const curve = (p: string[]) => `M${p[0]}C${p[1]} ${p[2]} ${p[3]}C${p[4]} ${p[5]} ${p[6]}`
    const lanes = [0, 1, 2, 3, 4].map(i => path(curve(at(i / 5)) + 'L' + curve(at((i + 1) / 5).reverse()).slice(1) + 'Z', { fill: C.light, opacity: i % 2 ? 0.4 : 0.9 })).join('')
    const walk = [[24, 80], [38, 66], [48, 72], [62, 50], [74, 58], [86, 48], [100, 70], [112, 66], [126, 96], [138, 88], [150, 94], [164, 46], [176, 56], [192, 94], [206, 86], [216, 92], [226, 82]]
    const bank = { 'stroke': C.lightEdge, 'stroke-width': 1.4 }
    return lanes + path(curve(at(0)), bank) + path(curve(at(1)), bank) +
      path('M' + walk.map(p => p.join(' ')).join('L'), { 'stroke': C.coffee, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) +
      circle(226, 82, 5, { 'fill': C.coffee, 'stroke': C.white, 'stroke-width': 1.8 }) + text(222, 72, '現在', { size: 11, weight: 700, fill: C.accent, anchor: 'end' }) +
      cap(124, 152, '過去幾年的倍數範圍，分成五條河道')
  }],
  // 從一股換算到 100 元（2026-12-08，使用者：「似乎跳太快了 單從圖示解讀 是我出了 100元 一年後 我只剩下6元」，看過三案選乙）：
  // 兩列都是股票＋另外配到的錢，股票還是你的。原本「100 元 →一年後→ 6 元」的箭頭讀成 100 元變成 6 元，也跳過了一股 40 元配 2.4 元。
  // 股票是價錢牌，跟本益比、股價淨值比那兩張一樣（2026-12-08，使用者：「方框也換成價錢牌」）
  'valuation-4': ['一股 40 元，一年配 2.4 元；花 100 元買，一年配 6 元，股票都還是你的', () => {
    const row = (y: number, stock: string, r: number, paid: string) =>
      priceTag(14, y, 104, 34, stock, 13) + text(138, y + 24, '＋', { size: 18, weight: 700, fill: C.value, anchor: 'middle' }) +
      coin(176, y + 17, r) + text(183 + r, y + 22, paid, { size: 13, weight: 700, fill: C.accent })
    return small(66, 22, '股票（還是你的）') + small(190, 22, '一年另外配到') +
      row(34, '一股 40 元', 9, '2.4 元') + row(86, '100 元', 11, '6 元') + cap(124, 150, '比例一樣：每 100 元配 6 元＝6%')
  }],
  'valuation-5': ['除息那天，股價從 40 元先扣掉要配的 2.4 元，變成 37.6 元；之後漲回 40 元，叫填息', () =>
    line(14, 128, 234, 128, { 'stroke': C.mute, 'stroke-width': 1.4 }) + line(104, 124, 104, 132, { 'stroke': C.mute, 'stroke-width': 1.4 }) +
    line(104, 52, 222, 52, { 'stroke': C.mute, 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }) +
    path('M16 52H104V86C140 86 168 74 196 60S216 52 222 52', { 'stroke': C.coffee, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) +
    circle(222, 52, 4, { 'fill': C.coffee, 'stroke': C.white, 'stroke-width': 1.5 }) +
    text(16, 42, '40 元', { size: 13, weight: 700, fill: C.value }) +
    arrow('M95 57V81', [95, 81], 90, { color: C.accent, width: 1.6, head: 4.5 }) + text(88, 73, '扣 2.4 元', { size: 11, fill: C.value, anchor: 'end' }) +
    text(110, 106, '37.6 元', { size: 13, weight: 700, fill: C.value }) +
    text(232, 42, '漲回 40 元＝填息', { size: 11, weight: 700, fill: C.accent, anchor: 'end' }) + small(104, 146, '除息那天')],
  // 第 5 堂：賺的是不是真錢
  'cash-intro': ['帳本上的獲利和收銀機裡的現金，中間打一個問號', () =>
    rect(34, 40, 62, 80, { rx: 4, fill: C.paper, ...ink(2) }) + path('M40 40V120', ink(1.4)) +
    small(68, 66, '帳本') + text(68, 104, '賺 80 萬', { size: 13, weight: 700, fill: C.value, anchor: 'middle' }) +
    text(124, 92, '?', { size: 26, weight: 700, fill: C.mute, anchor: 'middle' }) + iconsMore.register!(156, 48, 2.3) +
    cap(65, 146, '帳上的獲利') + cap(188, 146, '收銀機裡的現金')],
  // 第 5 堂（2026-12-09 重新排）：同第 1 堂的杯子，一年賣的 500 萬元進了收銀機，每付一筆就倒掉一層，第 1 步付材料、第 2 步付費用和稅（cashBox）；
  // 材料、費用的圖示同第 1 堂（咖啡豆、牛奶、紙杯；鑰匙、店員、燈泡）。第 3 步把收進的 80 萬元放大成整個筒子再扣，右邊拿帳上賺的 80 萬元（10 枚淡色硬幣）跟收銀機裡的錢比，一枚 8 萬元（cashCompare）
  'cash-beans': ['一年賣的 500 萬元進了收銀機，倒掉付咖啡豆、牛奶、杯子這些材料的 150 萬元，剩 350 萬元；材料平均放 20 天才用完', () => {
    const m = cashBox(26, 30, 64, 112, 500, 350, [{ from: 500, to: 350, now: true }], '350 萬元')
    const y0 = m.lvl(500), y1 = m.lvl(350)
    return m.svg + cap(58, 22, '一年賣 500 萬元', { weight: 700 }) + cap(58, 158, '還在手上的現金') + cashBracket(98, y0, y1) +
      ['beans', 'milk', 'paperCup'].map((name, i) => icons[name]!(108 + i * 30, y0 + 2, 0.95)).join('') +
      labelValue(108, y1 + 20, '付材料', '150 萬元', { size: 15 }) + small(108, y1 + 40, '平均放 20 天才用完', { anchor: 'start' })
  }],
  'cash-tax': ['再倒掉付房租、薪水和水電這些費用的 250 萬元和繳稅的 20 萬元，剩 80 萬元，跟帳上賺的 80 萬元一樣多；付材料的 150 萬元是上一步付的', () => {
    const m = cashBox(26, 30, 64, 112, 500, 80, [{ from: 500, to: 350 }, { from: 350, to: 100, now: true }, { from: 100, to: 80, now: true }], '80 萬元', 11)
    const y0 = m.lvl(500), y1 = m.lvl(350), y2 = m.lvl(100), y3 = m.lvl(80)
    return m.svg + cap(58, 22, '一年賣 500 萬元', { weight: 700 }) +
      cashBracket(98, y0, y1, true) + labelValue(108, (y0 + y1) / 2 + 5, '付材料', '150 萬元', { faded: true, size: 13 }) +
      cashBracket(98, y1, y2) + ['key', 'barista', 'bulb'].map((name, i) => icons[name]!(108 + i * 30, y1 + 4, 0.95)).join('') +
      labelValue(108, y2 - 8, '付費用', '250 萬元', { size: 15 }) +
      line(93, (y2 + y3) / 2, 104, (y2 + y3) / 2, { 'stroke': C.ink, 'stroke-width': 1.5, 'stroke-linecap': 'round' }) + labelValue(108, (y2 + y3) / 2 + 5, '繳稅', '20 萬元', { size: 13 }) +
      cap(58, 158, '還在手上的現金') + text(108, 158, '＝ 帳上賺的 80 萬元', { size: 12, weight: 700, fill: C.accent })
  }],
  'cash-free': ['收進的 80 萬元再買一台新咖啡機 24 萬元，剩 56 萬元；右邊比一比：帳上賺的 80 萬元是 10 枚淡色硬幣，能自由運用的 56 萬元是 7 枚', () => {
    const m = cashBox(18, 30, 52, 100, 80, 56, [{ from: 80, to: 56, now: true }], '56 萬元', 11)
    const mid = (m.lvl(80) + m.lvl(56)) / 2
    return m.svg + cap(44, 22, '收進的 80 萬元', { size: 11, weight: 700 }) +
      text(76, mid, '新咖啡機', { size: 11, weight: 700, fill: C.value }) + text(76, mid + 14, '24 萬元', { size: 11, weight: 700, fill: C.value }) +
      cap(44, 150, '還在手上的現金') + cashCompare(7, '能用 56 萬元')
  }],
  // 第 6 堂：會不會倒
  'safety-intro': ['一家磚造的咖啡店，每 5 塊磚有 1 塊是欠別人的', () => {
    let s = rect(58, 48, 132, 69, { fill: C.paper, ...ink(2) }) + path('M50 50L124 18L198 50Z', { fill: C.paper, ...ink(2) }) + text(124, 42, '巷口咖啡', { size: 11, weight: 700, fill: C.accent, anchor: 'middle' })
    const owed = new Set(['0-3', '1-0', '2-2', '3-4'])
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
      const isOwed = owed.has(`${r}-${c}`)
      s += rect(61.5 + c * 25.2, 53 + r * 15.5, 22.8, 13, { 'rx': 2, 'fill': isOwed ? OWE : C.beige, 'stroke': isOwed ? '#9d9488' : C.beigeEdge, 'stroke-width': 1 })
    }
    return s + ground(48, 200, 117) +
      rect(60, 142, 12, 10, { 'rx': 2, 'fill': C.beige, 'stroke': C.beigeEdge, 'stroke-width': 1 }) + text(78, 151, '自己的', { size: 11 }) +
      rect(140, 142, 12, 10, { 'rx': 2, 'fill': OWE, 'stroke': '#9d9488', 'stroke-width': 1 }) + text(158, 151, '欠別人的', { size: 11 })
  }],
  'safety-1': ['店裡每 100 元的家當，20 元是欠別人的，其餘是自己的', () => {
    const x0 = 12, w = 224, x80 = x0 + w * 0.8
    return text(12, 16, '店裡每 100 元的家當', { size: 12 }) +
      rect(x0, 28, w * 0.8 - 1, 26, { 'rx': 6, 'fill': C.beige, 'stroke': C.beigeEdge, 'stroke-width': 1 }) + rect(x80 + 1, 28, w * 0.2 - 1, 26, { 'rx': 6, 'fill': OWE, 'stroke': '#9d9488', 'stroke-width': 1 }) +
      text(x0 + w * 0.4, 46, '自己的', { size: 13, weight: 700, fill: C.value, anchor: 'middle' }) + text(x80 + w * 0.1, 46, '20', { size: 12, weight: 700, fill: C.strong, anchor: 'middle' }) +
      people(x0 + w * 0.4, 112, 1.0) + cap(x0 + w * 0.4, 134, '股東的錢') + iconsMore.bank!(x80 + w * 0.1 - 17, 78, 1.25) + cap(x80 + w * 0.1, 134, '欠的錢')
  }],
  'safety-2': ['天平：一年內要還 45 萬元，手上可以用 90 萬元，比較重', () => {
    // 右邊的盤子比較重，掛得比較低
    const pan = (x: number, y: number, depth: number) => path(`M${x} ${y}L${x - 18} ${y + depth}M${x} ${y}L${x + 18} ${y + depth}`, { 'stroke': C.mute, 'stroke-width': 1.2 }) +
      path(`M${x - 24} ${y + depth}H${x + 24}a24 9 0 0 1-48 0Z`, { fill: C.paper, ...ink(1.8) })
    return path('M124 36V128M104 128H144', ink(2.4)) + circle(124, 34, 3.4, { fill: C.ink }) + path('M56 26L192 44', ink(2.4)) +
      pan(56, 26, 34) + pan(192, 44, 34) + doc(45, 41, 20, 19) +
      coin(180, 69, 6.5) + coin(194, 69, 6.5) + coin(208, 69, 6.5) + coin(187, 58, 6.5) + coin(201, 58, 6.5) +
      small(56, 100, '一年內要還') + text(56, 117, '45 萬', { size: 13, weight: 700, fill: C.value, anchor: 'middle' }) +
      small(192, 118, '手上可以用') + gold(192, 135, '90 萬')
  }],
  'safety-3': ['一年的利息 4 萬元是 1 枚硬幣，本業一年賺的 100 萬元是 25 枚，一枚 4 萬元', () =>
    line(30, 130, 222, 130, { 'stroke': C.mute, 'stroke-width': 1.4 }) +
    // 25 枚排成 5 × 5，跟那一枚站在同一條線上（疊成 25 層會是 25 條橫紋）
    coin(62, 122, 7) + [0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => coin(146 + c * 17, 122 - r * 17, 7)).join('')).join('') +
    cap(62, 150, '利息 4 萬元') + gold(180, 150, '本業賺 100 萬元', { size: 12 })],
  // 第 7 堂：還會不會成長
  'growth-intro': ['一個咖啡杯裡長出一株芽', () =>
    path('M124 92C124 76 124 66 124 52', { 'stroke': C.ink, 'stroke-width': 2, 'stroke-linecap': 'round' }) +
    path('M124 66C112 66 102 58 100 46C112 46 122 52 124 66Z', { fill: C.gold, ...ink(1.6) }) + path('M124 58C134 50 148 46 156 50C152 60 138 64 124 58Z', { fill: C.gold, ...ink(1.6) }) +
    mug({ ...TINY, x: 98, y: 84, w: 52, h: 40, r: 12, hw: 12, lw: 2, liquid: 72 }).svg + cap(124, 152, '跟去年比')],
  // 一格 100 萬元：去年 4 格、今年 5 格，多出來的那一格是去年的四分之一（2026-12-09 第 7 堂新手視角：原本長條寫 100、125，跟底下的 400 萬、500 萬是兩組數字）
  'growth-1': ['一格 100 萬元：去年 400 萬元是 4 格，今年 500 萬元是 5 格，多出來的 1 格是去年的四分之一', () => {
    const cell = (x: number, i: number, fill: string, stroke: string) => rect(x - 23, 128 - (i + 1) * 18 - i * 3, 46, 18, { 'rx': 3, fill, stroke, 'stroke-width': 1 })
    let s = small(85, 38, '一格 100 萬')
    for (let i = 0; i < 4; i++) s += cell(85, i, C.light, C.lightEdge) + cell(165, i, C.coffee, C.coffee)
    const top = 128 - 5 * 18 - 4 * 3
    return s + cell(165, 4, C.gold, C.goldEdge) + text(194, top + 13, '多賣的', { size: 11, weight: 700, fill: C.accent }) +
      line(52, 128, 198, 128, { 'stroke': C.mute, 'stroke-width': 1.4 }) +
      cap(85, 148, '去年 400 萬') + cap(165, 148, '今年 500 萬', { weight: 700, fill: C.accent })
  }],
  'growth-2': ['12 月有聖誕節，要跟去年 12 月比：去年 40 萬元，今年 52 萬元', () =>
    rect(28, 38, 68, 76, { rx: 6, fill: C.paper, ...ink(2) }) + path('M28 44a6 6 0 0 1 6-6H90a6 6 0 0 1 6 6V60H28Z', { fill: C.coffee, ...ink(2) }) +
    text(62, 54, '聖誕節', { size: 11, weight: 700, fill: C.white, anchor: 'middle' }) + text(62, 92, '12', { size: 27, weight: 700, fill: C.value, anchor: 'middle' }) + small(62, 109.5, '月', { size: 10.5 }) +
    bars([[40], [52, 'now']], { base: 128, x0: 136, pitch: 52, w: 36, scale: 1.75 }) +
    text(154, 52, '40 萬', { size: 11, weight: 700, fill: C.value, anchor: 'middle' }) + text(206, 31, '52 萬', { size: 11, weight: 700, fill: C.accent, anchor: 'middle' }) +
    small(154, 146, '去年 12 月', { size: 10.5 }) + small(206, 146, '今年 12 月', { size: 10.5, weight: 700, fill: C.accent })],
  'growth-3': ['去年賺 60 萬元，今年賺 80 萬元，多了三分之一', () =>
    stack(78, 128, 6, { w: 44, h: 9 }).replaceAll(`fill="${C.gold}"`, `fill="${C.light}"`).replaceAll(`stroke="${C.goldEdge}"`, `stroke="${C.lightEdge}"`) +
    stack(170, 128, 8, { w: 44, h: 9 }) + line(40, 128, 208, 128, { 'stroke': C.mute, 'stroke-width': 1.4 }) +
    cap(78, 148, '去年 60 萬') + gold(170, 148, '今年 80 萬', { size: 12 })],
  'growth-4': ['毛利率從 68% 到 70%、營業利益率從 18% 到 20%、稅後淨利率從 15% 到 16%，今年都比去年高', () => {
    const base = 128, k = 1.3
    let s = rect(84, 9, 10, 8, { 'rx': 2, 'fill': C.light, 'stroke': C.lightEdge, 'stroke-width': 1 }) + text(98, 16.5, '去年', { size: 10.5 }) +
      rect(144, 9, 10, 8, { rx: 2, fill: C.coffee }) + text(158, 16.5, '今年', { size: 10.5 })
    const groups: [string, number, number][] = [['毛利率', 68, 70], ['營業利益率', 18, 20], ['稅後淨利率', 15, 16]]
    groups.forEach(([label, a, b], i) => {
      const cx = 50 + i * 74
      s += rect(cx - 21, base - a * k, 20, a * k, { 'rx': 3, 'fill': C.light, 'stroke': C.lightEdge, 'stroke-width': 1 }) +
        rect(cx + 1, base - b * k, 20, b * k, { rx: 3, fill: C.coffee }) +
        text(cx + 11, base - b * k - 5, String(b), { size: 10.5, weight: 700, fill: C.accent, anchor: 'middle' }) + small(cx, 146, label)
    })
    return s + line(14, base, 234, base, { 'stroke': C.mute, 'stroke-width': 1.4 })
  }]
}

export function learnPicture(key: string): string {
  const story = STORY[key]
  // 手機上圖最寬 300px：第 1 堂的圖寬 W（326）、第 2～7 堂 248，換算圓圈畫出來多大（夠大的才標 $）
  pxPerUnit = 300 / (story ? 248 : W)
  if (story) return svg(248, 164, story[0], story[1]())
  return PICTURES[key]?.() ?? ''
}

// 路線上每一站的圖示，畫在 24 × 24 的格子裡：開場「這堂課怎麼算」與小結「這堂課走過的路」共用，放在一樣大的小底板上（.learn-tile）
const PATH_ICONS: Record<string, () => string> = {
  cup: () => mug({ ...TINY, x: 8.5, y: 3, w: 13, h: 18, r: 4, hw: 5, lw: 1.5, handle: 2 }).svg,
  coins: () => [[6.5, 6.5], [17.5, 6.5], [6.5, 17.5], [17.5, 17.5]].map(([x, y]) => coin(x!, y!, 4.2)).join(''),
  share: () => share(2, 2, 20, true) + coin(12, 12, 5.4),
  wallet: () => icons.wallet!(-1, -1, 0.93)
}
export function learnPathIcon(key: string): string {
  pxPerUnit = 1
  const inner = PATH_ICONS[key]?.()
  return inner ? `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>` : ''
}
