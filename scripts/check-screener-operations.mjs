// 篩選器的「操作」檢查：走過一遍使用者真的會做的動作，每一步斷言 DOM 上看得見的結果。
// 用 `node scripts/check-screener-operations.mjs` 對著跑起來的 `pnpm run dev`
//（BASE / SCREENER_OPS_WIDTH 可覆寫）。
//
// 為什麼要有這一支（2026-10-02 寫）：`app/composables/screener/useScreenerTabs.ts` 有 1410 行、
// 回傳 48 個符號，而它大部分的行為**完全沒有任何東西在驗**。既有的瀏覽器檢查對 /screener 只有 8 條
// 斷言（訪客頁籤、結果列、query 清掉、沒有 page error ×2 組），完全沒碰到條件編輯、區間編輯器、
// 排序、類股範圍、載入更多。那些行為現在就沒被驗，不管要不要重構都該補。
//
// ## 這一支**沒有**覆蓋什麼，以及為什麼（實測出來的，不是省略）
//
// 全程以訪客身分跑，不登入。/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc 會給訪客一個頁籤（刻意的設計：條件頁的深層
// 連結要讓沒登入的人也能用），所以條件、排序、類股、載入更多都走得完。
//
// 但 2026-10-02 實測發現**所有「建立」路徑都有登入閘門**（useScreenerTabs 的 openNewTabDialog、
// addTab、addTemplateTab、openNewColumnPresetDialog、addColumnPresetOption 都會 `openLogin()`）：
// 訪客按 + 跳出來的是登入對話框，不是新分頁。改名／刪除／排序本身沒有閘門，但訪客只有一個頁籤、
// 一個欄位預設，所以沒有東西可以排序、也沒有第二個預設可以切換。
//
// 於是**頁籤 CRUD 與欄位預設 CRUD 不在這一支的覆蓋範圍內**，那需要一個登入的 session。
// 這件事對重構有直接影響：要拆 useScreenerTabs 的話，那兩個叢集是這張安全網照不到的地方，
// 只有 `nuxt typecheck`（會抓到任何漏掉的符號）在保護。
//
// 閘門本身是測得到的，而且值得測——它是真的行為，重構打壞了會變成「訪客按了沒反應」。
//
// ## 跑法
//
// **每一次操作都會對 業務中台 發一次真的查詢（約 2 秒）**，所以這一支本來就慢，而且它自己就是負載。
// 跟 check-hub-pages 的兩個 screener 子測試一樣，上游在負載下會回 502（業務中台 的
// ANALYSIS_SERVICE_TIMEOUT_MS = 10_000，而這台機器上三個服務共用同一個本機上游），所以：
//   - 每一個失敗訊息都帶上「業務中台 回什麼」，不然分不出上游拒答與我們改壞
//   - 不要跟 check-stock-pages 串著跑，也不要在它跑的時候做別的事（連手動開一個 /screener 都算）
import { chromium } from 'playwright'

const baseUrl = process.env.BASE ?? 'http://localhost:3000'
const width = Number(process.env.SCREENER_OPS_WIDTH ?? 1440)

const failures = []
const upstream = []

function expect(step, name, ok, detail = '') {
  const line = `${step} ${name}${detail ? ` (${detail})` : ''}`
  if (ok) {
    console.log(`  ok   ${line}`)
  } else {
    const status = upstream.length ? `業務中台 回 ${upstream.join('/')}` : '業務中台 沒被呼叫'
    failures.push(`${line}  [${status}]`)
    console.log(`  FAIL ${line}  [${status}]`)
  }
}

// 等條件出現、不要等固定秒數，而且把等了多久印出來——那是 check-hub-pages 的註解花了好幾輪才定下
// 來的做法：固定秒數遲早變成假失敗，而光禿禿的 `(0)` 分不出「沒等夠」與「真的空」。
async function waitFor(locator, timeout = 30000) {
  const start = Date.now()
  const ok = await locator.waitFor({ state: 'visible', timeout }).then(() => true).catch(() => false)
  return { ok, ms: Date.now() - start }
}

// 結果表格重跑查詢之後「有沒有變」要比對內容，不是等時間。列數 + 第一列的代號就足夠：
// 兩者都沒變而查詢真的重跑了，那表示這個操作沒有效果，正是要抓的東西。
async function rowsSignature(page) {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('.el-table__body tbody tr')]
    return { count: rows.length, first: rows[0]?.querySelector('td')?.textContent?.trim() ?? '' }
  })
}

async function waitForRowsChange(page, before, timeout = 45000) {
  const start = Date.now()
  let now = before
  while (Date.now() - start < timeout) {
    now = await rowsSignature(page)
    if (now.count !== before.count || now.first !== before.first) return { changed: true, ms: Date.now() - start, now }
    await page.waitForTimeout(500)
  }
  return { changed: false, ms: Date.now() - start, now }
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width, height: 1000 } })
// 正式建置設了 GA 就會問 Cookie，橫幅會擋住彈窗底部的按鈕（同 check-reload-flash）
await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: baseUrl }])
const page = await context.newPage()

const pageErrors = []
page.on('pageerror', error => pageErrors.push(String(error).slice(0, 160)))
// 送出的查詢內容（換期別要看真的送了哪個欄位）
const sentBodies = []
// 還沒回來的查詢：伺服器慢的時候，前一步的回應會晚到，被算成下一步發的
let queriesInFlight = 0
const isQuery = request => request.method() === 'POST' && request.url().includes('/screener')
// 查詢送出的時間：膠囊的 × 要馬上查（2026-11-09，使用者：「電腦版刪除條件時 似乎不會馬上更新」，原本等 0.6 秒）
const querySentAt = []
page.on('request', (request) => { if (isQuery(request)) { queriesInFlight++; querySentAt.push(Date.now()) } })
for (const event of ['requestfinished', 'requestfailed']) page.on(event, (request) => { if (isQuery(request)) queriesInFlight-- })
// 等這一步的查詢回來：固定等幾秒的話，伺服器一慢就誤報成沒發
const queryAnswered = async (since) => {
  for (const start = Date.now(); Date.now() - start < 20000 && upstream.length <= since;) await new Promise(resolve => setTimeout(resolve, 200))
}
page.on('response', response => {
  if (response.request().method() !== 'POST' || !response.url().includes('/screener')) return
  upstream.push(response.status())
  sentBodies.push(response.request().postData() ?? '')
})

// 2026-10-15 起兩排分頁換成「我的篩選」「顯示欄位」兩組選單（ScreenerPresetSelect，三組篩選共用）
const savedGroup = page.getByRole('group', { name: '我的篩選' })
const columnGroup = page.getByRole('group', { name: '顯示欄位' })
const loginDialog = page.locator('[aria-label="登入"]')
const selectedName = group => group.locator('.el-select__selected-item:not(.is-hidden)').first().textContent().then(text => text?.trim() ?? '')

async function closeLogin() {
  await loginDialog.locator('.el-dialog__headerbtn').first().click().catch(() => page.keyboard.press('Escape'))
  await page.waitForTimeout(1000)
}

