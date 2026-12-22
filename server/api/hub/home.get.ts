import type { HomePageData } from '#shared/types/hub'
import { homeMonths, upcomingDays } from '#shared/utils/home-agenda'

// GET /api/hub/home — 首頁（2026-11-02 改版 B-3「接下來的除權息與發放」）：從今天起有除權息、有發放的前四天，今年每月的除權息
// 檔數，三個篩選範本的符合檔數，資料涵蓋。全是已經快取的讀取組起來的，這裡不另外快取；每一塊讀不到就是 null，首頁不畫那一塊，
// 不讓整頁 500。「今天」以台北時間為準，由這裡決定：瀏覽器自己算的話，伺服器與瀏覽器的日期不同就 hydration 不一致
// 五組官方範本裡的三組（2026-12-22）：只給名稱，打開篩選頁自己填數字；不寫符合幾檔
const HOME_TEMPLATES = ['pe-pb', 'yield-streak-payout', 'revenue-eps-growth']
const UPCOMING_DAYS = 4

async function upcoming(today: string) {
  const rows = (await Promise.all(homeMonths(today).map(month => getExDividendMonth(month)))).flat()
  return { ex: upcomingDays(rows, today, 'exDate', UPCOMING_DAYS), pay: upcomingDays(rows, today, 'paymentDate', UPCOMING_DAYS) }
}

async function homeTemplates() {
  const templates = await getScreenerTemplates()
  return HOME_TEMPLATES.flatMap(slug => templates.filter(template => template.slug === slug)).map(({ slug, name }) => ({ slug, name }))
}

async function coverage() {
  const [securities, catalog] = await Promise.all([getSecurityCounts(), getMetricsCatalog()])
  const metrics = (catalog.categories as { metrics: unknown[] }[]).reduce((sum, category) => sum + category.metrics.length, 0)
  return { ...securities, metrics }
}

export default defineEventHandler(async (): Promise<HomePageData> => {
  const today = new Date(Date.now() + 8 * HOUR * 1000).toISOString().slice(0, 10)
  const [agenda, cells, templates, counts] = await Promise.all([
    settle(upcoming(today)),
    settle(getExDividendMonthCells(today.slice(0, 7))),
    settle(homeTemplates()),
    settle(coverage())
  ])
  return { today, upcoming: agenda, cells, templates, coverage: counts }
})
