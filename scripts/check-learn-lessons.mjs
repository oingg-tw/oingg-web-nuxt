// 新手專區的課（2026-12-04，設計畫布 v3）：每一個畫面在手機（390×844，觸控）與電腦（1440×900）都是一個畫面、不捲動、
// 沒有橫向捲軸，圖有名字；開場的路線是小結那幾站、小底板一樣大又對齊；標題在圖的上面、點開問題也還是一個畫面、同一堂每一步的圖停在同一個位置（390 與 360 寬）；上一步／下一步連對；小測驗選了就說對錯；走到小結之後，首頁那一堂寫「讀完了」；寫法不唯一的網址與
// 還沒畫好的課是 404。一步一個畫面量的是選過 Cookie 之後的樣子；Cookie 說明還在的時候（正式建置對沒選過的訪客才有）它佔掉畫面底部，
// 驗的是上一步／下一步停在它上面、沒被蓋住。小結之後「換成真的公司」那一頁（2026-12-05）也是一個畫面：列數跟課程登記的一樣、讀得到
// 那家公司的數字（要連得到業務中台）、連得到下一堂與小結；小結連得到它。標題、描述長度、標題層級與 axe 在 check-hub-pages（HUB_PAGES_ONLY=/learn）。
// 2026-12-07 起課程是自己的一層（使用者看過設計選方案 C：「按照建議改動」；12-06～07 用過網站的版面）：沒有網站的頁首、側欄、底部列與頁尾，
// 一個畫面量到視窗底，電腦另外量 1280×720（使用者給的電腦版設計指南：筆電實際看得到 720～864px）；課程列的 ✕ 在右上、回新手專區，
// 回去時新手專區不先畫在網站外框之外；每一步一段、是連到那一步的連結，目前那一步標出來；電腦上課程列與內容是同一個置中的容器。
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

// 正解不要都排第一個（2026-12-08）：選項標了 A、B，七題都是 A 等於告訴讀者答案
const answerSlots = LEARN_LESSONS.filter(lesson => lesson.recap).map(lesson => lesson.recap.quiz.options.findIndex(option => option.correct))
check(new Set(answerSlots).size > 1, `小測驗的正解不全在同一個位置（${answerSlots.map(index => String.fromCharCode(65 + index)).join('')}）`)

for (const path of ['/learn/lessons/earnings/0', '/learn/lessons/earnings/01', '/learn/lessons/earnings/8', '/learn/lessons/dividends/5', '/learn/lessons/nope']) {
  check((await fetch(base + path)).status === 404, `${path} 是 404`)
}