await page.goto(`${baseUrl}/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc`, { waitUntil: 'load', timeout: 180000 })
const firstRow = await waitFor(page.locator('.el-table__body tbody tr').first(), 90000)
expect('載入', '訪客從範本拿到結果列', firstRow.ok, `${firstRow.ms}ms`)
if (!firstRow.ok) {
  console.log('\n第一列沒出現，後面的操作都沒有意義，提前結束。')
  console.log(`業務中台 的 POST /screener 回應：${upstream.join(', ') || '（沒有）'}`)
  console.log(`\nFAILURES:\n  ${failures.join('\n  ')}`)
  await browser.close()
  process.exit(1)
}
await page.waitForTimeout(1500)

// ── 1. 訪客的登入閘門 ────────────────────────────────────────────────────────
// 建立路徑對訪客應該開登入對話框、而且**不要**偷偷建出一組（建了就會變成選單上目前選的那一組）。
for (const [label, group, addName] of [['我的篩選', savedGroup, '新增篩選'], ['顯示欄位', columnGroup, '新增欄位組合']]) {
  const before = await selectedName(group)
  await group.getByRole('button', { name: addName }).click()
  const opened = await waitFor(loginDialog, 10000)
  expect('登入閘門', `訪客按「${label}」的 ＋新增 會開登入`, opened.ok, `${opened.ms}ms`)
  await closeLogin()
  expect('登入閘門', `而且沒有偷建一組（${label}）`, await selectedName(group) === before, before)
}

// ── 2. 訪客的那一組是「未儲存」：名稱是範本名、後面標未儲存，「存成我的篩選」對訪客是登入 ─────────────
// （2026-10-15 之前訪客可以就地改名；現在未儲存的那一組不能管理，存起來之後才能改名）
{
  const name = await selectedName(savedGroup)
  expect('未儲存', '訪客那一組標「未儲存」', name.endsWith('（未儲存）'), name)
  await savedGroup.getByRole('button', { name: '存成我的篩選' }).click()
  const opened = await waitFor(loginDialog, 10000)
  expect('未儲存', '訪客按「存成我的篩選」會開登入', opened.ok, `${opened.ms}ms`)
  await closeLogin()
}

