// 子網站（shared/utils/sub-sites.ts）：站內路徑與子網域路徑互換、連到別的網站的網址；安盈總經的側欄列了每一頁、首頁那張表取的期別。
// Run: node scripts/check-sub-sites.mjs（在 selfcheck 裡）
// 網址真的分開時的樣子要用瀏覽器看：NUXT_PUBLIC_MAIN_URL=http://stock.localhost:3000 起網站，再
//   MAIN_URL=http://stock.localhost:3000 node scripts/check-sub-sites.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { insidePath, otherSiteUrl, publicUrl, sharedCookieDomain, shownPath, siteOf, siteOfHost, SUB_SITES } from '../shared/utils/sub-sites.ts'
import { macroHomePoint, MACRO_HOME_GROUPS, MACRO_HOME_LEADS } from '../shared/utils/macro-home.ts'
import { findMacroPage, MACRO_PAGES, macroPagePath } from '../shared/utils/macro-pages.ts'

for (const sub of SUB_SITES) {
  for (const [rest, shown] of [['', '/'], ['?a=15', '/?a=15'], ['#a', '/#a'], ['/one', '/one'], ['/one?a=1#b', '/one?a=1#b']]) {
    const inside = `${sub.prefix}${rest}`
    assert.equal(siteOf(inside), sub, inside)
    assert.equal(shownPath(inside, sub), shown)
    assert.equal(insidePath(shown, sub), inside)
  }
}
const mainSite = siteOf('/')
for (const path of ['/', '/macros', '/loans', '/homes', '/company-news', '/stock/2330', '/api/macro', '/?a=/loan']) {
  assert.equal(siteOf(path).name, '安盈選股', path)
  assert.equal(shownPath(path, mainSite), path)
  assert.equal(insidePath(path, mainSite), path)
}

const MAIN = 'https://stock.oingg.com'
assert.equal(siteOfHost('loan.oingg.com', MAIN).name, '安盈選貸')
assert.equal(siteOfHost('stock.oingg.com', MAIN).name, '安盈選股')
assert.equal(siteOfHost('oingg.com', MAIN).name, '蔓馥金融科技')
assert.equal(siteOfHost('home.oingg.com', MAIN).name, '安盈選家')
assert.equal(siteOfHost('macro.oingg.com', '').name, '安盈選股', '沒有分開')
assert.equal(otherSiteUrl('/macro/inflation', mainSite, MAIN), 'https://macro.oingg.com/inflation')
assert.equal(otherSiteUrl('/stock/2330', siteOf('/macro'), MAIN), 'https://stock.oingg.com/stock/2330')
assert.equal(otherSiteUrl('/loan', siteOf('/macro'), MAIN), 'https://loan.oingg.com/')
assert.equal(otherSiteUrl('/stock/2330', mainSite, MAIN), null)
assert.equal(otherSiteUrl('/macro', siteOf('/macro'), MAIN), null)
assert.equal(otherSiteUrl('/macro', mainSite, ''), null, '沒有分開')
assert.equal(otherSiteUrl('/company', siteOf('/home'), MAIN), 'https://oingg.com/')
assert.equal(publicUrl('/estate/rules', '', 'http://stock.localhost:3000'), 'http://estate.localhost:3000/rules')
assert.equal(publicUrl('/company', '', 'http://stock.localhost:3000'), 'http://localhost:3000/')
assert.equal(publicUrl('/macro/inflation', 'https://dev.example', MAIN), 'https://macro.oingg.com/inflation')
assert.equal(publicUrl('/macro/inflation', 'https://dev.example', ''), 'https://dev.example/macro/inflation')
assert.equal(publicUrl('/rank', MAIN, MAIN), 'https://stock.oingg.com/rank')
assert.equal(sharedCookieDomain(MAIN), 'oingg.com')
assert.equal(sharedCookieDomain('http://stock.localhost:3000'), undefined)
assert.equal(sharedCookieDomain(''), undefined)

// 側欄：MACRO_PAGES 的每一頁都在，不重複
Object.assign(globalThis, { findMacroPage, macroPagePath })
const { MACRO_NAV_ITEMS } = await import('../app/utils/macro-nav.ts')
const listed = MACRO_NAV_ITEMS.map(item => item.to)
assert.equal(new Set(listed).size, listed.length)
for (const page of MACRO_PAGES) assert.ok(listed.includes(macroPagePath(page.slug)), `側欄沒有 ${page.slug}`)
const rows = MACRO_HOME_GROUPS.flatMap(group => group.rows)
for (const row of rows) assert.ok(listed.includes(macroPagePath(row.slug)), `首頁的 ${row.slug} 不在側欄`)
for (const slug of MACRO_HOME_LEADS) assert.ok(rows.some(row => row.slug === slug), slug)

