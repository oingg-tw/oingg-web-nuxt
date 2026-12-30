// 圖卡上兩張地圖的外框和分段
import { county, towns } from '../../estate/data/towns.json'
import { COLORS } from './data.js'

// 鄉鎮市區的外框，四捨五入到 grid 公分格，太碎的點拿掉
function rings(d, grid) {
  const out = []; let x = 0, y = 0
  for (const [, c, a, b] of d.matchAll(/([Ml])(-?[\d.]+),(-?[\d.]+)/g)) { if (c === 'M') { x = +a; y = +b; out.push([]) } else { x += +a; y += +b } const p = [Math.round(x / grid), Math.round(y / grid)], q = out.at(-1).at(-1); if (!q || q[0] !== p[0] || q[1] !== p[1]) out.at(-1).push(p) }
  return out.filter(r => r.length > 3)
}
const outline = (d, grid) => rings(d, grid).map(r => `M${r.map(([x, y], i) => i ? `${x - r[i - 1][0]},${y - r[i - 1][1]}` : `${x},${y}`).join('l')}z`).join('')
const view = (list, grid, pad) => { const p = list.flatMap(t => rings(t.d, grid).flat()), [x, y, X, Y] = [Math.min, Math.max].flatMap(m => [0, 1].map(k => p.reduce((a, b) => m(a, b[k]), p[0][k]))); return `${x - pad} ${y - pad} ${X - x + pad * 2} ${Y - y + pad * 2}` }
const step = (v, cuts) => cuts.filter(c => v >= c).length

// 幾年所得：跟安盈選家同一個算法，成交最多的那一種房子，30 坪（透天是總價）÷ 所得中位數，分段也是它的 15、20、27
const years = t => { const k = ['e', 'p', 'h'].reduce((a, b) => t[b][0] > t[a][0] ? b : a); return t[k][0] < 10 ? null : (k === 'h' ? t.h[2] : t[k][1] * 30) / (t.i / 10) }
const color = towns.map(t => { const v = years(t); return v === null ? '#f4f1ea' : COLORS.steps[step(v, [15, 20, 27])] })
export const taiwan = {
  view: view(towns, 6, 2),
  areas: [...new Set(color)].map(c => ({ color: c, d: towns.filter((_, i) => color[i] === c).map(t => outline(t.d, 6)).join('') })),
  borders: county.map(c => outline(c.d, 6)).join('')
}

// 台北市電梯大樓整戶月租的中位數（萬元）。數字放在重心，擠到邊的幾區挪一點
const MOVE = { 士林區: [4, 2], 中山區: [-1, -7], 中正區: [-3.6, -4], 大安區: [1, 2], 大同區: [-.9, 0] }, SMALL = ['大同區', '中正區', '中山區', '松山區', '大安區', '信義區', '萬華區']
const taipei = towns.filter(t => t.c === '台北市')
if (taipei.length !== 12 || taipei.some(t => !(t.e[5] > 0))) throw new Error('台北市十二區要都有月租')
const middle = d => { const r = rings(d, 1).sort((a, b) => b.length - a.length)[0]; let s = 0, X = 0, Y = 0; r.forEach(([x, y], i) => { const [u, w] = r[(i + 1) % r.length], c = x * w - u * y; s += c; X += (x + u) * c; Y += (y + w) * c }); return [X / 3 / s, Y / 3 / s] }
export const rents = {
  view: view(taipei, 1, 3),
  towns: taipei.map(t => { const [x, y] = middle(t.d), [dx, dy] = MOVE[t.t] ?? [0, 0]; return { name: t.t, d: outline(t.d, 1), x: x + dx, y: y + dy + 3.6, value: (t.e[5] / 1e4).toFixed(1), step: step(t.e[5], [38000, 45000, 60000]), size: SMALL.includes(t.t) ? 8.5 : 10.5 } })
}
