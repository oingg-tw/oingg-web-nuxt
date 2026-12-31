// 條件：拉桿、開關、試算、換做法，符合的地方和筆數另外算一次
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STOPS, WAYS, cost, state } from '../../../app/utils/estate/ways.ts'
import {
  BASE,
  PHONE,
  SAMPLE,
  arrives,
  bare,
  blocks,
  cnt,
  counts,
  dial,
  done,
  first,
  inPhone,
  int,
  leases,
  letting,
  list,
  live,
  num,
  open,
  opt,
  plus,
  ready,
  seen,
  set,
  still,
  tap,
  text,
  titleOf,
  titled,
  told,
  total,
  town,
  unfold
} from './kit.mjs'

const valued = async (p, k) => {
  await unfold(p, k)
  const v = await p.locator('#c-' + k).getAttribute('aria-valuetext')
  await p.keyboard.press('Escape')
  return v
}
const chosen = (p, id) => p.locator(`#t-${id} b`).textContent()

// 大樓、公寓、透天一開始都看得到；「民宿登記」選了有機會，才只留透天、那一區已經有登記的民宿。選別種房子就取消，月租的頁面沒有這一項
test('民宿登記：選了有機會才只留透天，選別種房子就取消', async () => {
  const p = await open('buy-any')
  assert.equal(await chosen(p, 'type'), '不限')
  assert.equal(await chosen(p, 'reg'), '不限')
  await opt(p, 'reg', '1')
  await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent))
  assert.equal(await chosen(p, 'type'), '透天')
  const n = await counts(p, (s, t) => t.b[0] > 0 && s[0] === 'h')
  assert.deepEqual(
    (await seen(p)).filter((l) => l[1]).map((l) => l[0]),
    live.filter((t) => t.b[0] > 0 && n(t)).map((t) => t.c + t.t)
  )
  assert.match(await text(p, '.edit'), /這不是保證/)
  await opt(p, 'type', 'p')
  assert.equal(await chosen(p, 'reg'), '不限')
  assert.equal((await seen(p)).filter((l) => l[1]).length, live.filter(await counts(p, (s) => s[0] === 'p')).length)
  await opt(p, 'reg', '1')
  await set(p, 'mode', 'month')
  assert.equal(await p.locator('#t-reg').count(), 0)
  assert.equal((await seen(p)).filter((l) => l[1]).length, live.filter(await counts(p, (s) => s[0] === 'h')).length)
  await done(p)
  const q = await open('rent-day')
  await opt(q, 'reg', '1')
  {
    const n = new Map(
      (await seen(q)).map(([k, hit, n]) => {
        assert.equal(hit, n > 0, k)
        return [k, n]
      })
    )
    for (const t of SAMPLE)
      assert.equal(
        n.get(t.c + t.t),
        !letting[live.indexOf(t)].s[5]
          ? null
          : !t.b[0]
            ? 0
            : total((await leases(t)).list.filter((g) => g.k === 'h').map((g) => g.s.filter((s) => s[5] === 0).length)),
        t.t + '的透天租約'
      )
  }
  await done(q)
})

// 筆數的檔讀不到要說，再拉一次就好
test('筆數的檔讀不到會說，再拉一次就好', async () => {
  const p = await open('home')
  await p.route('**/sold.bin', (r) => r.abort())
  await dial(p, { total: 1000 })
  await p.waitForFunction(() => /再拉一次/.test(document.querySelector('.sum p').textContent))
  await p.unroute('**/sold.bin')
  await p.waitForTimeout(2100)
  await dial(p, { total: 1100 })
  await p.waitForFunction(() => /符合/.test(document.querySelector('.legend').textContent))
  assert.equal((await seen(p)).filter((l) => l[1]).length, live.filter(await counts(p, (s) => s[1] <= 1100)).length)
  await p.waitForFunction(() => document.querySelectorAll('.hist i').length > 9)
  await p.context().close()
})