// ── 3. 條件：加 → 挑指標 → 設區間 → 結果換一批 → 移除 ───────────────────────
{
  const pillsBefore = await page.locator('.screener-shell__setup .condition-pill').count()
  await page.locator('.screener-filters__add-slot').first().click()
  // 2026-10-07 起選指標與設定範圍在同一個面板（ScreenerConditionPanel，el-dialog .condition-panel）
  const picker = await waitFor(page.locator('.condition-panel .indicator-dialog'), 15000)
  expect('條件', '按新增條件會開指標挑選器', picker.ok, `${picker.ms}ms`)

  if (picker.ok) {
    const categories = await page.locator('.indicator-dialog__category').count()
    expect('條件', '挑選器有分類', categories >= 5, `${categories} 類`)
    const metrics = await page.locator('.indicator-dialog__metric').count()
    expect('條件', '挑選器有指標', metrics > 0, `${metrics} 支`)

    // 分類底下的小標（2026-12-22，數據中台的 section）：名稱與順序照型錄，換分類清單回到第一支
    const catalog = await (await fetch(`${baseUrl}/api/hub/filter-schema`)).json()
    const sectioned = catalog.categories.filter(category => category.sections)
    expect('條件', '型錄有帶小標的分類', sectioned.length > 0, sectioned.map(category => category.name).join('、'))
    for (const category of sectioned) {
      await page.locator('.indicator-dialog__metrics').evaluate((list) => { list.scrollTop = 600 })
      await page.locator('.indicator-dialog__category', { hasText: category.name }).click()
      await page.waitForTimeout(200)
      const shown = await page.locator('.indicator-dialog__section').allTextContents()
      const top = await page.locator('.indicator-dialog__metrics').evaluate(list => list.scrollTop)
      expect('條件', `「${category.name}」的小標照型錄的順序`, shown.length > 1 && shown.join() === category.sections.filter(name => shown.includes(name)).join() && top === 0, `${shown.join('、')}；捲動 ${top}`)
    }

    // 個股輪廓只在打字搜尋時出現（2026-12-22，使用者：「從型錄中隱藏，讓它只有打字搜尋時會顯示」）：瀏覽基本資料沒有，搜得到
    await page.locator('.indicator-dialog__category', { hasText: '基本資料' }).click()
    const profileRows = await page.locator('.indicator-dialog__metric-label', { hasText: '個股輪廓' }).count()
    expect('條件', '瀏覽分類時不列個股輪廓', profileRows === 0, `${profileRows} 支`)
    await page.locator('.indicator-dialog__search input').fill('個股輪廓')
    await page.waitForTimeout(400)
    const profileFound = await page.locator('.indicator-dialog__item:visible', { hasText: '個股輪廓' }).count()
    expect('條件', '搜「個股輪廓」找得到面向與整體', profileFound >= 7, `${profileFound} 支`)
    await page.locator('.indicator-dialog__search input').fill('')
    await page.waitForTimeout(300)
    await page.locator('.indicator-dialog__category').first().click()

    // 挑一支數字型的：河流圖的條件是勾選河道，沒有數字框（型錄沒有小標時它排第一）
    const numeric = page.locator('.indicator-dialog__metric', { hasNotText: '河流圖' }).first()
    const picked = (await numeric.locator('.indicator-dialog__metric-label').textContent())?.trim() ?? ''
    await numeric.click()
    await page.waitForTimeout(1200)

    // **挑了欄位之後膠囊數「不該」增加**，那是明文要求的行為，不是漏掉：早期版本按下「新增條件」
    // 就立刻塞一個空白膠囊，使用者指出那讀起來像「已經有一個條件了」。現在挑欄位只產生一個 draft
    // （useScreenerConditionEditor 的 handleSelect），按「完成」才變成真的 slot（commitDraft；2026-11-14 起彈窗裡要按完成才套用）。
    // 我第一版把這條寫成「要多一個」，是我沒讀那段註解。
    const pillsDraft = await page.locator('.screener-shell__setup .condition-pill').count()
    expect('條件', '挑了欄位還不算一個條件（要等值也設好）', pillsDraft === pillsBefore, `${pillsBefore} → ${pillsDraft}`)

    const editor = await waitFor(page.locator('.condition-panel .range-editor'), 15000)
    expect('條件', '選完會接著開區間編輯器', editor.ok, `${editor.ms}ms`)

    let pillsAfter = pillsDraft
    if (editor.ok) {
      //  而不是 ：第一個 input 是**期別選擇器**（el-select、
      // readonly），不是下限。而且數字輸入框有幾個取決於 mode——ScreenerRangeEditor 的
      // above/below/between/outside/equal 各渲染不同的組合，預設 above 只有「起」一個。
      // 我第一版寫死「兩個輸入框」然後去填 index 0，填到的是那個 readonly 的 select。
      const inputs = page.locator('.condition-panel input[role="spinbutton"]')
      const inputCount = await inputs.count()
      expect('條件', '區間編輯器有數字輸入框', inputCount >= 1, `${inputCount} 個（預設 mode 是「以上」，只有「起」）`)
      if (inputCount >= 1) {
        const before = await rowsSignature(page)
        // 下限設成一個大到不可能的數，而不是隨便一個上限：第一版挑到貝他係數、上限給 50，那等於
        // 沒有篩選（beta ≤ 50 全部命中），所以「結果有沒有變」永遠是沒變。用「不可能」的下限就
        // 跟挑到哪一支指標無關——任何數值指標都會變成 0 列，而那是一個明確、可斷言的結果。
        await inputs.first().fill('999999999')
        // 彈窗裡改的要按「完成」才套用（2026-11-14，使用者：「選擇項目 如果是彈窗呈現 就必須要等到按下完成時 才更新 而不是選擇時就更新」；
        // 推翻 10-31「點了以後就要馬上套入」與 11-09 電腦版「改了就反應」）：面板開著，膠囊與結果都不動、不查
        const sentWhileOpen = querySentAt.length
        await page.waitForTimeout(1500)
        const stillBefore = await rowsSignature(page)
        expect('條件', `設好值、還沒按完成：不多一個條件、不查（${picked}）`, await page.locator('.screener-shell__setup .condition-pill').count() === pillsBefore
          && querySentAt.length === sentWhileOpen && stillBefore.count === before.count && stillBefore.first === before.first, `${querySentAt.length - sentWhileOpen} 次查詢`)
        expect('條件', '電腦版面板沒有儲存、取消', !await page.locator('.condition-panel').getByRole('button', { name: /^(儲存|取消)$/ }).count())
        // 設定範圍按 Enter 就是「完成」（2026-11-10，使用者：「設定範圍 輸入數值後按下enter 要 視同儲存」）：面板關掉、寫回條件、馬上查
        const enterAt = Date.now()
        await inputs.first().press('Enter')
        await page.waitForTimeout(800)
        const enterSentAt = querySentAt.find(time => time >= enterAt)
        expect('條件', 'Enter 就是完成：面板關掉', await page.locator('.condition-panel .range-editor').isHidden())
        expect('條件', 'Enter 之後馬上查', enterSentAt !== undefined && enterSentAt - enterAt < 400,
          enterSentAt === undefined ? '0.8 秒內沒有送出查詢' : `${enterSentAt - enterAt}ms 送出`)
        const changed = await waitForRowsChange(page, before)
        const lastStatus = upstream[upstream.length - 1]
        pillsAfter = await page.locator('.screener-shell__setup .condition-pill').count()
        expect('條件', `完成之後多一個條件（${picked}）`, pillsAfter === pillsBefore + 1, `${pillsBefore} → ${pillsAfter}`)
        expect('條件', '不可能的下限按完成後結果變成 0 列', changed.now.count === 0 && lastStatus === 200,
          `${before.count}列/${before.first} → ${changed.now.count}列，業務中台 ${lastStatus}，等了 ${changed.ms}ms`)
        // ×、Esc 丟掉：再打開這個條件改值、按 Esc，膠囊照舊、不查
        const lastPill = page.locator('.screener-shell__setup .condition-pill').last()
        const pillText = (await lastPill.textContent())?.replace(/\s+/g, ' ').trim()
        await lastPill.locator('.condition-pill__value').click()
        const reopened = await waitFor(page.locator('.condition-panel input[role="spinbutton"]').first(), 10000)
        if (reopened.ok) {
          await page.locator('.condition-panel input[role="spinbutton"]').first().fill('1')
          const escAt = Date.now()
          await page.keyboard.press('Escape')
          await page.waitForTimeout(1500)
          expect('條件', 'Esc 丟掉改到一半的值：膠囊照舊、不查', (await lastPill.textContent())?.replace(/\s+/g, ' ').trim() === pillText && !querySentAt.some(time => time >= escAt),
            `${pillText} → ${(await lastPill.textContent())?.replace(/\s+/g, ' ').trim()}`)
        } else expect('條件', '再打開條件的設定範圍', false)
      } else {
        await page.keyboard.press('Escape')
        await page.waitForTimeout(800)
      }
    }

    // 移除剛剛加的那一個，範本原本的條件要留著——不然就變成「零條件」，而 業務中台 對沒有 filter 的
    // 請求回 400（實測訊息是 "At least one filter is required"），結果也是 0 列，兩種 0 混在一起
    // 就分不出來了。
    const beforeRemove = await rowsSignature(page)
    const removedAt = Date.now()
    await page.locator('.screener-shell__setup .condition-pill').last().locator('.condition-pill__remove').click()
    await page.waitForTimeout(1500)
    const pillsNow = await page.locator('.screener-shell__setup .condition-pill').count()
    expect('條件', '移除後膠囊少一個', pillsNow === pillsAfter - 1, `${pillsAfter} → ${pillsNow}`)
    const removeSentAt = querySentAt.find(time => time >= removedAt)
    expect('條件', '按 × 馬上查，不等 0.6 秒', removeSentAt !== undefined && removeSentAt - removedAt < 400,
      removeSentAt === undefined ? '1.5 秒內沒有送出查詢' : `${removeSentAt - removedAt}ms 送出`)
    const back = await waitForRowsChange(page, beforeRemove, 30000)
    const backStatus = upstream[upstream.length - 1]
    expect('條件', '移除條件後結果回來', back.now.count > 0 && backStatus === 200,
      `${beforeRemove.count}列 → ${back.now.count}列/${back.now.first}，業務中台 ${backStatus}，等了 ${back.ms}ms`)
  }
}

// ── 3b. 換期別（2026-10-21，使用者：「篩選條件 要可以 調整區間 比如單季 變成 TTM」）──────────────────────────
// periodSiblingsOf 原本只留跟條件同 field.name 的欄位，而 field.name 就是期別代碼，所以範圍編輯器的期別切換從來沒出現過
{
  await page.locator('.screener-filters__add-slot').first().click()
  const picker = await waitFor(page.locator('.condition-panel .indicator-dialog'), 15000)
  if (picker.ok) {
    // 搜全名：改名成 ROE 之後（2026-10-31，使用者「一律改用 ROE」）靠型錄的搜尋別名找到；點的是名稱剛好是 ROE（改名前是全名）的那一支，
    // 不是「五年加權平均 ROE」
    await page.locator('.condition-panel .indicator-dialog__search input').fill('股東權益報酬率')
    await page.waitForTimeout(600)
    await page.locator('.indicator-dialog__item').filter({ has: page.locator('.indicator-dialog__item-label', { hasText: /^(ROE|股東權益報酬率)$/ }) }).first().click()
    const editor = await waitFor(page.locator('.condition-panel .range-editor'), 15000)
    // 期別是分段切換（2026-11-29 設定範圍方案 A；之前是 .hub-chip 晶片）
    const periods = page.locator('.condition-panel .range-editor__periods .el-radio-button')
    const labels = (await periods.allTextContents()).map(text => text.trim())
    expect('換期別', 'ROE 可以換單季、近四季、年度', editor.ok && ['單季', '近四季', '年度'].every(label => labels.includes(label)), labels.join('／') || '沒有期別按鈕')
    if (labels.includes('單季')) {
      const quarter = periods.filter({ hasText: '單季' })
      await quarter.click()
      await page.waitForTimeout(300)
      expect('換期別', '按「單季」就換過去', await quarter.locator('input').isChecked())
      const sent = sentBodies.length
      // 同上一段：輸入框按 Enter 就是「完成」，面板關掉、馬上查
      const input = page.locator('.condition-panel input[role="spinbutton"]').first()
      await input.fill('0')
      await input.press('Enter')
      const sentPeriod = () => sentBodies.slice(sent).some(body => body.includes('"roe.Q"'))
      const start = Date.now()
      while (!sentPeriod() && Date.now() - start < 30000) await page.waitForTimeout(300)
      const pillText = (await page.locator('.screener-shell__setup .condition-pill').last().textContent())?.replace(/\s+/g, ' ').trim() ?? ''
      expect('換期別', '膠囊寫「單季」', pillText.includes('單季'), pillText)
      expect('換期別', '送出的條件是 roe.Q', sentPeriod(), `${sentBodies.length - sent} 次查詢`)
      await page.locator('.screener-shell__setup .condition-pill').last().locator('.condition-pill__remove').click()
      await page.waitForTimeout(1500)
    } else {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(800)
    }
  }
}

