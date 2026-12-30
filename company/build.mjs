// 公司官網（蔓馥金融科技，之後接 oingg.com）：安盈系列五個網站的入口。畫面在 src/（Vue 元件），建置時畫成 HTML，瀏覽器裡沒有程式在跑。用法：node company/build.mjs → company/dist/
// 圖上的數字：物價、除權息檔數在 data.json（更新：node company/build.mjs <安盈選股的網址>），房子的跟安盈選家、安盈收租用同一份 estate/data/towns.json
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { components, draw } from '../scripts/static-site/build.mjs'

const at = f => new URL(f, import.meta.url)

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

const DESC = '蔓馥金融科技做的安盈系列，五個網站各查一件事：安盈選股看公司財報與股利，安盈總經看物價與利率，安盈選貸算貸款利息，安盈選家與安盈收租比各區的房價和租金。'
const page = (title, body, head = '') => `<!DOCTYPE html>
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
${body}
</body>
</html>
`
const { load, close } = await components(), drawn = async f => draw((await load(at(`src/${f}.vue`))).default)
const files = {
  'index.html': page('蔓馥金融科技｜安盈系列', await drawn('HomePage'), `<meta name="description" content="${DESC}">
<link rel="canonical" href="https://oingg.com/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="蔓馥金融科技">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="蔓馥金融科技｜安盈系列">
<meta property="og:description" content="${DESC}">
<meta property="og:url" content="https://oingg.com/">
`),
  '404.html': page('找不到這一頁｜蔓馥金融科技', await drawn('LostPage')),
  'taiwan.svg': await drawn('charts/TaiwanMap'),
  'site.css': ['site.css', '../app/assets/css/site-footer.css'].map(f => readFileSync(at(f), 'utf8')).join('\n')
}
await close()

rmSync(at('dist/'), { recursive: true, force: true }); mkdirSync(at('dist/'))
for (const [f, text] of Object.entries(files)) writeFileSync(at(`dist/${f}`), text)
for (const [from, to] of [['_headers', '_headers'], ['../public/favicon.ico', 'favicon.ico'], ['../public/images/logo-white.png', 'logo-white.png']]) copyFileSync(at(from), at(`dist/${to}`))