// 可能獨棟、管理組織：選區時照每一筆數；宜蘭沒有門牌位置，選可能獨棟是資料不夠，不是 0 筆。沒有成交可以數的二房東沒有這兩格
test('可能獨棟、管理組織：照每一筆數', async () => {
  const p = await open('home')
  const lack = '宜蘭縣羅東鎮'
  for (const v of ['y', 'n']) {
    await opt(p, 'org', v)
    await still(p)
    const n = new Map((await seen(p)).map(([k, , n]) => [k, n]))
    for (const t of SAMPLE)
      assert.equal(
        n.get(t.c + t.t),
        cnt(t, (s) => s[4] === (v === 'y')),
        t.t + '管理組織'
      )
  }
  await p.locator('.wipe').click()
  await opt(p, 'type', 'd')
  await still(p)
  const look = new Map((await seen(p)).map(([k, ...l]) => [k, l]))
  for (const t of SAMPLE)
    assert.equal(look.get(t.c + t.t)[1], t.c + t.t === lack ? null : cnt(t, (s) => s[0] === 'h' && s[5] >= 15), t.t + '可能獨棟')
  assert.equal(look.get(lack)[3], true, '羅東要畫斜線')
  assert.equal(await chosen(p, 'type'), '可能獨棟')
  assert.match(await text(p, '.edit .small'), /15 公尺以上.*不是保證/)
  // 幾房也可以選好幾種；總價、每坪的拉桿低的一格小、高的一格大，拉到頭是不限。放在同一頁一起數
  {
    const q = await open('home')
    const sees = async (is, what) => {
      await still(q)
      const n = new Map((await seen(q)).map(([k, , n]) => [k, n]))
      for (const t of SAMPLE) assert.equal(n.get(t.c + t.t), cnt(t, is), t.t + what)
    }
    const face = (id) =>
      q
        .locator('#t-' + id)
        .innerText()
        .then(bare)
    await tap(q, 'beds')
    await plus(q, '3', 'beds')
    await sees((s) => s[3] === 3, ' 3 房')
    await plus(q, '2', 'beds')
    await sees((s) => [2, 3].includes(s[3]), ' 2、3 房')
    await plus(q, '4', 'beds')
    await sees((s) => s[3] >= 2, ' 2 房以上')
    await plus(q, '2', 'beds')
    await plus(q, '3', 'beds')
    await sees((s) => s[3] >= 4, ' 4 房以上')
    await plus(q, '4', 'beds')
    assert.equal(await q.locator('.wipe:visible').count(), 0)
    for (const v of ['2', '4']) await plus(q, v, 'beds')
    await q.keyboard.press('Escape')
    if (await q.locator('#t-beds').count()) assert.equal(await face('beds'), '幾房2、4房以上')
    for (const v of ['2', '4']) {
      if (!(await q.locator('[name=e-beds]').count())) await tap(q, 'beds')
      await plus(q, v, 'beds')
    }
    // 拉桿有哪幾格照當地的價錢算，換資料會變，所以從畫面上拿：低、中、高各一格
    const some = async (k) => {
      await unfold(q, k)
      return q.evaluate((k) => {
        const l = document.querySelector('#c-' + k).stops
        return [0.15, 0.5, 0.85].map((p) => l[Math.floor(l.length * p)])
      }, k)
    }
    for (const v of await some('total')) {
      await dial(q, { total: v })
      await sees((s) => s[1] <= v, ` 總價 ${v} 萬以下`)
      assert.equal(await face('total'), `總價${v.toLocaleString('en-US')}萬元以下`)
    }
    await dial(q, { total: STOPS.total.at(-1) })
    assert.equal(await q.locator('.wipe:visible').count(), 0)
    for (const v of await some('unit')) {
      await dial(q, { unit: v })
      await sees((s) => s[6] <= v, ` 每坪 ${v} 萬以下`)
    }
    await done(q)
  }
  // 房子可以選好幾種：有一種符合就算。可能獨棟是透天的一部分，兩個只能選一個；全部拿掉就是不限
  const kinds = () => p.locator('[name=e-type]:checked').evaluateAll((l) => l.map((i) => i.value).join(''))
  const sees = async (is, what) => {
    await still(p)
    const n = new Map((await seen(p)).map(([k, , n]) => [k, n]))
    for (const t of SAMPLE) assert.equal(n.get(t.c + t.t), cnt(t, is), t.t + what)
  }
  await plus(p, 'e')
  assert.equal(await kinds(), 'ed')
  assert.match(await text(p, '#t-type'), /^房子\s2 種$/)
  await sees((s) => s[0] === 'e' || (s[0] === 'h' && s[5] >= 15), '電梯大樓和可能獨棟')
  await plus(p, 'h')
  assert.equal(await kinds(), 'eh')
  await sees((s) => s[0] !== 'p', '電梯大樓和透天')
  await plus(p, 'p')
  assert.equal(await kinds(), 'eph')
  await sees(() => true, '三種')
  for (const v of 'eph') await plus(p, v)
  assert.equal(await kinds(), '')
  assert.equal(await p.locator('[name=e-type][value=""]').isChecked(), true)
  assert.equal(await p.locator('.wipe:visible').count(), 0)
  await done(p)
  const q = await open('rent-any')
  await tap(q, 'type')
  assert.equal(await q.locator('.edit [name=e-type][value=d]').count(), 0)
  await done(q)
})