const browser = await chromium.launch()
for (const lesson of LEARN_LESSONS.filter(item => item.steps)) {
  const paths = learnLessonPaths(lesson)
  for (const [tag, options] of [['手機', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['電腦', { viewport: { width: 1440, height: 900 } }], ['筆電', { viewport: { width: 1280, height: 720 } }]]) {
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
        // 小結也有上一步，回最後一步（2026-12-07，使用者：「到了看小結以後 似乎沒有按鈕回去？」）
        check(m.links.includes(paths[index - 1]), `${tag} ${path} 上一步連到 ${paths[index - 1]}`)
        continue
      }
      check(m.pictures.length > 0 && m.pictures.every(Boolean), `${tag} ${path} 圖有名字`)
      // 圓圈（錢）夠大才標 $（2026-12-07，使用者：「只在圓圈圈夠大的時候標上就好」）：手機上畫出來半徑 8px 以上的有，小的沒有（圖可能比 300px 窄一點，留半 px）
      if (tag === '手機') {
        const coins = await page.evaluate(() => [...document.querySelectorAll('.learn-plate svg circle')].filter(c => ['#c8a75e', '#e9d9ac'].includes(c.getAttribute('fill')))
          .map(c => ({ r: c.getBoundingClientRect().width / 2, dollar: c.nextElementSibling?.tagName === 'text' && c.nextElementSibling.textContent === '$' })))
        const wrong = coins.filter(c => (c.dollar ? c.r < 7.5 : c.r >= 8.5))
        check(!wrong.length, `${tag} ${path} 圓圈夠大才標 $（${coins.filter(c => c.dollar).length}／${coins.length} 枚有${wrong.length ? `；不對的半徑 ${wrong.map(c => c.r.toFixed(1)).join('、')}` : ''}）`)
      }
      // 標題在圖的上面（2026-12-05）；同一堂每一步的圖停在同一個位置；點開問題也還是一個畫面
      const layout = await page.evaluate(() => { const title = document.querySelector('h1').getBoundingClientRect(), plate = document.querySelector('.learn-plate').getBoundingClientRect(); return { above: title.bottom <= plate.top + 1, top: Math.round(plate.top) } })
      check(layout.above, `${tag} ${path} 標題在圖的上面`)
      // 數字不跟單位分開、「萬元」不拆成兩行（2026-12-09，第 5 堂的「56 萬／元」、第 6 堂點開的回答「20／元」在 390 寬斷開過）：說明句與點開的回答都量；標題有 keep-all，不放看不見的連字字元
      if (tag === '手機') {
        const unit = await page.evaluate(() => {
          const joiner = String.fromCharCode(0x2060), gap = ' ' + String.fromCharCode(0xa0) + joiner
          document.querySelector('.learn-screen__more')?.setAttribute('open', '')
          const nodes = [...document.querySelectorAll('.learn-screen__sentence, .learn-screen__more p')].map(el => el.firstChild).filter(node => node?.nodeType === 3)
          const top = (node, k) => { const range = document.createRange(); range.setStart(node, k); range.setEnd(node, k + 1); return range.getBoundingClientRect().top }
          let broken = ''
          for (const node of nodes) {
            const t = node.data
            for (let i = 0; i < t.length - 1; i++) {
              const number = /[0-9%]/.test(t[i]) && gap.includes(t[i + 1]), wan = t[i] === '萬'
              if (!number && !wan) continue
              let j = i + 1
              while (j < t.length && gap.includes(t[j])) j++
              if (j < t.length && (number || '元股杯'.includes(t[j])) && top(node, j) > top(node, i) + 4) broken = t.slice(Math.max(0, i - 4), j + 1)
            }
          }
          return { broken, joinerInTitle: document.querySelector('h1').textContent.includes(joiner) }
        })
        check(!unit.broken && !unit.joinerInTitle, `${tag} ${path} 數字不跟單位分開、「萬元」不拆成兩行、標題沒有看不見的字${unit.broken ? `（斷在「${unit.broken}」）` : ''}`)
      }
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
  // 選項的字母方塊照順序標 A、B（2026-12-08，使用者選了辛）
  const marks = await page.locator('.learn-quiz__mark').allTextContents()
  check(marks.join('') === lesson.recap.quiz.options.map((_, index) => String.fromCharCode(65 + index)).join(''), `${lesson.slug} 小測驗的選項標 ${marks.join('、')}`)
  for (const option of lesson.recap.quiz.options) {
    await page.getByRole('button', { name: option.text }).click()
    // 回饋也套了不換行空格與連字字元（2026-12-09），比對前還原
    const feedback = (await page.locator('.learn-quiz__feedback').textContent()).replaceAll(String.fromCharCode(0xa0), ' ').replaceAll(String.fromCharCode(0x2060), '')
    check(feedback === option.feedback, `小測驗選「${option.text}」說「${option.feedback}」`)
  }
  await page.goto(`${base}/learn`, { waitUntil: 'networkidle' })
  check(await page.getByText(`${label}・讀完了`).isVisible(), `走到小結之後，首頁寫「${label}・讀完了」`)
  await context.close()
}
// 課程自己的一層（2026-12-07）：沒有網站的頁首、側欄與底部列；每一步一段、連到那一步，目前那一步標 aria-current="step"，按了換到那一步；
// 電腦上課程列與內容同一個置中的容器：左右留白一樣、課名與標題左緣對齊
{
  const lesson = LEARN_LESSONS.find(item => item.steps)
  const paths = learnLessonPaths(lesson)
  for (const [tag, options] of [['電腦', { viewport: { width: 1920, height: 1080 } }], ['手機', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
    const page = await browser.newPage(options)
    await page.goto(base + paths[2], { waitUntil: 'networkidle' })
    const m = await page.evaluate(() => {
      const main = document.querySelector('.learn-lesson__main').getBoundingClientRect()
      // 跟課程那一層比：網站給捲軸留的 15px（scrollbar-gutter）不算畫面，網站頁首也停在它前面
      const layer = document.querySelector('.learn-lesson').getBoundingClientRect()
      const name = document.querySelector('.learn-lesson__name').getBoundingClientRect()
      const title = document.querySelector('h1').getBoundingClientRect()
      return {
        site: [...document.querySelectorAll('.app-header-menu, .mobile-header, .app-nav-rail, .app-bottom-nav')].length,
        steps: [...document.querySelectorAll('.learn-lesson__steps a')].map(a => a.getAttribute('href')),
        current: [...document.querySelectorAll('.learn-lesson__steps a[aria-current="step"]')].map(a => a.getAttribute('href')),
        gaps: [Math.round(main.left - layer.left), Math.round(layer.right - main.right)],
        nameLeft: name.width ? Math.round(name.left) : null,
        titleLeft: Math.round(title.left)
      }
    })
    check(m.site === 0, `${tag} 課程沒有網站的頁首、側欄與底部列`)
    check(m.steps.join() === paths.slice(1, -1).join() && m.current.length === 1 && m.current[0] === paths[2], `${tag} 課程列每一步一段、連到那一步，標出目前那一步（${m.current.join('、')}）`)
    if (tag === '電腦') {
      check(Math.abs(m.gaps[0] - m.gaps[1]) <= 1, `電腦 1920 寬內容置中（左 ${m.gaps[0]}、右 ${m.gaps[1]}）`)
      check(m.nameLeft !== null && Math.abs(m.nameLeft - m.titleLeft) <= 1, `電腦 課名與標題左緣對齊（${m.nameLeft}、${m.titleLeft}）`)
    }
    await page.locator(`.learn-lesson__steps a[href="${paths[4]}"]`).click()
    await page.waitForURL(`**${paths[4]}`)
    check(true, `${tag} 按課程列的第 4 段換到第 4 步`)
    await page.close()
  }
}
// ✕ 回新手專區（2026-12-06，使用者：「電腦版 learn/lessons/earnings 點下左上關閉時 會跳動 而且為什麼關閉在左上？」）：✕ 在右上
//（使用者 2026-09-23 的規則「左上用上一頁，右上才用關閉」）；換頁時課程頁留到新手專區連同網站外框準備好才換，中間沒有一格
// 新手專區的標題畫在外框之外（app.vue 的 <NuxtLayout> 帶了 name、或課程頁用 layout: false，標題會先出現在 0,0）
for (const [tag, options] of [['手機', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['電腦', { viewport: { width: 1440, height: 900 } }]]) {
  const context = await browser.newContext(options)
  await context.addCookies([{ name: 'analytics-consent', value: 'denied', url: base }])
  await context.addInitScript(() => {
    window.__learnFrames = []
    const tick = () => {
      const h1 = [...document.querySelectorAll('h1')].find(h => h.getBoundingClientRect().height > 0)
      if (location.pathname === '/learn' && h1) window.__learnFrames.push(Math.round(h1.getBoundingClientRect().top))
      if (window.__learnFrames.length < 600) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const page = await context.newPage()
  await page.goto(base + learnLessonPath(LEARN_LESSONS[0].slug), { waitUntil: 'networkidle' })
  const close = page.locator('a[aria-label="回新手專區"]')
  const box = await close.boundingBox()
  check(box && box.x > page.viewportSize().width / 2, `${tag} 課程的 ✕ 在右上（x ${Math.round(box?.x ?? -1)}）`)
  await close.click()
  // 網址先換、頁面後畫：等新手專區的標題出來再多收幾格（只等網址就讀，一格都還沒畫）
  await page.getByRole('heading', { level: 1, name: '新手專區' }).waitFor()
  await page.waitForTimeout(300)
  const frames = await page.evaluate(() => window.__learnFrames)
  check(frames.length > 0 && Math.min(...frames) >= 40, `${tag} 按 ✕ 回新手專區，標題沒有先畫在網站外框之外（最上 ${Math.min(...frames)}px）`)
  await context.close()
}
await browser.close()

console.log(failures.length ? `\n${failures.length} 項沒過` : '\n新手專區的課檢查通過')
process.exit(failures.length ? 1 : 0)
