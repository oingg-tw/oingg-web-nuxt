// 二房東的租金地圖：每個縣市一個檔 → leases/<縣市>.json。一個門牌一列，下面是近一年在那裡簽的每一份租約。
// leases/ 不進版控，上線的電腦要有。數據核心中臺每個月給一個新檔，換檔就重跑這一支、再跑 build.mjs
// 用法：node scripts/estate/make/make-leases.mjs <rental-leases-YYYY-MM-DD.csv>（先跑過 make-blocks.mjs，社區名稱從那裡拿）
import { file, json } from '../files.mjs'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
const [FILE] = process.argv.slice(2)
const day = basename(FILE).match(/\d{4}-\d{2}-\d{2}/)?.[0]
if (!day) throw new Error('檔名要有資料截止的日期')
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const X = (lon) => (lon - 119.3) * K * COS
const Y = (lat) => (25.4 - lat) * K // 跟 make.mjs 同一個投影，一單位 100 公尺
const { towns } = json('towns.json')
const index = json('blocks/index.json').towns
const NUM = '零一二三四五六七八九'
const KIND = { whole_unit: 0, private_suite: 1, shared_suite: 2, shared_room: 3 }
const HOUSE = { elevator_building: 'e', apartment: 'p', townhouse: 'h' }
const r3 = (v) => Math.round(v * 1000) / 1000
const mode = (a) => {
  const m = new Map()
  for (const v of a) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m].sort((p, q) => q[1] - p[1])[0][0]
}
const plate = (s) =>
  s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    .replace(/\s/g, '')
    .replace(/(\d)段/g, (_, d) => NUM[d] + '段')
const floor = (f) => {
  if (!f || f === '全') return f
  const t = f.split(/[，,、]/)[0].replace(/層.*$/, '')
  if (!/^[一二三四五六七八九十]+$/.test(t)) return t
  const [a, b] = t.includes('十') ? t.split('十') : ['0', t]
  return (t.includes('十') ? (a ? NUM.indexOf(a) : 1) * 10 : 0) + (b ? NUM.indexOf(b) : 0)
}
// 社區依坐標找，分得出是哪一區（新竹市、嘉義市的來源只寫到市），對得到同一棟的就有社區名稱
const near = new Map()
const cell = (x, z) => `${Math.floor(x)},${Math.floor(z)}`
towns.forEach((t, i) => {
  if (index[i][1])
    for (const g of json(`blocks/${index[i][0].replace('/', '-')}.json`).list)
      (near.get(cell(g.x, g.z)) ?? near.set(cell(g.x, g.z), []).get(cell(g.x, g.z))).push({ x: g.x, z: g.z, k: g.k, nm: g.nm, t: i })
})
const around = (x, z, r, is = () => true) => {
  let best = null
  let m = r
  for (let i = -Math.ceil(r); i <= Math.ceil(r); i++)
    for (let j = -Math.ceil(r); j <= Math.ceil(r); j++)
      for (const g of near.get(cell(x + i, z + j)) ?? []) {
        const d = Math.hypot(g.x - x, g.z - z)
        if (d < m && is(g)) {
          m = d
          best = g
        }
      }
  return best
}

const [head, ...lines] = readFileSync(FILE, 'utf8')
  .replace(/^\uFEFF/, '')
  .trim()
  .split(/\r?\n/)
const keys = head.split(',')
const byCode = new Map(towns.map((t, i) => [t.code, i]))
const doors = new Map()
const skipped = { 沒有坐標: 0, 沒有門牌: 0, 分不出哪一區: 0 }
const months = lines.map((l) => l.split(',')[keys.indexOf('lease_year_month')]).sort()
const first = months[0]
const monthNo = (d) => (+d.slice(0, 4) - +first.slice(0, 4)) * 12 + +d.slice(5, 7) - +first.slice(5, 7)
for (const l of lines) {
  const c = l.split(',')
  if (c.length !== keys.length) throw new Error('欄數不對：' + l)
  const r = Object.fromEntries(keys.map((k, i) => [k, c[i]]))
  if (!(r.rental_type in KIND) || !(r.building_group in HOUSE) || !(+r.monthly_rent_ntd > 0) || !(+r.building_area_sqm > 0))
    throw new Error('沒看過的值：' + l)
  if (!r.longitude) {
    skipped.沒有坐標++
    continue
  }
  if (!r.door_plate) {
    skipped.沒有門牌++
    continue
  }
  const x = r3(X(+r.longitude))
  const z = r3(Y(+r.latitude))
  const t = byCode.get(r.township_code) ?? around(x, z, 5)?.t
  if (t === undefined) {
    skipped.分不出哪一區++
    continue
  }
  const key = `${r.longitude},${r.latitude},${r.building_group}`
  const d = doors.get(key) ?? doors.set(key, { x, z, t, k: HOUSE[r.building_group], a: [], y: [], org: [], l: [] }).get(key)
  d.a.push(plate(r.door_plate))
  d.y.push(r.completion_year_month)
  d.org.push(r.has_management_organization)
  d.l.push([
    KIND[r.rental_type],
    monthNo(r.lease_year_month),
    +r.monthly_rent_ntd,
    Math.round(r.building_area_sqm * 3.025) / 10,
    floor(r.floor_label),
    r.rental_type === 'whole_unit' ? +r.bedroom_count : 0
  ]) // 分租的寫的是整戶有幾房，不是租到幾房
}
const out = file('leases/')
const files = new Map()
rmSync(out, { recursive: true, force: true })
mkdirSync(out)
for (const d of doors.values()) {
  const nm = around(d.x, d.z, 0.12, (g) => g.k === d.k && g.nm)?.nm ?? 0
  const known = d.y.filter(Boolean)
  const org = mode(d.org)
  const f = index[d.t][0].split('/')[0]
  ;(files.get(f) ?? files.set(f, []).get(f)).push([
    d.x,
    d.z,
    d.t,
    d.k,
    mode(d.a),
    nm,
    known.length ? mode(known) : '',
    org === 'true' ? 1 : org === 'false' ? 0 : -1,
    d.l.sort((a, b) => b[1] - a[1])
  ])
}
let n = 0
for (const [f, l] of files) {
  l.sort((a, b) => b[8].length - a[8].length)
  n += l.reduce((s, d) => s + d[8].length, 0)
  writeFileSync(new URL(f + '.json', out), JSON.stringify({ day, first, doors: l }))
}
if (n + Object.values(skipped).reduce((a, b) => a + b) !== lines.length) throw new Error('份數對不起來')
console.log(
  `${files.size} 個縣市、${doors.size} 個門牌、${n} 份租約，沒放進去的`,
  skipped,
  `有社區名稱的 ${[...files.values()].flat().filter((d) => d[5]).length} 個門牌`
)
