// 安盈選房：src/ 與 data/ → dist/，五頁各一個 HTML（網址、標題、說明在 src/ways.js 的 WAYS，內文在 src/page.html）。用法：node estate/build.mjs
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { WAYS, lines } from './src/ways.js'
const at = f => new URL(f, import.meta.url), page = readFileSync(at('src/page.html'), 'utf8')
rmSync(at('dist/'), { recursive: true, force: true }); mkdirSync(at('dist/airbnb/'), { recursive: true })
for (const [way, w] of Object.entries(WAYS)) {
  const part = way === 'home' ? 'home' : 'airbnb', on = name => way.split('-').includes(name) ? ' checked' : ''
  const fill = { way, path: w.path, h1: w.h1, title: w.title, desc: w.desc, rule: lines(w.rule), buy: on('buy'), rent: on('rent'), day: on('day'), month: on('month') }
  const html = page.replace(/<!--(home|airbnb)-->([\s\S]*?)<!--\/\1-->/g, (_, name, body) => name === part ? body : '')
    .replace(/\{\{(\w+)\}\}/g, (_, name) => { if (!(name in fill)) throw new Error(`page.html 的 {{${name}}} 沒有值`); return fill[name] })
  writeFileSync(at(`dist${w.path === '/' ? '/index' : w.path}.html`), html) // /airbnb 是 airbnb.html，Cloudflare 對應成沒有副檔名的網址
}
for (const f of ['src/app.js', 'src/ways.js', 'src/site.css', 'src/404.html', 'src/licenses.txt', 'src/_headers', 'data/towns.json', 'data/dots.json', '../public/favicon.ico']) cpSync(at(f), at('dist/' + f.split('/').at(-1)))
console.log('dist：', Object.values(WAYS).map(w => w.path).join(' '))