// 2. 試算：等額本息用逐月攤還另外算一次
test('試算：等額本息跟逐月攤還算的一樣', async () => {
  const p = await open('buy-day')
  const fill = async (o) => {
    for (const [k, v] of Object.entries(o)) await p.locator('#f-' + k).fill(String(v))
  }
  await first(p)
  await set(p, 'tab', 'sum')
  await fill({ price: '1,000', down: 30, rate: 2.4, years: 30, fit: 200, rooms: 4, adr: 2500, cost: 500, fix: 10000 })
  let lo = 0
  let hi = 1e6
  for (let k = 0; k < 80; k++) {
    const m = (lo + hi) / 2
    let left = 7e6
    for (let i = 0; i < 360; i++) left = left * 1.002 - m
    if (left > 0) lo = m
    else hi = m
  }
  const nights = Math.ceil((12 * (lo + 10000) + 2e5) / (4 * 2000))
  assert.match(await text(p, '.ans strong'), new RegExp(`住滿 ${nights} 晚`))
  assert.match(await text(p, '.ans .note'), new RegExp(Math.round(lo).toLocaleString('en-US')))
  await fill({ rate: 0 })
  assert.match(await text(p, '.ans .note'), new RegExp(Math.round(7e6 / 360).toLocaleString('en-US')))
  await fill({ adr: 400 })
  assert.match(await text(p, '.ans strong'), /打不平/)
  await fill({ adr: 900 })
  assert.match(await text(p, '.ans strong'), /住滿 346 晚/)
  await fill({ adr: 800 })
  assert.match(await text(p, '.ans strong'), /365 晚都住滿，也打不平/)
  await fill({ adr: '' })
  assert.equal(await text(p, '.ans strong'), '－')
  assert.match(await text(p, '.ans .note'), /每晚收/)
  await fill({ adr: '"><b>x' })
  assert.equal(await text(p, '.ans strong'), '－')
  await fill({ rooms: 0, adr: 2500 })
  assert.match(await text(p, '.ans .note'), /幾間房/)
  {
    const was = await text(p, '.card h2')
    await p.locator('.card .step').nth(1).click()
    assert.notEqual(await text(p, '.card h2'), was)
  }
  assert.equal(await p.locator('#f-price').inputValue(), '1,000')
  await done(p)
})

test('試算：二房東每間收多少才打平', async () => {
  const p = await open('rent-month')
  await first(p)
  await set(p, 'tab', 'sum')
  for (const [k, v] of Object.entries({ pay: 30000, years2: 2, fit: 24, rooms: 4, let: 10, fix: 2000 })) await p.locator('#f-' + k).fill(String(v))
  assert.match(await text(p, '.ans strong'), /每間收到 12,600 元才打平/)
  await done(p)
}) // （30,000＋2,000）×12＋24 萬÷2 年，除以 4 間 10 個月

