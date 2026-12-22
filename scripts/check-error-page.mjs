// 錯誤頁（app/error.vue）也是這個網站的一頁（2026-12-15）。Nuxt 顯示錯誤頁時不掛 app.vue，那裡做的事原本全部落空：深色與文字大小沒套用、標題沒有
// 站名、按「登入」沒有反應；在站內碰過一次錯誤頁之後，登入後的同步也不再動，改自選指標存不進帳號。外觀、標題與 axe 由 check-a11y-pages 的
// /this-page-does-not-exist 驗，這裡驗其餘的：只寫中文的原因、在錯誤頁登入得了、碰過錯誤頁之後改自選指標仍然會送 PUT（攔下來，不寫進帳號）。
//
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-error-page.mjs（BASE= 換伺服器；登入用 .env 的 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD，永不印出）
import { chromium } from 'playwright'
import { signInWithEmail } from './sign-in.mjs'
const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${label}`); if (!cond) failures++ }

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
const puts = []
await context.route('**/api/core/users/me/pinned-metrics', (route) => {
  if (route.request().method() !== 'PUT') return route.continue()
  puts.push(route.request().postDataJSON().slugs)
  return route.fulfill({ status: 204, body: '' })
})
const page = await context.newPage()
const hydrated = () => page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
const errorText = async () => (await page.locator('.error-page').innerText()).replace(/\s+/g, ' ')
// 站內換頁，不重新載入
const goInside = path => page.evaluate(target => window.useNuxtApp().$router.push(target), path)

// 分享連結 2026-12-22 停用：舊連結說清楚是停用，不是一般的錯誤
const shared = await page.goto(`${base}/share/${'a'.repeat(43)}`, { waitUntil: 'networkidle', timeout: 180000 })
check(shared.status() === 410 && (await page.locator('h1').innerText()) === '分享連結已經停用', '舊的分享連結寫「分享連結已經停用」')
await page.goto(`${base}/learn/lessons/valuation/real/0001`, { waitUntil: 'networkidle', timeout: 180000 })
check((await errorText()).includes('找不到這家公司'), '錯誤的原因是中文就寫出來')
for (const path of ['/stock/2330/nope', '/this-page-does-not-exist']) {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle', timeout: 180000 })
  const text = await errorText()
  check(!/unknown|not found/i.test(text), `${path} 不寫給程式看的英文（${text.slice(0, 80)}）`)
}

await hydrated(); await page.waitForTimeout(800)
await page.locator('button[title="登入"]').first().click()
const dialog = await page.locator('.el-dialog:visible').first().waitFor({ timeout: 10000 }).then(() => true, () => false)
check(dialog, '在錯誤頁按「登入」會打開登入彈窗')
if (!dialog) {
  // 還沒修好時也往下驗：換一頁登入
  await page.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 180000 }); await hydrated(); await page.waitForTimeout(800)
  await page.locator('button[title="登入"]').first().click()
}
await signInWithEmail(page)

await goInside('/rank/nope')
await page.locator('.error-page').waitFor({ timeout: 30000 })
await goInside('/stock/2330/metrics')
const pin = page.locator('.stock-metric-index-page__pin:not(.is-pinned):visible').first()
await pin.waitFor({ timeout: 60000 })
await page.waitForTimeout(1500)
await pin.click()
await page.waitForTimeout(2500)
check(puts.length === 1, `碰過錯誤頁之後，改自選指標仍會存進帳號（送了 ${puts.length} 次）`)

await browser.close()
if (failures) { console.log(`\n${failures} 項沒過`); process.exit(1) }
console.log('\nPASS: error page')
