// 公司官網的檢查：手機第一個畫面看得到五張圖卡、沒有左右捲、整張卡片按得到、無障礙。用法：node company/build.mjs && node company/check.mjs
// 看部署好的：LIVE=<網址> node company/check.mjs；LIVE=https://oingg.com 另外查公開前要填的都填了
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'

let base = process.env.LIVE, server
if (!base) {
  const at = f => new URL('dist/' + f, import.meta.url), TYPE = { html: 'text/html; charset=utf-8', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', ico: 'image/x-icon' }
  const headers = readFileSync(at('_headers'), 'utf8').split('\n').filter(l => l.startsWith('  ')).map(l => l.trim().split(/:\s*(.*)/s))
  server = createServer((q, r) => {
    const path = q.url.split('?')[0].slice(1) || 'index.html', f = existsSync(at(path)) ? path : '404.html'
    for (const [k, v] of headers) r.setHeader(k, v)
    r.statusCode = f === '404.html' ? 404 : 200; r.setHeader('content-type', TYPE[f.split('.').at(-1)]); r.end(readFileSync(at(f)))
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done)); base = `http://127.0.0.1:${server.address().port}`
}
const SITES = ['stock', 'macro', 'loan', 'home', 'rent'].map(s => `https://${s}.oingg.com/`)
const browser = await chromium.launch()
for (const [width, height] of [[320, 568], [375, 664], [390, 664], [430, 740], [768, 1024], [1024, 768], [1440, 900]]) {
  const context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage(), errors = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('requestfailed', r => errors.push(r.url()))
  await page.goto(base, { waitUntil: 'networkidle' })
  const seen = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - innerWidth,
    hrefs: [...document.querySelectorAll('.cards a')].map(a => a.href),
    // 每張卡片的四個角往內 6px，按下去都是那一個連結
    whole: [...document.querySelectorAll('.cards .card')].every(card => { card.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = card.getBoundingClientRect(); return [[b.left + 6, b.top + 6], [b.right - 6, b.bottom - 6]].every(([x, y]) => document.elementFromPoint(x, y)?.closest('a') === card.querySelector('a')) }),
    pictures: [...document.querySelectorAll('.pic')].map(p => [...p.children].filter(c => c.getBoundingClientRect().width > 60).length),
    last: Math.round(document.querySelector('.cards').getBoundingClientRect().bottom + scrollY),
    title: Math.round(document.querySelector('h1').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('h1')).lineHeight))
  }))
  assert.equal(seen.over, 0, `${width}：左右捲`)
  assert.deepEqual(seen.hrefs, SITES)
  assert(seen.whole, `${width}：卡片有按不到的地方`)
  assert.deepEqual(seen.pictures, [1, 1, 1, 1, 1], `${width}：每張卡片一張圖`)
  assert.equal(seen.title, 2, `${width}：標題兩行`)
  if (width >= 375 && width < 1024) assert(seen.last <= height, `${width}×${height}：五張圖卡到 ${seen.last}，超出第一個畫面`)
  assert.deepEqual(errors, [], `${width}`)
  const { violations } = await new AxeBuilder({ page }).analyze()
  assert.deepEqual(violations.map(v => `${v.id} ${v.nodes[0].target}`), [], `${width}：無障礙`)
  if (process.env.SHOTS) { await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.screenshot({ path: `${process.env.SHOTS}/company-${width}.png`, fullPage: true }) }
  await context.close()
}
await browser.close()
const lost = await fetch(base + '/no-such-page'); assert.equal(lost.status, 404); assert((await lost.text()).includes('找不到這一頁'))
const home = await fetch(base)
if (new URL(base).hostname === 'oingg.com') { assert(!(await home.text()).includes('公司登記後補上'), '公司資料還沒填完'); assert.equal(home.headers.get('x-robots-tag'), null, '還擋著搜尋引擎') } else assert.equal(home.headers.get('x-robots-tag'), 'noindex')
server?.close()
console.log('PASS 公司官網')
