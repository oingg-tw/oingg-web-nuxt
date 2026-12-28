// 安盈選家（home.oingg.com）與安盈收租（rent.oingg.com）：src/ 與 data/ → dist/home/、dist/rent/。網址、標題、說明在 src/ways.js 的 WAYS，內文都在 src/page.html；安盈選家另外每個鄉鎮市區一頁（選社區）。用法：node estate/build.mjs
// 登入版（公司登記後才開放，先測試用）：node estate/build.mjs login → dist-login/，多了 member.js、member.css、登入的程式與 LINE 回來的那一頁
// data/blocks/ 不在版控裡，沒有就先跑 data/make-blocks.mjs
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { FLOOD_SIM, SITES, WAYS, YEAR, lines, siteOf } from './src/ways.js'
const LOGIN = process.argv[2] === 'login', OUT = LOGIN ? 'dist-login' : 'dist'
const at = f => new URL(f, import.meta.url), text = f => readFileSync(at(f), 'utf8'), both = Object.keys(SITES), out = (site, f, t) => writeFileSync(at(`${OUT}/${site}/${f}`), t), read = f => JSON.parse(text(f))
// 改一處，對不到就停：來源改過、這裡沒跟著改
const swap = (t, from, to) => { if (t.split(from).length !== 2) throw new Error(`對不到 ${from}`); return t.replace(from, () => to) }
const page = text('src/page.html').replace(/<!--(login|guest)-->\n([\s\S]*?)<!--\/\1-->\n/g, (_, name, body) => (name === 'login') === LOGIN ? body : '')
if (!existsSync(at('data/risk/'))) throw new Error('沒有 data/risk/，先跑 node estate/data/make-risk.mjs <原始檔資料夾>')
if (!existsSync(at('data/blocks/index.json'))) throw new Error('沒有 data/blocks/，先跑 node estate/data/make-blocks.mjs <原始檔資料夾>')
const index = read('data/blocks/index.json'), all = read('data/towns.json'), int = n => n.toLocaleString('en-US')
// 每一頁都一樣的：站名、網址、連到另一站的那一句
const about = site => { const o = SITES[both.find(s => s !== site)]; return { site: SITES[site].name, host: SITES[site].host, other: `<a href="${o.host}/">${o.ask}${o.name}</a>` } }
const put = (t, fill) => t.replace(/\{\{(\w+)\}\}/g, (_, name) => { if (!(name in fill)) throw new Error(`{{${name}}} 沒有值`); return fill[name] })
rmSync(at(OUT), { recursive: true, force: true }); for (const s of both) mkdirSync(at(`${OUT}/${s}/`), { recursive: true })
function write(way, w) {
  const site = siteOf(way), on = name => way.split('-').includes(name) ? ' checked' : ''
  const fill = { ...about(site), way, path: w.path, h1: w.h1, title: w.title, desc: w.desc, rule: lines(w.rule), buy: on('buy'), rent: on('rent'), any: on('any'), day: on('day'), month: on('month') }
  out(site, `${w.path === '/' ? 'index' : w.path.slice(1)}.html`, put(page.replace(/<!--sim-->([\s\S]*?)<!--\/sim-->\n/g, FLOOD_SIM ? '$1' : '').replace(/<!--(home|rent)-->([\s\S]*?)<!--\/\1-->/g, (_, name, body) => name === site ? body : ''), fill)) // /rent 是 rent.html，Cloudflare 對應成沒有副檔名的網址
}
for (const [way, w] of Object.entries(WAYS)) write(way, w)
// s：[網址, 幾個社區（0 是沒有這一頁）, 幾筆成交（數不出來是 null）, 幾筆沒有坐標]
const rest = read('data/blocks/rest.json')
all.towns.forEach((t, i) => {
  if ('s' in t) throw new Error('towns.json 已經有 s，會被蓋掉')
  t.s = index.towns[i]; const [slug, n, , lost] = t.s; if (!n) { t.s[2] = rest[i]?.length ?? (t.s[2] + lost ? null : 0); return }
  mkdirSync(at(`${OUT}/home/${slug.split('/')[0]}/`), { recursive: true })
  write('home', { path: `/${slug}`, h1: `${t.t}，選哪個社區？`, title: `${t.c}${t.t}，選哪個社區？｜${SITES.home.name}`, desc: `${t.c}${t.t}三年內成交過的 ${int(n)} 個社區，地圖上標著每坪多少。拉總價、坪數、屋齡、離捷運、學校或嫌惡設施多遠，符合的社區就亮起來，點開看每一筆成交。`, rule: '成交過符合條件的房子，那個社區就亮起來。滑到隔壁，就換隔壁那一區的。' })
})
// 每一筆成交濃縮成四個位元組，照 towns 的順序排，選區的地圖才能照條件數筆數（app.js 的 tally 照這個拆）：
// 房子與幾房 4 位、是不是近一年 1 位、總價幾百萬（無條件進位）6 位、屋齡 6 位、坪數 7 位、每坪幾萬（無條件進位）8 位。沒有寫的：總價、屋齡是 63，每坪是 0
const packed = all.towns.flatMap((t, i) => (!t.s[1] ? rest[i] ?? [] : read(`data/blocks/${t.s[0].replace('/', '-')}.json`).list.flatMap(g => g.s.map(([m, , size, beds, total, unit]) => [g.k, +(g.y ?? '').slice(0, 4), m, size, beds, total, unit]))).map(([k, y, m, size, beds, total, unit]) =>
  (('eph'.indexOf(k) * 5 + Math.min(4, beds)) * 2 + (m >= 24)) * 2 ** 27 + (total ? Math.min(61, Math.ceil(total / 100)) : 63) * 2 ** 21 + (y ? Math.min(56, Math.max(0, YEAR - y)) : 63) * 2 ** 15 + Math.min(71, Math.floor(size)) * 2 ** 8 + Math.min(151, Math.ceil(unit))).sort((a, b) => a - b))
