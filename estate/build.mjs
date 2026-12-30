// 安盈選家（home.oingg.com）與安盈收租（rent.oingg.com）：src/ 與 data/ → dist/home/、dist/rent/。網址、標題、說明在 src/ways.js 的 WAYS，內文都在 src/page.html；安盈選家另外每個鄉鎮市區一頁（選社區）。用法：node estate/build.mjs
// 登入版（公司登記後才開放，先測試用）：node estate/build.mjs login → dist-login/，多了 member.js、member.css、登入的程式與 LINE 回來的那一頁
// data/blocks/ 不在版控裡，沒有就先跑 make/make-blocks.mjs
// 資料夾：src/ 兩站共用的網頁程式（rent/ 是安盈收租自己的頁，login/ 是還沒開放的登入版）、make/ 產生資料的程式、data/ 做好的資料、check/ 檢查、deploy/ 發布設定
import { createHash } from 'node:crypto'
import { brotliCompressSync, constants } from 'node:zlib'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { apart } from './make/apart.mjs'
import { baseMap } from './make/base.mjs'
import { leaseFile, period } from './make/lease.mjs'
import { APART, FAR, FLOOD_SIM, islands, MAYBE, SITES, STOPS, WALK, WAYS, YEAR, lines, notch, quarters, siteOf } from './src/ways.js'
import { siteFooter } from '../shared/utils/site-footer.ts'
const LOGIN = process.argv[2] === 'login', OUT = LOGIN ? 'dist-login' : 'dist'
const at = f => new URL(f, import.meta.url), text = f => readFileSync(at(f), 'utf8'), both = Object.keys(SITES), out = (site, f, t) => writeFileSync(at(`${OUT}/${site}/${f}`), t), read = f => JSON.parse(text(f))
// 改一處，對不到就停：來源改過、這裡沒跟著改
const swap = (t, from, to) => { if (t.split(from).length !== 2) throw new Error(`對不到 ${from}`); return t.replace(from, () => to) }
const page = text('src/page.html').replace(/<!--(login|guest)-->\n([\s\S]*?)<!--\/\1-->\n/g, (_, name, body) => (name === 'login') === LOGIN ? body : '').replace('{{jam}}', () => read('data/freeway.json').month.replace(/^(\d+)-0?(\d+)$/, '$1 年 $2 月'))
if (!existsSync(at('data/risk/'))) throw new Error('沒有 data/risk/，先跑 node estate/make/make-risk.mjs <原始檔資料夾>')
if (!existsSync(at('data/hazards/salt-1.webp'))) throw new Error('沒有看全台的災害圖，先跑 node estate/make/make-hazards.mjs（make-salt.mjs 之後）')
if (!readFileSync(at('data/risk/taipei-neihu.json'), 'utf8').includes('"salt"')) throw new Error('沒有海砂屋，先跑 node estate/make/make-salt.mjs <名冊>（make-risk.mjs 重跑過就要再跑）')
if (!existsSync(at('data/blocks/index.json'))) throw new Error('沒有 data/blocks/，先跑 node estate/make/make-blocks.mjs <原始檔資料夾>')
if (!existsSync(at('data/walk/'))) throw new Error('沒有 data/walk/，先跑 python estate/make/make-walk.py <taiwan.osm.pbf>')
// 顏色跟安盈選股讀同一份（金色那一組），那邊改了，這裡重新產生就跟著變。少一個就停
const theme = text('../app/assets/css/theme.css').replace(/\/\*[\s\S]*?\*\//g, ''), SHARED = { page: 'el-bg-color-page', shell: 'el-bg-color', card: 'app-card-bg', line: 'app-divider', frame: 'app-surface-border', ctl: 'el-border-color', tonal: 'app-tonal', accent: 'el-color-primary' }
const tint = (from, names) => Object.fromEntries(Object.entries(names).map(([to, name]) => { const v = from.map(s => theme.split(`\n${s} {`)[1]?.split('\n}')[0].match(new RegExp(`--${name}: ([^;]+);`))?.[1]).find(Boolean); if (!v || v.includes('var(')) throw new Error(`theme.css 的 ${from[0]} 沒有 --${name}`); return [to, v] }))
const LIGHT = tint(['html:not(.dark)', "html:not(.dark)[data-theme-color='GOLD']", 'html'], { ...SHARED, 'band-bg': 'app-band-bg', 'band-title': 'app-band-title', 'band-text': 'app-band-text', 'band-accent': 'app-band-accent' }), DARK = tint(['html.dark', "html.dark[data-theme-color='GOLD']"], SHARED)
const paints = Object.entries({ ':root': LIGHT, ':root.dark': DARK }).map(([on, l]) => `${on} { ${Object.entries(l).map(([k, v]) => `--${k}: ${v}`).join('; ')} }\n`).join('')
const LOOK = '<button type="button" class="look"><span class="moon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.2A8.3 8.3 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z"/></svg><span class="vh">換成深色</span></span><span class="sun"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M18.7 5.3l-1.5 1.5M6.8 17.2l-1.5 1.5"/></svg><span class="vh">換成淺色</span></span></button>'
const freeway = read('data/freeway.json'), index = read('data/blocks/index.json'), all = read('data/towns.json'), int = n => n.toLocaleString('en-US')
apart(all.towns)
// 每一頁都一樣的：站名、網址、頁首的連結（這一站的其他頁、另一站；<span> 裡的字手機不顯示）
const PAPERS = [['/rules', '<span>日租、月租的</span>規定'], ['/attractions', '觀光客<span>去的景點</span>']]
const about = (site, path) => { const o = SITES[both.find(s => s !== site)]; return { look: LOOK, shell: LIGHT.shell, night: DARK.shell, site: SITES[site].name, host: SITES[site].host, nav: [...site === 'rent' && path !== '/' ? PAPERS.map(([p, t]) => `<a href="${p}"${p === path ? ' aria-current="page"' : ''}>${t}</a>`) : [], `<a href="${o.host}/">${site === 'rent' ? `<span>${o.ask}</span>` : o.ask}${o.name}</a>`].join('') } }
// 頁尾：公司名稱、統一編號、聯絡我們都在共用的範本裡。連結只放那一頁上面沒有的；地圖頁放在資料來源那一欄的最後，不佔地圖
const SOURCE = site => `<a href="${site === 'rent' ? '/buy' : '/'}#credits">資料來源</a>`
const put = (t, fill) => t.replace(/\{\{(\w+)\}\}/g, (_, name) => { if (!(name in fill)) throw new Error(`{{${name}}} 沒有值`); return fill[name] })
rmSync(at(OUT), { recursive: true, force: true }); for (const s of both) mkdirSync(at(`${OUT}/${s}/`), { recursive: true })
function write(way, w) {
  const site = siteOf(way), on = name => way.split('-').includes(name) ? ' checked' : ''
  const fill = { ...about(site), way, path: w.path, h1: w.h1, title: w.title, desc: w.desc, foot: siteFooter({ size: '.8125rem' }), rule: lines(w.rule), buy: on('buy'), rent: on('rent'), any: on('any'), day: on('day'), month: on('month') }
  out(site, `${w.path === '/' ? 'index' : w.path.slice(1)}.html`, put(page.replace(/<!--sim-->([\s\S]*?)<!--\/sim-->\n/g, FLOOD_SIM ? '$1' : '').replace(/<!--(home|rent)-->([\s\S]*?)<!--\/\1-->/g, (_, name, body) => name === site ? body : ''), fill)) // /rent 是 rent.html，Cloudflare 對應成沒有副檔名的網址
}
for (const [way, w] of Object.entries(WAYS)) write(way, w)
// s：[網址, 幾個社區（0 是沒有這一頁）, 幾筆成交（數不出來是 null）, 幾筆沒有坐標]
const rest = read('data/blocks/rest.json')
all.towns.forEach((t, i) => {
  if ('s' in t) throw new Error('towns.json 已經有 s，會被蓋掉')
  t.s = index.towns[i]; const [slug, n, , lost] = t.s; if (!n) { t.s[2] = rest[i]?.length ?? (t.s[2] + lost ? null : 0); return }
  mkdirSync(at(`${OUT}/home/${slug.split('/')[0]}/`), { recursive: true })
  write('home', { path: `/${slug}`, h1: `${t.t}，選哪個社區？`, title: `${t.c}${t.t}，選哪個社區？｜${SITES.home.name}`, desc: `${t.c}${t.t}三年內成交過的 ${int(n)} 個社區，地圖上標著每坪多少。拉總價、坪數、屋齡、走到捷運或學校幾分鐘、離嫌惡設施多遠，符合的社區就亮起來，點開看每一筆成交。`, rule: '成交過符合條件的房子，那個社區就亮起來。滑到隔壁，就換隔壁那一區的。' })
})
// 每一筆成交濃縮成六個位元組，照 towns 的順序排，選區的地圖才能照條件數筆數（app.js 的 tally 照這個拆）：
// 房子與幾房 4 位、是不是近一年 1 位、總價是拉桿的第幾格 6 位、屋齡 6 位、坪數 7 位、每坪是拉桿的第幾格 8 位。沒有寫的：總價、屋齡是 63，每坪是 255。
// 第五個是 1、2 有、沒有管理組織，加上 4 可能獨棟、8 是透天但查不到離門牌多遠；第六個是室內幾坪，0 是算不出來
const sales = all.towns.map((t, i) => !t.s[1] ? rest[i] ?? [] : read(`data/blocks/${t.s[0].replace('/', '-')}.json`).list.flatMap((g, j) => g.s.map(([m, , size, beds, total, unit, , , room]) => [g.k, +(g.y ?? '').slice(0, 4), m, size, beds, total, unit, g.org, g.gap, room, j])))
// 總價、每坪的拉桿在這個地方從哪一格到哪一格：[總價, 總價, 每坪, 每坪]，最便宜的 2% 到九成五。成交不到 30 筆的看不出來，用全台的
const ends = l => [['total', 5], ['unit', 6]].flatMap(([k, i]) => { const a = l.map(s => s[i]).filter(Boolean).sort((x, y) => x - y), s = STOPS[k], at = p => a[Math.floor((a.length - 1) * p)]; return a.length < 30 ? [] : [s.findLast(v => v <= at(.02)) ?? s[0], s[notch(s, at(.95))] ?? s.at(-1)] })
all.l = ends(sales.flat()); const span = l => { const e = ends(l); return e.length === 4 ? e : undefined }
all.towns.forEach((t, i) => { t.l = span(sales[i]) }); for (const c of all.county) c.l = span(sales.filter((_, i) => all.towns[i].c === c.c).flat())
// homes：照同一個順序，每一筆是那一區的第幾個社區（沒有門牌位置的是 -1），下面的 near/ 用
const homes = [], packed = sales.flatMap((l) => l.map(([k, y, m, size, beds, total, unit, org, gap, room, home = -1]) => [
  (((('eph'.indexOf(k) * 5 + Math.min(4, beds)) * 2 + (m >= 24)) * 2 ** 27 + (total ? notch(STOPS.total, total) : 63) * 2 ** 21 + (y ? Math.min(56, Math.max(0, YEAR - y)) : 63) * 2 ** 15 + Math.min(71, Math.floor(size)) * 2 ** 8 + (unit ? notch(STOPS.unit, unit) : 255)) * 16 + (k !== 'h' ? 0 : (gap ?? null) === null ? 8 : gap >= APART ? 4 : 0) + (org === true ? 1 : org === false ? 2 : 0)) * 128 + Math.min(71, Math.floor(room ?? 0)), home]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([v, home]) => { homes.push(home); return v }))
if (!read('data/blocks/index.json').worth) throw new Error('data/blocks/ 還沒有成交行情，先跑 node estate/make/make-worth.mjs')
if (!read('data/blocks/index.json').rooms) throw new Error('data/blocks/ 還沒有跟鄰居有關的那幾樣和室內坪數，先跑 node estate/make/make-doors.mjs <原始檔資料夾>')
if (packed.length !== all.towns.reduce((n, t) => n + t.s[2], 0)) throw new Error('成交的筆數跟總表不一樣')
const planes = Buffer.alloc(packed.length * 6); packed.forEach((v, i) => { const w = Math.floor(v / 2048); for (let b = 0; b < 4; b++) planes[b * packed.length + i] = w >>> (24 - b * 8) & 255; planes[4 * packed.length + i] = Math.floor(v / 128) % 16; planes[5 * packed.length + i] = v % 128 }) // 同一種位元組放一起，壓縮後小三成
// 一塊範圍的外框 [左, 上, 右, 下]，先算好放進檔裡：不在畫面上的，手機就不用找哪裡寫得下年份。路徑是 M 起點，後面 l 每一段加上去
const bounds = p => { const b = [Infinity, Infinity, -Infinity, -Infinity]; let x = 0, y = 0; for (const [, c, u, v] of p.matchAll(/([Ml]?)(-?\d+),(-?\d+)/g)) { [x, y] = c === 'M' ? [+u, +v] : [x + +u, y + +v]; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y) } if (!b.every(Number.isFinite)) throw new Error('淹水範圍的路徑讀不懂：' + p.slice(0, 40)); return b }
// 有不對的就不出檔：地政機關的造字（沒有通用的碼位，畫面上是空框）、名稱裡有人名、少了欄位的成交、沒有名稱或位置的設施
const PERSON = /負責人|先生|女士|[<>?%]|等[\d一二三四五六七八九十]+[人戶名位]/
for (const f of readdirSync(at('data/blocks/'))) {
  const raw = readFileSync(at('data/blocks/' + f), 'utf8'), w = raw.match(/.{0,12}[\p{Co}\uFFFD].{0,12}/u); if (w) throw new Error(`data/blocks/${f} 有顯示不出來的字：${w[0]}`)
  if (/^(index|rest)\./.test(f)) continue
  const d = JSON.parse(raw), bad = d.list.find(g => !g.a || PERSON.test(g.a + (g.nm ?? '')) || !Number.isFinite(g.x + g.z) || !g.s.length || g.s.some(s => s.length < 7 || s.length > 11 || s.includes(null) || s[4] < 0 || s[8] > s[2] + .2 || s[9] >= s[8])) ?? Object.values(d.poi).flat().find(([a, x, z, l]) => !a || /[<>&]/.test(a) || !Number.isFinite(x + z) || (l && (l.length < 6 || l.length % 2 || !l.every(Number.isFinite))))
  if (bad || !d.ring) throw new Error(`data/blocks/${f} 的內容不對：${JSON.stringify(bad ?? '沒有範圍').slice(0, 160)}`)
}
// 安盈收租的首頁和文字頁：規定、觀光客去的景點
function paper(path, title, desc, body, fill, script = '', look = 'doc gut', notes = []) {
  const all = { ...about('rent', path), path, foot: siteFooter({ links: [SOURCE('rent')], notes }), title: `${title}｜${SITES.rent.name}`, desc, ...fill }, head = text('src/page.html').match(/<title>[\s\S]*?(?=<link rel="icon")/)[0]
  out('rent', `${path.slice(1) || 'index'}.html`, put(text('src/404.html').replace(/<title>.*\n/, () => head).replace('</head>', () => script + '</head>').replace(/<main[\s\S]*<\/main>/, () => `<main class="${look}">\n${body}</main>`), all))
}
// 首頁：兩張小地圖就是兩個入口，顏色跟點進去的那張一樣（還沒篩選時照第一個條件分四階）。座標併成 8 公尺一格的整數，本島和旁邊的小島才畫得下，離島要進去看
{ const main = l => l.filter(t => !/澎湖|金門|連江/.test(t.c)), GRID = 8
  const outline = d => { let x = 0, y = 0; const l = []; for (const [, c, a, b] of d.matchAll(/([Ml]?)(-?[\d.]+),(-?[\d.]+)/g)) { if (c === 'M') { x = +a; y = +b; l.push([]) } else { x += +a; y += +b } const p = [Math.round(x / GRID), Math.round(y / GRID)], q = l.at(-1).at(-1); if (q?.[0] !== p[0] || q[1] !== p[1]) l.at(-1).push(p) } return l.filter(r => r.length > 3).map(r => `M${r.map(([a, b], i) => i ? `${a - r[i - 1][0]},${b - r[i - 1][1]}` : `${a},${b}`).join('l')}z`).join('') }
  const land = `<defs><path id="land" class="nil" d="${main(all.towns).map(t => outline(t.d)).join('')}"/><path id="edge" class="edge" d="${main(all.county).map(c => outline(c.d)).join('')}"/></defs>`
  const door = (way, key, name) => { const c = WAYS[way].conds[key], cut = quarters(all.towns.map(c.get), c.range[2]), on = [[], [], [], []]; for (const t of main(all.towns)) { const v = c.get(t); if (v !== null) on[cut.filter(x => v >= x).length].push(outline(t.d)) }
    return `      <a href="${WAYS[way].path}"><svg viewBox="86 10 262 482" aria-hidden="true"><use href="#land"/>${on.map((l, i) => `<path class="k${i}" d="${l.join('')}"/>`).join('')}<use href="#edge"/></svg><b>${name}</b><small>${c.short}（${c.unit}）</small><span class="cuts" aria-hidden="true">${[...cut, ''].map((v, i) => `<i class="k${i}"></i>${v}`).join('')}</span></a>` }
  paper('/', '想當房東，選哪裡的房子？', '買來收租或當二房東，先看哪裡的租金占房價比較高、收的是付的幾倍。全台各鄉鎮市區的房價、月租和民宿收入都在地圖上，日租和月租的規定也整理好了。', text('src/rent/start.html'), {
    maps: `      <svg hidden>${land}</svg>\n${door('buy-any', 'yield', '買來收租')}\n${door('rent-any', 'times', '當二房東')}`, }, '<script src="/moved.js"></script>\n', 'start', ['行情：2025 年 9 月～2026 年 8 月，內政部實價登錄']) }
