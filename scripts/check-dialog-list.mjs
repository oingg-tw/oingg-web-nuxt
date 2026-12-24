// 彈窗裡有搜尋框的長清單（2026-12-24，使用者：「加入指標在手機版的搜尋框不可以被滑走」）：加入指標、篩選的選擇項目、股東月曆的一天。
// 只有清單捲（main.css 的 app-dialog-list）：清單捲到底、打字讓結果變少時，搜尋框都在原位；鍵盤打開（--app-keyboard-inset 模擬）時
// 搜尋框與清單都在鍵盤以上，清單至少看得到一列。真的鍵盤要在手機上看。
// Run: 本機 dev（:3000）開著，node scripts/check-dialog-list.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://localhost:3000'
const KEYBOARD = 260
let failures = 0
const check = (ok, label, detail = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!ok) failures++ }

const PANELS = {
  加入指標: async (page) => {
    await page.goto(`${base}/stock/2330`, { waitUntil: 'networkidle', timeout: 120000 })
    await page.getByRole('button', { name: '加入指標' }).click()
    return page.getByRole('textbox', { name: '搜尋指標名稱' })
  },
  選擇項目: async (page, phone) => {
    await page.goto(`${base}/screener/common?f=roe.TTM:15~`, { waitUntil: 'networkidle', timeout: 120000 })
    if (phone) await page.getByRole('button', { name: /篩選條件/ }).first().click()
    await page.getByRole('button', { name: /新增條件/ }).last().click()
    await page.getByRole('textbox', { name: '搜尋指標名稱' }).fill('所屬集團')
    await page.locator('.indicator-dialog').getByText('所屬集團').last().click()
    return page.getByRole('textbox', { name: '找項目，輸入名稱或代號' })
  },
  股東月曆的一天: async (page, phone) => {
    await page.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 120000 })
    if (phone) await page.getByRole('radio', { name: '月' }).check({ force: true })
    // 超過 20 筆才有搜尋框：這個月沒有就往回找
    const cells = page.locator('.dividend-calendar-card__cell--events')
    for (let i = 0; i < 8; i++) {
      const counts = await cells.evaluateAll(list => list.map(cell => [...(cell.querySelector('.dividend-calendar-card__cell-count')?.textContent ?? '').matchAll(/(\d+) 筆/g)].reduce((sum, match) => sum + Number(match[1]), 0)))
      const most = Math.max(0, ...counts)
      if (most > 20) { await cells.nth(counts.indexOf(most)).click(); break }
      await page.getByRole('button', { name: '上個月', exact: true }).click()
      await page.waitForTimeout(1500)
    }
    return page.getByRole('textbox', { name: /找代號或名稱/ })
  }
}

const browser = await chromium.launch()
for (const [width, height] of [[375, 667], [1280, 800]]) {
  const phone = width < 768
  for (const [name, open] of Object.entries(PANELS)) {
    console.log(`\n${name} ${width}`)
    const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, locale: 'zh-TW' })
    await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
    const page = await context.newPage()
    const search = await open(page, phone)
    await search.waitFor()
    const list = page.locator('.app-dialog-list:visible')
    await list.waitFor()
    await page.waitForTimeout(600)
    const top = async () => Math.round((await search.boundingBox()).y)
    const start = await top()
    // 清單與包著它的每一層都捲到底
    const scrolled = await list.evaluate((el) => { for (let n = el; n; n = n.parentElement) n.scrollTop = n.scrollHeight; return el.scrollTop })
    check(scrolled > 0 && await top() === start, '清單捲到底，搜尋框在原位', `清單捲了 ${Math.round(scrolled)}，搜尋框 ${start} → ${await top()}`)
    const typed = []
    for (const query of ['台', '沒有這種東西']) { await search.fill(query); await page.waitForTimeout(300); typed.push(await top()) }
    check(typed.every(y => y === start), '打字讓結果變少，搜尋框在原位', `${start} → ${typed.join('、')}`)
    await search.fill('')
    if (phone) {
      await page.evaluate((inset) => document.documentElement.style.setProperty('--app-keyboard-inset', `${inset}px`), KEYBOARD)
      await page.waitForTimeout(400)
      const box = await search.boundingBox()
      const rows = await list.boundingBox()
      const visible = Math.min(rows.y + rows.height, height - KEYBOARD) - rows.y
      check(box.y >= 0 && box.y + box.height <= height - KEYBOARD && visible >= 44, '鍵盤打開時，搜尋框與清單都在鍵盤以上', `搜尋框 ${Math.round(box.y)}～${Math.round(box.y + box.height)}，清單看得到 ${Math.round(visible)}px，鍵盤從 ${height - KEYBOARD} 起`)
    }
    await context.close()
  }
}
await browser.close()
console.log(failures ? `\n${failures} 項失敗` : '\n全部通過')
process.exit(failures ? 1 : 0)
