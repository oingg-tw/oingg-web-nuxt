// 公司官網（蔓馥金融科技，之後接 oingg.com）：安盈系列五個網站的入口。只有靜態檔，沒有程式在跑。用法：node company/build.mjs → company/dist/
// 圖上的數字：物價、除權息檔數在 data.json（更新：node company/build.mjs <安盈選股的網址>），房子的跟安盈選家、安盈收租用同一份 estate/data/towns.json
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const at = f => new URL(f, import.meta.url), json = f => JSON.parse(readFileSync(at(f), 'utf8'))

const source = process.argv[2]
if (source) {
  const read = async path => { const r = await fetch(new URL(path, source)); if (!r.ok) throw new Error(`${path} 回 ${r.status}`); return r.json() }
  const { cells } = await read('/api/hub/home'), { inflation } = await read('/api/hub/macro-home')
  const year = cells[0].month.slice(0, 4)
  // 年初後面幾個月是照去年估的，不能寫成「這一年每個月有幾檔」
  if (cells.length !== 12 || cells.some(c => c.estimated || !c.month.startsWith(year))) throw new Error('除權息還有月份是估的，等一整年都有再更新')
  if (inflation.line.length < 100 || inflation.line.at(-1) !== inflation.value) throw new Error('物價的資料形狀變了')
  writeFileSync(at('data.json'), JSON.stringify({ dividends: { year, counts: cells.map(c => c.counts.all) }, inflation: { period: inflation.period, line: inflation.line } }) + '\n')
}
const { dividends, inflation } = json('data.json'), { towns, county } = json('../estate/data/towns.json')

