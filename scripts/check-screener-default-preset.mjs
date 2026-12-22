// 篩選的常用範圍：打開設定範圍時一個都不預先按下，即使型錄標了 isDefault（2026-12-22，投顧法檢查：不用設定就有結論；2026-11-25 起原本會
// 先按下它）；分數型指標帶了範圍選項就回到挑選器（replaced-metrics.ts 的 pickerHides）。
// 先開別的頁面再用 router 切到篩選頁，讓目錄在瀏覽器讀（伺服器先讀好的目錄攔不到），攔下來替 Altman Z 塞兩個選項。
//
// Run: 本機 dev（:3000）開著，node scripts/check-screener-default-preset.mjs（BASE= 換伺服器）
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label, detail = '') => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}${detail ? `（${detail}）` : ''}`); if (!cond) failures++ }

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
await page.route('**/api/hub/filter-schema*', async (route) => {
  const response = await route.fetch()
  const json = await response.json()
  for (const category of json.categories) for (const metric of category.metrics) {
    if (metric.key !== 'altmanZScore') continue
    const timeframes = metric.fields.map(field => field.key)
    // 預設用兩邊都有的：2026-11-25 量到按了「8～9 分」條件停在「大於」，上限存著卻沒有欄位（applyPreset 讀到 defineModel 的舊值）
    metric.rangePresets = [
      { label: '1.81～2.99', min: 1.81, max: 2.99, timeframes, source: 'Altman (1968)', note: null, isDefault: true },
      { label: '2.99 以上', min: 2.99, max: null, timeframes, source: 'Altman (1968)', note: null, isDefault: false },
      { label: '1.81 以下', min: null, max: 1.81, timeframes, source: 'Altman (1968)', note: null, isDefault: false }
    ]
  }
  await route.fulfill({ response, json })
})

await page.goto(`${base}/sitemap`, { waitUntil: 'networkidle', timeout: 180000 })
await page.evaluate(() => document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push('/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc'))
await page.waitForLoadState('networkidle')
await page.waitForTimeout(3000)

// 範本帶的條件有值：不受新增的條件影響
const firstPill = page.locator('.screener-shell__setup .condition-pill__value:visible').first()
const pillBefore = await firstPill.innerText()

await page.locator('.screener-shell__setup .screener-filters__add-slot:visible').first().click()
await page.getByRole('textbox', { name: '搜尋指標名稱' }).fill('Altman Z-Score')
await page.waitForTimeout(500)
const hit = page.getByRole('button', { name: /Altman Z-Score 危機預警分數/ }).first()
check(await hit.count() > 0, '分數型帶了範圍選項就回到挑選器')
await hit.click()
await page.waitForTimeout(800)
const field = page.locator('.indicator-dialog__field:visible').first()
if (await field.count()) { await field.click(); await page.waitForTimeout(800) }
// 2026-11-29 方案 A：下限、上限寫在輸入框裡（.el-input-number 的 prefix），不再有 .range-editor__field
const fields = () => page.locator('.range-editor .el-input-number').evaluateAll(list => list.map(field => `${field.querySelector('.range-editor__label')?.textContent}=${field.querySelector('input')?.value}`).join('、'))
const pressed = () => page.locator('.range-editor .hub-chip[aria-pressed="true"]').allInnerTexts()
check((await pressed()).length === 0 && await fields() === '下限=', '新增條件不預先按下，框裡是空的', `${(await pressed()).join('、')} ${await fields()}`)
await page.locator('.range-editor .hub-chip', { hasText: '1.81～2.99' }).click()
await page.waitForTimeout(300)
check((await pressed()).join() === '1.81～2.99' && await fields() === '下限=1.81、上限=2.99', '自己按了才填，上下限兩格都填好', await fields())
// 常用範圍底下不寫出處（2026-12-09，使用者：「設定範圍一定要附上出處嗎? 不能拿掉避免爭議與雜訊?」）：這裡的選項帶著 Altman (1968)
check(!(await page.locator('.range-editor').innerText()).includes('Altman'), '常用範圍底下不寫出處')
// 再點另一個就換；只有上限的選項只留上限那一格
await page.locator('.range-editor .hub-chip', { hasText: '1.81 以下' }).click()
await page.waitForTimeout(300)
check((await pressed()).join() === '1.81 以下', '點另一個選項就換成它')
check(await fields() === '上限=1.81', '只有上限的選項只留上限那一格', await fields())
// 只有常用一排（2026-12-08，使用者：不能叫避開、也不能叫排除，「就常用就好」）
check(await page.locator('.range-editor__label', { hasText: /避開|排除/ }).count() === 0, '設定範圍只有常用一排，沒有避開或排除')
// 打負的小數按「完成」要加得上去（2026-12-11，使用者：「Beneish M-Score 不給我輸入小數負數」）：原生框帶 step="1"，表單沒有 novalidate 時
// 瀏覽器擋下送出，條件沒加、只跳「最接近的有效值」
const upper = page.getByRole('spinbutton', { name: '上限' })
await upper.click()
await page.keyboard.press('Control+A')
await page.keyboard.type('-1.25', { delay: 50 })
await page.getByRole('button', { name: '完成' }).click()
await page.waitForTimeout(1500)
const pills = (await page.locator('.screener-shell__setup .condition-pill:visible').allInnerTexts()).map(text => text.replace(/\s+/g, ' '))
check(pills.some(text => text.includes('Altman') && /[−-]1\.25/.test(text)), '打負的小數按「完成」，條件加得上去', pills.join(' ｜ '))
check(await firstPill.innerText() === pillBefore, '範本原本的條件沒被動到', pillBefore)

await browser.close()
console.log(failures ? `\nFAIL ${failures}` : '\nALL PASS')
process.exit(failures ? 1 : 0)
