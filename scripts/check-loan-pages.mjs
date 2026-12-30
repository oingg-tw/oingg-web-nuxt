// 安盈選貸的流程：改一筆、加一筆、拿掉再復原，重新整理還在；另外兩頁讀到同一份；來過的人重新整理版面不跳；填的數字不會送出去；
// 上游沒有資料（404）時寫一句，信用卡那一支沒有時前兩張表照樣有出處。
// 評估房貸利率：填條件、換縣市清掉鄉鎮、每個月還多少，填的不送出去（假回應，數字是編的）。
// Run: node scripts/check-loan-pages.mjs（網站要先開著；BASE=<網址> 換一個，手機寬與桌機寬各跑一次）
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { OPEN_RATES, SAMPLE_RATES } from './loan-rates-sample.mjs'

const BASE = process.env.BASE ?? 'http://localhost:3000'
// 開發伺服器替改過的檔案加的時間戳（?t=1798624777179），也會碰巧有 777
const DEV_STAMP = /[?&]t=\d{13}/
const browser = await chromium.launch()
for (const width of [390, 1280]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } })
  const errors = []
  // 本機 Nuxt 開發工具的網址帶隨機編號，會碰巧有 777，不算
  const sent = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => /hydrat/i.test(message.text()) && errors.push(message.text()))
  page.on('request', request => request.url().includes('/__nuxt_dev__/') || sent.push(`${request.url().replace(DEV_STAMP, '')} ${request.postData() ?? ''} ${request.headers().cookie ?? ''}`))
  const interest = () => page.locator('.loan-home__interest dd').innerText()
  const cards = page.locator('.loan-home__loans > li')

  await page.goto(`${BASE}/loan`, { waitUntil: 'networkidle' })
  assert.equal(await cards.count(), 3)
  assert.match(await page.locator('.loan-home__intro').innerText(), /例子/)
  // 777 萬、2.4%：一個月 15,540 元，加上例子的信貸 3,750、信用卡 500
  await cards.first().getByLabel('還欠幾萬').fill('777')
  await cards.first().getByLabel('利率（%）').fill('2.4')
  assert.equal(await interest(), '19,790 元')
  // 跟別人比：自己的那一列跟著改，信用卡 12% 落在 12%～14% 那一級（含下限）
  assert.deepEqual(await page.locator('.seo-table__result').allInnerTexts().then(rows => rows.map(row => row.replace(/\s+/g, ' ').trim())), ['你的 2.40 7.50 －', '你的 777 60 － －', '12%～14%（你的） 8.06'])
  await page.getByRole('button', { name: '＋ 學貸' }).click()
  assert.equal(await cards.count(), 4)
  assert.ok(await cards.last().getByLabel('還欠幾萬').evaluate(input => input === document.activeElement), '加了一筆，焦點在它的第一格')
  for (const input of await page.locator('main input').all()) assert.match(await input.getAttribute('placeholder') ?? '', /^(例如 \d|沒有就空著)/, '每一格都有提示字')
  await cards.last().getByLabel('還欠幾萬').fill('16')
  assert.match(await cards.last().innerText(), /－\s+每個月要還\s+－/, '只填了金額，利息與每個月要還都算不出來')
  await cards.last().getByLabel('利率（%）').fill('1.8')
  assert.match(await cards.last().innerText(), /240 元\s+每個月要還\s+－/, '還沒填年數，利息算得出來')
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
  assert.equal(await page.locator('table').first().locator('tbody tr').count(), 3)
  assert.match(await page.locator('main').innerText(), /有 1 筆還沒填完/)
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
  await page.getByLabel('前幾個月有優惠').last().fill('6')
  assert.match(await page.locator('main .hub-answer').first().innerText(), /一樣/, '優惠利率沒填，不當成 0%')
  await page.getByLabel('利率（%）', { exact: true }).last().fill('')
  assert.match(await page.locator('main .hub-answer').first().innerText(), /先填/, '利率沒填，不當成 0%')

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