// 最新一期取有值的那一期；去年同期沒有就是 null；走勢只到近十年、中間沒有值的留著
const month = (period, value) => ({ period, values: { v: value } })
assert.deepEqual(macroHomePoint([month('2015-01', 9), month('2016-11', 1), month('2025-11', null), month('2025-12', 4), month('2026-11', 5), month('2026-12', null)], 'v'),
  { period: '2026-11', value: 5, yearAgo: null, line: [1, null, 4, 5] })
assert.equal(macroHomePoint([month('2025 Q3', 8), month('2026 Q3', 14)], 'v').yearAgo, 8)
assert.equal(macroHomePoint([month('2026-12', null)], 'v'), null)

// 伺服器端畫的連結要問 createHref 才拿得掉 /macro：Nuxt 升級後補丁（patches/nuxt.patch）還在
const nuxtLink = readFileSync(new URL('../node_modules/nuxt/dist/app/components/nuxt-link.js', import.meta.url), 'utf8')
assert.ok(nuxtLink.includes('router.options.history.createHref(rawTo)') && !nuxtLink.includes('history.base + rawTo'), 'patches/nuxt.patch 沒有套上')
console.log('PASS: sub sites')

const main = process.env.MAIN_URL
if (main) {
  const base = publicUrl('/macro', '', main).slice(0, -1)
  // *.localhost 只有瀏覽器認得，node 查不到：連 localhost、帶那個網址的 Host
  const get = url => new Promise((resolve, reject) => {
    const { hostname, port, protocol, pathname, search, host } = new URL(url)
    const { request } = protocol === 'https:' ? https : http
    request({ hostname: hostname.endsWith('.localhost') ? 'localhost' : hostname, port, path: pathname + search, headers: { host, accept: 'text/html' } }, async (response) => {
      let body = ''
      for await (const chunk of response) body += chunk
      resolve({ status: response.statusCode, location: response.headers.location, body })
    }).on('error', reject).end()
  })
  for (const [url, location] of [[`${main}/macro`, `${base}/`], [`${main}/macro/inflation?a=1`, `${base}/inflation?a=1`], [`${base}/macro/inflation`, `${base}/inflation`]]) {
    const response = await get(url)
    assert.equal(`${response.status} ${response.location}`, `301 ${location}`, url)
  }
  const missing = await get(`${base}/stock/2330`)
  assert.equal(missing.status, 404, '總經的網址沒有個股頁')
  assert.match(missing.body, /<title>[^<]*｜安盈總經</, '404 也是安盈總經的樣子')
  assert.equal((await get(`${main}/inflation`)).status, 404, '安盈選股沒有沒帶 /macro 的總經頁')
  // 搜尋結果上的網站名稱：每個網址的首頁各寫自己的站名與自己的網址（useHubPageSeo）
  for (const site of [mainSite, ...SUB_SITES]) {
    const url = publicUrl(site.home, '', main)
    assert.ok((await get(url)).body.includes(`"@type":"WebSite","name":"${site.name}","url":"${url}"`), `${url} 沒有寫站名`)
  }
  const { chromium } = await import('playwright')
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => /hydrat/i.test(message.text()) && errors.push(message.text()))
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), `${base}/`)
  // 站內換頁：網址沒有 /macro；上一頁、重新整理都還在同一頁
  await page.locator('main a', { hasText: '物價年增率' }).click()
  await page.locator('h1', { hasText: '消費者物價' }).waitFor()
  assert.equal(page.url(), `${base}/inflation`)
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), `${base}/inflation`)
  await page.locator('.app-nav-rail a[aria-current=page]', { hasText: '消費者物價' }).waitFor()
  await page.goBack()
  await page.locator('h1', { hasText: '台灣的經濟' }).waitFor()
  assert.equal(page.url(), `${base}/`)
  await page.goForward()
  await page.locator('h1', { hasText: '消費者物價' }).waitFor()
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(page.url(), `${base}/inflation`)
  // 選單改的查詢參數也寫在沒有 /macro 的網址上
  await page.goto(`${base}/business-cycle-clock?cycle=15`, { waitUntil: 'networkidle' })
  assert.match(await page.locator('.macro-clock-page').innerText(), /第 15 次循環/)
  // 每一個連結：總經的在這個網址、沒有 /macro；其他的是安盈選股的完整網址
  const hrefs = await page.$$eval('a[href]', links => links.map(link => link.href).filter(href => href.startsWith('http')))
  for (const href of hrefs.filter(href => /localhost|oingg/.test(new URL(href).host))) assert.ok(href.startsWith(`${main}/`) || (href.startsWith(`${base}/`) && siteOf(new URL(href).pathname) === mainSite), href)
  // 點到另一個網站：整頁過去，再點回來
  await page.locator('.app-sub-site-header a', { hasText: '安盈選股' }).click()
  await page.waitForURL(`${main}/`)
  await page.locator('a[href]', { hasText: '安盈總經' }).first().evaluate(link => link.href).then(href => assert.equal(href, `${base}/`))
  await browser.close()
  assert.deepEqual(errors, [])
  console.log('PASS: separate addresses')
}
