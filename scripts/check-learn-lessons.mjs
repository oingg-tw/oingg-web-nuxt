// 新手專區的課（2026-12-04，設計畫布 v3）：每一個畫面在手機（390×844，觸控）與電腦（1440×900）都是一個畫面、不捲動、
// 沒有橫向捲軸，圖有名字；上一步／下一步連對；小測驗選了就說對錯；走到小結之後，首頁那一堂寫「讀完了」；寫法不唯一的網址與
// 還沒畫好的課是 404。一步一個畫面量的是選過 Cookie 之後的樣子；Cookie 說明還在的時候（正式建置對沒選過的訪客才有）它佔掉畫面底部，
// 驗的是上一步／下一步停在它上面、沒被蓋住。標題、描述長度、標題層級與 axe 在 check-hub-pages（HUB_PAGES_ONLY=/learn）。
// Run: 本機 dev（:3000）開著，node scripts/check-learn-lessons.mjs（LEARN_URL= 換伺服器）
import { chromium } from 'playwright'
import { LEARN_LESSONS, learnLessonPath, learnLessonPaths } from '../shared/utils/learn-lessons.ts'

const base = process.env.LEARN_URL ?? 'http://localhost:3000'
const failures = []
const check = (ok, message) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`); if (!ok) failures.push(message) }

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
    for (const [index, path] of paths.entries()) {
      await page.goto(base + path, { waitUntil: 'networkidle' })
      const m = await page.evaluate(() => ({
        sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth,
        pictures: [...document.querySelectorAll('main svg[role="img"]')].map(svg => svg.getAttribute('aria-label') ?? ''),
        links: [...document.querySelectorAll('main a')].filter(a => a.offsetParent).map(a => a.getAttribute('href'))
      }))
      check(m.sh <= m.ih && m.sw <= m.iw, `${tag} ${path} 一個畫面（高 ${m.sh}／${m.ih}，寬 ${m.sw}／${m.iw}）`)
      if (path.endsWith('/recap')) continue
      check(m.pictures.length > 0 && m.pictures.every(Boolean), `${tag} ${path} 圖有名字`)
      const next = paths[index + 1]
      check(m.links.includes(next), `${tag} ${path} 下一步連到 ${next}`)
      if (index > 0) check(m.links.includes(paths[index - 1]), `${tag} ${path} 上一步連到 ${paths[index - 1]}`)
    }
    check(!errors.length, `${tag} 沒有頁面錯誤${errors.length ? `：${errors[0]}` : ''}`)
    await context.close()
  }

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
await browser.close()

console.log(failures.length ? `\n${failures.length} 項沒過` : '\n新手專區的課檢查通過')
process.exit(failures.length ? 1 : 0)
