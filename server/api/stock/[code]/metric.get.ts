import type { StockMetricPageResponse } from '#shared/types/stock-metric-page'

// GET /api/stock/:code/metric?slug=eps — everything one 指標專頁 needs (2026-09-20).
// `slug` is checked against the METRIC_PAGES registry (shared/utils/metric-pages.ts) that the page
// component and the sitemap handler also read, so an unknown slug means here what it means
// everywhere else: a real 404.
//
// 20 periods (5 years of TTM quarters) — trimmed 2026-09-21 from the original 40（「任何指標的歷史，
// 放五年就好，足夠了」）. Was deliberately the same depth 指標歷史's own TTM_CORE_40 group uses (a
// different table, this app's own 近10年 fundamentals target); that reasoning no longer applies to
// this page specifically — the 目前值 card's own interactive chart defaults to 近5年 anyway
// (useChartPeriod's per-chart default), so this server-side fetch and that default now match exactly
// rather than fetching a superset the chart would have to project down from. A visitor who wants
// more can still pick 近10年 in the chart's own selector — that's a live client fetch beyond this
// page's own SSR depth, same as switching to 單季 already is.
//
// settle(): a history-endpoint hiccup must degrade the page, never 500 it. What "degrade" means
// is the page's call (noindex, a 尚無資料 line) — this route only reports what it found.
// `quarterly` 跟 series 一樣深（2026-10-12「指標表格的歷史 統一用 單季 口徑」）：原本只抓 2 期，只拿來寫答句的
// 最新一季；現在歷年變化表也用它（pickQuarterlyHistory），所以要整整 20 期。