if (packed.length !== all.towns.reduce((n, t) => n + t.s[2], 0)) throw new Error('成交的筆數跟總表不一樣')
const planes = Buffer.alloc(packed.length * 4); packed.forEach((v, i) => { for (let b = 0; b < 4; b++) planes[b * packed.length + i] = v >>> (24 - b * 8) & 255 }) // 同一種位元組放一起，壓縮後小三成
// 地政機關的造字沒有通用的碼位，畫面上是空框；來源沒換成正字就不出檔
for (const f of readdirSync(at('data/blocks/'))) { const w = readFileSync(at('data/blocks/' + f), 'utf8').match(/.{0,12}[\p{Co}\uFFFD].{0,12}/u); if (w) throw new Error(`data/blocks/${f} 有顯示不出來的字：${w[0]}`) }
for (const site of both) {
  const to = `${OUT}/${site}/`, lost = put(text('src/404.html'), about(site)); out(site, '404.html', lost); out(site, 'towns.json', JSON.stringify(all)); out(site, 'deals.bin', planes)
  cpSync(at('data/blocks/'), at(to + 'blocks/'), { recursive: true }); for (const f of ['index', 'rest']) rmSync(at(`${to}blocks/${f}.json`)); cpSync(at('data/risk/'), at(to + 'risk/'), { recursive: true })
  for (const f of ['src/app.js', 'src/ways.js', 'src/blocks.js', 'src/site.css', 'src/licenses.txt', 'src/_headers', '../public/favicon.ico', ...site === 'rent' ? ['data/dots.json'] : [], ...LOGIN ? ['src/member.js', 'src/member.css', '../public/images/google-icon.svg', '../public/images/line-icon.svg'] : []]) cpSync(at(f), at(to + f.split('/').at(-1)))
  if (!LOGIN) continue
  out(site, 'app.js', swap(text('src/app.js'), /const member = null.*/, "import * as member from './member.js'"))
  // 登入的程式放自己網域，不從 gstatic 載
  const [sdk] = text('../node_modules/firebase/firebase-auth.js').match(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-app\.js/)
  out(site, 'firebase-app.js', text('../node_modules/firebase/firebase-app.js').replace(/\n\/\/# sourceMappingURL=.*/, '')); out(site, 'firebase-auth.js', swap(text('../node_modules/firebase/firebase-auth.js'), sdk, './firebase-app.js').replace(/\n\/\/# sourceMappingURL=.*/, ''))
  out(site, 'licenses.txt', `${text('src/licenses.txt').trimEnd()}\n\n\nFirebase JavaScript SDK (https://github.com/firebase/firebase-js-sdk)\n登入用的 firebase-app.js 與 firebase-auth.js，只把載入的網址改成自己的網域。\n\nCopyright Google LLC. Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0\n`)
  // LINE 登入完回來的那一頁
  mkdirSync(at(to + 'auth/')); out(site, 'auth/line.html', lost.replace(/<title>.*<\/title>/, `<title>LINE 登入｜${SITES[site].name}</title>`).replace('</head>', '<script type="module" src="/member.js"></script>\n</head>').replace('<body>', '<body data-way="line">').replace(/(<main[^>]*>)[\s\S]*<\/main>/, '$1\n  <h1>正在登入</h1>\n</main>'))
  // 登入要連 Google 的這幾個網址；金鑰限制來源網址，所以要送出自己的網域
  const google = text('src/member.js').match(/authDomain: '(.+?)'/)[1]
  out(site, '_headers', [['script-src \'self\'', "script-src 'self' https://apis.google.com"], ["connect-src 'self'", `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://${google}`], ['Referrer-Policy: no-referrer', 'Referrer-Policy: strict-origin-when-cross-origin']].reduce((t, [a, z]) => swap(t, a, z), text('src/_headers')))
}
for (const s of both) console.log(`${OUT}/${s}：`, Object.entries(WAYS).filter(([way]) => siteOf(way) === s).map(([, w]) => w.path).join(' '), ...s === 'home' ? ['，選社區', all.towns.filter(t => t.s[1]).length, '頁'] : [])
