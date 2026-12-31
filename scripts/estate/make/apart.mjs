// 鄉鎮市區的名字寫在哪裡：原本的位置在台北這種小而密的地方，縮小一點就互相擠掉（2026-12-29 使用者：中華路二段在正中間，看得到大安、三重、板橋，沒有萬華）。
// 每一區在自己的範圍裡挪，挪到縮小到 GOAL（一像素幾百公尺）還不會碰到隔壁；挪得到的裡面選離原來最近的
const SIZE = 13
const LOW = SIZE * 0.7
const GOAL = 1.2
const half = (s) => ([...s].reduce((n, c) => n + (c > '\u2000' ? 1 : 0.58), 0) * SIZE) / 2
const flat = (d) => {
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
const inRing = (r, x, y) => {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i]
    const [p, q] = r[j]
    if (b > y !== q > y && x < ((p - a) * (y - b)) / (q - b) + a) c = !c
  }
  return c
}
export function apart(towns) {
  const l = towns.map((t) => {
    const rings = flat(t.d)
    const xs = rings.flat().map((p) => p[0])
    const ys = rings.flat().map((p) => p[1])
    return { t, rings, home: t.x, at: t.x, w: half(t.t), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
  })
  const inside = (o, x, y) => o.rings.reduce((c, r) => c !== inRing(r, x, y), false)
  const away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  for (const o of l) o.near = l.filter((q) => q !== o && away(q.home, o.home) < 260)
  const clear = (o, at) =>
    o.near.reduce((m, q) => Math.min(m, Math.max(Math.abs(at[0] - q.at[0]) / (o.w + q.w), Math.abs(at[1] - q.at[1]) / LOW / 2)), GOAL) // 縮小到多少才碰到
  // 字在自己的區裡放得下的大小，不能比原來的位置小一半以上，才不會擠到邊邊角角
  const room = (o, at) => {
    const step = Math.min(o.box[2] - o.box[0], o.box[3] - o.box[1]) / 40 / o.w
    let k = 0
    for (
      let i = 1;
      i < 60 && [-1, -0.5, 0, 0.5, 1].every((a) => [-1, 0, 1].every((b) => inside(o, at[0] + a * o.w * step * i, at[1] + b * LOW * step * i)));
      i++
    )
      k = step * i
    return k
  }
  for (let round = 0; round < 8; round++) {
    let moved = false
    for (const o of l) {
      if (/金門|連江/.test(o.t.c) || clear(o, o.at) >= GOAL) continue
      const least = Math.max(0.05, room(o, o.home) / 2)
      let best = o.at
      let top = clear(o, o.at)
      for (let i = 1; i < 24; i++)
        for (let j = 1; j < 24; j++) {
          const at = [o.box[0] + ((o.box[2] - o.box[0]) * i) / 24, o.box[1] + ((o.box[3] - o.box[1]) * j) / 24]
          const c = inside(o, ...at) ? clear(o, at) : 0
          if ((c > top * 1.03 || (c === top && away(at, o.home) < away(best, o.home))) && room(o, at) >= least) {
            best = at
            top = c
          }
        }
      if (best !== o.at) {
        o.at = best.map((v) => Math.round(v * 10) / 10)
        moved = true
      }
    }
    if (!moved) break
  }
  for (const o of l) o.t.x = o.at
}
