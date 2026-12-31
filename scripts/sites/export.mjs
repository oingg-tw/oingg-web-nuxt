// 安盈選家、安盈收租、安盈轉租、公司官網：把 app/ 裡這四站的頁面輸出成靜態檔，放進 dist/home、dist/estate、dist/lease、dist/company，各自發布（同一個資料夾的 wrangler.*.jsonc）。
// 用法：node scripts/sites/export.mjs（地圖的資料檔先用 node scripts/estate/build.mjs 做好；只改畫面的時候不用重做）；看成果：node scripts/sites/serve.mjs
// 建置一次，在本機開起來，照每一站的網址把每一頁抓下來。建置只有這四站的頁面，不帶登入和元件庫（nuxt.config.ts 的 exporting）；.env 不讀進來，網頁裡不會有金鑰
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'

const at = (f) => new URL(`../../${f}`, import.meta.url)
const text = (f) => readFileSync(at(f), 'utf8')
const OUT = '.output-sites/'
const PORT = 3119
const places = JSON.parse(text('shared/data/estate/places.json'))
  .filter(([, communities]) => communities)
  .map(([slug]) => `/${slug}`)
const SITES = [
  { host: 'home.oingg.com', dist: 'dist/home/', headers: 'scripts/sites/headers-estate', pages: ['/', ...places] },
  {
    host: 'estate.oingg.com',
    dist: 'dist/estate/',
    headers: 'scripts/sites/headers-estate',
    pages: ['/', '/compare', '/buy', '/buy-day', '/buy-month', '/rules', '/attractions']
  },
  {
    host: 'lease.oingg.com',
    dist: 'dist/lease/',
    headers: 'scripts/sites/headers-estate',
    pages: ['/', '/payback', '/rent', '/rent-day', '/rent-month', '/rules', '/attractions']
  },
  { host: 'oingg.com', dist: 'dist/company/', headers: 'scripts/sites/headers-company', pages: ['/', '/terms', '/privacy', '/disclaimer'] }
]
for (const { dist } of SITES.slice(0, 3))
  if (!existsSync(at(`${dist}towns.json`))) throw new Error(`${dist} 還沒有地圖的資料檔，先跑 node scripts/estate/build.mjs`)

const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(NUXT|NITRO)_/.test(k))),
  EXPORT_SITES: '1',
  NUXT_PUBLIC_MAIN_URL: 'https://stock.oingg.com',
  PORT: String(PORT),
  HOST: '127.0.0.1'
}
const built = spawnSync(process.execPath, ['node_modules/nuxt/bin/nuxt.mjs', 'build', '--dotenv', 'no-env-file'], {
  cwd: at(''),
  env,
  encoding: 'utf8'
})
if (built.status) throw new Error(`建置失敗\n${built.stdout.slice(-3000)}\n${built.stderr.slice(-3000)}`)

const server = spawn(process.execPath, [`${OUT}server/index.mjs`], { cwd: at(''), env, stdio: 'ignore' })
const page = (host, path) =>
  new Promise((ok, no) => {
    // 先載別頁樣式的那幾行拿掉：是另一站的
    http
      .get({ host: '127.0.0.1', port: PORT, path, headers: { host, accept: 'text/html' } }, (r) => {
        const parts = []
        r.on('data', (d) => parts.push(d)).on('end', () =>
          ok({
            status: r.statusCode,
            html: Buffer.concat(parts)
              .toString()
              .replace(/<link rel="prefetch"[^>]*>/g, '')
          })
        )
      })
      .on('error', no)
  })
async function all(host, paths) {
  const out = new Map()
  const left = [...paths]
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let p; (p = left.shift());) out.set(p, await page(host, p))
    })
  )
  return out
}

