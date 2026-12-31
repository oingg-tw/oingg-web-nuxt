// 二房東的租金地圖，每一區一個檔（build.mjs 寫成 lease/<縣市>-<鄉鎮>.json）：跟社區檔（blocks/）同一個樣子，少了街道（從 base/ 讀），list 換成有租約的門牌
// 一個門牌 { a 門牌, nm 社區名稱, k 房子, y 完工年月, x、z 位置, org 有沒有管理組織, c 1 是那裡有一層 3 戶以上, s 租約 }，一份租約 [第幾個月（2023-12 是 0）, 樓層, 坪數, 房數, 月租（元）, 租什麼 0 整層 1 獨立套房 2 分租套房 3 分租雅房]
import { file, json } from '../files.mjs'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
if (!existsSync(file('leases/'))) throw new Error('沒有 data/leases/，先跑 node scripts/estate/make/make-leases.mjs <租約的檔>')
const files = readdirSync(file('leases/')).map((f) => json('leases/' + f))
const doors = files.flatMap((d) => d.doors)
const [{ day, first }] = files
if (files.some((d) => d.day !== day || d.first !== first)) throw new Error('data/leases/ 裡有兩期')
export const period = [first, day.slice(0, 7)]
const from = (+first.slice(0, 4) - 2024) * 12 + +first.slice(5) // 2023-12 是 0
// 走路幾分鐘：同一棟有社區的抄它的，其他的讀地圖塗色用的格子（50 公尺一格）；最近的是哪一個，抄 300 公尺內的社區
function minutes(list, w, bytes, near) {
  const [x, y, a, b] = w.box
  const m = []
  const i = []
  list.forEach((g, j) => {
    const { h, far } = near[j]
    const u = Math.floor(g.x * 2) - x
    const v = Math.floor(g.z * 2) - y
    const n = u < 0 || v < 0 || u >= a || v >= b ? 0 : bytes[v * a + u]
    const own = far < 0.12 ? w.m[h] : n ? Math.max(1, n - 1) : null
    m.push(own)
    i.push(own !== null && (w.m[h] ?? null) !== null ? w.i[h] : -1)
  })
  return { m, i }
}
// 學區：同一棟有社區的抄它的，其他的讀 50 公尺一格的那張。走路幾分鐘只有抄得到的才有
function districts(list, o, bytes, near) {
  const [x, y, a, b] = o.box
  const at = list.map((g, j) => {
    const { h, far } = near[j]
    if (far < 0.12) return [o.m[h], o.w[h]]
    const u = Math.floor(g.x * 2) - x
    const v = Math.floor(g.z * 2) - y
    return [u < 0 || v < 0 || u >= a || v >= b ? -1 : bytes[v * a + u] - 1, null]
  })
  return { ...o, m: at.map((v) => v[0]), w: at.map((v) => v[1]) }
}
export function leaseFile(d, walk, slug) {
  const { list: homes, road, water, park, rail, ...rest } = d
  const ways = /^(kinmen|lienchiang)/.test(slug) && { road, water, park, rail } // 金門、馬祖不在 base/ 裡，街道留在自己的檔
  const list = doors
    .filter((o) => o[2] === d.i)
    .map(([x, z, , k, a, nm, y, org, s]) => {
      // 同一棟的社區有沒有一層 3 戶以上
      const same = homes.find((g) => g.k === k && Math.hypot(g.x - x, g.z - z) < 0.12)
      const c = same && same.s.filter((v) => v[7]).length * 2 > same.s.length
      return {
        a,
        ...(nm && { nm }),
        k,
        ...(y && { y }),
        x,
        z,
        ...(org >= 0 && { org: !!org }),
        ...(c && { c: 1 }),
        s: s.map(([kind, m, rent, ping, floor, beds]) => [from + m, /^0\d+$/.test(floor) ? +floor : floor, ping, beds, rent, kind])
      }
    })
  const near = list.map((g) => {
    let best
    let m = 3
    homes.forEach((h, i) => {
      const v = Math.hypot(h.x - g.x, h.z - g.z)
      if (v < m) {
        m = v
        best = i
      }
    })
    return { h: best, far: m }
  })
  const bin = (k) => readFileSync(file(`walk/${slug}-${k}.bin`))
  const district =
    d.district && Object.fromEntries(Object.entries(d.district).map(([k, o]) => [k, districts(list, o, readFileSync(file(`schools/${slug}-${k}.bin`)), near)]))
  const { seen, ...own } = walk
  return {
    lease: 1,
    ...rest,
    ...ways,
    list,
    ...(district && { district }),
    walk: {
      ...Object.fromEntries(
        Object.entries(own)
          .filter(([k, w]) => w && (d.poi[k] || k === 'inn'))
          .map(([k, w]) => [k, w.box ? { ...minutes(list, w, bin(k), near), n: w.n, box: w.box } : { m: list.map(() => null), i: [], n: [] }])
      ),
      ...(seen && {
        seen: seen.map((w, i) => {
          const { m } = minutes(list, { ...w, m: homes.map((_, j) => w.m[j] ?? null), i: [] }, bin(`seen${i}`), near)
          return { n: w.n, box: w.box, m: Object.fromEntries(m.flatMap((v, j) => (v === null ? [] : [[j, v]]))) }
        })
      })
    }
  }
}
