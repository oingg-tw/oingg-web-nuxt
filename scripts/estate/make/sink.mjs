// 地層下陷的來源是等值線（線上的地方一年高度變幾公分，負的是下陷），要自己想線的哪一邊比較嚴重。這裡把線切出來的每一塊算出「一年下陷幾公分以上」，塗得出來
// bands(線 [{ v, l: [[x, y], …] }], 陸地的外框 [[[x, y], …], …]) → { rings: [1 公分以上, 2 公分以上, 3 公分以上] 的外框, at(x, y): 0～3 }。一單位 100 公尺
const Z = 0.5 // 一格 50 公尺
export const dp = (p, e) => {
  if (p.length < 3) return p
  let m = 0
  let at = 0
  const [a, b] = [p[0], p.at(-1)]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  for (let i = 1; i < p.length - 1; i++) {
    const d =
      L < 1e-6 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L
    if (d > m) {
      m = d
      at = i
    }
  }
  return m > e ? [...dp(p.slice(0, at + 1), e).slice(0, -1), ...dp(p.slice(at), e)] : [a, b]
}
const add = (m, k, n = 1) => m.set(k, (m.get(k) ?? 0) + n)

export function bands(lines, land) {
  const all = land.flat()
  const lo = [0, 1].map((i) => all.reduce((a, p) => Math.min(a, p[i]), 1e9) - 2)
  const hi = [0, 1].map((i) => all.reduce((a, p) => Math.max(a, p[i]), -1e9) + 2)
  const [x0, y0] = lo
  const W = Math.ceil((hi[0] - x0) / Z)
  const H = Math.ceil((hi[1] - y0) / Z)
  // 陸地：鄉鎮市區一個一個塗
  const soil = new Uint8Array(W * H)
  for (const r of land)
    for (let w = 0; w < H; w++) {
      const y = y0 + (w + 0.5) * Z
      const xs = []
      for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
        const [a, b] = r[i]
        const [p, q] = r[k]
        if (b > y !== q > y) xs.push(((p - a) * (y - b)) / (q - b) + a)
      }
      xs.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2)
        soil.fill(1, w * W + Math.max(0, Math.floor((xs[i] - x0) / Z)), w * W + Math.min(W, Math.floor((xs[i + 1] - x0) / Z) + 1))
    }
  // 線當牆。沒有接起來的線頭（量到海邊、縣界就停了），接到最近的陸地外面
  const wall = new Float32Array(W * H).fill(NaN)
  const build = ([a, b], [p, q], v) => {
    const m = Math.ceil((Math.hypot(p - a, q - b) / Z) * 3) || 1
    for (let i = 0; i <= m; i++) {
      const u = Math.floor((a + ((p - a) * i) / m - x0) / Z)
      const w = Math.floor((b + ((q - b) * i) / m - y0) / Z)
      if (u >= 0 && w >= 0 && u < W && w < H) wall[w * W + u] = v
    }
  }
  const out = ([x, y]) => {
    const u = Math.floor((x - x0) / Z)
    const w = Math.floor((y - y0) / Z)
    let best = null
    let near = 80 ** 2
    for (let b = Math.max(0, w - 80); b <= Math.min(H - 1, w + 80); b++)
      for (let a = Math.max(0, u - 80); a <= Math.min(W - 1, u + 80); a++) {
        const d = (a - u) ** 2 + (b - w) ** 2
        if (d < near && !soil[b * W + a]) {
          near = d
          best = [x0 + (a + 0.5) * Z, y0 + (b + 0.5) * Z]
        }
      }
    return best
  } // 4 公里內
  for (const { v, l } of lines) {
    for (let i = 1; i < l.length; i++) build(l[i - 1], l[i], v)
    const [s, e] = [l[0], l.at(-1)]
    if (Math.hypot(s[0] - e[0], s[1] - e[1]) > 0.3)
      for (const p of [s, e]) {
        const to = out(p)
        if (to) build(p, to, v)
      }
  }
  // 牆把陸地切成一塊一塊，記每一塊碰到哪些數字；碰到兩種的，就在兩個數字之間
  const id = new Int32Array(W * H).fill(-1)
  const part = []
  for (let s = 0; s < W * H; s++) {
    if (!soil[s] || id[s] >= 0 || wall[s] === wall[s]) continue
    const q = [s]
    const t = { n: 0, by: new Map(), next: new Map() }
    id[s] = part.length
    while (q.length) {
      const i = q.pop()
      t.n++
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (j < 0 || j >= W * H) continue
        if (wall[j] === wall[j]) add(t.by, wall[j])
        else if (soil[j] && id[j] < 0) {
          id[j] = part.length
          q.push(j)
        }
      }
    }
    part.push(t)
  }
  for (const t of part) {
    t.v = [...t.by]
      .filter(([, n]) => n > 8)
      .map(([v]) => v)
      .sort((a, b) => a - b)
    if (t.v.length > 1) [t.lo, t.hi] = [t.v[0], t.v.at(-1)]
  }
  // 只碰到一種的（山頭、窪地）：看牆的另一邊是比較嚴重還是比較輕。整個縣只有一種數字的（宜蘭），最大的那一塊是沒有下陷的那一邊
  for (let w = 2; w < H - 2; w++)
    for (let u = 2; u < W - 2; u++) {
      const s = w * W + u
      if (wall[s] !== wall[s]) continue
      const l = new Set()
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          const i = id[s + b * W + a]
          if (i >= 0) l.add(i)
        }
      for (const a of l) for (const b of l) if (a !== b) add(part[a].next, b)
    }
  if (!part.some((t) => t.lo !== undefined)) {
    const t = part.reduce((a, b) => (b.n > a.n ? b : a))
    t.lo = t.v[0]
    t.hi = t.lo + 1
  }
  for (let turn = 0; turn < 4; turn++)
    for (const t of part) {
      if (t.lo !== undefined || t.v.length !== 1) continue
      const [v] = t.v
      let up = 0
      for (const [j, n] of t.next) {
        const o = part[j]
        if (o.lo !== undefined) up += o.hi <= v ? n : -n
      }
      if (up) [t.lo, t.hi] = up > 0 ? [v, v + 1] : [v - 1, v]
    }
  const deep = new Uint8Array(W * H)
  for (let s = 0; s < W * H; s++) if (id[s] >= 0) deep[s] = Math.max(0, Math.min(3, Math.floor(0.01 - (part[id[s]].hi ?? 0))))
  {
    const was = deep.slice()
    for (let s = W; s < W * H - W; s++) if (soil[s] && wall[s] === wall[s]) deep[s] = Math.max(was[s - 1], was[s + 1], was[s - W], was[s + W])
  }
  // 沿著格子的邊走一圈，再把鋸齒壓平。4 格以內的小點不畫
  const trace = (n) => {
    const inn = (u, w) => u >= 0 && w >= 0 && u < W && w < H && deep[w * W + u] >= n
    const next = new Map()
    const key = (u, w) => w * (W + 1) + u
    const put = (u, w, p, q) => {
      const k = key(u, w)
      if (next.has(k)) next.get(k).push([p, q])
      else next.set(k, [[p, q]])
    }
    const out = []
    for (let w = 0; w < H; w++)
      for (let u = 0; u < W; u++)
        if (inn(u, w)) {
          if (!inn(u, w - 1)) put(u, w, u + 1, w)
          if (!inn(u + 1, w)) put(u + 1, w, u + 1, w + 1)
          if (!inn(u, w + 1)) put(u + 1, w + 1, u, w + 1)
          if (!inn(u - 1, w)) put(u, w + 1, u, w)
        }
    for (const [k, l] of next)
      while (l.length) {
        const r = [[k % (W + 1), Math.floor(k / (W + 1))]]
        for (let p = l.pop(); p && (p[0] !== r[0][0] || p[1] !== r[0][1]); p = next.get(key(...p))?.pop()) r.push(p)
        if (r.length <= 16) continue
        const at = [...r, r[0]].map(([a, b]) => [x0 + a * Z, y0 + b * Z])
        const half = at.length >> 1
        out.push([...dp(at.slice(0, half + 1), 0.55).slice(0, -1), ...dp(at.slice(half), 0.55)])
      }
    return out.filter((r) => r.length > 3)
  }
  const at = (x, y) => deep[Math.floor((y - y0) / Z) * W + Math.floor((x - x0) / Z)] ?? 0
  // 線的兩邊一定要一邊到、一邊沒到，塗反了、漏出去了這裡就看得出來
  let good = 0
  let seen = 0
  for (const { v, l } of lines)
    if (Number.isInteger(v) && v < 0 && v >= -3)
      for (let i = 1; i < l.length; i++) {
        const [a, b] = l[i - 1]
        const [p, q] = l[i]
        const d = Math.hypot(p - a, q - b)
        if (d < 0.05) continue
        const [x, y] = [(a + p) / 2, (b + q) / 2]
        const [u, w] = [(b - q) / d, (p - a) / d]
        const s = [1, -1].map((k) => [x + u * k * 1.1, y + w * k * 1.1])
        if (s.some(([x, y]) => !soil[Math.floor((y - y0) / Z) * W + Math.floor((x - x0) / Z)])) continue
        seen++
        good += at(...s[0]) >= -v !== at(...s[1]) >= -v
      }
  if (seen > 20 && good < seen * 0.95) throw new Error(`下陷的線兩邊不對：${good} ／ ${seen}`)
  return { rings: [1, 2, 3].map(trace), at, good, seen }
}
