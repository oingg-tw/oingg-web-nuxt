// 租金地圖：二房東走進一區看到的門牌、租約份數、圈圈的月租
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PHONE,
  blocks,
  dial,
  done,
  first,
  inPhone,
  int,
  isle,
  leases,
  letting,
  list,
  mid,
  num,
  on,
  open,
  opt,
  plus,
  ready,
  set,
  text,
  told,
  total,
  town
} from './kit.mjs'

// 二房東走進一區是租金地圖：不分區，畫面上看得到的門牌都算。另外算：量出畫面是哪一塊，每一區的租約檔一份一份數（樓層有電梯、沒電梯各選各的，一起算；一層 3 戶以上的可以拿掉）
const windowOf = (p) =>
  p.evaluate(() => {
    const m = document.querySelector('.map').getBoundingClientRect()
    const l = document.querySelector('.tune').getBoundingClientRect()
    const [x, y, w] = document.querySelector('.land').getAttribute('viewBox').split(' ').map(Number)
    const k = w / m.width
    const h = innerWidth < 768 && l.width ? l.top - m.top : m.height
    return [x, y, x + w, y + h * k, k]
  })
const doorsIn = async ([x, y, r, b]) => {
  const out = []
  for (const t of letting)
    if (!isle(t) && t.s[5])
      if (t.x[0] > x - 400 && t.x[0] < r + 400 && t.x[1] > y - 400 && t.x[1] < b + 400) /* 中心點離畫面 40 公里內的才讀 */ {
        const f = files.get(t) ?? files.set(t, (await leases(t)).list).get(t)
        out.push(...f.filter((g) => g.x > x && g.x < r && g.z > y && g.z < b).map((g) => ({ ...g, t: t.t })))
      }
  return out
}
const files = new Map()
const pickL = (l, { kind = 0, rent = Infinity, lift = 20, stairs = 6, crowd, type, beds, org } = {}) =>
  l
    .filter((g) => (!type || type.includes(g.k)) && !(crowd && g.c) && (org === undefined || g.org === org))
    .map((g) => ({
      ...g,
      s: g.s.filter((s) => {
        const [cap, most] = g.k === 'e' ? [lift, 20] : [stairs, 6]
        const low = typeof s[1] === 'number' ? s[1] : s[1].startsWith('地下') ? 0 : 99
        return (
          s[5] === kind && s[4] <= rent && (cap === most || (cap > 0 && (g.k === 'h' || low <= cap))) && (!beds || beds.includes(Math.min(4, s[3])))
        )
      })
    }))
    .filter((g) => g.s.length)
const sheets = (l) => total(l.map((g) => g.s.length))
const fair = (l) => {
  const n = sheets(l)
  return n < 10 || l.some((g) => g.s.length * 3 >= n) ? null : Math.round(mid(l.flatMap((g) => g.s.map((s) => s[4]))))
} // 不到 10 份、或同一個門牌占三分之一以上，不寫