// ── 3b2. 英文搜尋（2026-10-21，使用者：「新增欄位彈窗 希望用英文也可以搜尋 比如用PBR 可以撈出 淨值比 河道 位置」）：衍生指標繼承
// 母指標的縮寫（pbRatio 的 PBR → pbRatioRiverBand）；虛詞不算，搜 PER 不會撈出「… Per Share」 ───────────────────────────
{
  await page.locator('.screener-filters__add-slot').first().click()
  const picker = await waitFor(page.locator('.condition-panel .indicator-dialog'), 15000)
  if (picker.ok) {
    const search = page.locator('.condition-panel .indicator-dialog__search input')
    const found = async (query) => {
      await search.fill(query)
      await page.waitForTimeout(500)
      return (await page.locator('.condition-panel .indicator-dialog__item').allTextContents()).map(text => text.trim())
    }
    const pbr = await found('PBR')
    // 搜尋時只有一個結果清單（2026-12-07，使用者：「中分類只對應一個小分類，在手機版使用就顯得無意義」）：分類與指標兩個清單藏起來，結果不重複
    const lists = await page.evaluate(() => ['category', 'metric', 'item'].map(kind => [...document.querySelectorAll(`.condition-panel .indicator-dialog__${kind}`)].filter(el => el.getClientRects().length).length))
    expect('搜尋', '搜尋時只剩結果清單、一支一列', lists[0] === 0 && lists[1] === 0 && lists[2] === pbr.length && new Set(pbr).size === pbr.length, `分類 ${lists[0]}、指標 ${lists[1]}、結果 ${lists[2]} 列`)
    expect('英文搜尋', 'PBR 找得到淨值比河流圖', pbr.some(name => name.endsWith('淨值比河流圖')) && pbr.some(name => name.endsWith('股價淨值比')), pbr.join('、'))
    // 英文名 2026-10-22 補齊後，Non-Performing Loan Ratio、Personnel Expense per Share 也是 per 開頭：查詢是縮寫的開頭就只比對縮寫
    const per = await found('per')
    expect('英文搜尋', 'per 只找到本益比那一組', per.includes('本益比河流圖') && !per.some(name => name.startsWith('每股') || name.includes('逾期放款')), per.join('、'))
    const psr = await found('PSR')
    expect('英文搜尋', 'PSR 用代碼找得到股價營收比', psr.includes('股價營收比') && psr.includes('股價營收比河流圖'), psr.join('、'))
    // 只在上游搜尋別名裡的叫法（searchAliases，analysis-ts 9236756d）：縮寫與中文俗稱
    // 產業 → 類股：前端自己加的指標，別名寫在指標本身（withSectorCondition）
    for (const [query, name] of [['GM', '毛利率'], ['CCC', '現金轉換循環'], ['配息月份', '除權息月份'], ['產業', '類股']]) {
      const hits = await found(query)
      expect('別名搜尋', `${query} 找得到${name}`, hits.includes(name), hits.join('、'))
    }
    await page.keyboard.press('Escape')
    await page.waitForTimeout(800)
  }
}

// ── 3c. 市場別（2026-10-21，使用者：「選擇篩選指標 要加上上市興櫃的市場別」）：第一支值是字串代碼的類別型條件（sii／otc／rotc，
// analysis-ts 95995ae7、業務中台 2439873），河道位置的值是整數 ─────────────────────────────────────────────
{
  await page.locator('.screener-filters__add-slot').first().click()
  const picker = await waitFor(page.locator('.condition-panel .indicator-dialog'), 15000)
  if (picker.ok) {
    await page.locator('.condition-panel .indicator-dialog__search input').fill('市場別')
    await page.waitForTimeout(600)
    const metric = page.locator('.indicator-dialog__item', { hasText: '市場別' }).first()
    expect('市場別', '選擇篩選指標找得到市場別', await metric.count() === 1)
    if (await metric.count()) {
      await metric.click()
      // 選項找標籤（el-checkbox 原生的 input 是透明、0 大小，等「看得見」永遠等不到）
      const options = page.locator('.condition-panel .range-editor__option')
      const shown = await waitFor(options.first(), 15000)
      const labels = (await options.allTextContents()).map(text => text.trim())
      expect('市場別', '第二步是上市、上櫃、興櫃三個選項', shown.ok && labels.join('／') === '上市／上櫃／興櫃', labels.join('／'))
      const sent = sentBodies.length
      const pillsBefore = await page.locator('.screener-shell__setup .condition-pill').count()
      if (labels.includes('興櫃')) await options.filter({ hasText: '興櫃' }).click()
      // 等的是帶這個條件的那一次，不是下一次：先送出去的可能是別的查詢（換條件前排進去的下一頁）
      const sentCondition = () => sentBodies.slice(sent).some(body => body.includes('"market.EOD"') && body.includes('"rotc"'))
      // 勾了選項還不算（2026-11-14，使用者：「選擇項目 如果是彈窗呈現 就必須要等到按下完成時 才更新 而不是選擇時就更新」）：按「完成」才套用
      await page.waitForTimeout(1500)
      expect('市場別', '勾選、還沒按完成：不多一個條件、不查', !sentCondition() && await page.locator('.screener-shell__setup .condition-pill').count() === pillsBefore)
      await page.locator('.condition-panel').getByRole('button', { name: '完成' }).click()
      const start = Date.now()
      while (!sentCondition() && Date.now() - start < 30000) await page.waitForTimeout(300)
      const added = await page.locator('.screener-shell__setup .condition-pill').count() === pillsBefore + 1
      const pillText = added ? (await page.locator('.screener-shell__setup .condition-pill').last().textContent())?.replace(/\s+/g, ' ').trim() ?? '' : '沒有多出條件'
      // 只有每日一個期別，膠囊不寫「每日」（ScreenerConditionPill 的 NON_INFORMATIVE_SOLE_PERIODS）
      expect('市場別', '膠囊寫「市場別 包含 興櫃」', pillText.replace(/\s/g, '') === '市場別包含興櫃', pillText)
      expect('市場別', '送出 market.EOD 的字串值 rotc', sentCondition(), `${sentBodies.length - sent} 次查詢、業務中台 ${upstream.at(-1)}`)
      // 只移除剛加的那一顆：沒加成功時移除最後一顆會刪到範本原本的條件，後面的排序與載入更多就全部跟著錯
      if (added) {
        await page.locator('.screener-shell__setup .condition-pill').last().locator('.condition-pill__remove').click()
        await page.waitForTimeout(1500)
      }
    } else {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(800)
    }
  }
}