// 上游 404（業務中台退回舊來源時會這樣）：從不讀資料的那一頁換過去，讀取由瀏覽器發、才攔得到
{
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } })
  const ages = [{ ageGroup: 'age_30_40', averageRatePct: 2.4 }]
  await page.route('**/api/cached/loans/borrower-statistics', route => route.fulfill({ json: {
    balancesByAge: [{ loanType: 'mortgage', yearMonth: '2026-09', ageGroups: ages }, { loanType: 'personal_loan', yearMonth: '2026-09', ageGroups: ages }],
    balancePerBorrower: [{ loanType: 'mortgage', yearMonth: '2026-09', p25Amount: 3000, medianAmount: 6000, p75Amount: 9000 }]
  } }))
  for (const path of ['credit-card-rates', 'prepayment-penalties']) await page.route(`**/api/cached/loans/${path}`, route => route.fulfill({ status: 404, json: { statusCode: 404 } }))
  const goTo = async (path, heading) => {
    await page.evaluate(to => window.useNuxtApp().$router.push(to), path)
    await page.getByRole('heading', { level: 1, name: heading }).waitFor()
  }
  await page.goto(`${BASE}/loan/compare`, { waitUntil: 'networkidle' })
  await goTo('/loan/prepayment-penalty', '違約金')
  await page.getByText('目前沒有各家銀行的違約金資料。').waitFor()

  const sent = []
  page.on('request', request => request.url().includes('/__nuxt_dev__/') || sent.push(`${request.url().replace(DEV_STAMP, '')} ${request.postData() ?? ''} ${request.headers().cookie ?? ''}`))
  await page.route('**/api/cached/loans/home-purchase-loan-rates', route => route.fulfill({ json: SAMPLE_RATES }))
  await goTo('/loan/rate-check', '你的房貸利率大概多少')
  const answer = page.locator('[aria-live="polite"]').filter({ hasText: '全部平均' })
  const township = page.getByLabel(/^鄉鎮市區/)
  assert.ok(await township.isDisabled(), '先選縣市才能選鄉鎮')
  await page.getByLabel(/^縣市/).selectOption('A')
  await township.selectOption('63000010')
  await page.getByLabel(/^屋齡/).selectOption('building_age_36_over')
  await page.getByLabel(/^年收入/).selectOption('annual_income_4000k_over')
  assert.match(await answer.innerText(), /你選的 4 個條件，平均利率在 2.20%～2.60% 之間/)
  await page.getByLabel('借多少（萬元）').fill('777')
  await page.getByLabel('分幾年還').fill('30')
  assert.match(await answer.innerText(), /借 777 萬元、分 30 年還，每個月還 29,503～31,106 元/)
  await page.getByLabel(/^縣市/).selectOption('F')
  assert.equal(await township.inputValue(), '', '換了縣市，原本的鄉鎮要清掉')
  assert.ok(await township.locator('option', { hasText: '烏來區（資料不足）' }).evaluate(option => option.disabled))
  await township.selectOption('65000010')
  await page.getByText('只有 12 筆，樣本少').waitFor()
  await page.getByLabel(/^縣市/).selectOption('O')
  assert.ok(await township.isDisabled())
  assert.equal(await township.locator('option').first().innerText(), '沒有分區')
  assert.match(await page.locator('.hub-sources').innerText(), /財團法人金融聯合徵信中心購置住宅貸款統計資訊（另開新視窗），2026-12-07 發布/)
  assert.deepEqual(sent.filter(text => /777/.test(text)), [], '填的金額不會送出去')

  // 聯徵中心要求下架：上游回 404，退回開放資料那一支，畫面、資料來源都跟著換
  await page.route('**/api/cached/loans/home-purchase-loan-rates', route => route.fulfill({ status: 404, json: { statusCode: 404 } }))
  await page.route('**/api/cached/loans/new-mortgage-rates', route => route.fulfill({ json: OPEN_RATES }))
  await goTo('/loan/compare', '兩個方案')
  await goTo('/loan/rate-check', '你的房貸利率大概多少')
  await page.getByText('依政府資料開放授權條款第 1 版').waitFor()
  assert.deepEqual(await page.locator('.loan-rate__select > span').allInnerTexts(), ['縣市', '年齡'])
  assert.equal(await page.getByText('2026-12-07 發布').count(), 0)
  await goTo('/loan', '你的貸款')
  await page.getByRole('heading', { name: '同年齡的人，利率多少？' }).waitFor()
  assert.equal(await page.getByRole('heading', { name: '信用卡利率在哪一級？' }).count(), 0)
  assert.match(await page.locator('main').innerText(), /資料來源：財團法人金融聯合徵信中心/, '信用卡那支沒有資料，前兩張表照樣有出處')
  await page.close()
}
await browser.close()
console.log('PASS: loan pages')
