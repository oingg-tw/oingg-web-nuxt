// 兩張試算：安盈收租「自己租，還是交給業者？」（/compare）、安盈轉租「這間簽下來，多久回本？」（/payback）。算式用手算過的數字對，畫面上的行情從檔案另外算一次
import { test } from 'node:test'
import assert from 'node:assert/strict'
import AxeBuilder from '@axe-core/playwright'
import { landlord, nearby, offered, sublet } from '../../../app/utils/estate/letting.ts'
import { HOST, PHONE, browser, done, first, int, live, mid, num, on, open, set, text, titled, town } from './kit.mjs'

const near = (a, b, say) => assert.ok(Math.abs(a - b) < 1, `${say ?? ''} ${a} 應該是 ${b}`)

test('自己租和交給業者：照條文算，台北市的房屋稅、地價稅才減', () => {
  const v = { rent: 28000, offer: 22400, empty: 1, rate: 12, hold: 18000, county: '新北市', fix: 16000, fix2: 8000 }
  const { own, firm, even } = landlord(v)
  near(own.got, 308000)
  near(own.tax, 21067.2) // 308,000 × 57% × 12%
  near(own.left, 252932.8)
  near(firm.tax, 11445.1) // （14,000 × 47% ＋ 2,400 × 57%）× 12 個月 × 12%
  near(firm.left, 268800 - 11445.1 - 18000 - 8000)
  assert.equal(even.toFixed(2), '1.83')
  near(landlord({ ...v, empty: even }).own.left, firm.left, '空 1.83 個月兩邊一樣多')
  const taipei = landlord({ ...v, county: '台北市' })
  assert.deepEqual([taipei.own.hold, taipei.firm.hold], [18000, 10800])
  assert.equal(landlord({ ...v, county: '台北市', hold: 80000 }).firm.hold, 60000, '兩種稅各最多減 1 萬元')
  assert.equal(landlord({ ...v, offer: 6000 }).firm.tax, 0, '6,000 元以下免稅')
  assert.ok(landlord({ ...v, offer: 30000 }).even < 0)
})

test('租來再分租：回本的月份、到期剩多少、空多久會賠', () => {
  const v = { pay: 22400, years: 3, fit: 150000, rooms: 3, each: 12300, empty: 1, fix: 3000 }
  const { at, limit, months, saved } = sublet(v)
  // 12,300 × 3 × 11÷12 ＝ 33,825；差額 11,425 含 5% 營業稅 544.05；33,825 − 22,400 − 3,000 − 544.05
  near(at(1).month, 7880.95)
  assert.equal(at(1).back, 20)
  near(at(1).end, 133714.3)
  assert.equal(months, 36)
  assert.ok(saved(19) < 0 && saved(20) >= 0)
  assert.equal(limit.toFixed(2), '2.27')
  near(at(limit).end, 0)
  assert.equal(at(3).back, null)
  assert.equal(sublet({ ...v, pay: 40000 }).limit, null, '一個月都沒空也收不回來')
  assert.equal(sublet({ ...v, fit: 0 }).at(1).back, 0)
  near(sublet({ ...v, pay: 50000 }).at(0).month, 36900 - 50000 - 3000, '收的比付的少，沒有營業稅')
})

test('附近租多少：500 公尺內不到 10 份就看整區，集中在同一棟的不算', () => {
  const door = (x, n, rent = 100) => [x, 0, 'p', Array.from({ length: n }, (_, i) => [0, 3, rent + i])]
  const all = () => true
  assert.equal(nearby([door(0, 3), door(1, 3), door(2, 3)], all), null, '9 份')
  const four = [0, 1, 2, 3].map((x) => door(x, 3))
  assert.deepEqual([nearby(four, all, [0, 0]).close, nearby(four, all, [0, 0]).list.length], [true, 12])
  assert.equal(nearby(four, all, [40, 0]).close, false)
  assert.equal(nearby(four, all).close, false)
  assert.equal(nearby([door(0, 4), door(1, 4), door(2, 4)], all), null, '一個門牌剛好三分之一')
  assert.equal(nearby(four, (k) => k === 'e'), null)
  assert.equal(nearby([door(0, 3, 100), door(1, 3, 200), door(2, 3, 300), door(3, 3, 400)], all).rent, 251) // 202 和 300 的中間
})

const rents = async (t) => (await fetch(`${on.estate}/rents/${t.s[0].replace('/', '-')}.json`)).json()
test('租金的檔跟租約的檔是同一批', async () => {
  for (const name of ['新北市永和區', '花蓮縣花蓮市']) {
    const t = town(name)
    const flat = (await rents(t)).flatMap(([, , k, l]) => l.map((s) => [k, ...s].join())).sort()
    const { list } = await (await fetch(`${on.lease}/lease/${t.s[0].replace('/', '-')}.json`)).json()
    assert.deepEqual(flat, list.flatMap((g) => g.s.map((s) => [g.k, s[5], s[3], s[4]].join())).sort(), name)
    assert.deepEqual(await (await fetch(`${on.lease}/rents/${t.s[0].replace('/', '-')}.json`)).json(), await rents(t))
  }
})

