// 第二層：一個鄉鎮市區裡的社區和週邊，每一頁走進一區都是這一層。條件比的是「成交過的房子」：同一筆成交要同時符合總價、坪數、房數、每坪，社區才亮
// 一區一個檔（make/make-blocks.mjs 算的）：list 社區 { a 門牌, nm 名稱, o 幾個門牌, k 大樓 e／公寓 p／透天 h, n 樓層, y 完工年月, x、z 位置, s 成交, gap 透天離最近的門牌幾公尺, org 有沒有管理組織, v 成交行情, odd、pre 哪幾筆是特殊交易、預售 }，一區的 trend 是每個月的行情（make/make-worth.mjs）；
// 一筆成交 [第幾個月（2023-12 是 0）, 樓層, 坪數, 房數, 總價, 每坪, 車位, 1 是那個門號有一層 3 戶以上, 室內幾坪, 其中陽台幾坪（0 是沒有分開寫）, 公設比 %]，總價與車位是萬元；室內是主建物加陽台，算不出來的就沒有後三個，公設比算不出來的沒有最後一個；車位 0 是沒有、-1 是有但價錢沒分開寫，這種每坪是 0
// 二房東走進去看的是租約（make/lease.mjs）：一個門牌一個，s 換成租約，第五個是月租、第六個是租什麼
import { APART, FAR, FEW, FLOOD_SIM, KINDS, REG, SITES, STOPS, TYPE, TYPES, WALK, WAYS, YEAR, fmt, from, int, renting, siteOf, sole, start, state } from './ways.js'
export { FAR, isDark, YEAR }
CanvasRenderingContext2D.prototype.roundRect ??= function (x, y, w, h) { this.rect(x, y, w, h) } // iOS 15 沒有圓角的方塊，畫直角的
// 圖層：名稱、地圖上的字、顏色。前面是「離它多近」，FAR 那幾個是嫌惡設施，「離它多遠以外」
export const LAYERS = { seen: ['外國客景點', '景', '#1c4e80'], inn: ['登記的民宿', '宿', '#8a4b1f'], mrt: ['捷運', '捷', '#2b6a99'], rail: ['火車站', '火', '#4a4a4a'], hsr: ['高鐵站', '鐵', '#a35200'], hosp: ['醫院', '醫', '#b0443a'], el: ['國小', '小', '#3b7a49'], jr: ['國中', '中', '#1f7774'], hi: ['高中', '高', '#6656a3'], care: ['日照中心', '日', '#a34d7c'], nurse: ['安養護理', '養', '#3a4699'], lot: ['停車場', 'P', '#4c6177'],
  tomb: ['殯葬設施', '殯', '#5a3247'], shrine: ['宮廟', '廟', '#5a3247'], gas: ['加油站', '油', '#5a3247'], sub: ['變電所', '變', '#5a3247'], tower: ['高壓電塔', '塔', '#5a3247'], waste: ['垃圾處理場', '垃', '#5a3247'], dirt: ['污染場址', '污', '#5a3247'], lpg: ['瓦斯分裝場', '瓦', '#5a3247'], sewage: ['污水處理廠', '水', '#5a3247'] }
