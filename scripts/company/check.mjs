// 公司官網的檢查：手機第一個畫面看得到六張圖卡、沒有左右捲、整張卡片按得到、頁尾三份文件在自己的網址打得開、無障礙。用法：node scripts/sites/export.mjs && node scripts/company/check.mjs
// 看部署好的：LIVE=<網址> node scripts/company/check.mjs；LIVE=https://oingg.com 另外查 noindex 拿掉了
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'
import { serve } from '../sites/serve.mjs'

const base = process.env.LIVE ?? (await serve('company'))
const SITES = ['stock', 'macro', 'loan', 'home', 'estate', 'lease'].map((s) => `https://${s}.oingg.com/`)
const browser = await chromium.launch()
for (const [width, height] of [
  [320, 568],
  [375, 664],
  [390, 664],
  [430, 740],
  [768, 1024],
  [1024, 768],
  [1440, 900]
]) {
  const context = await browser.newContext({ viewport: { width, height } })
  const page = await context.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('requestfailed', (r) => errors.push(r.url()))
  await page.goto(base, { waitUntil: 'networkidle' })
  const seen = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - innerWidth,
    hrefs: [...document.querySelectorAll('.cards a')].map((a) => a.href),
    // 每張卡片的四個角往內 6px，按下去都是那一個連結
    whole: [...document.querySelectorAll('.cards .card')].every((card) => {
      card.scrollIntoView({ block: 'center', behavior: 'instant' })
      const b = card.getBoundingClientRect()
      return [
        [b.left + 6, b.top + 6],
        [b.right - 6, b.bottom - 6]
      ].every(([x, y]) => document.elementFromPoint(x, y)?.closest('a') === card.querySelector('a'))
    }),
    pictures: [...document.querySelectorAll('.pic')].map((p) => [...p.children].filter((c) => c.getBoundingClientRect().width > 60).length),
    last: Math.round(document.querySelector('.cards').getBoundingClientRect().bottom + scrollY),
    title: Math.round(
      document.querySelector('h1').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('h1')).lineHeight)
    )
  }))
  assert.equal(seen.over, 0, `${width}：左右捲`)
  assert.deepEqual(seen.hrefs, SITES)
  assert(seen.whole, `${width}：卡片有按不到的地方`)
  assert.deepEqual(seen.pictures, [1, 1, 1, 1, 1, 1], `${width}：每張卡片一張圖`)
  assert.equal(seen.title, 2, `${width}：標題兩行`)
  if (width >= 375 && width < 1024) assert(seen.last <= height, `${width}×${height}：六張圖卡到 ${seen.last}，超出第一個畫面`)
  assert.deepEqual(errors, [], `${width}`)
  const { violations } = await new AxeBuilder({ page }).analyze()
  assert.deepEqual(
    violations.map((v) => `${v.id} ${v.nodes[0].target}`),
    [],
    `${width}：無障礙`
  )
  if (process.env.SHOTS) {
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    await page.screenshot({ path: `${process.env.SHOTS}/company-${width}.png`, fullPage: true })
  }
  // 頁尾的使用條款、隱私權政策、免責聲明：在官網自己的網址，不靠別的站開著
  if ([320, 390, 1440].includes(width))
    for (const name of ['使用條款', '隱私權政策', '免責聲明']) {
      await page.goto(base)
      await page.locator('.site-foot').getByRole('link', { name }).click()
      await page.getByRole('heading', { level: 1, name }).waitFor()
      assert.equal(new URL(page.url()).origin, new URL(base).origin, `${name}連到別的網站`)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${width} ${name}：左右捲`)
      const legal = await new AxeBuilder({ page }).analyze()
      assert.deepEqual(legal.violations.map((v) => `${v.id} ${v.nodes[0].target}`), [], `${width} ${name}：無障礙`)
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${new URL(page.url()).pathname.slice(1)}-${width}.png` })
    }
  await context.close()
}
await browser.close()
const lost = await fetch(base + '/no-such-page')
assert.equal(lost.status, 404)
assert((await lost.text()).includes('找不到這一頁'))
assert.equal((await fetch(base)).headers.get('x-robots-tag'), new URL(base).hostname === 'oingg.com' ? null : 'noindex')
console.log('PASS 公司官網')