// ── 4. 排序 ──────────────────────────────────────────────────────────────────
// 兩種排序都要驗，因為它們走完全不同的路：
//   - 指標欄位是**後端**排序（sortable="custom"，emit 給 changeSort，重發一次查詢）
//   - 股價是**前端**排序（指標型錄外的欄位，業務中台 的 sortField 驗證看不到它——2026-10-02 實測
//     送 sortField: "stock.price" 會回 400，表格整個變空。見 SharedMetricTable 的註解）
//
// 「第一列換人」單獨當斷言是不夠的：表格變成**空的**也會讓第一列「變了」，而那正是修掉的那個 bug
// 的症狀。所以後端那條要同時要求列數仍然大於 0 且 業務中台 回 200。
{
  const headerIndex = async label => page.evaluate(text =>
    [...document.querySelectorAll('.el-table__header th')].findIndex(th => th.querySelector('.cell')?.textContent?.trim().startsWith(text)), label)
  const sortable = page.locator('.el-table__header th.is-sortable')
  expect('排序', '表頭有可排序欄位', await sortable.count() >= 3, `${await sortable.count()} 欄`)
  // 2026-10-22 起點表頭打開欄位選單（SharedColumnMenu），排序在選單裡選；點表頭本身不排序（2026-12-15 改過三排分段鈕，12-21 換回清單）
  const sortVia = async (index, direction) => {
    await page.locator('.el-table__header th').nth(index).locator('.screener-result-table__head').click()
    const menu = page.locator('.column-menu:visible')
    await menu.waitFor({ timeout: 5000 })
    await menu.getByRole('menuitem', { name: new RegExp(direction) }).click()
  }

  // 後端排序。el-table 的 sort 事件到查詢回來之間有 debounce，所以等的是「列變了」而不是固定秒數。
  // 普通股的總覽 2026-11-26 起是交易所版的本益比（範本改用交易所版），欄名「交易所 本益比」
  const metricColumn = '交易所 本益比'
  const metricIndex = await headerIndex(metricColumn)
  if (metricIndex >= 0) {
    const before = await rowsSignature(page)
    const postsBefore = upstream.length
    await sortVia(metricIndex, '由小到大')
    const changed = await waitForRowsChange(page, before)
    const sent = upstream.length > postsBefore
    const lastStatus = upstream[upstream.length - 1]
    expect('排序', `依「${metricColumn}」是後端排序`, sent && lastStatus === 200,
      `發了 ${upstream.length - postsBefore} 次請求，最後 ${lastStatus}`)
    expect('排序', `依「${metricColumn}」排序後還有結果`, changed.changed && changed.now.count > 0,
      `${before.count}列/${before.first} → ${changed.now.count}列/${changed.now.first}，等了 ${changed.ms}ms`)
  } else {
    expect('排序', `找得到「${metricColumn}」欄`, false)
  }

  // 前端排序：股價。要驗的是「真的排好了」而不只是「變了」——第一版只改了 sortable 沒配
  // sort-method，表頭標著 descending 但順序是亂的（el-table 預設拿 prop 當 row 的鍵去讀，
  // 而值其實在 row.values[field].value）。所以這裡直接量單調性。
  const priceIndex = await headerIndex('收盤價')
  if (priceIndex >= 0) {
    // 先等列數穩定、查詢都回來：表格現在最高一個螢幕（2026-10-15），20 列剛好碰到底，無限捲動會自己再載一頁——那不是排序發的請求
    for (let stable = 0, last = -1; stable < 4;) {
      const count = await page.locator('.el-table__body tbody tr').count()
      stable = count === last && !queriesInFlight ? stable + 1 : 0
      last = count
      await page.waitForTimeout(500)
    }
    const postsBefore = upstream.length
    await sortVia(priceIndex, '由大到小')
    await page.waitForTimeout(2500)
    const values = await page.evaluate(idx => [...document.querySelectorAll('.el-table__body tbody tr')]
      .map(tr => Number(tr.querySelectorAll('td')[idx]?.textContent?.trim().replaceAll(',', ''))), priceIndex)
    // 沒有股價的列（—）照設計沉到最底（SharedMetricTable 的 sortMethodFor），不算亂序；有價的那一段要遞減
    const priced = values.filter(Number.isFinite)
    const descending = priced.every((value, i) => i === 0 || priced[i - 1] >= value)
      && values.slice(priced.length).every(value => !Number.isFinite(value))
    expect('排序', '依「股價」是前端排序（不發請求）', upstream.length === postsBefore,
      `多發了 ${upstream.length - postsBefore} 次`)
    expect('排序', '依「股價」真的排成遞減、而且列沒有消失', descending && values.length > 0,
      `${values.length} 列（${values.length - priced.length} 列沒有股價），前 5：${values.slice(0, 5).join(' / ')}`)
  } else {
    expect('排序', '找得到「股價」欄', false)
  }
}

// ── 4b. 表頭換期別（2026-12-10，使用者：「篩選結果 表頭 現在有排序的功能，可以加上變更範圍的功能嗎? 比如 河流圖(5年) 改成 河流圖(1年)」）──
// ROE（近四季）在表頭選單換成年度：同一個位置換成 roe.FY，重查送 roe.FY、不再送 roe.TTM
{
  const head = page.locator('.screener-result-table__head[data-field="roe.TTM"]')
  if (await head.count()) {
    const position = await page.locator('.screener-result-table__head').evaluateAll(els => els.map(el => el.dataset.field).indexOf('roe.TTM'))
    await head.click()
    const menu = page.locator('.column-menu:visible')
    await menu.waitFor({ timeout: 5000 })
    // 期別那幾項的名字前面有看不見的「期別：」
    const periods = await menu.locator('[role="menuitem"]', { hasText: '期別' }).count()
    const sent = sentBodies.length
    await menu.locator('[role="menuitem"]', { hasText: '年度' }).click()
    await page.waitForTimeout(3000)
    const fields = await page.locator('.screener-result-table__head').evaluateAll(els => els.map(el => el.dataset.field))
    const bodies = sentBodies.slice(sent)
    expect('表頭換期別', '表頭選單列出 ROE 的期別', periods >= 2, `${periods} 個`)
    expect('表頭換期別', 'ROE 換成年度：同一個位置、重查送 roe.FY 不送 roe.TTM', fields[position] === 'roe.FY' && !fields.includes('roe.TTM') && bodies.some(body => body.includes('"roe.FY"')) && !bodies.some(body => body.includes('"roe.TTM"')),
      `第 ${position + 1} 欄是 ${fields[position]}，${bodies.length} 次查詢`)
  } else {
    expect('表頭換期別', '找得到 ROE（近四季）欄', false)
  }
}