const rule = way => WAYS[way].rule, inns = c => all.towns.filter(t => t.c === c).reduce((n, t) => n + t.b[0], 0)
paper('/rules', '日租和月租怎麼分？有什麼規定？', '想當房東，日租要先登記民宿，月租是租給要長住的人。自己買的、跟房東租來的各要什麼，沒照規定會罰多少，每一條都附法條。', text('src/rent/rules.html'), { maybe: MAYBE, buyday: rule('buy-day'), rentday: rule('rent-day'), buymonth: rule('buy-month'), rentmonth: rule('rent-month') })
{ const v = read('data/visitors.json'), list = v.list.map(o => ({ ...o, p: o.p.map(Math.round), f: o.f.map(n => n === null ? '-' : +n.toFixed(1)) })).filter(o => Math.max(...o.p) >= 1), LICENSE = { gov_open_data_v1: ([who, year, name, url]) => `${who}（${year}）<a href="${url}" target="_blank" rel="noopener">${name}<span class="vh">（另開新視窗）</span></a>`, odbl_1_0: ([, year, , url]) => `一部分景點的範圍（${year}）：<a href="${url}" target="_blank" rel="noopener">© OpenStreetMap contributors<span class="vh">（另開新視窗）</span></a>，依 ODbL 授權使用` }, drawn = v.list.filter(o => o.g)
  const row = o => { const t = all.towns[o.t], at = t && o.x !== undefined && !o.wide ? t.s[0] : ''; return `    <tr data-p="${o.p.join(' ')}" data-f="${o.f.join(' ')}"${at ? ` data-at="${at}"` : ''}${o.p[0] < 1 ? ' hidden' : ''}><th scope="row">${at ? `<a${o.p[0] >= 5 ? ` href="/buy?at=${at}&amp;from="` : ''}>${o.n}</a>` : o.n}<small>${o.at ?? o.c + (t?.t ?? '')}${t && !o.at ? `・民宿 ${int(t.b[0])} 家` : ''}${o.x === undefined ? '・地圖上沒有' : ''}</small></th><td>${o.p[0]}</td><td>${o.f[0].toFixed(1)}</td></tr>` }
  const last = v.lands.length, kin = (l, i) => `<option value="${l[0]}" data-i="${i}"${liked(...l)}`, liked = (n, c, f) => ` data-n="${int(c)}" data-f="${f < 30 ? '' : int(f)}">${n}（${int(c)} 人）</option>`, counties = [...new Set(all.towns.map(t => t.c))].filter(c => v.home.some(o => o[1] === c)), least = v.lands.reduce((a, b) => b[2] < a[2] ? b : a); if (v.home.some(o => !counties.includes(o[1])) || least[0] !== '印度') throw new Error('景點的縣市或最少人回答的旅客變了，attractions.html 要跟著改')
  paper('/attractions', '觀光客都去哪裡？', `${v.year} 年 ${int(v.n)} 位受訪的來台旅客去過哪些縣市、最喜歡哪些景點，可以換成日本、韓國、有住民宿的等 ${last} 種旅客看；台灣人國內旅遊常去的 ${v.home.length} 個地方，可以選縣市。`, text('src/rent/attractions.html'), {
    lands: `<option value="" data-i="0"${liked('全部', v.n, v.liked)}${kin(v.lands[last - 1], last)}${v.lands.slice(0, -1).map((l, i) => kin(l, i + 1)).join('')}`, count: `受訪的 ${int(v.n)} 位旅客，去過各縣市的有幾 %。`,
    shires: Object.entries(v.shires).sort((a, b) => b[1][0][0] - a[1][0][0]).map(([c, l]) => `    <tr data-p="${l.map(o => o[0]).join(' ')}" data-r="${l.map(o => o[1] ?? '').join(' ')}" data-m="${l.map(o => o[2] ?? 0).join(' ')}"><th scope="row">${c}<small hidden>比其他旅客常去</small></th><td>${l[0][0] < .5 ? '不到 1' : Math.round(l[0][0])}</td><td hidden></td></tr>`).join('\n'), few: least[2], one: (100 / least[2]).toFixed(1),
    counties: counties.map(c => `<option>${c}</option>`).join(''), places: v.home.length, asked2: int(v.trips), trips: v.home.map(([n, c, p]) => `    <tr data-c="${c}"><th scope="row">${n}<small>${c}</small></th><td>${p.toFixed(1)}</td></tr>`).join('\n'), rows: list.map(row).join('\n'),
    asked: int(v.n), taipei: `最多人去的景點多半在台北市，台北市登記的民宿只有 ${inns('台北市')} 家。`,
    drawn: drawn.length, notes: drawn.map(o => `    <li>${o.n}：${o.note}</li>`).join('\n'),
    sources: v.src.map(s => { if (!LICENSE[s[4]]) throw new Error(`沒看過的授權：${s[4]}`); return `    <li>${LICENSE[s[4]](s)}</li>` }).join('\n')
  }, '<script type="module" src="/attractions.js"></script>\n') }