// 會執行的才算：資料（json）不算
const inline = (html) =>
  [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].filter(([, attrs]) => !/\bsrc=|type="application\//.test(attrs)).map((m) => m[2])
const bare = (html) => html.replace(/<script(?![^>]*src="\/look\.js")[^>]*>[\s\S]*?<\/script>|<link rel="(?:modulepreload|preload)"[^>]*>/g, '')

try {
  for (let i = 0; ; i++) {
    try {
      await page('oingg.com', '/')
      break
    } catch (e) {
      if (i > 50) throw e
      await wait(200)
    }
  }
  for (const { host, dist, headers, pages } of SITES) {
    // 十二頁同時抓，再挑幾頁一頁一頁抓，要一模一樣：伺服器上有共用的資料（utils/estate/ways.ts 的 state），別頁的字不能跑進來
    const got = await all(host, pages)
    const write = new Map()
    for (const p of pages.slice(0, 9)) assert.equal((await page(host, p)).html, got.get(p).html, `${host}${p} 同時畫和單獨畫的不一樣`)
    for (const [p, { status, html }] of got) {
      assert.equal(status, 200, host + p)
      assert.match(html, /<h1[ >]/, `${host}${p} 沒有內容`)
      write.set(`${p === '/' ? 'index' : p.slice(1)}.html`, html)
    }
    const lost = await page(host, '/no-such-page')
    assert.equal(lost.status, 404)
    write.set('404.html', bare(lost.html)) // 找不到的那一頁不用程式

    // 上一次的網頁清掉，地圖的資料檔留著
    if (existsSync(at(`${dist}towns.json`))) {
      for (const f of readdirSync(at(dist), { recursive: true })) if (/\.(html|js|css)$/.test(f)) rmSync(at(dist + f.replaceAll('\\', '/')))
    } else rmSync(at(dist), { recursive: true, force: true })
    rmSync(at(`${dist}_nuxt/`), { recursive: true, force: true })
    for (const [f, html] of write) {
      assert(!/AIza|localhost/.test(html), `${host} ${f} 裡有金鑰或本機網址`)
      mkdirSync(new URL('./', at(dist + f)), { recursive: true })
      writeFileSync(at(dist + f), html)
    }

    // 網頁用到的檔。有程式的站整包帶著，會再載別的；沒有程式的只帶寫在網頁上的
    const used = new Set(['/favicon.ico'])
    for (const html of write.values()) for (const [, f] of html.matchAll(/(?:src|href)="(\/[^"#?]*\.\w+)"/g)) used.add(f)
    if ([...used].some((f) => /^\/_nuxt\/.*\.js$/.test(f))) cpSync(at(`${OUT}public/_nuxt/`), at(`${dist}_nuxt/`), { recursive: true })
    for (const f of used) {
      const from = f === '/licenses.txt' ? 'scripts/sites/licenses.txt' : `${OUT}public${f}`
      assert(existsSync(at(from)), `${host} 用到 ${f}，沒有這個檔`)
      // 壓縮樣式的工具會把 font-family: inherit 併進 font: 那一行，併完瀏覽器整行不認（2026-12-31：細節裡的小圖變成斜體）
      if (f.endsWith('.css')) assert(!/font:[^;}]+ inherit[;}]/.test(text(from)), `${f} 有瀏覽器不認的 font`)
      mkdirSync(new URL('./', at(dist + f.slice(1))), { recursive: true })
      cpSync(at(from), at(dist + f.slice(1)))
    }

    // 只准自己網域的程式，和寫在網頁裡的這幾段
    const codes = new Set([...write.values()].flatMap(inline))
    const rule = text(headers)
    const allowed = [...codes].map((c) => ` 'sha256-${createHash('sha256').update(c).digest('base64')}'`).join('')
    assert(codes.size < 4, `${host} 寫在網頁裡的程式有 ${codes.size} 種，每一頁都不一樣？`)
    assert(!codes.size || rule.includes("script-src 'self'"), `${headers} 沒有准程式執行`)
    writeFileSync(
      at(`${dist}_headers`),
      rule.replace("script-src 'self'", (s) => s + allowed)
    )
    console.log(`${dist}：${write.size} 頁，${used.size} 個檔，寫在網頁裡的程式 ${codes.size} 段`)
  }
} finally {
  server.kill()
}
