// 學區：每個社區的門牌在哪一里哪一鄰，讀哪一所國小、國中 → data/schools/（不在版控裡）
//   <區>.json      國小 el、國中 jr 各一份 { y 學年度（表上沒寫的是 null）, s 學校 [名稱, x, z], of 哪幾所算一組（共同學區有好幾所）, if 第幾組的哪一所還有什麼條件（限男生、只收哪一段路）, m 每個社區是第幾組（-1 不知道）, box 格子的範圍 }
//   <區>-<el|jr>.bin 地圖塗色用：50 公尺一格，一格一個位元組，0 是附近沒有門牌，其他是第幾組加 1
// 用法：node scripts/estate/make/make-schools.mjs <原始檔資料夾>，再跑 make-walk.py（走到自己學區那一所要幾分鐘）。換過社區（make-blocks.mjs）或新的學年度要重跑。資料夾裡有：
//   school-districts.csv     七個縣市的學區，一列一個里，和學校的坐標（政府資料後台整理）。is_license_not_stated 的不放：臺中市國小那一份沒寫可不可以拿來用
//   plates-<縣市>.csv.gz      那七個縣市的門牌：鄉鎮市區、門牌、里、鄰、坐標（同一個後台整理）
import { file, json, rowsOf } from '../files.mjs'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { X, Y, r2 } from './geo.mjs'
const IN = process.argv[2]
const OUT = file('schools/')
const LEVEL = { elementary: 'el', junior_high: 'jr' }
const CELL = 0.5
const REACH = 1 // 一格離門牌 100 公尺以上就不塗：山上、河邊沒有人住
const n = (s) => s.replaceAll('臺', '台')
const read = (f) => readFileSync(join(IN, f), 'utf8').replace(/^\uFEFF/, '')

// 還要看什麼：表上寫的照抄，一長串門牌的不抄；剛調整過里鄰的，舊的鄰號對不到新的
const said = (s) => (/調整前/.test(s) ? '里鄰剛調整過，請問學校' : s.length > 40 ? '只收一部分門牌，請問學校' : s)
// 一個里的學區，一列一所。neighborhood_numbers 是空的，就是整個里（扣掉 excluded 的）
const wards = new Map() // 縣市＋鄉鎮市區 → 里 → 列
const lost = new Set()
for (const r of rowsOf(read('school-districts.csv'), 'school-districts.csv')) {
  const k = LEVEL[r.school_level]
  if (!k) throw new Error(`沒看過的學校種類：${r.school_level}`)
  if (r.is_license_not_stated === 'true') continue
  const at = r.school_longitude ? [r2(X(+r.school_longitude)), r2(Y(+r.school_latitude))] : null // 跟地圖上的「小」「中」同一份坐標
  if (!at) lost.add(r.school_county_name + r.school_name)
  const town = n(r.county_name + r.township_name)
  if (!wards.has(town)) wards.set(town, new Map())
  const w = wards.get(town)
  const v = n(r.village_name)
  if (!w.has(v)) w.set(v, [])
  const list = (s) => new Set(s ? s.split(/\D+/).filter(Boolean).map(Number) : [])
  w.get(v).push({
    k,
    name: n(r.school_name).replace(/^(市立|縣立)/, ''),
    at,
    only: list(r.neighborhood_numbers),
    not: list(r.excluded_neighborhood_numbers),
    cond: said(r.additional_condition),
    y: r.school_year ? +r.school_year - 1911 : null
  })
}
if (lost.size) console.log('沒有位置的學校：', [...lost].join('、'))

const towns = json('towns.json').towns
const files = new Map(towns.map((t, i) => [n(t.c + t.t), i]))
const slugs = readdirSync(file('blocks/')).filter((f) => f.includes('-'))
const blocks = new Map(slugs.map((f) => [json('blocks/' + f).i, f]))
const street = (a) =>
  n(a)
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    .replace(/\s/g, '')
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })

