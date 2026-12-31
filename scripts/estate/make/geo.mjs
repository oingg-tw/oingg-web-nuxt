// 做資料的程式共用的：投影、四捨五入、點線面
// 投影：一單位 100 公尺，往東、往南是正的。改了這裡，make-rail.py、make-walk.py、osm-extract.py 也要跟著改
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
export const X = (lon) => (lon - 119.3) * K * COS
export const Y = (lat) => (25.4 - lat) * K
export const r1 = (v) => Math.round(v * 10) / 10
export const r2 = (v) => Math.round(v * 100) / 100
export const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const boxOf = (l) =>
  l.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9])
export const meets = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
// 點在不在一圈裡面
export const inRing = (r, x, y) => {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i]
    const [p, q] = r[j]
    if (b > y !== q > y && x < ((p - a) * (y - b)) / (q - b) + a) c = !c
  }
  return c
}
// 地圖檔裡的 SVG 路徑（M、L、l、z）→ 一圈一圈的點
export const ringsOf = (d) => {
  const rings = []
  let x = 0
  let y = 0
  for (const [, c, a] of d.matchAll(/([MLlz])([^MLlz]*)/g)) {
    const v = (a.match(/-?[\d.]+/g) ?? []).map(Number)
    if (c === 'M') rings.push([])
    for (let i = 0; i < v.length; i += 2) {
      if (c === 'l') {
        x += v[i]
        y += v[i + 1]
      } else {
        x = v[i]
        y = v[i + 1]
      }
      rings.at(-1).push([x, y])
    }
  }
  return rings
}
// 一圈的面積
export const area = (p) =>
  Math.abs(
    p.reduce((s, [x, y], i) => {
      const [a, b] = p[(i + 1) % p.length]
      return s + x * b - a * y
    }, 0)
  ) / 2
// 切到一個長方形的範圍裡，大河、水庫不要整條帶著
export const cut = (p, [x1, y1, x2, y2]) =>
  [
    [0, x1, 1],
    [0, x2, -1],
    [1, y1, 1],
    [1, y2, -1]
  ].reduce(
    (l, [i, v, s]) =>
      l.flatMap((q, j) => {
        const o = l.at(j - 1)
        const a = (q[i] - v) * s >= 0
        const b = (o[i] - v) * s >= 0
        const f = (v - o[i]) / (q[i] - o[i])
        const c = () => {
          const r = [o[0] + (q[0] - o[0]) * f, o[1] + (q[1] - o[1]) * f]
          r[i] = v
          return r
        }
        return a ? (b ? [q] : [c(), q]) : b ? [c()] : []
      }),
    p
  )
// 線條簡化（Douglas-Peucker），容許差 e
export const simplify = (p, e) => {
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
  return m > e ? [...simplify(p.slice(0, at + 1), e).slice(0, -1), ...simplify(p.slice(at), e)] : [a, b]
}
// 一圈 [x, y, x, y…] 離一點多遠（平方），量到最近的那一邊；在裡面是 0
export function edge(l, x, y) {
  let m = Infinity
  let c = false
  for (let i = 0; i < l.length; i += 2) {
    const j = (i + 2) % l.length
    const a = l[i]
    const b = l[i + 1]
    const u = l[j] - a
    const v = l[j + 1] - b
    const t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)))
    m = Math.min(m, (a + t * u - x) ** 2 + (b + t * v - y) ** 2)
    if (b > y !== l[j + 1] > y && x < (u * (y - b)) / v + a) c = !c
  }
  return c ? 0 : m
}
// 畫圖用的線，單位是公尺、相對那一區的左上角，都是整數，檔案才小
export const path = (l, [ox, oy], close) => {
  const q = l.map(([x, y]) => [Math.round((x - ox) * 100), Math.round((y - oy) * 100)])
  let s = `M${q[0]}`
  for (let i = 1; i < q.length - (close ? 1 : 0); i++) {
    const u = q[i][0] - q[i - 1][0]
    const v = q[i][1] - q[i - 1][1]
    if (u || v) s += `l${u},${v}`
  }
  return s + (close ? 'z' : '')
}
// 一串點 → [第一點, 差, 差…]，公尺，都是整數
export const metres = (l) => {
  const o = l.map((p) => p.map((v) => Math.round(v * 100)))
  return o.flatMap((p, i) => (i ? [p[0] - o[i - 1][0], p[1] - o[i - 1][1]] : p))
}
