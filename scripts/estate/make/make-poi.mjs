// 選社區的設施點：放進 blocks/ 每一區的檔（poi）。換一批設施不用重算社區，跑這支，再跑 make-walk.py 重算走路幾分鐘
// 用法：node scripts/estate/make/make-poi.mjs <原始檔資料夾>。資料夾裡有：
//   gov-facilities.csv  捷運站、醫院、學校、宮廟…（政府資料後台整理，一筆一個點，沒有位置的留空）
//   gov-parking-lots.csv 全國的路外停車場（同一個後台整理）
//   gov-care.csv        全國的日照中心、安養與養護機構、護理之家、住宿式長照（同一個後台整理），還有其他五種長照，沒用
//   osm-far.json        開放街圖的加油站、變電所、高壓電塔；osm-tomb.json 公墓的範圍。政府的變電所只寫到路名、公墓多半只有地號、沒有電塔。
//                       各一次 Overpass 查詢：area["ISO3166-1"="TW"][admin_level=2]->.t; (nwr[amenity=fuel](area.t); nwr[power=substation](area.t); node[power=tower](area.t);); out tags geom qt;
//                       和 (wr[landuse=cemetery](area.t); wr[amenity=grave_yard](area.t);); out body geom qt;
import { file, json } from '../files.mjs'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const IN = process.argv[2]
const DIR = file('blocks/')
const read = (f) => readFileSync(join(IN, f), 'utf8').replace(/^\uFEFF/, '')
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const X = (lon) => (lon - 119.3) * K * COS
const Y = (lat) => (25.4 - lat) * K
const r2 = (v) => Math.round(v * 100) / 100 // 跟 make-blocks.mjs 同一個投影，一單位 100 公尺
const n = (s) => s.replaceAll('臺', '台').replaceAll('𦰡', '那').replace(/[<>&]/g, '') // 𦰡拔林的𦰡，手機字型多半沒有
// 一張表 → 一列一個物件。引號裡可以換行
function table(f) {
  const l = read(f)
  const rows = [[]]
  let c = ''
  let q = false
  for (let i = 0; i < l.length; i++) {
    const h = l[i]
    if (q) {
      if (h === '"') {
        if (l[i + 1] === '"') {
          c += '"'
          i++
        } else q = false
      } else c += h
    } else if (h === '"') q = true
    else if (h === ',') {
      rows.at(-1).push(c)
      c = ''
    } else if (h === '\n') {
      rows.at(-1).push(c)
      c = ''
      rows.push([])
    } else if (h !== '\r') c += h
  }
  rows.at(-1).push(c)
  const [head, ...data] = rows.filter((r) => r.length > 1)
  return data.map((r) => {
    if (r.length !== head.length) throw new Error(`${f} 有一列欄數不對：${r.join().slice(0, 80)}`)
    return Object.fromEntries(head.map((k, i) => [k, r[i]]))
  })
}

const KIND = { 捷運站: 'mrt', 輕軌站: 'mrt', 火車站: 'rail', 高鐵站: 'hsr', 醫院: 'hosp', 國小: 'el', 國中: 'jr', 高中: 'hi' }
// 棄置場址不放：含已經清完的，標出來會冤枉那塊地。變電所只到路名，用開放街圖的
const FAR = [
  ['殯葬設施', 'tomb'],
  ['寺廟', 'shrine'],
  ['加油站', 'gas'],
  ['焚化廠', 'waste'],
  ['垃圾掩埋場', 'waste'],
  ['土壤及地下水污染場址', 'dirt'],
  ['液化石油氣分裝場', 'lpg'],
  ['污水處理廠', 'sewage']
]
const lots = table('gov-parking-lots.csv')
const many = {}
for (const r of lots) many[n(r.county_name)] = (many[n(r.county_name)] ?? 0) + 1
const SOME = { lot: new Set(Object.keys(many).filter((c) => many[c] >= 30)) } // 停車場只有縣市報上去的：不到 30 處的縣市整層不列，免得那幾個（或隔壁縣市的）看起來像全部
const poi = []
const add = (k, name, x, z, ring) => poi.push([k, name, r2(x), r2(z), ...(ring ? [ring] : [])])
const close = (l, x, z, m) => l.some((p) => Math.hypot(p[2] - x, p[3] - z) < m)

/* ---------- 開放街圖 ---------- */
const osm = (f) => JSON.parse(read(f)).elements
const middle = (e) =>
  e.type === 'node' ? [X(e.lon), Y(e.lat)] : [X((e.bounds.minlon + e.bounds.maxlon) / 2), Y((e.bounds.minlat + e.bounds.maxlat) / 2)]
