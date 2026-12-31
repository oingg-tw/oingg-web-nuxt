// 安盈選家（home.oingg.com）、安盈收租（estate.oingg.com）、安盈轉租（lease.oingg.com）的資料檔：shared/data/estate/、scripts/estate/data/ → dist/home/、dist/estate/、dist/lease/。用法：node scripts/estate/build.mjs && node scripts/sites/export.mjs（後面那一支放網頁，只改畫面的時候跑它就好）
// scripts/estate/data/ 不在版控裡，沒有就先跑 make/make-blocks.mjs
import { createHash } from 'node:crypto'
import { brotliCompressSync, constants } from 'node:zlib'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { file, json } from './files.mjs'
import { apart } from './make/apart.mjs'
import { baseMap } from './make/base.mjs'
import { edge } from './make/geo.mjs'
import { leaseFile, period } from './make/lease.mjs'
import { zoneAt, zonesOf } from './make/zoning.mjs'
import { APART, FAR, FLOOD_SIM, MAPPED, islands, STOPS, WALK, YEAR, notch } from '../../app/utils/estate/ways.ts'
const DIST = new URL('../../dist/', import.meta.url)
const SITES = ['home', 'estate', 'lease']
const DEALS = ['home', 'estate'] // 看成交的；安盈轉租看的是租約
const out = (site, f, t) => writeFileSync(new URL(`${site}/${f}`, DIST), t)
if (!existsSync(file('risk/'))) throw new Error('沒有 data/risk/，先跑 node scripts/estate/make/make-risk.mjs <原始檔資料夾>')
if (!existsSync(file('hazards/zoning-1.webp')))
  throw new Error('沒有看全台的災害圖，先跑 node scripts/estate/make/make-hazards.mjs（make-salt.mjs、make-zones.mjs 之後）')
if (!readFileSync(file('risk/taipei-neihu.json'), 'utf8').includes('"salt"'))
  throw new Error('沒有海砂屋，先跑 node scripts/estate/make/make-salt.mjs <名冊>（make-risk.mjs 重跑過就要再跑）')
if (!existsSync(file('blocks/index.json'))) throw new Error('沒有 data/blocks/，先跑 node scripts/estate/make/make-blocks.mjs <原始檔資料夾>')
if (!existsSync(file('schools/'))) throw new Error('沒有 data/schools/，先跑 node scripts/estate/make/make-schools.mjs <原始檔資料夾>')
if (!existsSync(file('walk/'))) throw new Error('沒有 data/walk/，先跑 python scripts/estate/make/make-walk.py <taiwan.osm.pbf>')
const freeway = json('freeway.json')
const index = json('blocks/index.json')
const all = json('towns.json')
const ZONED = new Set(all.towns.flatMap((t, i) => (MAPPED[t.c] ? [`${index.towns[i][0].replace('/', '-')}.json`] : []))) // 有都市計畫分區圖的。分區畫在災害的檔裡，打開才讀
apart(all.towns)
// s：[網址, 幾個社區（0 是沒有這一頁）, 幾筆成交（數不出來是 null）, 幾筆沒有坐標]
const rest = json('blocks/rest.json')
all.towns.forEach((t, i) => {
  if ('s' in t) throw new Error('towns.json 已經有 s，會被蓋掉')
  t.s = index.towns[i]
  const [, n, , lost] = t.s
  if (!n) {
    t.s[2] = rest[i]?.length ?? (t.s[2] + lost ? null : 0)
  }
})
// 網頁在伺服器上要用的（每一區的網址、幾個社區），進版控：data/blocks/ 只有這台電腦有
writeFileSync(file('places.json'), JSON.stringify(all.towns.map((t) => t.s.slice(0, 3))) + '\n')
for (const s of SITES) {
  rmSync(new URL(s, DIST), { recursive: true, force: true })
  mkdirSync(new URL(s, DIST), { recursive: true })
}
// 每一筆成交濃縮成六個位元組，照 towns 的順序排，選區的地圖才能照條件數筆數（map.js 的 tally 照這個拆）：
// 房子與幾房 4 位、是不是近一年 1 位、總價是拉桿的第幾格 6 位、屋齡 6 位、坪數 7 位、每坪是拉桿的第幾格 8 位。沒有寫的：總價、屋齡是 63，每坪是 255。
// 第五個是 1、2 有、沒有管理組織，加上 4 可能獨棟、8 是透天但查不到離門牌多遠；第六個是室內幾坪，0 是算不出來
const sales = all.towns.map((t, i) =>
  !t.s[1]
    ? (rest[i] ?? [])
    : json(`blocks/${t.s[0].replace('/', '-')}.json`).list.flatMap((g, j) =>
        g.s.map(([m, , size, beds, total, unit, , , room]) => [g.k, +(g.y ?? '').slice(0, 4), m, size, beds, total, unit, g.org, g.gap, room, j])
      )
)
// 總價、每坪的拉桿在這個地方從哪一格到哪一格：[總價, 總價, 每坪, 每坪]，最便宜的 2% 到九成五。成交不到 30 筆的看不出來，用全台的
const ends = (l) =>
  [
    ['total', 5],
    ['unit', 6]
  ].flatMap(([k, i]) => {
    const a = l
      .map((s) => s[i])
      .filter(Boolean)
      .sort((x, y) => x - y)
    const s = STOPS[k]
    const at = (p) => a[Math.floor((a.length - 1) * p)]
    return a.length < 30 ? [] : [s.findLast((v) => v <= at(0.02)) ?? s[0], s[notch(s, at(0.95))] ?? s.at(-1)]
  })
