// 選社區的四種災害圖：每一區一個檔 risk/<縣市>-<鄉鎮>.json（打開圖層才讀），每個社區在不在範圍裡寫回 blocks/ 的 f 淹水模擬、q 斷層、l 山崩、w 最近的淹水紀錄 [離幾公尺, 哪一年]
// 用法：node estate/data/make-risk.mjs <原始檔資料夾>。換過社區（make-blocks.mjs）要重跑。資料夾裡有政府資料後台匯出的五份，限制都寫在它附的 gov-hazard-readme.md：
//   flood-potential.geojson 淹水潛勢（一天下 500 毫米的模擬，分五級深度）、flood-spots.csv 2021～2025 年的淹水紀錄、
//   active-fault-zone.geojson 活動斷層地質敏感區、landslide-zone.geojson 山崩與地滑地質敏感區、subsidence-rate.geojson 地層下陷等值線
// 只標在不在，不做成條件：淹水潛勢資料依規定只供防救災使用（水災潛勢資料公開辦法第 8 條），不能拿來替房子打分數
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FLOOD_SIM } from '../src/ways.js'
const IN = process.argv[2], DIR = new URL('blocks/', import.meta.url), OUT = new URL('risk/', import.meta.url), read = f => readFileSync(join(IN, f), 'utf8').replace(/^\uFEFF/, '')
const K = 1113.2, COS = Math.cos(23.8 * Math.PI / 180), P = ([lon, lat]) => [(lon - 119.3) * K * COS, (25.4 - lat) * K] // 跟 make-blocks.mjs 同一個投影，一單位 100 公尺
const n = s => s.replaceAll('臺', '台')
const boxOf = l => l.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]), meets = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < (p - a) * (y - b) / (q - b) + a) c = !c } return c }
const within = (rings, x, y) => rings.reduce((c, r) => c !== inRing(r, x, y), false)
const dp = (p, e) => { if (p.length < 3) return p; let m = 0, at = 0; const [a, b] = [p[0], p.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let i = 1; i < p.length - 1; i++) { const d = L < 1e-6 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L; if (d > m) { m = d; at = i } } return m > e ? [...dp(p.slice(0, at + 1), e).slice(0, -1), ...dp(p.slice(at), e)] : [a, b] }
// 畫圖用的線，單位是公尺、相對那一區的左上角，都是整數，檔案才小
const path = (l, [ox, oy], close) => { const q = l.map(([x, y]) => [Math.round((x - ox) * 100), Math.round((y - oy) * 100)]); let s = `M${q[0]}`; for (let i = 1; i < q.length - (close ? 1 : 0); i++) { const u = q[i][0] - q[i - 1][0], v = q[i][1] - q[i - 1][1]; if (u || v) s += `l${u},${v}` } return s + (close ? 'z' : '') }
const shape = (polys, at, e) => polys.flatMap(p => p.rings.map(r => dp(r, e)).filter(r => r.length > 3).map(r => path(r, at, true))).join('')

const load = (f, more) => JSON.parse(read(f)).features.flatMap(({ geometry: g, properties: p }) => (g.type.startsWith('Multi') ? g.coordinates : [g.coordinates]).map(c => { const rings = (g.type.endsWith('Polygon') ? c : [c]).map(r => r.map(P)); return { ...more(p), rings, box: boxOf(rings[0]) } }))
const DEEP = [.3, .5, 1, 2, 3]
const flood = Map.groupBy(!FLOOD_SIM ? [] : load('flood-potential.geojson', p => ({ at: n(p.county_name + p.township_name), deep: DEEP.indexOf(p.min_depth_m) + 1 })), p => p.at)
const fault = load('active-fault-zone.geojson', p => ({ name: p.shape_name })), slide = load('landslide-zone.geojson', () => ({}))
let sink = load('subsidence-rate.geojson', p => ({ c: p.county_name, v: p.elevation_change_cm, y: p.end_year }))
// 每個縣市只要最近量的那一次；桃園量到 2010、新北 2006，太舊了不畫。只畫下陷的線，沒變和抬升的不畫
{ const last = {}; for (const l of sink) last[l.c] = Math.max(last[l.c] ?? 0, l.y); sink = sink.filter(l => l.y === last[l.c] && l.y >= 2020 && l.v < 0) }
const [head, ...rows] = read('flood-spots.csv').trim().split(/\r?\n/).map(l => l.split(',')), col = k => head.indexOf(k)
const spots = rows.filter(r => r[col('longitude')]).map(r => [...P([+r[col('longitude')], +r[col('latitude')]]), +r[col('event_year')]])
console.log({ flood: [...flood.values()].flat().length, fault: fault.length, slide: slide.length, sink: sink.length, spots: spots.length })