// 3. 換做法：選到的地方不變、網址與標題跟著、上一次的條件留著；重新整理還在同一頁
test('換做法：選到的地方、上一次的條件都留著，重新整理還在同一頁', async () => {
  const p = await open('buy-day')
  await set(p, 'own', 'rent')
  await arrives(p, '/rent-day')
  await titled(p, titleOf('rent-day'))
  await set(p, 'mode', 'month')
  await arrives(p, '/rent-month')
  assert.equal((await text(p, '.rule')).replace(/\n/g, ''), WAYS['rent-month'].rule)
  await dial(p, { times: 1.5 })
  assert.ok((await p.locator('.drop').isVisible()) && (await p.locator('.wipe').isVisible()), '調條件的時候也清得掉')
  assert.match(await valued(p, 'times'), /1\.5 倍以上/)
  await set(p, 'own', 'buy')
  assert.equal(await p.locator('.tile.on').count(), 0)
  await set(p, 'own', 'rent')
  assert.equal(await p.locator('.drop').isVisible(), false)
  assert.match(await valued(p, 'times'), /1\.5 倍以上/)
  // 只用鍵盤：打開一個條件、拉、關起來
  {
    const before = await text(p, '.head h2')
    await p.locator('#t-rent').press('Enter')
    assert.equal(await p.evaluate(() => document.activeElement.id), 'c-rent')
    assert.equal(await text(p, '.head h2'), before, '只是點開不能改結果')
    for (let i = 0; i < 62; i++) await p.keyboard.press('ArrowLeft') /* 80,000 → 18,000 元 */
    await p.waitForTimeout(60)
    await still(p)
    assert.notEqual(await chosen(p, 'rent'), '不限')
    assert.match(await told(p), /份/, '有幾份租約符合')
    await p.keyboard.press('Escape')
    assert.equal(await p.locator('.drop').isVisible(), false)
    assert.equal(await p.evaluate(() => document.activeElement.id), 't-rent')
  }
  // 細節蓋在清單上，關掉回到原來那一列；換做法，分頁還停在算一算
  await first(p)
  assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H2')
  assert.equal(await p.evaluate(() => document.querySelector('.panel').inert), true)
  assert.deepEqual(await p.locator('.card [name=tab]').evaluateAll((l) => l.map((e) => e.value)), ['area', 'sum'])
  await set(p, 'tab', 'sum')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.card').isVisible(), false)
  assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('.hits tbody button')), true)
  await p.locator('[name=own]:checked').focus()
  await p.keyboard.press('ArrowLeft')
  await arrives(p, '/buy-month')
  await set(p, 'own', 'rent')
  await first(p)
  assert.ok(await p.locator('.card [name=tab][value=sum]').isChecked())
  await p.locator('.card .x').click()
  // 清單照欄名排：按一下、再按反過來、第三下回到平常的
  {
    const names = () => p.locator('.hits tbody th').allInnerTexts()
    const was = await names()
    const at = []
    const th = p.locator('.hits thead th').nth(2)
    for (let i = 0; i < 2; i++) {
      await th.locator('button').click()
      const way = await th.getAttribute('aria-sort')
      const l = (await p.locator('.hits tbody tr td:nth-child(3)').allInnerTexts()).map(num).filter(Number.isFinite)
      at.push(way)
      assert.ok(l.length > 9 && l.every((v, i) => !i || (way === 'ascending' ? v >= l[i - 1] : v <= l[i - 1])), way + '：' + l)
    }
    assert.deepEqual(at.sort(), ['ascending', 'descending'])
    await th.locator('button').click()
    assert.deepEqual(await names(), was)
  }
  const mine = await text(p, '.tiles')
  await p.reload()
  await ready(p)
  assert.equal(await p.locator('[name=own]:checked').getAttribute('value'), 'rent')
  assert.equal(await p.locator('[name=mode]:checked').getAttribute('value'), 'month')
  assert.equal(await text(p, '.tiles'), mine)
  // 自己選的條件：回到首頁再換回來都還在；清掉就全部回到不限
  await p.locator('.bar > a').click()
  await p.locator('.gates a').first().click()
  await ready(p)
  await arrives(p, '/buy')
  await set(p, 'own', 'rent')
  await set(p, 'mode', 'month')
  assert.equal(await text(p, '.tiles'), mine)
  await p.locator('.wipe').click()
  assert.equal(await p.locator('.tile.on').count(), 0)
  assert.equal(await p.locator('.wipe:visible').count(), 0)
  assert.match(await text(p, '.head h2'), /^368 區$/)
  await done(p)
})