export default defineEventHandler(async (event): Promise<StockMetricPageResponse> => {
  const code = requireListedSymbol(event)

  const slug = getQuery(event).slug
  if (typeof slug !== 'string') throw createError({ statusCode: 404, statusMessage: 'unknown metric page' })
  const metricPage: MetricPageDefinition | null = findMetricPage(slug) ?? await autoMetricPage(slug, getQuery(event).period)
  if (!metricPage) throw createError({ statusCode: 404, statusMessage: 'unknown metric page' })

  // The Q fetch is now UNCONDITIONAL (2026-09-21,「文案上單季優先」) — it used to run only for a
  // metricPage carrying a quarterlyGrowthMetricCode, i.e. only `eps`, because its only job was to
  // supply that one growth figure. Now the 單季 VALUE itself leads every metric page's lead
  // sentence and its <title>, so every page needs it, growth sibling or not. A metric with no Q
  // basis at all (dividendPayoutRatio/dividendCoverageRatio/shareholderYield) simply comes back
  // with zero entries and the page falls back to its TTM sentence — no need to know in advance
  // which metrics those are, and no second place to keep that list in sync.
  const holdingCodes = metricPage.holdingMetricCode ? [metricPage.holdingMetricCode] : []
  // 上游對沒有的期別、沒有計算依據的指標回 400（不再回空陣列），每開一次頁就記一筆降級（管理站轉來：2026-12-20 本益比的單季，12-22 毛利率與
  // 淨利成長年增率的對照線、三支沒有計算依據的指標）。所以先看型錄有沒有（getMetricSupport，一小時更新一次的小清單），沒有的不打、頁面照舊
  // 少那一塊。清單跟主數列同時開始讀，只有這三種接在它後面。清單讀不到就照舊全部打
  const support = getMetricSupport().catch((error) => {
    logPartialFailure(error)
    return null
  })
  const supported = async (codes: string[], timeframe: string) => {
    const metrics = await support
    return metrics ? codes.filter(metricCode => metrics[metricCode]?.timeframes.includes(timeframe)) : codes
  }
  // 照型錄自動開的頁點的是年度、N 年期時不讀單季：答句與歷年表講的就是點進來的那個期別
  const quarterlyRequest = metricPage.auto && metricPage.timeframe !== 'TTM' && metricPage.timeframe !== 'Q' ? [] : [metricPage.metricCode, ...holdingCodes, ...(metricPage.quarterlyGrowthMetricCode ? [metricPage.quarterlyGrowthMetricCode] : []), ...(metricPage.partsOnPage ? metricPage.partMetricCodes ?? [] : [])]
  const provenanceOf = async (metricCode: string) => {
    const metrics = await support
    return metrics && !metrics[metricCode]?.provenance ? null : cachedMetricProvenance(code, metricCode, metricPage.timeframe)
  }
  // 沒算進每股盈餘的賣股利益（2026-12-25）：圖讀 40 季，近四季不小的公司才送給頁面
  const disposalGainOf = async (gainCode: string) => {
    const codes = await supported([gainCode], 'Q')
    const rows = codes.length ? disposalGainRows((await cachedMetricsHistory(code, 'Q', [metricPage.metricCode, gainCode], STOCK_CHART_HISTORY_LIMIT)).entries, gainCode) : []
    return hasDisposalGain(rows) ? rows : null
  }
  const [mainSeries, compareSeries, quarterly, provenance, riverLatest, disposalGain] = await Promise.all([
    // 母項與成分同一次取回（2026-09-28 的組成段）。metrics-history 一次最多 10 支，而最長的一組是
    // 營業費用的 1＋4——不設上限檢查是因為登記表就在同一個檔案裡，加到第十支會在這裡 400，當場看得到。
    // 併在同一次還有一個不只是省請求的理由：成分與母項必須是**同一個快取世代**，分兩次取有機會拿到
    // 重算前後各一半，那時候恆等式會假性失敗，而畫面看起來完全正常。
    // 金控改畫的那一支（holdingMetricCode）也在這一次：畫哪一支看這份資料（drawnMetricCode），頁面讀的是同一份
    settle(cachedMetricsHistory(code, metricPage.timeframe, [metricPage.metricCode, ...holdingCodes, ...(metricPage.partMetricCodes ?? [])], STOCK_HISTORY_LIMIT)),
    // 對照指標**分開**取（2026-10-14）：原本跟母項同一次，而 epsGrowthRate 上游只有單季、淨利成長年增率頁是近四季——整個請求 400，
    // 母項也一起沒了，/net-income-growth 只剩一個問句（指標頁一致性盤點時抓到）。對照是附加的一條線，取不到就少那條線，不能拖垮母項。
    // 不需要恆等式，所以分開取不會有快取世代的問題。
    metricPage.compareMetricCode
      ? settle(supported([metricPage.compareMetricCode], metricPage.timeframe).then(codes => (codes.length ? cachedMetricsHistory(code, metricPage.timeframe, codes, STOCK_HISTORY_LIMIT) : null)))
      : null,
    // 組成畫在這一頁的（partsOnPage，2026-12-08）：歷年表是單季，成分跟單季的母項同一次取回（同一個快取世代，恆等式才不會假性失敗）
    settle(supported(quarterlyRequest, 'Q').then(codes => (codes.includes(metricPage.metricCode) ? cachedMetricsHistory(code, 'Q', codes, STOCK_HISTORY_LIMIT) : null))),
    // 計算依據：打到的數字對不對，那道對帳在
    // StockMetricProvenanceSection 裡（溯源的值跟頁面講的值對不起來就不渲染），因為只有那裡
    // 同時看得到兩個數字。
    settle(provenanceOf(metricPage.metricCode)),
    riverLatestOf(code, metricPage.riverKind),
    metricPage.disposalGainMetricCode ? settle(disposalGainOf(metricPage.disposalGainMetricCode)) : null
  ])


  // 對照的值併進母項的同一期（新物件，不改快取裡的那份）
  const compareCode = metricPage.compareMetricCode
  const series = mainSeries && compareSeries && compareCode
    ? {
        ...mainSeries,
        codes: [...mainSeries.codes, compareCode],
        entries: mainSeries.entries.map((entry) => {
          const match = compareSeries.entries.find(other => other.fiscalYear === entry.fiscalYear && other.fiscalQuarter === entry.fiscalQuarter)
          return match ? { ...entry, values: { ...entry.values, [compareCode]: match.values[compareCode] ?? null } } : entry
        })
      }
    : mainSeries

  // 金控畫的是集團資本適足率：溯源也換成那一支的（銀行資本適足率的溯源在金控是 found:false）
  const drawn = drawnMetricCode(metricPage.metricCode, metricPage.holdingMetricCode, mainSeries?.entries ?? [])
  const drawnProvenance = drawn === metricPage.metricCode ? provenance : await settle(provenanceOf(drawn))
  // 描述的不是這一頁的期別就不用（上游給不了要的期別時會回別的期別）：表格只能描述頁面講的那個數字
  return { symbol: code, slug: metricPage.slug, series, quarterly, provenance: drawnProvenance?.timeframe === metricPage.timeframe ? drawnProvenance : null, riverLatest, ...(disposalGain ? { disposalGain } : {}) }
})

// 不在登記表的：照型錄自動開的頁（findAutoMetric）。型錄讀不到就往上丟（5xx），不回 404：不知道有沒有這一頁
async function autoMetricPage(slug: string, period: unknown): Promise<MetricPageDefinition | null> {
  const auto = findAutoMetric(slug, Object.entries(await getMetricSupport()).map(([key, support]) => ({ key, ...support })), period)
  return auto && { slug, topic: slug, titleKeywords: slug, auto: true, ...auto }
}