/* ---- 圖 ---- */
const INK = '#8b6820', SOFT = '#e3d5b4', RULE = '#e6dfd2', MUTED = '#66686d', STEPS = ['#eadab3', '#d2b87c', '#b08d4c', '#7d5c17']
const f1 = v => +v.toFixed(1), many = (list, draw) => list.map(draw).join('')
const svg = (cls, w, h, label, body, view = `0 0 ${w} ${h}`) => `<svg class="${cls}" role="img" aria-label="${label}" viewBox="${view}"><g fill="${MUTED}" font-size="13" text-anchor="middle">${body}</g></svg>`
// 電腦的圖寫數字，手機的圖小到讀不出來就不寫（text = false）
function bars(cls, w, h, text) {
  const { year, counts } = dividends, max = Math.max(...counts), top = text ? 24 : 0, base = h - (text ? 28 : 0), step = w / 12, bw = step * .64
  return svg(cls, w, h, `${year} 年每個月的除權息檔數：${many(counts, (n, i) => `${i ? '、' : ''}${i + 1} 月 ${n} 檔`)}`, many(counts, (n, i) => {
    const x = step * (i + .5), high = n / max * (base - top), hot = n === max
    return `<rect x="${f1(x - bw / 2)}" y="${f1(base - high)}" width="${f1(bw)}" height="${f1(high)}" rx="2.5" fill="${hot ? INK : SOFT}"/>` + (text ? `<text x="${f1(x)}" y="${f1(base - high - 8)}"${hot ? ` fill="${INK}" font-weight="700"` : ''}>${n}</text><text x="${f1(x)}" y="${h - 6}">${i + 1}</text>` : '')
  }))
}
function line(cls, w, h, text) {
  const v = inflation.line, [year, month] = inflation.period.split('-').map(Number), low = text ? -1.6 : Math.min(...v), high = text ? 4 : Math.max(...v)
  const left = text ? 34 : 2, top = text ? 14 : 6, base = h - (text ? 28 : 8), X = i => left + i / (v.length - 1) * (w - left - (text ? 14 : 8)), Y = a => base - (a - low) / (high - low) * (base - top)
  if (Math.min(...v) < low || Math.max(...v) > high) throw new Error('物價超出圖的範圍，改 low、high')
  const january = y => v.length - month - (year - y) * 12
  return svg(cls, w, h, `消費者物價年增率近十年，${year} 年 ${month} 月是 ${v.at(-1)}%`,
    many(text ? [0, 2, 4] : [0], t => `<path d="M${left},${f1(Y(t))}H${w}" stroke="${RULE}" stroke-width="1.5"/>` + (text ? `<text x="${left - 8}" y="${f1(Y(t) + 4.5)}" text-anchor="end">${t}</text>` : ''))
    + (text ? many([9, 6, 3, 0], b => `<text x="${f1(X(january(year - b)))}" y="${h - 6}">${year - b}</text>`) : '')
    + `<path fill="none" stroke="${INK}" stroke-width="${text ? 2.5 : 2}" stroke-linejoin="round" d="M${v.map((a, i) => `${f1(X(i))},${f1(Y(a))}`).join('L')}"/><circle cx="${f1(X(v.length - 1))}" cy="${f1(Y(v.at(-1)))}" r="${text ? 5 : 4.5}" fill="${INK}"/>`)
}
// 安盈選貸的例子：600 萬元、2.6%、20 年，每一年繳的錢裡利息和本金各多少
const loan = (() => {
  const principal = 6e6, rate = .026 / 12, pay = principal * rate / (1 - (1 + rate) ** -240), rows = []
  let left = principal
  for (let y = 0; y < 20; y++) { let interest = 0; for (let m = 0; m < 12; m++) { const i = left * rate; interest += i; left -= pay - i } rows.push(interest / pay / 12) }
  return { rows, interest: Math.round((pay * 240 - principal) / 1e4) }
})()
function stack(cls, w, h, text) {
  const top = text ? 10 : 0, base = h - (text ? 28 : 0), step = w / 20, bw = step * .72
  return svg(cls, w, h, '房貸 600 萬元、年利率 2.6%、分 20 年還：每一年繳的錢裡，利息和本金各多少', many(loan.rows, (share, y) => {
    const x = f1(step * y + (step - bw) / 2), cut = top + share * (base - top)
    return `<path fill="${INK}" d="M${x},${top}h${f1(bw)}V${f1(Math.max(top + .5, cut - 1.5))}h${f1(-bw)}z"/><path fill="${SOFT}" d="M${x},${f1(cut)}h${f1(bw)}V${base}h${f1(-bw)}z"/>`
  }) + (text ? many([1, 5, 10, 15, 20], y => `<text x="${f1(step * (y - .5))}" y="${h - 6}">${y}</text>`) : ''))
}
// 鄉鎮市區的外框，四捨五入到 grid 公分格，太碎的點拿掉
function rings(d, grid) {
  const out = []; let x = 0, y = 0
  for (const [, c, a, b] of d.matchAll(/([Ml])(-?[\d.]+),(-?[\d.]+)/g)) { if (c === 'M') { x = +a; y = +b; out.push([]) } else { x += +a; y += +b } const p = [Math.round(x / grid), Math.round(y / grid)], q = out.at(-1).at(-1); if (!q || q[0] !== p[0] || q[1] !== p[1]) out.at(-1).push(p) }
  return out.filter(r => r.length > 3)
}
const outline = (d, grid) => many(rings(d, grid), r => `M${r.map(([x, y], i) => i ? `${x - r[i - 1][0]},${y - r[i - 1][1]}` : `${x},${y}`).join('l')}z`)
const view = (list, grid, pad) => { const p = list.flatMap(t => rings(t.d, grid).flat()), [x, y, X, Y] = [Math.min, Math.max].flatMap(m => [0, 1].map(k => p.reduce((a, b) => m(a, b[k]), p[0][k]))); return `${x - pad} ${y - pad} ${X - x + pad * 2} ${Y - y + pad * 2}` }
// 幾年所得：跟安盈選家同一個算法，成交最多的那一種房子，30 坪（透天是總價）÷ 所得中位數，分段也是它的 15、20、27
const years = t => { const k = ['e', 'p', 'h'].reduce((a, b) => t[b][0] > t[a][0] ? b : a); return t[k][0] < 10 ? null : (k === 'h' ? t.h[2] : t[k][1] * 30) / (t.i / 10) }
const step = (v, cuts) => cuts.filter(c => v >= c).length
const taiwan = () => { const color = towns.map(t => { const v = years(t); return v === null ? '#f4f1ea' : STEPS[step(v, [15, 20, 27])] })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view(towns, 6, 2)}"><g stroke="#fff" stroke-width=".7" stroke-linejoin="round">${many([...new Set(color)], c => `<path fill="${c}" d="${many(towns.filter((_, i) => color[i] === c), t => outline(t.d, 6))}"/>`)}</g><path fill="none" stroke="#9d927f" stroke-linejoin="round" d="${many(county, c => outline(c.d, 6))}"/></svg>` }
// 台北市電梯大樓整戶月租的中位數（萬元）。數字放在重心，擠到邊的幾區挪一點
function rent() {
  const MOVE = { 士林區: [4, 2], 中山區: [-1, -7], 中正區: [-3.6, -4], 大安區: [1, 2], 大同區: [-.9, 0] }, SMALL = ['大同區', '中正區', '中山區', '松山區', '大安區', '信義區', '萬華區']
  const list = towns.filter(t => t.c === '台北市').map(t => ({ ...t, v: t.e[5] / 1e4, k: step(t.e[5], [38000, 45000, 60000]) }))
  if (list.length !== 12 || list.some(t => !(t.v > 0))) throw new Error('台北市十二區要都有月租')
  const middle = t => { const r = rings(t.d, 1).sort((a, b) => b.length - a.length)[0]; let s = 0, X = 0, Y = 0; r.forEach(([x, y], i) => { const [u, w] = r[(i + 1) % r.length], c = x * w - u * y; s += c; X += (x + u) * c; Y += (y + w) * c }); return [X / 3 / s, Y / 3 / s] }
  return svg('', 0, 0, `台北市電梯大樓整戶月租的中位數：${list.map(t => `${t.t} ${t.v.toFixed(1)} 萬元`).join('、')}`, `<g stroke="#fff">${many(list, t => `<path fill="${STEPS[t.k]}" d="${outline(t.d, 1)}"/>`)}</g>` + many(list, t => { const [x, y] = middle(t), [dx, dy] = MOVE[t.t] ?? [0, 0]; return `<text class="wide" x="${f1(x + dx)}" y="${f1(y + dy + 3.6)}" fill="${t.k === 3 ? '#fff' : '#1a1a1a'}" style="font-size:${SMALL.includes(t.t) ? 8.5 : 10.5}px" font-weight="700">${t.v.toFixed(1)}</text>` }), view(list, 1, 3))
}

