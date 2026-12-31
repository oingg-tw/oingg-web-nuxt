// 第二層「選社區」的資料：每個鄉鎮市區一個檔 → blocks/<縣市>-<鄉鎮>.json，和總表 blocks/index.json。
// blocks/ 不進版控（全國幾十 MB），上線的電腦要有；build.mjs 會把它放進 dist/。
// 做完接著跑 make-poi.mjs，把捷運站、醫院、嫌惡設施的位置放進每一區的檔；make-doors.mjs 放離最近的門牌幾公尺、管理組織、一層幾戶
// 沒有社區的區也有檔，只有街道和週邊，給放 Airbnb 的頁面看
// 用法：node scripts/estate/make/make-blocks.mjs <原始檔資料夾> [只做哪幾區，例如 板橋區]。資料夾裡有（沒有 sales.csv 的話，只補沒有社區的那幾區）：
//   sales.csv   實價登錄買賣（政府資料後台給的，一筆一列，有門牌坐標）
//   rest.csv    只有沒有 sales.csv 時才看：沒有門牌坐標的縣市的買賣，欄位同名、不用地址。只數筆數（blocks/rest.json），後面加「只算筆數」就不重畫地圖
//   communities.csv        公寓大廈管理組織名冊（政府資料後台整理）。只換名稱的話跑 names.mjs
//   gov-parking-deals.csv  只賣車位的成交（同上）
//   ways.ndjson 開放街圖的路、鐵路、水、公園、界線（osm-extract.py 從 Geofabrik 的台灣檔抽的）
import { file, json } from '../files.mjs'
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { X, Y, floorNo, n, push, registry, rows as read, street } from './names.mjs'
const [IN, ...ONLY] = process.argv.slice(2)
const FULL = existsSync(join(IN, 'sales.csv'))
const OUT = file('blocks/')
const SINCE = '2023-12'
const MONTHS = 36
const LEAST = 10
const r2 = (v) => Math.round(v * 100) / 100
const med = (a) => {
  const s = [...a].sort((x, y) => x - y)
  const l = s.length
  return l ? (l % 2 ? s[l >> 1] : (s[l / 2 - 1] + s[l / 2]) / 2) : null
}
const mode = (a) => {
  const m = new Map()
  for (const v of a) m.set(v, (m.get(v) ?? 0) + 1)
  return [...m].sort((p, q) => q[1] - p[1])[0][0]
}

/* ---------- 讀檔 ---------- */
const rows = (f) => (existsSync(join(IN, f)) ? read(join(IN, f)) : [])

const towns = json('towns.json').towns
const inRing = (r, x, y) => {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i]
    const [p, q] = r[j]
    if (b > y !== q > y && x < ((p - a) * (y - b)) / (q - b) + a) c = !c
  }
  return c
}
const inside = (t, x, y) => t.rings.reduce((c, r) => c !== inRing(r, x, y), false)
const boxOf = (l) => l.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9])
const meets = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]

const ways = []
const edges = new Map()
for await (const l of createInterface({ input: createReadStream(join(IN, 'ways.ndjson'), 'utf8'), crlfDelay: Infinity })) {
  const w = JSON.parse(l)
  if (/^b[78]$/.test(w[0])) push(edges, n(w[1]), w)
  else if (w[0][0] !== 'b') ways.push([...w, boxOf(w[2].flat())])
}
// 開放街圖寫錯或用台語拼的，照內政部的寫法
const EN = { 鹽埕區: 'yancheng', 民雄鄉: 'minxiong', 東港鎮: 'donggang', 琉球鄉: 'liuqiu', 旗津區: 'qijin', 蘭嶼鄉: 'lanyu', 中正區: 'zhongzheng' }
const COUNTY = {
  台北市: 'taipei',
  新北市: 'new-taipei',
  桃園市: 'taoyuan',
  台中市: 'taichung',
  台南市: 'tainan',
  高雄市: 'kaohsiung',
  基隆市: 'keelung',
  新竹市: 'hsinchu-city',
  新竹縣: 'hsinchu',
  苗栗縣: 'miaoli',
  彰化縣: 'changhua',
  南投縣: 'nantou',
  雲林縣: 'yunlin',
  嘉義市: 'chiayi-city',
  嘉義縣: 'chiayi',
  屏東縣: 'pingtung',
  宜蘭縣: 'yilan',
  花蓮縣: 'hualien',
  台東縣: 'taitung',
  澎湖縣: 'penghu',
  金門縣: 'kinmen',
  連江縣: 'lienchiang'
}
// 地圖檔裡的界線（簡化過的），開放街圖沒有那一區時用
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
for (const [i, t] of towns.entries()) {
  const l = edges.get(t.t) ?? []
  const e = l.length === 1 ? l[0] : l.find((w) => w[2].some((r) => inRing(r, ...t.x)))
  t.i = i
  t.rings = e?.[2] ?? flat(t.d)
  t.box = boxOf(t.rings.flat())
  t.sales = []
  t.lost = []
  t.slug = `${COUNTY[t.c]}/${
    EN[t.t] ??
    e?.[3]?.en
      .replace(/ (District|Township|City|Town)$/, '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/ /g, '-')
  }`
  if (!/^[a-z-]+\/[a-z-]+$/.test(t.slug)) throw new Error(`${t.c}${t.t} 的英文名不能當網址：${t.slug}`)
}
if (new Set(towns.map((t) => t.slug)).size !== towns.length) throw new Error('有兩區網址一樣')
const byName = new Map(towns.map((t) => [t.c + t.t, t]))
const WHOLE = /^(新竹市|嘉義市)$/ // 這兩個市的來源只寫整個市，用坐標分區

