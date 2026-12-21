// ETF 篩選的基金月報欄位，欄名寫月份（2026-11-07）：規模、報酬率是月底的數字，跟逐日的收盤價、淨值放在一起要看得出不是同一天。
// 集保戶數與月增率寫集保自己的月份（2026-12-14，數據中台 custodyYearMonth；上游還沒給時照舊寫 yearMonth）。
// 月份要等查詢回來，欄位物件早就建好了，這裡驗表頭真的跟著變。訪客，查詢是真的，只在回應改月份（本機上游還沒有這些欄位時也驗得到）。
// 月份跟著「顯示期別」開關（2026-12-22 比照普通股，預設關）：關著只拿掉月份，型錄欄名自己的括號（淨申購（申購-贖回））留著；打開才驗月份。
// Run: 本機 dev（:3000）開著，node scripts/check-etf-report-month.mjs（BASE 可換 DEV）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://localhost:3000'
const path = '/screener/etf?c=close,nav,aum,return1y,custodyAccountCount,custodyAccountCountMonthlyChangeRate,netFlow'
const browser = await chromium.launch()

async function headsWith(months) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.route('**/api/core/etf-screener', async (route) => {
    const response = await route.fetch()
    const json = await response.json()
    json.results = json.results.map((row) => {
      // 集保戶數給一個值：上游那個月還沒有時是 null，格子就不是連結
      const mocked = { ...row, ...months, values: { ...row.values, custodyAccountCount: row.values.custodyAccountCount ?? 1000 } }
      if (!('custodyYearMonth' in months)) delete mocked.custodyYearMonth
      return mocked
    })
    await route.fulfill({ response, json })
  })
  await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.locator('.el-table__body tbody tr').first().waitFor({ timeout: 60000 })
  const labels = page.locator('.screener-result-table__column-label')
  const read = async () => (await labels.allInnerTexts()).map(text => text.trim().replace(/\u2060/g, ''))
  const off = await read()
  await page.locator('.screener-shell__period-toggle').click()
  await page.waitForFunction(() => [...document.querySelectorAll('.screener-result-table__column-label')].some(node => /\d{4}\u2060?-/.test(node.textContent)), null, { timeout: 10000 }).catch(() => {})
  const heads = await read()
  // 月份整個在同一行，不從連字號斷開（2026-12-15：窄的欄寫成「規模 2026-」換行「11」）。欄寬壓到最窄的 104px 量
  const split = await labels.evaluateAll(nodes => nodes.filter((node) => {
    const text = node.firstChild
    const at = text.data.search(/\d{4}\u2060?-/)
    if (at < 0) return false
    node.style.width = '80px'
    const range = document.createRange()
    range.setStart(text, at)
    range.setEnd(text, text.length)
    return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1
  }).map(node => node.textContent))
  // 集保戶數的格子連到規模那一頁的集保戶數那一段（2026-12-14，原本連到頁首，那一頁沒有這個數字）
  const custodyLinks = await page.locator('.el-table__body a[href$="/size#etf-custody"]').count()
  await context.close()
  return { off, heads, custodyLinks, split }
}

const failures = []
for (const [name, months, custodyMonth] of [
  ['上游還沒給集保的月份', { yearMonth: '2026-09' }, '2026-09'],
  ['集保的月份比月報早一個月', { yearMonth: '2026-09', custodyYearMonth: '2026-08' }, '2026-08']
]) {
  const { off, heads, custodyLinks, split } = await headsWith(months)
  console.log(`${name}：關著 ${off.join('、')}；打開 ${heads.join('、')}；集保戶數連到 #etf-custody 的格子 ${custodyLinks} 個`)
  failures.push(
    ...off.filter(label => /\d{4}-\d\d$/.test(label)).map(label => `${name}：開關關著，「${label}」不該帶月份`),
    ...(off.includes('淨申購（申購-贖回）') ? [] : [`${name}：開關關著，型錄欄名「淨申購（申購-贖回）」的括號不該拿掉`]),
    ...(off.includes('規模') ? [] : [`${name}：開關關著，表頭應該是「規模」`])
  )
  failures.push(...split.map(label => `${name}：「${label}」的月份斷成兩行`))
  if (!custodyLinks) failures.push(`${name}：集保戶數的格子沒有連到 /size#etf-custody`)
  const custody = heads.filter(label => label.startsWith('集保戶數'))
  failures.push(
    ...['規模 2026-09', '近1年報酬率 2026-09'].filter(label => !heads.includes(label)).map(label => `${name}：表頭沒有「${label}」`),
    ...['收盤價', '淨值'].filter(label => !heads.includes(label)).map(label => `${name}：逐日的欄位「${label}」不該帶月份`),
    ...(custody.length === 2 ? [] : [`${name}：集保戶數的欄位應該有 2 欄，量到 ${custody.length} 欄`]),
    ...custody.filter(label => !label.endsWith(` ${custodyMonth}`)).map(label => `${name}：「${label}」應該寫 ${custodyMonth}`)
  )
}
await browser.close()

if (failures.length) {
  for (const failure of failures) console.log(`FAIL: ${failure}`)
  process.exit(1)
}
console.log('PASS: ETF report month')
