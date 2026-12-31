// 公司官網圖卡上的數字和地圖：shared/data/company.json 與 public/images/taiwan-years.svg。安盈選家、安盈收租、安盈轉租的行情（shared/data/estate/towns.json）換了一期就重跑
// 用法：node scripts/company/make.mjs；要連物價、除權息檔數一起換：node scripts/company/make.mjs <安盈選股的網址>
import { readFileSync, writeFileSync } from 'node:fs'
import { COLORS } from '../../app/utils/company/data.ts'

const at = (f) => new URL(`../../${f}`, import.meta.url)
const json = (f) => JSON.parse(readFileSync(at(f), 'utf8'))
const { county, towns } = json('shared/data/estate/towns.json')
const data = json('shared/data/company.json')

const source = process.argv[2]
if (source) {
  const read = async (path) => {
    const r = await fetch(new URL(path, source))
    if (!r.ok) throw new Error(`${path} 回 ${r.status}`)
    return r.json()
  }
  const { cells } = await read('/api/hub/home')
  const { inflation } = await read('/api/hub/macro-home')
  const year = cells[0].month.slice(0, 4)
  // 年初後面幾個月是照去年估的，不能寫成「這一年每個月有幾檔」
  if (cells.length !== 12 || cells.some((c) => c.estimated || !c.month.startsWith(year))) throw new Error('除權息還有月份是估的，等一整年都有再更新')
  if (inflation.line.length < 100 || inflation.line.at(-1) !== inflation.value) throw new Error('物價的資料形狀變了')
  Object.assign(data, { dividends: { year, counts: cells.map((c) => c.counts.all) }, inflation: { period: inflation.period, line: inflation.line } })
}

// 鄉鎮市區的外框，四捨五入到 grid 公分格，太碎的點拿掉
function rings(d, grid) {
  const out = []
  let x = 0
  let y = 0
  for (const [, c, a, b] of d.matchAll(/([Ml])(-?[\d.]+),(-?[\d.]+)/g)) {
    if (c === 'M') {
      x = +a
      y = +b
      out.push([])
    } else {
      x += +a
      y += +b
    }
    const p = [Math.round(x / grid), Math.round(y / grid)]
    const ring = out.at(-1)
    const q = ring.at(-1)
    if (!q || q[0] !== p[0] || q[1] !== p[1]) ring.push(p)
  }
  return out.filter((r) => r.length > 3)
}
const outline = (d, grid) =>
  rings(d, grid)
    .map((r) => `M${r.map(([x, y], i) => (i ? `${x - r[i - 1][0]},${y - r[i - 1][1]}` : `${x},${y}`)).join('l')}z`)
    .join('')
function view(list, grid, pad) {
  const points = list.flatMap((t) => rings(t.d, grid).flat())
  const edge = (pick, k) => points.reduce((a, p) => pick(a, p[k]), points[0][k])
  const [x, y, right, bottom] = [edge(Math.min, 0), edge(Math.min, 1), edge(Math.max, 0), edge(Math.max, 1)]
  return `${x - pad} ${y - pad} ${right - x + pad * 2} ${bottom - y + pad * 2}`
}
const step = (v, cuts) => cuts.filter((c) => v >= c).length

// 幾年所得：跟安盈選家同一個算法，成交最多的那一種房子，30 坪（透天是總價）÷ 所得中位數，分段也是它的 15、20、27
function years(t) {
  const k = ['e', 'p', 'h'].reduce((a, b) => (t[b][0] > t[a][0] ? b : a))
  const deal = t[k]
  return deal[0] < 10 ? null : (k === 'h' ? deal[2] : deal[1] * 30) / (t.i / 10)
}
const color = towns.map((t) => {
  const v = years(t)
  return v === null ? '#f4f1ea' : COLORS.steps[step(v, [15, 20, 27])]
})
const taiwan = {
  view: view(towns, 6, 2),
  areas: [...new Set(color)].map((c) => ({
    color: c,
    d: towns
      .filter((_, i) => color[i] === c)
      .map((t) => outline(t.d, 6))
      .join('')
  })),
  borders: county.map((c) => outline(c.d, 6)).join('')
}

// 台北市電梯大樓整戶月租的中位數（萬元）。數字放在重心，擠到邊的幾區挪一點
const MOVE = { 士林區: [4, 2], 中山區: [-1, -7], 中正區: [-3.6, -4], 大安區: [1, 2], 大同區: [-0.9, 0] }
const SMALL = ['大同區', '中正區', '中山區', '松山區', '大安區', '信義區', '萬華區']
const taipei = towns.filter((t) => t.c === '台北市')
if (taipei.length !== 12 || taipei.some((t) => !(t.e[5] > 0))) throw new Error('台北市十二區要都有月租')
function middle(d) {
  const ring = rings(d, 1).sort((a, b) => b.length - a.length)[0]
  let area = 0
  let sumX = 0
  let sumY = 0
  ring.forEach(([x, y], i) => {
    const [u, w] = ring[(i + 1) % ring.length]
    const c = x * w - u * y
    area += c
    sumX += (x + u) * c
    sumY += (y + w) * c
  })
  return [sumX / 3 / area, sumY / 3 / area]
}
const rents = {
  view: view(taipei, 1, 3),
  towns: taipei.map((t) => {
    const [x, y] = middle(t.d)
    const [dx, dy] = MOVE[t.t] ?? [0, 0]
    const rent = t.e[5]
    return {
      name: t.t,
      d: outline(t.d, 1),
      x: x + dx,
      y: y + dy + 3.6,
      value: (rent / 1e4).toFixed(1),
      step: step(rent, [38000, 45000, 60000]),
      size: SMALL.includes(t.t) ? 8.5 : 10.5
    }
  })
}

writeFileSync(at('shared/data/company.json'), JSON.stringify({ ...data, rents }) + '\n')
// 台灣地圖最大（135 KB），存成自己的檔，不放進 HTML
writeFileSync(
  at('public/images/taiwan-years.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${taiwan.view}"><g stroke="#fff" stroke-width=".7" stroke-linejoin="round">${taiwan.areas.map((a) => `<path fill="${a.color}" d="${a.d}"/>`).join('')}</g><path fill="none" stroke="#9d927f" stroke-linejoin="round" d="${taiwan.borders}"/></svg>\n`
)