/* ---------- 買賣：門牌、坪數、每坪、車位 ---------- */
const TYPE = { apartment: 'p', mid_rise: 'e', high_rise: 'e', studio: 'e', townhouse: 'h' }
const monthNo = (d) => (+d.slice(0, 4) - 2023) * 12 + +d.slice(5, 7) - 12 // 2023-12 是 0
const spots = new Map()
let all = 0
let last = ''
for await (const r of rows(FULL ? 'sales.csv' : 'rest.csv')) {
  if (r.transaction_date < SINCE) continue
  all++
  const c = n(r.county_name)
  const x = r.longitude && X(+r.longitude)
  const y = r.longitude && Y(+r.latitude)
  const m = monthNo(r.transaction_date)
  if (m >= MONTHS) throw new Error(`有 ${r.transaction_date} 的成交，MONTHS 要改`)
  if (r.transaction_date > last) last = r.transaction_date
  const t = WHOLE.test(c) ? (x ? towns.find((t) => t.c === c && inside(t, x, y)) : null) : byName.get(c + n(r.township_name))
  if (!t) {
    if (!WHOLE.test(c)) throw new Error(`對不到的鄉鎮：${c}${r.township_name}`)
    continue
  }
  const unit = +r.price_per_sqm
  const park = +r.parking_count > 0
  const pp = +r.parking_price_ntd || 0
  const blind = park && !pp
  const total = +r.total_price_ntd
  const lost = !x || !inside(t, x, y) // 沒有坐標，或坐標掉到別區去
  if (!lost && pp && +r.parking_count) push(spots, `${Math.floor(x / 5)},${Math.floor(y / 5)}`, pp / +r.parking_count / 1e4)
  const k = TYPE[r.building_type]
  const size = (blind ? +r.building_area_sqm : unit ? (total - pp) / unit : +r.building_area_sqm) / 3.305785
  const s = [
    m,
    k === 'h' || lost ? 0 : floorNo(r.floor_label),
    Math.round(size * 10) / 10,
    +r.bedroom_count || 0,
    Math.round(total / 1e4),
    blind || !unit ? 0 : Math.round((unit * 3.305785) / 1e3) / 10,
    park ? Math.round(pp / 1e4) || -1 : 0
  ]
  if (lost) {
    t.lost.push({ k, y: r.completion_date, s })
    continue
  }
  t.sales.push({
    a: street(r.address.replace(r.county_name, '').replace(r.township_name, '')).replace(/(\d+)號.*$/, '$1號'),
    y: r.completion_date,
    k,
    n: +r.total_floors || 0,
    x,
    z: y,
    s
  })
}

/* ---------- 名冊：組織名稱與它管的門牌 ---------- */
const R = await registry(join(IN, 'communities.csv'))

