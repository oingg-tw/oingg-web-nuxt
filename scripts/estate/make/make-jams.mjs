// 國道常塞的路段，跑一次：node scripts/estate/make/make-jams.mjs <資料夾> 產生 data/freeway.json。換一個月的檔也是跑這個
// 資料夾要有 freeway-congestion.geojson（路段的線，順著開車的方向）、freeway-congestion-periods.csv（星期幾、幾點到幾點），政府資料後台整理的高速公路局「國道易壅塞路段」，是那個月的預測
// 產出 month 哪個月；list 一段一筆 { r 國道幾號, h 高架, w 往哪邊, a 從, b 到, q 出口回堵, m 只知道是哪個出口、不知道塞多長（畫一個圈）, t { am 平日上午, pm 平日下午, sat 週六, sun 週日：幾點到幾點 }, d 線，公尺 [x,z, 差, 差…] }；
// towns 是一公里內有路段的鄉鎮市區 { 代碼: 哪幾個時段有（1 平日上午、2 平日下午、4 週六、8 週日加起來）}，build.mjs 寫進 towns.json
import { file, json } from '../files.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const IN = process.argv[2]
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const X = (lon) => (lon - 119.3) * K * COS
const Y = (lat) => (25.4 - lat) * K
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const WAY = { southbound: '南下', northbound: '北上', eastbound: '往東', westbound: '往西' }
const SLOTS = ['am', 'pm', 'sat', 'sun']
const NEAR = 10
const hour = (t) => t.slice(0, 5).replace(/^0/, '')
const name = (s) =>
  s
    ?.replace(/A\.B$/, '')
    .replace(/^(.+隧道)內.*處$/, '$1')
    .replace(/^(\d+)k$/, '$1 公里處') || ''
const rows = readFileSync(join(IN, 'freeway-congestion-periods.csv'), 'utf8')
  .replace(/^\uFEFF/, '')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((l) => l.split(','))
