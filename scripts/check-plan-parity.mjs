// 訪客、免費、付費三種身分看到的內容要完全一樣（2026-12-22，投顧法檢查；使用者經管理站台：付費只差能存多少）。同一頁三種身分各讀一次，比畫面上的文字
// 與瀏覽器讀到的每一支資料（圖的數字在資料裡，不在文字裡），結果寫成 docs/plan-parity/{日期}_{版本}.md 留存。
//   - 免費：.env 的測試帳號。付費：臨時註冊一個（新帳號前 14 天就是付費額度，業務中台 2026-12-22 建議的做法），跑完刪掉；信箱是隨機的
//     @example.com，不寄信。先各讀一次 /billing/entitlement，不是一個 free、一個 pro 就停，不然兩邊都是 free 也會「完全一樣」
//   - 不比：方案頁、帳號頁、自己的清單與持股（本來就因人而異）。/stock/{代號} 的指標速覽是自己釘的卡片，比每一張卡片連過去的那一頁
// Run: BASE=<測試站網址> node --env-file=.env scripts/check-plan-parity.mjs（部署了會動到內容的版本之後跑，約 6 分鐘）
import { createHash, randomUUID } from 'node:crypto'
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { signedInState } from './sign-in.mjs'

const base = (process.env.BASE ?? 'http://localhost:3000').replace(/\/$/, '')
if (!process.env.A11Y_TEST_EMAIL || !process.env.A11Y_TEST_PASSWORD) throw new Error('要用 node --env-file=.env 跑（測試帳號的帳密在 .env）')
const SCREEN = '/screener/common?f=livePbRatio.EOD:~1&f=market.EOD:sii,otc&c=stock.price,livePbRatio.EOD,roe.TTM,profileTotalPercentile.EOD&sort=livePbRatio.EOD:asc'
const PAGES = [
  // 個股輪廓（六個面向與整體）、河流圖、新聞、篩選結果（SCREEN，含整體那一欄）：管理站台點名要比的
  '/stock/2330/six-dimensions', '/stock/2881/six-dimensions', '/stock/2330/pe-ratio', '/stock/2330/pb-ratio', '/stock/2330/psr', '/stock/2330/news', '/stock/2330/announcements',
  ...['roe', 'eps', 'margins', 'dupont', 'dividend', 'debt-ratio', 'cyclicality', 'ulcer-index', '52-week-high', 'moving-averages', 'technical-indicators', 'volume', 'monthly-revenue-growth', 'holders', 'insider-transfers', 'audit-and-funds', 'financial-statements', 'metrics', 'profile'].map(slug => `/stock/2330/${slug}`),
  '/etf/0050', '/etf/0050/distributions', '/preferred/2881a', '/reit/01001t',
  SCREEN, '/screener/strategies', '/screener/reits', '/rank', '/rank/dividend-yield', '/calendar/months', '/market/alerts', '/market/announcements', '/business-groups', '/macro', '/macro/market-events', '/learn', '/learn/lessons/valuation/real/2330',
  // 上櫃公司才有的外資持股那一段、資料來源與授權（2026-12-23，管理站台點名）
  '/stock/6488/holders', '/data-sources',
  // 首頁、安盈總經的景氣時鐘、安盈選貸、照型錄自動開的指標頁、金融業卡片、帶期別說明的本益比（2026-12-28）
  '/', '/macro/business-cycle-clock', '/loan', '/loan/payoff-order', '/loan/compare', '/stock/2330/ev-ebitda', '/stock/2881/metrics', '/stock/2881/pe-ratio',
  // 五組官方範本點開的結果（2026-12-28，範本又帶著數字，管理站台點名要比）
  ...['pe-pb', 'revenue-eps-growth', 'yield-streak-payout', 'f-score-roe', 'beta-yield'].map(slug => `/screener/common?template=${slug}`)
]
// 因人而異的端點：額度、帳號、自己存的東西
const PERSONAL = /\/(billing|users|watchlists?|portfolios|holdings|screener\/(presets|column-presets)|auth)(\/|$|\?)/
// 網站跑的是哪一個提交：Workers Builds 用提交當建置代號（nuxt.config 的 buildId），網站自己回報，不拿本機的 git 猜
const local = /localhost/.test(base)
const commit = local ? execSync('git rev-parse HEAD').toString().trim() : await fetch(`${base}/_nuxt/builds/latest.json`, { cache: 'no-store' }).then(response => response.json()).then(json => json.id)
if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`網站沒有回報是哪一個提交（${commit}）`)
const sha = text => createHash('sha256').update(text).digest('hex').slice(0, 12)