/* ---- 內文 ---- */
const both = (draw, w, h, mw, mh) => draw('wide', w, h, true) + draw('narrow', mw, mh, false)
// null 是還沒有；公司登記前不公開，登記下來就填（check.mjs 的 LIVE=1 會擋沒填的）
const FACTS = [['公司名稱', '蔓馥金融科技<wbr>股份有限公司'], ['統一編號', null], ['地址', null], ['電子郵件', null]]
const [cpiYear, cpiMonth] = inflation.period.split('-').map(Number), peak = dividends.counts.indexOf(Math.max(...dividends.counts)) + 1
const SITES = [
  ['安盈選股', 'stock', '上市櫃公司的財報、股利和股價，也能照你的條件篩選。', '公司財報、股利和股價', both(bars, 585, 260, 155, 76), `${dividends.year} 年每個月有幾檔股票和 ETF 除權息，${peak} 月最多`],
  ['安盈總經', 'macro', '景氣、物價、利率、匯率，官方統計的最新數字。', '物價、利率和匯率', both(line, 395, 260, 140, 80), `物價比去年同月漲了幾 %，${cpiYear} 年 ${cpiMonth} 月是 ${inflation.line.at(-1)}%`],
  ['安盈選貸', 'loan', '把每一筆貸款填進來，算出這個月的利息，還有先還哪一筆。', '算利息和還款順序', both(stack, 300, 280, 140, 80), `例子：600 萬元、利率 2.6%、還 20 年。深的是每年付的利息，一共 ${loan.interest} 萬元`],
  ['安盈選家', 'home', '拉總價、坪數、屋齡，看每一區有幾筆成交符合。', '自己住，選哪一區', '<img src="/taiwan.svg" alt="台灣地圖，每個鄉鎮市區買一間房要幾年的所得">', `買一間房要幾年的所得<br><span class="steps">${many(STEPS, (c, i) => `<i style="background:${c}"></i>${['15', '20', '27', ''][i]}`)} 年</span>`],
  ['安盈收租', 'rent', '比各區的房價、租金和民宿收入，自己買或當二房東都能看。', '買來出租，選哪一區', rent(), '台北市電梯大樓整戶月租的中位數（萬元）']
]
const DESC = '蔓馥金融科技做的安盈系列，五個網站各查一件事：安盈選股看公司財報與股利，安盈總經看物價與利率，安盈選貸算貸款利息，安盈選家與安盈收租比各區的房價和租金。'
const page = (title, main, head = '') => `<!DOCTYPE html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
${head}<meta name="theme-color" content="#faf9f5">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="stylesheet" href="/site.css">
</head>
<body>
<header class="top"><div class="wrap"><a class="brand" href="/"><img src="/logo-white.png" alt="" width="32" height="32">蔓馥金融科技</a><nav aria-label="主選單"><a class="wide" href="/#series">安盈系列</a><a href="/#company">公司資料</a></nav></div></header>
<main>
${main}
</main>
<footer><div class="wrap"><p>© 2026 蔓馥金融科技</p><a href="https://stock.oingg.com/terms">使用條款</a><a href="https://stock.oingg.com/privacy">隱私權政策</a><a href="https://stock.oingg.com/disclaimer">免責聲明</a></div></footer>
</body>
</html>
`
const home = page('蔓馥金融科技｜安盈系列', `<section class="band"><div class="wrap"><h1>買股票、借錢、找房子<br>先把數字看清楚</h1><p>安盈系列，五個網站，各查一件事。</p></div></section>
<section class="wrap" id="series" aria-label="安盈系列"><ul class="cards">
${SITES.map(([name, sub, long, brief, pic, cap]) => `<li class="card"><div><h2><a href="https://${sub}.oingg.com">${name}</a></h2><p class="wide">${long}</p><p class="brief narrow">${brief}</p></div><div class="pic">${pic}</div><p class="cap wide">${cap}</p><p class="host wide">${sub}.oingg.com</p></li>`).join('\n')}
</ul></section>
<div class="wrap end"><section><h2>五個網站都這樣做</h2><ul class="how"><li><b>數字都有出處</b><span>每個網站都列出資料來源。</span></li><li><b>不報買賣</b><span>不推薦買哪一檔股票，也不預測價格。</span></li><li><b>不代辦、不仲介</b><span>不代辦貸款，不賣房子，也不收介紹費。</span></li></ul></section>
<section id="company"><h2>公司資料</h2><dl class="card">${many(FACTS, ([k, v]) => `<div><dt>${k}</dt><dd${v ? '' : ' class="later"'}>${v ?? '公司登記後補上'}</dd></div>`)}</dl></section></div>`,
`<meta name="description" content="${DESC}">
<link rel="canonical" href="https://oingg.com/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="蔓馥金融科技">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="蔓馥金融科技｜安盈系列">
<meta property="og:description" content="${DESC}">
<meta property="og:url" content="https://oingg.com/">
`)
const lost = page('找不到這一頁｜蔓馥金融科技', '<div class="wrap lost"><h1>找不到這一頁</h1><p>網址可能打錯了。</p><p><a href="/">回到首頁</a></p></div>')

rmSync(at('dist/'), { recursive: true, force: true }); mkdirSync(at('dist/'))
for (const [f, t] of [['index.html', home], ['404.html', lost], ['taiwan.svg', taiwan()]]) writeFileSync(at(`dist/${f}`), t)
for (const [from, to] of [['site.css', 'site.css'], ['_headers', '_headers'], ['../public/favicon.ico', 'favicon.ico'], ['../public/images/logo-white.png', 'logo-white.png']]) copyFileSync(at(from), at(`dist/${to}`))
