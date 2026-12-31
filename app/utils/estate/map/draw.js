// 畫地圖：街道、走得到的範圍、災害、設施、社區的點和牌子、國道塞車。畫哪裡、多大由 map.js 決定，條件和社區的數字在 homes.ts
// 筆刷、暫存的畫布第一次要用才做：伺服器也會讀這個檔，那邊沒有畫面
import { exit, highway, ui } from '../store.ts'
import { CUT, LAYERS, LEVELS, attending, conds, crowded, fair, finished, idOf, leasing, pct, planned, zoned } from '../homes.ts'
import { FAR, WALK, YEAR, fmt, int, on, sole, state } from '../ways.ts'
export const TINY = new Set(['lot', 'tower', 'shrine', 'inn']) // 太多了，沒放大時只畫小方塊
const DEEP = [
  ['#a9cfe6', '#2f4d60'],
  ['#7db3d6', '#356a8c'],
  ['#4e8fbe', '#4489b5'],
  ['#2c6a9a', '#68add6'],
  ['#174468', '#a9d8f2']
]
const RED = ['#b3123f', '#f08aa0']
const HATCH = ['#8a3fb0', '#c99ae0']
const SINK = ['#e07b18', '#f0a050']
const SUNK = [0.34, 0.55, 0.75]
const ZONE = [
  ['#f1dd94', '#4b4226'],
  ['#e58f86', '#82403c'],
  ['#a98cc9', '#62508a']
] // 都市計畫的住宅區、商業區、工業區
export const ZONED = [
  [1990, 90, 820, 640],
  [1200, 1090, 850, 440]
] // 看全台那張分區圖：台北和新北、台中各一塊 [左, 上, 寬, 高]，在圖檔裡從上往下排，免得中間的空白也佔舊手機的記憶體
export const TONE = { DEEP, RED, HATCH, SINK, SUNK, ZONE } // 圖例（EstateMark、EstateRiskKey）、看全台的那張災害圖（scripts/estate/make/make-hazards.mjs）也用這一組
const canvas = () => document.createElement('canvas')
export const once = (make) => {
  let v
  return () => (v ??= make())
} // once：第一次叫才做，之後都是同一個
const path = (o) =>
  (o.path ??= (() => {
    const p = new Path2D()
    for (const l of o.g) {
      for (let i = 0; i < l.length; i += 2) p[i ? 'lineTo' : 'moveTo'](l[i], l[i + 1])
      if (o.k === 'area') p.closePath()
    }
    return p
  })())
export function look(d, all) {
  const here = all.list.filter((o) => o.x !== undefined && o.x > d.box[0] - 25 && o.x < d.box[2] + 25 && o.z > d.box[1] - 25 && o.z < d.box[3] + 25)
  d.seen = here.filter((o) => pct(o) >= 1)
  const l = d.seen.filter((o) => pct(o) >= CUT && !o.wide)
  // 有一種旅客去過的就一直列著，不然換了一種旅客，選單跟著不見，換不回來
  if (here.some((o) => !o.wide && o.p.some((v) => Math.round(v) >= CUT))) d.poi = { ...d.poi, seen: l.map((o) => [o.n, o.x, o.z, null, o]) }
  else delete d.poi.seen
  for (const w of d.walk.seen ?? []) w.o ??= all.list.find((o) => o.n === w.n)
  d.list.forEach((g, i) => {
    g.spots = (d.walk.seen ?? [])
      .filter((w) => i in w.m && pct(w.o) >= 1)
      .map((w) => [w.o, w.m[i]])
      .sort((a, b) => a[1] - b[1])
    const b = g.spots.find(([o]) => pct(o) >= CUT)
    if (b) g.near.seen = [b[1], b[0].n]
    else delete g.near.seen
  })
}
export function prepare(d) {
  for (const o of Object.values(d.district ?? {})) o.sets = o.of.map((l) => l.map((i) => idOf(o.s[i])))
  const spot = new Map((d.spots ?? []).map(([x, y, v]) => [`${x},${y}`, v]))
  d.list.forEach((g, i) => {
    g.zoning = d.zoning?.[i]
    g.key = `${d.i}${d.lease ? 'r' : 'b'}${i}`
    g.of = d
    g.age = g.y ? Math.max(0, YEAR - +g.y.slice(0, 4)) : null
    g.now = g.s
    g.done = finished(g)
    for (const k of ['odd', 'pre']) if (Array.isArray(g[k])) g[k] = new Set(g[k].map((i) => g.s[i]))
    g.spot = spot.get(`${Math.floor(g.x / 5)},${Math.floor(g.z / 5)}`) ?? null
    g.near = {}
    for (const k in d.poi) {
      const w = d.walk[k] ?? d.far[k]
      if (w.m[i] !== null) g.near[k] = [w.m[i], w.n[w.i[i]]]
    }
    for (const k in d.district) {
      const o = d.district[k]
      if (o.m[i] >= 0) (g.district ??= {})[k] = { at: o.sets[o.m[i]], cond: o.if[o.m[i]], w: o.w?.[i] }
    }
  })
  d.paths = Object.fromEntries(['ring', 'water', 'park', 'rail'].map((k) => [k, new Path2D(d[k])]))
  d.lines = Object.fromEntries(Object.entries(d.road ?? {}).map(([k, v]) => [k, new Path2D(v)]))
  return d
}
// 底圖的一格（build.mjs 的 base/）：沒讀進來的區只畫街道、河、公園
export const patch = (d) => {
  const p = (l) => Object.fromEntries(l.filter((k) => d[k]).map((k) => [k, new Path2D(d[k])]))
  return { lines: p(['big', 'mid', 'small']), paths: p(['water', 'park', 'rail']) }
}
// 好幾區畫在同一張圖上：第一個是正在看的那一區，其他是看得到的隔壁。兩邊的檔都收到對方邊上一公里，重複的只留一個
export function join(parts) {
  const poi = {}
  for (const k of new Set(parts.flatMap((d) => Object.keys(d.poi))))
    poi[k] = [...new Map(parts.flatMap((d) => d.poi[k] ?? []).map((o) => [`${o[1]},${o[2]},${o[0]}`, o])).values()]
  const schools = Object.fromEntries(
    LEVELS.map((k) => [k, [...new Map(parts.flatMap((d) => d.district?.[k]?.s ?? []).map((o) => [idOf(o), o])).values()]])
  )
  return {
    parts,
    poi,
    schools,
    risk: [...new Set(parts.flatMap((d) => d.risk))],
    wet: parts.reduce((n, d) => n + (d.wet ?? 0), 0),
    salt: parts.reduce((n, d) => n + (d.salt ?? 0), 0),
    id: parts.map((d) => d.i).join(),
    list: parts.flatMap((d) => d.list),
    names: parts
      .flatMap((d) => d.names.map((o, i) => [...o, i]))
      .sort(
        (a, b) => a[3] - b[3] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
      ) /* 一條路在每一區各算各的，照在自己那一區排第幾：讀進來了、但不在畫面上的區，才不會改變畫面上寫哪幾條 */,
    seen: [...new Set(parts.flatMap((d) => d.seen ?? []))],
    spots: parts.some((d) => d.spots) ? parts.flatMap((d) => d.spots ?? []) : null,
    step: parts.find((d) => d.step)?.step
  }
}
export const prepareRisk = (h) => ({
  ...h,
  flood: h.flood?.map((p) => new Path2D(p)),
  been: h.been?.map(([p, ...at]) => [new Path2D(p), ...at]),
  fault: h.fault?.map(([n, p]) => [n, new Path2D(p)]),
  slide: h.slide && new Path2D(h.slide),
  sink: h.sink?.map((p) => new Path2D(p)),
  zoning: h.zoning?.map((p) => new Path2D(p))
})
const probe = once(() => canvas().getContext('2d')) // 只拿來問一個點在不在範圍裡
let lines = {} // 山崩是斜線，淹過的範圍是橫線：線的粗細照螢幕算，放大縮小都一樣
const hatched = (level, dark, r, px) => {
  const p = (lines[`${level} ${dark} ${r}`] ??= (() => {
    const c = canvas()
    const n = (c.width = c.height = Math.round((level ? 5 : 7) * r))
    const i = c.getContext('2d')
    i.strokeStyle = (level ? DEEP[4] : HATCH)[+dark]
    i.lineWidth = (level ? 1 : 1.3) * r
    if (level) {
      i.moveTo(0, n / 2)
      i.lineTo(n, n / 2)
    } else
      for (const d of [-n, 0, n]) {
        i.moveTo(d - 1, n + 1)
        i.lineTo(d + n + 1, -1)
      }
    i.stroke()
    return i.createPattern(c, 'repeat')
  })())
  p.setTransform(new DOMMatrix().scale((px * 100) / r))
  return p
}
// 畫在路的底下。檔裡的單位是公尺，從那一區的左上角算起
function hazard(ink, h, k, dark, px, r) {
  ink.save()
  ink.translate(...h.at)
  ink.scale(0.01, 0.01)
  const red = RED[+dark]
  if (k === 'zoning')
    h.zoning.forEach((p, i) => {
      ink.fillStyle = ZONE[i][+dark]
      ink.fill(p)
    })
  else if (k === 'flood') {
    h.flood.forEach((p, i) => {
      ink.fillStyle = DEEP[i][+dark]
      ink.fill(p, 'evenodd')
    })
  } else if (k === 'sink') {
    ink.fillStyle = SINK[+dark]
    h.sink.forEach((p, i) => {
      ink.globalAlpha = i ? 1 - (1 - SUNK[i]) / (1 - SUNK[i - 1]) : SUNK[0]
      ink.fill(p, 'evenodd')
    })
  } // 一層疊一層，疊起來剛好是圖例的深淺
  else if (k === 'been') {
    ink.strokeStyle = DEEP[4][+dark]
    ink.lineWidth = px * 120
    const all = new Path2D()
    for (const [p] of h.been) {
      ink.fillStyle = DEEP[4][+dark]
      ink.globalAlpha = 0.07
      ink.fill(p, 'evenodd')
      ink.globalAlpha = 0.8
      ink.stroke(p)
      all.addPath(p)
    }
    ink.globalAlpha = 0.4
    ink.fillStyle = hatched(true, dark, r, px)
    ink.fill(all)
  } // 淹過好幾次的疊起來比較深
  else if (k === 'edge') {
    ink.strokeStyle = SINK[+dark]
    ink.lineWidth = px * 150
    for (const p of h.sink) ink.stroke(p)
  } // 蓋在淹水上面的只有線，兩種顏色才不會混在一起
  else if (k === 'slide') {
    ink.fillStyle = hatched(false, dark, r, px)
    ink.fill(h.slide, 'evenodd')
    ink.strokeStyle = HATCH[+dark]
    ink.globalAlpha = 0.7
    ink.lineWidth = px * 80
    ink.stroke(h.slide)
  } else
    for (const p of h.fault.map((l) => l[1])) {
      ink.fillStyle = ink.strokeStyle = red
      ink.globalAlpha = 0.3
      ink.fill(p, 'evenodd')
      ink.globalAlpha = 0.8
      ink.lineWidth = px * 100
      ink.stroke(p)
      ink.globalAlpha = 1
    }
  ink.restore()
}
// 一個景點：圈越大去過的人越多，放得下就寫名字和幾 %。選區的地圖也用這一個
export const size = (o) => 2.4 + Math.sqrt(pct(o)) * 0.95
export const call = (o) =>
  o.n
    .replace(/（.*/, '')
    .replace(/國家森林遊樂區|風景特定區$/, '')
    .replace(/^台北市?(?=永康街|東區)|^(高雄|宜蘭|台中)(?=.+夜市)/, '')