// ── 5. 載入更多 ──────────────────────────────────────────────────────────────
// **排在縮小類股之前**：類股一限定就可能只剩幾列、本來就沒有下一頁，那時這一段會無意義地失敗。
{
  const before = await page.locator('.el-table__body tbody tr').count()
  // 哨兵與「沒有更多結果」那句**共用基礎 class**，結束狀態只多一個 --end——所以要排除它，
  // 不然 count() 永遠是 1，連「已經沒有下一頁」都會被當成「有哨兵」而硬等 45 秒。
  const sentinel = page.locator('.screener-result-table__load-more:not(.screener-result-table__load-more--end)')
  if (await sentinel.count()) {
    const start = Date.now()
    let after = before
    while (Date.now() - start < 45000) {
      await sentinel.first().scrollIntoViewIfNeeded().catch(() => {})
      after = await page.locator('.el-table__body tbody tr').count()
      if (after > before) break
      await page.waitForTimeout(600)
    }
    expect('載入更多', '捲到底會多載一頁', after > before, `${before} → ${after} 列，等了 ${Date.now() - start}ms`)
  } else {
    console.log(`  skip 載入更多 這批結果沒有下一頁（${before} 列）`)
  }
}

// ── 6. 類股範圍（放最後：它會把結果縮到只剩幾列）──────────────────────────────────────────────────────────────
// 2026-10-15 起類股是一個類別型條件（挑選面板裡的「類股」分類），不再是條件區旁邊另一組選單
{
  await page.locator('.screener-filters__add-slot:visible').first().click()
  await waitFor(page.locator('.condition-panel .indicator-dialog'), 15000)
  await page.getByRole('textbox', { name: '搜尋指標名稱' }).fill('類股')
  const item = page.locator('.condition-panel .indicator-dialog__item').first()
  const found = await waitFor(item, 10000)
  expect('類股', '挑選面板有「類股」', found.ok)
  if (found.ok) {
    await item.click()
    const options = page.locator('.condition-panel .range-editor__option')
    const shown = await waitFor(options.first(), 10000)
    const count = shown.ok ? await options.count() : 0
    expect('類股', '列出可以勾的類股', count >= 10, `${count} 個`)
    if (count) {
      // 2026-10-19 加強：原本只比「列數或第一列變了沒」，前一段（載入更多）晚到的結果就能讓它過（實測包含水泥工業時
      // 「40 列 → 60 列、第一列都是 3363」）。改成等帶類股範圍的那一個請求回來，再比「符合上述條件 N 檔」
      const screenerPost = (key) => response => response.request().method() === 'POST' && new URL(response.url()).pathname.endsWith('/screener')
        && (JSON.parse(response.request().postData() ?? '{}')[key]?.length ?? 0) > 0
      const countNow = async () => {
        const text = (await page.locator('.screener-shell__count').first().textContent()) ?? ''
        return /搜尋中/.test(text) ? null : Number(text.replace(/[^0-9]/g, '')) || null
      }
      // 連續兩次讀到同一個數字才算（請求回來之後畫面還要一拍才換）
      const settledCount = async () => {
        let last = null
        for (let i = 0; i < 40; i++) {
          const now = await countNow()
          if (now !== null && now === last) return now
          last = now
          await page.waitForTimeout(500)
        }
        return last
      }
      const allCount = await settledCount()
      const optionText = (await options.first().textContent())?.trim() ?? ''
      // 勾選清單在名稱後面列家數（「水泥工業7 家」，家是給讀屏器的），膠囊只寫名稱
      const name = optionText.replace(/\d+ 家$/, '')
      await options.first().click()
      const included = page.waitForResponse(screenerPost('sectorCodes'), { timeout: 30000 }).catch(() => null)
      await page.getByRole('button', { name: '完成' }).click()
      const pill = await waitFor(page.locator('.condition-pill__value', { hasText: `包含 ${name}` }), 10000)
      expect('類股', `膠囊寫「類股：包含 ${name}」`, pill.ok)
      expect('類股', '送出 sectorCodes', !!(await included))
      const includeCount = await settledCount()
      expect('類股', `只看「${name}」之後檔數變少（${allCount} → ${includeCount} 檔）`, includeCount !== null && allCount !== null && includeCount < allCount)

      // 2026-10-19：一組只有一個類股條件（以前第二顆看得到、送出時卻被忽略）。再從面板選一次類股，打開的是原本那一個、
      // 勾選還在；切成「排除」之後膠囊還是一顆，送出的是 excludeSectorCodes，檔數變多
      await page.locator('.screener-filters__add-slot:visible').first().click()
      await waitFor(page.locator('.condition-panel .indicator-dialog'), 15000)
      await page.getByRole('textbox', { name: '搜尋指標名稱' }).fill('類股')
      await page.locator('.condition-panel .indicator-dialog__item').first().click()
      await waitFor(options.first(), 10000)
      const checked = (await page.locator('.condition-panel .range-editor__option.is-checked').allTextContents()).map(text => text.trim())
      expect('類股', '再選一次類股，打開的是原本那一個（勾選還在）', checked.length === 1 && checked[0] === optionText, checked.join('、'))
      await page.locator('.condition-panel .range-editor__include').getByText('排除').click()
      const excludedRequest = page.waitForResponse(screenerPost('excludeSectorCodes'), { timeout: 30000 }).catch(() => null)
      await page.getByRole('button', { name: '完成' }).click()
      const excluded = await waitFor(page.locator('.condition-pill__value', { hasText: `排除 ${name}` }), 10000)
      expect('類股', `改成排除：膠囊寫「類股：排除 ${name}」`, excluded.ok)
      const sectorPills = await page.locator('.condition-pill__field', { hasText: /^類股$/ }).count()
      expect('類股', '類股條件還是只有一個', sectorPills === 1, `${sectorPills} 個`)
      const body = JSON.parse((await excludedRequest)?.request().postData() ?? '{}')
      expect('類股', '送出 excludeSectorCodes、沒有 sectorCodes', body.excludeSectorCodes?.length === 1 && !body.sectorCodes, JSON.stringify({ sectorCodes: body.sectorCodes, excludeSectorCodes: body.excludeSectorCodes }))
      const excludeCount = await settledCount()
      expect('類股', `排除「${name}」之後檔數變多（只看 ${includeCount} → 排除 ${excludeCount} 檔）`, excludeCount !== null && includeCount !== null && excludeCount > includeCount)
    }
  }
  // 條件也是欄位（2026-10-22「篩選指標 與 欄位 應該要有非常多重疊才對」）：新增欄位的面板也找得到類股。只看不選
  await page.getByRole('button', { name: '欄位設定' }).click()
  await page.locator('.column-settings').getByRole('button', { name: '＋ 新增欄位' }).click()
  await waitFor(page.locator('.column-settings .indicator-dialog'), 15000)
  await page.getByRole('textbox', { name: '搜尋指標名稱' }).fill('類股')
  const asColumn = await waitFor(page.locator('.column-settings .indicator-dialog__item', { hasText: /^\s*類股\s*$/ }), 10000)
  expect('類股', '新增欄位也找得到「類股」', asColumn.ok)
  await page.keyboard.press('Escape')
}