export const TINY = new Set(['lot', 'tower', 'shrine', 'inn']) // TINY：太多了，沒放大時只畫小方塊
// 災害範圍：可以一起開，只畫出來，不當條件。範圍的檔打開才讀
export const RISKS = { flood: '淹水模擬', wet: '淹水紀錄', fault: '斷層', slide: '山崩', sink: '地層下陷', salt: '海砂屋' }
export const SPOTS = new Set(['salt']) // 一點一點的，不是一塊範圍
const DEEP = [['#a9cfe6', '#2f4d60'], ['#7db3d6', '#356a8c'], ['#4e8fbe', '#4489b5'], ['#2c6a9a', '#68add6'], ['#174468', '#a9d8f2']], RED = ['#b3123f', '#f08aa0'], HATCH = ['#8a3fb0', '#c99ae0'], SINK = ['#e07b18', '#f0a050'], SUNK = [.34, .55, .75]
export const TONE = { DEEP, RED, HATCH, SINK, SUNK } // 看全台的那張災害圖也用這一組（make/make-hazards.mjs）
export const inRisk = (g, k) => k === 'flood' ? g.f > 0 : k === 'fault' ? typeof g.q === 'string' : k === 'sink' ? g.s2 > 0 : k === 'wet' ? Array.isArray(g.e) : k === 'slide' && g.l > 0
const swatch = ([a, b], c = '', more = '') => `<i class="${c}" style="--a:${a};--b:${b}${more}"></i>`
export const riskMark = (k) => ({ flood: swatch(DEEP[2]), wet: swatch(DEEP[4], 'pt'), fault: swatch(RED, 'area'), slide: swatch(HATCH, 'hz'), sink: swatch(SINK, 'fade', ';--o:55%'), salt: swatch(RED, 'dia') })[k]
export const riskKey = (k, d) => ({
  flood: () => `淹水幾公尺 ${[.3, .5, 1, 2, 3].map((v, i) => `<span>${swatch(DEEP[i])}${v}${v === 3 ? '\u00a0以上' : ''}</span>`).join(' ')}`,
  // 看全台的那張圖沒有寫幾年，點和範圍合成一張
  wet: () => !d ? `${swatch(DEEP[4], 'pt')}五年內淹過的地方・${swatch(DEEP[4], 'past')}2004～2016 年淹過的範圍（台北市 1991～2026 年）` : `五年裡淹過幾年 <span>${swatch(DEEP[4], 'pt')}1 年</span> <span><i class="pt n" style="--a:${DEEP[4][0]};--b:${DEEP[4][1]}">3</i>3 年</span>${d.hazard?.been ? `<br>${swatch(DEEP[4], 'past')}${d.town?.c === '台北市' ? '1991～2026' : '2004～2016'} 年淹過的範圍` : ''}`,
  fault: () => `${swatch(RED, 'area')}活動斷層地質敏感區${d?.hazard?.fault ? `：${d.hazard.fault.map(([n]) => n).join('、')}` : ''}`,
  slide: () => `${swatch(HATCH, 'hz')}山崩與地滑地質敏感區`,
  sink: () => `一年下陷幾公分 ${['1～2', '2～3', '3\u00a0以上'].map((t, i) => `<span>${swatch(SINK, 'fade', `;--o:${SUNK[i] * 100}%`)}${t}</span>`).join(' ')}`,
  salt: () => `${swatch(RED, 'dia')}台北市列管的，沒列的不代表不是`
})[k]()
export const groupOf = (k) => FAR.has(k) ? 'far' : k in LAYERS || k === 'spot' ? 'near' : 'house'
const MONTHS = 36
export const med = (a) => { const s = a.filter((v) => v).sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : null }
const one = (v) => v === null ? null : Math.round(v * 10) / 10, whole = (v) => v === null ? null : Math.round(v)
export const DEAL = ['total', 'size', 'unit', 'age'], LETS = ['rent', 'size', 'age', 'lift', 'stairs'], house = () => renting() ? LETS : DEAL // 房子的條件：看全台、看一區是同一套，拿同一筆成交（二房東是同一份租約）來比
const on = () => state.on[from()]
const high = (v) => v ? `${v} 樓以下` : '不要'
export const liftOf = (g) => g.k === 'e' ? 'lift' : 'stairs', storey = (v) => typeof v === 'number' ? v : v.startsWith('地下') ? 0 : Infinity // 沒寫樓層的，選了幾樓以下就不算
// 二房東的租金地圖：正在看租約，不是買賣。kind：租什麼；分租和套房沒有「幾房」（寫的是整戶有幾房）
export const leasing = () => state.way === 'blocks' && renting(), CELLS = .075, kind = () => state.block.kind ?? 0, roomed = () => !renting() || !kind()
// 坪數看哪一種：權狀（含公設）或室內。租約只有一種
export const inner = () => state.block.inner && !renting()
// 好幾個門牌合起來的月租：不到 10 份、或同一個門牌占了三分之一以上，不當行情
const fair = (l) => { const n = l.reduce((s, g) => s + g.now.length, 0); return n < FEW || l.some((g) => g.now.length * 3 >= n) ? null : whole(med(l.flatMap((g) => g.now.map((s) => s[4])))) }
// 第幾個月完工；一筆成交為什麼不算行情（算的是空的）。make/make-worth.mjs 也是這樣分
const finished = (g) => g.y ? (g.y.slice(0, 4) - 2023) * 12 + +g.y.slice(5, 7) - 12 : -Infinity
const apart = (g, s) => s[0] < g.done || g.pre?.has(s) ? '預售約' : g.odd?.has(s) ? '親友這類特殊交易' : g.k === 'h' || s[1] > 1 ? '' : s[1] === 1 ? '一樓' : '地下室或沒寫樓層'
// 社區寫的總價（4）、每坪（5）看哪幾筆：不算行情的先拿掉，近一年有三筆以上就只看近一年；拿掉就沒有了的才照原來的
const core = (g, i) => { if (g.town) return g.now; const l = g.now.filter((s) => s[i]), a = l.filter((s) => !apart(g, s)), y = a.filter((s) => s[0] >= MONTHS - 12); return y.length >= 3 ? y : a.length ? a : l }
// 清單拉遠了一列是一個鄉鎮市區
export const summed = (town, l) => ({ t: town.t, c: town.c, town, k: Object.keys(TYPES).reduce((a, k) => l.filter((g) => g.k === k).length > l.filter((g) => g.k === a).length ? k : a), rent: fair(l), now: l.flatMap((g) => g.now), near: {}, age: null })
// 這一區有沒有這一層：附近兩公里內一個都沒有，或那個縣市沒有公布，按鈕還是在，寫著附近沒有
export const inPlace = (d, k) => k === 'spot' ? !!d.spots : !!d.poi[k]
// 距離都寫成走路幾分鐘，一分鐘 80 公尺，出檔前就算好。附近的照街道實際走的路（d.walk，make/make-walk.py），不滿一分鐘算一分鐘；嫌惡設施照直線估（d.far，build.mjs），捨去零頭
const mins = (v) => v ? `${v} 分鐘` : '不到 1 分鐘'
// start：打開那一種設施，拉桿先停在這裡（使用者 2026-12-30：「就是只給預設值，不說為什麼」）。數字是趨勢實驗室給的：捷運走路超過 20 分鐘、公墓超過 6 分鐘房價就沒差（公墓 12-31 改的），其他量不出來的一律 10。宮廟、加油站滿街都是，10 分鐘外板橋只剩 1%、37% 的社區，從 3 開始。外國客景點、民宿不在他給的裡面，打開只看位置，不篩
const by = (k) => ({ start: { mrt: 20, tomb: 6, shrine: 3, gas: 3, seen: 0, inn: 0 }[k] ?? 10, name: () => `離${LAYERS[k][0]}`, short: LAYERS[k][0], unit: '分鐘', layer: k, col: () => `${LAYERS[k][0]}<br>（分鐘）`, get: (g) => g.near[k]?.[0] ?? null, cell: int, ...FAR.has(k) ? { range: [0, 15, 1], text: (v) => `走路 ${v} 分鐘外` } : { max: true, open: true, range: [0, 30, 1], text: (v) => `走路 ${v} 分鐘內` } })
const CONDS = {
  // 整層九成五在 8 萬以下，套房、雅房在 5 萬以下，再過去的收在最後一格
  rent: { name: () => '月租', unit: '元', col: () => '月租<br>（元）', of: 4, get: (g) => g.town ? g.rent : whole(med(g.now.map((s) => s[4]))), max: true, get range() { return kind() ? [5000, 50000, 1000] : [10000, 80000, 1000] }, text: (v) => `${int(v)} 元以下`, cell: int },
  total: { name: () => '總價', unit: '萬', col: () => '總價<br>（萬元）', of: 4, get: (g) => whole(med(core(g, 4).map((s) => s[4]))), max: true, range: [100, 10000, 50], stops: STOPS.total, text: (v) => `${int(v)} 萬元以下`, cell: int },
  size: { name: () => inner() ? '室內坪數' : renting() ? '坪數' : '權狀坪數', get short() { return inner() ? '室內坪數' : '坪數' }, unit: '坪', col: () => `${inner() ? '室內' : renting() ? '坪數' : '權狀'}<br>（坪）`, get of() { return inner() ? 8 : 2 }, get: (g) => leasing() ? one(med(g.now.map((s) => s[2]))) : middle(g)?.[inner() ? 8 : 2] ?? (inner() ? null : one(med(g.now.map((s) => s[2])))), get range() { return inner() ? [5, 50, 1] : [8, 70, 1] }, text: (v) => `${v} 坪以上`, cell: fmt },
  unit: { name: () => '每坪', unit: '萬', col: () => '每坪<br>（萬元）', of: 5, get: (g) => one(med(core(g, 5).map((s) => s[5]))), max: true, range: [2, 250, 1], stops: STOPS.unit, text: (v) => `${v} 萬元以下`, cell: fmt },
  age: { name: () => '屋齡', unit: '年', col: () => '屋齡<br>（年）', get: (g) => g.age, max: true, range: [1, 55, 1], text: (v) => `${v} 年以內`, cell: int },
  // 二房東的：有電梯、沒電梯各自選幾樓以下，一起算；拉到 0 是那一種不要。透天整棟算沒電梯，不看樓層
  lift: { name: () => '有電梯的幾樓以下', short: '有電梯', unit: '樓', least: '不要', max: true, range: [0, 20, 1], text: high },
  stairs: { name: () => '沒電梯的幾樓以下', short: '沒電梯', unit: '樓', least: '不要', max: true, range: [0, 6, 1], text: high },
  cnt: { name: () => state.way === 'blocks' ? '租約' : renting() ? '符合的租約' : '符合的成交', get short() { return renting() ? '租約' : '成交' }, get unit() { return renting() ? '份' : '筆' }, col: () => renting() ? '租約<br>（份）' : '成交<br>（筆）', get: (g) => g.now ? g.now.length : g.cnt, cell: int }, // 一個社區的，或一個鄉鎮市區的
  ...Object.fromEntries(Object.keys(LAYERS).map((k) => [k, by(k)])),
  spot: { name: () => '車位價格', short: '車位價格', unit: '萬', layer: 'spot', col: () => '車位<br>（萬元）', get: (g) => g.spot, max: true, range: [50, 450, 10], text: (v) => `${v} 萬元以下`, cell: int }
}
WAYS.blocks = {
  get conds() { return WAYS[state.from].conds },
  // 走進一區：標題、網址、規定換成那一區的
  at(t) {
    const w = WAYS.blocks, own = state.from === 'home', lets = state.from.startsWith('rent'), ask = own ? '選哪個社區？' : lets ? '月租多少？' : '週邊有什麼？'
    w.path = own ? `/${t.s[0]}` : `${WAYS[state.from].path}?at=${t.s[0]}`; w.h1 = `${t.t}${lets ? '附近' : ''}，${ask}`; w.title = `${t.c}${t.t}${lets ? '附近' : ''}，${ask}｜${SITES[siteOf(state.from)].name}`
    w.rule = own ? '成交過符合條件的房子，那個社區就亮起來，看得到的隔壁區也一起。滑到隔壁，清單換成那一區的。' : WAYS[state.from].rule
  },
  few: () => '',
  pick: () => [
    .../day|any/.test(from()) ? [REG()] : [],
    ...renting() ? [{ id: 'kind', name: '租什麼', list: KINDS.map((n, i) => [i, n]), now: kind(), set: (v) => { if (!+v !== !kind()) delete on().rent; state.block.kind = +v } }] : [],
    TYPE(!renting()),
    ...renting() ? [{ id: 'crowd', name: '一層幾戶', list: [['', '不限'], ['1', '排除 3 戶以上']], now: state.block.crowd ? '1' : '', set: (v) => { state.block.crowd = !!v } }] : [],
    ...roomed() ? [{ id: 'beds', name: '幾房', multi: true, list: [['', '不限'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4 以上']], now: state.block.beds, set: (v) => { const l = state.block.beds; state.block.beds = !v ? '' : l.includes(v) ? l.replace(v, '') : [...l, v].sort().join('') } }] : [],
    { id: 'org', name: '管理組織', list: [['', '不限'], ['y', '有'], ['n', '沒有']], now: state.block.org, set: (v) => { state.block.org = v } },
    ...renting() ? [] : [{ id: 'span', name: '成交', list: [[1, '近 1 年'], [3, '近 3 年']], now: state.block.span, set: (v) => { state.block.span = +v } }]
  ]
}
// 每一頁的條件，看全台和走進一區是同一套（使用者 2026-12-30：「所以根據焦距調整UI? 我認為這會造成誤導」）：房子的、這一頁自己比的（鄉鎮市區的數字）、附近和嫌惡設施。外國客景點只有安盈收租有，登記的民宿只有看得到日租的有
for (const [way, w] of Object.entries(WAYS)) if (way !== 'blocks') Object.assign(w, { pick: WAYS.blocks.pick, conds: Object.fromEntries([['cnt', CONDS.cnt], ...(way.startsWith('rent') ? LETS : DEAL).map((k) => [k, CONDS[k]]), ...Object.entries(w.conds), ...Object.entries(CONDS).filter(([k, c]) => c.layer && !(k === 'seen' && way === 'home') && !(k === 'inn' && !/day|any/.test(way)))]) })
for (const [way, keys] of Object.entries({ home: ['total', 'age', 'years'], 'buy-any': ['total', 'yield', 'rev', 'inn'], 'buy-day': ['total', 'rev', 'inns', 'inn'], 'buy-month': ['total', 'yield', 'rent'], 'rent-any': ['rent', 'times', 'rev', 'floor', 'inn'], 'rent-day': ['rent', 'rev', 'inn'], 'rent-month': ['rent', 'times', 'floor', 'room'] })) start(way, keys)
export const title = (g) => g.nm ?? g.a
const many = (g) => g.o > 1 ? `${g.a}等 ${g.o} 個門牌` : g.a
// 外國客去過的景點（data/visitors.json，跟選區的地圖共用）：p 是比例，第一個是全部旅客，後面照 lands 的順序；g 是範圍或路段，沒有的只有中心點
export const pct = (o) => Math.round(o.p[state.block.land]), CUT = 5 // 5% 以上才拿來量離多遠
const path = (o) => o.path ??= (() => { const p = new Path2D(); for (const l of o.g) { for (let i = 0; i < l.length; i += 2) p[i ? 'lineTo' : 'moveTo'](l[i], l[i + 1]); if (o.k === 'area') p.closePath() } return p })()
export function look(d, all) {
  const here = all.list.filter((o) => o.x !== undefined && o.x > d.box[0] - 25 && o.x < d.box[2] + 25 && o.z > d.box[1] - 25 && o.z < d.box[3] + 25); d.seen = here.filter((o) => pct(o) >= 1)
  const l = d.seen.filter((o) => pct(o) >= CUT && !o.wide)
  // 有一種旅客去過的就一直列著，不然換了一種旅客，選單跟著不見，換不回來
  if (here.some((o) => !o.wide && o.p.some((v) => Math.round(v) >= CUT))) d.poi = { ...d.poi, seen: l.map((o) => [o.n, o.x, o.z, null, o]) }; else delete d.poi.seen
  for (const w of d.walk.seen ?? []) w.o ??= all.list.find((o) => o.n === w.n)
  d.list.forEach((g, i) => { g.spots = (d.walk.seen ?? []).filter((w) => i in w.m && pct(w.o) >= 1).map((w) => [w.o, w.m[i]]).sort((a, b) => a[1] - b[1]); const b = g.spots.find(([o]) => pct(o) >= CUT); if (b) g.near.seen = [b[1], b[0].n]; else delete g.near.seen })
}
export function prepare(d) {
  const spot = new Map((d.spots ?? []).map(([x, y, v]) => [`${x},${y}`, v]))
  d.list.forEach((g, i) => {
    g.key = `${d.i}${d.lease ? 'r' : 'b'}${i}`; g.of = d; g.age = g.y ? Math.max(0, YEAR - +g.y.slice(0, 4)) : null; g.now = g.s; g.done = finished(g); for (const k of ['odd', 'pre']) if (Array.isArray(g[k])) g[k] = new Set(g[k].map((i) => g.s[i])); g.spot = spot.get(`${Math.floor(g.x / 5)},${Math.floor(g.z / 5)}`) ?? null
    g.near = {}; for (const k in d.poi) { const w = d.walk[k] ?? d.far[k]; if (w.m[i] !== null) g.near[k] = [w.m[i], w.n[w.i[i]]] }
  })
  d.paths = Object.fromEntries(['ring', 'water', 'park', 'rail'].map((k) => [k, new Path2D(d[k])])); d.lines = Object.fromEntries(Object.entries(d.road ?? {}).map(([k, v]) => [k, new Path2D(v)]))
  return d
}
// 底圖的一格（build.mjs 的 base/）：沒讀進來的區只畫街道、河、公園
export const patch = (d) => { const p = (l) => Object.fromEntries(l.filter((k) => d[k]).map((k) => [k, new Path2D(d[k])])); return { lines: p(['big', 'mid', 'small']), paths: p(['water', 'park', 'rail']) } }
// 好幾區畫在同一張圖上：第一個是正在看的那一區，其他是看得到的隔壁。兩邊的檔都收到對方邊上一公里，重複的只留一個
export function join(parts) {
  const poi = {}
  for (const k of new Set(parts.flatMap((d) => Object.keys(d.poi)))) poi[k] = [...new Map(parts.flatMap((d) => d.poi[k] ?? []).map((o) => [`${o[1]},${o[2]},${o[0]}`, o])).values()]
  return { parts, poi, risk: [...new Set(parts.flatMap((d) => d.risk))], wet: parts.reduce((n, d) => n + (d.wet ?? 0), 0), salt: parts.reduce((n, d) => n + (d.salt ?? 0), 0), id: parts.map((d) => d.i).join(), list: parts.flatMap((d) => d.list), names: parts.flatMap((d) => d.names.map((o, i) => [...o, i])).sort((a, b) => a[3] - b[3] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)) /* 一條路在每一區各算各的，照在自己那一區排第幾：讀進來了、但不在畫面上的區，才不會改變畫面上寫哪幾條 */, seen: [...new Set(parts.flatMap((d) => d.seen ?? []))], spots: parts.some((d) => d.spots) ? parts.flatMap((d) => d.spots ?? []) : null, step: parts.find((d) => d.step)?.step }
}
export const prepareRisk = (h) => ({ ...h, flood: h.flood?.map((p) => new Path2D(p)), been: h.been?.map(([p, ...at]) => [new Path2D(p), ...at]), fault: h.fault?.map(([n, p]) => [n, new Path2D(p)]), slide: h.slide && new Path2D(h.slide), sink: h.sink?.map((p) => new Path2D(p)) })
const probe = document.createElement('canvas').getContext('2d') // 只拿來問一個點在不在範圍裡
let lines = {} // 山崩是斜線，淹過的範圍是橫線：線的粗細照螢幕算，放大縮小都一樣
const hatched = (level, dark, r, px) => {
  const p = lines[`${level} ${dark} ${r}`] ??= (() => { const c = document.createElement('canvas'), n = c.width = c.height = Math.round((level ? 5 : 7) * r), i = c.getContext('2d'); i.strokeStyle = (level ? DEEP[4] : HATCH)[+dark]; i.lineWidth = (level ? 1 : 1.3) * r; if (level) { i.moveTo(0, n / 2); i.lineTo(n, n / 2) } else for (const d of [-n, 0, n]) { i.moveTo(d - 1, n + 1); i.lineTo(d + n + 1, -1) } i.stroke(); return i.createPattern(c, 'repeat') })()
  p.setTransform(new DOMMatrix().scale(px * 100 / r)); return p
}
// 畫在路的底下。檔裡的單位是公尺，從那一區的左上角算起
function hazard(ink, h, k, dark, px, r) {
  ink.save(); ink.translate(...h.at); ink.scale(.01, .01); const red = RED[+dark]
  if (k === 'flood') { h.flood.forEach((p, i) => { ink.fillStyle = DEEP[i][+dark]; ink.fill(p, 'evenodd') }); }
  else if (k === 'sink') { ink.fillStyle = SINK[+dark]; h.sink.forEach((p, i) => { ink.globalAlpha = i ? 1 - (1 - SUNK[i]) / (1 - SUNK[i - 1]) : SUNK[0]; ink.fill(p, 'evenodd') }) } // 一層疊一層，疊起來剛好是圖例的深淺
  else if (k === 'been') { ink.strokeStyle = DEEP[4][+dark]; ink.lineWidth = px * 120; const all = new Path2D(); for (const [p] of h.been) { ink.fillStyle = DEEP[4][+dark]; ink.globalAlpha = .07; ink.fill(p, 'evenodd'); ink.globalAlpha = .8; ink.stroke(p); all.addPath(p) } ink.globalAlpha = .4; ink.fillStyle = hatched(true, dark, r, px); ink.fill(all) } // 淹過好幾次的疊起來比較深
  else if (k === 'edge') { ink.strokeStyle = SINK[+dark]; ink.lineWidth = px * 150; for (const p of h.sink) ink.stroke(p) } // 蓋在淹水上面的只有線，兩種顏色才不會混在一起
  else if (k === 'slide') { ink.fillStyle = hatched(false, dark, r, px); ink.fill(h.slide, 'evenodd'); ink.strokeStyle = HATCH[+dark]; ink.globalAlpha = .7; ink.lineWidth = px * 80; ink.stroke(h.slide) }
  else for (const p of h.fault.map((l) => l[1])) { ink.fillStyle = ink.strokeStyle = red; ink.globalAlpha = .3; ink.fill(p, 'evenodd'); ink.globalAlpha = .8; ink.lineWidth = px * 100; ink.stroke(p); ink.globalAlpha = 1 }
  ink.restore()
}
// 一個景點：圈越大去過的人越多，放得下就寫名字和幾 %。選區的地圖也用這一個
export const size = (o) => 2.4 + Math.sqrt(pct(o)) * .95, call = (o) => o.n.replace(/（.*/, '').replace(/國家森林遊樂區|風景特定區$/, '').replace(/^台北市?(?=永康街|東區)|^(高雄|宜蘭|台中)(?=.+夜市)/, '')
// 一塊牌子：左邊名字、右邊幾 %；hot 整塊塗滿
function plate(ink, p, q, w, name, n, font, dark, hot) {
  const c = SEEN[+dark]; ink.beginPath(); ink.roundRect(p - w, q - 10, w * 2, 20, 6); ink.fillStyle = hot ? SEEN[0] : dark ? '#16324c' : '#fff'; ink.fill(); ink.lineWidth = 1; ink.strokeStyle = hot && dark ? '#fff' : c; ink.stroke()
  ink.textAlign = 'left'; ink.fillStyle = hot || dark ? '#fff' : '#22303c'; ink.font = `500 12px ${font}`; ink.fillText(name, p - w + 5, q + .5); ink.font = `700 12px ${font}`; ink.fillStyle = hot ? '#fff' : c; ink.textAlign = 'right'; ink.fillText(n, p + w - 5, q + .5); ink.textAlign = 'center'
}
const broad = (ink, font, name, n) => { ink.font = `500 12px ${font}`; const left = ink.measureText(name).width; ink.font = `700 12px ${font}`; return (left + ink.measureText(n).width + 4) / 2 + 5 }
// 看全台：一個縣市一塊，寫這種旅客有幾 % 去過，塗滿的是比其他旅客常去。list 是 [縣市, [比例, 其他旅客, 常去], x, y]
export function shires(ink, list, px, boxes, free, font, dark) {
  const h = 10; return list.filter(([, [p]]) => Math.round(p) >= 1).sort((a, b) => b[1][0] - a[1][0]).flatMap(([c, [p, , hot], a, b]) => {
    const [x, y] = px(a, b), n = `${Math.round(p)}%`, w = broad(ink, font, c, n), to = [[0, 0], [0, 12], [0, -12], [w * .8, 0], [-w * .8, 0], [0, 22], [0, -22], ...[w, -w].flatMap((u) => [0, 12, -12].map((v) => [u, v]))].find(([p, q]) => free(x + p, y + q, w, h)); if (!to) return []
    boxes.push([x + to[0], y + to[1], w + 1, h + 1]); return [{ key: `shire ${c} ${n} ${to.map(Math.round)}`, c, draw: (ink, at) => { const [x, y] = at(a, b); plate(ink, x + to[0], y + to[1], w, c, n, font, dark, hot) } }]
  })
}
export function tags(ink, list, px, boxes, free, font, dark) {
  const names = []
  for (const [o, a, b] of list) {
    const [x, y] = px(a, b), name = call(o), n = `${pct(o)}%`, r = size(o), w = broad(ink, font, name, n), h = 10; boxes.push([x, y, r * .8, r * .8]) // 只讓開比它大的圈：去過的人多的一定看得到名字
    const to = [[0, r + h + 2], [0, -r - h - 2], [r + w + 2, 0], [-r - w - 2, 0], ...[1, -1].flatMap((v) => [1, -1].map((u) => [u * (w + r * .5), v * (r + h)]))].find(([p, q]) => free(x + p, y + q, w, h)); if (!to) continue
    boxes.push([x + to[0], y + to[1], w, h]); names.push({ key: `seen ${o.n} ${to.map(Math.round)}`, draw: (ink, at) => { const [x, y] = at(a, b); plate(ink, x + to[0], y + to[1], w, name, n, font, dark) } })
  }
  return [...[...list].reverse().map(([o, a, b]) => ({ key: `ring ${o.n}`, draw: (ink, at, v, alpha) => { const [x, y] = at(a, b); ink.beginPath(); ink.arc(x, y, size(o), 0, 7); ink.fillStyle = SEEN[0]; ink.globalAlpha = alpha * .85; ink.fill(); ink.globalAlpha = alpha; ink.lineWidth = 1.2; ink.strokeStyle = '#fff'; ink.stroke() } })), ...names]
}
// 是不是要的那一種房子；不是的整個不畫。沒有資料的，選了就不算
export const kin = (g) => { const { type, lone, org } = state.block; return (!type || type.includes(g.k)) && (!lone || leasing() || g.k !== 'h' || g.gap >= APART) && (!org || g.org === (org === 'y')) }
export function match(g, all) {
  const o = on(), cap = all.includes(liftOf(g)) ? o[liftOf(g)] : Infinity, used = all.filter((k) => k !== 'lift' && k !== 'stairs'), c = WAYS.blocks.conds, ok = (k, v) => v === null ? FAR.has(k) : c[k].max ? v <= o[k] : v >= o[k] /* 隔壁區附近一處都沒有的嫌惡設施，算夠遠 */, { span } = state.block, beds = roomed() && state.block.beds, crowd = state.block.crowd && leasing(), lets = leasing(), lately = g.s.filter(lets ? (s) => s[5] === kind() : (s) => s[0] >= MONTHS - span * 12)
  g.off = !kin(g) || (lets && !lately.length); if (g.off) { g.hit = false; return }
  const l = lately.filter((s) => (!crowd || !(s[7] || g.c)) && (cap === Infinity || (cap && (g.k === 'h' || storey(s[1]) <= cap))) && (!beds || beds.includes(Math.min(4, s[3]))) && used.every((k) => !c[k].of || (s[c[k].of] && ok(k, s[c[k].of]))))
  g.now = l.length ? l : lately.length ? lately : g.s
  g.hit = l.length > 0 && used.every((k) => c[k].of || ok(k, c[k].get(g)))
}

/* ---------- 地圖：底圖、圖層、社區的點與價錢牌 ---------- */
// 街道、範圍是一張底圖（streets），點、牌子、字是一份清單（pins）：放大縮小時底圖整張跟著縮放，清單上的每一格照原來的大小畫在新的位置，app.js 隔一會兒才重挑一次哪些放得下
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n)
const ringOf = (l) => { const p = new Path2D(); for (let i = 0; i < l.length; i += 2) p.lineTo(l[i], l[i + 1]); p.closePath(); return p }
const [area, lit, tint] = [1, 2, 3].map(() => document.createElement('canvas')), ground = document.createElement('canvas')
// 拉遠時社區太多：一帶合成一圈，寫成交幾筆。圈的中心全台先挑好（build.mjs 的 rings，at 是位置、up 是遠一級併進哪一個），比例每差 1.4 倍換一級：放大、縮小、滑動、拉條件，圈都在同一個地方，只有數字會變
export let bunches = []
let bunchOf = [], rings = {}
export const setRings = (d) => { for (const o of Object.values(d)) { o.grid = new Map; for (let i = 0; i < o.up[0].length; i++) { const k = Math.floor(o.at[i * 2] / o.r) * 4096 + Math.floor(o.at[i * 2 + 1] / o.r); if (o.grid.has(k)) o.grid.get(k).push(i); else o.grid.set(k, [i]) } } return rings = d }
const center = ({ at, r, grid }, g) => { let m = Infinity, c = 0; const u = Math.floor(g.x / r), v = Math.floor(g.z / r); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const n of grid.get((u + i) * 4096 + v + j) ?? []) { const d = (at[n * 2] - g.x) ** 2 + (at[n * 2 + 1] - g.z) ** 2; if (d < m) { m = d; c = n } } return c }
function gather(hits, k) {
  const o = rings[leasing() ? 'lease' : 'sale'], n = Math.min(o.up.length, Math.max(0, Math.round(Math.log2(k) * 2) + 7)); if (bunchOf[0] === hits && bunchOf[1] === n) return
  bunchOf = [hits, n]; const on = new Map
  for (const g of hits) {
    let c = g.ring ??= center(o, g); for (let i = 0; i < n; i++) c = o.up[i][c]
    let b = on.get(c); if (!b) on.set(c, b = { key: c, x: o.at[c * 2], z: o.at[c * 2 + 1], n: 0, l: [], box: [g.x, g.z, g.x, g.z] })
    b.n += g.now.length; b.l.push(g); b.box = [Math.min(b.box[0], g.x), Math.min(b.box[1], g.z), Math.max(b.box[2], g.x), Math.max(b.box[3], g.z)]
  }
  bunches = [...on.values()]; if (leasing()) for (const b of bunches) b.rent = fair(b.l)
}
const SEEN = ['#1c4e80', '#7fb2e5']
// 捷運、輕軌的線（make/make-lines.mjs），圖層打開才讀。整條都畫，那一區讀了沒有都一樣，才看得出通到哪裡；線讀不到的時候，車站照別的設施那樣畫方塊
// 一種一個檔，打開那一層才讀。捷運一條線一個顏色（檔裡的 c）；台鐵、高鐵各一個顏色，畫成一段白一段黑的鐵路線，跟捷運分得開，不只靠顏色
export const NETS = { mrt: '/metro.json', rail: '/rail.json', hsr: '/hsr.json' }, nets = {}, TRACK = { rail: '#c9c9c9', hsr: '#f0a050' } // TRACK：深色模式的線
export const setNet = (k, { lines, stops }) => { for (const l of lines) { l.c ??= [LAYERS[k][2], LAYERS[k][2], TRACK[k], '#ffffff']; l.path = new Path2D; for (const d of l.d) for (let i = 0, x = 0, z = 0; i < d.length; i += 2) { x += d[i]; z += d[i + 1]; l.path[i ? 'lineTo' : 'moveTo'](x / 100, z / 100) } } nets[k] = { lines, stops } }
// 國道常塞的路段（make/make-jams.mjs），圖層打開才讀。sel 是點開的那一段，plates 是名牌掛在哪裡，點得到
export const SLOTS = [['am', '平日上午'], ['pm', '平日下午'], ['sat', '週六'], ['sun', '週日']], jams = { list: null, month: '', sel: null, plates: [] }, JAM = ['#c2410c', '#f0803c']
export const setJams = ({ month, list }) => {
  for (const o of list) {
    const l = o.l = []; for (let i = 0, x = 0, z = 0; i < o.d.length; i += 2) l.push([(x += o.d[i]) / 100, (z += o.d[i + 1]) / 100])
    const [xs, zs] = [0, 1].map((i) => l.map((p) => p[i])); o.box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
    // 可以掛名牌的地方，每 400 公尺一個，從中間往兩頭找；只有出口的掛在那個出口。後面兩個數字是開車的右手邊
    const at = [], put = (a, b, t) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; at.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[1] - b[1]) / d, (b[0] - a[0]) / d]) }
    if (o.m) put(l.at(-2), l.at(-1), 1); else for (let i = 1, run = 2; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); for (; run <= d; run += 4) put(l[i - 1], l[i], run / d); run -= d }
    const mid = (at.length - 1) / 2; o.at = at.length ? at.map((p, i) => [p, Math.abs(i - mid)]).sort((a, b) => a[1] - b[1]).map(([p]) => p) : (put(l[0], l.at(-1), .5), at)
  }
  Object.assign(jams, { month, list })
}
// 線畫在開車的那一邊，兩個方向才分得開；高架再往外，才不會蓋住平面的那一條。畫面上太近的點不要，平移以後才不會打結
const jamWide = (k) => grow(k, .6, .1, 4.5, 7), jamSide = (o, k) => jamWide(k) * .75 + (o.h ? jamWide(k) + 3 : 0)
function trace(o, at, k) {
  const l = []; o.l.forEach((q, i) => { const p = at(...q), z = l.at(-1), close = z && Math.hypot(p[0] - z[0], p[1] - z[1]) < 7; if (!close) l.push(p); else if (i === o.l.length - 1 && l.length > 1) l[l.length - 1] = p })
  const to = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }, off = jamSide(o, k); if (l.length < 2) return []
  return l.map((p, i) => { const a = i ? to(l[i - 1], p) : [0, 0], b = i < l.length - 1 ? to(p, l[i + 1]) : [0, 0], [u, v] = to([0, 0], [a[0] + b[0], a[1] + b[1]]); return [p[0] - v * off, p[1] + u * off] })
}
const jamSeen = (o, v) => o.box[2] > v.x && o.box[3] > v.y && o.box[0] < v.x + v.w * v.k && o.box[1] < v.y + v.h * v.k
export const jamRoad = (o) => `國${o.r}${o.h ? '高架' : ''}`, jamSpot = (o) => `${o.b}${o.q ? '出口' : ''}`
function drawJams(ink, at, v, slot, hot, card, fg) {
  const w = jamWide(v.k), l = jams.list.filter((o) => o.t[slot] && jamSeen(o, v)).map((o) => [o, o.m ? [] : trace(o, at, v.k)]), run = (p) => { ink.beginPath(); p.forEach(([x, y], i) => ink[i ? 'lineTo' : 'moveTo'](x, y)); ink.stroke() }; ink.lineJoin = ink.lineCap = 'round'
  for (const [o, p] of l) if (p.length) { ink.strokeStyle = o === jams.sel ? fg : card; ink.lineWidth = w + 4; run(p) }
  ink.strokeStyle = hot; ink.lineWidth = w; for (const [, p] of l) if (p.length) run(p)
  // 箭頭：開車的方向
  ink.strokeStyle = card; ink.lineWidth = w * .23; const s = w / 7; for (const [, p] of l) for (let i = 1, next = 18; i < p.length; i++) { const [[x, y], [a, b]] = [p[i - 1], p[i]], d = Math.hypot(a - x, b - y), u = (a - x) / d, q = (b - y) / d; for (; next < d; next += 34) { const m = x + u * next, n = y + q * next; if (m < -9 || n < -9 || m > v.w + 9 || n > v.h + 9) continue; ink.beginPath(); ink.moveTo(m - (u * 2 + q * 2.6) * s, n - (q * 2 - u * 2.6) * s); ink.lineTo(m + u * 1.6 * s, n + q * 1.6 * s); ink.lineTo(m - (u * 2 - q * 2.6) * s, n - (q * 2 + u * 2.6) * s); ink.stroke() } next -= d }
  for (const [o] of l) if (o.m) { const [a, b, u, q] = o.at[0], [x, y] = at(a, b), f = jamSide(o, v.k), r = w * .93; ink.beginPath(); ink.arc(x + u * f, y + q * f, r + 2, 0, 7); ink.fillStyle = o === jams.sel ? fg : card; ink.fill(); ink.beginPath(); ink.arc(x + u * f, y + q * f, r - w * .28, 0, 7); ink.strokeStyle = hot; ink.lineWidth = w * .57; ink.stroke() }
}
// 點到哪一段：[那一段, 離多遠]，點到名牌的是 -1
export function jamAt(slot, x, y, at, k) {
  const tag = jams.plates.find((p) => { const [u, v] = at(p.a, p.b); return Math.abs(u + p.dx - x) < p.w + 3 && Math.abs(v + p.dy - y) < 20 }); if (tag) return [tag.o, -1]
  const by = (p) => p.length === 1 ? Math.hypot(p[0][0] - x, p[0][1] - y) : p.reduce((m, [c, d], i) => { if (!i) return m; const [a, b] = p[i - 1], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); return Math.min(m, Math.hypot(x - a - t * u, y - b - t * v)) }, Infinity)
  return (jams.list ?? []).filter((o) => o.t[slot]).map((o) => { if (!o.m) return [o, by(trace(o, at, k))]; const [a, b, u, v] = o.at[0], [p, q] = at(a, b), f = jamSide(o, k); return [o, by([[p + u * f, q + v * f]])] }).reduce((a, b) => b[1] < a[1] ? b : a, [null, Infinity])
}
// 走得到的地方：50 公尺一格，一格一個位元組（0 是走不到，其他是分鐘數加 1），打開條件才讀。[檔名, 那一層]，外國客景點是一個景點一個檔
export const reach = (d, k) => (k === 'seen' ? (d.walk.seen ?? []).map((w, i) => [`seen${i}`, w]).filter(([, w]) => pct(w.o) >= CUT) : [[k, d.walk[k]]]).filter(([, w]) => w?.box)
// 夠近的格子畫成一張小圖，疊上去再放大
function stain(w, most) {
  if (w.most === most) return w.pic
  const [, , a, b] = w.box, c = w.pic ??= document.createElement('canvas'); c.width = a; c.height = b
  const ink = c.getContext('2d'), img = ink.createImageData(a, b); w.bytes.forEach((v, i) => { if (v && v <= most + 1) img.data[i * 4 + 3] = 255 }); ink.putImageData(img, 0, 0); w.most = most; return c
}
const WET = ['#d3e0e6', '#1b2a33'], GREEN = ['#eaefe0', '#2f3a30'], isDark = () => +document.documentElement.classList.contains('dark')
const pens = (k, dark) => { const mid = 1 + 3 * Math.min(1.6, Math.min(1, .1 / k) * (.1 / Math.max(k, .02)) / 1.6); return { mid, big: mid * 1.5, lane: Math.max(.6, Math.min(5, .12 / k)), road: dark ? '#565656' : '#fff', edge: dark ? '#262626' : '#d8d0c1', small: dark ? '#474747' : '#e4dccd', main: dark ? '#6b6353' : '#fbe9bf', rail: dark ? '#8a8a8a' : '#a79c8a' } }
const ROUGH = .08 // 拉遠時，每一區的界線都用選區那張地圖的，還沒讀進來的也有；放大了那條線太粗略，只畫讀進來的
// 沒讀進來的那幾區：畫簡單一點（不描邊、轉角不修圓），整張壓暗（使用者 2026-12-29：「街道變暗可以，完全消失全黑我認為有問題」）。空地壓完就是 site.css 的 --faint。海跟河同一個顏色
export function dim({ c, x, y, k, w, h }, r, coast, sheets) {
  c.width = w * r; c.height = h * r; const ink = c.getContext('2d'), dark = isDark(), p = pens(k, dark), s = r / k, veil = () => { ink.setTransform(1, 0, 0, 1, 0, 0); ink.fillRect(0, 0, c.width, c.height) }
  ink.fillStyle = WET[dark]; veil(); ink.setTransform(s, 0, 0, s, -x * s, -y * s); ink.fillStyle = css('--land'); ink.fill(coast)
  for (const [n, color] of [['park', GREEN[dark]], ['water', WET[dark]]]) { ink.fillStyle = color; for (const { paths } of sheets) if (paths[n]) ink.fill(paths[n]) }
  ink.lineJoin = 'bevel'; for (const [of, color, px] of [[(o) => k < .11 && o.lines.small, p.small, p.lane], [(o) => k < 1.2 && o.lines.mid, dark ? p.road : p.edge, p.mid], [(o) => o.lines.big, p.main, p.big], [(o) => o.paths.rail, p.rail, 1.2]]) { ink.strokeStyle = color; ink.lineWidth = px * k; for (const o of sheets) if (of(o)) ink.stroke(of(o)) }
  if (k > ROUGH) { ink.strokeStyle = css('--county'); ink.lineWidth = k * 1.6; ink.stroke(coast) }
  ink.fillStyle = css('--sea'); ink.globalAlpha = .42; veil()
}
let last = '' // 街道上一次是照什麼畫的；拉條件時街道不變，舊手機才跟得上
// tiles：租金地圖的街道不分區，整個畫面都從底圖的格子（base/）畫，不用壓暗
export function streets(top, d, view, w, h, r, { shown, set, risk, back, tiles, coast }) {
  let ink = ground.getContext('2d')
  const k = view.k, s = r / k, unit = (px) => px * k, world = (c) => c.setTransform(s, 0, 0, s, -view.x * s, -view.y * s)
  const dark = isDark(), parts = d.parts.filter((p) => p.box[0] < view.x + w * k + 12 && p.box[1] < view.y + h * k + 12 && p.box[2] > view.x - 12 && p.box[3] > view.y - 12), same = JSON.stringify([d.id, // 看不到的區不畫；路會多收到隔壁一公里
     view, w, h, r, dark, shown.includes('spot'), shown.includes('tomb'), shown.includes('seen') && state.block.land, risk, parts.map((p) => !!p.hazard?.at), tiles?.n]), old = same === last, ways = tiles?.l.filter(({ at }) => !at || (at[0] * 100 < view.x + w * k && at[1] * 100 < view.y + h * k && at[0] * 100 + 100 > view.x && at[1] * 100 + 100 > view.y)) ?? parts; last = same
  if (!old) {
    if (ground.width !== top.canvas.width || ground.height !== top.canvas.height) { ground.width = top.canvas.width; ground.height = top.canvas.height }
    ink.setTransform(1, 0, 0, 1, 0, 0); ink.globalAlpha = 1; ink.fillStyle = tiles ? WET[+dark] : css('--land'); ink.fillRect(0, 0, w * r, h * r); world(ink); if (tiles) { ink.fillStyle = css('--land'); ink.fill(coast) } const wash = (k, color) => { ink.fillStyle = color; for (const p of ways) if (p.paths[k]) ink.fill(p.paths[k]) }
    if (shown.includes('spot')) { const l = shades(d); for (const [x, y, v] of d.spots) { ink.fillStyle = l.find(([t]) => v < t)[dark ? 2 : 1]; ink.fillRect(x * 5, y * 5, 5, 5) } }
    else wash('park', GREEN[dark])
    wash('water', WET[dark])
    if (shown.includes('tomb')) { ink.fillStyle = dark ? '#5b4351' : '#c9b5c0'; for (const [, , , ring] of d.poi.tomb) if (ring) ink.fill(ringOf(ring)) }
    for (const n of ['sink', 'flood', 'edge', 'been', 'fault', 'slide']) if (risk.includes({ edge: 'sink', been: 'wet' }[n] ?? n)) for (const p of parts) if (p.hazard?.at && (p.hazard[n] || (n === 'edge' && p.hazard.sink))) { ink.save(); ink.clip(p.paths.ring); hazard(ink, p.hazard, n, dark, k, r); ink.restore() } // 每一區只畫自己的，兩區都讀進來時邊上才不會塗兩次
    const line = (p, color, width) => { ink.strokeStyle = color; ink.lineWidth = unit(width); ink.stroke(p) }, every = (of, color, width, l = ways) => { for (const p of l) if (of(p)) line(of(p), color, width) }, { mid, big, lane, road, edge, small, main, rail } = pens(k, dark)
    // 拉遠到整個城市，次要的路不描邊、轉角不修圓，再遠就不畫：看不出差別，舊手機畫二十幾區的路才不會停住
    const far = k > .3; ink.lineJoin = far ? 'bevel' : 'round'; ink.lineCap = far ? 'butt' : 'round'
    if (k < .11) every((p) => p.lines.small, small, lane)
    if (!far) every((p) => p.lines.mid, edge, mid + 1.4); every((p) => p.lines.big, edge, big + 1.4); if (k < 1.2) every((p) => p.lines.mid, road, mid); every((p) => p.lines.big, main, big)
    every((p) => p.paths.rail, rail, 1.2)
    // 只留讀進來的這幾區，外面透出底圖。景點的範圍跨出去也照畫
    if (!tiles) { const rings = new Path2D(); rings.rect(-9, -9, 1, 1); for (const p of parts) rings.addPath(p.paths.ring); ink.globalCompositeOperation = 'destination-in'; ink.fill(rings, 'evenodd'); /* 空的範圍不會擦，所以放一格在外面 */ ink.globalCompositeOperation = 'source-over' }
    if (shown.includes('seen')) for (const o of d.seen) if (o.g) { ink.fillStyle = ink.strokeStyle = SEEN[+dark]; if (o.k === 'area') { ink.globalAlpha = .28; ink.fill(path(o)); ink.globalAlpha = 1; line(path(o), SEEN[+dark], 1.6) } else { ink.globalAlpha = .55; ink.lineWidth = Math.max(unit(5), .3); ink.stroke(path(o)); ink.globalAlpha = 1 } }
    if (tiles && k > ROUGH) line(coast, css('--county'), 1.6); else every((p) => p.paths.ring, css('--county'), 1.6, parts)
  }
  ink = top; ink.setTransform(1, 0, 0, 1, 0, 0); ink.globalAlpha = 1; ink.fillStyle = css('--faint'); ink.fillRect(0, 0, w * r, h * r); if (back?.c) { const z = back.k / k * r; ink.drawImage(back.c, (back.x - view.x) * s, (back.y - view.y) * s, back.w * z, back.h * z) } ink.drawImage(ground, 0, 0)
  // 設了距離的範圍疊在底圖上，一區一區畫，只畫那一區裡面：附近的一種塗一層，疊到的地方就深一階，每一種都走得到的最深（使用者 2026-12-30），還沒讀完就先不塗；離嫌惡設施太近的減色，一種扣一次：有金色的淡掉一半，沒有金色的才塗灰、把街道的顏色抽掉（使用者 2026-12-30：「這樣視覺上不就表示殯葬的效果把醫院的加分效果吃光？」）。公墓照它的範圍往外量
  const close = set.filter((l) => !FAR.has(l)).sort((a, b) => (b === 'seen') - (a === 'seen')), away = set.filter((l) => FAR.has(l)), m = (l) => on()[l] * WALK / 100
  const drain = !risk.length && !shown.some((l) => l === 'spot' || l === 'seen') // 圖上有別的用顏色分的東西（災害、車位價格、景點）時，只蓋灰，不把它們的顏色抽掉
  const paint = (to, draw, color) => {
    to.width = w; to.height = h; const a = to.getContext('2d'); a.setTransform(1 / k, 0, 0, 1 / k, -view.x / k, -view.y / k); a.fillStyle = a.strokeStyle = color; a.lineJoin = 'round'; draw(a); a.globalCompositeOperation = 'source-in'; a.setTransform(1, 0, 0, 1, 0, 0); a.fillRect(0, 0, w, h); return a // 半透明的一片，不用畫到螢幕那麼細
  }, stamp = (part, pic, alpha, mode = 'source-over') => { ink.save(); world(ink); ink.clip(part.paths.ring); ink.setTransform(1, 0, 0, 1, 0, 0); ink.globalAlpha = alpha; ink.globalCompositeOperation = mode; ink.drawImage(pic, 0, 0, w * r, h * r); ink.restore() }
  const gold = close.length > 1 ? [dark ? '#e6ab35' : '#da941a', 1 - .34 ** (1 / close.length)] : dark ? ['#c99a2e', .36] : ['#e9b83a', .34] // 選了兩種以上：每一種都走得到的地方蓋掉三分之二，只有一種的淺
  const grey = 1 - (dark ? .5 : .55) ** (1 / Math.max(1.5, away.length)), stains = (a, part, l) => { for (const [, o] of reach(part, l)) { const [x, y, c, e] = o.box; a.drawImage(stain(o, on()[l]), x / 2, y / 2, c / 2, e / 2) } } // grey：只開一種蓋三分之一，好幾種全疊到也不超過一半，街道才看得到
  if (set.length) for (const part of parts) {
    const all = paint(tint, () => {}, '#000'), ready = close.every((l) => reach(part, l).every(([, w]) => w.bytes)) ? close : []; all.globalCompositeOperation = 'source-over'
    for (const l of ready) { paint(area, (a) => stains(a, part, l), gold[0]); all.globalAlpha = gold[1]; all.drawImage(area, 0, 0) }
    if (away.length) paint(lit, (a) => { for (const l of ready) stains(a, part, l) }, '#000')
    for (const l of away) {
      const a = paint(area, (a) => { const p = new Path2D(); for (const [, x, z, ring] of part.poi[l] ?? []) if (!ring) { p.moveTo(x + m(l), z); p.arc(x, z, m(l), 0, 7) } a.fill(p); a.lineWidth = m(l) * 2; for (const [, , , ring] of part.poi[l] ?? []) if (ring) { const p = ringOf(ring); a.stroke(p); a.fill(p) } }, dark ? '#000' : '#666')
      all.globalCompositeOperation = a.globalCompositeOperation = 'destination-out'; all.globalAlpha = .5; all.drawImage(area, 0, 0); a.drawImage(lit, 0, 0); if (drain) stamp(part, area, 1, 'saturation'); stamp(part, area, grey)
    }
    stamp(part, tint, 1)
  }
  world(ink); railways(ink, k, shown, dark)
}
// 捷運、台鐵、高鐵的線，看全台也是這樣畫。ink 已經換成地圖的單位
function railways(ink, k, shown, dark) {
  for (const n of ['rail', 'hsr', 'mrt']) if (shown.includes(n) && nets[n]) { ink.lineJoin = 'round'; ink.lineCap = n === 'mrt' ? 'round' : 'butt'; const px = grow(k, .4, .06, k > 1.5 ? 1.6 : 2.6, 5) + (n === 'rail' && shown.includes('hsr') ? 3 : 0) /* 台北到板橋兩條走在一起，台鐵畫寬一點，才不會被高鐵整條蓋住 */, line = (path, color, width) => { ink.strokeStyle = color; ink.lineWidth = width * k; ink.stroke(path) }
    for (const { path, c } of nets[n].lines) if (n === 'mrt') { line(path, c[1 + dark], px + 1.8); line(path, c[0], px) } else { line(path, c[1 + dark], px + 1); ink.setLineDash([px * 2 * k, px * 2 * k]); line(path, dark ? '#262626' : '#fff', px - 1); ink.setLineDash([]) } }
}
// 看全台、看縣市時的設施、災害和國道。設施的位置一百公尺一格（dots/，一種一個檔），災害是一張圖（hazards/，make/make-hazards.mjs），打開哪一種才讀；走進一區換成 pins 畫的
export const strewn = {}, veils = {}
export function scatter({ shown, risk, jam }) {
  const dark = isDark(), card = css('--card'), list = []; jams.plates = []
  for (const n of ['sink', 'flood', 'wet', 'slide', 'fault', 'salt']) { const pic = risk.includes(n) && veils[`${n}-${dark}`]; if (pic?.width) list.push({ key: `veil ${n}`, draw: (ink, at, v) => ink.drawImage(pic, ...at(0, 0), 2800 / v.k, 4000 / v.k) }) }
  if (shown.some((k) => nets[k])) list.push({ key: 'rails', draw: (ink, at, v) => { ink.save(); ink.scale(1 / v.k, 1 / v.k); ink.translate(-v.x, -v.y); railways(ink, v.k, shown, dark); ink.restore() } })
  for (const k of shown) { const l = strewn[k]; if (!l) continue
    const big = l.length < 1600, color = k === 'spot' ? '#9a6b9e' : LAYERS[k][2]; list.push({ key: k, draw: (ink, at, v, a) => {
      const q = big ? Math.min(3, Math.max(2, 2 / Math.sqrt(v.k))) : Math.min(2.5, Math.max(.6, 1.5 / Math.sqrt(v.k))); ink.beginPath(); if (!big) ink.globalAlpha = a * .6
      for (let i = 0; i < l.length; i += 2) { const x = (l[i] - v.x) / v.k, y = (l[i + 1] - v.y) / v.k; if (x > -4 && y > -4 && x < v.w + 4 && y < v.h + 4) ink.rect(x - q, y - q, q * 2, q * 2) }
      if (big) { ink.lineWidth = 1.6; ink.strokeStyle = card; ink.stroke() } ink.fillStyle = '#b98aa2'; ink.fillStyle = dark ? `color-mix(in srgb, ${color} 45%, #fff)` : color; ink.fill() } }) }
  if (jam && jams.list) list.push({ key: `jam ${jam}`, draw: (ink, at, v) => drawJams(ink, at, v, jam, JAM[+dark], card, css('--fg')) })
  return list
}
const tenK = (v) => fmt(Math.round(v / 1e3) / 10) // 寫幾萬
export const crowded = (l, { x, y, k }, w, h) => k > CELLS && l.reduce((n, g) => n + (g.x > x && g.z > y && g.x < x + w * k && g.z < y + h * k), 0) > 40
const grow = (k, far, close, a, b) => a + (b - a) * Math.min(1, Math.max(0, (far - k) / (far - close))) // 從 far 放大到 close，大小從 a 慢慢變成 b，不會跳
const square = (l, k) => k > .1 ? grow(k, .36, .2, 2.5, TINY.has(l) ? 4 : 7) : grow(k, .1, .075, TINY.has(l) ? 4 : 7, 10)
// 社區的點：一區兩千個，每一格都畫舊手機要一秒。先畫成比畫面大一圈的一張，拖動時只移那一張，滑出那一圈、換大小（fresh）或條件變了才重畫
const plot = document.createElement('canvas'), EDGE = 120; let drawn = null // drawn：那一張是照什麼畫的
function dots(ink, { list, hits, v, a, fresh, color }) {
  const s = ink.getTransform().a, { x, y, k, w, h } = v, o = drawn, left = (x - o?.x) / k, top = (y - o?.y) / k, m = EDGE * o?.k / k, zoom = k / o?.k, key = [s, w, h, ...color].join()
  if (!o || o.hits !== hits || o.list !== list || o.key !== key || (fresh ? zoom !== 1 : zoom > 1.12 || zoom < .8) || Math.max(-left, left + w - w / zoom) > m || Math.max(-top, top + h - h / zoom) > m) {
    plot.width = (w + EDGE * 2) * s; plot.height = (h + EDGE * 2) * s; const i = plot.getContext('2d'), all = (l, r, put) => { for (const g of l) { const u = (g.x - x) / k, z = (g.z - y) / k; if (u > -EDGE - r && z > -EDGE - r && u < w + EDGE + r && z < h + EDGE + r) put(u, z) } }
    i.setTransform(s, 0, 0, s, EDGE * s, EDGE * s); i.fillStyle = color[0]; i.globalAlpha = .5; i.beginPath(); const small = grow(k, .11, .075, 1.3, 2.6), r = grow(k, .2, .075, 2.6, 5.5); all(list.filter((g) => !g.off && !g.hit), small, (u, z) => { i.moveTo(u + small, z); i.arc(u, z, small, 0, 7) }); i.fill()
    i.globalAlpha = 1; i.fillStyle = color[1]; i.strokeStyle = color[2]; i.lineWidth = grow(k, .2, .075, .8, 1.5); all(hits, r, (u, z) => { i.beginPath(); i.arc(u, z, r, 0, 7); i.fill(); i.stroke() }); drawn = { x, y, k, hits, list, key }
    ink.globalAlpha = a; return ink.drawImage(plot, -EDGE, -EDGE, w + EDGE * 2, h + EDGE * 2)
  }
  ink.globalAlpha = a; ink.drawImage(plot, -left - m, -top - m, (w + EDGE * 2) / zoom, (h + EDGE * 2) / zoom)
}
// 畫面上已經有字、有點的地方：[中間 x, y, 半寬, 半高]。64 像素一格，只跟同一格的比；災害打開有幾千個，一個一個比，拖一下地圖會停住一秒
export function taken(l) {
  const cells = new Map, some = ([x, y, a, b], f) => { for (let i = Math.floor((x - a) / 64); i <= (x + a) / 64; i++) for (let j = Math.floor((y - b) / 64); j <= (y + b) / 64; j++) if (f(i * 4096 + j)) return true; return false }
  const push = (...l) => { for (const q of l) some(q, (c) => { const at = cells.get(c); if (at) at.push(q); else cells.set(c, [q]) }) }; push(...l)
  return { push, free: (x, y, a, b) => !some([x, y, a, b], (c) => cells.get(c)?.some(([p, q, c, e]) => Math.abs(p - x) < a + c && Math.abs(q - y) < b + e)) }
}
// 地圖上的點、牌子、字，照畫的順序：{ key 同一個東西下一次還在就不用淡入, draw(筆, 座標換成畫面位置, 畫面, 透明度) }。ink 在這裡只用來量字多寬
export function pins(ink, d, view, w, h, { shown, sel, hits, held, names, risk, quiet, jam, low }) {
  if (quiet) hits = []
  const k = view.k, near = k < .075, px = (x, z) => [(x - view.x) / k, (z - view.y) / k], dark = isDark(), list = [], add = (key, draw) => list.push({ key, draw })
  const [card, accent, onAccent, fg, fg3, soil] = ['--card', '--accent', '--on-accent', '--fg', '--fg3', '--land'].map(css), font = getComputedStyle(document.body).fontFamily
  const inView = (x, y, m = 90) => x > -m && y > -m && x < w + m && y < h + m, seenBy = (v, x, y) => x > -20 && y > -20 && x < v.w + 20 && y < v.h + 20 // 挑的時候多挑一圈，滑一下、縮一點邊上才不會空空的
  const boxes = taken(held), { free } = boxes, signs = [], wide = (s, f) => { ink.font = `${f} ${font}`; return ink.measureText(s).width / 2 }
  const word = (key, text, a, b, f, color, edge, dy = () => 0) => add(key, (ink, at, v) => { const [x, y] = at(a, b), t = y + dy(v.k); ink.font = `${f} ${font}`; ink.lineWidth = edge; ink.strokeStyle = soil; ink.strokeText(text, x, t); ink.fillStyle = color; ink.fillText(text, x, t) })
  const top5 = shown.includes('seen') ? tags(ink, d.seen.map((o) => [o, o.x, o.z]).filter(([, x, z]) => inView(...px(x, z))).sort((a, b) => pct(b[0]) - pct(a[0])), px, boxes, free, font, dark) : []
  if (jam && jams.list) add(`jam ${jam}`, (ink, at, v) => drawJams(ink, at, v, jam, JAM[+dark], card, fg))
  // 租金地圖：拉遠了、一個畫面超過 40 個門牌，就合成圈，寫那一帶的月租
  const lets = leasing(), many = lets ? crowded(hits, view, w, h) : !near && hits.length > 40; if (many) gather(hits, k); else bunches = bunchOf = [] // 打開捷運、災害也一樣照遠近合成圈，不然幾千個點把範圍蓋住了（使用者 2026-12-29）
  const counts = [] // 圈裡的數字最後才寫，淹水紀錄、設施的點才不會蓋住它
  for (const b of bunches) {
    const [x, y] = px(b.x, b.z), text = !lets ? `${int(b.n)}筆` : b.rent ? tenK(b.rent) : ''; b.r = lets && !text ? 4 : Math.max(wide(text, '700 13px') + 5, lets ? 13 + Math.min(9, Math.sqrt(b.n) / 3) : 14 + Math.min(12, Math.sqrt(b.n) / 2)); if (!inView(x, y, 200)) continue; boxes.push([x, y, b.r, b.r])
    add(`bunch ${b.key} ${text}`, (ink, at, v, a) => { const [x, y] = at(b.x, b.z); ink.beginPath(); ink.arc(x, y, b.r, 0, 7); ink.fillStyle = accent; ink.globalAlpha = a * .9; ink.fill(); ink.globalAlpha = a; ink.lineWidth = 1.5; ink.strokeStyle = card; ink.stroke() })
    if (text) counts.push({ key: `count ${b.key} ${text}`, draw: (ink, at) => { const [x, y] = at(b.x, b.z); ink.font = `700 13px ${font}`; ink.lineWidth = 3; ink.strokeStyle = accent; ink.strokeText(text, x, y + 1); ink.fillStyle = onAccent; ink.fillText(text, x, y + 1) } })
  }
  const above = [], tracks = shown.filter((l) => nets[l]), hidden = (x, y, tw) => y > low - 16 || (y > low - 44 && (low < h ? x + tw > w - 190 : x - tw < 330)) // above：捷運、鐵路的車站和線的名牌畫在社區的點上面；hidden：會被底下那張、資料來源那一格蓋住
  for (const l of shown) { if (l === 'spot' || l === 'seen') continue
    const [, letter, color] = LAYERS[l], q = square(l, k), rail = nets[l]?.lines, all = rail ? nets[l].stops : d.poi[l]
    for (const [n, a, b] of all) { const [x, y] = px(a, b); if (!inView(x, y)) continue; boxes.push(near ? [x, y, q, q] : [x, y, 1, 1]); if ((near && l !== 'tower' && l !== 'inn') || (l in NETS && k < .3)) signs.push([n, a, b, color, l]) }
    (rail ? above : list).push({ key: l, draw: (ink, at, v) => { const q = square(l, v.k); ink.lineWidth = 1; ink.strokeStyle = card; ink.font = `700 ${Math.round(Math.max(10, q * 1.3))}px ${font}`
      for (const [, a, b, on] of all) { const [x, y] = at(a, b); if (!seenBy(v, x, y)) continue; ink.beginPath()
        if (rail) { const r = Math.max(2.4, q * .8); ink.arc(x, y, r, 0, 7); ink.fillStyle = '#fff'; ink.fill(); ink.lineWidth = r * .4; ink.strokeStyle = on.length > 1 ? '#222' : rail[on[0]].c[1]; ink.stroke(); continue } // 白底一圈線的顏色；黑圈是可以轉車的
        ink.roundRect(x - q, y - q, q * 2, q * 2, q * .4); ink.fillStyle = dark && q < 6 ? '#b98aa2' : color; ink.fill(); ink.stroke(); if (q > 6) { ink.fillStyle = '#fff'; ink.fillText(letter, x, y + .5) } } } }) }
  boxes.push(...names()) // 圈分好，區名讓開以後的位置
  // 捷運、鐵路的名牌：一條線一個，掛在兩站中間
  for (const { n, c, at: l } of tracks.flatMap((k) => nets[k].lines)) { const tw = wide(n, '600 12px') + 7; for (let i = 0; i < l.length; i += 2) { const a = l[i] / 100, b = l[i + 1] / 100, [x, y] = px(a, b); if (x < tw || y < 50 || x > w - tw || hidden(x, y, tw) || !free(x, y, tw, 10)) continue
    boxes.push([x, y, tw + 2, 12]); above.push({ key: `line ${n} ${i}`, draw: (ink, at) => { const [x, y] = at(a, b); ink.beginPath(); ink.roundRect(x - tw, y - 10, tw * 2, 20, 10); ink.fillStyle = c[0]; ink.fill(); ink.lineWidth = 1.5; ink.strokeStyle = '#fff'; ink.stroke(); ink.fillStyle = c[3]; ink.font = `600 12px ${font}`; ink.fillText(n, x, y + .5) } }); break } }
  // 國道的名牌：哪一條、往哪邊、幾點到幾點，掛在線的旁邊
  jams.plates = []; if (jam && jams.list) { const all = jams.list.filter((o) => o.t[jam] && jamSeen(o, { ...view, w, h })).sort((a, b) => !!b.m - !!a.m)
    // 線先佔好位置，名牌、路名、價錢牌都不壓在上面
    for (const o of all) if (o.m) { const [a, b, u, v] = o.at[0], [x, y] = px(a, b), f = jamSide(o, k); boxes.push([x + u * f, y + v * f, 8, 8]) } else trace(o, px, k).forEach(([x, y], i, l) => { if (!i) return; const [a, b] = l[i - 1], n = Math.ceil(Math.hypot(x - a, y - b) / 12); for (let j = 0; j < n; j++) { const p = a + (x - a) * j / n, q = b + (y - b) * j / n; if (inView(p, q)) boxes.push([p, q, 5, 5]) } })
    for (const o of all) { const text = `${jamRoad(o)}${o.m ? jamSpot(o) : o.w} ${o.t[jam]}`, tw = wide(text, '600 12px') + 8, f = jamSide(o, k), [a0, b0, u0, v0] = o.at[0], at = o.m ? [[a0, b0, u0, v0], [a0, b0, 0, -1], [a0, b0, -1, 0]] : o.at; let put = null
      // 先試開車的那一邊，沒位子再換對面、再遠一點；出口的那個圈，上下左右都可以
      for (const [g, more] of [[1, 0], [-1, 0], [1, 14], [-1, 14]]) { for (const [i, [a, b, u, v]] of at.entries()) { const [x, y] = px(a, b); if (x < 0 || y < 0 || x > w || y > low) continue; const out = 11 + more + Math.abs(u) * tw + Math.abs(v) * 10, from = o.m || g > 0 ? f : -2, dx = (o.m ? u0 : u) * from + u * out * g, dy = (o.m ? v0 : v) * from + v * out * g; if (x + dx < tw + 4 || x + dx > w - tw - 4 || y + dy < 14 || hidden(x + dx, y + dy, tw) || !free(x + dx, y + dy, tw + 2, 12)) continue; put = { o, a, b, dx, dy, w: tw, key: `jamtag ${jam} ${text} ${i} ${g} ${more}` }; break } if (put) break }
      if (!put) continue; const { a, b, dx, dy } = put; boxes.push([...px(a, b).map((n, i) => n + [dx, dy][i]), tw + 2, 12]); jams.plates.push(put)
      above.push({ key: put.key, draw: (ink, at) => { const [p, q] = at(a, b), x = p + dx, y = q + dy; ink.beginPath(); ink.roundRect(x - tw, y - 10, tw * 2, 20, 10); ink.fillStyle = JAM[+dark]; ink.fill(); ink.lineWidth = 1.5; ink.strokeStyle = o === jams.sel ? fg : card; ink.stroke(); ink.fillStyle = dark ? '#1d1d1d' : '#fff'; ink.font = `600 12px ${font}`; ink.fillText(text, x, y + .5) } }) } }
  const lit = many ? [] : hits.map((g) => [g, ...px(g.x, g.z)]).filter(([, x, y]) => inView(x, y)), onScreen = ([, x, y]) => x > 0 && y > 0 && x < w && y < h
  if (!many && !quiet) {
    let fresh = true; add('dots', (ink, at, v, a) => { dots(ink, { list: d.list, hits, v, a, fresh, color: [fg3, accent, card] }); fresh = false })
  }
  list.push(...above)
  // 淹水紀錄、海砂屋也是點，畫在社區上面，不然市區的全被蓋住
  if (risk.includes('salt')) for (const { i, hazard } of d.parts) if (hazard?.salt) { const [u, z] = hazard.at; for (const [a, b] of hazard.salt) { const [x, y] = px(u + a / 100, z + b / 100); if (inView(x, y)) boxes.push([x, y, 1, 1]) }
    add(`salt ${i}`, (ink, at, v) => { ink.fillStyle = RED[+dark]; ink.strokeStyle = card; ink.lineWidth = 1; for (const [a, b] of hazard.salt) { const [x, y] = at(u + a / 100, z + b / 100); if (!seenBy(v, x, y)) continue; ink.beginPath(); ink.moveTo(x, y - 6); ink.lineTo(x + 6, y); ink.lineTo(x, y + 6); ink.lineTo(x - 6, y); ink.closePath(); ink.fill(); ink.stroke() } }) }
  // 淹水紀錄：一處一個圓，淹過兩年以上的寫淹過幾年；再放大就寫是哪幾年
  if (risk.includes('wet')) { const all = [...new Map(d.parts.flatMap(({ hazard: h }) => (h?.wet ?? []).map(([a, b, ...y]) => [h.at[0] + a / 100, h.at[1] + b / 100, y])).map((s) => [s.slice(0, 2).map((v) => v.toFixed(2)).join(), s])).values()].sort((a, b) => a[2].length - b[2].length), blue = DEEP[4][+dark]
    for (const [a, b, y] of all) { const [x, z] = px(a, b), r = y.length > 1 ? 10 : 5; if (inView(x, z)) boxes.push([x, z, r, r]) }
    add('wet', (ink, at, v) => { ink.strokeStyle = card; ink.lineWidth = 1.5; for (const [a, b, l] of all) { const [x, y] = at(a, b); if (!seenBy(v, x, y)) continue; ink.beginPath(); ink.arc(x, y, l.length > 1 ? 10 : 5, 0, 7); ink.fillStyle = blue; ink.fill(); ink.stroke(); if (l.length > 1) { ink.fillStyle = dark ? '#10202c' : '#fff'; ink.font = `700 13px ${font}`; ink.fillText(l.length, x, y + 1) } } })
    // 範圍是哪一年的：先寫在它正中間；中間不在畫面上、或被擋住了，就在看得到的地方找一格空的
    if (k < .09) { const step = 2 ** Math.ceil(Math.log2(90 * k)), mid = [view.x + w * k / 2, view.y + h * k / 2], far = ([x, y]) => Math.hypot(x - mid[0], y - mid[1])
      const spots = ([a, b, c, e]) => { const l = [], [r, s] = [Math.min(c, view.x + w * k), Math.min(e, view.y + h * k)]; for (let x = Math.ceil(Math.max(a, view.x) / step); x * step < r; x++) for (let y = Math.ceil(Math.max(b, view.y) / step); y * step < s; y++) l.push([x * step, y * step]); return l.sort((a, b) => far(a) - far(b)) }
      for (const { i, hazard: h, paths } of d.parts) for (const [n, [p, y, box, a, b]] of (h?.been ?? []).entries()) { const o = [h.at[0] + box[0] / 100, h.at[1] + box[1] / 100, h.at[0] + box[2] / 100, h.at[1] + box[3] / 100]; if (a === undefined || o[0] > view.x + w * k || o[1] > view.y + h * k || o[2] < view.x || o[3] < view.y) continue; const tw = wide(y, '600 12px'), put = ([u, v]) => { const [x, z] = px(u, v); if (!inView(x, z) || x < tw || x > w - tw || !free(x, z, tw + 2, 8)) return false; boxes.push([x, z, tw + 2, 8]); word(`been ${i} ${n} ${u},${v}`, `${y}`, u, v, '600 12px', blue, 3); return true }
        if (!put([h.at[0] + a / 100, h.at[1] + b / 100])) spots(o).some((q) => probe.isPointInPath(p, (q[0] - h.at[0]) * 100, (q[1] - h.at[1]) * 100, 'evenodd') && probe.isPointInPath(paths.ring, ...q, 'evenodd') && put(q)) } }
    if (k < .09) for (const [a, b, y] of [...all].reverse()) { const t = y.map((n) => n + 2020).join('、'), tw = wide(t, '600 12px'), [x, z] = px(a, b), low = y.length > 1 ? 19 : 14; if (!inView(x, z) || !free(x, z + low, tw, 6)) continue; boxes.push([x, z + low, tw, 6]); word(`wet ${a},${b}`, t, a, b, '600 12px', blue, 3, () => low) } }
  const chosen = sel && d.list.find((g) => g.key === sel)
  // 一個門牌的月租（萬元）和幾份租約；只有一兩份的用白底，比較不能當行情
  const lease = (g, strong) => {
    const text = tenK(WAYS.blocks.conds.rent.get(g)), tail = `${g.now.length}份`, pale = !strong && g.now.length < 3, f = `700 ${strong ? 15 : 13}px`, tw = wide(tail, '600 11px') + 1.5, pad = strong ? 9 : 6, bw = wide(text, f) + tw + pad, bh = strong ? 14 : 11
    add(`${strong ? 'chosen' : 'tag'} ${g.key} ${text} ${tail}`, (ink, at) => { const [x, y] = at(g.x, g.z); ink.beginPath(); ink.roundRect(x - bw, y - bh, bw * 2, bh * 2, 8); ink.fillStyle = strong ? fg : pale ? card : accent; ink.fill(); ink.lineWidth = 1.5; ink.strokeStyle = pale ? accent : card; ink.stroke(); ink.fillStyle = strong ? card : pale ? accent : onAccent; ink.font = `${f} ${font}`; ink.fillText(text, x - tw, y + 1); ink.font = `600 11px ${font}`; ink.fillText(tail, x + bw - pad - tw + 1.5, y + 1.5) }); boxes.push([...px(g.x, g.z), bw, bh])
  }
  const tag = (g, strong) => {
    if (lets) return lease(g, strong)
    const text = `${g.saved ? '★\u2009' : ''}${g.k === 'h' && !sole() ? `透天\u2009${int(WAYS.blocks.conds.total.get(g))}` : Math.round(WAYS.blocks.conds.unit.get(g) ?? 0) || '－'}`, f = `700 ${strong ? 15 : 13}px`, bw = wide(text, f) + (strong ? 9 : 6), bh = strong ? 14 : 11
    add(`${strong ? 'chosen' : 'tag'} ${g.key} ${text}`, (ink, at) => { const [x, y] = at(g.x, g.z); ink.beginPath(); ink.roundRect(x - bw, y - bh, bw * 2, bh * 2, 8); ink.fillStyle = strong ? fg : accent; ink.fill(); ink.lineWidth = 1.5; ink.strokeStyle = card; ink.stroke(); ink.fillStyle = strong ? card : onAccent; ink.font = `${f} ${font}`; ink.fillText(text, x, y + 1) }); boxes.push([...px(g.x, g.z), bw, bh])
  }
  if (chosen) boxes.push([...px(chosen.x, chosen.z), 24, 16])
  // 收藏了、但不符合現在條件的，也看得到在哪裡
  if (!quiet) for (const g of d.list) { if (!g.saved || g.hit || g.key === sel) continue; const [x, y] = px(g.x, g.z); if (!inView(x, y)) continue; boxes.push([x, y, 9, 9]); add(`star ${g.key}`, (ink, at) => { const [x, y] = at(g.x, g.z); ink.font = `700 18px ${font}`; ink.lineWidth = 4; ink.strokeStyle = card; ink.strokeText('★', x, y); ink.fillStyle = accent; ink.fillText('★', x, y) }) }
  // 成交多的先掛價錢牌，擠不下的留著點，放大就掛得上
  // 畫面上的先挑，邊上多挑的那一圈等路名也排好了再挑：邊上那幾區讀進來了沒有，才不會改變畫面上寫什麼。收藏的最先（只有登入版有）
  const hang = (l, most) => { let n = 0; for (const [g, x, y] of l.sort((a, b) => !!b[0].saved - !!a[0].saved)) { if (n >= (k > .14 ? 16 : most)) break; const house = !lets && g.k === 'h' && !sole(); if (g.key === sel || (!g.saved && !free(x, y, house ? 42 : lets ? 32 : 17, 12)) || !WAYS.blocks.conds[lets ? 'rent' : house ? 'total' : 'unit'].get(g)) continue; tag(g); n++ } }
  hang(lit.filter(onScreen), w * h / 5200)
  for (const [n, a, b, color, l] of signs) { const tw = wide(n, '600 12px'), [x, y] = px(a, b), low = square(l, k) + 9; if (tw > 80 || !free(x, y + low, tw, 6)) continue; boxes.push([x, y + low, tw, 6]); word(`sign ${n} ${a},${b}`, n, a, b, '600 12px', dark ? fg : color, 3, (k) => square(l, k) + 9) }
  // 路名
  const told = new Set; for (const [n, big, l] of d.names) { if (told.has(n) || /專用道|公路|線$|高架|匝道|隧道|橋$/.test(n)) continue; if (!big && k > .06) continue; const tw = wide(n, '500 12px'); for (const [a, b] of l) { const [x, y] = px(a, b); if (x < tw || y < 50 || x > w - tw || y > h - 10 || !free(x, y, tw + 6, 10)) continue; boxes.push([x, y, tw + 24, 24]); word(`road ${n} ${a},${b}`, n, a, b, '500 12px', fg3, 3); told.add(n); break } }
  hang(lit.filter((o) => !onScreen(o)), (w + h + 180) * 180 / 5200)
  list.push(...counts, ...top5); if (chosen) tag(chosen, true)
  return { list, many }
}
// 車位價格最多四階，照這一區的行情分，越深越貴：[不到多少, 淺色, 深色, 圖例的字]
const SHADES = [['#efe4ee', '#3d343d'], ['#d9c0d8', '#59465a'], ['#bf9bc0', '#7a5d7c'], ['#9a6b9e', '#a27fa5']]
export const shades = (d) => { const l = [...new Set(d.step)]; return [...l, Infinity].map((v, i) => [v, ...SHADES[i + 3 - l.length], v === Infinity ? `${l.at(-1)}～` : `～${v - 1}`]) }

