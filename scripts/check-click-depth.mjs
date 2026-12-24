// Crawl-path check for the 2026-09-19 SEO build: a JavaScript-free breadth-first walk over the
// server-rendered HTML from `/`, following only same-site <a href> values, to depth 3. Asserts
// that every /stock/{code} URL the stocks sitemap source lists is reached, and prints the depth
// histogram. Run with `node scripts/check-click-depth.mjs` against `pnpm run dev`
// (BASE to override). Only hub/listing pages are expanded（stock pages are leaves）so
// the walk stays at a few hundred requests.
// 產業索引 2026-12-06 整個先隱藏（使用者：「整個產業索引功能請先註解掉。」）：個股頁經 /industries → 類股頁的這條路斷了，這支會 FAIL，
// 到產業索引恢復或另外補一條爬得到個股頁的路為止（sitemap.xml 照樣列著每個個股頁）
const baseUrl = process.env.BASE ?? 'http://localhost:3000'
const MAX_DEPTH = 3
const STOCK_PAGE = /^\/stock\/\d{4}$/
// Pages whose links are followed. Stock pages, blog posts and app pages are leaves.
// 類股頁 2026-10-21 起分面向：個股連結在 /industry/{code}-{slug}/companies 與 /dividend。首頁的類股膠囊 2026-11-17 拿掉後，爬蟲走
// 首頁便當格 → /industries（殖利率分析，每列連到該類股的殖利率）→ 個股
const EXPANDABLE = [/^\/$/, /^\/stock$/, /^\/industry\/[^/]+(\/(companies|dividend))?$/, /^\/rank(\/[^/]+)?$/, /^\/screener(\/[^/]+){0,2}$/, /^\/learn(\/[^/]+)?$/, /^\/industries$/, /^\/sitemap$/, /^\/preferred\/[^/]+$/, /^\/etf\/[^/]+$/]

function links(html) {
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, '')
  const hrefs = new Set()
  for (const match of cleaned.matchAll(/href="(\/[^"#?]*)"/g)) {
    const href = match[1]
    if (href.startsWith('/_nuxt') || href.startsWith('/api/') || /\.(css|js|ico|png|jpg|svg|xml|txt)$/.test(href)) continue
    hrefs.add(href.replace(/\/$/, '') || '/')
  }
  return hrefs
}

async function fetchHtml(path) {
  const response = await fetch(`${baseUrl}${path}`, { headers: { accept: 'text/html' } })
  return { status: response.status, html: await response.text() }
}

const depthOf = new Map([['/', 0]])
const queue = ['/']
let requests = 0
while (queue.length) {
  const path = queue.shift()
  const depth = depthOf.get(path)
  if (depth >= MAX_DEPTH || !EXPANDABLE.some(pattern => pattern.test(path))) continue
  const { status, html } = await fetchHtml(path)
  requests += 1
  if (status !== 200) {
    console.log(`  ${path}: ${status}`)
    continue
  }
  for (const href of links(html)) {
    if (!depthOf.has(href)) {
      depthOf.set(href, depth + 1)
      queue.push(href)
    }
  }
}

const sitemapStocks = new Set((await (await fetch(`${baseUrl}/api/__sitemap__/stocks`)).json()).map(entry => entry.loc).filter(loc => STOCK_PAGE.test(loc)))
const reachedStocks = [...depthOf.keys()].filter(path => STOCK_PAGE.test(path))
const missing = [...sitemapStocks].filter(loc => !depthOf.has(loc))

const histogram = {}
for (const [path, depth] of depthOf) {
  if (!STOCK_PAGE.test(path)) continue
  histogram[depth] = (histogram[depth] ?? 0) + 1
}
console.log(`pages fetched: ${requests}; urls discovered: ${depthOf.size}`)
console.log(`stock pages reached: ${reachedStocks.length} / sitemap ${sitemapStocks.size}; depth histogram ${JSON.stringify(histogram)}`)
console.log(`home links: ${['/screener/common', '/industries', '/rank'].map(path => `${path}=${depthOf.get(path) === 1}`).join(' ')}`)

if (missing.length) {
  console.log(`FAIL: ${missing.length} sitemap stock URLs not reachable within depth ${MAX_DEPTH}: ${missing.slice(0, 5).join(' ')}`)
  process.exit(1)
}
console.log('PASS: every sitemap stock URL is within 3 clicks of /')