const towns = JSON.parse(readFileSync(new URL('towns.json', import.meta.url), 'utf8')).towns, count = { flood: 0, wet: 0, fault: 0, slide: 0, sink: 0 }, hit = { flood: 0, fault: 0, slide: 0 }; let most = [0, ''], total = 0
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT)
for (const f of readdirSync(DIR).filter(f => f !== 'index.json')) {
  const d = JSON.parse(readFileSync(new URL(f, DIR), 'utf8')), t = towns[d.i], [x1, y1, x2, y2] = d.box, more = Math.max(x2 - x1, y2 - y1) * .8, view = [x1 - more, y1 - more, x2 + more, y2 + more], at = [Math.floor(x1), Math.floor(y1)]
  const ring = d.ring.split('M').slice(1).map(s => { let [x, y] = [0, 0]; return s.replace(/z/g, '').split('l').map((p, i) => { const [a, b] = p.split(',').map(Number); [x, y] = i ? [x + a, y + b] : [a, b]; return [x, y] }) }), here = l => l.some(([x, y]) => within(ring, x, y))
  const seen = l => l.filter(p => meets(p.box, view)), layers = { flood: seen(flood.get(t.c + t.t) ?? []), fault: seen(fault).filter(p => here(p.rings[0]) || d.list.some(g => within(p.rings, g.x, g.z))), slide: seen(slide).filter(p => here(p.rings[0])) }
  // 社區是一個點，圖的邊界差個幾十公尺：在裡面、旁邊 50 公尺內有、都沒有，分三種
  const round = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * Math.PI / 4) / 2, Math.sin(i * Math.PI / 4) / 2])
  for (const g of d.list) {
    delete g.f; delete g.q; delete g.l; delete g.w; const b = [g.x - .5, g.z - .5, g.x + .5, g.z + .5], find = (l, get) => { const c = l.filter(p => meets(p.box, b)), v = c.filter(p => within(p.rings, g.x, g.z)); return v.length ? get(v) : c.some(p => round.some(([u, w]) => within(p.rings, g.x + u, g.z + w))) ? -1 : 0 }
    const deep = find(layers.flood, v => Math.max(...v.map(p => p.deep))), q = find(layers.fault, v => v[0].name), l = find(layers.slide, () => 1)
    if (deep) g.f = deep; if (q) g.q = q; if (l) g.l = l
    const wet = spots.reduce((a, s) => { const m = Math.hypot(s[0] - g.x, s[1] - g.z); return m <= 3 && (!a || m < a[0]) ? [m, s[2]] : a }, null); if (wet) g.w = [Math.round(wet[0] * 10) * 10, wet[1]]
    hit.flood += deep > 0; hit.fault += typeof q === 'string'; hit.slide += l > 0
  }
  const out = { at }, near = spots.filter(([x, y]) => x > view[0] && x < view[2] && y > view[1] && y < view[3])
  if (layers.flood.length) out.flood = DEEP.map((_, i) => shape(layers.flood.filter(p => p.deep === i + 1), at, .04))
  d.wet = near.filter(([x, y]) => within(ring, x, y)).length; if (d.wet) out.wet = near.map(([x, y]) => [Math.round((x - at[0]) * 100), Math.round((y - at[1]) * 100)])
  if (layers.fault.length) out.fault = [...Map.groupBy(layers.fault, p => p.name)].map(([name, l]) => [name, shape(l, at, .04)])
  if (layers.slide.length) out.slide = shape(layers.slide, at, .08)
  { const l = seen(sink).filter(p => here(p.rings[0])); if (l.length) { out.sink = l.map(p => { const line = p.rings[0].filter(([x, y]) => within(ring, x, y)), c = line.reduce((a, b) => Math.hypot(b[0] - (x1 + x2) / 2, b[1] - (y1 + y2) / 2) < Math.hypot(a[0] - (x1 + x2) / 2, a[1] - (y1 + y2) / 2) ? b : a); return [p.v, path(dp(p.rings[0], .08), at), Math.round((c[0] - at[0]) * 100), Math.round((c[1] - at[1]) * 100)] }); out.year = l[0].y } }
  d.risk = Object.keys(count).filter(k => out[k]); for (const k of d.risk) count[k]++
  writeFileSync(new URL(f, DIR), JSON.stringify(d)); if (!d.risk.length) continue
  const s = JSON.stringify(out); total += s.length; writeFileSync(new URL(f, OUT), s); if (s.length > most[0]) most = [s.length, t.t]
}
console.log('有這一層的區', count, '在範圍裡的社區', hit, `共 ${(total / 1e6).toFixed(1)} MB，最大 ${most[1]} ${(most[0] / 1e6).toFixed(2)} MB`)