// 一塊牌子：左邊名字、右邊幾 %；hot 整塊塗滿
function plate(ink, p, q, w, name, n, font, dark, hot) {
  const c = SEEN[+dark]
  ink.beginPath()
  ink.roundRect(p - w, q - 10, w * 2, 20, 6)
  ink.fillStyle = hot ? SEEN[0] : dark ? '#16324c' : '#fff'
  ink.fill()
  ink.lineWidth = 1
  ink.strokeStyle = hot && dark ? '#fff' : c
  ink.stroke()
  ink.textAlign = 'left'
  ink.fillStyle = hot || dark ? '#fff' : '#22303c'
  ink.font = `500 12px ${font}`
  ink.fillText(name, p - w + 5, q + 0.5)
  ink.font = `700 12px ${font}`
  ink.fillStyle = hot ? '#fff' : c
  ink.textAlign = 'right'
  ink.fillText(n, p + w - 5, q + 0.5)
  ink.textAlign = 'center'
}
const broad = (ink, font, name, n) => {
  ink.font = `500 12px ${font}`
  const left = ink.measureText(name).width
  ink.font = `700 12px ${font}`
  return (left + ink.measureText(n).width + 4) / 2 + 5
}
// 看全台：一個縣市一塊，寫這種旅客有幾 % 去過，塗滿的是比其他旅客常去。list 是 [縣市, [比例, 其他旅客, 常去], x, y]
export function shires(ink, list, px, boxes, free, font, dark) {
  const h = 10
  return list
    .filter(([, [p]]) => Math.round(p) >= 1)
    .sort((a, b) => b[1][0] - a[1][0])
    .flatMap(([c, [p, , hot], a, b]) => {
      const [x, y] = px(a, b)
      const n = `${Math.round(p)}%`
      const w = broad(ink, font, c, n)
      const to = [
        [0, 0],
        [0, 12],
        [0, -12],
        [w * 0.8, 0],
        [-w * 0.8, 0],
        [0, 22],
        [0, -22],
        ...[w, -w].flatMap((u) => [0, 12, -12].map((v) => [u, v]))
      ].find(([p, q]) => free(x + p, y + q, w, h))
      if (!to) return []
      boxes.push([x + to[0], y + to[1], w + 1, h + 1])
      return [
        {
          key: `shire ${c} ${n} ${to.map(Math.round)}`,
          c,
          draw: (ink, at) => {
            const [x, y] = at(a, b)
            plate(ink, x + to[0], y + to[1], w, c, n, font, dark, hot)
          }
        }
      ]
    })
}
export function tags(ink, list, px, boxes, free, font, dark) {
  const names = []
  for (const [o, a, b] of list) {
    const [x, y] = px(a, b)
    const name = call(o)
    const n = `${pct(o)}%`
    const r = size(o)
    const w = broad(ink, font, name, n)
    const h = 10
    boxes.push([x, y, r * 0.8, r * 0.8]) // 只讓開比它大的圈：去過的人多的一定看得到名字
    const to = [
      [0, r + h + 2],
      [0, -r - h - 2],
      [r + w + 2, 0],
      [-r - w - 2, 0],
      ...[1, -1].flatMap((v) => [1, -1].map((u) => [u * (w + r * 0.5), v * (r + h)]))
    ].find(([p, q]) => free(x + p, y + q, w, h))
    if (!to) continue
    boxes.push([x + to[0], y + to[1], w, h])
    names.push({
      key: `seen ${o.n} ${to.map(Math.round)}`,
      draw: (ink, at) => {
        const [x, y] = at(a, b)
        plate(ink, x + to[0], y + to[1], w, name, n, font, dark)
      }
    })
  }
  return [
    ...[...list].reverse().map(([o, a, b]) => ({
      key: `ring ${o.n}`,
      draw: (ink, at, v, alpha) => {
        const [x, y] = at(a, b)
        ink.beginPath()
        ink.arc(x, y, size(o), 0, 7)
        ink.fillStyle = SEEN[0]
        ink.globalAlpha = alpha * 0.85
        ink.fill()
        ink.globalAlpha = alpha
        ink.lineWidth = 1.2
        ink.strokeStyle = '#fff'
        ink.stroke()
      }
    })),
    ...names
  ]
}
/* ---------- 地圖：底圖、圖層、社區的點與價錢牌 ---------- */
// 街道、範圍是一張底圖（streets），點、牌子、字是一份清單（pins）：放大縮小時底圖整張跟著縮放，清單上的每一格照原來的大小畫在新的位置，map.js 隔一會兒才重挑一次哪些放得下
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n)
// 公墓、工業區的範圍：一區幾百塊合成一筆，一次塗、一次描，舊手機一塊一塊來要多等一秒。方向轉成一樣的，疊到的地方才不會變成洞
const lots = new WeakMap()
const lotsOf = (l) => {
  if (!lots.has(l)) {
    const p = new Path2D()
    for (const [, , , r] of l)
      if (r) {
        const n = r.length
        let turn = 0
        for (let i = 0; i < n; i += 2) turn += r[i] * r[(i + 3) % n] - r[i + 1] * r[(i + 2) % n]
        for (let i = 0; i < n; i += 2) {
          const j = turn > 0 ? i : n - 2 - i
          p[i ? 'lineTo' : 'moveTo'](r[j], r[j + 1])
        }
        p.closePath()
      }
    lots.set(l, p)
  }
  return lots.get(l)
}
const area = once(canvas)
const lit = once(canvas)
const tint = once(canvas)
const ground = once(canvas)
// 拉遠時社區太多：一帶合成一圈，寫成交幾筆。圈的中心全台先挑好（build.mjs 的 rings，at 是位置、up 是遠一級併進哪一個），比例每差 1.4 倍換一級：放大、縮小、滑動、拉條件，圈都在同一個地方，只有數字會變
export let bunches = []
let bunchOf = []
let rings = {}
export const setRings = (d) => {
  for (const o of Object.values(d)) {
    o.grid = new Map()
    for (let i = 0; i < o.up[0].length; i++) {
      const k = Math.floor(o.at[i * 2] / o.r) * 4096 + Math.floor(o.at[i * 2 + 1] / o.r)
      if (o.grid.has(k)) o.grid.get(k).push(i)
      else o.grid.set(k, [i])
    }
  }
  return (rings = d)
}
const center = ({ at, r, grid }, g) => {
  let m = Infinity
  let c = 0
  const u = Math.floor(g.x / r)
  const v = Math.floor(g.z / r)
  for (let i = -1; i < 2; i++)
    for (let j = -1; j < 2; j++)
      for (const n of grid.get((u + i) * 4096 + v + j) ?? []) {
        const d = (at[n * 2] - g.x) ** 2 + (at[n * 2 + 1] - g.z) ** 2
        if (d < m) {
          m = d
          c = n
        }
      }
  return c
}
function gather(hits, k) {
  const o = rings[leasing() ? 'lease' : 'sale']
  const n = Math.min(o.up.length, Math.max(0, Math.round(Math.log2(k) * 2) + 7))
  if (bunchOf[0] === hits && bunchOf[1] === n) return
  bunchOf = [hits, n]
  const on = new Map()
  for (const g of hits) {
    let c = (g.ring ??= center(o, g))
    for (let i = 0; i < n; i++) c = o.up[i][c]
    let b = on.get(c)
    if (!b) on.set(c, (b = { key: c, x: o.at[c * 2], z: o.at[c * 2 + 1], n: 0, l: [], box: [g.x, g.z, g.x, g.z] }))
    b.n += g.now.length
    b.l.push(g)
    b.box = [Math.min(b.box[0], g.x), Math.min(b.box[1], g.z), Math.max(b.box[2], g.x), Math.max(b.box[3], g.z)]
  }
  bunches = [...on.values()]
  if (leasing()) for (const b of bunches) b.rent = fair(b.l)
}
const SEEN = ['#1c4e80', '#7fb2e5']
// 捷運、輕軌的線（scripts/estate/make/make-lines.mjs），圖層打開才讀。整條都畫，那一區讀了沒有都一樣，才看得出通到哪裡；線讀不到的時候，車站照別的設施那樣畫方塊
// 一種一個檔，打開那一層才讀。捷運一條線一個顏色（檔裡的 c）；台鐵、高鐵各一個顏色，畫成一段白一段黑的鐵路線，跟捷運分得開，不只靠顏色
export const NETS = { mrt: '/metro.json', rail: '/rail.json', hsr: '/hsr.json' }
export const nets = {}
export const TRACK = { rail: '#c9c9c9', hsr: '#f0a050' } // TRACK：深色模式的線
export const setNet = (k, { lines, stops }) => {
  for (const l of lines) {
    l.c ??= [LAYERS[k][2], LAYERS[k][2], TRACK[k], '#ffffff']
    l.path = new Path2D()
    for (const d of l.d)
      for (let i = 0, x = 0, z = 0; i < d.length; i += 2) {
        x += d[i]
        z += d[i + 1]
        l.path[i ? 'lineTo' : 'moveTo'](x / 100, z / 100)
      }
  }
  nets[k] = { lines, stops }
}
// 國道常塞的路段（scripts/estate/make/make-jams.mjs），圖層打開才讀，讀好放在 ui.jams；ui.road 是點開的那一段。plates 是名牌掛在哪裡，點得到
const JAM = ['#c2410c', '#f0803c']
let plates = []
export const setJams = ({ month, list }) => {
  for (const o of list) {
    const l = (o.l = [])
    for (let i = 0, x = 0, z = 0; i < o.d.length; i += 2) l.push([(x += o.d[i]) / 100, (z += o.d[i + 1]) / 100])
    const [xs, zs] = [0, 1].map((i) => l.map((p) => p[i]))
    o.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
    // 可以掛名牌的地方，每 400 公尺一個，從中間往兩頭找；只有出口的掛在那個出口。後面兩個數字是開車的右手邊
    const at = []
    const put = (a, b, t) => {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      at.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[1] - b[1]) / d, (b[0] - a[0]) / d])
    }
    if (o.m) put(l.at(-2), l.at(-1), 1)
    else
      for (let i = 1, run = 2; i < l.length; i++) {
        const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])
        for (; run <= d; run += 4) put(l[i - 1], l[i], run / d)
        run -= d
      }
    const mid = (at.length - 1) / 2
    o.at = at.length
      ? at
          .map((p, i) => [p, Math.abs(i - mid)])
          .sort((a, b) => a[1] - b[1])
          .map(([p]) => p)
      : (put(l[0], l.at(-1), 0.5), at)
  }
  ui.jams = { month, list }
}
// 線畫在開車的那一邊，兩個方向才分得開；高架再往外，才不會蓋住平面的那一條。畫面上太近的點不要，平移以後才不會打結
const jamWide = (k) => grow(k, 0.6, 0.1, 4.5, 7)
const jamSide = (o, k) => jamWide(k) * 0.75 + (o.h ? jamWide(k) + 3 : 0)
function trace(o, at, k) {
  const l = []
  o.l.forEach((q, i) => {
    const p = at(...q)
    const z = l.at(-1)
    const close = z && Math.hypot(p[0] - z[0], p[1] - z[1]) < 7
    if (!close) l.push(p)
    else if (i === o.l.length - 1 && l.length > 1) l[l.length - 1] = p
  })
  const to = (a, b) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]
  }
  const off = jamSide(o, k)
  if (l.length < 2) return []
  return l.map((p, i) => {
    const a = i ? to(l[i - 1], p) : [0, 0]
    const b = i < l.length - 1 ? to(p, l[i + 1]) : [0, 0]
    const [u, v] = to([0, 0], [a[0] + b[0], a[1] + b[1]])
    return [p[0] - v * off, p[1] + u * off]
  })
}
const jamSeen = (o, v) => o.box[2] > v.x && o.box[3] > v.y && o.box[0] < v.x + v.w * v.k && o.box[1] < v.y + v.h * v.k
function drawJams(ink, at, v, slot, hot, card, fg) {
  const w = jamWide(v.k)
  const l = ui.jams.list.filter((o) => o.t[slot] && jamSeen(o, v)).map((o) => [o, o.m ? [] : trace(o, at, v.k)])
  const run = (p) => {
    ink.beginPath()
    p.forEach(([x, y], i) => ink[i ? 'lineTo' : 'moveTo'](x, y))
    ink.stroke()
  }
  ink.lineJoin = ink.lineCap = 'round'
  for (const [o, p] of l)
    if (p.length) {
      ink.strokeStyle = o === ui.road ? fg : card
      ink.lineWidth = w + 4
      run(p)
    }
  ink.strokeStyle = hot
  ink.lineWidth = w
  for (const [, p] of l) if (p.length) run(p)
  // 箭頭：開車的方向
  ink.strokeStyle = card
  ink.lineWidth = w * 0.23
  const s = w / 7
  for (const [, p] of l)
    for (let i = 1, next = 18; i < p.length; i++) {
      const [[x, y], [a, b]] = [p[i - 1], p[i]]
      const d = Math.hypot(a - x, b - y)
      const u = (a - x) / d
      const q = (b - y) / d
      for (; next < d; next += 34) {
        const m = x + u * next
        const n = y + q * next
        if (m < -9 || n < -9 || m > v.w + 9 || n > v.h + 9) continue
        ink.beginPath()
        ink.moveTo(m - (u * 2 + q * 2.6) * s, n - (q * 2 - u * 2.6) * s)
        ink.lineTo(m + u * 1.6 * s, n + q * 1.6 * s)
        ink.lineTo(m - (u * 2 - q * 2.6) * s, n - (q * 2 + u * 2.6) * s)
        ink.stroke()
      }
      next -= d
    }
  for (const [o] of l)
    if (o.m) {
      const [a, b, u, q] = o.at[0]
      const [x, y] = at(a, b)
      const f = jamSide(o, v.k)
      const r = w * 0.93
      ink.beginPath()
      ink.arc(x + u * f, y + q * f, r + 2, 0, 7)
      ink.fillStyle = o === ui.road ? fg : card
      ink.fill()
      ink.beginPath()
      ink.arc(x + u * f, y + q * f, r - w * 0.28, 0, 7)
      ink.strokeStyle = hot
      ink.lineWidth = w * 0.57
      ink.stroke()
    }
}
// 點到哪一段：[那一段, 離多遠]，點到名牌的是 -1
export function jamAt(slot, x, y, at, k) {
  const tag = plates.find((p) => {
    const [u, v] = at(p.a, p.b)
    return Math.abs(u + p.dx - x) < p.w + 3 && Math.abs(v + p.dy - y) < 20
  })
  if (tag) return [tag.o, -1]
  const by = (p) =>
    p.length === 1
      ? Math.hypot(p[0][0] - x, p[0][1] - y)
      : p.reduce((m, [c, d], i) => {
          if (!i) return m
          const [a, b] = p[i - 1]
          const u = c - a
          const v = d - b
          const t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)))
          return Math.min(m, Math.hypot(x - a - t * u, y - b - t * v))
        }, Infinity)
  return (ui.jams?.list ?? [])
    .filter((o) => o.t[slot])
    .map((o) => {
      if (!o.m) return [o, by(trace(o, at, k))]
      const [a, b, u, v] = o.at[0]
      const [p, q] = at(a, b)
      const f = jamSide(o, k)
      return [o, by([[p + u * f, q + v * f]])]
    })
    .reduce((a, b) => (b[1] < a[1] ? b : a), [null, Infinity])
}
// 檢查（scripts/estate/check/lines.test.mjs）要知道線和名牌畫在哪裡
export const jams = () => ({ ...ui.jams, plates, jamAt })
// 走得到的地方：50 公尺一格，一格一個位元組（0 是走不到，其他是分鐘數加 1），打開條件才讀。[檔名, 那一層]，外國客景點是一個景點一個檔；看學區的，一格是第幾組學校加 1
export const reach = (d, k) =>
  (zoned(k) ? [[`zone-${k}`, d.district?.[k]]] : k === 'seen' ? (d.walk.seen ?? []).map((w, i) => [`seen${i}`, w]).filter(([, w]) => pct(w.o) >= CUT) : [[k, d.walk[k]]]).filter(([, w]) => w?.box)
