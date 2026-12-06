// 新手專區的課（2026-12-04，設計畫布 v3）：每一個畫面在手機（390×844，觸控）與電腦（1440×900）都是一個畫面、不捲動、
// 沒有橫向捲軸，圖有名字；開場的路線是小結那幾站、小底板一樣大又對齊；標題在圖的上面、點開問題也還是一個畫面、同一堂每一步的圖停在同一個位置（390 與 360 寬）；上一步／下一步連對；小測驗選了就說對錯；走到小結之後，首頁那一堂寫「讀完了」；寫法不唯一的網址與
// 還沒畫好的課是 404。一步一個畫面量的是選過 Cookie 之後的樣子；Cookie 說明還在的時候（正式建置對沒選過的訪客才有）它佔掉畫面底部，
// 驗的是上一步／下一步停在它上面、沒被蓋住。小結之後「換成真的公司」那一頁（2026-12-05）也是一個畫面：列數跟課程登記的一樣、讀得到
// 那家公司的數字（要連得到業務中台）、連得到下一堂與小結；小結連得到它。標題、描述長度、標題層級與 axe 在 check-hub-pages（HUB_PAGES_ONLY=/learn）。
// 2026-12-06 起課程用網站的版面（使用者：「新手專區 回到網站的版面」）：「一個畫面」量的是課程本身（網站的頁尾接在後面），手機到底部列上緣、
// 內容在上一步／下一步上面結束，電腦到視窗底；側欄列這一堂的每一個畫面、標出目前那一個，手機的底部列寫「目前：毛利率・2/7」。
// 側欄跟排行的同一套（2026-12-06）：七堂各一列按鈕，只有這一堂展開，按了收起來（這一堂標成目前位置）、再按展開；真的公司不在側欄。
// Run: 本機 dev（:3000）開著，node scripts/check-learn-lessons.mjs（LEARN_URL= 換伺服器）
import { chromium } from 'playwright'
import { LEARN_LESSONS, learnLessonPath, learnLessonPaths, learnRealPath } from '../shared/utils/learn-lessons.ts'