// 自己住：房子換成透天，條件的說法跟著換；資料不夠的畫斜線，點下去寫原因
test('自己住換成透天：說法跟著換，資料不夠的畫斜線、寫原因', async () => {
  const p = await open('home')
  await opt(p, 'type', 'h')
  assert.equal(await p.evaluate(() => document.activeElement.name + document.activeElement.value), 'e-typeh')
  await dial(p, { years: 20 })
  assert.deepEqual(await p.locator('#c-years').evaluate((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-valuetext')]), [
    '買一間要幾年所得',
    '20 年以內'
  ])
  const drawn = (await seen(p)).filter((l) => l[4]).map((l) => l[0])
  assert.ok(drawn.length > 0)
  assert.equal(num((await text(p, '.note')).match(/\d+/)[0]), drawn.length)
  assert.match(await text(p, '.legend'), /資料不夠/)
  for (const k of [drawn[0], drawn.at(-1)]) {
    await p.evaluate(
      (k) => [...document.querySelectorAll('.t')].find((e) => e.t.c + e.t.t === k).dispatchEvent(new MouseEvent('click', { bubbles: true })),
      k
    )
    assert.match(await text(p, '.card .say'), /^地圖上畫斜線：.{6,}。$/)
  }
  await done(p)
})

// 坪數看權狀還是室內：選區、走進一區、清單、細節都照選的那一種，換一種時拉好的數字留著，清掉會回到權狀；租約只有一種
test('坪數看權狀還是室內：選區的筆數', async () => {
  const p = await open('home')
  const all = async (i, name) => {
    await still(p)
    await p.waitForTimeout(200)
    const n = new Map((await seen(p)).map(([k, , n]) => [k, n]))
    for (const t of SAMPLE)
      assert.equal(
        n.get(t.c + t.t),
        cnt(t, (s) => s[i] >= 25),
        t.t + name
      )
  }
  await dial(p, { size: 25 })
  await all(7, '權狀')
  await opt(p, 'inner', '1')
  await all(8, '室內')
  assert.equal(await p.locator('#c-size').inputValue(), '25')
  await p.keyboard.press('Escape')
  assert.match(await p.locator('#t-size').innerText(), /室內坪數\s*25 坪以上/)
  await p.locator('.wipe').click()
  await unfold(p, 'size')
  assert.ok(await p.locator('[name=e-inner][value=""]').isChecked())
  assert.equal(await p.locator('#c-size').inputValue(), '8')
  await done(p)
})

for (const [name, o] of [
  ['新北市板橋區', {}],
  ['台北市大安區', PHONE],
  ['台東縣台東市', { ...PHONE, viewport: { width: 320, height: 568 } }]
])
  test(`坪數看權狀還是室內：${name}的清單和細節`, async () => {
    const t = town(name)
    const d = await blocks(t)
    const p = await open('/' + t.s[0], o)
    const now = async () => {
      await p.waitForTimeout(480)
      return num((await p.locator('.app [role=status]').textContent()).match(/([\d,]+) 筆/)[1])
    }
    const big = (i) => total(d.list.map((g) => g.s.filter((s) => s[i] >= 25).length))
    const mid = (g) => {
      const l = g.s.filter((s) => s[8] >= 25)
      const k = l.filter((s) => s.length > 10)
      const a = (k.length ? k : l).sort((a, b) => a[8] - b[8])
      return a[(a.length - 1) >> 1]
    }
    await dial(p, { size: 25 })
    assert.equal(await now(), big(2), name + '權狀')
    await opt(p, 'inner', '1')
    assert.equal(await now(), big(8), name + '室內')
    assert.ok(big(8) > 0 && big(8) < big(2))
    if (o.viewport) {
      assert.ok((await inPhone(p)) >= 0.65, `${name} 地圖只有 ${await inPhone(p)}`)
      await list(p)
    }
    assert.match(await p.locator('.hits thead th').last().innerText(), /室內\s*（坪）/)
    const same = Map.groupBy(d.list, (g) => g.nm ?? g.a)
    const rows = (
      await p.locator('.hits tbody tr').evaluateAll((l) => l.map((r) => [r.querySelector('button').firstChild.textContent, +r.cells[3].textContent]))
    ).filter(([n]) => same.get(n)?.length === 1)
    assert.ok(rows.length > 20)
    for (const [n, v] of rows) assert.equal(v, mid(same.get(n)[0])[8], name + n)
    const g = same.get(rows[0][0])[0]
    await p.locator('.hits tbody button', { hasText: rows[0][0] }).first().click()
    await p.waitForTimeout(700)
    if (o.viewport) {
      await p.locator('.more-of').first().click()
      await p.waitForTimeout(400)
    }
    const s = mid(g)
    const said = await text(p, '.pane')
    assert.match(said, new RegExp(`權狀坪數\\s*${s[2].toFixed(1)} 坪[\\s\\S]*室內坪數\\s*${s[8].toFixed(1)} 坪`))
    const parts = await p.locator('.shares b').allTextContents()
    if (s.length > 10) {
      assert.equal(total(parts.map(parseFloat)), 100)
      assert.match(said, new RegExp(`公設比\\s*${s[10]}%`))
    } else assert.equal(parts.length, 0)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + '橫向捲動')
    await done(p)
  })