// ── 7. 手機 375px（2026-10-07 篩選器重新設計：卡片、排序選單、欄位設定、條件面板、分頁語意）────────
{
  const mobile = await browser.newContext({ viewport: { width: 375, height: 800 } })
  await mobile.addCookies([{ name: 'analytics-consent', value: 'denied', url: baseUrl }])
  const m = await mobile.newPage()
  m.on('pageerror', error => pageErrors.push(`[375] ${error.message}`))
  m.on('response', (response) => {
    if (response.url().includes('/screener') && response.request().method() === 'POST') upstream.push(response.status())
  })
  m.on('request', (request) => { if (isQuery(request)) querySentAt.push(Date.now()) })
  await m.goto(`${baseUrl}/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc`, { waitUntil: 'networkidle' })
  const firstCard = await waitFor(m.locator('.smt-card').first(), 90000)
  expect('手機', '結果是卡片', firstCard.ok, `${firstCard.ms}ms`)

  if (firstCard.ok) {
    const layout = await m.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      tableHidden: getComputedStyle(document.querySelector('.smt-table-view')).display === 'none'
    }))
    expect('手機', '表格藏起來、沒有橫向捲動', layout.tableHidden && layout.overflow <= 1, `overflow ${layout.overflow}`)

    const countText = await m.locator('.screener-shell__count').textContent()
    expect('手機', '顯示並朗讀符合檔數', /符合上述條件 [\d,]+ 檔/.test(countText ?? '') && await m.locator('.screener-shell__count[role="status"]').count() === 1, countText ?? '')

    // 2026-11-01 比照條件（「檢視」面板拿掉）：手機上「顯示欄位」跟「我的篩選」一樣一列、都有「管理」
    const groups = await m.getByRole('group', { name: /^(我的篩選|顯示欄位)$/ }).count()
    expect('手機', '「我的篩選」「顯示欄位」兩組選單都在', groups === 2, `${groups} 組`)
    expect('手機', '「顯示欄位」有管理', await m.getByRole('button', { name: '管理顯示欄位' }).isVisible())

    // 排序選單：選「本益比」→ 後端排序（多一次 POST）。方向鍵一直在：沒選排序時停用，選了本益比是小到大（估值倍數的第一下），
    // 按一下換成大到小、再打一次後端
    const direction = m.locator('.sort-control__direction')
    expect('手機', '沒選排序時方向鍵停用', await direction.isDisabled())
    const requestsBefore = upstream.length
    await m.getByRole('combobox', { name: '排序', exact: true }).selectOption({ label: '交易所 本益比' })
    await queryAnswered(requestsBefore)
    expect('手機', '排序選單選本益比會打後端', upstream.length > requestsBefore && upstream.at(-1) === 200, `多發了 ${upstream.length - requestsBefore} 次`)
    const directionText = await direction.textContent() ?? ''
    expect('手機', '選了本益比，方向是小到大', !await direction.isDisabled() && directionText.includes('小到大'), directionText)
    const requestsBeforeToggle = upstream.length
    await direction.click()
    await queryAnswered(requestsBeforeToggle)
    const toggledText = await direction.textContent() ?? ''
    expect('手機', '按方向鍵換成大到小並打後端', toggledText.includes('大到小') && upstream.length > requestsBeforeToggle && upstream.at(-1) === 200, `${toggledText}，多發了 ${upstream.length - requestsBeforeToggle} 次`)
    expect('手機', '排序後卡片還在', await m.locator('.smt-card').count() > 0)

    // 「欄位 N 個」：貼底面板（比照「篩選條件 N 個」），跟欄位設定一樣是草稿（2026-11-09，使用者：「都改成草稿+儲存」）——面板開著時
    // 卡片不動、移除的那一列直接消失；取消就作廢，按儲存才換
    const labelsBefore = await m.locator('.smt-card').first().locator('dt').allTextContents()
    expect('手機', '表格版面的「欄位設定」藏起來', !await m.locator('.smt-toolbar__settings').isVisible())
    const sheet = m.getByRole('dialog', { name: '欄位' })
    const openColumns = async () => {
      await m.getByRole('button', { name: /^欄位 \d+ 個$/ }).click()
      await waitFor(m.locator('.column-settings__row').first(), 10000)
      // 等打開的動畫跑完（同下面條件面板）
      await m.waitForTimeout(500)
    }
    const cardLabels = () => m.locator('.smt-card').first().locator('dt').allTextContents()
    await openColumns()
    const box = await m.locator('.el-dialog.column-settings--sheet').boundingBox()
    expect('手機', '欄位面板貼在畫面底部', box !== null && Math.abs(box.y + box.height - 800) <= 2, box ? `底 ${Math.round(box.y + box.height)}` : '找不到')
    const settingsRows = await sheet.locator('.column-settings__row').count()
    expect('手機', '欄位面板列出每一欄，底部有取消和儲存', settingsRows === labelsBefore.length && await sheet.getByRole('button', { name: '儲存' }).isVisible() && await sheet.getByRole('button', { name: '取消' }).isVisible(), `${settingsRows} 列 / ${labelsBefore.length} 欄`)
    await sheet.locator('.column-settings__row').first().getByRole('button', { name: /下移/ }).click()
    await sheet.getByRole('button', { name: `移除「${labelsBefore[2]}」` }).click()
    await m.waitForTimeout(800)
    const rowsAfterEdit = await sheet.locator('.column-settings__row').count()
    const cardsWhileOpen = await cardLabels()
    expect('手機', '草稿：移除的那一列直接消失，卡片還沒變', rowsAfterEdit === labelsBefore.length - 1 && cardsWhileOpen.join('|') === labelsBefore.join('|'), `${rowsAfterEdit} 列；卡片 ${cardsWhileOpen.slice(0, 3).join('、')}`)
    await sheet.getByRole('button', { name: '取消' }).click()
    await m.waitForTimeout(600)
    const afterCancel = await cardLabels()
    await openColumns()
    const rowsReopened = await sheet.locator('.column-settings__row').count()
    expect('手機', '取消就作廢：卡片沒變，再打開還是原本的欄位', afterCancel.join('|') === labelsBefore.join('|') && rowsReopened === labelsBefore.length, `卡片 ${afterCancel.slice(0, 3).join('、')}；${rowsReopened} 列`)
    await sheet.locator('.column-settings__row').first().getByRole('button', { name: /下移/ }).click()
    await sheet.getByRole('button', { name: '儲存' }).click()
    await m.waitForTimeout(1500)
    const labelsAfter = await cardLabels()
    expect('手機', '按儲存才換順序，面板關掉', labelsAfter[0] === labelsBefore[1] && labelsAfter[1] === labelsBefore[0] && !await sheet.isVisible(), `${labelsBefore.slice(0, 2)} → ${labelsAfter.slice(0, 2)}`)

    // 條件面板：手機是貼底的面板，條件收在「篩選條件 N 個」裡（方案 B）；先到條件清單，新增條件在同一個面板換頁；
    // 選了指標換到第二步，有看得見的標籤；沒設值就完成，回到清單、不多一個條件
    const pillsBefore = await m.locator('.screener-shell__conditions-inline .condition-pill').count()
    await m.getByRole('button', { name: /^篩選條件 \d+ 個$/ }).click()
    await waitFor(m.locator('.condition-panel .screener-filters'), 10000)
    await m.locator('.condition-panel .screener-filters__add-slot').click()
    const panel = await waitFor(m.locator('.condition-panel .indicator-dialog'), 15000)
    expect('手機', '新增條件打開面板', panel.ok, `${panel.ms}ms`)
    if (panel.ok) {
      await m.waitForTimeout(500)
      const box = await m.locator('.el-dialog.condition-panel:visible').boundingBox()
      expect('手機', '面板貼在畫面底部', box !== null && Math.abs(box.y + box.height - 800) <= 2, box ? `底 ${Math.round(box.y + box.height)}` : '找不到')
      // 開始打字面板不跳：搜尋結果那一個清單跟原本分類＋指標兩個清單一樣高（2026-12-07）
      await m.locator('.condition-panel .indicator-dialog__search input').fill('輪廓')
      await m.waitForTimeout(500)
      const typed = await m.locator('.el-dialog.condition-panel:visible').boundingBox()
      expect('手機', '開始搜尋時面板高度不變', box !== null && typed !== null && Math.abs(typed.height - box.height) <= 1, box && typed ? `${Math.round(box.height)} → ${Math.round(typed.height)}` : '找不到')
      await m.locator('.condition-panel .indicator-dialog__search input').fill('')
      await m.waitForTimeout(300)
      await m.locator('.indicator-dialog__metric').first().click()
      const range = await waitFor(m.locator('.condition-panel .range-editor'), 10000)
      const labels = range.ok ? await m.locator('.condition-panel .range-editor__label').allTextContents() : []
      expect('手機', '第二步有看得見的標籤', labels.includes('條件') && labels.length >= 2, labels.join('/'))
      await m.getByRole('button', { name: '完成' }).click()
      await m.waitForTimeout(800)
      expect('手機', '完成回到條件清單，同一個面板', await m.locator('.condition-panel .screener-filters').isVisible() && await m.locator('.el-overlay:visible .el-dialog').count() === 1)
      expect('手機', '沒設值就完成不會多一個條件', await m.locator('.screener-shell__conditions-inline .condition-pill').count() === pillsBefore)
      await m.keyboard.press('Escape')
      await m.waitForTimeout(600)
    }

    // 條件清單是草稿（2026-11-09）：清單裡刪掉一個，頁面上的「篩選條件 N 個」不變；按「取消」就作廢
    // 用 class 找：面板開著時這顆在遮罩後面，讀它的字不靠無障礙樹
    const conditionsOpen = m.locator('.screener-shell__conditions-open')
    const countLabel = async () => ((await conditionsOpen.textContent()) ?? '').replace(/\s+/g, '')
    const labelBefore = await countLabel()
    await conditionsOpen.click()
    await waitFor(m.locator('.condition-panel .screener-filters'), 10000)
    await m.waitForTimeout(500)
    const listPills = m.locator('.condition-panel .condition-pill')
    const inList = await listPills.count()
    await listPills.last().locator('.condition-pill__remove').click()
    await m.waitForTimeout(400)
    expect('手機', '清單裡刪掉一個：清單少一個、頁面上的條件數不變', await listPills.count() === inList - 1 && await countLabel() === labelBefore, `${inList} → ${await listPills.count()}；${labelBefore} → ${await countLabel()}`)
    await m.locator('.condition-panel').getByRole('button', { name: '取消' }).click()
    await m.waitForTimeout(600)
    await conditionsOpen.click()
    await waitFor(m.locator('.condition-panel .screener-filters'), 10000)
    await m.waitForTimeout(500)
    expect('手機', '取消就作廢：再打開清單還是原本的條件', await listPills.count() === inList && await countLabel() === labelBefore, `${await listPills.count()} 個；${await countLabel()}`)
    await m.keyboard.press('Escape')
    await m.waitForTimeout(600)

    // 卡片的無限捲動
    const cardsBefore = await m.locator('.smt-card').count()
    await m.locator('.smt-card').last().scrollIntoViewIfNeeded()
    const start = Date.now()
    while (Date.now() - start < 30000 && await m.locator('.smt-card').count() <= cardsBefore) await m.waitForTimeout(500)
    const cardsAfter = await m.locator('.smt-card').count()
    expect('手機', '捲到底會多載一頁', cardsAfter > cardsBefore, `${cardsBefore} → ${cardsAfter}`)

    // 清單按「儲存」才套用，而且馬上查（最後做：結果會變 0 檔）：清單裡把界限改成不可能的數字，按 Enter（就是「完成」）回到清單時卡片還在。
    // 範本的條件可能是上限（低淨值比＋財務體質的股價淨值比是 ≤ 1）：上限填極小、下限填極大，兩種都是 0 檔
    await conditionsOpen.click()
    await waitFor(m.locator('.condition-panel .screener-filters'), 10000)
    await m.waitForTimeout(500)
    // 範本 2026-11-29 起每組最後都是「市場別 包含 上市、上櫃」（業務中台 0039），勾選型、沒有數字可填：改最後一個有範圍的
    await listPills.filter({ hasNotText: '包含' }).last().locator('.condition-pill__value').click()
    const draftInput = m.locator('.condition-panel input[role="spinbutton"]').first()
    await waitFor(draftInput, 10000)
    const upperOnly = await m.locator('.condition-panel .range-editor').evaluate(el => el.textContent.includes('上限') && !el.textContent.includes('下限'))
    await draftInput.fill(upperOnly ? '-999999999' : '999999999')
    await draftInput.press('Enter')
    await m.waitForTimeout(1000)
    expect('手機', 'Enter 就是完成：回到條件清單', await m.locator('.condition-panel .screener-filters').isVisible())
    const cardsInDraft = await m.locator('.smt-card').count()
    const savedAt = Date.now()
    await m.locator('.condition-panel').getByRole('button', { name: '儲存' }).click()
    // 手機的字首「符合上述條件」不畫（照樣念），只認數字
    const emptied = await waitFor(m.locator('.screener-shell__count', { hasText: /(^|[^\d,])0 檔/ }), 30000)
    const saveSentAt = querySentAt.find(time => time >= savedAt)
    expect('手機', '清單改了值、還沒儲存：卡片還在', cardsInDraft > 0, `${cardsInDraft} 張`)
    expect('手機', '按「儲存」才套用，馬上查', emptied.ok && saveSentAt !== undefined && saveSentAt - savedAt < 400,
      `${saveSentAt === undefined ? '沒有送出查詢' : `${saveSentAt - savedAt}ms 送出`}，${emptied.ok ? '變成 0 檔' : '沒有變成 0 檔'}`)
  }
  await mobile.close()
}

expect('全程', '沒有 page error', pageErrors.length === 0, pageErrors.join(' | '))

console.log(`\n業務中台 的 POST /screener 回應：${upstream.join(', ') || '（沒有）'}`)
if (failures.length) {
  console.log(`\nFAILURES (${failures.length}):\n  ${failures.join('\n  ')}`)
  await browser.close()
  process.exit(1)
}
console.log('\nPASS: screener operations')
await browser.close()
