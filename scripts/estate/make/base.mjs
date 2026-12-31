// 還沒讀進來的那幾區也要看得到路：把每一區檔裡的街道、河、公園合起來，照 10 公里一格切。build.mjs 出檔時算，一格一個檔；拉遠了只看得出大路，全台一個檔
import { file } from '../files.mjs'
import { readFileSync, readdirSync } from 'node:fs'
const TILE = 100
const r2 = (v) => Math.round(v * 100) / 100
const OUT = 10 // OUT：每一區的檔往外多帶 1 公里（make-blocks.mjs 的 wide）
const split = (s) => s.match(/M[^M]+/g) ?? []
const points = (s) => {
  const v = s.match(/-?[\d.]+/g).map(Number)
  const p = [[v[0], v[1]]]
  for (let i = 2; i < v.length; i += 2) p.push([p.at(-1)[0] + v[i], p.at(-1)[1] + v[i + 1]])
  return p
}
const path = (p, z = '', r = r2) => {
  let [x, y] = p[0].map(r)
  let s = `M${x},${y}`
  for (const q of p.slice(1)) {
    const [a, b] = q.map(r)
    if (a === x && b === y) continue
    s += `l${r2(a - x)},${r2(b - y)}`
    x = a
    y = b
  }
  return s + z
}
const thin = (p, e) => {
  if (p.length < 3) return p
  const [a, b] = [p[0], p.at(-1)]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  let m = 0
  let at = 0
  for (let i = 1; i < p.length - 1; i++) {
    const d =
      L < 1e-6 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L
    if (d > m) {
      m = d
      at = i
    }
  }
  return m > e ? [...thin(p.slice(0, at + 1), e).slice(0, -1), ...thin(p.slice(at), e)] : [a, b]
}
const area = (p) =>
  Math.abs(
    p.reduce((s, [x, y], i) => {
      const [a, b] = p[(i + 1) % p.length]
      return s + x * b - a * y
    }, 0)
  ) / 2
const cut = (p, [x1, y1, x2, y2]) =>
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

export function baseMap() {
  const dir = file('blocks/')
  const tiles = new Map()
  const tile = (i, j) =>
    tiles.get(`${i}-${j}`) ?? tiles.set(`${i}-${j}`, { big: '', mid: '', small: '', rail: '', water: '', park: '', from: [] }).get(`${i}-${j}`)
  const seen = new Set()
  const far = { big: '', water: '' }
  const main = []
  const over = ([a, b, c, d], put) => {
    for (let i = Math.floor(a / TILE); i <= Math.floor(c / TILE); i++)
      for (let j = Math.floor(b / TILE); j <= Math.floor(d / TILE); j++)
        if (i >= 0 && j >= 0) put(tile(i, j), [i * TILE, j * TILE, i * TILE + TILE, j * TILE + TILE])
  }
  const all = readdirSync(dir)
    .filter((f) => !/^(index|rest)\./.test(f))
    .map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')))
  for (const d of all) {
    const wide = [d.box[0] - OUT, d.box[1] - OUT, d.box[2] + OUT, d.box[3] + OUT]
    over(wide, (t, b) => t.from.push([d, wide, b]))
    for (const [k, l] of [...Object.entries(d.road), ['rail', d.rail]])
      for (const s of split(l)) {
        // 同一條路好幾區都有，字串一樣的只留一份
        if (seen.has(s)) continue
        seen.add(s)
        const p = points(s)
        const x = p.map((q) => q[0])
        const y = p.map((q) => q[1])
        over([Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)], (t) => {
          t[k] += s
        })
        if (k === 'big') main.push(p)
      }
  }
  // 大路在圖資裡是一小段一小段的，頭尾相接的先接成一條再簡化，全台那個檔才小
  const id = (q) => q.map(r2).join()
  const starts = new Map()
  for (const p of main) (starts.get(id(p[0])) ?? starts.set(id(p[0]), []).get(id(p[0]))).push(p)
  const ends = new Set(main.map((p) => id(p.at(-1))))
  const used = new Set()
  const one = (v) => Math.round(v * 10) / 10
  for (const first of [...main.filter((p) => !ends.has(id(p[0]))), ...main]) {
    if (used.has(first)) continue
    const l = [...first]
    used.add(first)
    for (let n; (n = starts.get(id(l.at(-1)))?.find((p) => !used.has(p)));) {
      used.add(n)
      l.push(...n.slice(1))
    }
    far.big += path(thin(l, 0.3), '', one)
  }
  // 河和公園每一區都切過，切的範圍不一樣：一格挑幾區就蓋得滿，不要全部疊上去
  for (const [key, t] of tiles) {
    const left = new Set(Array.from({ length: 100 }, (_, i) => i))
    const [i, j] = key.split('-').map(Number)
    const holds = ([, w]) =>
      [...left].filter((n) => {
        const x = i * TILE + (n % 10) * 10 + 5
        const y = j * TILE + Math.floor(n / 10) * 10 + 5
        return x > w[0] && x < w[2] && y > w[1] && y < w[3]
      })
    while (left.size && t.from.length) {
      const best = t.from.reduce((a, b) => (holds(b).length > holds(a).length ? b : a))
      const got = holds(best)
      if (!got.length) break
      for (const n of got) left.delete(n)
      const [d, w, b] = best
      const box = [Math.max(w[0], b[0]), Math.max(w[1], b[1]), Math.min(w[2], b[2]), Math.min(w[3], b[3])]
      for (const k of ['water', 'park'])
        for (const s of split(d[k])) {
          const p = cut(points(s), box)
          if (p.length > 2) {
            t[k] += path(p, 'z')
            if (k === 'water' && area(p) > 2) {
              const q = thin(p, 0.25)
              if (q.length > 3) far.water += path(q, 'z', one)
            }
          }
        }
    }
    delete t.from
    if (!Object.values(t).some(Boolean)) tiles.delete(key)
  }
  return { tiles, far }
}