test('租約只有一種坪數', async () => {
  const p = await open('/rent-month?at=taipei/shilin')
  await dial(p, { size: 10 })
  assert.equal(await p.locator('[name=e-inner]').count(), 0, '租約沒有室內坪數')
  await p.keyboard.press('Escape')
  assert.match(await p.locator('#t-size').innerText(), /^坪數/)
  await done(p)
})

// 有月租、樓上的租約卻不到 10 份的沒有每坪租金：房價和租金占房價要當作資料不夠，不能拿 0 去除
test('樓上的租約不到 10 份：房價和租金占房價當作資料不夠', async () => {
  let lack = 0
  for (const type of ['', 'e', 'p', 'h', 'ep']) {
    state.block.type = type
    for (const t of live) {
      const c = cost(t)
      const y = WAYS['buy-month'].conds.yield.get(t)
      assert.ok(c === null || (Number.isFinite(c) && c > 0), `${t.c}${t.t} ${type} 的房價 ${c}`)
      assert.ok(!y || (c && Number.isFinite(y) && y < 20), `${t.c}${t.t} ${type} 的租金占房價 ${y}`)
      if (type === 'p' && t.p[5] && !t.p[4]) {
        lack++
        assert.equal(c, null)
      }
    }
  }
  state.block.type = ''
  assert.ok(lack > 0)
  console.log('沒有每坪租金的公寓', lack, '區，都當作資料不夠')
})