/* ---------- 底圖 ---------- */
// 簡化（Douglas-Peucker），容許 e
const dp = (p, e) => {
  if (p.length < 3) return p
  let m = 0
  let at = 0
  const [a, b] = [p[0], p.at(-1)]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9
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
const path = (p, z = '') =>
  p.length < 2
    ? ''
    : `M${p[0].map(r2)}` +
      p
        .slice(1)
        .map((q, i) => `l${r2(r2(q[0]) - r2(p[i][0]))},${r2(r2(q[1]) - r2(p[i][1]))}`)
        .join('') +
      z
const area = (p) =>
  Math.abs(
    p.reduce((s, [x, y], i) => {
      const [a, b] = p[(i + 1) % p.length]
      return s + x * b - a * y
    }, 0)
  ) / 2
// 大河、水庫切到這一區的範圍，不要整條帶著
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

// 只賣車位的也算進車位行情；親友、員工這類特殊關係和持分的不是行情
for await (const r of rows('gov-parking-deals.csv'))
  if (r.交易 === '買賣' && r.經度 && +r.車位數 && r.年月 >= SINCE && !/親友|親屬|二親等|員工|關係人|特殊|瑕疵|債|持分|機車/.test(r.備註))
    push(spots, `${Math.floor(X(+r.經度) / 5)},${Math.floor(Y(+r.緯度) / 5)}`, +r.總價或月租_元 / +r.車位數 / 1e4)
const cell = [...spots].filter(([, a]) => a.length >= 10).map(([k, a]) => [...k.split(',').map(Number), Math.round(med(a))])

if (!ONLY.length && FULL) rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const index = FULL ? {} : JSON.parse(readFileSync(new URL('index.json', OUT), 'utf8')).towns
const inns = json('dots.json')
let bytes = 0
let most = [0, '']
let flats = 0
let got = 0
let deals = 0
let gotDeals = 0
let twice = 0
for (const t of towns) {
  if ((ONLY.length && !ONLY.includes(t.t)) || (!FULL && index[t.i][1])) continue
  // 同一天完工、相距 120 公尺內連成一串的門牌算一個社區；透天一個門牌一個
  const groups = []
  for (const l of Map.groupBy(t.sales, (r) => (r.y && r.k !== 'h' ? r.y : `${r.a}|${r.x},${r.z}`)).values()) {
    const left = new Set(l)
    while (left.size) {
      const s = [left.values().next().value]
      left.delete(s[0])
      for (let i = 0; i < s.length; i++)
        for (const o of left)
          if (Math.hypot(o.x - s[i].x, o.z - s[i].z) < 1.2) {
            s.push(o)
            left.delete(o)
          }
      groups.push(s)
    }
  }
  const none = groups.length < LEAST
  const list = none
    ? []
    : groups
        .map((s) => {
          const doors = [...new Set(s.map((r) => r.a))]
          const k = mode(s.map((r) => r.k))
          const y = s[0].y.slice(0, 7)
          const nm = k === 'h' ? '' : R.named(t.c + t.t, doors) || (y && R.close(t.c + t.t, s, +y.slice(0, 4)))
          const sales = s.map((r) => r.s).sort((p, q) => q[0] - p[0])
          if (k === 'e') {
            flats++
            deals += s.length
            if (nm) {
              got++
              gotDeals += s.length
            }
          }
          return {
            a: mode(s.map((r) => r.a)),
            ...(nm && { nm }),
            ...(doors.length > 1 && { o: doors.length }),
            k,
            n: Math.max(...s.map((r) => r.n)),
            ...(y && { y }),
            x: r2(s.reduce((q, r) => q + r.x, 0) / s.length),
            z: r2(s.reduce((q, r) => q + r.z, 0) / s.length),
            s: sales
          }
        })
        .filter(function (g) {
          const key = [g.a, g.y, g.k, g.x, g.z].join('|')
          const old = this.get(key)
          if (!old) return this.set(key, g)
          old.s = [...old.s, ...g.s].sort((p, q) => q[0] - p[0])
          twice++
        }, new Map())
        .sort((a, b) => b.s.length - a.s.length) // 同一個門牌、同一年月完工、同一種、同一點的是同一個，只是完工寫的日子不一樣
  if (FULL) index[t.i] = [t.slug, list.length, t.sales.length, t.lost.length]
  else if (index[t.i][0] !== t.slug) throw new Error(`${t.t} 的網址跟原來的不一樣`)
  // 一開始看哪裡：最外圍的百分之一不算，山裡那一兩戶才不會把整張圖拉遠
  // 沒有社區的看民宿在哪裡，民宿也沒幾家的看整區；金門、馬祖的點在地圖上移過，不拿來用
  const pts = !none
    ? list
    : inns[t.i].length < 20 || /金門|連江/.test(t.c)
      ? t.rings.flat().map(([x, z]) => ({ x, z }))
      : inns[t.i].flatMap((x, j, l) => (j % 2 ? [] : [{ x, z: l[j + 1] }]))
  const side = (k) => {
    const v = pts.map((g) => g[k]).sort((a, b) => a - b)
    const c = Math.floor(v.length / 100)
    return [v[c], v[v.length - 1 - c]]
  }
  const [x1, x2] = side('x')
  const [y1, y2] = side('z')
  const grow = (a, b, min) => {
    const add = Math.max(3, (min - (b - a)) / 2)
    return [a - add, b + add]
  }
  const [bx1, bx2] = grow(x1, x2, 16)
  const [by1, by2] = grow(y1, y2, 16)
  const box = [bx1, by1, bx2, by2].map(r2)
  const wide = [box[0] - 10, box[1] - 10, box[2] + 10, box[3] + 10]
  const road = { big: '', mid: '', small: '' }
  const KIND = { r2: 'big', r1: 'mid', r0: 'small' }
  const names = new Map()
  let water = ''
  let park = ''
  let rail = ''
  for (const [k, name, rings, b] of ways) {
    if (!meets(b, wide)) continue
    if (KIND[k]) {
      const p = dp(rings[0], 0.03)
      road[KIND[k]] += path(p)
      if (name && k !== 'r0') {
        const len = p.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0)
        const m = p[p.length >> 1]
        if (len > 0.8 && inside(t, ...m)) {
          const o = names.get(name) ?? names.set(name, { big: 0, l: [] }).get(name)
          o.big ||= k === 'r2' ? 1 : 0
          o.l.push([m, len])
        }
      }
    } else if (k === 'rail') rail += path(dp(rings[0], 0.03))
    else
      for (const r of rings) {
        const p = dp(cut(r, wide), 0.06)
        if (p.length < 4 || area(p) < (k === 'park' ? 0.1 : 0.2)) continue
        if (k === 'park') park += path(p, 'z')
        else water += path(p, 'z')
      }
  }
  const ring = t.rings
    .filter((r) => meets(boxOf(r), wide))
    .map((r) => path(dp(r, 0.05), 'z'))
    .join('')
  const cells = cell.filter(([x, y]) => meets([x * 5, y * 5, x * 5 + 5, y * 5 + 5], box))
  const q = cells.map((c) => c[2]).sort((a, b) => a - b)
  const step = [0.25, 0.5, 0.75].map((p) => Math.round((q[Math.floor(q.length * p)] ?? 0) / 10) * 10)
  const out = JSON.stringify({
    i: t.i,
    box,
    ring,
    road,
    names: [...names].map(([name, o]) => [
      n(name),
      o.big,
      o.l
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map((l) => l[0].map(r2))
    ]),
    water,
    park,
    rail,
    poi: {},
    ...(cells.length > 3 && { spots: cells, step }),
    list
  })
  writeFileSync(new URL(t.slug.replace('/', '-') + '.json', OUT), out)
  bytes += out.length
  if (out.length > most[0]) most = [out.length, t.t]
}
if (!ONLY.length && FULL) writeFileSync(new URL('index.json', OUT), JSON.stringify({ last, towns: index }))
// 沒有社區的區也數得出幾筆成交符合：{ 第幾區: [[房子, 完工年, 第幾個月, 坪數, 房數, 總價, 每坪]…] }
if (all && (FULL ? !ONLY.length : true))
  writeFileSync(
    new URL('rest.json', OUT),
    JSON.stringify(
      Object.fromEntries(
        towns
          .filter((t) => !index[t.i][1] && t.lost.length + t.sales.length)
          .map((t) => [
            t.i,
            [...t.lost, ...t.sales].map(({ k, y, s: [m, , size, beds, total, unit] }) => [k, +y.slice(0, 4) || 0, m, size, beds, total, unit])
          ])
      )
    )
  )
console.log(
  `合併重複列的 ${twice} 個；成交 ${all} 筆，到 ${last}；有社區的 ${Object.values(index).filter((v) => v[1]).length} 區，社區 ${Object.values(index).reduce((a, v) => a + v[1], 0)} 個，沒有坐標 ${towns.reduce((a, t) => a + t.lost.length, 0)} 筆`
)
console.log(
  `檔案 ${(bytes / 1e6).toFixed(1)} MB，最大 ${most[1]} ${(most[0] / 1e6).toFixed(2)} MB；${R.say}；電梯社區有名稱 ${((got / flats) * 100).toFixed(0)}%，占成交 ${((gotDeals / deals) * 100).toFixed(0)}%`
)