all.l = ends(sales.flat())
const span = (l) => {
  const e = ends(l)
  return e.length === 4 ? e : undefined
}
all.towns.forEach((t, i) => {
  t.l = span(sales[i])
})
for (const c of all.county) c.l = span(sales.filter((_, i) => all.towns[i].c === c.c).flat())
// homes：照同一個順序，每一筆是那一區的第幾個社區（沒有門牌位置的是 -1），下面的 near/ 用
const homes = []
const packed = sales.flatMap((l) =>
  l
    .map(([k, y, m, size, beds, total, unit, org, gap, room, home = -1]) => [
      (((('eph'.indexOf(k) * 5 + Math.min(4, beds)) * 2 + (m >= 24)) * 2 ** 27 +
        (total ? notch(STOPS.total, total) : 63) * 2 ** 21 +
        (y ? Math.min(56, Math.max(0, YEAR - y)) : 63) * 2 ** 15 +
        Math.min(71, Math.floor(size)) * 2 ** 8 +
        (unit ? notch(STOPS.unit, unit) : 255)) *
        16 +
        (k !== 'h' ? 0 : (gap ?? null) === null ? 8 : gap >= APART ? 4 : 0) +
        (org === true ? 1 : org === false ? 2 : 0)) *
        128 +
        Math.min(71, Math.floor(room ?? 0)),
      home
    ])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([v, home]) => {
      homes.push(home)
      return v
    })
)
if (!json('blocks/index.json').worth) throw new Error('data/blocks/ 還沒有成交行情，先跑 node scripts/estate/make/make-worth.mjs')
if (!json('blocks/index.json').homes) throw new Error('data/blocks/ 還混著辦公大樓，先跑 node scripts/estate/make/make-use.mjs <買賣檔>')
if (!json('blocks/index.json').rooms)
  throw new Error('data/blocks/ 還沒有跟鄰居有關的那幾樣和室內坪數，先跑 node scripts/estate/make/make-doors.mjs <原始檔資料夾>')
