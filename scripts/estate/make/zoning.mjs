// 分區圖（data/zoning.json，make-zones.mjs）怎麼用，build.mjs 出檔的時候算：一個點在哪一種分區、一區要畫的那三種
import { existsSync } from 'node:fs'
import { file, json } from '../files.mjs'
import { boxOf, edge, inRing, meets, path, ringsOf } from './geo.mjs'
if (!existsSync(file('zoning.json'))) throw new Error('沒有 data/zoning.json，先跑 node scripts/estate/make/make-zones.mjs <原始檔資料夾>')
const pairs = (l) => Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2], l[i * 2 + 1]])
const within = (rings, x, y) => rings.reduce((c, r) => c !== inRing(r, x, y), false)
const NEAR = 0.2 // 點落在路上的，看 20 公尺內最近的那一塊
const lots = json('zoning.json').map(([k, ...flat]) => {
  const rings = flat.map(pairs)
  return { k, flat, rings, box: boxOf(rings[0]) }
})
const grid = new Map()
for (const z of lots)
  for (let i = Math.floor((z.box[0] - NEAR) / 2); i <= (z.box[2] + NEAR) / 2; i++)
    for (let j = Math.floor((z.box[1] - NEAR) / 2); j <= (z.box[3] + NEAR) / 2; j++) {
      const c = `${i},${j}`
      if (grid.has(c)) grid.get(c).push(z)
      else grid.set(c, [z])
    }
// 1 住宅區、2 商業區、3 工業區，其他的是分區的名字，0 是圖上沒有
export function zoneAt({ x, z: y }) {
  const l = grid.get(`${Math.floor(x / 2)},${Math.floor(y / 2)}`) ?? []
  const on = l.find((z) => within(z.rings, x, y))
  if (on) return on.k
  let best = NEAR ** 2
  let k = 0
  for (const z of l) {
    const m = edge(z.flat[0], x, y)
    if (m < best) {
      best = m
      k = z.k
    }
  }
  return k
}
// 住宅區、商業區、工業區各一條路徑，單位跟災害的檔一樣是公尺，從 at 算起
export function zonesOf(d, at) {
  const ring = ringsOf(d.ring)
  const box = boxOf(ring.flat())
  const here = lots.filter((z) => typeof z.k === 'number' && meets(z.box, box) && z.rings[0].some((p) => within(ring, ...p)))
  return [1, 2, 3].map((k) =>
    here
      .filter((z) => z.k === k)
      .flatMap((z) => z.rings.map((r) => path([...r, r[0]], at, true)))
      .join('')
  )
}
