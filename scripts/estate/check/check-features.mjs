// 功能有沒有不見：每一頁、電腦和手機、四種遠近（全台、一個縣市、一區、街道）都要是同一排按鈕，每一組裡面一個都不能少，按了要有作用。
// 使用者 2026-12-30：「為什麼功能倒退了? 我的設施呢?」「請撰寫測試避免功能倒退」。下面的清單就是約定：要拿掉或改名一個功能，得先改這裡，也就是先問過他。
// 用法：node scripts/sites/export.mjs && node scripts/estate/check/check-features.mjs；發布前先跑，發布後再用 LIVE=1 跑一次看真的那兩份
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { serve } from '../../sites/serve.mjs'

const LIVE = !!process.env.LIVE
const on = {}
for (const site of ['home', 'estate', 'lease']) on[site] = LIVE ? `https://${site}.oingg.com` : await serve(site)
/* ---------- 約定：哪一頁有哪些按鈕 ---------- */
const NEAR = ['捷運', '火車站', '高鐵站', '國道塞車', '都更案', '醫院', '國小', '國中', '高中', '日照中心', '安養護理', '停車場', '車位價格']
const FAR = ['工業區', '殯葬設施', '宮廟', '加油站', '變電所', '高壓電塔', '垃圾處理場', '污染場址', '瓦斯分裝場', '污水處理廠']
const RISK = ['淹水模擬', '淹水紀錄', '斷層', '山崩', '地層下陷', '海砂屋']
const SALE = { 房子: 0, 總價: 0, 屋齡: 0, 幾房: 0, 坪數: 0, 每坪: 0, 分區: 0, 管理組織: 0 }
const LEASE = { 租什麼: 0, 月租: 0, 房子: 0, 樓層: ['有電梯', '沒電梯'], 一層幾戶: 0, 屋齡: 0, 幾房: 0, 坪數: 0, 分區: 0, 管理組織: 0 }
const INN = ['一間房年收', '民宿', '住滿', '每晚']
const SPLIT = ['租幾房來', '分租成', '收的是付的', '付給房東', '一間套房']
const around = (word, ...more) => ({ 附近: [word, ...more, ...NEAR], 嫌惡設施: [word, ...FAR], 災害: [word, ...RISK] })
const SEEN = '外國客景點'
const STAY = '登記的民宿'
const ASK = { 民宿登記: 0 }
const WAYS = { 怎麼租: 0 }
const PAGES = {
  home: [['/', { ...around('房價'), ...SALE, 住的人: ['幾年所得', '五年人口', '0～14 歲', '30～39 歲', '65 歲以上', '所得中位數'] }]],
  estate: [
    ['/buy', { ...around('房價', SEEN, STAY), ...ASK, ...SALE, 月租: ['租金占房價', '整間月租', '租約'], 民宿: INN }],
    ['/buy-day', { ...around('房價', SEEN, STAY), ...ASK, ...SALE, 民宿: INN }],
    ['/buy-month', { ...around('房價', SEEN), ...SALE, 月租: ['租金占房價', '整間月租', '租約'] }]
  ],
  lease: [
    ['/rent', { ...around('租金', SEEN, STAY), ...ASK, ...LEASE, 分租: SPLIT, 民宿: INN }],
    ['/rent-day', { ...around('租金', SEEN, STAY), ...ASK, ...LEASE, 民宿: INN }],
    ['/rent-month', { ...around('租金', SEEN), ...LEASE, 分租: SPLIT }]
  ]
}
// 外國客景點可以換哪一種旅客看：手機是一排左右滑的，電腦是選單
const GUEST = [
  '全部',
  '有住民宿',
  '日本',
  '港澳',
  '韓國',
  '美國',
  '中國大陸',
  '菲律賓',
  '越南',
  '泰國',
  '馬來西亞',
  '新加坡',
  '其他地區',
  '印尼',
  '德英法',
  '歐洲其他地區',
  '紐澳',
  '印度'
]
const TOWN = '北屯區'
const SIZES = { 電腦: { width: 1440, height: 900 }, 手機: { width: 390, height: 844 } }
const ZOOMS = ['全台', '一個縣市', '一區', '街道']

