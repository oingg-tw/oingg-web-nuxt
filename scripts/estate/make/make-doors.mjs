// 跟鄰居有關的三樣，寫回 blocks/ 每一區的檔和 rest.json：gap 透天離最近的門牌幾公尺、org 有沒有管理組織、一筆成交的第八格 1 是那個門號有一層 3 戶以上
// 還有室內坪數，一筆成交再多三格：室內（主建物加陽台）幾坪、其中陽台幾坪（0 是沒有分開寫，不是沒有陽台）、公設比 %（算不出來就沒有這一格）；室內算不出來的三格都沒有
// 用法：node scripts/estate/make/make-doors.mjs <原始檔資料夾>。換過社區（make-blocks.mjs）要重跑。資料夾裡有：
//   sales-5y.csv           政府資料後台給的，跟做社區用的那份同一批，多了 nearest_door_plate_distance_m、主建物、附屬建物、陽台、車位的面積和一次賣幾戶
//   multi-unit-floors.csv  數據核心中臺給的：買賣和租約的地址裡，同一層出現過 3 戶以上的門牌。沒列到的是沒有資料，不是戶數少。沒有這個檔就留著上次的
// 來源的 one_unit_per_floor 不用：四成的公寓隔壁門號很可能共用樓梯，說不出一層一戶
import { file, json } from '../files.mjs'
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
const DIR = file('blocks/')
const read = (f) => JSON.parse(readFileSync(new URL(f, DIR), 'utf8'))
const save = (f, d) => writeFileSync(new URL(f, DIR), JSON.stringify(d))
const K = 1113.2
const COS = Math.cos((23.8 * Math.PI) / 180)
const X = (lon) => (lon - 119.3) * K * COS
const Y = (lat) => (25.4 - lat) * K // 跟 make-blocks.mjs 同一個投影，一單位 100 公尺
const TYPE = { apartment: 'p', mid_rise: 'e', high_rise: 'e', studio: 'e', townhouse: 'h' }
const SINCE = '2023-12'
const towns = json('towns.json').towns
const index = read('index.json').towns
const rest = read('rest.json')
const cells = (l) => {
  const o = []
  let c = ''
  let q = false
  for (const h of l)
    if (h === '"') q = !q
    else if (h === ',' && !q) {
      o.push(c)
      c = ''
    } else c += h
  return [...o, c]
}

// 門牌的寫法兩邊不一樣（里鄰、全形、幾段），整理成同一種再比，到「號」為止
const NUM = '零一二三四五六七八九'
const half = (s) =>
  s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    .replace(/[－–—]/g, '-')
    .replace(/\s/g, '')
const street = (a) =>
  half(a)
    .replace(/(\d)段/g, (_, d) => NUM[d] + '段')
    .replace(/^.{1,4}[里村](?=.{2,}(路|街|大道|段))/, '')
    .replace(/^\d+鄰/, '')
    .replace(/號.*$/, '號')
const UNITS = join(process.argv[2], 'multi-unit-floors.csv')
const crowd =
  existsSync(UNITS) &&
  new Set(
    readFileSync(UNITS, 'utf8')
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map(cells)
      .map(([c, t, , a]) => (c + t).replaceAll('臺', '台') + street(a))
  )

// 坪數拆開來。一次賣好幾戶的、三塊加起來比總面積還大的不算；有車位卻沒寫幾坪的，算不出公設比；透天沒有公設
// 這三個縣沒寫陽台、卻有附屬建物的特別多（別的縣市 1～6%，這裡 23～62%），明細也看不出那一塊是陽台還是雨遮，照算會偏小，不寫
const MIXED = /臺東縣|澎湖縣|嘉義縣/
const PING = 3.305785
const r1 = (v) => Math.round(v * 10) / 10
function rooms(r, size) {
  const [main, eave, out, lot, area] = ['main_building', 'auxiliary_building', 'balcony', 'parking', 'building'].map((k) => +r[`${k}_area_sqm`] || 0)
  const net = area - lot
  const own = ((net - main - eave - out) / net) * 100
  return !main || +r.building_count !== 1 || (!out && eave && MIXED.test(r.county_name)) || own < -1 || (main + out) / PING > size + 0.15
    ? []
    : [
        r1((main + out) / PING),
        r1(out / PING),
        ...(r.building_type === 'townhouse' || (+r.parking_count > 0 && !lot) ? [] : [Math.max(0, Math.round(own))])
      ]
}

// 同一筆成交在兩邊的樣子：是不是透天、哪一年月完工、第幾個月成交、總價、幾房；剩下的看位置和坪數誰最近。大樓和公寓不分：社區裡少數幾筆登錄的種類跟多數的不一樣
const want = new Map()
const key = (...a) => a.join('|')
const files = []
for (const [i, [slug, n]] of Object.entries(index)) {
  if (!n) continue
  const f = slug.replace('/', '-') + '.json'
  const d = read(f)
  files.push([f, d])
  for (const g of d.list) {
    g.votes = []
    delete g.gap
    for (const s of g.s) {
      const many = !crowd && s[7]
      s.length = 7
      if (many) s[7] = 1
      const k = key(i, g.k === 'h', g.y ?? '', s[0], s[4], s[3])
      want.set(k, [...(want.get(k) ?? []), { i, g, s }])
    }
  }
}
for (const i in rest)
  for (const s of rest[i]) {
    s.length = 7
    const k = key(i, s[0] === 'h', s[1], s[2], s[5], s[4])
    want.set(k, [...(want.get(k) ?? []), { s, size: s[3] }])
  }