const base = process.env.LEARN_URL ?? 'http://localhost:3000'
const failures = []
const check = (ok, message) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`); if (!ok) failures.push(message) }
// 課程本身有沒有在第一個畫面裡結束：手機（按鈕 sticky）內容要在按鈕上面結束、按鈕在底部列上面；電腦到視窗底。沒有橫向捲軸
const fit = page => page.evaluate(() => {
  const lesson = document.querySelector('.learn-lesson')
  const nav = lesson.querySelector('.learn-nav')
  const navBox = nav?.getBoundingClientRect()
  const bar = document.querySelector('.app-bottom-nav')
  const limit = bar && getComputedStyle(bar).display !== 'none' ? bar.getBoundingClientRect().top : innerHeight
  const content = [...lesson.querySelectorAll('.learn-screen *, .learn-real *')].filter(el => !el.closest('.learn-nav') && !(nav && el.contains(nav)) && el.getClientRects().length)
  return {
    bottom: Math.round(Math.max(...content.map(el => el.getBoundingClientRect().bottom))),
    navTop: navBox ? Math.round(navBox.top) : null,
    navBottom: navBox ? Math.round(navBox.bottom) : 0,
    limit: Math.round(limit),
    sticky: !!nav && getComputedStyle(nav).position === 'sticky',
    sw: document.documentElement.scrollWidth,
    iw: innerWidth
  }
})
const fits = m => Math.max(m.bottom, m.navBottom) <= m.limit && (!m.sticky || m.bottom <= m.navTop + 1) && m.sw <= m.iw
const fitText = m => `內容到 ${m.bottom}${m.navTop === null ? '' : `、按鈕 ${m.navTop}～${m.navBottom}`}，畫面到 ${m.limit}，寬 ${m.sw}／${m.iw}`

for (const path of ['/learn/lessons/earnings/0', '/learn/lessons/earnings/01', '/learn/lessons/earnings/8', '/learn/lessons/dividends/5', '/learn/lessons/nope']) {
  check((await fetch(base + path)).status === 404, `${path} 是 404`)
}

const browser = await chromium.launch()
for (const lesson of LEARN_LESSONS.filter(item => item.steps)) {
  const paths = learnLessonPaths(lesson)
  for (const [tag, options] of [['手機', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['電腦', { viewport: { width: 1440, height: 900 } }]]) {
    const context = await browser.newContext(options)
    // 選過 Cookie 的樣子（沒選過的那一種在下面另外驗）
    await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const tops = []
    for (const [index, path] of paths.entries()) {
      await page.goto(base + path, { waitUntil: 'networkidle' })
      const m = await page.evaluate(() => ({
        pictures: [...document.querySelectorAll('main svg[role="img"]')].map(svg => svg.getAttribute('aria-label') ?? ''),
        links: [...document.querySelectorAll('main a')].filter(a => a.offsetParent).map(a => a.getAttribute('href'))
      }))
      const screen = await fit(page)
      check(fits(screen), `${tag} ${path} 一個畫面（${fitText(screen)}）`)
      if (path.endsWith('/recap')) {
        const real = learnRealPath(lesson.slug)
        check(m.links.includes(real), `${tag} ${path} 連到真的公司 ${real}`)
        continue
      }
      check(m.pictures.length > 0 && m.pictures.every(Boolean), `${tag} ${path} 圖有名字`)
      // 標題在圖的上面（2026-12-05）；同一堂每一步的圖停在同一個位置；點開問題也還是一個畫面
      const layout = await page.evaluate(() => { const title = document.querySelector('h1').getBoundingClientRect(), plate = document.querySelector('.learn-plate').getBoundingClientRect(); return { above: title.bottom <= plate.top + 1, top: Math.round(plate.top) } })
      check(layout.above, `${tag} ${path} 標題在圖的上面`)
      // 開場的路線（2026-12-05 重畫，使用者：「圖例說明有點醜」，原本四個圖示大小、高低、間距都不一樣）：每一站都有圖示的課（第 1 堂）
      // 一站一塊小底板，一樣大、排在同一條線上、間距一樣，名稱就是小結那幾站；其他堂沒有路線
      if (index === 0) {
        const stops = lesson.recap.path.every(item => item.icon) ? lesson.recap.path.map(item => item.label) : []
        const route = await page.evaluate(() => [...document.querySelectorAll('.learn-route__stop')].map((stop) => {
          const tile = stop.querySelector('.learn-tile').getBoundingClientRect()
          return { label: stop.textContent.trim(), top: Math.round(tile.top), size: `${Math.round(tile.width)}×${Math.round(tile.height)}`, center: tile.left + tile.width / 2 }
        }))
        const gaps = route.slice(1).map((stop, i) => stop.center - route[i].center)
        const even = new Set(route.map(stop => stop.top)).size <= 1 && new Set(route.map(stop => stop.size)).size <= 1 && (gaps.length < 2 || Math.max(...gaps) - Math.min(...gaps) <= 1)
        check(route.map(stop => stop.label).join('、') === stops.join('、') && even, `${tag} ${path} 路線${stops.length ? `是小結那 ${stops.length} 站（${stops.join(' → ')}），小底板一樣大、同一條線、間距一樣` : '沒有（這堂的小結沒有圖示）'}`)
      }
      if (index > 0) tops.push(layout.top)
      const question = page.locator('.learn-screen__more > summary')
      if (await question.count()) {
        await question.click()
        const opened = await fit(page)
        check(fits(opened), `${tag} ${path} 點開問題還是一個畫面（${fitText(opened)}）`)
      }
      const next = paths[index + 1]
      check(m.links.includes(next), `${tag} ${path} 下一步連到 ${next}`)
      if (index > 0) check(m.links.includes(paths[index - 1]), `${tag} ${path} 上一步連到 ${paths[index - 1]}`)
    }
    check(new Set(tops).size === 1, `${tag} ${lesson.slug} 每一步的圖停在同一個位置（離頂端 ${[...new Set(tops)].join('、')}px）`)
    if (lesson.recap.realRows) {
      const real = learnRealPath(lesson.slug)
      await page.goto(base + real, { waitUntil: 'networkidle' })
      const m = await page.evaluate(() => ({
        values: [...document.querySelectorAll('main tbody tr strong')].map(cell => cell.textContent.trim()),
        links: [...document.querySelectorAll('main a')].filter(a => a.offsetParent).map(a => a.getAttribute('href'))
      }))
      const screen = await fit(page)
      check(fits(screen), `${tag} ${real} 一個畫面（${fitText(screen)}）`)
      check(m.values.length === lesson.recap.realRows.length && m.values.some(text => text !== '－'), `${tag} ${real} 每個名詞一列，讀得到數字（${m.values.join('、')}）`)
      const after = LEARN_LESSONS.slice(LEARN_LESSONS.indexOf(lesson) + 1).find(item => item.steps)
      check(m.links.includes(after ? learnLessonPath(after.slug) : '/learn') && m.links.includes(learnLessonPath(lesson.slug, 'recap')), `${tag} ${real} 連到下一堂（最後一堂回新手專區）與小結`)
      check(lesson.recap.realRows.every(row => m.links.includes(`/stock/2330/${row.page}`)), `${tag} ${real} 每個名詞連到台積電的那一頁`)
    }
    check(!errors.length, `${tag} 沒有頁面錯誤${errors.length ? `：${errors[0]}` : ''}`)
    await context.close()
  }

  // 窄一點的手機（360 寬）有的標題折成兩行：標題那一格照這堂最高的標題留高度，圖還是每一步停在同一個位置
  const narrow = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true })
  await narrow.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
  const narrowPage = await narrow.newPage()
  const narrowTops = []
  for (const path of paths.slice(1, -1)) {
    await narrowPage.goto(base + path, { waitUntil: 'networkidle' })
    narrowTops.push(await narrowPage.evaluate(() => Math.round(document.querySelector('.learn-plate').getBoundingClientRect().top)))
  }
  check(new Set(narrowTops).size === 1, `360 寬 ${lesson.slug} 每一步的圖停在同一個位置（離頂端 ${[...new Set(narrowTops)].join('、')}px）`)
  await narrow.close()

  // Cookie 說明還在：手機的按鈕要停在它上面（本機開發不問 Cookie，沒有說明就略過）
  const fresh = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const first = await fresh.newPage()
  await first.goto(base + learnLessonPath(lesson.slug, 2), { waitUntil: 'networkidle' })
  const banner = await first.evaluate(() => {
    const bar = document.querySelector('.consent-banner')
    const nav = document.querySelector('.learn-nav')
    return bar && nav ? { bar: Math.round(bar.getBoundingClientRect().top), nav: Math.round(nav.getBoundingClientRect().bottom) } : null
  })
  if (banner) check(banner.nav <= banner.bar, `Cookie 說明在的時候，按鈕停在它上面（按鈕到 ${banner.nav}，說明從 ${banner.bar}）`)
  else console.log('---- 沒有 Cookie 說明（本機開發不問），略過')
  await fresh.close()

  // 小測驗與讀完了：新的瀏覽器，沒有 cookie
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  const label = `第 ${LEARN_LESSONS.indexOf(lesson) + 1} 堂`
  // 沒讀過的瀏覽器：第一堂寫「接下來」，其他堂寫幾步
  const status = lesson === LEARN_LESSONS.find(item => item.steps) ? '接下來' : `${lesson.steps.length} 步`
  await page.goto(`${base}/learn`, { waitUntil: 'networkidle' })
  check(await page.getByText(`${label}・${status}`).isVisible(), `首頁一開始寫「${label}・${status}」`)
  await page.goto(base + learnLessonPath(lesson.slug, 'recap'), { waitUntil: 'networkidle' })
  for (const option of lesson.recap.quiz.options) {
    await page.getByRole('button', { name: option.text }).click()
    check(await page.locator('.learn-quiz__feedback').textContent() === option.feedback, `小測驗選「${option.text}」說「${option.feedback}」`)
  }
  await page.goto(`${base}/learn`, { waitUntil: 'networkidle' })
  check(await page.getByText(`${label}・讀完了`).isVisible(), `走到小結之後，首頁寫「${label}・讀完了」`)
  await context.close()
}
// 網站的版面（2026-12-06）：電腦的側欄列新手專區與這一堂的每一個畫面，目前那一個標起來（取代原本的進度條與 ✕）；
// 手機的底部列寫「目前：<這一步>・第幾步／共幾步」（手機的內容區沒有「第 2 步，共 7 步」那一行）
{
  const lesson = LEARN_LESSONS.find(item => item.steps)
  const paths = learnLessonPaths(lesson)
  const desk = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await desk.goto(base + paths[2], { waitUntil: 'networkidle' })
  const rail = await desk.evaluate(() => ({
    header: !!document.querySelector('header'),
    links: [...document.querySelectorAll('.app-nav-rail a')].map(a => a.getAttribute('href')),
    current: [...document.querySelectorAll('.app-nav-rail a[aria-current="page"]')].map(a => a.getAttribute('href'))
  }))
  check(rail.header && ['/learn', ...paths].every(path => rail.links.includes(path)), `電腦 ${lesson.slug} 有網站頁首，側欄列新手專區與這一堂的 ${paths.length} 個畫面`)
  check(rail.current.length === 1 && rail.current[0] === paths[2], `電腦 側欄標出目前那一步（${rail.current.join('、')}）`)
  // 跟排行側欄同一套（2026-12-06，使用者：「新手專區sidebar item 打開以後 無法收合回去呢」）：七堂各一列按鈕，只有這一堂展開；
  // 按一下收起來，這一堂標成目前位置，再按一下展開。真的公司不在側欄（同一天，使用者：「真的公司從新手專區的sidebar移除」）
  const toggles = desk.locator('.app-nav-rail .rail-toggle')
  const expanded = await toggles.evaluateAll(list => list.map(button => button.getAttribute('aria-expanded')))
  check(expanded.length === 7 && expanded[0] === 'true' && expanded.filter(value => value === 'true').length === 1, `電腦 側欄七堂各一列，只有這一堂展開（${expanded.join('、')}）`)
  const mine = toggles.first()
  const list = desk.locator(`#${await mine.getAttribute('aria-controls')}`)
  await mine.click()
  const closed = { expanded: await mine.getAttribute('aria-expanded'), current: await mine.getAttribute('aria-current'), shown: await list.isVisible() }
  await mine.click()
  const reopened = await list.isVisible()
  check(closed.expanded === 'false' && closed.current === 'true' && !closed.shown && reopened, `電腦 按這一堂收起來、標成目前位置，再按一下展開（${JSON.stringify(closed)}，再展開 ${reopened}）`)
  check(!rail.links.some(href => href.includes('/real/')), '電腦 側欄沒有真的公司')
  await desk.goto(base + learnRealPath(lesson.slug), { waitUntil: 'networkidle' })
  const realMark = await desk.evaluate(() => ({
    lesson: document.querySelector('.app-nav-rail .rail-toggle[aria-current="true"]')?.textContent.trim(),
    pages: document.querySelectorAll('.app-nav-rail a[aria-current="page"]').length
  }))
  check(realMark.lesson === lesson.title && realMark.pages === 0, `電腦 真的公司那一頁，側欄標出這一堂（${realMark.lesson}，另外標了 ${realMark.pages} 列）`)
  await desk.close()
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await phone.goto(base + paths[2], { waitUntil: 'networkidle' })
  const bar = (await phone.locator('.app-bottom-nav__current').textContent())?.trim()
  const want = `目前：${lesson.steps[1].label}・2/${lesson.steps.length}`
  check(bar === want, `手機 底部列寫「${want}」（${bar}）`)
  await phone.goto(base + paths[0], { waitUntil: 'networkidle' })
  const introBar = (await phone.locator('.app-bottom-nav__current').textContent())?.trim()
  check(introBar === '目前：開場・第 1 堂', `手機 開場的底部列寫「目前：開場・第 1 堂」（${introBar}）`)
  await phone.close()
}
await browser.close()

console.log(failures.length ? `\n${failures.length} 項沒過` : '\n新手專區的課檢查通過')
process.exit(failures.length ? 1 : 0)