/* ---------- 一個社區 ---------- */
export const ym = (m) => `${2023 + Math.floor((m + 11) / 12)}/${(m + 11) % 12 + 1}` // 0 是 2023/12
export function sheet(g, row, d) {
  if (leasing()) return letting(g, row, d)
  const l = g.s, some = g.hit && g.now.length < l.length, hit = new Set(g.hit ? g.now : []), least = (k) => WAYS.blocks.conds[k].get(g), n = core(g, 4).length
  const facts = [['總價', int(least('total')), '萬'], ['屋齡', g.age ?? '－', g.age === null ? '' : '年'], ...g.spot ? [['附近車位', int(g.spot), '萬']] : []]
  const about = [`${g.hit ? '' : '沒有符合的，'}總價${n === 1 ? '只有 1 筆成交' : `是${g.hit ? some ? '符合條件的' : '' : '全部'} ${n} 筆成交的中位數`}`, g.y && `<span>${g.y.slice(0, 4)} 年 ${+g.y.slice(5)} 月完工</span>`, g.n && `<span>${g.n} 層樓</span>`].filter(Boolean).join('・')
  // 買到以後可以怎麼租：能不能登記民宿只是說明，不替人篩掉
  const town = d.town, k = town[g.k], use = !state.from.startsWith('buy') ? '' : `<h3 class="cap">買到以後可以怎麼租</h3><dl>${row('租給長住的人', k[3] >= FEW ? `一個月 ${int(k[5])} 元` : '－', k[3] >= FEW ? `${town.t}的${TYPES[g.k]}整間，中位數` : `${town.t}的${TYPES[g.k]}租約太少`)}${g.k === 'h' ? row('日租', '要先登記民宿', `${town.b[0] ? `${town.t}有 ${int(town.b[0])} 家登記的` : `${town.t}還沒有登記的民宿`}；土地、執照都符合才行`) : row('日租', '不能登記民宿', '公寓大廈的一戶不行，整棟一起申請才可以')}</dl>`
  // 跟鄰居隔多遠、一層幾戶、有沒有管理組織
  const shared = l.filter((s) => s[7]).length, door = `${areas(g, row)}<h3 class="cap">跟鄰居</h3><dl>${g.k === 'h' ? row('最近的門牌', g.gap === undefined ? '沒有資料' : `${g.gap} 公尺`, g.gap >= APART ? '可能是獨棟，不是保證' : g.gap === 0 ? '同一個位置還有別的門牌' : '')  : row('一層幾戶', shared ? '有 3 戶以上的' : '沒有資料', shared && shared < l.length ? '其中幾個門號' : shared ? '' : '登錄的地址裡，沒看到同一層 3 戶以上')}${row('管理組織', g.org === undefined ? '沒有資料' : g.org ? '有' : '沒有', '實價登錄寫的')}</dl>`
  // 在範圍裡、旁邊 50 公尺內有、不在
  const where = (v, yes, name) => v && v !== -1 ? [yes, name] : [v ? '旁邊 50 公尺內有' : '不在範圍裡', name], risk = `<h3 class="cap">災害範圍</h3><dl>${[
    FLOOD_SIM && ['淹水模擬', ...d.risk.includes('flood') ? where(g.f, `${['0.3～0.5', '0.5～1', '1～2', '2～3', '3'][g.f - 1]} 公尺${g.f === 5 ? '以上' : ''}`, '一天下 500 毫米雨的模擬') : ['沒有資料', '']],
    ['淹水紀錄', g.w ? `${g.w.slice(1).map((n) => n + 2020).join('、')} 年` : '沒有查到', g.w ? g.w[0] ? `離 ${g.w[0]} 公尺` : '就在旁邊' : '300 公尺內，2021～2025 年'],
    ['淹過的範圍', ...!d.asks ? ['沒有資料', ''] : g.e && g.e !== -1 ? [`${g.e.slice(1).join('、')} 年`, g.e[0] ? `最深 ${g.e[0] / 100} 公尺` : '沒有寫多深'] : [g.e ? '旁邊 50 公尺內有' : '沒有畫到', town.c === '台北市' ? '1991～2026 年' : '2004～2016 年的大淹水']],
    ['斷層', ...where(g.q, '在範圍裡', typeof g.q === 'string' ? `${g.q}地質敏感區` : '已公告的 22 條，另外 5 條還沒有範圍檔')],
    ['山崩', ...where(g.l, '在範圍裡', '山崩與地滑地質敏感區')],
    d.risk.includes('sink') && ['地層下陷', g.s2 ? `一年 ${['1～2', '2～3', '3'][g.s2 - 1]} 公分${g.s2 === 3 ? '以上' : ''}` : '一年不到 1 公分', ''],
    d.salt && ['海砂屋', g.salt?.[3] ? '門牌在名冊上' : g.salt ? '附近有列管的' : '附近沒有列管的', g.salt ? `${g.salt[3] ? '' : `離 ${g.salt[0]} 公尺，`}${g.salt[1] ? '要拆除重建' : '可以補強'}` : '100 公尺內']].filter(Boolean).map((r) => row(...r)).join('')}</dl><p class="small">${FLOOD_SIM ? '淹水模擬圖依規定只供防災參考。' : ''}沒有查到、不在範圍裡，都不代表不會發生；靠近邊界的以公告的圖為準。${d.salt ? '海砂屋只有台北市的名冊，沒列的不代表不是。' : ''}</p>${g.salt ? `<details class="fold"><summary>名冊上那一案的門牌</summary><p>${g.salt[2]}</p></details>` : ''}`
  // 預售約交屋後才登錄，日期和價錢都是簽約那時候的
  const early = l.filter((s) => apart(g, s) === '預售約')
  const deals = l.slice(0, 40).map((s) => `<tr${some && hit.has(s) ? ' class="hit"' : ''}><th scope="row">${ym(s[0])}${early.includes(s) ? '<small>預售</small>' : g.odd?.has(s) ? '<small>特殊交易</small>' : ''}</th><td>${g.k === 'h' ? '整棟' : s[1]}</td><td>${fmt(s[2])}${s[8] && s[6] && !(s.length > 10) && g.k !== 'h' ? '<small>可能含車位</small>' : ''}${s[8] ? `<small>室內 ${fmt(s[8])}</small>` : ''}</td><td>${int(s[4])}${s[6] ? `<small>含車位${s[6] > 0 ? ` ${int(s[6])}` : ''}</small>` : ''}</td><td>${s[5] ? fmt(s[5]) : '－'}</td></tr>`)
  return `<p class="sub">${TYPES[g.k]}${g.nm || g.o > 1 ? `・${many(g)}` : ''}</p><div class="facts three">${facts.map(([k, v, u]) => `<p><span>${k}</span><b>${v}${u && `<small>${u}</small>`}</b></p>`).join('')}</div><p class="sub">${about}</p>${worth(g, d)}${door}${use}
    ${around(g, d)}${risk}
    <h3 class="cap">近三年成交 ${l.length} 筆${some ? '，有底色的符合條件' : ''}</h3>${early.length ? `<p class="small">${early.length === l.length ? '都' : `其中 ${early.length} 筆`}是預售約，價錢是簽約那時候談的。</p>` : ''}<table class="deals"><thead><tr><th scope="col">成交</th><th scope="col">樓層</th><th scope="col">坪數</th><th scope="col">總價<br>（萬元）</th><th scope="col">每坪<br>（萬元）</th></tr></thead><tbody>${deals.join('')}</tbody></table>${l.length > 40 ? '<p class="small">只列最近 40 筆。</p>' : ''}`
}
// 坪數寫哪一筆：算得出公設比的裡面，室內大小排在正中間的那一筆（都算不出來就看全部）。權狀、室內是同一間的，才對得起來
const middle = (g) => { const l = g.now.filter((s) => s[8]), k = l.filter((s) => s.length > 10), p = (k.length ? k : l).sort((a, b) => a[8] - b[8]); return p[p.length - 1 >> 1] }
// 權狀拆開來：室內是主建物加陽台，公設比照權狀的寫法算，剩下的是雨遮這些附屬建物，三塊加起來 100%
function areas(g, row) {
  const s = middle(g), h = g.k === 'h'; if (!s) return ''
  const own = s[10], room = Math.min(100 - own, Math.round(s[8] / s[2] * 100)), part = [['in', '室內', room], ['eave', '雨遮等', 100 - room - own], ['own', '公設比', own]].filter(([n, , v]) => v || n === 'own')
  return `<h3 class="cap">坪數</h3><dl>${row('權狀坪數', `${fmt(s[2])} 坪`, h ? '' : own === undefined ? '含公設；車位沒寫幾坪，可能也算在裡面' : '含公設，不含車位')}${row('室內坪數', `${fmt(s[8])} 坪`, s[9] ? `主建物加陽台，陽台 ${fmt(s[9])} 坪` : '主建物，陽台沒有分開寫')}</dl>${h || own === undefined ? '' : `<p class="parts" aria-hidden="true">${part.filter(([, , v]) => v).map(([n, , v]) => `<i class="${n}" style="flex:${v}"></i>`).join('')}</p><ul class="shares">${part.map(([n, name, v]) => `<li><i class="${n}"></i>${name} <b>${v}%</b></li>`).join('')}</ul>`}`
}
// 走路 30 分鐘內的景點和附近、15 分鐘內的嫌惡設施
function around(g, d) {
  const least = (k) => WAYS.blocks.conds[k].get(g), list = (group, v) => Object.keys(LAYERS).filter((k) => k !== 'seen' && groupOf(k) === group && g.near[k] && least(k) <= v)
  const ul = (l) => `<ul class="nearby">${l.map((k) => `<li><i style="background:${LAYERS[k][2]}">${LAYERS[k][1]}</i><span>${g.near[k][1] || LAYERS[k][0]}</span><b>${mins(least(k))}</b></li>`).join('')}</ul>`, good = list('near', 30), bad = list('far', 15).sort((a, b) => g.near[a][0] - g.near[b][0])
  return `${g.spots?.length ? `<h3 class="cap">外國客去過的景點（走路 30 分鐘內）</h3><ul class="nearby">${[...g.spots].sort((a, b) => pct(b[0]) - pct(a[0])).slice(0, 5).map(([o, m]) => `<li><i style="background:${LAYERS.seen[2]}">景</i><span>${o.n}</span><small>${m ? `${!o.g ? '走到中心點' : o.to ? `走到${o.to}` : '走路'} ${m} 分鐘` : '在裡面'}</small><b>${pct(o)}%</b></li>`).join('')}</ul><p class="small">% 是受訪的${state.block.land ? d.lands[state.block.land - 1][0].replace(/宿$/, '宿的') : ''}旅客裡去過的比例，2025 年。</p>` : ''}
    ${good.length ? `<h3 class="cap">附近（走路時間）</h3>${ul(good)}` : ''}
    <h3 class="cap">嫌惡設施（走路 15 分鐘內）</h3>${bad.length ? ul(bad) : ''}<p class="small">${bad.length ? '' : '圖上查不到。'}沒列出來的不代表沒有。</p>`
}
// 一個門牌：月租的中位數，和近一年在那裡簽的每一份租約
function letting(g, row, d) {
  const l = g.s.filter((s) => s[5] === kind()), some = g.hit && g.now.length < l.length, hit = new Set(g.hit ? g.now : []), c = WAYS.blocks.conds, v = g.now.map((s) => s[4]), size = c.size.get(g), n = g.now.length
  const facts = [['月租', int(c.rent.get(g)), '元'], ['坪數', size === null ? '－' : fmt(size), size === null ? '' : '坪'], ['屋齡', g.age ?? '－', g.age === null ? '' : '年'], ['租約', int(n), '份']]
  const about = [n > 1 ? `${!g.hit ? '沒有符合的，這是全部 ' : some ? '符合條件的 ' : ''}${n} 份租約的中位數` : `只有一份${g.hit ? some ? '符合條件' : '租約' : '租約，不符合'}`, n > 1 && `${int(Math.min(...v))}～${int(Math.max(...v))} 元`, g.y && `${g.y.slice(0, 4)} 年 ${+g.y.slice(5)} 月完工`].filter(Boolean).join('・')
  const rows = l.slice(0, 40).map((s) => `<tr${some && hit.has(s) ? ' class="hit"' : ''}><th scope="row">${ym(s[0])}</th><td>${s[1] === '全' ? '整棟' : s[1].length > 4 ? '－' : s[1] || '－'}</td>${kind() ? '' : `<td>${s[3] || '－'}</td>`}<td>${fmt(s[2])}</td><td>${int(s[4])}</td></tr>`)
  return `<p class="sub">${TYPES[g.k]}${g.nm ? `・${g.a}` : ''}</p><div class="facts">${facts.map(([k, v, u]) => `<p><span>${k}</span><b>${v}${u && `<small>${u}</small>`}</b></p>`).join('')}</div><p class="sub">${about}</p>
    <h3 class="cap">近一年簽的 ${l.length} 份${KINDS[kind()]}租約${some ? '，有底色的符合條件' : ''}</h3><table class="deals"><thead><tr><th scope="col">簽約</th><th scope="col">樓層</th>${kind() ? '' : '<th scope="col">幾房</th>'}<th scope="col">坪數</th><th scope="col">月租<br>（元）</th></tr></thead><tbody>${rows.join('')}</tbody></table><p class="small">月租不含車位。${l.length > 40 ? '只列最近 40 份。' : ''}</p>
    <h3 class="cap">跟鄰居</h3><dl>${row('管理組織', g.org === undefined ? '沒有資料' : g.org ? '有' : '沒有', '實價登錄寫的')}</dl>${around(g, d)}`
}
// 成交行情：每坪的中位數、過去十筆有八筆落在哪裡、用了幾筆（make/make-worth.mjs 先算好）。湊不到就說看不出行情，不硬寫
function worth(g, d) {
  const u = g.s.filter((s) => s[5]), [m, pct, n, near] = g.v ?? [], own = u.filter((s) => !apart(g, s)), kinds = [...new Set(u.map((s) => apart(g, s)).filter(Boolean))], line = d.trend?.[g.k] ?? [], at = (p) => int(m * (1 + p / 100))
  if (g.k === 'h') return '<h3 class="cap">成交行情</h3><p class="worth none">透天每一間差太多，不寫行情</p><p class="sub">直接看下面一筆一筆的成交。</p>'
  // 看附近的、寫不出行情的，說明這個社區自己的：地圖上的價錢牌寫的是這個
  const year = own.filter((s) => s[0] >= MONTHS - 12), mine = year.length >= 3 ? year : own
  const self = own.length ? `這個社區自己近 ${mine === year ? 1 : 3} 年 ${mine.length} 筆，中位數 ${fmt(one(med(mine.map((s) => s[5]))))} 萬。` : u.length ? `這個社區自己的只有${kinds.join('、')}。` : '這個社區自己的算不出每坪：車位沒有寫價錢或坪數。'
  const words = m ? `<p class="worth"><b>${fmt(m)}</b> 萬一坪</p><p class="ten">過去十筆有八筆落在 <b>${at(-pct)}～${at(pct)} 萬</b></p><p class="sub">${near ? `附近 500 公尺、屋齡相近的${TYPES[g.k]}，<span>近 1 年 ${n} 筆的中位數</span></p><p class="sub">${self}` : `這個社區近 1 年 ${n} 筆的中位數`}</p>` : `<p class="worth none">成交太少，看不出行情</p><p class="sub">附近 500 公尺內，近 1 年也不夠。</p><p class="sub">${self}</p>`
  return `<h3 class="cap">成交行情</h3>${words}${line.length || u.length > 4 ? graph(u, line, new Set(own), `${d.town.t}${TYPES[g.k]}`, kinds) : ''}${m ? `<p class="small">${line.length ? '曲線每一點是往回看半年的中位數。' : ''}沒有算座向、屋況、漏水、凶宅、頂樓加蓋和裝潢，這些沒有公開資料。</p>` : ''}`
}
// 曲線是同一區、同一種房子的行情，一個點是這個社區的一筆成交，空心的不算行情
function graph(u, line, own, name, kinds) {
  const v = [...u.map((s) => s[5]), ...line.filter(Boolean)], lo = Math.min(...v), hi = Math.max(...v), step = [5, 10, 20, 50, 100].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) < 5) ?? 200, a = Math.floor(lo / step) * step, z = Math.max(a + step, Math.ceil(hi / step) * step), x = (m) => 34 + m / (MONTHS - 1) * 306, y = (n) => 100 - (n - a) / (z - a) * 88
  const said = line.filter(Boolean), d = line.map((n, m) => n === null ? '' : `${line[m - 1] ? 'L' : 'M'}${x(m).toFixed(1)},${y(n).toFixed(1)}`).join('')
  return `<svg class="dots-chart" viewBox="0 0 352 122" role="img" aria-label="近三年每坪，萬元。${said.length ? `${name}從 ${fmt(said[0])} 到 ${fmt(said.at(-1))}；` : ''}${u.length ? `這個社區 ${u.length} 筆，最低 ${fmt(Math.min(...u.map((s) => s[5])))}、最高 ${fmt(Math.max(...u.map((s) => s[5])))}` : '這個社區沒有算得出每坪的成交'}">${Array.from({ length: Math.round((z - a) / step) + 1 }, (_, i) => a + i * step).map((n) => `<path d="M34,${y(n)}h312"/><text x="28" y="${y(n) + 4}" text-anchor="end">${n}</text>`).join('')}${[7, 19, 31].map((m) => `<text x="${x(m)}" y="118" text-anchor="middle">${ym(m).slice(0, 4)}</text>`).join('')}${d && `<path class="trend" d="${d}"/>`}${u.map((s) => `<circle cx="${x(s[0]).toFixed(1)}" cy="${y(s[5]).toFixed(1)}" r="3.6"${own.has(s) ? ' class="hit"' : ''}/>`).join('')}</svg>
    <ul class="marks">${d && `<li><i class="line"></i>${name}的行情</li>`}${own.size ? '<li><i></i>這裡的一筆成交</li>' : ''}${kinds.length ? `<li><i class="open"></i>${kinds.join('、')}，不算在內</li>` : ''}</ul>`
}