const months = new Set(rows.map((r) => r[1].slice(0, 7)))
if (months.size !== 1) throw new Error('不只一個月：' + [...months])
// 平日中午以前開始的算上午
const when = {}
for (const [id, , , , , , , day, from, to] of rows) {
  const s = day === 'weekday' ? (from < '12' ? 'am' : 'pm') : { saturday: 'sat', sunday: 'sun' }[day]
  if (!s) throw new Error('沒看過 ' + day)
  ;((when[id] ??= {})[s] ??= []).push([from, to])
}
const dp = (p, e) => {
  if (p.length < 3) return p
  let m = 0
  let at = 0
  const [a, b] = [p[0], p.at(-1)]
  const L = far(a, b)
  for (let i = 1; i < p.length - 1; i++) {
    const d = L < 1e-6 ? far(p[i], a) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L
    if (d > m) {
      m = d
      at = i
    }
  }
  return m > e ? [...dp(p.slice(0, at + 1), e).slice(0, -1), ...dp(p.slice(at), e)] : [a, b]
}
// 來源把好幾條線接成一條，接的地方有的會倒退一小段再往前（最長 170 公尺），倒退的點拿掉，方向才不會反過來
const onward = (l) => {
  const o = []
  for (const p of l) {
    const [a, b] = o.slice(-2)
    if (o.length && far(p, o.at(-1)) < 0.005) continue
    if (o.length > 1 && (b[0] - a[0]) * (p[0] - b[0]) + (b[1] - a[1]) * (p[1] - b[1]) < 0) continue
    o.push(p)
  }
  return o
}
const long = (l) => l.reduce((s, p, i) => (i ? s + far(p, l[i - 1]) : 0), 0)
const metres = (l) => {
  const o = l.map((p) => p.map((v) => Math.round(v * 100)))
  return o.flatMap((p, i) => (i ? [p[0] - o[i - 1][0], p[1] - o[i - 1][1]] : p))
}
const lines = []
const list = JSON.parse(readFileSync(join(IN, 'freeway-congestion.geojson'), 'utf8')).features.map(({ properties: p, geometry: g }) => {
  if (g.coordinates.length !== 1) throw new Error(p.shape_name + ' 不只一條線')
  if (!when[p.shape_id]) throw new Error(p.shape_name + ' 沒有時段')
  if (!WAY[p.travel_direction]) throw new Error(p.travel_direction)
  const l = onward(g.coordinates[0].map(([a, b]) => [X(a), Y(b)]))
  const d = dp(l, 0.05)
  const t = Object.fromEntries(
    SLOTS.filter((s) => when[p.shape_id][s]).map((s) => [
      s,
      when[p.shape_id][s]
        .sort()
        .map(([a, b]) => `${hour(a)}～${hour(b)}`)
        .join('、')
    ])
  )
  if (Math.abs(long(l) - long(d)) > long(l) * 0.01) throw new Error(p.shape_name + ' 簡化掉太多')
  if (far(l.at(-1), g.coordinates[0].slice(-1).map(([a, b]) => [X(a), Y(b)])[0]) > 0.5) throw new Error(p.shape_name + ' 終點不見了')
  lines.push(l)
  return {
    r: +p.road_name.match(/\d+/)[0],
    ...(p.road_name.includes('高架') && { h: 1 }),
    w: WAY[p.travel_direction],
    a: name(p.section_start_name),
    b: name(p.section_end_name),
    ...(p.is_exit_queue && { q: 1 }),
    ...(p.is_one_km_marker && { m: 1 }),
    t,
    d: metres(d)
  }
})
if (list.length !== Object.keys(when).length) throw new Error('有時段沒有線')
// 離一個鄉鎮市區一公里內：有一點在裡面，或離它的界線不到一公里
const towns = {}
for (const { code, t, c, d } of json('towns.json').towns) {
  const rings = []
  let x = 0
  let y = 0
  for (const [, k, s] of d.matchAll(/([MlLz])([^MlLz]*)/g)) {
    if (k === 'z') continue
    const [a, b] = s.split(',').map(Number)
    if (k === 'l') {
      x += a
      y += b
    } else {
      x = a
      y = b
    }
    if (k === 'M') rings.push([])
    rings.at(-1).push([x, y])
  }
  const edges = rings.flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]]))
  const into = ([x, y]) =>
    edges.reduce((n, [a, b]) => (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) ? !n : n), false)
  const by = ([x, y], [a, b]) => {
    const u = b[0] - a[0]
    const v = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1)))
    return Math.hypot(x - a[0] - t * u, y - a[1] - t * v)
  }
  const xs = rings.flat().map((p) => p[0])
  const ys = rings.flat().map((p) => p[1])
  const box = [Math.min(...xs) - NEAR, Math.min(...ys) - NEAR, Math.max(...xs) + NEAR, Math.max(...ys) + NEAR]
  const mask = list.reduce(
    (m, o, i) =>
      lines[i].some((p) => p[0] > box[0] && p[1] > box[1] && p[0] < box[2] && p[1] < box[3] && (into(p) || edges.some((e) => by(p, e) <= NEAR)))
        ? m | SLOTS.reduce((s, k, j) => (o.t[k] ? s | (1 << j) : s), 0)
        : m,
    0
  )
  if (mask) towns[code] = mask
  if (/內湖|頭城|五股/.test(t)) console.log(c + t, mask)
}
const text = JSON.stringify({ month: [...months][0], list, towns })
writeFileSync(file('freeway.json'), text)
console.log(
  `${[...months][0]}：${list.length} 段（${list.filter((o) => o.m).length} 個出口），${rows.length} 個時段，${lines.reduce((n, l) => n + l.length, 0)} → ${list.reduce((n, o) => n + o.d.length / 2, 0)} 點，${Object.keys(towns).length} 區看得到，${(text.length / 1024).toFixed(0)} KB`
)