const browser = await chromium.launch()
const slip = (() => {
  let t = Promise.resolve()
  return () => (t = t.then(() => new Promise((r) => setTimeout(r, LIVE ? 700 + Math.random() * 800 : 0))))
})() // 看真的那兩份時，一頁一頁隔開
async function open(site, path, size, more = {}) {
  await slip()
  const small = size === '手機'
  const c = await browser.newContext({ viewport: SIZES[size], isMobile: small, hasTouch: small, reducedMotion: 'reduce', ...more })
  const p = await c.newPage()
  p.on('pageerror', (e) => {
    throw e
  })
  p.lost = []
  p.on('response', (r) => {
    if (r.status() > 399) p.lost.push(`${r.status()} ${r.url()}`)
  })
  await p.goto(on[site] + path)
  await settled(p)
  return p
}
// 讀好了、停下來了
const settled = async (p) => {
  await p.waitForTimeout(120)
  await p.waitForFunction(
    () =>
      document.querySelectorAll('.t').length > 300 &&
      /\d|週邊/.test(document.querySelector('.sum p').textContent) &&
      !document.querySelector('.app').classList.contains('arriving') &&
      !document.querySelector('.map').classList.contains('busy'),
    null,
    { timeout: 20000 }
  )
  await p.waitForTimeout(250)
}
// 對著北屯用滾輪放大，到那一種遠近為止
async function zoom(p, to) {
  for (let i = 0; i < 60; i++) {
    const at = await p.evaluate((name) => {
      const e = [...document.querySelectorAll('.t')].find((e) => e.t.t === name).getBoundingClientRect()
      const m = document.querySelector('.land').getBoundingClientRect()
      const v = document.querySelector('.land').getAttribute('viewBox').split(' ')
      return {
        x: Math.min(m.right - 20, Math.max(m.left + 20, e.x + e.width / 2)),
        y: Math.min(m.top + m.height * 0.7, Math.max(m.top + 90, e.y + e.height / 2)),
        k: v[2] / m.width,
        near: !!document.querySelector('.names g.near'),
        inside: document.querySelector('.map').classList.contains('in')
      }
    }, TOWN)
    if (to === '全台' || (to === '一個縣市' && at.near) || (to === '一區' && at.inside) || (to === '街道' && at.k < 0.06)) return settled(p)
    await p.mouse.move(at.x, at.y)
    await p.mouse.wheel(0, -200)
    await p.waitForTimeout(90)
  }
  throw new Error(`放大不到${to}`)
}
const texts = (l) =>
  l.evaluateAll((l) =>
    l.map((e) => {
      const c = e.cloneNode(true)
      for (const i of c.querySelectorAll('.glyph, small')) i.remove()
      return c.querySelector('span').textContent.trim()
    })
  )