// 附近的拉桿從最左邊的不限往右拉，越右走得越遠；打開就從預設值開始篩：捷運 20 分鐘，宮廟、加油站 3 分鐘外，其他 10 分鐘
for (const [url, o] of [
  ['/new-taipei/banqiao', {}],
  ['/new-taipei/banqiao', PHONE],
  ['/rent?at=new-taipei/banqiao', PHONE],
  ['/buy?at=new-taipei/banqiao', {}]
])
  test(`${url} 的附近：從不限往右拉，打開從預設值開始`, async () => {
    const p = await open(url, o)
    const before = await told(p)
    await unfold(p, 'mrt')
    await p.waitForTimeout(300)
    const c = p.locator('#c-mrt')
    assert.deepEqual(await c.evaluate((e) => [e.min, e.max, e.value, e.getAttribute('aria-valuetext')]), ['0', '30', '20', '走路 20 分鐘內'])
    const first = await told(p)
    assert.notEqual(first, before)
    let last = 0
    for (const m of [3, 10, 20, 30]) {
      await dial(p, { mrt: m })
      const n = num((await told(p)).match(/[\d,]+/)[0])
      assert.ok(n > last, `${url} ${m} 分鐘 ${n}`)
      last = n
      if (m === 20) assert.equal(await told(p), first)
      assert.equal(await c.getAttribute('aria-valuetext'), `走路 ${m} 分鐘內`)
    }
    await dial(p, { mrt: 0 })
    assert.equal(await told(p), before, '拉回最左邊就是不限')
    for (const [k, v] of [
      ['el', 10],
      ['indu', 5],
      ['tomb', 6],
      ['gas', 3],
      ['shrine', 3]
    ]) {
      await unfold(p, k)
      await p.waitForTimeout(300)
      assert.equal(await p.locator('#c-' + k).inputValue(), String(v), k)
      await dial(p, { [k]: 0 })
    }
    assert.equal(await told(p), before)
    await done(p)
  })

// 總價、每坪的拉桿照當地的成交：從最便宜的 2% 到九成五，再貴的在最後一格。放大到一個縣市就照那個縣市；帶著拉好的數字換一區，數字不變
test('總價、每坪的拉桿照當地的成交，換一區數字不變', async () => {
  const cost = async (t) => (await blocks(t)).list.flatMap((g) => g.s)
  const slice = (l, k, i) => {
    const a = l
      .map((s) => s[i])
      .filter(Boolean)
      .sort((x, y) => x - y)
    return [a[Math.floor((a.length - 1) * 0.02)], a[Math.floor((a.length - 1) * 0.95)]]
  }
  for (const [name, o] of [
    ['台北市大安區', PHONE],
    ['屏東縣屏東市', PHONE],
    ['台北市萬華區', PHONE]
  ]) {
    const t = town(name)
    const l = await cost(t)
    const p = await open('/' + t.s[0], o)
    for (const [k, i] of [
      ['total', 4],
      ['unit', 5]
    ]) {
      await p.locator('#t-' + k).click()
      const s = await p.locator('#c-' + k).evaluate((e) => e.stops)
      const [lo, hi] = slice(l, k, i)
      const top = +(await p.locator('.ends span').last().innerText()).replace(/[^\d.]/g, '')
      assert.ok(s[0] <= Math.max(lo, STOPS[k][0]) && (s[1] > lo || s[0] === STOPS[k][0]), `${name} ${k} 從 ${s[0]}，2% 是 ${lo}`)
      assert.ok(top >= Math.min(hi, STOPS[k].at(-1)) && s.at(-2) < Math.max(hi, top), `${name} ${k} 到 ${top}，九成五是 ${hi}`)
      assert.equal(s.at(-1), STOPS[k].at(-1))
      assert.ok(s.length > 15 && s.length < 60, `${name} ${k} 有 ${s.length} 格`)
      assert.equal(await text(p, '.ends span:first-child'), `${int(s[0])} 萬`)
    }
    await done(p)
  }
  const p = await open('/' + town('台北市大安區').s[0])
  await dial(p, { unit: 120 })
  await p.keyboard.press('Escape')
  assert.match(await chosen(p, 'unit'), /120 萬元以下/)
  await p.goto(BASE + '/' + town('屏東縣屏東市').s[0])
  await ready(p)
  assert.match(await chosen(p, 'unit'), /120 萬元以下/)
  await unfold(p, 'unit')
  assert.deepEqual(await p.locator('#c-unit').evaluate((e) => [e.stops[e.value], e.max - e.value]), [120, 1], '換了一區，拉好的數字還在它的位置')
  await dial(p, { unit: 20 })
  const d = await blocks(town('屏東縣屏東市'))
  assert.equal(num((await told(p)).match(/[\d,]+/)[0]), d.list.filter((g) => g.s.some((s) => s[5] && s[5] <= 20)).length)
  await done(p)
})