const total = { homes: 0, exact: 0, near: 0, none: 0, other: { el: 0, jr: 0 }, shared: { el: 0, jr: 0 }, maybe: { el: 0, jr: 0 }, off: 0 }
for (const f of readdirSync(IN).filter((f) => /^plates-.+\.csv\.gz$/.test(f))) {
  const county = n(f.slice(7, -7))
  const [head, ...rows] = gunzipSync(readFileSync(join(IN, f))).toString('utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  if (head !== 'township_name,address,village,neighborhood,longitude,latitude') throw new Error(`${f} 的欄位換了：${head}`)
  const by = new Map()
  for (const l of rows) {
    const c = l.split(',')
    if (c.length !== 6) throw new Error(`${f} 有一列欄數不對：${l}`)
    const t = n(c[0])
    if (!by.has(t)) by.set(t, [])
    by.get(t).push({ a: street(c[1]), v: n(c[2]), n: c[3] === '' ? null : +c[3], x: X(+c[4]), z: Y(+c[5]) })
  }
  for (const [t, plates] of by) {
    const i = files.get(county + t)
    if (i === undefined) throw new Error(`${county}${t} 不在總表裡`)
    if (!wards.has(county + t)) {
      total.off++
      continue
    }
    town(json('blocks/' + blocks.get(i)), blocks.get(i).slice(0, -5), plates, wards.get(county + t))
  }
}
function town(d, slug, plates, w) {
  const exact = new Map(plates.map((p) => [p.a, p]))
  const grid = new Map()
  for (const p of plates) {
    const k = `${Math.floor(p.x)},${Math.floor(p.z)}`
    if (grid.has(k)) grid.get(k).push(p)
    else grid.set(k, [p])
  }
  const nearest = (x, z, most) => {
    let best = null
    let m = most
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++)
        for (const p of grid.get(`${Math.floor(x) + a},${Math.floor(z) + b}`) ?? []) {
          const v = Math.hypot(p.x - x, p.z - z)
          if (v < m) {
            m = v
            best = p
          }
        }
    return best
  }
  const homes = d.list.map((g) => {
    const p = exact.get(street(g.a))
    if (p && Math.hypot(p.x - g.x, p.z - g.z) < 10) {
      total.exact++
      return p
    }
    const q = nearest(g.x, g.z, REACH)
    total[q ? 'near' : 'none']++
    return q
  })
  total.homes += homes.length
  const [x1, y1, x2, y2] = d.box
  const x0 = Math.floor(x1 / CELL)
  const y0 = Math.floor(y1 / CELL)
  const wide = Math.ceil(x2 / CELL) - x0
  const tall = Math.ceil(y2 / CELL) - y0
  const cells = Array.from({ length: wide * tall }, (_, j) => nearest(((j % wide) + x0 + 0.5) * CELL, (Math.floor(j / wide) + y0 + 0.5) * CELL, REACH))
  const out = {}
  for (const k of ['el', 'jr']) {
    const s = []
    const of = []
    const some = {}
    const known = new Map()
    const sets = new Map()
    const setOf = (p) => {
      if (!p) return -1
      const key = `${p.v} ${p.n}`
      if (known.has(key)) return known.get(key)
      const l = (w.get(p.v) ?? []).filter((r) => r.k === k && r.at && (!r.only.size || r.only.has(p.n)) && !r.not.has(p.n))
      const ids = [
        ...new Set(
          l.map((r) => {
            const j = s.findIndex((o) => o[0] === r.name && o[1] === r.at[0] && o[2] === r.at[1])
            return j < 0 ? s.push([r.name, ...r.at]) - 1 : j
          })
        )
      ].sort((a, b) => a - b)
      // 同一所有一列不用看條件的，或男生、女生各一列，就是不用看
      const cond = ids.map((j) => {
        const own = l.filter((r) => s[j][0] === r.name && s[j][1] === r.at[0] && s[j][2] === r.at[1]).map((r) => r.cond)
        return own.includes('') || (own.includes('限男生') && own.includes('限女生')) ? '' : [...new Set(own)].join('、')
      })
      const maybe = cond.some(Boolean)
      const id = ids.join() + (maybe ? cond.join('|') : '')
      if (ids.length && !sets.has(id)) {
        sets.set(id, of.push(ids) - 1)
        if (maybe) some[of.length - 1] = cond
      }
      known.set(key, ids.length ? sets.get(id) : -1)
      return known.get(key)
    }
    const m = homes.map(setOf)
    const v = Uint8Array.from(cells, (p) => setOf(p) + 1)
    if (!of.length) continue
    if (of.length > 250) throw new Error(`${slug} 的學區組合太多：${of.length}`)
    // 只留有顏色的那一塊
    const on = [...v.keys()].filter((j) => v[j])
    const cols = on.map((j) => j % wide)
    const lines = on.map((j) => Math.floor(j / wide))
    const least = (l) => l.reduce((a, b) => Math.min(a, b), Infinity)
    const most = (l) => l.reduce((a, b) => Math.max(a, b), 0)
    const [a, b, c, e] = [least(cols), least(lines), most(cols), most(lines)]
    const bytes = Buffer.concat(Array.from({ length: e - b + 1 }, (_, j) => Buffer.from(v.subarray((b + j) * wide + a, (b + j) * wide + c + 1))))
    writeFileSync(new URL(`${slug}-${k}.bin`, OUT), bytes)
    const years = [...w.values()].flat().filter((r) => r.k === k).map((r) => r.y)
    const y = years.every(Boolean) ? Math.max(...years) : null // 台北市國小的表沒寫學年度
    out[k] = { y, s, of, if: some, m, box: [x0 + a, y0 + b, c - a + 1, e - b + 1] }
    for (const j of m) {
      if (j < 0) total.other[k]++
      else if (some[j]) total.maybe[k]++
      else if (of[j].length > 1) total.shared[k]++
    }
  }
  if (Object.keys(out).length) writeFileSync(new URL(`${slug}.json`, OUT), JSON.stringify(out))
}
console.log(
  `社區 ${total.homes} 個，門牌對到 ${total.exact}、用最近的門牌 ${total.near}、附近沒有門牌 ${total.none}；不知道學區的 國小 ${total.other.el}、國中 ${total.other.jr}；共同學區 ${total.shared.el}、${total.shared.jr}；還有條件的 ${total.maybe.el}、${total.maybe.jr}`
)
if (total.exact < total.homes * 0.9) throw new Error('門牌對到的太少，兩邊的寫法不一樣')
if (total.other.jr > total.homes * 0.02) throw new Error('不知道國中學區的太多')
