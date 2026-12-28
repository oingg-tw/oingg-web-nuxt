import type { MetricsHistorySeries } from '#shared/types/metrics-history'
import type { StockSeriesPage, StockSeriesResponse } from '#shared/types/stock-series'
import type { CachedHistory } from '~/composables/stock/useMetricsHistory'
import type { ExDividendNotice } from '~/composables/stock/useExDividendNotices'
import type { StockDigestGroupResult, StockDigestPage, StockPageDigest } from '~/utils/stock-digest'
// One page-level useAsyncData per /stock/:code sub-page (2026-09-19, the stock-page a11y/SEO
// redesign) that puts REAL numbers into the server-rendered HTML. Before this, every card on these
// pages fetched client-side ($fetch inside a watch — useMetricsHistory/…), so the
// HTML a crawler received held the company name, one price and three ratios, and nothing else.
//
// Since the SEO build later the same day, the fetch is ONE same-origin call to
// /api/stock/:code/series?page=… (server/api/stock/[code]/series.get.ts): the per-page plan of
// metric groups（≤10 codes each, timeframe-pure）and the
// dividend history live on the server behind Nitro's cache（server/utils/stock-data.ts）. During
// SSR that call is an in-process function call; from the browser it is a same-origin request
// that never reaches 業務中台. The groups come back with their own request parameters, and the
// bigger ones（×20／×40 periods）feed the pages' visible tables（Phase 2 of the SEO build）.
//
// The bonus that makes existing cards render in SSR too: every successful group is written into
// the SAME useState caches those composables read（'metrics-history-cache' keyed by
// metricsHistoryCacheKey()）and listed in the superset index
// (useMetricsHistory.ts) — a card whose own request is a subset of a pre-warmed series then takes
// load()'s synchronous cache-hit path, renders real content on the server, and hydrates from the
// serialized state without refetching. The cache entries share the payload's own arrays（devalue
// serializes a shared reference once）, so pre-warming costs no extra payload bytes. A key that
// doesn't line up costs at most one extra client request, never a mismatch: the guards in those
// composables never fire a request on the server on a miss.
//
// Everything reactive is set up BEFORE the single await (Nuxt's asyncContext is off, so a composable
// call after an await inside this function would lose the Nuxt instance).


export interface UseStockPageDigestOptions {
  // The page's own stockShortName (from useStockDetailSummary) — for the meta description.
  shortName: Ref<string>
  // The dividend page's already-SSR'd ex-dividend notices（useExDividendNotices）, so its lead
  // sentence can quote the next ex-date without a second fetch.
  exDividendNotices?: Ref<Record<string, ExDividendNotice[]> | null | undefined>
  // 指標速覽的本益比（河流圖的最後一點）；函式：頁面在叫這支之後才讀它
  peRatio?: () => number | null
  // 瀏覽器裡換頁不等這一份（2026-10-23，換頁延遲）：只拿 description 寫 meta 的頁（指標速覽）可以開；拿 series 畫內容的頁要先有讀取中的
  // 樣子才能開。伺服器照樣等（Nuxt 的 lazy 只影響瀏覽器）
  lazy?: boolean
  // false：不寫摘要文字的頁（/learn 首頁只畫配息鏈）不讀型錄，digest 一律 null——145K 的篩選型錄不跟著進 payload（2026-11-12 PSI）
  digest?: boolean
}

// The first group on the page that carries `code` at `timeframe` with at least `minPeriods`
// entries — the digest's PE/PB percentile sentences read the stock's own quarterly history from
// whichever group happens to hold it（PE_TTM_20 on the index page, TTM_A_20 on 公司健檢, …）.
export function findSeriesWithCode(groups: StockSeriesResponse['groups'], code: string, timeframe: MetricsHistorySeries['timeframe'], minPeriods: number): MetricsHistorySeries | null {
  for (const series of Object.values(groups)) {
    if (series && series.timeframe === timeframe && series.limit >= minPeriods && series.codes.includes(code)) return series
  }
  return null
}

const VALUATION_HISTORY_QUARTERS = 20

// 只有 STOCK_DIGEST_PAGE_TOPIC 列的頁有摘要文字；cash-cycle 只取 series，digest 留 null。
function isDigestPage(page: StockSeriesPage): page is StockDigestPage {
  return page in STOCK_DIGEST_PAGE_TOPIC
}