const name = new Map(towns.map((t, i) => [t.c + t.t, i]))
const city = (c) => towns.flatMap((t, i) => (t.c === c ? [i] : []))
let head
let found = 0
let far = 0
let packed = 0
let inside = 0
let shares = 0
let fixed = 0
let dull = 0
for await (const l of createInterface({ input: createReadStream(join(process.argv[2], 'sales-5y.csv'), 'utf8'), crlfDelay: Infinity })) {
  if (!head) {
    head = cells(l.replace(/^\uFEFF/, ''))
    for (const h of [
      'nearest_door_plate_distance_m',
      'has_management_organization',
      'main_building_area_sqm',
      'auxiliary_building_area_sqm',
      'balcony_area_sqm',
      'parking_area_sqm',
      'building_count'
    ])
      if (!head.includes(h)) throw new Error(`沒有 ${h} 這一欄`)
    continue
  }
  const c = cells(l)
  if (c.length !== head.length) throw new Error(`欄位數不對：${l.slice(0, 120)}`)
  const r = Object.fromEntries(head.map((h, i) => [h, c[i]]))
  if (r.transaction_date < SINCE) continue
  const at = r.county_name.replaceAll('臺', '台')
  const k = TYPE[r.building_type]
  const x = r.longitude && X(+r.longitude)
  const z = r.longitude && Y(+r.latitude)
  const m = (+r.transaction_date.slice(0, 4) - 2023) * 12 + +r.transaction_date.slice(5, 7) - 12
  const total = +r.total_price_ntd
  const unit = +r.price_per_sqm
  const park = +r.parking_price_ntd || 0
  const blind = +r.parking_count > 0 && !park
  const size = (unit && !blind ? (total - park) / unit : +r.building_area_sqm) / PING
  const lot = +r.parking_area_sqm || 0
  const mixed = +r.parking_count > 0 && !blind && !lot
  const net = blind || mixed ? r1((+r.building_area_sqm - lot) / PING) : size // 車位的價錢沒分開寫的，總面積含車位，有寫車位幾坪的要扣掉。mixed：有寫車位價錢、沒寫車位幾坪的，來源的每坪是連車位的錢除以連車位的坪數，不能用
  let best = null
  let near = Infinity
  for (const i of /^(新竹市|嘉義市)$/.test(at) ? city(at) : [name.get(at + r.township_name.replaceAll('臺', '台'))])
    for (const y of index[i][1] ? [r.completion_date.slice(0, 7)] : [+r.completion_date.slice(0, 4) || 0])
      for (const w of want.get(key(i, k === 'h', y, m, Math.round(total / 1e4), +r.bedroom_count || 0)) ?? []) {
        if (w.used || (w.g && !x)) continue
        const d = (w.g ? Math.hypot(w.g.x - x, w.g.z - z) : 0) + Math.min(...[size, net].map((v) => Math.abs((w.g ? w.s[2] : w.size) - v))) * 10
        if (d < near) {
          near = d
          best = w
        }
      }
  if (!best || near > 30) {
    far++
    continue
  }
  best.used = true
  found++
  if (blind && net < size) {
    best.s[best.g ? 2 : 3] = net
    fixed++
  }
  if (mixed) {
    best.s[best.g ? 2 : 3] = net
    best.s[best.g ? 5 : 6] = 0
    dull++
  }
  const room = rooms(r, best.s[best.g ? 2 : 3])
  inside += room.length > 0
  shares += room.length > 2
  const org = r.has_management_organization === 'true'
  const gap = r.nearest_door_plate_distance_m === '' ? null : +r.nearest_door_plate_distance_m
  if (best.g) {
    best.g.votes.push([m, org])
    if (k === 'h' && gap !== null) best.g.gap = Math.floor(gap)
    if (
      k !== 'h' &&
      crowd &&
      crowd.has(towns[best.i].c + towns[best.i].t + street(r.address.replace(r.county_name, '').replace(r.township_name, '')))
    ) {
      best.s[7] = 1
      packed++
    }
    if (room.length) {
      best.s[7] ??= 0
      best.s.push(...room)
    }
  } else best.s.push(org, gap === null ? null : Math.floor(gap), room[0] ?? 0)
}
// 同一個社區每一筆登錄的不一定一樣：看多數，一樣多就看最近的那一筆
let g1 = 0
let g2 = 0
let lone = 0
let homes = 0
for (const [f, d] of files) {
  for (const g of d.list) {
    const v = g.votes.sort((a, b) => b[0] - a[0])
    const yes = v.filter((o) => o[1]).length
    delete g.votes
    delete g.org
    if (v.length) g.org = yes * 2 === v.length ? v[0][1] : yes * 2 > v.length
    if (g.org) g1++
    else g2++
    if (g.k === 'h') {
      homes++
      lone += g.gap >= 15
    }
  }
  save(f, d)
}
save('rest.json', rest)
save('index.json', { ...read('index.json'), rooms: true }) // build.mjs 看這個知道跑過了
const left = [...want.values()].flat().filter((w) => !w.used).length
console.log(
  `對到 ${found} 筆，檔裡沒對到的 ${left} 筆，來源多的 ${far} 筆；有管理組織的社區 ${g1}、沒有的 ${g2}；同一層 3 戶以上的成交 ${packed} 筆；透天 ${homes} 個，離最近的門牌 15 公尺以上 ${lone} 個；算得出室內的 ${inside} 筆、公設比 ${shares} 筆，坪數扣掉車位的 ${fixed} 筆，每坪連車位一起算、不用的 ${dull} 筆`
)
if (left > found / 1000) throw new Error('沒對到的太多，來源和社區不是同一批')
