// 選社區的四種災害圖：每一區一個檔 risk/<縣市>-<鄉鎮>.json（打開圖層才讀），每個社區在不在範圍裡寫回 blocks/ 的 f 淹水模擬、q 斷層、l 山崩、w 最近的淹水紀錄 [離幾公尺, 那一處淹過的每一年（2021 寫 1）]、s2 一年下陷幾公分以上（1～3）、e 在實際淹過的範圍裡 [最深幾公分（0 是沒寫）, 哪幾年]，-1 是旁邊 50 公尺內有
// 用法：node scripts/estate/make/make-risk.mjs <原始檔資料夾>。換過社區（make-blocks.mjs）要重跑。資料夾裡有政府資料後台匯出的七份，限制都寫在它附的 gov-hazard-readme.md：
//   flood-potential.geojson 淹水潛勢（一天下 500 毫米的模擬，分五級深度）、flood-spots.csv 2021～2025 年的淹水紀錄、
//   flood-extent-wra.geojson、flood-extent-taipei.geojson 淹水之後畫下來的範圍（水利署 2004～2016 年的大淹水、台北市 1991～2026 年；限制在 flood-extent-說明.md）、
//   active-fault-zone.geojson 活動斷層地質敏感區、landslide-zone.geojson 山崩與地滑地質敏感區、subsidence-rate.geojson 地層下陷等值線
// 只標在不在，不做成條件：淹水潛勢資料依規定只供防救災使用（水災潛勢資料公開辦法第 8 條），不能拿來替房子打分數
import { file, json } from '../files.mjs'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FLOOD_SIM } from '../../../app/utils/estate/ways.ts'
import { bands, dp } from './sink.mjs'
const IN = process.argv[2]
const DIR = file('blocks/')
const OUT = file('risk/')
const read = (f) => readFileSync(join(IN, f), 'utf8').replace(/^\uFEFF/, '')
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const P = ([lon, lat]) => [(lon - 119.3) * K * COS, (25.4 - lat) * K] // 跟 make-blocks.mjs 同一個投影，一單位 100 公尺
const n = (s) => s.replaceAll('臺', '台')
const boxOf = (l) => l.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9])
const meets = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
const inRing = (r, x, y) => {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i]
    const [p, q] = r[j]
    if (b > y !== q > y && x < ((p - a) * (y - b)) / (q - b) + a) c = !c
  }
  return c
}
const within = (rings, x, y) => rings.reduce((c, r) => c !== inRing(r, x, y), false)
// 畫圖用的線，單位是公尺、相對那一區的左上角，都是整數，檔案才小
const path = (l, [ox, oy], close) => {
  const q = l.map(([x, y]) => [Math.round((x - ox) * 100), Math.round((y - oy) * 100)])
  let s = `M${q[0]}`
  for (let i = 1; i < q.length - (close ? 1 : 0); i++) {
    const u = q[i][0] - q[i - 1][0]
    const v = q[i][1] - q[i - 1][1]
    if (u || v) s += `l${u},${v}`
  }
  return s + (close ? 'z' : '')
}
const shape = (polys, at, e) =>
  polys
    .flatMap((p) =>
      p.rings
        .map((r) => dp(r, e))
        .filter((r) => r.length > 3)
        .map((r) => path(r, at, true))
    )
    .join('')

// 一塊裡面離邊最遠的點，在這一區裡的才算
const heart = (p, town, at) => {
  let best = [0, 0, 0]
  const [a, b, c, d] = p.box
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 24; j++) {
      const x = a + ((c - a) * (i + 0.5)) / 24
      const y = b + ((d - b) * (j + 0.5)) / 24
      if (!within(p.rings, x, y) || !within(town, x, y)) continue
      let m = 1e9
      for (const r of p.rings) for (const q of r) m = Math.min(m, Math.hypot(q[0] - x, q[1] - y))
      if (m > best[2]) best = [x, y, m]
    }
  return best[2] ? [Math.round((best[0] - at[0]) * 100), Math.round((best[1] - at[1]) * 100)] : []
}

const load = (f, more) =>
  JSON.parse(read(f)).features.flatMap(({ geometry: g, properties: p }) =>
    (g.type.startsWith('Multi') ? g.coordinates : [g.coordinates]).map((c) => {
      const rings = (g.type.endsWith('Polygon') ? c : [c]).map((r) => r.map(P))
      return { ...more(p), rings, box: boxOf(rings[0]) }
    })
  )
