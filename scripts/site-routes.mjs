// 全站每一種頁面模板的代表網址（2026-10-18 從 check-layout-shift.mjs 抽出，lighthouse-check.mjs 的「全站」組也用這一份）。
// 動態頁各挑一個有資料的代號；個股頁的固定子頁全列、ETF、特別股與類股的每個面向全列。新增頁面模板時加在這裡，兩支檢查一起涵蓋。
// import { INDUSTRY_FACETS } from '../shared/utils/hub-slugs.ts'
import { LEARN_LESSONS, learnLessonPath, learnLessonPaths, learnRealPath } from '../shared/utils/learn-lessons.ts'

// 個股頁的固定子頁分兩群（指標頁在 METRIC_PAGES）：走「問句 → 答案 → 表」形狀的，結構與 axe 都由 check-stock-pages 驗；其餘的 axe 由 check-a11y-pages 掃
export const STOCK_DOCUMENTS = ['/audit-and-funds', '/six-dimensions', '/cyclicality', '/ulcer-index', '/52-week-high', '/moving-averages', '/technical-indicators', '/dividend', '/dividend-fill', '/margins', '/solvency', '/dupont', '/cash-cycle', '/guarantees', '/investments', '/equity-source', '/equity-composition', '/cash-flow-composition',
  '/current-asset-composition', '/non-current-asset-composition', '/intangible-assets', '/debt-composition', '/monthly-revenue', '/monthly-revenue-growth', '/metrics', '/financial-statements', '/balance-sheet', '/income-statement', '/cash-flow-statement',
  // 照型錄自動開的指標頁（metric-pages.ts 的 findAutoMetric）：同一個版型，兩頁當代表（列數多的一頁、一年一列的一頁）
  '/ev-ebitda', '/revenue-cagr']
const STOCK_OTHERS = ['/profile', '/holders', '/insider-transfers', '/news', '/announcements', '/volume', '/margin-trading', '/institutional-trades', '/receivables-aging', '/non-operating-composition']
const ETF_FACETS = ['', '/price', '/distributions', '/distribution-composition', '/distribution-fill', '/expenses', '/returns', '/size', '/premium-discount', '/liquidity', '/holders', '/profile']
export const ALL_ROUTES = [
  '/', '/stock/2330', '/stock/2330/roe', '/stock/2330/pe-ratio', '/stock/2330/eps', '/stock/7711/shareholder-yield',
  // 銀行與金控的版本（2026-11-20）：財報三率只畫純益率，淨收益組成只有它們有
  '/stock/2881/margins', '/stock/2881/net-revenue-composition', '/stock/2881/asset-composition', '/stock/2881/debt-composition',
  ...[...STOCK_DOCUMENTS, ...STOCK_OTHERS].map(path => `/stock/2330${path}`),
  ...ETF_FACETS.map(path => `/etf/0050${path}`), '/etf/00400a',
  '/preferred/2881a', '/preferred/2881a/redemption', '/preferred/2881a/dividends', '/preferred/2881a/terms',
  '/reit/01001t', '/reit/01001t/nav', '/reit/01001t/liquidity', '/reit/01001t/holders', '/reit/01001t/distributions', '/reit/01001t/properties', '/reit/01001t/profile',
  '/screener/common', '/screener/common?template=pe-pb', '/screener/common?f=livePbRatio.EOD:~1&f=piotroskiFScore.Q:7~&f=market.EOD:sii,otc', '/screener/etf', '/screener/preferred', '/screener/reits',
  '/loan', '/loan/rate-check', '/loan/payoff-order', '/loan/compare', '/loan/prepayment-penalty',
  '/macro', '/macro/business-cycle-clock', '/macro/business-cycle-clock?cycle=15', '/macro/market-events', '/macro/bond-yield', '/macro/policy-rate', '/macro/money-supply', '/macro/exchange-rate', '/macro/inflation', '/macro/gdp-growth', '/macro/unemployment', '/macro/purchasing-managers-index', '/macro/export-orders', '/macro/housing', '/macro/occupations', '/macro/occupations/accounting-assistant', '/macro/occupations/police-officer', '/market/alerts', '/market/announcements', '/market/block-trades', '/business-groups',
  // 產業索引 2026-12-06 整個先隱藏（使用者：「整個產業索引功能請先註解掉。」），轉到首頁：類股與產業分析頁先不量，恢復時打開這一行與上面的 import
  // '/industries', '/industries/cycle', '/industries/dividend', '/industries/growth', ...INDUSTRY_FACETS.map(facet => `/industry/24-semiconductor${facet.suffix}`),
  '/rank', '/rank/dividend-yield', '/learn', learnRealPath('earnings'),
  // 新手專區的課（2026-12-04）：第 1 堂的每一個畫面；第 2 堂起是同一個模板，只挑第 5 堂的幾種變化：沒有路線圖的開場、沒有數字的名詞、用點串起的小結，以及小結之後「換成真的公司」那一頁
  ...learnLessonPaths(LEARN_LESSONS[0]), learnLessonPath('cash'), learnLessonPath('cash', 2), learnLessonPath('cash', 'recap'), learnRealPath('cash'), '/blog',
  // 部落格的文章頁 2026-12-23 起先不列：四篇舊文下架改寫，重新上架時加回一篇（每一篇的標題、主題與網站地圖由 check-blog.mjs 照列表查）
  // /industries/sensitivity 2026-11-04 先隱藏（導到 /industries/cycle），恢復時加回來
  '/calendar', '/calendar/months', '/calendar/capital-increases', '/screener/strategies', '/watchlist', '/watchlist/lists', '/holdings', '/today', '/holdings/dividends', '/holdings/accounts', '/sitemap', '/appearance', '/accessibility', '/data-sources', '/terms', '/privacy', '/disclaimer', '/account', '/account/plan', '/account/newsletter', '/account/notices',
  // 退訂頁用信件標頭那種網址：伺服器就畫好確認頁。內文的 #t= 要瀏覽器查過才知道是哪一頁，假的 token 一定是「連結失效」
  '/newsletter/opt-out?t=example'
]
