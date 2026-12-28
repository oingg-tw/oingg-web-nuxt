// 安盈選房：src/ 與 data/ → dist/。七頁（網址、標題、說明在 src/ways.js 的 WAYS）加上每個鄉鎮市區一頁（選社區），內文都在 src/page.html。用法：node estate/build.mjs
// 登入版（公司登記後才開放，先測試用）：node estate/build.mjs login → dist-login/，多了 member.js、member.css、登入的程式與 LINE 回來的那一頁
// data/blocks/ 不在版控裡，沒有就先跑 data/make-blocks.mjs
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { FLOOD_SIM, WAYS, YEAR, lines } from './src/ways.js'
const LOGIN = process.argv[2] === 'login', OUT = LOGIN ? 'dist-login' : 'dist'
const at = f => new URL(f, import.meta.url), text = f => readFileSync(at(f), 'utf8'), out = (f, t) => writeFileSync(at(`${OUT}/${f}`), t), read = f => JSON.parse(text(f))
// 改一處，對不到就停：來源改過、這裡沒跟著改
const swap = (t, from, to) => { if (t.split(from).length !== 2) throw new Error(`對不到 ${from}`); return t.replace(from, () => to) }
const page = text('src/page.html').replace(/<!--(login|guest)-->\n([\s\S]*?)<!--\/\1-->\n/g, (_, name, body) => (name === 'login') === LOGIN ? body : '')
if (!existsSync(at('data/risk/'))) throw new Error('沒有 data/risk/，先跑 node estate/data/make-risk.mjs <原始檔資料夾>')
if (!existsSync(at('data/blocks/index.json'))) throw new Error('沒有 data/blocks/，先跑 node estate/data/make-blocks.mjs <原始檔資料夾>')
const index = read('data/blocks/index.json'), all = read('data/towns.json'), int = n => n.toLocaleString('en-US')
rmSync(at(OUT), { recursive: true, force: true }); mkdirSync(at(`${OUT}/airbnb/`), { recursive: true })
function write(way, w) {
  const part = way === 'home' ? 'home' : 'airbnb', on = name => way.split('-').includes(name) ? ' checked' : ''
  const fill = { way, path: w.path, h1: w.h1, title: w.title, desc: w.desc, rule: lines(w.rule), buy: on('buy'), rent: on('rent'), any: on('any'), day: on('day'), month: on('month') }
  const html = page.replace(/<!--sim-->([\s\S]*?)<!--\/sim-->\n/g, FLOOD_SIM ? '$1' : '').replace(/<!--(home|airbnb)-->([\s\S]*?)<!--\/\1-->/g, (_, name, body) => name === part ? body : '')
    .replace(/\{\{(\w+)\}\}/g, (_, name) => { if (!(name in fill)) throw new Error(`page.html 的 {{${name}}} 沒有值`); return fill[name] })
  out(`${w.path === '/' ? 'index' : w.path.slice(1)}.html`, html) // /airbnb 是 airbnb.html，Cloudflare 對應成沒有副檔名的網址
}
for (const [way, w] of Object.entries(WAYS)) write(way, w)
// s：[網址, 幾個社區（0 是沒有這一頁）, 幾筆成交（數不出來是 null）, 幾筆沒有坐標]
const rest = read('data/blocks/rest.json')
all.towns.forEach((t, i) => {
  if ('s' in t) throw new Error('towns.json 已經有 s，會被蓋掉')
  t.s = index.towns[i]; const [slug, n, , lost] = t.s; if (!n) { t.s[2] = rest[i]?.length ?? (t.s[2] + lost ? null : 0); return }
  mkdirSync(at(`${OUT}/${slug.split('/')[0]}/`), { recursive: true })
  write('home', { path: `/${slug}`, h1: `${t.t}，選哪個社區？`, title: `${t.c}${t.t}，選哪個社區？｜安盈選房`, desc: `${t.c}${t.t}三年內成交過的 ${int(n)} 個社區，地圖上標著每坪多少。拉總價、坪數、屋齡、離捷運、學校或嫌惡設施多遠，符合的社區就亮起來，點開看每一筆成交。`, rule: '成交過符合條件的房子，那個社區就亮起來。滑到隔壁，就換隔壁那一區的。' })
})
out('towns.json', JSON.stringify(all))
// 每一筆成交濃縮成四個位元組，照 towns 的順序排，選區的地圖才能照條件數筆數（app.js 的 tally 照這個拆）：
// 房子與幾房 4 位、是不是近一年 1 位、總價幾百萬（無條件進位）6 位、屋齡 6 位、坪數 7 位、每坪幾萬（無條件進位）8 位。沒有寫的：總價、屋齡是 63，每坪是 0
const packed = all.towns.flatMap((t, i) => (!t.s[1] ? rest[i] ?? [] : read(`data/blocks/${t.s[0].replace('/', '-')}.json`).list.flatMap(g => g.s.map(([m, , size, beds, total, unit]) => [g.k, +(g.y ?? '').slice(0, 4), m, size, beds, total, unit]))).map(([k, y, m, size, beds, total, unit]) =>
  (('eph'.indexOf(k) * 5 + Math.min(4, beds)) * 2 + (m >= 24)) * 2 ** 27 + (total ? Math.min(61, Math.ceil(total / 100)) : 63) * 2 ** 21 + (y ? Math.min(56, Math.max(0, YEAR - y)) : 63) * 2 ** 15 + Math.min(71, Math.floor(size)) * 2 ** 8 + Math.min(151, Math.ceil(unit))).sort((a, b) => a - b))