const DEEP = [0.3, 0.5, 1, 2, 3]
const flood = Map.groupBy(
  !FLOOD_SIM ? [] : load('flood-potential.geojson', (p) => ({ at: n(p.county_name + p.township_name), deep: DEEP.indexOf(p.min_depth_m) + 1 })),
  (p) => p.at
)
const been = ['wra', 'taipei'].flatMap((f) =>
  load(`flood-extent-${f}.geojson`, (p) => ({ y: +p.event_date.slice(0, 4), c: n(p.county_name), deep: Math.round((p.max_depth_m ?? 0) * 100) }))
)
const asked = new Set(been.map((p) => p.c))
const fault = load('active-fault-zone.geojson', (p) => ({ name: p.shape_name }))
const slide = load('landslide-zone.geojson', () => ({}))
let sink = load('subsidence-rate.geojson', (p) => ({ c: p.county_name, v: p.elevation_change_cm, y: p.end_year }))
// 每個縣市只要最近量的那一次；桃園量到 2010、新北 2006，太舊了不畫。抬升的線也要，才知道哪一邊沒有下陷。只塗一年 1 公分以上的
{
  const last = {}
  for (const l of sink) last[l.c] = Math.max(last[l.c] ?? 0, l.y)
  sink = sink.filter((l) => l.y === last[l.c] && l.y >= 2020)
}
const [head, ...rows] = read('flood-spots.csv')
  .trim()
  .split(/\r?\n/)
  .map((l) => l.split(','))
const col = (k) => head.indexOf(k)
// 淹水紀錄：同一個地方常有好幾筆，150 公尺內的算一處，記那一處淹過哪幾年；從旁邊最多筆的開始分
const spots = [
  ...Map.groupBy(
    rows.filter((r) => r[col('longitude')]),
    (r) => r[col('longitude')] + ',' + r[col('latitude')]
  ).values()
].map((l) => ({ at: P([+l[0][col('longitude')], +l[0][col('latitude')]]), y: l.map((r) => +r[col('event_year')] - 2020) }))
const wets = []
{
  const R = 1.5
  const cell = (at) => at.map((v) => Math.floor(v / R))
  const grid = Map.groupBy(spots, (s) => cell(s.at).join())
  for (const s of spots) {
    const [a, b] = cell(s.at)
    s.by = [-1, 0, 1]
      .flatMap((i) => [-1, 0, 1].flatMap((j) => grid.get(`${a + i},${b + j}`) ?? []))
      .filter((o) => Math.hypot(o.at[0] - s.at[0], o.at[1] - s.at[1]) <= R)
  }
  for (const s of [...spots].sort((a, b) => b.by.length - a.by.length)) {
    if (s.of) continue
    const l = s.by.filter((o) => !o.of)
    const of = { at: [0, 1].map((i) => l.reduce((n, o) => n + o.at[i], 0) / l.length), y: [...new Set(l.flatMap((o) => o.y))].sort() }
    for (const o of l) o.of = of
    wets.push(of)
  }
}
console.log({
  flood: [...flood.values()].flat().length,
  fault: fault.length,
  slide: slide.length,
  been: been.length,
  sink: sink.length,
  spots: rows.length,
  處: wets.length,
  兩年以上: wets.filter((s) => s.y.length > 1).length
})

const towns = json('towns.json').towns
const rings = (s) =>
  s
    .split('M')
    .slice(1)
    .map((s) => {
      let [x, y] = [0, 0]
      return s
        .replace(/z/g, '')
        .split('l')
        .map((p, i) => {
          const [a, b] = p.split(',').map(Number)
          ;[x, y] = i ? [x + a, y + b] : [a, b]
          return [x, y]
        })
    })
