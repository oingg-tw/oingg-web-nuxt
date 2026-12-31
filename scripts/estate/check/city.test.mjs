// 下載整個城市
import { test } from 'node:test'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import { PHONE, big, blocks, dial, done, int, list, num, open, ready, text, told, total, town } from './kit.mjs'

// 下載整個城市：斷線的再按只補沒有的、下載完按鈕不見、清單換成整個城市（另外算）、重新整理不再跟網站拿、有新的一期才再出現、刪除就清掉
test('斷線再按只補沒有的，下載完清單換成整個城市，有新的一期才再出現', async () => {
  const pair = ['東區', '西區'].map((n) => town('嘉義市' + n))
  const both = await Promise.all(pair.map((t) => blocks(t)))
  const here = '/' + pair[0].s[0]
  const kept = (p) => p.evaluate(async () => (await (await caches.open('estate-cities')).keys()).length)
  const asked = []
  const cheap = (d) => d.list.filter((g) => g.s.some((s) => s[4] <= 1000)).length
  for (const o of [{}, PHONE, { ...PHONE, viewport: { width: 320, height: 568 } }]) {
    const p = await open(here, o)
    const row = p.locator('.fetch')
    const take = p.locator('.fetch .take')
    const saw = (r) => {
      const m = r.url().match(/blocks\/chiayi-city-(\w+)/)
      if (m) asked.push(m[1])
    }
    const gone = () => p.waitForFunction(() => !document.querySelector('.fetch'))
    const look = async (at) => {
      const r = await new AxeBuilder({ page: p }).analyze()
      assert.deepEqual(
        r.violations.map((v) => `${v.id} ${v.nodes[0].target}`),
        [],
        '下載 ' + at
      )
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight),
        '下載 ' + at + ' 整頁捲動'
      )
    }
    p.on('request', saw)
    if (o.viewport) await list(p)
    assert.match(await take.innerText(), /^下載整個嘉義市\s+0\.\d MB$/)
    assert.ok((await take.boundingBox()).height >= (o.viewport ? 44 : 36))
    await look('還沒按')
    await p.route('**/blocks/chiayi-city-west.json', async (r) => {
      await new Promise((s) => setTimeout(s, 1500))
      await r.abort()
    })
    await take.click()
    await p.waitForFunction(() => /沒有下載完，再按一次/.test(document.querySelector('.fetch').textContent))
    await look('斷線')
    assert.equal(await kept(p), 1)
    await p.unroute('**/blocks/chiayi-city-west.json')
    p.bad = []
    asked.length = 0
    await take.click()
    await gone()
    assert.deepEqual(asked, ['west'], '只補還沒有的')
    assert.equal(await kept(p), 3)
    await p.waitForTimeout(600)
    await look('下載完')
    assert.equal(await p.locator('.ask h1').textContent(), '嘉義市，選哪個社區？')
    assert.equal(await told(p), `${int(total(both.map((d) => d.list.length)))}個社區嘉義市・${big(total(pair.map((t) => t.s[2])))}`)
    if (o.viewport) {
      await p.locator('.go').click()
      await p.waitForTimeout(400)
    }
    await dial(p, { total: 1000 })
    const few = async () => num((await told(p)).match(/[\d,]+/)[0])
    const want = total(both.map(cheap))
    for (let i = 0; i < 50 && (await few()) !== want; i++) await p.waitForTimeout(100)
    /* 電腦忙的時候不只 0.3 秒 */ assert.equal(await few(), want, '兩區照同一套條件一起算')
    asked.length = 0
    await p.reload()
    await ready(p)
    assert.deepEqual(asked, [], '重新整理用存著的')
    if (o.viewport) await list(p)
    assert.equal(await row.count(), 0)
    assert.equal(await p.locator('.ask h1').textContent(), '嘉義市，選哪個社區？')
    await p.route('**/towns.json', async (r) => {
      const x = await r.fetch()
      const d = await x.json()
      const c = d.county.find((c) => c.c === '嘉義市')
      c.v = c.v.split('.')[0] + '.00000000'
      await r.fulfill({ response: x, json: d })
    })
    await p.reload()
    await ready(p)
    if (o.viewport) await p.locator('.body.pulled').waitFor()
    assert.match(await take.textContent(), /嘉義市有新資料，更新/)
    assert.equal(await p.locator('.ask h1').textContent(), '嘉義市，選哪個社區？', '換好之前舊的照用')
    await take.click()
    await gone()
    await p.waitForTimeout(400)
    assert.equal(await kept(p), 3, '舊的一期要清掉')
    if (o.viewport) {
      await p.locator('.go').click()
      await p.waitForTimeout(300)
      await p.locator('.legend [href="#credits"]').click()
      await p.waitForTimeout(300)
    }
    assert.match(await text(p, '.kept'), /嘉義市\s+0\.\d MB\s+刪除/)
    await p.locator('.kept button').click()
    await p.waitForTimeout(500)
    assert.equal(await kept(p), 0)
    if (o.viewport) {
      await p.goBack()
      await p.waitForTimeout(300)
      await list(p)
    }
    assert.equal(await row.count(), 1)
    assert.equal(num((await told(p)).match(/[\d,]+/)[0]), cheap(both[0]), '刪掉就回到這一區')
    await done(p)
  }
  const q = await open('/buy?at=' + town('宜蘭縣羅東鎮').s[0])
  assert.equal(await q.locator('.fetch').count(), 0, '沒有社區的縣市沒有按鈕')
  await done(q)
})