for (const size of [null, PHONE])
  test(`${size ? '手機' : '電腦'}：看得到的門牌、份數、圈圈和清單都跟租約檔一樣`, async () => {
    const t = town('台北市士林區')
    const p = await open(`/rent-month?at=${t.s[0]}`, size ?? {})
    const now = async () => {
      await p.waitForTimeout(600)
      return num((await p.locator('.app [role=status]').textContent()).match(/([\d,]+) 份租約/)[1])
    }
    await p.waitForLoadState('networkidle')
    const box = await windowOf(p)
    const all = await doorsIn(box)
    const want = (o) => sheets(pickL(all, o))
    const pull = async (k, v) => {
      if (!size) return dial(p, { [k]: v })
      if (['lift', 'stairs'].includes(k)) {
        if (!(await p.locator('.out').count())) await p.locator('#t-floors').click()
      } else if (await p.locator('.out').count()) await p.locator('.out').click()
      const b = p.locator('#t-' + k)
      if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
      await p.locator('.edit input[type=range]').evaluate((i, v) => {
        i.value = v
        i.dispatchEvent(new Event('input', { bubbles: true }))
      }, v)
    }
    assert.equal(await text(p, 'h1').catch(() => p.locator('h1').textContent()), '士林區附近，月租多少？')
    assert.equal(await now(), want(), '畫面上每一區的租約都算到')
    assert.ok(new Set(all.map((g) => g.t)).size > 2, '隔壁區也要在')
    assert.equal(await p.locator('#t-total, #t-unit, #t-span').count(), 0, '二房東不比房價')
    assert.ok(!(await p.locator('.fetch').count()), '租金地圖沒有下載整個城市')
    await pull('stairs', 4)
    assert.equal(await now(), want({ stairs: 4 }), '有電梯，或沒電梯 4 樓以下')
    await pull('lift', 10)
    assert.equal(await now(), want({ lift: 10, stairs: 4 }))
    await pull('stairs', 0)
    assert.equal(await now(), want({ lift: 10, stairs: 0 }))
    await pull('lift', 0)
    assert.equal(await now(), 0)
    await pull('lift', 20)
    if (size) {
      assert.equal(await text(p, '.say b'), '不限')
      assert.deepEqual(await p.locator('.ends span').allTextContents(), ['不要', '不限'])
      assert.ok((await inPhone(p)) >= 0.65)
      await p.locator('.out').click()
    }
    await pull('stairs', 4)
    assert.match(
      await p
        .locator('#t-floors')
        .textContent()
        .catch(() => ''),
      size ? /^$|沒電梯/ : /樓層\s*沒電梯/
    )
    if (size) await p.locator('.out').click()
    await opt(p, 'crowd', '1')
    assert.equal(await now(), want({ stairs: 4, crowd: true }), '排除 3 戶以上')
    assert.ok(want({ stairs: 4, crowd: true }) < want({ stairs: 4 }))
    await opt(p, 'crowd', '')
    await pull('stairs', 6)
    if (size) await p.locator('.out').click()
    await pull('rent', 25000)
    assert.equal(await now(), want({ rent: 25000 }), '月租')
    await opt(p, 'kind', '2')
    assert.equal(await now(), want({ kind: 2 }), '整層換成分租，月租回到不限')
    await pull('rent', 9000)
    await opt(p, 'kind', '3')
    assert.equal(await now(), want({ kind: 3, rent: 9000 }), '分租之間換，月租留著')
    assert.equal(await p.locator('#t-beds').count(), 0, '分租的寫的是整戶有幾房，不能選')
    await opt(p, 'kind', '0')
    assert.equal(await now(), want())
    if (size) {
      assert.doesNotMatch(await p.evaluate(() => [...document.querySelectorAll('.map, .tune')].map((e) => e.innerText).join('')), /。/)
      await p.locator('#t-kind').click()
      await p.waitForTimeout(300)
      await list(p)
      await p.waitForTimeout(400)
      assert.equal(num((await told(p)).match(/[\d,]+/)[0]), want(), '打開清單，份數不能變')
    }
    // 拉遠的清單一列是一區，月租跟圈圈同一個規則；點一列飛過去，換成一個門牌一列
    const rowsOf = () =>
      p
        .locator('.hits tbody tr')
        .evaluateAll((l) => l.map((r) => [r.querySelector('button').firstChild.textContent, ...[...r.cells].slice(1).map((c) => c.textContent)]))
    const by = Map.groupBy(pickL(all), (g) => g.t)
    const seenRows = await rowsOf()
    assert.equal(seenRows.length, by.size)
    for (const [name, rent, , n] of seenRows) {
      const l = by.get(name)
      const m = fair(l)
      assert.equal(num(n), sheets(l), name)
      assert.equal(rent, m === null ? '－' : int(m), name + '的月租')
    }
    await p.locator('.hits tbody button', { hasText: '士林區' }).first().click()
    await p.waitForTimeout(1200)
    await p.waitForLoadState('networkidle')
    if (size && !(await p.locator('.body.pulled').count())) await list(p)
    await p.waitForTimeout(500)
    const close = await rowsOf()
    assert.ok(close.length > 5 && close.every((r) => !r[0].endsWith('區')), '近了一列是一個門牌')
    {
      const near = pickL((await leases(t)).list)
      const g = near.find((g) => (g.nm ?? g.a) === close[0][0] && sheets([g]) === num(close[0][3]))
      if (g) assert.equal(close[0][1], int(Math.round(mid(g.s.map((s) => s[4])))))
    }
    await first(p)
    await p.waitForTimeout(900)
    const who = await text(p, size ? '.spot h2' : '.card h2')
    if (size) {
      await p.reload()
      await ready(p)
      await p.waitForTimeout(1800)
      assert.equal(await text(p, '.spot h2'), who)
      assert.doesNotMatch(await text(p, '.spot'), /不符合/, '重新整理，選著的還在清單裡')
      await p.locator('.more-of:not(.into)').click()
      await p.waitForTimeout(300)
    }
    assert.match(await text(p, '.pane'), /份整層租約[\s\S]*月租不含車位/)
    assert.doesNotMatch(await text(p, '.card'), /NaN|undefined|null|一層一戶/)
    if (!size) {
      await p
        .locator('.card .x')
        .click()
        .catch(() => {})
      await p.goto(`${on.rent}/rent-month?at=${t.s[0]}`)
      await ready(p)
      await set(p, 'own', 'buy')
      await p.waitForFunction(() => document.querySelector('#t-total'))
      await p.waitForTimeout(600)
      const d = await blocks(t, 'rent')
      const said = async () => (await p.locator('.app [role=status]').textContent()).match(/[\d,]+(?= 個社區|\s?筆)/g).map(num)
      const sales = (is) => {
        const l = d.list.filter(is)
        return [l.length, total(l.map((g) => g.s.length))]
      }
      assert.deepEqual(
        await said(),
        sales(() => true),
        '換成自己買，看的是成交'
      )
      assert.equal(await p.locator('#t-floors, #t-crowd, #t-kind, #t-rent').count(), 0)
      await opt(p, 'type', 'd')
      await p.waitForTimeout(500)
      assert.deepEqual(
        await said(),
        sales((g) => g.gap >= 15)
      )
      await opt(p, 'type', 'e')
      await plus(p, 'p')
      await p.waitForTimeout(500)
      assert.deepEqual(
        await said(),
        sales((g) => 'ep'.includes(g.k)),
        '電梯大樓和公寓'
      )
      await opt(p, 'type', '')
    }
    await done(p)
  })