const sunk = {}
for (const [c, l] of Map.groupBy(sink, (l) => n(l.c))) {
  if (!l.some((p) => p.v <= -1)) {
    console.log(c, '一年都不到 1 公分')
    continue
  }
  const b = bands(
    l.map((p) => ({ v: p.v, l: p.rings[0] })),
    towns.filter((t) => t.c === c).flatMap((t) => rings(t.d))
  )
  sunk[c] = { ...b, rings: b.rings.map((l) => l.map((r) => ({ rings: [r], box: boxOf(r) }))) }
  console.log(c, l[0].y, `線的兩邊對得上 ${b.good} ／ ${b.seen}`)
}
const count = { flood: 0, wet: 0, fault: 0, slide: 0, sink: 0 }
const hit = { flood: 0, been: 0, fault: 0, slide: 0 }
let most = [0, '']
let total = 0
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT)
for (const f of readdirSync(DIR).filter((f) => f.includes('-'))) {
  const d = JSON.parse(readFileSync(new URL(f, DIR), 'utf8'))
  const t = towns[d.i]
  const [x1, y1, x2, y2] = d.box
  const more = Math.max(x2 - x1, y2 - y1) * 0.8
  const view = [x1 - more, y1 - more, x2 + more, y2 + more]
  const at = [Math.floor(x1), Math.floor(y1)]
  const ring = rings(d.ring)
  const here = (l) => l.some(([x, y]) => within(ring, x, y))
  const seen = (l) => l.filter((p) => meets(p.box, d.box))
  const layers = {
    flood: seen(flood.get(t.c + t.t) ?? []),
    fault: seen(fault).filter((p) => here(p.rings[0]) || d.list.some((g) => within(p.rings, g.x, g.z))),
    slide: seen(slide).filter((p) => here(p.rings[0])),
    been: seen(been).filter((p) => here(p.rings[0]) || ring.flat().some((q) => within(p.rings, ...q)))
  }
  // 社區是一個點，圖的邊界差個幾十公尺：在裡面、旁邊 50 公尺內有、都沒有，分三種
  const round = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos((i * Math.PI) / 4) / 2, Math.sin((i * Math.PI) / 4) / 2])
  for (const g of d.list) {
    delete g.f
    delete g.q
    delete g.l
    delete g.w
    delete g.s2
    delete g.e
    const b = [g.x - 0.5, g.z - 0.5, g.x + 0.5, g.z + 0.5]
    const find = (l, get) => {
      const c = l.filter((p) => meets(p.box, b))
      const v = c.filter((p) => within(p.rings, g.x, g.z))
      return v.length ? get(v) : c.some((p) => round.some(([u, w]) => within(p.rings, g.x + u, g.z + w))) ? -1 : 0
    }
    const deep = find(layers.flood, (v) => Math.max(...v.map((p) => p.deep)))
    const q = find(layers.fault, (v) => v[0].name)
    const l = find(layers.slide, () => 1)
    const e = find(layers.been, (v) => [Math.max(...v.map((p) => p.deep)), ...new Set(v.map((p) => p.y).sort())])
    if (deep) g.f = deep
    if (q) g.q = q
    if (l) g.l = l
    if (e) g.e = e
    const wet = spots.reduce((a, s) => {
      const m = Math.hypot(s.at[0] - g.x, s.at[1] - g.z)
      return m <= 3 && (!a || m < a[0]) ? [m, s.of.y] : a
    }, null)
    if (wet) g.w = [Math.round(wet[0] * 10) * 10, ...wet[1]]
    const low = sunk[t.c]?.at(g.x, g.z)
    if (low) g.s2 = low
    hit.flood += deep > 0
    hit.fault += typeof q === 'string'
    hit.slide += l > 0
    hit.been += !!e && e !== -1
  }
  const out = { at }
  const near = wets.filter(({ at: [x, y] }) => x > view[0] && x < view[2] && y > view[1] && y < view[3])
  if (layers.flood.length)
    out.flood = DEEP.map((_, i) =>
      shape(
        layers.flood.filter((p) => p.deep === i + 1),
        at,
        0.04
      )
    )
  d.wet = near.filter(({ at: [x, y] }) => within(ring, x, y)).length
  if (d.wet || layers.been.length) out.wet = near.map(({ at: [x, y], y: l }) => [Math.round((x - at[0]) * 100), Math.round((y - at[1]) * 100), ...l])
  // 淹過的範圍：一塊一條，新的在上面；字寫在離邊最遠的地方。asks：這個縣市有沒有調查過
  if (layers.been.length)
    out.been = layers.been
      .sort((a, b) => a.y - b.y)
      .map((p) => [
        path(dp(p.rings[0], 0.04), at, true) +
          p.rings
            .slice(1)
            .map((r) => dp(r, 0.04))
            .filter((r) => r.length > 3)
            .map((r) => path(r, at, true))
            .join(''),
        p.y,
        ...heart(p, ring, at)
      ])
  if (asked.has(t.c)) d.asks = 1
  else delete d.asks
  if (layers.fault.length) out.fault = [...Map.groupBy(layers.fault, (p) => p.name)].map(([name, l]) => [name, shape(l, at, 0.04)])
  if (layers.slide.length) out.slide = shape(layers.slide, at, 0.08)
  {
    const b = sunk[t.c]
    let any = false
    if (b?.rings[0].length)
      for (let x = d.box[0]; x < d.box[2] && !any; x += 0.5)
        for (let y = d.box[1]; y < d.box[3]; y += 0.5)
          if (b.at(x, y) && within(ring, x, y)) {
            any = true
            break
          }
    if (any)
      out.sink = b.rings.map((l) =>
        seen(l)
          .map((p) => path(p.rings[0], at, true))
          .join('')
      )
  }
  d.risk = Object.keys(count).filter((k) => out[k])
  for (const k of d.risk) count[k]++
  writeFileSync(new URL(f, DIR), JSON.stringify(d))
  if (!d.risk.length) continue
  const s = JSON.stringify(out)
  total += s.length
  writeFileSync(new URL(f, OUT), s)
  if (s.length > most[0]) most = [s.length, t.t]
}
console.log('有這一層的區', count, '在範圍裡的社區', hit, `共 ${(total / 1e6).toFixed(1)} MB，最大 ${most[1]} ${(most[0] / 1e6).toFixed(2)} MB`)