const visit = async (site, path, o = {}) => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...o })
  const p = await c.newPage()
  p.bad = []
  p.on('pageerror', (e) => p.bad.push(e.message))
  p.on('console', (m) => m.type() === 'error' && p.bad.push(m.text()))
  await p.goto(on[site] + path)
  await p.waitForFunction(() => !/讀取中/.test(document.querySelector('.reckon').textContent))
  return p
}
const fill = async (p, o) => {
  for (const [k, v] of Object.entries(o)) await p.locator('#f-' + k).fill(String(v))
}
const cells = (p) => p.locator('.reckon table tbody tr').evaluateAll((l) => l.map((r) => [...r.cells].map((c) => c.textContent.trim())))
const wan = (s) => num(s.replace(' 萬元', '')) * 1e4
// 整區同一種房子、同樣幾房的整層，另外算一次
const market = async (t, k, beds) => (await rents(t)).filter((d) => d[2] === k).flatMap((d) => d[3].filter((s) => s[0] === 0 && s[1] === beds).map((s) => s[2]))

test('/compare：行情是那一區的中位數，改了數字兩邊照著算', async () => {
  const p = await visit('estate', '/compare')
  await titled(p, '自己租，還是交給業者？｜安盈收租')
  assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), HOST.estate + '/compare')
  const l = await market(town('新北市永和區'), 'p', 3)
  const rent = Math.round(mid(l))
  assert.equal(await text(p, '.near .big'), `${int(rent)} 元一個月`)
  assert.ok((await text(p, '.near .told')).includes(`${l.length} 份租約`))
  assert.equal(await p.locator('.strip circle').count(), l.length)
  assert.equal(await p.locator('#f-offer').inputValue(), int(offered(rent)))
  await fill(p, { rent: '28,000', offer: 22400, empty: 1, hold: 18000, fix: 16000, fix2: 8000 })
  assert.deepEqual(await cells(p), [
    ['收到的租金', '308,000', '268,800'],
    ['所得稅', '−21,067', '−11,445'],
    ['房屋稅、地價稅', '−18,000', '−18,000'],
    ['修繕', '−16,000', '−8,000'],
    ['一年實拿（元）', '252,933', '231,355']
  ])
  assert.deepEqual((await p.locator('.bar-of b').allInnerTexts()).map(wan), [253000, 231000])
  assert.match(await text(p, '.ruler .need'), /^一年空 1\.8 個月，兩邊一樣多$/)
  assert.match(await text(p, '.reckon'), /新北市：查不到交給業者可以減房屋稅、地價稅的規定/)
  await p.locator('[name=rate][value="40"]').check({ force: true })
  assert.equal((await cells(p))[1][1], '−70,224') // 308,000 × 57% × 40%
  await fill(p, { offer: 30000 })
  assert.match(await text(p, '.reckon'), /一個月都沒空，交給業者拿到的還是比較多/)
  // 清空、亂填：不算，說要填哪一格
  for (const bad of ['', 'abc', '-5']) {
    await fill(p, { offer: bad })
    assert.match(await text(p, '.reckon'), /填上「業者開的月租」就會算/)
    assert.equal(await p.locator('.reckon table').count(), 0)
  }
  await fill(p, { offer: 22400, empty: 13 })
  assert.match(await text(p, '.reckon'), /填上「自己租，一年空幾個月」就會算/)
  await done(p)
})

test('/compare：換到台北市，網址跟著變，房屋稅、地價稅減四成；租約太少的寫沒有中位數', async () => {
  const p = await visit('estate', '/compare')
  await p.locator('.which summary').click()
  await p.locator('.which select').first().selectOption('台北市')
  await p.locator('.which select').last().selectOption(town('台北市士林區').s[0])
  await p.locator('.which [name=k][value=e]').check({ force: true })
  await p.locator('.which [name=n][value="2"]').check({ force: true })
  const l = await market(town('台北市士林區'), 'e', 2)
  await p.waitForFunction((s) => document.querySelector('.near .big').textContent.includes(s), int(Math.round(mid(l))))
  assert.equal(new URL(p.url()).search, `?at=${encodeURIComponent('taipei/shilin')}&k=e&n=2`)
  assert.deepEqual((await cells(p))[2].slice(1), ['−18,000', '−10,800'])
  assert.match(await text(p, '.reckon'), /房屋稅、地價稅各減 40%，每屋各最多 1 萬元/)
  await p.reload()
  await p.waitForFunction(() => /士林區/.test(document.querySelector('.which summary').textContent))
  await done(p)
  const q = await visit('estate', '/compare?at=taitung/lanyu&k=h&n=3')
  await q.waitForFunction(() => /蘭嶼鄉的 3 房透天，近一年的租約太少/.test(document.querySelector('.reckon').textContent))
  assert.equal(await q.locator('#f-rent').inputValue(), '')
  assert.match(await text(q, '.reckon'), /填上「自己租的月租」「業者開的月租」就會算/)
  await fill(q, { rent: 8000 })
  assert.equal(await q.locator('#f-offer').inputValue(), '6,400')
  assert.equal((await cells(q)).length, 5)
  await done(q)
})

