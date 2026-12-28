// 要登入的檢查腳本共用。帳密是 .env 的 A11Y_TEST_EMAIL／A11Y_TEST_PASSWORD，所以腳本用 node --env-file=.env 跑。
// check-login.mjs 驗的就是登入本身，自己走一遍，不用這裡。

// 登入框已經開著：用電子郵件登入，等到登入完成
export async function signInWithEmail(page, email = process.env.A11Y_TEST_EMAIL, password = process.env.A11Y_TEST_PASSWORD) {
  const dialog = page.locator('.login-dialog')
  await dialog.getByRole('button', { name: '使用電子郵件登入' }).click({ timeout: 30000 })
  await dialog.locator('input[name="email"]').fill(email)
  await dialog.locator('input[name="password"]').fill(password)
  await dialog.getByRole('button', { name: '登入', exact: true }).click()
  // attached 不是 visible：手機上頭像連結收在功能選單裡，平常不顯示
  await page.locator('.user-menu-button__trigger').first().waitFor({ state: 'attached', timeout: 60000 })
  await page.locator('.post-login-loader').waitFor({ state: 'hidden', timeout: 60000 }).catch(() => {})
}

// 登入一次，回傳帶得走的登入狀態（storageState，含 IndexedDB 裡的 Firebase 身分），之後每個 context 帶著它開。
// prepare(context)：開頁之前先掛好這支腳本的攔截（假資料、擋寫入）
export async function signedInState(browser, base, prepare) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await prepare(context)
  const page = await context.newPage()
  await page.goto(`${base}/calendar`, { waitUntil: 'networkidle', timeout: 180000 })
  // 要等 hydration 完：SSR 的「登入」按鈕在那之前點了沒反應（2026-10-08 第一次實跑卡在這裡）
  await page.waitForFunction(() => window.useNuxtApp?.().isHydrating === false, null, { timeout: 60000 })
  await page.waitForTimeout(500)
  await page.locator('button[title="登入"]:visible').first().click()
  await signInWithEmail(page)
  // 已經回答過 Cookie 同意的會員：新的瀏覽器都會跳底部的同意橫幅，它換行變高也算位移，也會蓋住貼底的按鈕
  await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
  const state = await context.storageState({ indexedDB: true })
  await context.close()
  return state
}