// 現在這一排，連同每一組、「更多」裡面的：{ 名字: 0 或裡面有哪些 }
async function row(p, small) {
  const got = {}
  const whole = async (at) => assert.doesNotMatch(await p.locator('body').innerText(), /undefined|NaN|\[object|Infinity/, `${p.url()} 打開${at}`)
  const inside = async () => texts(small ? p.locator('.tiles > .tile:not(.out)') : p.locator('.drop .lay > :first-child'))
  for (const id of await p.locator('.tiles > .tile:not(.out)').evaluateAll((l) => l.map((e) => e.id))) {
    const b = p.locator('#' + id)
    const [name] = await texts(b)
    const group = /^t-(near|far|risk|people|let|sub|stay|floors|more)$/.test(id)
    if (!group) {
      got[name] = 0
      await b.click()
      await whole(name)
      continue
    }
    await b.click()
    await p.waitForTimeout(40)
    const l = await inside()
    await whole(name)
    if (id === 't-more') for (const n of l) got[n] = 0
    else got[name] = l
    if (small) await p.click('.tiles .out')
    else await p.keyboard.press('Escape')
    await p.waitForTimeout(40)
  }
  return got
}
const same = (got, want, where) => {
  const flat = (o) =>
    Object.entries(o)
      .flatMap(([k, l]) => (l ? l.map((x) => `${k}／${x}`).concat(k) : k))
      .sort()
  const [a, b] = [flat(got), flat(want)]
  const lost = b.filter((x) => !a.includes(x))
  const extra = a.filter((x) => !b.includes(x))
  assert.ok(
    !lost.length && !extra.length,
    `${where}${lost.length ? ` 少了：${lost.join('、')}` : ''}${extra.length ? ` 多了：${extra.join('、')}` : ''}`
  )
}
async function guests(p, small) {
  const at = small ? '#t-seen' : '#a-seen'
  await p.click('#t-near')
  await p.click(at)
  await p.locator(small ? '.guests' : '#guest').waitFor()
  assert.ok(await p.locator('#c-seen').isVisible(), '沒有走路幾分鐘的拉桿')
  const l = small
    ? await p.locator('.guests label').allInnerTexts()
    : (await p.locator('#guest option').allInnerTexts()).map((s) => s.replace(/（.*/, ''))
  await p.click(at)
  if (small) await p.click('.tiles .out')
  else await p.keyboard.press('Escape')
  await p.waitForTimeout(40)
  return l.map((s) => s.trim())
}
let checked = 0
await Promise.all(
  Object.keys(SIZES).map(async (size) => {
    for (const site in PAGES)
      for (const [path, want] of PAGES[site]) {
        const p = await open(site, path, size)
        const small = size === '手機'
        const all = small && site !== 'home' ? { ...WAYS, ...want } : { ...want }
        if (small && path.match(/^\/(buy|$)/)) all.成交 = 0
        for (const to of ZOOMS) {
          await zoom(p, to)
          same(await row(p, small), all, `${site}${path} ${size} ${to}：`)
          if (site !== 'home') assert.deepEqual(await guests(p, small), GUEST, `${path} ${size} ${to} 的旅客`)
          checked++
        }
        assert.deepEqual(p.lost, [])
        await p.context().close()
      }
  })
)
console.log(`按鈕：${checked} 種畫面都一樣，一個都沒少`)

/* ---------- 按了有沒有作用 ---------- */
// 北屯走路 N 分鐘內（嫌惡設施是 N 分鐘外）有幾筆成交、幾份租約，自己從那一區的檔數一次，跟地圖、清單比；走進去再比一次
const file = (f) => fetch(f).then((r) => r.json())
const towns = (await file(on.home + '/towns.json')).towns
const slug = towns.find((t) => t.t === TOWN).s[0]
const sale = await file(`${on.home}/blocks/${slug.replace('/', '-')}.json`)
const lease = await file(`${on.lease}/lease/${slug.replace('/', '-')}.json`)
const spots = new Map(sale.spots.map(([x, y, v]) => [`${x},${y}`, v]))
// 沒有的：附近的算太遠，嫌惡設施算夠遠
const near = (d, k, v) => (g, i) =>
  k === 'spot'
    ? spots.get(`${Math.floor(g.x / 5)},${Math.floor(g.z / 5)}`) <= v
    : k === 'indu' || KEY.far.includes(k)
      ? (d.far[k]?.m[i] ?? Infinity) >= v
      : (d.walk[k]?.m[i] ?? Infinity) <= v
const sum = (d, ok, one = () => true) => d.list.reduce((n, g, i) => n + (ok(g, i) ? g.s.filter((s) => one(s, g)).length : 0), 0)
const cnt = (p, name = TOWN) => p.evaluate((name) => [...document.querySelectorAll('.t')].find((e) => e.t.t === name).t.cnt, name)
const drag = (p, k, v) =>
  p.locator(`#c-${k}`).evaluate((e, v) => {
    e.value = e.stops ? e.stops.indexOf(v) : v
    e.dispatchEvent(new Event('input'))
    e.dispatchEvent(new Event('change'))
  }, v)
const map = (p) =>
  p.locator('.map > canvas').evaluate((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let n = 0
    for (let i = 3; i < d.length; i += 4) n = (n * 31 + d[i] + d[i - 1]) >>> 0
    return n
  })
const changed = async (p, before, say) => {
  for (let i = 0; i < 40 && (await map(p)) === before; i++) await p.waitForTimeout(200)
  assert.notEqual(await map(p), before, say)
} // 線上的檔要下載一下
const START = { mrt: 20, indu: 5, tomb: 6, shrine: 3, gas: 3 }
const KEY = {
  near: ['mrt', 'rail', 'hsr', 'hosp', 'el', 'jr', 'hi', 'care', 'nurse', 'lot', 'spot'],
  far: ['tomb', 'shrine', 'gas', 'sub', 'tower', 'waste', 'dirt', 'lpg', 'sewage'],
  risk: ['flood', 'wet', 'fault', 'slide', 'sink', 'salt']
}
await Promise.all(
  [
    ['home', '/', sale, () => true],
    ['lease', '/rent', lease, (s) => s[5] === 0]
  ].map(async ([site, path, d, one]) => {
    const p = await open(site, path, '電腦')
    if (site === 'lease') {
      await p.click('#t-near')
      await p.click('#a-inn')
      await p.keyboard.press('Escape')
    } // 一打開就畫著民宿，先關掉
    for (const g in KEY)
      for (const k of KEY[g]) {
        await p.click(`#t-${g}`)
        const before = await map(p)
        await p.click(`#a-${k}`)
        await settled(p)
        await changed(p, before, `${site} 看全台打開 ${k}，地圖沒有變`)
        if (g !== 'risk') assert.ok(await p.locator('.legend .osm a').isVisible(), `${k} 沒有寫 OpenStreetMap`)
        if (g !== 'risk') {
          const v = k === 'spot' ? 200 : (START[k] ?? 10)
          if (k === 'spot') {
            await drag(p, k, v)
            await settled(p)
          }
          assert.equal(await cnt(p), sum(d, near(d, k, v), one), `${site} ${TOWN} ${k} ${v}`)
        }
        await p.click(`#a-${k}`)
        await p.keyboard.press('Escape')
        await settled(p)
      }
    // 分區和工業區只有台北、新北、台中有圖，拿中和區和北屯數；桃園區不知道，不能寫 0
    {
      const at = towns.find((t) => t.t === '中和區').s[0].replace('/', '-')
      const both = [
        ['中和區', await file(site === 'home' ? `${on.home}/blocks/${at}.json` : `${on.lease}/lease/${at}.json`)],
        [TOWN, d]
      ]
      const tally = async (say, ok) => {
        for (const [name, z] of both) assert.equal(await cnt(p, name), sum(z, ok(z), one), `${site} ${name}${say}`)
        assert.equal(await cnt(p, '桃園區'), null)
      }
      await p.click('#t-far')
      const before = await map(p)
      await p.click('#a-indu')
      await settled(p)
      await changed(p, before, `${site} 看全台打開工業區，地圖沒有變`)
      await tally('離工業區', (z) => near(z, 'indu', START.indu))
      await p.click('#a-indu')
      await p.keyboard.press('Escape')
      await settled(p)
      const plain = await map(p)
      if (await p.locator('#t-zoning').count()) await p.click('#t-zoning')
      else {
        await p.click('#t-more')
        await p.click('#a-zoning')
      } // 收租的條件多，收在「更多」裡
      await settled(p)
      await changed(p, plain, `${site} 看全台打開分區，地圖沒有變`)
      for (const k of [1, 2]) {
        await p.locator('.drop label', { has: p.locator(`[name=e-zoning][value="${k}"]`) }).click()
        await settled(p)
        await tally(`分區 ${k}`, (z) => (_, i) => z.zoning[i] === k)
      }
      await p.keyboard.press('Escape')
      await p.click('.wipe')
      await settled(p)
      if (site === 'lease') {
        await p.click('#t-near')
        await p.click('#a-inn')
        await p.keyboard.press('Escape')
      }
    }
    // 國道塞車、房價（租金）的開關
    await p.click('#t-near')
    const before = await map(p)
    await p.click('#a-jam')
    await settled(p)
    await changed(p, before, '國道塞車沒有畫出來')
    await p.click('#a-jam')
    const tones = () => p.locator('.t:is(.s0, .s1, .s2, .s3)').count()
    assert.ok((await tones()) > 10)
    await p.click('#a-price')
    await settled(p)
    assert.equal(await tones(), 0, '關掉房價，顏色還在')
    await p.click('#a-price')
    await settled(p)
    assert.ok((await tones()) > 10)
    await p.keyboard.press('Escape')
    await p.context().close()
  })
)
// 好幾個條件一起，全台算的跟走進去看到的一樣；走進去以後打開的還是打開、條件還在
const said = async (p) => {
  await p.waitForTimeout(500)
  return Number((await p.locator('.app [role=status]').first().textContent()).match(/([\d,]+) 筆成交/)[1].replaceAll(',', ''))
}
{
  const p = await open('home', '/', '電腦')
  const room = (s) => s[4] && s[4] <= 1500
  const want = sum(sale, (g, i) => near(sale, 'mrt', 12)(g, i) && near(sale, 'tomb', START.tomb)(g, i), room)
  await p.click('#t-near')
  await p.click('#a-mrt')
  await drag(p, 'mrt', 12)
  await p.keyboard.press('Escape')
  await p.click('#t-far')
  await p.click('#a-tomb')
  await p.keyboard.press('Escape')
  await p.click('#t-total')
  await drag(p, 'total', 1500)
  await settled(p)
  assert.equal(await cnt(p), want)
  await p.keyboard.press('Escape')
  await p.click('#t-near')
  await zoom(p, '一區')
  assert.ok(p.url().endsWith(slug), p.url())
  assert.equal(await said(p), want, '走進一區，筆數跟全台寫的不一樣')
  assert.ok(await p.locator('.drop #a-mrt:checked').isVisible(), '走進一區，打開的那一格被收起來了')
  assert.match(await p.locator('#t-near').innerText(), /附近\s*捷運/)
  // 鄉鎮市區的條件走進去也算：說是哪一個不合
  await p.keyboard.press('Escape')
  await p.click('#t-people')
  await drag(p, 'pop', 15)
  await settled(p)
  assert.match(await p.locator('.note').innerText(), new RegExp(`${TOWN}的五年人口不符合`))
  assert.match(await p.locator('.head h2').innerText(), /^0 個社區/)
  await p.keyboard.press('Escape')
  await p.click('.up')
  await settled(p)
  assert.equal(await p.locator('.map.in').count(), 0)
  assert.match(await p.locator('#t-near').innerText(), /附近\s*捷運/, '退回全台，條件不見了')
  await p.click('.wipe')
  await settled(p)
  assert.doesNotMatch(await p.locator('#t-near').innerText(), /捷運/)
  await p.context().close()
}
// 二房東：每一種房子的條件都從租約的檔重算
{
  const p = await open('lease', '/rent-month', '電腦')
  const level = (v) => (typeof v === 'number' ? v : v.startsWith('地下') ? 0 : Infinity)
  const step = async (id, act, ok, at = () => true, clear = true) => {
    if (await p.locator(`#t-${id}`).count()) await p.click(`#t-${id}`)
    else await p.click('#t-more')
    await act()
    await settled(p)
    assert.equal(await cnt(p), sum(lease, at, ok), `二房東 ${id}`)
    await p.keyboard.press('Escape')
    if (clear) {
      await p.click('.wipe')
      await settled(p)
    }
  }
  const tick = (n, v) => p.locator('.drop label', { has: p.locator(`[name=e-${n}][value="${v}"]`) }).click()
  const all = (s) => s[5] === 0
  await step(
    'kind',
    () => tick('kind', 2),
    (s) => s[5] === 2
  )
  await step(
    'rent',
    () => drag(p, 'rent', 25000),
    (s) => all(s) && s[4] <= 25000
  )
  await step(
    'type',
    () => tick('type', 'p'),
    all,
    (g) => g.k === 'p'
  )
  await step(
    'crowd',
    () => tick('crowd', 1),
    all,
    (g) => !g.c
  )
  await step(
    'beds',
    () => tick('beds', 3),
    (s) => all(s) && s[3] === 3
  )
  await step(
    'org',
    () => tick('org', 'y'),
    all,
    (g) => g.org === true
  )
  await step(
    'age',
    () => drag(p, 'age', 20),
    all,
    (g) => g.y && 2026 - g.y.slice(0, 4) <= 20
  )
  await step(
    'size',
    () => drag(p, 'size', 30),
    (s) => all(s) && s[2] >= 30
  )
  await step(
    'floors',
    async () => {
      await drag(p, 'lift', 10)
      await drag(p, 'stairs', 0)
    },
    (s, g) => all(s) && g.k === 'e' && level(s[1]) <= 10
  )
  await p.context().close()
}
// 手機：每一組裡的每一個都真的點得到、點了會打開（沒有被別的東西蓋住）
for (const [site, path] of [
  ['home', '/'],
  ['estate', '/buy'],
  ['lease', '/rent?at=' + slug]
]) {
  const p = await open(site, path, '手機')
  for (const g in KEY) {
    await p.click(`#t-${g}`)
    for (const id of await p.locator('.tiles > .tile:not(.out)').evaluateAll((l) => l.map((e) => e.id))) {
      const t = p.locator('#' + id)
      const was = await t.getAttribute('aria-pressed')
      await t.click({ timeout: 4000 })
      if (was) assert.notEqual(await t.getAttribute('aria-pressed'), was, `${path} 手機點 ${id} 沒有反應`)
      else assert.equal(await t.getAttribute('aria-expanded'), 'true', `${path} 手機點 ${id} 沒有打開`)
      await p.waitForTimeout(150)
      await t.click({ timeout: 4000 })
    }
    await p.click('.tiles .out')
  }
  await p.context().close()
}
// 深淺色的按鈕：切了就換、換頁還記得、切回跟手機一樣的就回到跟著手機
for (const [site, a, b] of [
  ['home', '/', '/'],
  ['estate', '/', '/buy'],
  ['lease', '/payback', '/rent']
]) {
  const p = await open(site, b, '電腦', { colorScheme: 'light' })
  const dark = () => p.evaluate(() => document.documentElement.classList.contains('dark'))
  assert.equal(await dark(), false)
  await p.click('.look')
  assert.equal(await dark(), true, '按了沒有變深色')
  await p.goto(on[site] + a)
  assert.equal(await dark(), true, '換一頁就忘了')
  await p.click('.look')
  assert.equal(await dark(), false)
  await p.emulateMedia({ colorScheme: 'dark' })
  await p.waitForTimeout(100)
  assert.equal(await dark(), true, '沒有跟著裝置')
  await p.context().close()
}
// 窄的手機：頁首的連結和按鈕都在畫面裡，整頁沒有被撐寬（撐寬了瀏覽器會自己縮小，innerWidth 就比手機寬）
for (const width of [320, 360, 375])
  for (const site in PAGES)
    for (const path of [...PAGES[site].map(([p]) => p), ...(site === 'home' ? [] : ['/', '/rules', '/attractions', site === 'estate' ? '/compare' : '/payback'])]) {
      await slip()
      const c = await browser.newContext({ viewport: { width, height: 640 }, isMobile: true, hasTouch: true })
      const p = await c.newPage()
      await p.goto(on[site] + path)
      await p.waitForTimeout(600)
      assert.deepEqual(
        await p.evaluate(() => [
          innerWidth,
          [...document.querySelectorAll('.bar a, .bar button')]
            .filter((e) => {
              const r = e.getBoundingClientRect()
              return r.width && (r.right > screen.width || r.left < 0)
            })
            .map((e) => e.innerText || e.ariaLabel)
        ]),
        [width, []],
        `${site}${path} ${width} 寬`
      )
      await c.close()
    }
console.log('設施、災害、國道、房價開關、房子的條件、深淺色、窄手機的頁首：都有作用，數字跟檔案一樣')
await browser.close()