test('/payback：多久回本、拖到第幾個月還差多少、空幾個月會賠', async () => {
  const p = await visit('lease', '/payback')
  await titled(p, '這間簽下來，多久回本？｜安盈轉租')
  assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'), HOST.lease + '/payback')
  const t = town('新北市永和區')
  assert.equal(await p.locator('#f-pay').inputValue(), int(offered(Math.round(mid(await market(t, 'p', 3))))))
  const room = (await rents(t)).flatMap((d) => d[3].filter((s) => s[0] === 3).map((s) => s[2]))
  assert.equal(await p.locator('#f-each').inputValue(), int(Math.round(mid(room))))
  await fill(p, { pay: 22400, years: 3, fit: 15, rooms: 3, each: 12300, empty: 1, fix: 3000 })
  assert.equal((await text(p, '.part .big')).replace(/\s/g, ''), '20個月回本，3年租約剩13.4萬元')
  assert.match(await text(p, '.ruler .need'), /每間一年空 2\.2 個月以內/)
  const rows = await cells(p)
  assert.deepEqual(rows[1], ['1 個月', '7,881', '20 個月', '13.4'])
  assert.deepEqual(rows.map((r) => r[0]), ['沒有空', '1 個月', '2 個月', '3 個月', '4 個月'])
  assert.equal(rows[3][2], '收不回來')
  const cut = p.locator('.line input')
  assert.match(await text(p, '.reckon'), /第 12 個月收回去，裝修還有 5\.5 萬元沒回來/) // 15 萬 − 7,881 × 12
  await cut.focus()
  for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowRight')
  assert.match(await cut.getAttribute('aria-valuetext'), /^第 24 個月，剩 3\.9 萬元$/)
  assert.match(await text(p, '.reckon'), /第 24 個月收回去，裝修已經回本，剩 3\.9 萬元/)
  await fill(p, { years: 1 })
  assert.match((await text(p, '.part .big')).replace(/\s/g, ''), /^1年租約收不回裝修，還差5\.5萬元$/)
  assert.equal(await cut.getAttribute('max'), '12')
  await fill(p, { pay: 60000 })
  assert.match(await text(p, '.reckon'), /每間都沒空，1 年也收不回裝修/)
  await fill(p, { rooms: 0 })
  assert.match(await text(p, '.reckon'), /填上「分租幾間」就會算/)
  await done(p)
})

test('地圖上選到的地方點得進試算，帶著那裡的位置', async () => {
  const p = await open('/buy-month?at=new-taipei/yonghe')
  await first(p)
  const link = p.locator('.card a.swap')
  assert.match(await link.innerText(), /用這附近的租金\s*自己租，還是交給業者？/)
  await link.click()
  await p.waitForURL(/\/compare\?/)
  const q = new URL(p.url()).searchParams
  assert.ok(q.get('at') === 'new-taipei/yonghe' && q.get('k') in { e: 1, p: 1, h: 1 } && q.get('x') && q.get('z'))
  await p.waitForFunction(() => /永和區/.test(document.querySelector('.which summary').textContent) && !/讀取中/.test(document.querySelector('.near').textContent))
  await done(p)
  const r = await open('rent-month')
  await first(r)
  await set(r, 'tab', 'sum')
  await r.locator('.card a.swap', { hasText: '簽下來，多久回本？' }).click()
  await r.waitForURL(/\/payback\?/)
  const at = new URL(r.url()).searchParams.get('at')
  const t = live.find((t) => t.s[0] === at)
  await r.waitForFunction((n) => document.querySelector('.which summary').textContent.includes(n), t.t)
  await done(r)
})

for (const [site, path] of [
  ['estate', '/compare'],
  ['estate', '/compare?at=taitung/lanyu&k=h&n=3'],
  ['lease', '/payback'],
  ['lease', '/payback?at=taipei/shilin&k=p&n=4&as=g']
])
  test(`${path}：每一種寬度、深淺色都不用橫捲，axe 沒有違規`, async () => {
    for (const o of [
      {},
      { colorScheme: 'dark' },
      PHONE,
      { ...PHONE, colorScheme: 'dark' },
      { ...PHONE, viewport: { width: 320, height: 568 } },
      { ...PHONE, viewport: { width: 750, height: 340 } }
    ]) {
      const p = await visit(site, path, o)
      await p.locator('.which summary').click()
      const width = p.viewportSize().width
      assert.deepEqual(await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]), [width, width], `${width} 寬橫向捲動`)
      assert.doesNotMatch(await text(p, 'body'), /undefined|NaN|Infinity|\{\{/)
      const { violations } = await new AxeBuilder({ page: p }).analyze()
      assert.deepEqual(
        violations.map((v) => `${v.id} ${v.nodes[0].target}`),
        [],
        `${width} ${o.colorScheme ?? ''}`
      )
      await done(p)
    }
  })
