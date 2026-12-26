import type { MacroHomeData, MacroSeriesPoint } from '#shared/types/hub'

// GET /api/hub/macro-home — 安盈總經的首頁：每一項最新一期、去年同期、近十年走勢。資料就是各頁已經快取的那一份，這裡不另外快取；
// 哪一項讀不到，那一列寫「－」，不讓整頁 500
async function seriesOf(slug: string): Promise<MacroSeriesPoint[]> {
  if (slug !== 'business-cycle-clock') return (await getMacroPage(slug)).series
  return (await getBusinessCycleIndicators()).map(({ period, ...values }) => ({ period, values }))
}

export default defineEventHandler(async (): Promise<MacroHomeData> => {
  const rows = MACRO_HOME_GROUPS.flatMap(group => group.rows)
  const points = await Promise.all(rows.map(async ({ slug, key }) => macroHomePoint(await settle(seriesOf(slug)) ?? [], key)))
  return Object.fromEntries(rows.map(({ slug }, index) => [slug, points[index]!]))
})