if (packed.length !== all.towns.reduce((n, t) => n + t.s[2], 0)) throw new Error('成交的筆數跟總表不一樣')
const planes = Buffer.alloc(packed.length * 4); packed.forEach((v, i) => { for (let b = 0; b < 4; b++) planes[b * packed.length + i] = v >>> (24 - b * 8) & 255 }) // 同一種位元組放一起，壓縮後小三成
writeFileSync(at(`${OUT}/deals.bin`), planes)
// 地政機關的造字沒有通用的碼位，畫面上是空框；來源沒換成正字就不出檔
for (const f of readdirSync(at('data/blocks/'))) { const w = readFileSync(at('data/blocks/' + f), 'utf8').match(/.{0,12}[\p{Co}\uFFFD].{0,12}/u); if (w) throw new Error(`data/blocks/${f} 有顯示不出來的字：${w[0]}`) }
cpSync(at('data/blocks/'), at(`${OUT}/blocks/`), { recursive: true }); for (const f of ['index', 'rest']) rmSync(at(`${OUT}/blocks/${f}.json`)); cpSync(at('data/risk/'), at(`${OUT}/risk/`), { recursive: true })
for (const f of ['src/app.js', 'src/ways.js', 'src/blocks.js', 'src/site.css', 'src/404.html', 'src/licenses.txt', 'src/_headers', 'data/dots.json', '../public/favicon.ico', ...LOGIN ? ['src/member.js', 'src/member.css', '../public/images/google-icon.svg', '../public/images/line-icon.svg'] : []]) cpSync(at(f), at(`${OUT}/${f.split('/').at(-1)}`))
if (LOGIN) {
  out('app.js', swap(text('src/app.js'), /const member = null.*/, "import * as member from './member.js'"))
  // 登入的程式放自己網域，不從 gstatic 載
  const [sdk] = text('../node_modules/firebase/firebase-auth.js').match(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-app\.js/)
  out('firebase-app.js', text('../node_modules/firebase/firebase-app.js').replace(/\n\/\/# sourceMappingURL=.*/, '')); out('firebase-auth.js', swap(text('../node_modules/firebase/firebase-auth.js'), sdk, './firebase-app.js').replace(/\n\/\/# sourceMappingURL=.*/, ''))
  out('licenses.txt', `${text('src/licenses.txt').trimEnd()}\n\n\nFirebase JavaScript SDK (https://github.com/firebase/firebase-js-sdk)\n登入用的 firebase-app.js 與 firebase-auth.js，只把載入的網址改成自己的網域。\n\nCopyright Google LLC. Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0\n`)
  // LINE 登入完回來的那一頁
  mkdirSync(at(`${OUT}/auth/`)); out('auth/line.html', text('src/404.html').replace(/<title>.*<\/title>/, '<title>LINE 登入｜安盈選房</title>').replace('</head>', '<script type="module" src="/member.js"></script>\n</head>').replace('<body>', '<body data-way="line">').replace(/(<main[^>]*>)[\s\S]*<\/main>/, '$1\n  <h1>正在登入</h1>\n</main>'))
  // 登入要連 Google 的這幾個網址；金鑰限制來源網址，所以要送出自己的網域
  const google = text('src/member.js').match(/authDomain: '(.+?)'/)[1]
  out('_headers', [['script-src \'self\'', "script-src 'self' https://apis.google.com"], ["connect-src 'self'", `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://${google}`], ['Referrer-Policy: no-referrer', 'Referrer-Policy: strict-origin-when-cross-origin']].reduce((t, [a, z]) => swap(t, a, z), text('src/_headers')))
}
console.log(`${OUT}：`, Object.values(WAYS).map(w => w.path).join(' '), '，選社區', all.towns.filter(t => t.s[1]).length, '頁')