// 每個社區離每一種嫌惡設施最近的那一個走路幾分鐘，出檔時先算好，手機不用一個一個比。公墓有範圍，量到最近的那一邊（平方）；在裡面是 0
function edge(l, x, y) {
  let m = Infinity, c = false
  for (let i = 0; i < l.length; i += 2) { const j = (i + 2) % l.length, a = l[i], b = l[i + 1], u = l[j] - a, v = l[j + 1] - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); m = Math.min(m, (a + t * u - x) ** 2 + (b + t * v - y) ** 2); if ((b > y) !== (l[j + 1] > y) && x < u * (y - b) / v + a) c = !c }
  return c ? 0 : m
}
const fars = d => Object.fromEntries(Object.entries(d.poi).filter(([k]) => FAR.has(k)).map(([k, l]) => {
  const n = [], m = [], i = []; for (const g of d.list) { let far = Infinity, best; for (const p of l) { const v = p[3] ? edge(p[3], g.x, g.z) : (p[1] - g.x) ** 2 + (p[2] - g.z) ** 2; if (v < far) { far = v; best = p[0] } } if (!n.includes(best)) n.push(best); m.push(Math.floor(Math.round(Math.sqrt(far) * 10) * 10 / WALK)); i.push(n.indexOf(best)) }
  return [k, { m, i, n }]
}))
const far = {}
// 看全台的時候也能照設施篩：每一筆成交（sold.bin 的順序）、每一份租約（let.bin 的順序）走路到最近的那一個幾分鐘，一種設施一個檔，一筆一個位元組，打開那一種才讀。
// 255 附近沒有，254 附近沒有的嫌惡設施（算夠遠），253 不知道：沒有門牌位置，或那個縣市沒有公布停車場、那一帶的車位沒有價錢。車位價格是幾十萬。外國客景點每一種旅客各一個檔
const NONE = 255, AWAY = 254, BLIND = 253, least = { near: [], let: [] }
const lots = new Set(all.towns.filter(t => read(`data/blocks/${t.s[0].replace('/', '-')}.json`).poi.lot).map(t => t.c)), drawn = read('data/visitors.json'), KIN = [...new Set(readdirSync(at('data/walk/')).filter(f => f.endsWith('.json')).flatMap(f => Object.keys(read('data/walk/' + f)))), ...FAR].filter(k => k !== 'seen')
// 一區的每一個社區（或有租約的門牌），每一種設施的那個位元組
function bytes(d, walk, away, lots) {
  const spot = new Map((d.spots ?? []).map(([x, y, v]) => [`${x},${y}`, v])), out = {}, of = (k, f) => { out[k] = d.list.map(f) }
  for (const k of KIN) if (FAR.has(k)) of(k, (_, i) => away[k] ? Math.min(BLIND - 1, away[k].m[i]) : AWAY); else of(k, (_, i) => k === 'lot' && !lots ? BLIND : Math.min(NONE, walk[k]?.m[i] ?? NONE))
  of('spot', g => { const v = spot.get(`${Math.floor(g.x / 5)},${Math.floor(g.z / 5)}`); return v ? Math.min(BLIND - 1, Math.ceil(v / 10)) : BLIND })
  for (let n = 0; n <= drawn.lands.length; n++) { const on = (walk.seen ?? []).filter(w => Math.round(drawn.list.find(o => o.n === w.n).p[n]) >= 5); of(`seen${n}`, (_, i) => Math.min(NONE, ...on.map(w => w.m[i] ?? NONE))) }
  return out
}
// 一種設施在全台的位置，一百公尺一格，圖上畫小點：[x, y, x, y…]。離島照選區的地圖移過位置
const spread = {}
function pins(d, t) { const [f, x, y, u, v] = islands(t); for (const [k, l] of [...Object.entries(d.poi), ['spot', (d.spots ?? []).map(([a, b]) => [0, a * 5 + 2.5, b * 5 + 2.5])]]) for (const [, a, b] of l) (spread[k] ??= new Set).add(`${Math.round((a - x) * f + u)},${Math.round((b - y) * f + v)}`) }
// 地圖拉遠了合成圈，圈的中心在這裡先挑好，手機只要把數字加起來：成交（租約）多的當中心，隔 gap 像素以上。第一級是一像素 2 ** -3.5 單位，每一級遠 1.4 倍，中心從上一級的裡面挑，排在前面
// at：[x, z, x, z…]，前面幾個就是遠幾級的中心；up：上一級的每一個併進下一級的哪一個；r：第一級的每一個社區離中心最遠多少
function rings(list, gap) {
  let l = list.map(g => ({ x: g.x, z: g.z, n: g.s.length })).sort((a, b) => b.n - a.n || a.x - b.x || a.z - b.z); const levels = [], start = l
  for (let z = -3.5; z <= 3; z += .5) {
    const r = gap * 2 ** z, grid = new Map, on = []
    for (const g of l) {
      let b, m = r * r; const u = Math.floor(g.x / r), v = Math.floor(g.z / r); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const c of grid.get(`${u + i},${v + j}`) ?? []) { const d = (c.x - g.x) ** 2 + (c.z - g.z) ** 2; if (d < m) { m = d; b = c } }
      if (!b) { on.push(b = { x: g.x, z: g.z, n: 0, from: g }); const k = `${u},${v}`; if (grid.has(k)) grid.get(k).push(b); else grid.set(k, [b]) }
      b.n += g.n; g.to = b
    }
    levels.push(on); l = [...on].sort((a, b) => b.n - a.n || a.x - b.x || a.z - b.z)
  }
  // 排順序：留到越遠的越前面，前幾個就是那一級的中心
  for (let i = levels.length - 1; i >= 0; i--) { levels[i].sort((a, b) => (b.to?.from === b) - (a.to?.from === a) || (a.to?.from === a ? a.to.i - b.to.i : b.n - a.n)); levels[i].forEach((c, j) => { c.i = j }) }
  if (start.some(g => Math.hypot(g.to.x - g.x, g.to.z - g.z) > gap * 2 ** -3.5)) throw new Error('有社區離圈的中心太遠')
  return { r: Math.ceil(gap * 2 ** -3.5 * 10) / 10, at: levels[0].flatMap(c => [c.x, c.z].map(v => Math.round(v * 10) / 10)), up: levels.slice(0, -1).map(on => on.map(c => c.to.i)) }
}
// 沒讀進來的那幾區也畫得出街道：10 公里一格一個檔，小路另外放（s 結尾，放很大才讀）；拉遠了讀全台的大路和河，一個檔
const under = baseMap(); all.base = [...under.tiles.keys()]
// 下載整個城市：每一區壓縮後幾 KB（s 的第五個）、每個縣市的版本（county 的 v，內容有變就會變）。手機照版本知道有沒有新的
const FORM = 2 // 社區檔的欄位改了、app.js 讀不懂以前下載的，就加一，舊的會當作沒有下載
const weigh = t => Math.ceil(brotliCompressSync(t, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length / 1000)
for (const site of both) {
  const to = `${OUT}/${site}/`, lost = put(text('src/404.html'), { ...about(site), foot: siteFooter({ links: [SOURCE(site)] }) }); out(site, '404.html', lost); out(site, 'sold.bin', planes); if (site === 'rent') { const v = read('data/visitors.json'); out(site, 'visitors.json', JSON.stringify({ ...v, home: undefined, list: v.list.map(o => ({ ...o, note: undefined, f: undefined })) })) } // 說明、最喜歡、台灣人的只有名單那一頁用
  mkdirSync(at(to + 'hazards/'), { recursive: true }); for (const f of readdirSync(at('data/hazards/'))) if (FLOOD_SIM || !f.startsWith('flood')) cpSync(at('data/hazards/' + f), at(`${to}hazards/${f}`))
  mkdirSync(at(to + 'risk/'), { recursive: true }); for (const f of readdirSync(at('data/risk/'))) { const h = read('data/risk/' + f); if (h.been) h.been = h.been.map(([p, y, ...at]) => [p, y, bounds(p), ...at]); writeFileSync(at(to + 'risk/' + f), JSON.stringify(h)) }
  mkdirSync(at(to + 'base/')); out(site, 'base/far.json', JSON.stringify(under.far)); for (const [k, { small, ...t }] of under.tiles) { out(site, `base/${k}.json`, JSON.stringify(t)); out(site, `base/${k}s.json`, JSON.stringify({ small })) }
  // 每一區的檔加上走路幾分鐘；登記的民宿、外國客景點只有安盈收租用得到
  const kb = {}, sums = {}, name = t => `${t.s[0].replace('/', '-')}.json`; for (const d of ['blocks/', 'walk/', ...site === 'rent' ? ['lease/'] : []]) mkdirSync(at(to + d)); const signed = {}, sold = [], rented = []; for (const f of readdirSync(at('data/walk/'))) {
    if (f.endsWith('.bin')) { if (site === 'rent' || !/-(inn|seen\d+)\.bin$/.test(f)) cpSync(at('data/walk/' + f), at(`${to}walk/${f}`)); continue }
    const d = read('data/blocks/' + f), { inn, seen, ...walk } = read('data/walk/' + f); for (const k in walk) if (walk[k].m.length !== d.list.length) throw new Error(`${f} 的社區換過了，要重跑 make-walk.py`)
    sold.push(...d.list)
    if (site === 'rent') { const l = leaseFile(d, { ...walk, inn, seen }, f.slice(0, -5)); signed[f] = l.list.reduce((n, g) => n + g.s.length, 0); rented.push(...l.list); const away = fars(l), t = all.towns[d.i], open = lots.has(t.c); out(site, 'lease/' + f, JSON.stringify({ ...l, far: away })); least.let[d.i] = { list: l.list, by: bytes(l, l.walk, away, open) }; least.near[d.i] = { list: d.list, by: bytes(d, { ...walk, inn, seen }, far[f], open) }; pins(d, t) } // 二房東的租金地圖
    const body = JSON.stringify({ ...d, far: far[f] ??= fars(d), walk: site === 'rent' ? { ...walk, inn, seen } : walk }); out(site, 'blocks/' + f, body); kb[f] = weigh(body); sums[f] = createHash('sha1').update(body).digest()
  }
  for (const f of ['metro.json', 'rail.json', 'hsr.json']) out(site, f, text('data/' + f)); out(site, 'freeway.json', JSON.stringify({ ...freeway, towns: undefined }))
  out(site, 'rings.json', JSON.stringify({ sale: rings(sold, 96), ...site === 'rent' && { lease: rings(rented, 64) } }))
  // 沒有社區的縣市（基隆、宜蘭、連江）不用下載
  out(site, 'towns.json', JSON.stringify({ ...all, ...site === 'rent' && { lease: period }, county: all.county.map(c => { const l = all.towns.filter(t => t.c === c.c), sum = createHash('sha1'); for (const t of l) sum.update(sums[name(t)]); return l.some(t => t.s[1]) ? { ...c, v: `${FORM}.${sum.digest('hex').slice(0, 8)}` } : c }), towns: all.towns.map(t => ({ ...t, j: freeway.towns[t.code] /* 附近的國道哪幾個時段會塞 */, s: [...t.s, kb[name(t)], ...site === 'rent' ? [signed[name(t)]] : []] })) }))
  for (const f of ['src/app.js', 'src/look.js', 'src/ways.js', 'src/blocks.js', 'src/licenses.txt', 'src/_headers', '../public/favicon.ico', ...site === 'rent' ? ['data/dots.json', 'src/rent/attractions.js', 'src/rent/moved.js'] : [], ...LOGIN ? ['src/login/member.js', 'src/login/member.css', '../public/images/google-icon.svg', '../public/images/line-icon.svg'] : []]) cpSync(at(f), at(to + f.split('/').at(-1)))
  out(site, 'site.css', paints + text('../app/assets/css/site-footer.css') + text('src/site.css'))
  if (!LOGIN) continue
  out(site, 'app.js', swap(text('src/app.js'), /const member = null.*/, "import * as member from './member.js'"))
  // 登入的程式放自己網域，不從 gstatic 載
  const [sdk] = text('../node_modules/firebase/firebase-auth.js').match(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/firebase-app\.js/)
  out(site, 'firebase-app.js', text('../node_modules/firebase/firebase-app.js').replace(/\n\/\/# sourceMappingURL=.*/, '')); out(site, 'firebase-auth.js', swap(text('../node_modules/firebase/firebase-auth.js'), sdk, './firebase-app.js').replace(/\n\/\/# sourceMappingURL=.*/, ''))
  out(site, 'licenses.txt', `${text('src/licenses.txt').trimEnd()}\n\n\nFirebase JavaScript SDK (https://github.com/firebase/firebase-js-sdk)\n登入用的 firebase-app.js 與 firebase-auth.js，只把載入的網址改成自己的網域。\n\nCopyright Google LLC. Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0\n`)
  // LINE 登入完回來的那一頁
  mkdirSync(at(to + 'auth/')); out(site, 'auth/line.html', lost.replace(/<title>.*<\/title>/, `<title>LINE 登入｜${SITES[site].name}</title>`).replace('</head>', '<script type="module" src="/member.js"></script>\n</head>').replace('<body>', '<body data-way="line">').replace(/(<main[^>]*>)[\s\S]*<\/main>/, '$1\n  <h1>正在登入</h1>\n</main>'))
  // 登入要連 Google 的這幾個網址；金鑰限制來源網址，所以要送出自己的網域
  const google = text('src/login/member.js').match(/authDomain: '(.+?)'/)[1]
  out(site, '_headers', [['script-src \'self\'', "script-src 'self' https://apis.google.com"], ["connect-src 'self'", `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src https://${google}`], ['Referrer-Policy: no-referrer', 'Referrer-Policy: strict-origin-when-cross-origin']].reduce((t, [a, z]) => swap(t, a, z), text('src/_headers')))
}
// 租約濃縮成六個位元組，一樣一種放一起：租什麼 2 位、房子 2 位、那裡一層有 3 戶以上 1 位、幾房 3 位；月租幾千（進位，255 是沒有寫）；坪數；屋齡（255 不知道）；樓層（0 地下，255 沒有寫或整棟）；管理組織（1 有、2 沒有）
{ const up = (v, max = 254) => Math.min(max, Math.ceil(v)), rents = all.towns.flatMap((_, i) => least.let[i].list.flatMap((g, j) => g.s.map(s => ({ g, s, i, j })))), sold = []; let n = 0
  all.towns.forEach((t, i) => { for (const end = n + (t.s[2] ?? 0); n < end; n++) sold.push([i, homes[n]]) }); if (sold.length !== homes.length) throw new Error('成交的筆數對不起來')
  const byte = [({ g, s }) => s[5] << 6 | 'eph'.indexOf(g.k) << 4 | (g.c ? 8 : 0) | Math.min(4, s[3]), ({ s }) => s[4] ? up(s[4] / 1000) : 255, ({ s }) => Math.min(254, Math.floor(s[2] || 0)), ({ g }) => g.y ? up(Math.max(0, YEAR - +g.y.slice(0, 4))) : 255, ({ s }) => typeof s[1] === 'number' ? up(s[1]) : s[1].startsWith('地下') ? 0 : 255, ({ g }) => g.org === true ? 1 : g.org === false ? 2 : 0]
  out('rent', 'let.bin', Buffer.from(byte.flatMap(f => rents.map(f)))); for (const s of both) for (const d of ['near', 'dots', ...s === 'rent' ? ['let'] : []]) mkdirSync(at(`${OUT}/${s}/${d}/`))
  for (const k of Object.keys(least.near[0].by)) { const own = /^(inn|seen)/.test(k), a = Buffer.from(sold.map(([i, j]) => j < 0 ? BLIND : least.near[i].by[k][j])), b = Buffer.from(rents.map(({ i, j }) => least.let[i].by[k][j])); for (const s of own ? ['rent'] : both) out(s, `near/${k}.bin`, a); out('rent', `let/${k}.bin`, b) }
  for (const [k, l] of Object.entries(spread)) if (!/^(inn|mrt|rail|hsr)$/.test(k)) for (const s of both) out(s, `dots/${k}.json`, JSON.stringify([...l].map(p => p.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]).flat())) }
for (const s of both) console.log(`${OUT}/${s}：`, [...Object.entries(WAYS).filter(([way]) => siteOf(way) === s).map(([, w]) => w.path), ...s === 'rent' ? PAPERS.map(([p]) => p) : []].join(' '), ...s === 'home' ? ['，選社區', all.towns.filter(t => t.s[1]).length, '頁'] : [])
// 來源登錯時，地址裡夾過身分證字號和手機號碼（2026-12-29，長照站和殯葬設施共 4 筆）。寫好的檔裡有就停，只說哪個檔
for (const f of readdirSync(at(OUT), { recursive: true })) if (/\.(json|html|js)$/.test(f) && /(?<![\dA-Za-z])[A-Za-z]\d{9}(?!\d)|(?<![\d.])09\d{2}-?\d{3}-?\d{3}(?!\d)/.test(readFileSync(at(`${OUT}/${f}`), 'utf8'))) throw new Error(`${OUT}/${f} 裡有像身分證字號或手機號碼的，不能上線`)
