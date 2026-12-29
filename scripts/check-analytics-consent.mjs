// Google Analytics 的同意與撤回（2026-11-09，業務中台轉來的個資保護文件 §7）：按「接受」才送；按「拒絕」，或在頁尾「Cookie 設定」撤回之後，
// 同一個分頁裡的 GA 要停下來，_ga cookie 也要清掉。DEV 的 workers.dev 是公共後綴，GA 的 cookie 會放在 .oingg-web-nuxt.workers.dev。
// 網址本身就是鑰匙的頁（分享連結、電子報退訂與驗證、LINE 登入回呼；2026-12-22）按過接受也不送，離開之後才恢復。
// 2026-12-29 起換一頁送一次 page_view，網址只留路徑與廣告來源（utm_、gclid），清單、帳戶的代號不送。
// 本機開發不問 Cookie（useAnalyticsConsent），所以預設對 DEV 跑。GA 的 collect 一律在瀏覽器裡擋下，不會算進 DEV 的流量。
// Run: node scripts/check-analytics-consent.mjs（BASE= 換成別的部署建置）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'https://oingg-web-nuxt-dev.oingg-web-nuxt.workers.dev'
let failures = 0
const check = (ok, label) => {
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`)
  if (!ok) failures++
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const hits = []
const views = []
let sentText = ''
await context.route(url => url.pathname === '/g/collect', (route) => {
  const url = new URL(route.request().url())
  const body = route.request().postData() ?? ''
  // 一次送好幾個事件時，事件在內文、一行一個，共用的參數（dl、dt）在網址
  const events = url.searchParams.get('en') ? [url.searchParams] : body.split(/\r?\n/).filter(Boolean).map(line => new URLSearchParams(line))
  for (const event of events) {
    hits.push(event.get('en'))
    if (event.get('en') === 'page_view') views.push({ location: event.get('dl') ?? url.searchParams.get('dl'), title: event.get('dt') ?? url.searchParams.get('dt') })
  }
  sentText += url + body
  return route.fulfill({ status: 204 })
})
const gaCookies = async () => (await context.cookies()).filter(cookie => cookie.name === '_ga' || cookie.name.startsWith('_ga_')).map(cookie => `${cookie.name}@${cookie.domain}`)
const page = await context.newPage()

await page.goto(`${base}/`, { waitUntil: 'networkidle', timeout: 120000 })
await page.locator('.consent-banner button', { hasText: '接受' }).click()
await page.waitForFunction(() => document.cookie.includes('_ga='), null, { timeout: 20000 }).catch(() => {})
await page.waitForTimeout(3000)
check(hits.length > 0, `接受之後 GA 有送（${hits.join(',') || '沒有'}）`)
check((await gaCookies()).length > 0, `接受之後有 _ga cookie（${(await gaCookies()).join(', ') || '沒有'}）`)

// 換頁也算，一頁一次；自己的清單、帳戶代號不送
views.length = 0
for (const to of ['/rank?utm_source=letter&zz=1', '/watchlist?list=LISTIDLISTID', '/stock/2330/roe#guide']) {
  await page.evaluate(path => window.useNuxtApp().$router.push(path), to)
  await page.waitForTimeout(8000)
}
check(JSON.stringify(views.map(view => view.location.replace(base, ''))) === JSON.stringify(['/rank?utm_source=letter', '/watchlist', '/stock/2330/roe']), `換三頁送三次，網址只留路徑與來源（${views.map(view => view.location.replace(base, '')).join('、')}）`)
check(new Set(views.map(view => view.title)).size === 3 && /ROE/.test(views[2]?.title ?? ''), `標題是新的那一頁（${views.map(view => view.title).join('、')}）`)
check(!sentText.includes('LISTIDLISTID'), '清單的代號沒有送出去')

await page.locator('.shared-footer__nav-button', { hasText: 'Cookie 設定' }).click()
await page.locator('.consent-banner button', { hasText: '拒絕' }).click()
await page.waitForTimeout(1000)
check((await gaCookies()).length === 0, `拒絕之後 _ga cookie 清掉了（剩：${(await gaCookies()).join(', ') || '無'}）`)
check(await page.evaluate(() => Object.keys(window).some(key => key.startsWith('ga-disable-') && window[key] === true)), '拒絕之後 GA 停了（ga-disable-<ID> 是 true）')

const sent = hits.length
for (const path of ['/rank', '/macro', '/calendar/months']) {
  await page.evaluate(to => window.useNuxtApp().$router.push(to), path)
  await page.waitForTimeout(2000)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(2000)
}
check(hits.length === sent, `拒絕之後換頁、捲到底，GA 沒有再送（${hits.slice(sent).join(',') || '沒有'}）`)
check((await gaCookies()).length === 0, `拒絕之後換頁，_ga cookie 沒有回來（${(await gaCookies()).join(', ') || '無'}）`)

// 假的代碼，不會打到真的分享或退訂；收到的內容裡不能出現它
const SECRET = 'FAKEFAKEFAKEFAKEFAKE22'
await context.addCookies([{ name: 'analytics-consent', value: 'granted', url: base }])
const push = async (to) => { await page.evaluate(path => window.useNuxtApp().$router.push(path), to); await page.waitForTimeout(6000) }
for (const path of [`/share/${SECRET}`, `/newsletter/opt-out?t=${SECRET}`, `/newsletter/verify#t=${SECRET}`, `/auth/line?code=${SECRET}&state=${SECRET}`]) {
  const before = hits.length
  await page.goto(`${base}${path}`, { waitUntil: 'load', timeout: 120000 })
  await page.waitForTimeout(6000)
  check(hits.length === before, `${path.split(/[?#]/)[0].replace(SECRET, '…')}：直接打開不送`)
}
const beforeLeave = hits.length
await page.goto(`${base}/share/${SECRET}`, { waitUntil: 'load', timeout: 120000 })
await page.waitForTimeout(2000)
await push('/terms')
check(hits.length > beforeLeave, '離開分享頁之後才開始送')
await push(`/share/${SECRET}`)
check(await page.evaluate(() => Object.keys(window).some(key => key.startsWith('ga-disable-') && window[key] === true)), '站內換到分享頁，GA 停了')
await push('/terms')
check(await page.evaluate(() => !Object.keys(window).some(key => key.startsWith('ga-disable-') && window[key] === true)), '換回一般頁，GA 恢復')
await page.goto('about:blank')
await page.waitForTimeout(1000)
check(!encodeURIComponent(sentText).includes(SECRET), '送出去的內容裡沒有分享、退訂、登入的代碼')

await browser.close()
console.log(failures ? `\n${failures} 項沒過` : '\n全部通過')
process.exitCode = failures ? 1 : 0