if (packed.length !== all.towns.reduce((n, t) => n + t.s[2], 0)) throw new Error('成交的筆數跟總表不一樣')
const planes = Buffer.alloc(packed.length * 6)
packed.forEach((v, i) => {
  const w = Math.floor(v / 2048)
  for (let b = 0; b < 4; b++) planes[b * packed.length + i] = (w >>> (24 - b * 8)) & 255
  planes[4 * packed.length + i] = Math.floor(v / 128) % 16
  planes[5 * packed.length + i] = v % 128
}) // 同一種位元組放一起，壓縮後小三成
// 一塊範圍的外框 [左, 上, 右, 下]，先算好放進檔裡：不在畫面上的，手機就不用找哪裡寫得下年份。路徑是 M 起點，後面 l 每一段加上去
const bounds = (p) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  let x = 0
  let y = 0
  for (const [, c, u, v] of p.matchAll(/([Ml]?)(-?\d+),(-?\d+)/g)) {
    ;[x, y] = c === 'M' ? [+u, +v] : [x + +u, y + +v]
    b[0] = Math.min(b[0], x)
    b[1] = Math.min(b[1], y)
    b[2] = Math.max(b[2], x)
    b[3] = Math.max(b[3], y)
  }
  if (!b.every(Number.isFinite)) throw new Error('淹水範圍的路徑讀不懂：' + p.slice(0, 40))
  return b
}
// 有不對的就不出檔：地政機關的造字（沒有通用的碼位，畫面上是空框）、名稱裡有人名、少了欄位的成交、沒有名稱或位置的設施
const PERSON = /負責人|先生|女士|[<>?%]|等[\d一二三四五六七八九十]+[人戶名位]/
for (const f of readdirSync(file('blocks/'))) {
  const raw = readFileSync(file('blocks/' + f), 'utf8')
  const w = raw.match(/.{0,12}[\p{Co}\uFFFD].{0,12}/u)
  if (w) throw new Error(`data/blocks/${f} 有顯示不出來的字：${w[0]}`)
  if (/^(index|rest)\./.test(f)) continue
  const d = JSON.parse(raw)
  const bad =
    d.list.find(
      (g) =>
        !g.a ||
        PERSON.test(g.a + (g.nm ?? '')) ||
        !Number.isFinite(g.x + g.z) ||
        !g.s.length ||
        g.s.some((s) => s.length < 7 || s.length > 11 || s.includes(null) || s[4] < 0 || s[8] > s[2] + 0.2 || s[9] >= s[8])
    ) ??
    Object.values(d.poi)
      .flat()
      .find(([a, x, z, l]) => !a || /[<>&]/.test(a) || !Number.isFinite(x + z) || (l && (l.length < 6 || l.length % 2 || !l.every(Number.isFinite))))
  if (bad || !d.ring) throw new Error(`data/blocks/${f} 的內容不對：${JSON.stringify(bad ?? '沒有範圍').slice(0, 160)}`)
}
// 每個社區離每一種嫌惡設施最近的那一個走路幾分鐘，出檔時先算好，手機不用一個一個比。公墓、工業區有範圍，量到最近的那一邊；在裡面是 0
const fars = (d) =>
  Object.fromEntries(
    Object.entries(d.poi)
      .filter(([k]) => FAR.has(k))
      .map(([k, l]) => {
        const n = []
        const m = []
        const i = []
        for (const g of d.list) {
          let far = Infinity
          let best
          for (const p of l) {
            const v = p[3] ? edge(p[3], g.x, g.z) : (p[1] - g.x) ** 2 + (p[2] - g.z) ** 2
            if (v < far) {
              far = v
              best = p[0]
            }
          }
          if (!n.includes(best)) n.push(best)
          m.push(Math.floor((Math.round(Math.sqrt(far) * 10) * 10) / WALK))
          i.push(n.indexOf(best))
        }
        return [k, { m, i, n }]
      })
  )
