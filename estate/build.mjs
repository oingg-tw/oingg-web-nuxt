// 安盈選房：src/ 與 data/ → dist/。五頁（網址、標題、說明在 src/ways.js 的 WAYS）加上每個鄉鎮市區一頁（選社區），內文都在 src/page.html。用法：node estate/build.mjs
// data/blocks/ 不在版控裡，沒有就先跑 data/make-blocks.mjs
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { FLOOD_SIM, WAYS, lines } from './src/ways.js'
const at = f => new URL(f, import.meta.url), page = readFileSync(at('src/page.html'), 'utf8'), read = f => JSON.parse(readFileSync(at(f), 'utf8'))
if (!existsSync(at('data/risk/'))) throw new Error('沒有 data/risk/，先跑 node estate/data/make-risk.mjs <原始檔資料夾>')
if (!existsSync(at('data/blocks/index.json'))) throw new Error('沒有 data/blocks/，先跑 node estate/data/make-blocks.mjs <原始檔資料夾>')
const index = read('data/blocks/index.json'), all = read('data/towns.json'), int = n => n.toLocaleString('en-US')
rmSync(at('dist/'), { recursive: true, force: true }); mkdirSync(at('dist/airbnb/'), { recursive: true })
function write(way, w) {
  const part = way === 'home' ? 'home' : 'airbnb', on = name => way.split('-').includes(name) ? ' checked' : ''
  const fill = { way, path: w.path, h1: w.h1, title: w.title, desc: w.desc, rule: lines(w.rule), buy: on('buy'), rent: on('rent'), day: on('day'), month: on('month') }
  const html = page.replace(/<!--sim-->([\s\S]*?)<!--\/sim-->\n/g, FLOOD_SIM ? '$1' : '').replace(/<!--(home|airbnb)-->([\s\S]*?)<!--\/\1-->/g, (_, name, body) => name === part ? body : '')
    .replace(/\{\{(\w+)\}\}/g, (_, name) => { if (!(name in fill)) throw new Error(`page.html 的 {{${name}}} 沒有值`); return fill[name] })
  writeFileSync(at(`dist${w.path === '/' ? '/index' : w.path}.html`), html) // /airbnb 是 airbnb.html，Cloudflare 對應成沒有副檔名的網址
}
for (const [way, w] of Object.entries(WAYS)) write(way, w)
// s：[網址, 幾個社區（0 是沒有這一頁）, 幾筆成交, 幾筆沒有坐標]
all.towns.forEach((t, i) => {
  if ('s' in t) throw new Error('towns.json 已經有 s，會被蓋掉')
  t.s = index.towns[i]; const [slug, n] = t.s; if (!n) return
  mkdirSync(at(`dist/${slug.split('/')[0]}/`), { recursive: true })
  write('home', { path: `/${slug}`, h1: `${t.t}，選哪個社區？`, title: `${t.c}${t.t}，選哪個社區？｜安盈選房`, desc: `${t.c}${t.t}三年內成交過的 ${int(n)} 個社區，地圖上標著每坪多少。拉總價、坪數、屋齡、離捷運、學校或嫌惡設施多遠，符合的社區就亮起來，點開看每一筆成交。`, rule: '成交過符合條件的房子，那個社區就亮起來。' })
})
writeFileSync(at('dist/towns.json'), JSON.stringify(all))
// 地政機關的造字沒有通用的碼位，畫面上是空框；來源沒換成正字就不出檔
for (const f of readdirSync(at('data/blocks/'))) { const w = readFileSync(at('data/blocks/' + f), 'utf8').match(/.{0,12}[\p{Co}\uFFFD].{0,12}/u); if (w) throw new Error(`data/blocks/${f} 有顯示不出來的字：${w[0]}`) }
cpSync(at('data/blocks/'), at('dist/blocks/'), { recursive: true }); rmSync(at('dist/blocks/index.json')); cpSync(at('data/risk/'), at('dist/risk/'), { recursive: true })
for (const f of ['src/app.js', 'src/ways.js', 'src/blocks.js', 'src/site.css', 'src/404.html', 'src/licenses.txt', 'src/_headers', 'data/dots.json', '../public/favicon.ico']) cpSync(at(f), at('dist/' + f.split('/').at(-1)))
console.log('dist：', Object.values(WAYS).map(w => w.path).join(' '), '，選社區', all.towns.filter(t => t.s[1]).length, '頁')