// 夠近的格子畫成一張小圖，疊上去再放大
function stain(w, most, school) {
  const key = school || most
  if (w.most === key) return w.pic
  const ok = school && w.sets.map((l) => l.includes(school))
  const [, , a, b] = w.box
  const c = (w.pic ??= canvas())
  c.width = a
  c.height = b
  const ink = c.getContext('2d')
  const img = ink.createImageData(a, b)
  w.bytes.forEach((v, i) => {
    if (v && (ok ? ok[v - 1] : v <= most + 1)) img.data[i * 4 + 3] = 255
  })
  ink.putImageData(img, 0, 0)
  w.most = key
  return c
}
// 工業區往外量的那一圈：一區幾百塊、幾千個轉角，每拖一次重畫一次太慢，先畫成 20 公尺一格的小圖留著貼
const belts = new WeakMap()
function belt(l, m) {
  let b = belts.get(l)
  if (b?.m === m) return b
  const xs = l.flatMap(([, , , r]) => r.filter((_, i) => i % 2 === 0))
  const zs = l.flatMap(([, , , r]) => r.filter((_, i) => i % 2))
  const least = (n) => n.reduce((a, c) => Math.min(a, c), Infinity) - m
  const most = (n) => n.reduce((a, c) => Math.max(a, c), -Infinity) + m
  const [x, z] = [least(xs), least(zs)]
  b = { m, x, z, w: most(xs) - x, h: most(zs) - z, pic: b?.pic ?? canvas() }
  b.pic.width = Math.ceil(b.w * 5)
  b.pic.height = Math.ceil(b.h * 5)
  const ink = b.pic.getContext('2d')
  ink.setTransform(b.pic.width / b.w, 0, 0, b.pic.height / b.h, (-x * b.pic.width) / b.w, (-z * b.pic.height) / b.h)
  ink.lineJoin = 'round'
  ink.lineWidth = m * 2
  ink.stroke(lotsOf(l))
  ink.fill(lotsOf(l))
  belts.set(l, b)
  return b
}
export const isDark = () => +document.documentElement.classList.contains('dark')
const WET = ['#d3e0e6', '#1b2a33']
const GREEN = ['#eaefe0', '#2f3a30']
const pens = (k, dark) => {
  const mid = 1 + 3 * Math.min(1.6, (Math.min(1, 0.1 / k) * (0.1 / Math.max(k, 0.02))) / 1.6)
  return {
    mid,
    big: mid * 1.5,
    lane: Math.max(0.6, Math.min(5, 0.12 / k)),
    road: dark ? '#565656' : '#fff',
    edge: dark ? '#262626' : '#d8d0c1',
    small: dark ? '#474747' : '#e4dccd',
    main: dark ? '#6b6353' : '#fbe9bf',
    rail: dark ? '#8a8a8a' : '#a79c8a'
  }
}
const ROUGH = 0.08 // 拉遠時，每一區的界線都用選區那張地圖的，還沒讀進來的也有；放大了那條線太粗略，只畫讀進來的
// 沒讀進來的那幾區：畫簡單一點（不描邊、轉角不修圓），整張壓暗（使用者 2026-12-29：「街道變暗可以，完全消失全黑我認為有問題」）。空地壓完就是 site.css 的 --faint。海跟河同一個顏色
export function dim({ c, x, y, k, w, h }, r, coast, sheets) {
  c.width = w * r
  c.height = h * r
  const ink = c.getContext('2d')
  const dark = isDark()
  const p = pens(k, dark)
  const s = r / k
  const veil = () => {
    ink.setTransform(1, 0, 0, 1, 0, 0)
    ink.fillRect(0, 0, c.width, c.height)
  }
  ink.fillStyle = WET[dark]
  veil()
  ink.setTransform(s, 0, 0, s, -x * s, -y * s)
  ink.fillStyle = css('--land')
  ink.fill(coast)
  for (const [n, color] of [
    ['park', GREEN[dark]],
    ['water', WET[dark]]
  ]) {
    ink.fillStyle = color
    for (const { paths } of sheets) if (paths[n]) ink.fill(paths[n])
  }
  ink.lineJoin = 'bevel'
  for (const [of, color, px] of [
    [(o) => k < 0.11 && o.lines.small, p.small, p.lane],
    [(o) => k < 1.2 && o.lines.mid, dark ? p.road : p.edge, p.mid],
    [(o) => o.lines.big, p.main, p.big],
    [(o) => o.paths.rail, p.rail, 1.2]
  ]) {
    ink.strokeStyle = color
    ink.lineWidth = px * k
    for (const o of sheets) if (of(o)) ink.stroke(of(o))
  }
  if (k > ROUGH) {
    ink.strokeStyle = css('--county')
    ink.lineWidth = k * 1.6
    ink.stroke(coast)
  }
  ink.fillStyle = css('--sea')
  ink.globalAlpha = 0.42
  veil()
}
let last = '' // 街道上一次是照什麼畫的；拉條件時街道不變，舊手機才跟得上
// tiles：租金地圖的街道不分區，整個畫面都從底圖的格子（base/）畫，不用壓暗
export function streets(top, d, view, w, h, r, { shown, set, risk, back, tiles, coast }) {
  const base = ground()
  let ink = base.getContext('2d')
  const k = view.k
  const s = r / k
  const unit = (px) => px * k
  const world = (c) => c.setTransform(s, 0, 0, s, -view.x * s, -view.y * s)
  const dark = isDark()
  const parts = d.parts.filter(
    (p) => p.box[0] < view.x + w * k + 12 && p.box[1] < view.y + h * k + 12 && p.box[2] > view.x - 12 && p.box[3] > view.y - 12
  )
  const same = JSON.stringify([
    d.id, // 看不到的區不畫；路會多收到隔壁一公里
    view,
    w,
    h,
    r,
    dark,
    shown.includes('spot'),
    shown.includes('tomb'),
    shown.includes('indu'),
    shown.includes('seen') && state.block.land,
    risk,
    parts.map((p) => !!p.hazard?.at),
    tiles?.n
  ])
  const old = same === last
  const ways =
    tiles?.l.filter(
      ({ at }) => !at || (at[0] * 100 < view.x + w * k && at[1] * 100 < view.y + h * k && at[0] * 100 + 100 > view.x && at[1] * 100 + 100 > view.y)
    ) ?? parts
  last = same
  if (!old) {
    if (base.width !== top.canvas.width || base.height !== top.canvas.height) {
      base.width = top.canvas.width
      base.height = top.canvas.height
    }
    ink.setTransform(1, 0, 0, 1, 0, 0)
    ink.globalAlpha = 1
    ink.fillStyle = tiles ? WET[+dark] : css('--land')
    ink.fillRect(0, 0, w * r, h * r)
    world(ink)
    if (tiles) {
      ink.fillStyle = css('--land')
      ink.fill(coast)
    }
    const wash = (k, color) => {
      ink.fillStyle = color
      for (const p of ways) if (p.paths[k]) ink.fill(p.paths[k])
    }
    if (shown.includes('spot')) {
      const l = shades(d)
      for (const [x, y, v] of d.spots) {
        ink.fillStyle = l.find(([t]) => v < t)[dark ? 2 : 1]
        ink.fillRect(x * 5, y * 5, 5, 5)
      }
    } else wash('park', GREEN[dark])
    wash('water', WET[dark])
    if (shown.includes('tomb')) {
      ink.fillStyle = dark ? '#5b4351' : '#c9b5c0'
      ink.fill(lotsOf(d.poi.tomb))
    }
    if (shown.includes('indu')) {
      ink.fillStyle = ZONE[2][+dark]
      ink.fill(lotsOf(d.poi.indu))
    }
    for (const n of ['zoning', 'sink', 'flood', 'edge', 'been', 'fault', 'slide'])
      if (risk.includes({ edge: 'sink', been: 'wet' }[n] ?? n))
        for (const p of parts)
          if (p.hazard?.at && (p.hazard[n] || (n === 'edge' && p.hazard.sink))) {
            ink.save()
            ink.clip(p.paths.ring)
            hazard(ink, p.hazard, n, dark, k, r)
            ink.restore()
          } // 每一區只畫自己的，兩區都讀進來時邊上才不會塗兩次
    const line = (p, color, width) => {
      ink.strokeStyle = color
      ink.lineWidth = unit(width)
      ink.stroke(p)
    }
    const every = (of, color, width, l = ways) => {
      for (const p of l) if (of(p)) line(of(p), color, width)
    }
    const { mid, big, lane, road, edge, small, main, rail } = pens(k, dark)
    // 拉遠到整個城市，次要的路不描邊、轉角不修圓，再遠就不畫：看不出差別，舊手機畫二十幾區的路才不會停住
    const far = k > 0.3
    ink.lineJoin = far ? 'bevel' : 'round'
    ink.lineCap = far ? 'butt' : 'round'
    if (k < 0.11) every((p) => p.lines.small, small, lane)
    if (!far) every((p) => p.lines.mid, edge, mid + 1.4)
    every((p) => p.lines.big, edge, big + 1.4)
    if (k < 1.2) every((p) => p.lines.mid, road, mid)
    every((p) => p.lines.big, main, big)
    every((p) => p.paths.rail, rail, 1.2)
    // 只留讀進來的這幾區，外面透出底圖。景點的範圍跨出去也照畫
    if (!tiles) {
      const rings = new Path2D()
      rings.rect(-9, -9, 1, 1)
      for (const p of parts) rings.addPath(p.paths.ring)
      ink.globalCompositeOperation = 'destination-in'
      ink.fill(rings, 'evenodd')
      /* 空的範圍不會擦，所以放一格在外面 */ ink.globalCompositeOperation = 'source-over'
    }
    if (shown.includes('seen'))
      for (const o of d.seen)
        if (o.g) {
          ink.fillStyle = ink.strokeStyle = SEEN[+dark]
          if (o.k === 'area') {
            ink.globalAlpha = 0.28
            ink.fill(path(o))
            ink.globalAlpha = 1
            line(path(o), SEEN[+dark], 1.6)
          } else {
            ink.globalAlpha = 0.55
            ink.lineWidth = Math.max(unit(5), 0.3)
            ink.stroke(path(o))
            ink.globalAlpha = 1
          }
        }
    if (tiles && k > ROUGH) line(coast, css('--county'), 1.6)
    else every((p) => p.paths.ring, css('--county'), 1.6, parts)
  }
  ink = top
  ink.setTransform(1, 0, 0, 1, 0, 0)
  ink.globalAlpha = 1
  ink.fillStyle = css('--faint')
  ink.fillRect(0, 0, w * r, h * r)
  if (back?.c) {
    const z = (back.k / k) * r
    ink.drawImage(back.c, (back.x - view.x) * s, (back.y - view.y) * s, back.w * z, back.h * z)
  }
  ink.drawImage(base, 0, 0)
  // 設了距離的範圍疊在底圖上，一區一區畫，只畫那一區裡面：附近的一種塗一層，疊到的地方就深一階，每一種都走得到的最深（使用者 2026-12-30），還沒讀完就先不塗；離嫌惡設施太近的減色，一種扣一次：有金色的淡掉一半，沒有金色的才塗灰、把街道的顏色抽掉（使用者 2026-12-30：「這樣視覺上不就表示殯葬的效果把醫院的加分效果吃光？」）。公墓照它的範圍往外量
  const close = set.filter((l) => !FAR.has(l)).sort((a, b) => (b === 'seen') - (a === 'seen'))
  const away = set.filter((l) => FAR.has(l))
  const m = (l) => (on()[l] * WALK) / 100
  const drain = !risk.length && !shown.some((l) => l === 'spot' || l === 'seen') // 圖上有別的用顏色分的東西（災害、車位價格、景點）時，只蓋灰，不把它們的顏色抽掉
  const paint = (to, draw, color) => {
    to.width = w
    to.height = h
    const a = to.getContext('2d')
    a.setTransform(1 / k, 0, 0, 1 / k, -view.x / k, -view.y / k)
    a.fillStyle = a.strokeStyle = color
    a.lineJoin = 'round'
    draw(a)
    a.globalCompositeOperation = 'source-in'
    a.setTransform(1, 0, 0, 1, 0, 0)
    a.fillRect(0, 0, w, h)
    return a // 半透明的一片，不用畫到螢幕那麼細
  }
  const stamp = (part, pic, alpha, mode = 'source-over') => {
    ink.save()
    world(ink)
    ink.clip(part.paths.ring)
    ink.setTransform(1, 0, 0, 1, 0, 0)
    ink.globalAlpha = alpha
    ink.globalCompositeOperation = mode
    ink.drawImage(pic, 0, 0, w * r, h * r)
    ink.restore()
  }
  const gold = close.length > 1 ? [dark ? '#e6ab35' : '#da941a', 1 - 0.34 ** (1 / close.length)] : dark ? ['#c99a2e', 0.36] : ['#e9b83a', 0.34] // 選了兩種以上：每一種都走得到的地方蓋掉三分之二，只有一種的淺
  const grey = 1 - (dark ? 0.5 : 0.55) ** (1 / Math.max(1.5, away.length))
  const stains = (a, part, l) => {
    for (const [, o] of reach(part, l)) {
      const [x, y, c, e] = o.box
      a.drawImage(stain(o, on()[l], attending(l)), x / 2, y / 2, c / 2, e / 2)
    }
  } // grey：只開一種蓋三分之一，好幾種全疊到也不超過一半，街道才看得到
  if (set.length)
    for (const part of parts) {
      const all = paint(tint(), () => {}, '#000')
      const ready = close.every((l) => reach(part, l).every(([, w]) => w.bytes)) ? close : []
      all.globalCompositeOperation = 'source-over'
      for (const l of ready) {
        paint(area(), (a) => stains(a, part, l), gold[0])
        all.globalAlpha = gold[1]
        all.drawImage(area(), 0, 0)
      }
      if (away.length)
        paint(
          lit(),
          (a) => {
            for (const l of ready) stains(a, part, l)
          },
          '#000'
        )
      for (const l of away) {
        const a = paint(
          area(),
          (a) => {
            if (l === 'indu') {
              if (!part.poi.indu?.length) return
              const b = belt(part.poi.indu, m(l))
              a.drawImage(b.pic, b.x, b.z, b.w, b.h)
              return
            }
            const p = new Path2D()
            for (const [, x, z, ring] of part.poi[l] ?? [])
              if (!ring) {
                p.moveTo(x + m(l), z)
                p.arc(x, z, m(l), 0, 7)
              }
            a.fill(p)
            a.lineWidth = m(l) * 2
            if (part.poi[l]) {
              a.stroke(lotsOf(part.poi[l]))
              a.fill(lotsOf(part.poi[l]))
            }
          },
          dark ? '#000' : '#666'
        )
        all.globalCompositeOperation = a.globalCompositeOperation = 'destination-out'
        all.globalAlpha = 0.5
        all.drawImage(area(), 0, 0)
        a.drawImage(lit(), 0, 0)
        if (shown.includes('indu') && part.poi.indu) {
          a.setTransform(1 / k, 0, 0, 1 / k, -view.x / k, -view.y / k)
          a.fill(lotsOf(part.poi.indu))
        } // 工業區自己不蓋灰，紫色才看得到
        if (drain) stamp(part, area(), 1, 'saturation')
        stamp(part, area(), grey)
      }
      stamp(part, tint(), 1)
    }
  world(ink)
  railways(ink, k, shown, dark)
}
// 捷運、台鐵、高鐵的線，看全台也是這樣畫。ink 已經換成地圖的單位
function railways(ink, k, shown, dark) {
  for (const n of ['rail', 'hsr', 'mrt'])
    if (shown.includes(n) && nets[n]) {
      ink.lineJoin = 'round'
      ink.lineCap = n === 'mrt' ? 'round' : 'butt'
      const px =
        grow(k, 0.4, 0.06, k > 1.5 ? 1.6 : 2.6, 5) +
        (n === 'rail' && shown.includes('hsr') ? 3 : 0) /* 台北到板橋兩條走在一起，台鐵畫寬一點，才不會被高鐵整條蓋住 */
      const line = (path, color, width) => {
        ink.strokeStyle = color
        ink.lineWidth = width * k
        ink.stroke(path)
      }
      for (const { path, c } of nets[n].lines)
        if (n === 'mrt') {
          line(path, c[1 + dark], px + 1.8)
          line(path, c[0], px)
        } else {
          line(path, c[1 + dark], px + 1)
          ink.setLineDash([px * 2 * k, px * 2 * k])
          line(path, dark ? '#262626' : '#fff', px - 1)
          ink.setLineDash([])
        }
    }
}
// 看全台、看縣市時的設施、災害和國道。設施的位置一百公尺一格（dots/，一種一個檔），災害是一張圖（hazards/，make/make-hazards.mjs），打開哪一種才讀；走進一區換成 pins 畫的
export const strewn = {}
export const veils = {}
export function scatter({ shown, risk, jam }) {
  const dark = isDark()
  const card = css('--card')
  const list = []
  plates = []
  for (const n of ['zoning', 'sink', 'flood', 'wet', 'slide', 'fault', 'salt']) {
    const pic = risk.includes(n) && veils[`${n}-${dark}`]
    let top = 0
    for (const [a, b, c, e] of pic?.width ? (n === 'zoning' ? ZONED : [[0, 0, 2800, 4000]]) : []) {
      const cut = n === 'zoning' ? [0, top, c * 2, e * 2] : [0, 0, pic.width, pic.height]
      top += e * 2
      list.push({ key: `veil ${n} ${b}`, draw: (ink, at, v) => ink.drawImage(pic, ...cut, ...at(a, b), c / v.k, e / v.k) })
    }
  }
  if (shown.some((k) => nets[k]))
    list.push({
      key: 'rails',
      draw: (ink, at, v) => {
        ink.save()
        ink.scale(1 / v.k, 1 / v.k)
        ink.translate(-v.x, -v.y)
        railways(ink, v.k, shown, dark)
        ink.restore()
      }
    })
  for (const k of shown) {
    const l = strewn[k]
    if (!l) continue
    const big = l.length < 1600
    const color = k === 'spot' ? '#9a6b9e' : LAYERS[k][2]
    list.push({
      key: k,
      draw: (ink, at, v, a) => {
        const q = big ? Math.min(3, Math.max(2, 2 / Math.sqrt(v.k))) : Math.min(2.5, Math.max(0.6, 1.5 / Math.sqrt(v.k)))
        ink.beginPath()
        if (!big) ink.globalAlpha = a * 0.6
        for (let i = 0; i < l.length; i += 2) {
          const x = (l[i] - v.x) / v.k
          const y = (l[i + 1] - v.y) / v.k
          if (x > -4 && y > -4 && x < v.w + 4 && y < v.h + 4) ink.rect(x - q, y - q, q * 2, q * 2)
        }
        if (big) {
          ink.lineWidth = 1.6
          ink.strokeStyle = card
          ink.stroke()
        }
        ink.fillStyle = '#b98aa2'
        ink.fillStyle = dark ? `color-mix(in srgb, ${color} 45%, #fff)` : color
        ink.fill()
      }
    })
  }
  if (jam && ui.jams) list.push({ key: `jam ${jam}`, draw: (ink, at, v) => drawJams(ink, at, v, jam, JAM[+dark], card, css('--fg')) })
  return list
}
const tenK = (v) => fmt(Math.round(v / 1e3) / 10) // 寫幾萬
const grow = (k, far, close, a, b) => a + (b - a) * Math.min(1, Math.max(0, (far - k) / (far - close))) // 從 far 放大到 close，大小從 a 慢慢變成 b，不會跳
const square = (l, k) => (k > 0.1 ? grow(k, 0.36, 0.2, 2.5, TINY.has(l) ? 4 : 7) : grow(k, 0.1, 0.075, TINY.has(l) ? 4 : 7, 10))
// 社區的點：一區兩千個，每一格都畫舊手機要一秒。先畫成比畫面大一圈的一張，拖動時只移那一張，滑出那一圈、換大小（fresh）或條件變了才重畫
const board = once(canvas)
const EDGE = 120
let drawn = null // drawn：那一張是照什麼畫的
function dots(ink, { list, hits, v, a, fresh, color }) {
  const plot = board()
  const s = ink.getTransform().a
  const { x, y, k, w, h } = v
  const o = drawn
  const left = (x - o?.x) / k
  const top = (y - o?.y) / k
  const m = (EDGE * o?.k) / k
  const zoom = k / o?.k
  const key = [s, w, h, ...color].join()
  if (
    !o ||
    o.hits !== hits ||
    o.list !== list ||
    o.key !== key ||
    (fresh ? zoom !== 1 : zoom > 1.12 || zoom < 0.8) ||
    Math.max(-left, left + w - w / zoom) > m ||
    Math.max(-top, top + h - h / zoom) > m
  ) {
    plot.width = (w + EDGE * 2) * s
    plot.height = (h + EDGE * 2) * s
    const i = plot.getContext('2d')
    const all = (l, r, put) => {
      for (const g of l) {
        const u = (g.x - x) / k
        const z = (g.z - y) / k
        if (u > -EDGE - r && z > -EDGE - r && u < w + EDGE + r && z < h + EDGE + r) put(u, z)
      }
    }
    i.setTransform(s, 0, 0, s, EDGE * s, EDGE * s)
    i.fillStyle = color[0]
    i.globalAlpha = 0.5
    i.beginPath()
    const small = grow(k, 0.11, 0.075, 1.3, 2.6)
    const r = grow(k, 0.2, 0.075, 2.6, 5.5)
    all(
      list.filter((g) => !g.off && !g.hit),
      small,
      (u, z) => {
        i.moveTo(u + small, z)
        i.arc(u, z, small, 0, 7)
      }
    )
    i.fill()
    i.globalAlpha = 1
    i.fillStyle = color[1]
    i.strokeStyle = color[2]
    i.lineWidth = grow(k, 0.2, 0.075, 0.8, 1.5)
    all(hits, r, (u, z) => {
      i.beginPath()
      i.arc(u, z, r, 0, 7)
      i.fill()
      i.stroke()
    })
    drawn = { x, y, k, hits, list, key }
    ink.globalAlpha = a
    return ink.drawImage(plot, -EDGE, -EDGE, w + EDGE * 2, h + EDGE * 2)
  }
  ink.globalAlpha = a
  ink.drawImage(plot, -left - m, -top - m, (w + EDGE * 2) / zoom, (h + EDGE * 2) / zoom)
}
// 畫面上已經有字、有點的地方：[中間 x, y, 半寬, 半高]。64 像素一格，只跟同一格的比；災害打開有幾千個，一個一個比，拖一下地圖會停住一秒
export function taken(l) {
  const cells = new Map()
  const some = ([x, y, a, b], f) => {
    for (let i = Math.floor((x - a) / 64); i <= (x + a) / 64; i++)
      for (let j = Math.floor((y - b) / 64); j <= (y + b) / 64; j++) if (f(i * 4096 + j)) return true
    return false
  }
  const push = (...l) => {
    for (const q of l)
      some(q, (c) => {
        const at = cells.get(c)
        if (at) at.push(q)
        else cells.set(c, [q])
      })
  }
  push(...l)
  return {
    push,
    free: (x, y, a, b) => !some([x, y, a, b], (c) => cells.get(c)?.some(([p, q, c, e]) => Math.abs(p - x) < a + c && Math.abs(q - y) < b + e))
  }
}
// 地圖上的點、牌子、字，照畫的順序：{ key 同一個東西下一次還在就不用淡入, draw(筆, 座標換成畫面位置, 畫面, 透明度) }。ink 在這裡只用來量字多寬
export function pins(ink, d, view, w, h, { shown, sel, hits, held, names, risk, quiet, jam, low }) {
  if (quiet) hits = []
  const k = view.k
  const near = k < 0.075
  const px = (x, z) => [(x - view.x) / k, (z - view.y) / k]
  const dark = isDark()
  const list = []
  const add = (key, draw) => list.push({ key, draw })
  const [card, accent, onAccent, fg, fg3, soil] = ['--card', '--accent', '--on-accent', '--fg', '--fg3', '--land'].map(css)
  const font = getComputedStyle(document.body).fontFamily
  const inView = (x, y, m = 90) => x > -m && y > -m && x < w + m && y < h + m
  const seenBy = (v, x, y) => x > -20 && y > -20 && x < v.w + 20 && y < v.h + 20 // 挑的時候多挑一圈，滑一下、縮一點邊上才不會空空的
  const boxes = taken(held)
  const { free } = boxes
  const signs = []
  const wide = (s, f) => {
    ink.font = `${f} ${font}`
    return ink.measureText(s).width / 2
  }
  const word = (key, text, a, b, f, color, edge, dy = () => 0) =>
    add(key, (ink, at, v) => {
      const [x, y] = at(a, b)
      const t = y + dy(v.k)
      ink.font = `${f} ${font}`
      ink.lineWidth = edge
      ink.strokeStyle = soil
      ink.strokeText(text, x, t)
      ink.fillStyle = color
      ink.fillText(text, x, t)
    })
  const top5 = shown.includes('seen')
    ? tags(
        ink,
        d.seen
          .map((o) => [o, o.x, o.z])
          .filter(([, x, z]) => inView(...px(x, z)))
          .sort((a, b) => pct(b[0]) - pct(a[0])),
        px,
        boxes,
        free,
        font,
        dark
      )
    : []
  if (jam && ui.jams) add(`jam ${jam}`, (ink, at, v) => drawJams(ink, at, v, jam, JAM[+dark], card, fg))
  // 租金地圖：拉遠了、一個畫面超過 40 個門牌，就合成圈，寫那一帶的月租
  const lets = leasing()
  const many = lets ? crowded(hits, view, w, h) : !near && hits.length > 40
  if (many) gather(hits, k)
  else bunches = bunchOf = [] // 打開捷運、災害也一樣照遠近合成圈，不然幾千個點把範圍蓋住了（使用者 2026-12-29）
  const counts = [] // 圈裡的數字最後才寫，淹水紀錄、設施的點才不會蓋住它
  for (const b of bunches) {
    const [x, y] = px(b.x, b.z)
    const text = !lets ? `${int(b.n)}筆` : b.rent ? tenK(b.rent) : ''
    b.r =
      lets && !text ? 4 : Math.max(wide(text, '700 13px') + 5, lets ? 13 + Math.min(9, Math.sqrt(b.n) / 3) : 14 + Math.min(12, Math.sqrt(b.n) / 2))
    if (!inView(x, y, 200)) continue
    boxes.push([x, y, b.r, b.r])
    add(`bunch ${b.key} ${text}`, (ink, at, v, a) => {
      const [x, y] = at(b.x, b.z)
      ink.beginPath()
      ink.arc(x, y, b.r, 0, 7)
      ink.fillStyle = accent
      ink.globalAlpha = a * 0.9
      ink.fill()
      ink.globalAlpha = a
      ink.lineWidth = 1.5
      ink.strokeStyle = card
      ink.stroke()
    })
    if (text)
      counts.push({
        key: `count ${b.key} ${text}`,
        draw: (ink, at) => {
          const [x, y] = at(b.x, b.z)
          ink.font = `700 13px ${font}`
          ink.lineWidth = 3
          ink.strokeStyle = accent
          ink.strokeText(text, x, y + 1)
          ink.fillStyle = onAccent
          ink.fillText(text, x, y + 1)
        }
      })
  }
  // 選好的學校、點開的都更案：大一點、外面一圈，名字一定寫。最後才畫，先把位子占住
  const marked = shown.flatMap((l) => {
    const o = l === 'renew' ? ui.road?.d && [planned(ui.road), ui.road.x, ui.road.z] : attending(l) && d.schools[l].find((s) => idOf(s) === attending(l))
    return o ? [[l, ...o]] : []
  })
  for (const m of marked) {
    const [x, y] = px(m[2], m[3])
    const tw = wide(m[1], '700 13px') + 6
    const under = bunches.some((b) => Math.abs(px(b.x, b.z)[0] - x) < b.r + tw && Math.abs(px(b.x, b.z)[1] - y - 27) < b.r + 10)
    m.push(tw, under ? -27 : 27) // 名字寫在底下，底下有圈就寫在上面
    boxes.push([x, y, 14, 14], [x, y + m[5], tw, 10])
  }
  const above = []
  const tracks = shown.filter((l) => nets[l])
  const hidden = (x, y, tw) => y > low - 16 || (y > low - 44 && (low < h ? x + tw > w - 190 : x - tw < 330)) // above：捷運、鐵路的車站和線的名牌畫在社區的點上面；hidden：會被底下那張、資料來源那一格蓋住
  for (const l of shown) {
    if (l === 'spot' || l === 'seen' || l === 'indu') continue // 工業區是整塊塗的，一塊地一個牌子會滿街都是
    const [, letter, color] = LAYERS[l]
    const q = square(l, k)
    const rail = nets[l]?.lines
    const all = rail ? nets[l].stops : zoned(l) ? d.schools[l] : d.poi[l] // 看學區的時候只畫有學區的，私立的不畫
    for (const [n, a, b, , o] of all) {
      const [x, y] = px(a, b)
      if (!inView(x, y)) continue
      boxes.push(near ? [x, y, q, q] : [x, y, 1, 1])
      if (((near && l !== 'tower' && l !== 'inn') || ((l in NETS || zoned(l)) && k < 0.3)) && !marked.some((m) => m[2] === a && m[3] === b))
        signs.push([l === 'renew' ? planned(o) : n, a, b, color, l])
    }
    ;(rail || l === 'renew' ? above : list).push({
      key: l,
      draw: (ink, at, v) => {
        const q = square(l, v.k)
        ink.lineWidth = 1
        ink.strokeStyle = card
        ink.font = `700 ${Math.round(Math.max(10, q * 1.3))}px ${font}`
        for (const [, a, b, on] of all) {
          const [x, y] = at(a, b)
          if (!seenBy(v, x, y)) continue
          ink.beginPath()
          if (rail) {
            const r = Math.max(2.4, q * 0.8)
            ink.arc(x, y, r, 0, 7)
            ink.fillStyle = '#fff'
            ink.fill()
            ink.lineWidth = r * 0.4
            ink.strokeStyle = on.length > 1 ? '#222' : rail[on[0]].c[1]
            ink.stroke()
            continue
          } // 白底一圈線的顏色；黑圈是可以轉車的
          ink.roundRect(x - q, y - q, q * 2, q * 2, q * 0.4)
          ink.fillStyle = dark && q < 6 ? '#b98aa2' : color
          ink.fill()
          ink.stroke()
          if (q > 6) {
            ink.fillStyle = '#fff'
            ink.fillText(letter, x, y + 0.5)
          }
        }
      }
    })
  }
  boxes.push(...names()) // 圈分好，區名讓開以後的位置
  // 捷運、鐵路的名牌：一條線一個，掛在兩站中間
  for (const { n, c, at: l } of tracks.flatMap((k) => nets[k].lines)) {
    const tw = wide(n, '600 12px') + 7
    for (let i = 0; i < l.length; i += 2) {
      const a = l[i] / 100
      const b = l[i + 1] / 100
      const [x, y] = px(a, b)
      if (x < tw || y < 50 || x > w - tw || hidden(x, y, tw) || !free(x, y, tw, 10)) continue
      boxes.push([x, y, tw + 2, 12])
      above.push({
        key: `line ${n} ${i}`,
        draw: (ink, at) => {
          const [x, y] = at(a, b)
          ink.beginPath()
          ink.roundRect(x - tw, y - 10, tw * 2, 20, 10)
          ink.fillStyle = c[0]
          ink.fill()
          ink.lineWidth = 1.5
          ink.strokeStyle = '#fff'
          ink.stroke()
          ink.fillStyle = c[3]
          ink.font = `600 12px ${font}`
          ink.fillText(n, x, y + 0.5)
        }
      })
      break
    }
  }
  // 國道的名牌：哪一條、往哪邊、幾點到幾點，掛在線的旁邊
  plates = []
  if (jam && ui.jams) {
    const all = ui.jams.list.filter((o) => o.t[jam] && jamSeen(o, { ...view, w, h })).sort((a, b) => !!b.m - !!a.m)
    // 線先佔好位置，名牌、路名、價錢牌都不壓在上面
    for (const o of all)
      if (o.m) {
        const [a, b, u, v] = o.at[0]
        const [x, y] = px(a, b)
        const f = jamSide(o, k)
        boxes.push([x + u * f, y + v * f, 8, 8])
      } else
        trace(o, px, k).forEach(([x, y], i, l) => {
          if (!i) return
          const [a, b] = l[i - 1]
          const n = Math.ceil(Math.hypot(x - a, y - b) / 12)
          for (let j = 0; j < n; j++) {
            const p = a + ((x - a) * j) / n
            const q = b + ((y - b) * j) / n
            if (inView(p, q)) boxes.push([p, q, 5, 5])
          }
        })
    for (const o of all) {
      const text = `${highway(o)}${o.m ? exit(o) : o.w} ${o.t[jam]}`
      const tw = wide(text, '600 12px') + 8
      const f = jamSide(o, k)
      const [a0, b0, u0, v0] = o.at[0]
      const at = o.m
        ? [
            [a0, b0, u0, v0],
            [a0, b0, 0, -1],
            [a0, b0, -1, 0]
          ]
        : o.at
      let put = null
      // 先試開車的那一邊，沒位子再換對面、再遠一點；出口的那個圈，上下左右都可以
      for (const [g, more] of [
        [1, 0],
        [-1, 0],
        [1, 14],
        [-1, 14]
      ]) {
        for (const [i, [a, b, u, v]] of at.entries()) {
          const [x, y] = px(a, b)
          if (x < 0 || y < 0 || x > w || y > low) continue
          const out = 11 + more + Math.abs(u) * tw + Math.abs(v) * 10
          const from = o.m || g > 0 ? f : -2
          const dx = (o.m ? u0 : u) * from + u * out * g
          const dy = (o.m ? v0 : v) * from + v * out * g
          if (x + dx < tw + 4 || x + dx > w - tw - 4 || y + dy < 14 || hidden(x + dx, y + dy, tw) || !free(x + dx, y + dy, tw + 2, 12)) continue
          put = { o, a, b, dx, dy, w: tw, key: `jamtag ${jam} ${text} ${i} ${g} ${more}` }
          break
        }
        if (put) break
      }
      if (!put) continue
      const { a, b, dx, dy } = put
      boxes.push([...px(a, b).map((n, i) => n + [dx, dy][i]), tw + 2, 12])
      plates.push(put)
      above.push({
        key: put.key,
        draw: (ink, at) => {
          const [p, q] = at(a, b)
          const x = p + dx
          const y = q + dy
          ink.beginPath()
          ink.roundRect(x - tw, y - 10, tw * 2, 20, 10)
          ink.fillStyle = JAM[+dark]
          ink.fill()
          ink.lineWidth = 1.5
          ink.strokeStyle = o === ui.road ? fg : card
          ink.stroke()
          ink.fillStyle = dark ? '#1d1d1d' : '#fff'
          ink.font = `600 12px ${font}`
          ink.fillText(text, x, y + 0.5)
        }
      })
    }
  }
  const lit = many ? [] : hits.map((g) => [g, ...px(g.x, g.z)]).filter(([, x, y]) => inView(x, y))
  const onScreen = ([, x, y]) => x > 0 && y > 0 && x < w && y < h
  if (!many && !quiet) {
    let fresh = true
    add('dots', (ink, at, v, a) => {
      dots(ink, { list: d.list, hits, v, a, fresh, color: [fg3, accent, card] })
      fresh = false
    })
  }
  list.push(...above)
  // 淹水紀錄、海砂屋也是點，畫在社區上面，不然市區的全被蓋住
  if (risk.includes('salt'))
    for (const { i, hazard } of d.parts)
      if (hazard?.salt) {
        const [u, z] = hazard.at
        for (const [a, b] of hazard.salt) {
          const [x, y] = px(u + a / 100, z + b / 100)
          if (inView(x, y)) boxes.push([x, y, 1, 1])
        }
        add(`salt ${i}`, (ink, at, v) => {
          ink.fillStyle = RED[+dark]
          ink.strokeStyle = card
          ink.lineWidth = 1
          for (const [a, b] of hazard.salt) {
            const [x, y] = at(u + a / 100, z + b / 100)
            if (!seenBy(v, x, y)) continue
            ink.beginPath()
            ink.moveTo(x, y - 6)
            ink.lineTo(x + 6, y)
            ink.lineTo(x, y + 6)
            ink.lineTo(x - 6, y)
            ink.closePath()
            ink.fill()
            ink.stroke()
          }
        })
      }
  // 淹水紀錄：一處一個圓，淹過兩年以上的寫淹過幾年；再放大就寫是哪幾年
  if (risk.includes('wet')) {
    const all = [
      ...new Map(
        d.parts
          .flatMap(({ hazard: h }) => (h?.wet ?? []).map(([a, b, ...y]) => [h.at[0] + a / 100, h.at[1] + b / 100, y]))
          .map((s) => [
            s
              .slice(0, 2)
              .map((v) => v.toFixed(2))
              .join(),
            s
          ])
      ).values()
    ].sort((a, b) => a[2].length - b[2].length)
    const blue = DEEP[4][+dark]
    for (const [a, b, y] of all) {
      const [x, z] = px(a, b)
      const r = y.length > 1 ? 10 : 5
      if (inView(x, z)) boxes.push([x, z, r, r])
    }
    add('wet', (ink, at, v) => {
      ink.strokeStyle = card
      ink.lineWidth = 1.5
      for (const [a, b, l] of all) {
        const [x, y] = at(a, b)
        if (!seenBy(v, x, y)) continue
        ink.beginPath()
        ink.arc(x, y, l.length > 1 ? 10 : 5, 0, 7)
        ink.fillStyle = blue
        ink.fill()
        ink.stroke()
        if (l.length > 1) {
          ink.fillStyle = dark ? '#10202c' : '#fff'
          ink.font = `700 13px ${font}`
          ink.fillText(l.length, x, y + 1)
        }
      }
    })
    // 範圍是哪一年的：先寫在它正中間；中間不在畫面上、或被擋住了，就在看得到的地方找一格空的
    if (k < 0.09) {
      const step = 2 ** Math.ceil(Math.log2(90 * k))
      const mid = [view.x + (w * k) / 2, view.y + (h * k) / 2]
      const far = ([x, y]) => Math.hypot(x - mid[0], y - mid[1])
      const spots = ([a, b, c, e]) => {
        const l = []
        const [r, s] = [Math.min(c, view.x + w * k), Math.min(e, view.y + h * k)]
        for (let x = Math.ceil(Math.max(a, view.x) / step); x * step < r; x++)
          for (let y = Math.ceil(Math.max(b, view.y) / step); y * step < s; y++) l.push([x * step, y * step])
        return l.sort((a, b) => far(a) - far(b))
      }
      for (const { i, hazard: h, paths } of d.parts)
        for (const [n, [p, y, box, a, b]] of (h?.been ?? []).entries()) {
          const o = [h.at[0] + box[0] / 100, h.at[1] + box[1] / 100, h.at[0] + box[2] / 100, h.at[1] + box[3] / 100]
          if (a === undefined || o[0] > view.x + w * k || o[1] > view.y + h * k || o[2] < view.x || o[3] < view.y) continue
          const tw = wide(y, '600 12px')
          const put = ([u, v]) => {
            const [x, z] = px(u, v)
            if (!inView(x, z) || x < tw || x > w - tw || !free(x, z, tw + 2, 8)) return false
            boxes.push([x, z, tw + 2, 8])
            word(`been ${i} ${n} ${u},${v}`, `${y}`, u, v, '600 12px', blue, 3)
            return true
          }
          if (!put([h.at[0] + a / 100, h.at[1] + b / 100]))
            spots(o).some(
              (q) =>
                probe().isPointInPath(p, (q[0] - h.at[0]) * 100, (q[1] - h.at[1]) * 100, 'evenodd') &&
                probe().isPointInPath(paths.ring, ...q, 'evenodd') &&
                put(q)
            )
        }
    }
    if (k < 0.09)
      for (const [a, b, y] of [...all].reverse()) {
        const t = y.map((n) => n + 2020).join('、')
        const tw = wide(t, '600 12px')
        const [x, z] = px(a, b)
        const low = y.length > 1 ? 19 : 14
        if (!inView(x, z) || !free(x, z + low, tw, 6)) continue
        boxes.push([x, z + low, tw, 6])
        word(`wet ${a},${b}`, t, a, b, '600 12px', blue, 3, () => low)
      }
  }
  const chosen = sel && d.list.find((g) => g.key === sel)
  // 一個門牌的月租（萬元）和幾份租約；只有一兩份的用白底，比較不能當行情
  const lease = (g, strong) => {
    const text = tenK(conds().rent.get(g))
    const tail = `${g.now.length}份`
    const pale = !strong && g.now.length < 3
    const f = `700 ${strong ? 15 : 13}px`
    const tw = wide(tail, '600 11px') + 1.5
    const pad = strong ? 9 : 6
    const bw = wide(text, f) + tw + pad
    const bh = strong ? 14 : 11
    add(`${strong ? 'chosen' : 'tag'} ${g.key} ${text} ${tail}`, (ink, at) => {
      const [x, y] = at(g.x, g.z)
      ink.beginPath()
      ink.roundRect(x - bw, y - bh, bw * 2, bh * 2, 8)
      ink.fillStyle = strong ? fg : pale ? card : accent
      ink.fill()
      ink.lineWidth = 1.5
      ink.strokeStyle = pale ? accent : card
      ink.stroke()
      ink.fillStyle = strong ? card : pale ? accent : onAccent
      ink.font = `${f} ${font}`
      ink.fillText(text, x - tw, y + 1)
      ink.font = `600 11px ${font}`
      ink.fillText(tail, x + bw - pad - tw + 1.5, y + 1.5)
    })
    boxes.push([...px(g.x, g.z), bw, bh])
  }
  const tag = (g, strong) => {
    if (lets) return lease(g, strong)
    const text = `${g.saved ? '★\u2009' : ''}${g.k === 'h' && !sole() ? `透天\u2009${int(conds().total.get(g))}` : Math.round(conds().unit.get(g) ?? 0) || '－'}`
    const f = `700 ${strong ? 15 : 13}px`
    const bw = wide(text, f) + (strong ? 9 : 6)
    const bh = strong ? 14 : 11
    add(`${strong ? 'chosen' : 'tag'} ${g.key} ${text}`, (ink, at) => {
      const [x, y] = at(g.x, g.z)
      ink.beginPath()
      ink.roundRect(x - bw, y - bh, bw * 2, bh * 2, 8)
      ink.fillStyle = strong ? fg : accent
      ink.fill()
      ink.lineWidth = 1.5
      ink.strokeStyle = card
      ink.stroke()
      ink.fillStyle = strong ? card : onAccent
      ink.font = `${f} ${font}`
      ink.fillText(text, x, y + 1)
    })
    boxes.push([...px(g.x, g.z), bw, bh])
  }
  if (chosen) boxes.push([...px(chosen.x, chosen.z), 24, 16])
  // 收藏了、但不符合現在條件的，也看得到在哪裡
  if (!quiet)
    for (const g of d.list) {
      if (!g.saved || g.hit || g.key === sel) continue
      const [x, y] = px(g.x, g.z)
      if (!inView(x, y)) continue
      boxes.push([x, y, 9, 9])
      add(`star ${g.key}`, (ink, at) => {
        const [x, y] = at(g.x, g.z)
        ink.font = `700 18px ${font}`
        ink.lineWidth = 4
        ink.strokeStyle = card
        ink.strokeText('★', x, y)
        ink.fillStyle = accent
        ink.fillText('★', x, y)
      })
    }
  // 成交多的先掛價錢牌，擠不下的留著點，放大就掛得上
  // 畫面上的先挑，邊上多挑的那一圈等路名也排好了再挑：邊上那幾區讀進來了沒有，才不會改變畫面上寫什麼。收藏的最先（只有登入版有）
  const hang = (l, most) => {
    let n = 0
    for (const [g, x, y] of l.sort((a, b) => !!b[0].saved - !!a[0].saved)) {
      if (n >= (k > 0.14 ? 16 : most)) break
      const house = !lets && g.k === 'h' && !sole()
      if (g.key === sel || (!g.saved && !free(x, y, house ? 42 : lets ? 32 : 17, 12)) || !conds()[lets ? 'rent' : house ? 'total' : 'unit'].get(g))
        continue
      tag(g)
      n++
    }
  }
  hang(lit.filter(onScreen), (w * h) / 5200)
  for (const [n, a, b, color, l] of signs) {
    const tw = wide(n, '600 12px')
    const [x, y] = px(a, b)
    const low = square(l, k) + 9
    if (tw > 80 || !free(x, y + low, tw, 6)) continue
    boxes.push([x, y + low, tw, 6])
    word(`sign ${n} ${a},${b}`, n, a, b, '600 12px', dark ? fg : color, 3, (k) => square(l, k) + 9)
  }
  // 路名
  const told = new Set()
  for (const [n, big, l] of d.names) {
    if (told.has(n) || /專用道|公路|線$|高架|匝道|隧道|橋$/.test(n)) continue
    if (!big && k > 0.06) continue
    const tw = wide(n, '500 12px')
    for (const [a, b] of l) {
      const [x, y] = px(a, b)
      if (x < tw || y < 50 || x > w - tw || y > h - 10 || !free(x, y, tw + 6, 10)) continue
      boxes.push([x, y, tw + 24, 24])
      word(`road ${n} ${a},${b}`, n, a, b, '500 12px', fg3, 3)
      told.add(n)
      break
    }
  }
  hang(
    lit.filter((o) => !onScreen(o)),
    ((w + h + 180) * 180) / 5200
  )
  list.push(...counts, ...top5)
  for (const [l, n, a, b, tw, dy] of marked)
    add(`marked ${l} ${n} ${a},${b},${dy}`, (ink, at) => {
      const [x, y] = at(a, b)
      const [, letter, color] = LAYERS[l]
      const box = (m, r, fill) => {
        ink.beginPath()
        ink.roundRect(x - m, y - m, m * 2, m * 2, r)
        ink.fillStyle = fill
        ink.fill()
      }
      box(14.5, 7, fg)
      box(13, 6, card)
      box(11, 5, color)
      ink.fillStyle = '#fff'
      ink.font = `700 14px ${font}`
      ink.fillText(letter, x, y + 0.5)
      ink.beginPath()
      ink.roundRect(x - tw, y + dy - 10, tw * 2, 20, 6)
      ink.fillStyle = card
      ink.fill()
      ink.fillStyle = fg
      ink.font = `700 13px ${font}`
      ink.fillText(n, x, y + dy + 0.5)
    })
  if (chosen) tag(chosen, true)
  return { list, many }
}
// 車位價格最多四階，照這一區的行情分，越深越貴：[不到多少, 淺色, 深色, 圖例的字]
const SHADES = [
  ['#efe4ee', '#3d343d'],
  ['#d9c0d8', '#59465a'],
  ['#bf9bc0', '#7a5d7c'],
  ['#9a6b9e', '#a27fa5']
]
export const shades = (d) => {
  const l = [...new Set(d.step)]
  return [...l, Infinity].map((v, i) => [v, ...SHADES[i + 3 - l.length], v === Infinity ? `${l.at(-1)}～` : `～${v - 1}`])
}
