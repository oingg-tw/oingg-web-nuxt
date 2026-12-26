// 安盈選貸的流程：改一筆、加一筆、拿掉再復原，重新整理還在；另外兩頁讀到同一份；來過的人重新整理版面不跳；填的數字不會送出去。
// Run: node scripts/check-loan-pages.mjs（網站要先開著；BASE=<網址> 換一個，手機寬與桌機寬各跑一次）
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const BASE = process.env.BASE ?? 'http://localhost:3000'
const browser = await chromium.launch()
for (const width of [390, 1280]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } })
  const errors = []
  const sent = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => /hydrat/i.test(message.text()) && errors.push(message.text()))
  page.on('request', request => sent.push(`${request.url()} ${request.postData() ?? ''} ${request.headers().cookie ?? ''}`))
  const interest = () => page.locator('.loan-home__interest dd').innerText()
  const cards = page.locator('.loan-home__loans > li')

  await page.goto(`${BASE}/loan`, { waitUntil: 'networkidle' })
  assert.equal(await cards.count(), 3)
  assert.match(await page.locator('.loan-home__intro').innerText(), /例子/)
  // 777 萬、2.4%：一個月 15,540 元，加上例子的信貸 3,750、信用卡 500
  await cards.first().getByLabel('還欠（萬元）').fill('777')
  await cards.first().getByLabel('利率（%）').fill('2.4')
  assert.equal(await interest(), '19,790 元')
  await page.getByRole('button', { name: '＋ 學貸' }).click()
  assert.equal(await cards.count(), 4)
  assert.ok(await cards.last().getByLabel('還欠（萬元）').evaluate(input => input === document.activeElement), '加了一筆，焦點在它的第一格')
  await page.getByRole('button', { name: '拿掉這筆信貸' }).click()
  assert.equal(await cards.count(), 3)
  await page.getByRole('button', { name: '復原' }).click()
  assert.equal(await cards.count(), 4)
  const before = await interest()

  // 重新整理：伺服器先排好 4 筆，讀到之後數字一樣、版面不動
  await page.addInitScript(() => {
    window.__shift = 0
    new PerformanceObserver(list => list.getEntries().forEach((entry) => { window.__shift += entry.value })).observe({ type: 'layout-shift', buffered: true })
  })
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await cards.count(), 4)
  assert.equal(await interest(), before)
  assert.ok(await page.evaluate(() => window.__shift) < 0.005, `我的貸款重新整理會跳：${await page.evaluate(() => window.__shift)}`)

  await page.goto(`${BASE}/loan/payoff-order`, { waitUntil: 'networkidle' })
  assert.equal(await page.locator('table').first().locator('tbody tr').count(), 4)
  assert.match(await page.locator('.hub-answer').first().innerText(), /先還信用卡/)
  assert.ok(await page.evaluate(() => window.__shift) < 0.005, `先還哪一筆重新整理會跳：${await page.evaluate(() => window.__shift)}`)
  const budget = page.getByLabel('每個月總共能還（元）')
  await budget.fill('100')
  assert.match(await page.locator('.hub-answer').first().innerText(), /還不夠/)
  await budget.fill('')
  assert.equal(await budget.inputValue(), '', '清空可以重打')

  await page.goto(`${BASE}/loan/compare`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '帶入我的房貸' }).click()
  assert.equal(await page.getByLabel('借多少（萬元）').inputValue(), '777')
  assert.match(await page.locator('main .hub-answer').first().innerText(), /一樣/)

  // 全部清掉再回來：空的清單，不是例子
  await page.goto(`${BASE}/loan`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: '全部清掉' }).click()
  await page.reload({ waitUntil: 'networkidle' })
  assert.equal(await cards.count(), 0)
  assert.equal(await interest(), '0 元')

  assert.deepEqual(errors, [])
  assert.deepEqual(sent.filter(text => /777|loan.{0,40}mortgage/.test(text.replace(/%22/g, ''))), [], '填的數字不會送出去')
  await page.close()
}
await browser.close()
console.log('PASS: loan pages')