export async function useStockPageDigest(code: Ref<string>, page: StockSeriesPage, options: UseStockPageDigestOptions) {
  // The page awaits the catalog at top level together with this composable (Promise.all, 2026-10-26) — same key, so this
  // call joins that request instead of starting another, and it has resolved before any card mounts (the shared-key rule).
  const schema = options.digest === false ? null : useFilterSchema().data
  // Same key as useStockDetailSummary's own call → deduped, not a second request.
  const { data: summary } = useStockSummary(code)
  const historyCache = useState<Record<string, CachedHistory>>('metrics-history-cache', () => ({}))
  const supersetIndex = useMetricsHistorySupersetIndex()

  const asyncData = useAsyncData<StockSeriesResponse | null>(
    () => `stock-series-${page}-${code.value}`,
    async () => {
      const symbol = code.value
      if (!symbol) return null
      return readOrNull($fetch<StockSeriesResponse>(`/api/stock/${symbol}/series`, { query: { page }, retry: 0, timeout: BUSINESS_REQUEST_TIMEOUT_MS }), 'stock-digest')
    },
    { watch: [code], default: () => null, lazy: options.lazy ?? false }
  )

  // Cache pre-warm — runs from the same payload on the server (before the cards' setup) and on
  // the client (idempotent re-write of what the payload already restored), so both renders see
  // identical caches. Failed groups（null）are skipped so a card's own load() can retry them.
  // Called explicitly right after the await below rather than through an immediate watcher: in
  // SSR Vue runs an `immediate` watcher exactly once during setup（with the still-null data）and
  // never again, so a watcher-only version silently skipped the server（found live 2026-09-19:
  // the pre-warmed cards dropped out of the SSR HTML）. The plain watcher registered before the
  // await covers client-side navigations between symbols.
  function prewarm(payload: StockSeriesResponse | null) {
    if (!payload) return
    for (const series of Object.values(payload.groups)) {
      if (!series) continue
      const key = metricsHistoryCacheKey(payload.symbol, series.codes, series.timeframe, series.limit)
      historyCache.value[key] = { entries: series.entries, total: series.total }
      if (!supersetIndex.value.some(entry => entry.key === key)) {
        supersetIndex.value.push({ symbol: payload.symbol, timeframe: series.timeframe, codes: series.codes, limit: series.limit, key })
      }
    }
  }
  watch(asyncData.data, prewarm)

  // 讀取失敗（2026-10-11）：載入完成後請求出錯＝讀不到（4xx 由 readOrNull 變成 null，不算），交給全站彈窗。個別群組是 null（伺服器逐群組 settle）時，
  // 卡片自己的 load() 會重抓並回報；直接讀群組的頁面（例如 cash-cycle）自己再看那一組。
  // 必須在 await 之前（2026-10-12 修）：原本放在 await 之後，那時已經沒有元件的作用範圍——每一頁都噴 onScopeDispose 警告，
  // 而且這個監聽沒綁在頁面上，離開頁面也不會清掉自己登記的讀取失敗。檔頭那條「await 之後不能再呼叫 composable」說的就是這個。
  const readFailed = computed(() => !!code.value && asyncData.status.value !== 'pending' && !!asyncData.error.value)
  watchLoadFailure(() => `stock-series:${page}:${code.value}`, () => asyncData.error.value ?? readFailed.value, () => asyncData.refresh())

  await asyncData
  prewarm(asyncData.data.value)

  const digest = computed<StockPageDigest | null>(() => {
    const payload = asyncData.data.value
    const categories = schema?.value?.categories
    if (!payload || payload.symbol !== code.value || !categories || !isDigestPage(page)) return null
    const latest: Record<string, StockDigestGroupResult> = {}
    for (const [name, series] of Object.entries(payload.groups)) {
      if (series) latest[name] = { timeframe: series.timeframe, entries: series.entries }
    }
    // Nearest ex-date first — same pick the dividend page's 下次除權息 answer makes (the API doesn't sort).
    const notices = options.exDividendNotices?.value?.[code.value] ?? []
    const nextExDividend = notices.length ? [...notices].sort((a, b) => a.exDate.localeCompare(b.exDate))[0]! : null
    return buildStockPageDigest({
      page,
      categories,
      latest,
      peHistory: findSeriesWithCode(payload.groups, 'peRatioExchangeBasis', 'TTM', VALUATION_HISTORY_QUARTERS)?.entries ?? null,
      pbHistory: findSeriesWithCode(payload.groups, 'pbRatio', 'Q', VALUATION_HISTORY_QUARTERS)?.entries ?? null,
      summary: summary.value ?? null,
      peRatio: options.peRatio?.() ?? null,
      nextExDividend
    })
  })

  const description = computed(() => buildStockMetaDescription(options.shortName.value, code.value, digest.value))

  return { digest, description, pending: asyncData.pending, series: asyncData.data, readFailed, refresh: asyncData.refresh }
}