const far = {}
// 看全台的時候也能照設施篩：每一筆成交（sold.bin 的順序）、每一份租約（let.bin 的順序）走路到最近的那一個幾分鐘，一種設施一個檔，一筆一個位元組，打開那一種才讀。
// 255 附近沒有，254 附近沒有的嫌惡設施（算夠遠），253 不知道：沒有門牌位置，或那個縣市沒有公布停車場、那一帶的車位沒有價錢。車位價格是幾十萬。外國客景點每一種旅客各一個檔
const NONE = 255
const AWAY = 254
const BLIND = 253
const least = { near: [], let: [] }
const lots = new Set(all.towns.filter((t) => json(`blocks/${t.s[0].replace('/', '-')}.json`).poi.lot).map((t) => t.c))
const drawn = json('visitors.json')
const KIN = [
  ...new Set(
    readdirSync(file('walk/'))
      .filter((f) => f.endsWith('.json'))
      .flatMap((f) => Object.keys(json('walk/' + f)))
  ),
  ...FAR
].filter((k) => !/^(seen|own|renew)$/.test(k)) // 都更案只看位置，不拿來篩
// 一區的每一個社區（或有租約的門牌），每一種設施的那個位元組
function bytes(d, walk, away, lots) {
  const spot = new Map((d.spots ?? []).map(([x, y, v]) => [`${x},${y}`, v]))
  const out = {}
  const of = (k, f) => {
    out[k] = d.list.map(f)
  }
  for (const k of KIN)
    if (FAR.has(k)) of(k, (_, i) => (away[k] ? Math.min(BLIND - 1, away[k].m[i]) : k === 'indu' && !d.zoning ? BLIND : AWAY))
    else of(k, (_, i) => (k === 'lot' && !lots ? BLIND : Math.min(NONE, walk[k]?.m[i] ?? NONE)))
  of('spot', (g) => {
    const v = spot.get(`${Math.floor(g.x / 5)},${Math.floor(g.z / 5)}`)
    return v ? Math.min(BLIND - 1, Math.ceil(v / 10)) : BLIND
  })
  of('zoning', (_, i) => (!d.zoning ? BLIND : typeof d.zoning[i] === 'number' ? d.zoning[i] : 0)) // 在哪一種分區
  for (let n = 0; n <= drawn.lands.length; n++) {
    const on = (walk.seen ?? []).filter((w) => Math.round(drawn.list.find((o) => o.n === w.n).p[n]) >= 5)
    of(`seen${n}`, (_, i) => Math.min(NONE, ...on.map((w) => w.m[i] ?? NONE)))
  }
  return out
}
// 國小、國中的學區：全台哪幾所算一組編一個號碼（schools.json），看全台也能照一所學校數。一筆成交、一份租約兩個位元組，第幾組加 1，0 是不知道
const LEVELS = ['el', 'jr']
const zones = Object.fromEntries(LEVELS.map((k) => [k, { s: [], of: [], at: new Map() }]))
function grouped(k, o) {
  const { s, of, at } = zones[k]
  const number = (list, v, key = v.join()) => {
    if (!at.has(key)) at.set(key, list.push(v) - 1)
    return at.get(key)
  }
  const school = o.s.map((v) => number(s, v))
  const group = o.of.map((l) => l.map((i) => school[i]).sort((a, b) => a - b)).map((l) => number(of, l, `of ${l}`))
  return o.m.map((i) => (i < 0 ? 0 : group[i] + 1))
}
const zoned = (d) => Object.fromEntries(LEVELS.map((k) => [k, d.district?.[k] ? grouped(k, d.district[k]) : d.list.map(() => 0)]))
// 每一區有幾個都更案。檔裡多收了隔壁兩公里，照案子自己寫的那一區數
const plans = all.towns.map((t, i) => json(`blocks/${t.s[0].replace('/', '-')}.json`).poi.renew?.filter((p) => p[4].t === i).length || undefined)
// 一種設施在全台的位置，一百公尺一格，圖上畫小點：[x, y, x, y…]。離島照選區的地圖移過位置
const spread = {}
function pins(d, t) {
  const [f, x, y, u, v] = islands(t)
  for (const [k, l] of [...Object.entries(d.poi), ['spot', (d.spots ?? []).map(([a, b]) => [0, a * 5 + 2.5, b * 5 + 2.5])]])
    for (const [, a, b] of l) (spread[k] ??= new Set()).add(`${Math.round((a - x) * f + u)},${Math.round((b - y) * f + v)}`)
}
// 地圖拉遠了合成圈，圈的中心在這裡先挑好，手機只要把數字加起來：成交（租約）多的當中心，隔 gap 像素以上。第一級是一像素 2 ** -3.5 單位，每一級遠 1.4 倍，中心從上一級的裡面挑，排在前面
// at：[x, z, x, z…]，前面幾個就是遠幾級的中心；up：上一級的每一個併進下一級的哪一個；r：第一級的每一個社區離中心最遠多少
function rings(list, gap) {
  let l = list.map((g) => ({ x: g.x, z: g.z, n: g.s.length })).sort((a, b) => b.n - a.n || a.x - b.x || a.z - b.z)
  const levels = []
  const start = l
  for (let z = -3.5; z <= 3; z += 0.5) {
    const r = gap * 2 ** z
    const grid = new Map()
    const on = []
    for (const g of l) {
      let b
      let m = r * r
      const u = Math.floor(g.x / r)
      const v = Math.floor(g.z / r)
      for (let i = -1; i < 2; i++)
        for (let j = -1; j < 2; j++)
          for (const c of grid.get(`${u + i},${v + j}`) ?? []) {
            const d = (c.x - g.x) ** 2 + (c.z - g.z) ** 2
            if (d < m) {
              m = d
              b = c
            }
          }
      if (!b) {
        on.push((b = { x: g.x, z: g.z, n: 0, from: g }))
        const k = `${u},${v}`
        if (grid.has(k)) grid.get(k).push(b)
        else grid.set(k, [b])
      }
      b.n += g.n
      g.to = b
    }
    levels.push(on)
    l = [...on].sort((a, b) => b.n - a.n || a.x - b.x || a.z - b.z)
  }
  // 排順序：留到越遠的越前面，前幾個就是那一級的中心
  for (let i = levels.length - 1; i >= 0; i--) {
    levels[i].sort((a, b) => (b.to?.from === b) - (a.to?.from === a) || (a.to?.from === a ? a.to.i - b.to.i : b.n - a.n))
    levels[i].forEach((c, j) => {
      c.i = j
    })
  }
  if (start.some((g) => Math.hypot(g.to.x - g.x, g.to.z - g.z) > gap * 2 ** -3.5)) throw new Error('有社區離圈的中心太遠')
  return {
    r: Math.ceil(gap * 2 ** -3.5 * 10) / 10,
    at: levels[0].flatMap((c) => [c.x, c.z].map((v) => Math.round(v * 10) / 10)),
    up: levels.slice(0, -1).map((on) => on.map((c) => c.to.i))
  }
}
// 沒讀進來的那幾區也畫得出街道：10 公里一格一個檔，小路另外放（s 結尾，放很大才讀）；拉遠了讀全台的大路和河，一個檔
const under = baseMap()
all.base = [...under.tiles.keys()]
// 下載整個城市：每一區壓縮後幾 KB（s 的第五個）、每個縣市的版本（county 的 v，內容有變就會變）。手機照版本知道有沒有新的
const FORM = 3 // 社區檔的欄位改了、網頁讀不懂以前下載的，就加一，舊的會當作沒有下載
const weigh = (t) => Math.ceil(brotliCompressSync(t, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length / 1000)
for (const site of SITES) {
  const inns = site !== 'home' // 登記的民宿、外國客景點，自己住的用不到
  const lets = site === 'lease'
  const to = (f) => new URL(`${site}/${f}`, DIST)
  if (!lets) out(site, 'sold.bin', planes)
  if (inns) {
    const v = json('visitors.json')
    out(site, 'visitors.json', JSON.stringify({ ...v, home: undefined, list: v.list.map((o) => ({ ...o, note: undefined, f: undefined })) }))
  } // 說明、最喜歡、台灣人的只有名單那一頁用
  mkdirSync(to('hazards/'), { recursive: true })
  for (const f of readdirSync(file('hazards/'))) if (FLOOD_SIM || !f.startsWith('flood')) cpSync(file('hazards/' + f), to(`hazards/${f}`))
  mkdirSync(to('risk/'), { recursive: true })
  for (const f of readdirSync(file('risk/'))) {
    const h = json('risk/' + f)
    if (h.been) h.been = h.been.map(([p, y, ...at]) => [p, y, bounds(p), ...at])
    if (ZONED.has(f)) h.zoning = zonesOf(json('blocks/' + f), h.at)
    writeFileSync(to('risk/' + f), JSON.stringify(h))
  }
  mkdirSync(to('base/'))
  out(site, 'base/far.json', JSON.stringify(under.far))
  for (const [k, { small, ...t }] of under.tiles) {
    out(site, `base/${k}.json`, JSON.stringify(t))
    out(site, `base/${k}s.json`, JSON.stringify({ small }))
  }
  // 每一區的檔加上走路幾分鐘
  const kb = {}
  const sums = {}
  const name = (t) => `${t.s[0].replace('/', '-')}.json`
  for (const d of ['walk/', lets ? 'lease/' : 'blocks/', ...(inns ? ['rents/'] : [])]) mkdirSync(to(d))
  const signed = {}
  const sold = []
  const rented = []
  for (const f of readdirSync(file('walk/'))) {
    if (f.endsWith('.bin')) {
      if (!f.endsWith('-renew.bin') && (inns || !/-(inn|seen\d+)\.bin$/.test(f))) cpSync(file('walk/' + f), to(`walk/${f}`))
      continue
    }
    const d = json('blocks/' + f)
    const { inn, seen, own, ...walk } = json('walk/' + f)
    if (existsSync(file('schools/' + f))) {
      d.district = json('schools/' + f)
      for (const [k, o] of Object.entries(d.district)) {
        if (o.m.length !== d.list.length || own?.[k]?.length !== d.list.length) throw new Error(`${f} 的學區是舊的，要重跑 make-schools.mjs、make-walk.py`)
        o.w = own[k]
        cpSync(file(`schools/${f.slice(0, -5)}-${k}.bin`), to(`walk/${f.slice(0, -5)}-zone-${k}.bin`))
      }
    }
    if (ZONED.has(f)) {
      d.risk = [...d.risk, 'zoning']
      d.zoning = d.list.map(zoneAt)
    }
    for (const k in walk) if (walk[k].m.length !== d.list.length) throw new Error(`${f} 的社區換過了，要重跑 make-walk.py`)
    sold.push(...d.list)
    if (lets) {
      const l = leaseFile(d, { ...walk, inn, seen }, f.slice(0, -5))
      if (d.zoning) l.zoning = l.list.map(zoneAt)
      signed[f] = l.list.reduce((n, g) => n + g.s.length, 0)
      rented.push(...l.list)
      const away = fars(l)
      const t = all.towns[d.i]
      const open = lots.has(t.c)
      out(site, 'lease/' + f, JSON.stringify({ ...l, far: away }))
      const rents = JSON.stringify(l.list.map((g) => [g.x, g.z, g.k, g.s.filter((s) => s[4]).map((s) => [s[5], s[3], s[4]])]).filter((g) => g[3].length))
      for (const s of ['estate', 'lease']) out(s, 'rents/' + f, rents) // 兩張試算的附近租多少（utils/estate/letting.ts 的 Leases）
      least.let[d.i] = { list: l.list, by: bytes(l, l.walk, away, open), zone: zoned(l) }
      least.near[d.i] = { list: d.list, by: bytes(d, { ...walk, inn, seen }, far[f], open), zone: zoned(d) }
      pins(d, t)
      continue
    } // 二房東的租金地圖
    const body = JSON.stringify({ ...d, far: (far[f] ??= fars(d)), walk: inns ? { ...walk, inn, seen } : walk })
    out(site, 'blocks/' + f, body)
    kb[f] = weigh(body)
    sums[f] = createHash('sha1').update(body).digest()
  }
  for (const f of ['metro.json', 'rail.json', 'hsr.json']) out(site, f, readFileSync(file(f), 'utf8'))
  out(site, 'freeway.json', JSON.stringify({ ...freeway, towns: undefined }))
  out(site, 'rings.json', JSON.stringify(lets ? { lease: rings(rented, 64) } : { sale: rings(sold, 96) }))
  // 沒有社區的縣市（基隆、宜蘭、連江）不用下載
  out(
    site,
    'towns.json',
    JSON.stringify({
      ...all,
      ...(lets && { lease: period }),
      county: all.county.map((c) => {
        if (lets) return c
        const l = all.towns.filter((t) => t.c === c.c)
        const sum = createHash('sha1')
        for (const t of l) sum.update(sums[name(t)])
        return l.some((t) => t.s[1]) ? { ...c, v: `${FORM}.${sum.digest('hex').slice(0, 8)}` } : c
      }),
      towns: all.towns.map((t, i) => ({
        ...t,
        j: freeway.towns[t.code] /* 附近的國道哪幾個時段會塞 */,
        v: plans[i] /* 都更案幾案 */,
        s: [...t.s, kb[name(t)] ?? 0, ...(lets ? [signed[name(t)]] : [])]
      }))
    })
  )
  if (inns) cpSync(file('dots.json'), to('dots.json'))
}
// 租約濃縮成六個位元組，一樣一種放一起：租什麼 2 位、房子 2 位、那裡一層有 3 戶以上 1 位、幾房 3 位；月租幾千（進位，255 是沒有寫）；坪數；屋齡（255 不知道）；樓層（0 地下，255 沒有寫或整棟）；管理組織（1 有、2 沒有）
{
  const up = (v, max = 254) => Math.min(max, Math.ceil(v))
  const rents = all.towns.flatMap((_, i) => least.let[i].list.flatMap((g, j) => g.s.map((s) => ({ g, s, i, j }))))
  const sold = []
  let n = 0
  all.towns.forEach((t, i) => {
    for (const end = n + (t.s[2] ?? 0); n < end; n++) sold.push([i, homes[n]])
  })
  if (sold.length !== homes.length) throw new Error('成交的筆數對不起來')
  const byte = [
    ({ g, s }) => (s[5] << 6) | ('eph'.indexOf(g.k) << 4) | (g.c ? 8 : 0) | Math.min(4, s[3]),
    ({ s }) => (s[4] ? up(s[4] / 1000) : 255),
    ({ s }) => Math.min(254, Math.floor(s[2] || 0)),
    ({ g }) => (g.y ? up(Math.max(0, YEAR - +g.y.slice(0, 4))) : 255),
    ({ s }) => (typeof s[1] === 'number' ? up(s[1]) : s[1].startsWith('地下') ? 0 : 255),
    ({ g }) => (g.org === true ? 1 : g.org === false ? 2 : 0)
  ]
  out('lease', 'let.bin', Buffer.from(byte.flatMap((f) => rents.map(f))))
  for (const s of SITES) for (const d of ['dots', s === 'lease' ? 'let' : 'near']) mkdirSync(new URL(`${s}/${d}/`, DIST))
  for (const k of Object.keys(least.near[0].by)) {
    const own = /^(inn|seen)/.test(k)
    const a = Buffer.from(sold.map(([i, j]) => (j < 0 ? BLIND : least.near[i].by[k][j])))
    const b = Buffer.from(rents.map(({ i, j }) => least.let[i].by[k][j]))
    for (const s of own ? ['estate'] : DEALS) out(s, `near/${k}.bin`, a)
    out('lease', `let/${k}.bin`, b)
  }
  const wide = (l) => Buffer.from(Uint16Array.from(l).buffer)
  for (const k of LEVELS) {
    const a = wide(sold.map(([i, j]) => (j < 0 ? 0 : least.near[i].zone[k][j])))
    for (const s of DEALS) out(s, `near/zone-${k}.bin`, a)
    out('lease', `let/zone-${k}.bin`, wide(rents.map(({ i, j }) => least.let[i].zone[k][j])))
  }
  for (const s of SITES) out(s, 'schools.json', JSON.stringify(Object.fromEntries(LEVELS.map((k) => [k, { s: zones[k].s, of: zones[k].of }]))))
  for (const [k, l] of Object.entries(spread))
    if (!/^(inn|mrt|rail|hsr)$/.test(k))
      for (const s of SITES)
        out(
          s,
          `dots/${k}.json`,
          JSON.stringify(
            [...l]
              .map((p) => p.split(',').map(Number))
              .sort((a, b) => a[0] - b[0] || a[1] - b[1])
              .flat()
          )
        )
}
console.log('dist/home、dist/estate、dist/lease 的資料檔好了，網頁還沒有：接著跑 node scripts/sites/export.mjs')
// 來源登錯時，地址裡夾過身分證字號和手機號碼（2026-12-29，長照站和殯葬設施共 4 筆）。寫好的檔裡有就停，只說哪個檔
for (const f of readdirSync(DIST, { recursive: true }))
  if (f.endsWith('.json') && /(?<![\dA-Za-z])[A-Za-z]\d{9}(?!\d)|(?<![\d.])09\d{2}-?\d{3}-?\d{3}(?!\d)/.test(readFileSync(new URL(f, DIST), 'utf8')))
    throw new Error(`dist/${f} 裡有像身分證字號或手機號碼的，不能上線`)