// 一塊公墓可能切成好幾段線，頭尾接起來
function rings(e) {
  const left = (e.type === 'way' ? [e.geometry] : e.members.filter((m) => m.role === 'outer' && m.geometry).map((m) => m.geometry)).map((g) =>
    g.map((p) => [X(p.lon), Y(p.lat)])
  )
  const out = []
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6
  while (left.length) {
    let l = left.shift()
    for (let i; !same(l[0], l.at(-1)) && (i = left.findIndex((g) => same(g[0], l.at(-1)) || same(g.at(-1), l.at(-1)))) >= 0;) {
      const g = left.splice(i, 1)[0]
      l = [...l, ...(same(g[0], l.at(-1)) ? g : g.reverse()).slice(1)]
    }
    out.push(l)
  }
  return out
}
const dp = (p, e) => {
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
for (const e of osm('osm-tomb.json'))
  for (const l of rings(e)) {
    const g = dp(l, 0.08)
    if (g.length < 3) continue
    const xs = g.map((p) => p[0])
    const zs = g.map((p) => p[1])
    add('tomb', n(e.tags?.name ?? '公墓'), (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2, g.flat().map(r2))
  }
const graves = poi.slice()
const oil = []
for (const e of osm('osm-far.json')) {
  const t = e.tags ?? {}
  const at = middle(e)
  if (t.power === 'tower') add('tower', '高壓電塔', ...at)
  // 沒有名稱也沒有電壓的多半是太陽能場、工廠自己的；學校、社區裡的配電站不算
  else if (t.power === 'substation') {
    if (Math.max(0, ...(t.voltage ?? '').split(';').map(Number)) >= 69000 || (/變電[所站]|開閉所/.test(t.name) && !/大學|中學/.test(t.name)))
      add('sub', n(t.name ?? '變電所'), ...at)
  } else if (t.amenity === 'fuel' && !/中油|CPC/i.test(`${t.brand}${t.name}${t.operator}`)) oil.push([n(t.name ?? t.brand ?? '加油站'), ...at])
}

/* ---------- 政府資料 ---------- */
const known = []
for (const r of table('gov-facilities.csv')) {
  if (!r.經度) continue
  const x = X(+r.經度)
  const z = Y(+r.緯度)
  const far = r.種類 === '嫌惡設施' && FAR.find(([s]) => r.細類.startsWith(s))?.[1]
  const k = far || KIND[r.種類]
  if (!k) continue
  if (/漁船站|禮廳/.test(r.細類)) continue
  if (k === 'rail' && /興建中|現未停靠|^花蓮港/.test(r.名稱)) continue // 沒有車可以搭：還沒開、不停了，花蓮港只有貨車
  if (/公墓/.test(r.細類) && close(graves, x, z, 3)) continue // 開放街圖已經有範圍
  const name = n(r.名稱)
  add(k, k === 'hsr' ? `高鐵${name}` : k === 'gas' ? `中油${name.replace(/^(台灣)?中油/, '')}` : name, x, z)
  if (k === 'gas') known.push(poi.at(-1))
}
// 台中的名稱前面有「南屯區-民營-」、後面有代表停車場的 P
for (const r of lots)
  if (r.longitude && r.car_space_count !== '0')
    add(
      'lot',
      n(r.place_name)
        .replace(/^.{1,3}區-[^-]+-/, '')
        .replace(/P(?=$|\()/, ''),
      X(+r.longitude),
      Y(+r.latitude)
    )
for (const [name, x, z] of oil) if (!close(known, x, z, 0.8)) add('gas', name, x, z)

const towns = json('towns.json').towns
const blocks = new Map(
  readdirSync(DIR)
    .filter((f) => f.includes('-'))
    .map((f) => [f, JSON.parse(readFileSync(new URL(f, DIR), 'utf8'))])
)
// 只留機構自己的名字：前面的法人、縣市和「委託誰經營」，後面括號裡的類型都太長。拿掉以後只剩「護理之家」的，把附設它的醫院留著
function own(s) {
  s = s
    .replace(/\s+/g, '')
    .replace(/[（(][^（）()]*(型|委託[^（）()]*)[）)]$/, '')
    .replace(/^.*委託.*(?:經營(?:管理)?|辦理)(?!附設)(?=.{4})/, '')
  const t = s
    .replace(/^.*附設/, '')
    .replace(/^.{2}[縣市](?=私立)/, '')
    .replace(/^私立(?=.{4})/, '')
  return /^(一般)?(護理之家|住宿|綜合|社區|日間|長照|長期|小規模|老人)/.test(t) ? s.replace(/^.*法人(?!附設)(?=.{4})/, '') : t
}
{
  const seen = new Set()
  // 精神護理之家是給精神病人住的，不是長輩要找的，不放
  const HOME = { 日照中心: 'care', 安養與養護機構: 'nurse', 護理之家: 'nurse', 住宿式長照機構: 'nurse' }
  for (const r of table('gov-care.csv')) {
    const k = HOME[r.種類]
    if (!k || !r.經度 || r.細類 === '精神護理之家') continue
    const p = [k, own(n(r.名稱)), X(+r.經度), Y(+r.緯度)]
    const key = p.map((v) => (typeof v === 'number' ? v.toFixed(1) : v)).join()
    if (!seen.has(key)) {
      seen.add(key)
      add(...p)
    }
  }
}

const count = {}
for (const [k] of poi) count[k] = (count[k] ?? 0) + 1
let most = [0, '']
for (const [f, d] of blocks) {
  const at = new URL(f, DIR)
  const t = towns[d.i]
  const [x1, y1, x2, y2] = d.box
  d.poi = {}
  for (const [k, ...p] of poi)
    if (SOME[k]?.has(t.c) !== false && p[1] > x1 - 20 && p[1] < x2 + 20 && p[2] > y1 - 20 && p[2] < y2 + 20) (d.poi[k] ??= []).push(p)
  const out = JSON.stringify(d)
  writeFileSync(at, out)
  if (out.length > most[0]) most = [out.length, t.t]
}
console.log(count, `最大的檔 ${most[1]} ${(most[0] / 1e6).toFixed(2)} MB`)
