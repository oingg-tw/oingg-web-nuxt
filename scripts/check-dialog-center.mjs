// 電腦上的彈窗都垂直置中（2026-10-20 起全站預設，app.vue 的 el-config-provider；2026-12-06 使用者：「整個彈窗請垂直置中，並檢查確保所有類似
// 彈窗垂直置中」）。手機的貼底面板（.condition-panel）自己定位、寫 :align-center="false"，電腦上由 main.css 置中；欄位設定在一般模式照全站預設
//（原本整個寫死 false，電腦上貼在離頂 15vh）。欄位設定的「＋ 新增欄位」在彈窗按鈕列的最左邊（同一天：「新增欄位按鈕是不是可以放在彈窗的footer
// 也就是左下角」）。
// 量的是上下留白一樣（差 2px 以內），比畫面高的彈窗不算。訪客開得到的：登入、股東月曆的某一天；登入後：篩選的新增條件、新增篩選、欄位設定，
// 觀察清單的欄位設定。
// 每個彈窗打開時，背景（<main>）的左緣與寬度跟打開前一樣（2026-12-15，使用者：「彈窗打開關閉時 背景的畫面左右跳動」：Element 鎖捲動時把 body
// 縮掉一條捲軸寬，而 scrollbar-gutter 已經留著那條，整頁窄 15px）。瀏覽器開真的捲軸（Playwright 預設藏掉，就量不到這件事），同 Windows。
//
// Run: 本機 dev（:3000）開著，node --env-file=.env scripts/check-dialog-center.mjs [網站網址]（登入用 .env 的 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD，永不印出）
import { chromium } from 'playwright'
const base = process.argv[2] ?? 'http://localhost:3000'
let failures = 0
const check = (cond, label) => { console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++ }

const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
const page = await context.newPage()
const hydrated = () => page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })

async function measure(label) {
  const dialog = page.locator('.el-overlay:visible .el-dialog').last()
  await dialog.waitFor({ timeout: 15000 })
  await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'), null, { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(200)
  const box = await dialog.boundingBox()
  const above = Math.round(box.y)
  const below = Math.round(900 - box.y - box.height)
  check(box.height >= 896 || Math.abs(above - below) <= 2, `${label} 垂直置中（上 ${above}px、下 ${below}px）`)
  return dialog
}
// 背景的位置：彈窗開著時要跟打開前一樣
const backdrop = () => page.locator('main').first().evaluate((el) => { const box = el.getBoundingClientRect(); return `${Math.round(box.x)}+${Math.round(box.width)}` })
async function open(trigger, label) {
  const before = await backdrop()
  await trigger.click()
  const dialog = await measure(label)
  const now = await backdrop()
  check(now === before, `${label}打開時背景沒有左右跳（${before} → ${now}）`)
  return dialog
}
const close = async () => { await page.keyboard.press('Escape'); await page.locator('.el-overlay:visible .el-dialog').last().waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {}) }

console.log('訪客')
await page.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 180000 }); await hydrated(); await page.waitForTimeout(800)
await open(page.locator('.dividend-calendar-card__cell--events').first(), '股東月曆某一天的彈窗')
await close()
await open(page.locator('button[title="登入"]').first(), '登入彈窗')
const ui = page.locator('#firebaseui-auth-container')
await ui.locator('.firebaseui-idp-password').click({ timeout: 30000 })
await ui.locator('input[name="email"]').fill(process.env.A11Y_TEST_EMAIL)
await ui.locator('.firebaseui-id-submit').click()
await ui.locator('input[name="password"]').fill(process.env.A11Y_TEST_PASSWORD)
await ui.locator('.firebaseui-id-submit').click()
await page.locator('.user-menu-button__trigger').first().waitFor({ state: 'attached', timeout: 60000 })
await page.locator('.post-login-loader').waitFor({ state: 'hidden', timeout: 60000 }).catch(() => {})

console.log('登入後')
await page.goto(`${base}/screener/common`, { waitUntil: 'networkidle', timeout: 180000 }); await hydrated(); await page.waitForTimeout(1500)
await open(page.getByRole('button', { name: '新增條件' }).first(), '篩選的新增條件')
await close()
await open(page.getByRole('button', { name: '新增篩選' }).first(), '篩選的新增篩選')
await close()
const settings = await open(page.getByRole('button', { name: '欄位設定' }).first(), '篩選的欄位設定')
const footer = await settings.evaluate((dialog) => {
  const add = [...dialog.querySelectorAll('.el-dialog__footer button')].find(button => button.textContent.includes('新增欄位'))
  const buttons = [...dialog.querySelectorAll('.el-dialog__footer button')].map(button => button.getBoundingClientRect())
  return add ? { addLeft: Math.round(add.getBoundingClientRect().left), minLeft: Math.round(Math.min(...buttons.map(rect => rect.left))) } : null
})
check(!!footer && footer.addLeft === footer.minLeft, `欄位設定的「＋ 新增欄位」在按鈕列最左邊（${footer ? `${footer.addLeft} / ${footer.minLeft}` : '不在按鈕列'}）`)
await close()
await page.goto(`${base}/watchlist`, { waitUntil: 'networkidle', timeout: 180000 }); await hydrated(); await page.waitForTimeout(2000)
await open(page.getByRole('button', { name: '欄位設定' }).first(), '觀察清單的欄位設定')
await close()

await browser.close()
if (failures) { console.log(`\n${failures} 項失敗`); process.exit(1) }
console.log('\n全部通過')