// 公開的 Firebase 設定從頁面拿（跟瀏覽器一樣），金鑰限定網站的來源，所以帶 Referer
const home = await (await fetch(`${base}/`)).text()
const apiKey = home.match(/apiKey:"([^"]+)"/)?.[1]
if (!apiKey) throw new Error('頁面上找不到 Firebase 設定')
async function identity(action, body) {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${apiKey}`, { method: 'POST', headers: { 'content-type': 'application/json', referer: `${base}/` }, body: JSON.stringify({ ...body, returnSecureToken: true }) })
  const json = await response.json()
  if (!response.ok) throw new Error(`Firebase ${action}：${json.error?.message ?? response.status}`)
  return json.idToken
}
const core = (path, token, init = {}) => fetch(`${base}/api/core${path}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } })
async function entitlementOf(token) {
  await core('/users/me', token)
  const { tier, source } = await (await core('/billing/entitlement', token)).json()
  return { tier: String(tier).toLowerCase(), source }
}

const free = { email: process.env.A11Y_TEST_EMAIL, password: process.env.A11Y_TEST_PASSWORD }
const paid = { email: `parity-${randomUUID()}@example.com`, password: randomUUID() }
const freeToken = await identity('signInWithPassword', free)
const paidToken = await identity('signUp', paid)
const browser = await chromium.launch()
let failed = false
try {
  const plans = { free: await entitlementOf(freeToken), paid: await entitlementOf(paidToken) }
  console.log(`免費帳號 ${plans.free.tier}（${plans.free.source}）、臨時帳號 ${plans.paid.tier}（${plans.paid.source}）`)
  if (plans.free.tier !== 'free' || plans.paid.tier !== 'pro') throw new Error('兩個帳號不是一個免費、一個付費，比了也沒有意義')

  // 臨時帳號沒有驗證信箱，網站會先擋著請他去收信：只改瀏覽器收到的那一欄，讓頁面照登入後的樣子畫
  const verified = context => context.route('**/accounts:lookup*', async (route) => {
    const response = await route.fetch()
    const json = await response.json()
    for (const user of json.users ?? []) user.emailVerified = true
    await route.fulfill({ response, json })
  })
  const stateOf = async ({ email, password }, prepare) => {
    Object.assign(process.env, { A11Y_TEST_EMAIL: email, A11Y_TEST_PASSWORD: password })
    return signedInState(browser, base, prepare)
  }
  const states = { 訪客: undefined, 免費: await stateOf(free, async () => {}), 付費: await stateOf(paid, verified) }
  const contexts = {}
  for (const [name, storageState] of Object.entries(states)) {
    contexts[name] = await browser.newContext({ viewport: { width: 1280, height: 900 }, storageState })
    await contexts[name].addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
    if (name === '付費') await verified(contexts[name])
  }

  async function read(name, path) {
    const page = await contexts[name].newPage()
    const data = new Map()
    const reading = []
    page.on('response', (response) => {
      const url = new URL(response.url())
      if (url.origin !== new URL(base).origin || !url.pathname.startsWith('/api/') || PERSONAL.test(url.pathname) || response.status() !== 200) return
      const key = `${response.request().method()} ${url.pathname}${url.search}${response.request().postData() ? ` ${sha(response.request().postData())}` : ''}`
      reading.push(response.text().then(text => data.set(key, sha(text)), () => {}))
    })
    await page.goto(base + path, { waitUntil: 'load', timeout: 120_000 })
    // 官方範本按了才列（2026-12-29）
    if (path.includes('?template=')) await page.getByRole('button', { name: '列出符合的公司' }).click({ timeout: 60_000 })
    // 捲到底：快到畫面上才畫的圖、點開才讀的段落都讀完
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 400) {
        window.scrollTo(0, y)
        await new Promise(resolve => setTimeout(resolve, 200))
      }
    })
    await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {})
    // 收著的段落（計算過程）點開才讀，裡面的骨架不會自己換掉，不等
    await page.waitForFunction(() => ![...document.querySelectorAll('main .app-skeleton')].some(one => !one.closest('details:not([open])')), null, { timeout: 30_000 }).catch(() => {})
    // 圖一張一張畫，還沒畫的是空的佔位（SharedChart）：捲到每一個佔位，等它畫出來
    for (let round = 0; round < 40; round++) {
      const waiting = await page.evaluate(() => {
        const charts = [...document.querySelectorAll('main .shared-chart-placeholder, main x-vue-echarts')].filter(chart => chart.offsetParent !== null && !chart.querySelector('svg, canvas'))
        charts[0]?.scrollIntoView({ block: 'center' })
        return charts.length
      })
      if (!waiting) break
      await page.waitForTimeout(400)
    }
    // 文字連續兩次一樣才算畫完。最愛那顆星是自己的觀察清單，不比
    const textOf = async () => (await page.locator('main').innerText()).replace(/加入最愛|已加最愛/g, '').replace(/\s+/g, ' ').trim()
    let text = ''
    for (let round = 0; round < 15; round++) {
      await page.waitForTimeout(800)
      const now = await textOf()
      if (now === text) break
      text = now
    }
    await Promise.all(reading)
    await page.close()
    return { text, data }
  }

  const names = Object.keys(states)
  const rows = []
  for (const path of PAGES) {
    let row
    // 兩次讀取之間剛好換了一批資料也會不一樣：不同就整頁重讀一次，還是不同才算
    for (let attempt = 1; attempt <= 2; attempt++) {
      const reads = {}
      for (const name of names) reads[name] = await read(name, path)
      const [guest, ...others] = names.map(name => reads[name])
      const sameText = others.every(other => other.text === guest.text)
      const shared = [...guest.data.keys()].filter(key => others.every(other => other.data.has(key)))
      const differing = shared.filter(key => others.some(other => other.data.get(key) !== guest.data.get(key)))
      // 只有某個身分讀到的資料也算不同（管理站台指出的漏洞）：付費多讀一支、畫在圖上，文字與共同的資料都看不出來
      const only = names.flatMap(name => [...reads[name].data.keys()].filter(key => !shared.includes(key)).map(key => `${name}：${key}`))
      row = { path, ok: sameText && !differing.length && !only.length && guest.text.length > 100, sameText, length: guest.text.length, hash: sha(guest.text), shared: shared.length, differing, only, reads }
      if (row.ok) break
    }
    rows.push(row)
    console.log(`${row.ok ? 'ok  ' : 'FAIL'} ${path}（文字 ${row.length} 字、共同讀到的資料 ${row.shared} 支）`)
    if (!row.sameText) {
      const [a, b] = [row.reads.訪客.text, names.slice(1).map(name => row.reads[name].text).find(text => text !== row.reads.訪客.text)]
      const at = [...a].findIndex((char, index) => char !== b[index])
      console.log(`     訪客：…${a.slice(Math.max(0, at - 20), at + 60)}\n     登入：…${b.slice(Math.max(0, at - 20), at + 60)}`)
    }
    for (const key of row.differing) console.log(`     資料不同：${key.slice(0, 160)}`)
    for (const key of row.only) console.log(`     不是三種身分都讀：${key.slice(0, 160)}`)
  }
  failed = rows.some(row => !row.ok)

  const now = new Date()
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'short' }).format(now)
  const body = `# 訪客、免費、付費看到的內容比對

- 時間：${date}（台北）
- 版本：${commit}（${local ? '本機的 git' : '網站自己回報的提交'}）
- 環境：${local ? '本機' : '測試站'}
- 免費身分：測試帳號，方案 ${plans.free.tier}（${plans.free.source}）
- 付費身分：臨時註冊的帳號，方案 ${plans.paid.tier}（${plans.paid.source}），跑完已刪除
- 做法：同一頁三種身分各開一次，捲到底，收起來的段落不打開，比畫面上的全部文字（歷史表格每一列、圖的刻度都在內，所以歷史長度也比到），以及瀏覽器讀到的每一支資料（圖表的數字）；只有某個身分讀到的資料也算不同。scripts/check-plan-parity.mjs
- 結果：**${rows.length} 頁，${rows.filter(row => row.ok).length} 頁完全一樣${failed ? `，${rows.filter(row => !row.ok).length} 頁不同` : ''}**
- 不比的頁：方案頁、帳號頁、自己的觀察清單與持股（本來就因人而異）

| 頁面 | 結果 | 文字字數 | 文字指紋 | 讀到的資料（三種身分同一份） |
| --- | --- | ---: | --- | ---: |
${rows.map(row => `| \`${row.path.replaceAll('|', '\\|')}\` | ${row.ok ? '一樣' : `**不同**（${row.sameText ? '' : '文字'}${row.differing.length ? `${row.sameText ? '' : '、'}資料 ${row.differing.length} 支` : ''}${row.only.length ? ` 只有某個身分讀到 ${row.only.length} 支` : ''}）`} | ${row.length} | ${row.hash} | ${row.shared} |`).join('\n')}
`
  const dir = new URL('../docs/plan-parity/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  const file = `${date.slice(0, 10)}_${commit.slice(0, 8)}.md`
  writeFileSync(new URL(file, dir), body)
  console.log(`${failed ? 'FAIL' : 'PASS'}：結果寫在 docs/plan-parity/${file}`)
} finally {
  await browser.close()
  // 臨時帳號一定刪：業務中台的 DELETE /users/me 連 Firebase 帳號一起刪，要剛登入過（這裡跑了好幾分鐘），所以重新登入一次
  const response = await identity('signInWithPassword', paid).then(token => core('/users/me', token, { method: 'DELETE' })).catch(() => null)
  const gone = await identity('signInWithPassword', paid).then(() => false, () => true)
  console.log(gone ? '臨時帳號已刪除' : `FAIL：臨時帳號 ${paid.email} 沒有刪掉（${response?.status ?? '沒有回應'}），請業務中台清掉`)
  if (!gone) failed = true
}
process.exitCode = failed ? 1 : 0
