// 捷運、輕軌的路線，跑一次：node scripts/estate/make/make-lines.mjs <資料夾> 產生 data/metro.json
// 資料夾要有 gov-metro-lines.geojson（路線）、gov-metro-line-stations.csv（車站照順序），都是政府資料後台整理的：內政部國土測繪中心的線和站，顏色是交通部運輸資料流通服務平臺的
// 產出一條線一筆 { n 名稱, c [路線色, 淺色模式的邊, 深色模式的邊, 名牌上的字], d [[x,z, 差, 差…]…], at 可以掛名牌的地方 [x,z,…] }，一站一筆 [站名, x, z, 哪幾條線]；坐標一單位 100 公尺，d 和 at 是公尺
import { file } from '../files.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const IN = process.argv[2]
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const X = (lon) => (lon - 119.3) * K * COS
const Y = (lat) => (25.4 - lat) * K
const r2 = (v) => Math.round(v * 100) / 100
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const n = (s) => s.replaceAll('臺', '台')
const lines = new Map()
const key = (o) => o.operator + o.line_code
const NAME = { 臺中捷運G: '台中綠線', 高雄捷運R: '高雄紅線', 高雄捷運O: '高雄橘線', 高雄捷運C: '高雄輕軌' }
const OURS = { 高雄捷運R: '#E20B65', 高雄捷運O: '#FAA73F', 高雄捷運C: '#7CBD52' } // 高雄的三條，來源沒有給顏色
// 支線跟主線同一條：新北投、小碧潭
for (const { properties: p, geometry: g } of JSON.parse(readFileSync(join(IN, 'gov-metro-lines.geojson'), 'utf8')).features) {
  const k = key(p)
  const o = lines.get(k) ?? { n: NAME[k] ?? n(p.line_name), color: p.line_color ?? OURS[k], parts: [], stops: [], runs: new Map() }
  if (!o.color) throw new Error(k + ' 沒有顏色')
  lines.set(k, o)
  o.parts.push(...g.coordinates.map((l) => l.map(([a, b]) => [X(a), Y(b)])))
}
const stops = []
for (const r of readFileSync(join(IN, 'gov-metro-line-stations.csv'), 'utf8')
  .replace(/^\uFEFF/, '')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((l) => l.split(','))) {
  const o = lines.get(r[2] + r[1])
  const i = [...lines.values()].indexOf(o)
  const at = [X(+r[7]), Y(+r[8])]
  const name = n(r[6])
  if (!o) throw new Error(r.join())
  o.stops.push(at)
  if (o.runs.has(r[3])) o.runs.get(r[3]).push(at)
  else o.runs.set(r[3], [at])
  const same = stops.find((s) => s[0] === name && far([s[1], s[2]], at) < 0.8)
  if (same) {
    if (!same[3].includes(i)) same[3].push(i)
  } else stops.push([name, ...at.map(r2), [i]]) // 兩條線共用的一站，差不到 80 公尺的算同一站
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
// 線段上每 10 公尺一點
const walk = (l) => {
  const out = []
  for (let i = 1; i < l.length; i++) {
    const d = far(l[i - 1], l[i])
    const m = Math.max(1, Math.ceil(d / 0.1))
    for (let j = i > 1 ? 1 : 0; j <= m; j++)
      out.push([l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * j) / m, l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * j) / m])
  }
  return out
}
// 照車站的順序，一站走到下一站，走過的才畫：調度用的尾巴、並排的第二條軌道、換軌的岔線都不會留下來。每 10 公尺一點，靠在一起的（2 公尺內）算接著
function route({ n, parts, runs }) {
  const p = []
  const next = []
  const grid = new Map()
  const cell = (x, z) => Math.floor(x * 10) * 1e5 + Math.floor(z * 10)
  const link = (a, b) => {
    next[a].push(b)
    next[b].push(a)
  }
  for (const l of parts)
    walk(l).forEach((q, i) => {
      const me = p.push(q) - 1
      next.push([])
      if (i) link(me - 1, me)
      for (const u of [-0.1, 0, 0.1])
        for (const v of [-0.1, 0, 0.1]) for (const o of grid.get(cell(q[0] + u, q[1] + v)) ?? []) if (far(p[o], q) < 0.02) link(o, me)
      const k = cell(...q)
      if (grid.has(k)) grid.get(k).push(me)
      else grid.set(k, [me])
    })
  const close = (q) => p.reduce((m, v, i) => (far(v, q) < far(p[m], q) ? i : m), 0)
  return runs.map((run) => {
    const out = []
    for (let i = 1; i < run.length; i++) {
      const [a, z] = [close(run[i - 1]), close(run[i])]
      const from = new Map([[a, -1]])
      const line = [a]
      for (const v of line) {
        if (v === z) break
        for (const w of next[v])
          if (!from.has(w)) {
            from.set(w, v)
            line.push(w)
          }
      }
      if (!from.has(z)) throw new Error(`${n} 第 ${i} 站到下一站的線是斷的`)
      const leg = []
      for (let v = z; v !== -1; v = from.get(v)) leg.unshift(p[v])
      if (leg.length / 10 > far(p[a], p[z]) * 2 + 3) throw new Error(`${n} 第 ${i} 站到下一站繞太遠`)
      out.push(...(out.length ? leg.slice(1) : leg))
    }
    return out
  })
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const hex = (l) => '#' + l.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const mix = (h, to, t) => hex(rgb(h).map((v, i) => v + (rgb(to)[i] - v) * t))
const lum = (h) =>
  rgb(h)
    .map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
const edge = (c, land, to) => {
  for (let t = 0; t <= 1; t += 0.05) {
    const e = mix(c, to, t)
    if (ratio(e, land) >= 3) return e
  }
} // 黃的在淺色地圖上、藍的在深色地圖上都看不清楚，描一圈邊
const LAND = ['#fbfaf6', '#333333'] /* site.css 的 --land */
const metres = (l) => {
  const o = l.map((p) => p.map((v) => Math.round(v * 100)))
  return o.flatMap((p, i) => (i ? [p[0] - o[i - 1][0], p[1] - o[i - 1][1]] : p))
}
const out = [...lines.values()].map((o) => {
  const d = route({ ...o, runs: [...o.runs.values()] }).map((l) => dp(l, 0.025))
  const at = []
  for (const l of d)
    walk(l).forEach((p, i) => {
      if (i % 25 === 12 && o.stops.every((s) => far(s, p) > 1.5) && at.every((q) => far(p, q) > 1.5)) at.push(p)
    })
  return {
    n: o.n,
    c: [
      o.color.toLowerCase(),
      edge(o.color, LAND[0], '#000000'),
      edge(o.color, LAND[1], '#ffffff'),
      ratio(o.color, '#ffffff') >= 4.5 ? '#ffffff' : '#1b1b1b'
    ],
    d: d.map(metres),
    at: at.flatMap((p) => p.map((v) => Math.round(v * 100)))
  }
})
for (const [i, o] of out.entries()) {
  const src = [...lines.values()][i]
  const long = (l) => l.reduce((s, p, j) => (j ? s + far(p, l[j - 1]) : 0), 0)
  let raw = 0
  for (const l of src.parts) raw += long(l)
  let kept = 0
  for (const l of o.d) {
    for (let j = 2; j < l.length; j += 2) kept += Math.hypot(l[j], l[j + 1])
  }
  console.log(
    o.n,
    ...o.c,
    `${src.parts.length} 段變成 ${o.d.length} 條，${(raw / 10).toFixed(1)} → ${(kept / 1000).toFixed(1)} 公里，${src.stops.length} 站，名牌 ${o.at.length / 2} 處`
  )
}
const text = JSON.stringify({ lines: out, stops })
writeFileSync(file('metro.json'), text)
console.log(`${stops.length} 站，${(text.length / 1024).toFixed(0)} KB`)
