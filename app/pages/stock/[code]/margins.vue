<script setup lang="ts">
import type { WaterfallStep } from '~/components/stock/StockWaterfallChart.vue'
import { MARGIN_METRIC_CODES, MARGIN_RATE_CODES, NET_REVENUE_MARGIN_CODE, usesNetRevenueMargin, type StockMarginsPageResponse } from '#shared/types/stock-margins-page'
import type { MetricsHistoryEntry } from '#shared/types/metrics-history'
// /stock/:code/margins — 財報三率, the first child of the nav's own 財報三率 group. Built from the
// direct request「希望有頁面同時解釋 三率 的 關係」, which the three per-rate pages structurally
// cannot answer: each of those shows ONE rate over time, and the thing being asked about is the
// arithmetic BETWEEN them.
//
// Its own route file rather than a METRIC_PAGES entry, the same call balance-sheet.vue and
// dividend.vue already represent: MetricPageDefinition carries a single `metricCode`, and this
// page reads five together per period. Extending that registry to a metricCode ARRAY would have
// put a multi-series branch inside StockMetricDetailPage for exactly one consumer — the same
// `v-if="isBadge"` shape the badge/metric split was made to avoid (see hub-slugs.ts's own comment).
//
// WHY THIS ISN'T A THIN AGGREGATION of the three per-rate pages（the thing 實用內容系統 penalises）:
// the decomposition section below is content that exists on none of them and cannot — it spends
// the 毛利率→營業利益率 gap into its real components（推銷管理費用率、研發費用率）and the
// 營業利益率→稅後淨利率 gap into 業外損益與所得稅, per symbol. 研發費用率 has no page of its own at
// all. The history table carries all three rates in one grid so the gaps are readable down a
// column, which three separate single-column tables can't show.
//
// None of THIS APP'S OWN sentences here are evaluative. 三率三升 is the idiom this page's subject
// is usually taught with, and as a claim（"all three rising is good"）it is a judgement about a
// company, not an arithmetic fact — so the page was built without it, and every sentence written
// here describes the decomposition and nothing else, the same line this app holds on the rank and
// screener pages. The 三率三升 SECTION added later the same day（「三率三升的徽章可以加上去了」）does
// not cross that line: it is 數據中台's published badge, with its own citation, its own strict
// definition and its own misreadings text, rendered verbatim — the same standing as every other
// guru badge on this site. See that section's own comment.

const route = useRoute()
const code = computed(() => String(route.params.code))

const TOPIC = '財報三率'

// 圖（一張三條折線）在 StockRatioLinesChart，指標速覽畫同一張

const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)
// 型錄與這一頁的資料同時抓（2026-10-26，冷啟動，同 StockMetricDetailPage）：互不相依，原本一個等一個是兩波上游呼叫。
// 瀏覽器裡換頁不等資料（lazy，2026-10-23）：讀取中（pending）放答句與圖的骨架，不落到「目前沒有資料」
const [{ data: filterSchema }, { data: marginsData, error: marginsError, status: marginsDataStatus, pending: marginsPending, refresh: refreshMarginsData }] = await Promise.all([
  useFilterSchema(),
  useAsyncData<StockMarginsPageResponse | null>(
    () => `stock-margins-${code.value}`,
    async () => {
      return readOrNull($fetch<StockMarginsPageResponse>(`/api/stock/${code.value}/margins`, { retry: 0, timeout: BUSINESS_REQUEST_TIMEOUT_MS }), 'stock-margins')
    },
    { watch: [code], default: () => null, lazy: true }
  )
])
// 讀失敗 vs 真的沒資料（2026-10-11，照 StockMetricDetailPage）：載入完成後請求出錯（4xx 由 readOrNull 變成 null，不算）或 series 是 null
//（伺服器 settle 失敗）＝讀不到，交給全站讀取失敗彈窗；畫面留空，不說「目前沒有資料」
// 期別切換（2026-11-01，使用者：「可以讓財報三率也有近四季選項嗎」）：預設照舊單季（「請讓指標預設只用單季數字」）。兩種序列同一次請求
// 就有，切換是換資料不是重抓；basisLabel 穿過答句、表名與拆解，同杜邦頁
const basis = ref<'TTM' | 'Q'>('Q')
const basisLabel = computed(() => TIMEFRAME_LABELS[basis.value])
const activeSeries = computed(() => (basis.value === 'Q' ? marginsData.value?.series : marginsData.value?.ttmSeries))
// 銀行與金控只看純益率（2026-11-20，usesNetRevenueMargin），其他公司照舊三率。兩種期別一起看，切換期別不會換掉頁面的樣子；任一期別有值就畫圖，
// 圖卡裡的期別切換才不會跟著消失（保險的近四季要等 2026 年湊滿四季）
const seriesPair = computed(() => [marginsData.value?.series, marginsData.value?.ttmSeries])
const netRevenue = computed(() => seriesPair.value.some(series => usesNetRevenueMargin(series?.entries ?? [])))
const rateCodes = computed<readonly string[]>(() => (netRevenue.value ? [NET_REVENUE_MARGIN_CODE] : MARGIN_RATE_CODES))
const anyRate = computed(() => seriesPair.value.some(series => (series?.entries ?? []).some(entry => rateCodes.value.some(rateCode => entry.values[rateCode]?.value != null))))
const readFailed = computed(() => marginsDataStatus.value !== 'pending' && (!!marginsError.value || activeSeries.value === null))
const answerSkeleton = computed(() => (marginsPending.value ? `2026 Q2（${basisLabel.value}）毛利率 00.00%、營業利益率 00.00%、稅後淨利率 00.00%、財報公告日 2026-08-11。` : null))
watchLoadFailure(() => `stock-margins:${code.value}`, () => marginsError.value ?? readFailed.value, refreshMarginsData)

// 業務中台 returns oldest-first; this page reads newest-first everywhere（the table, the "latest"
// figures）, so it reverses once here rather than at each read site. The chart is the one consumer
// that wants the original ascending order back — time runs left to right on an x-axis.
//
// Periods with none of the three rates filed are dropped at the source rather than filtered at
// each read site: a financial gets 20 such periods back（confirmed live on 2891 — the history
// endpoint returns the period rows, with null in every value）, which rendered as a table of 18
// 尚無資料 cells before this filter. Only the leading and trailing ones go (trimEmptyEnds, since
// 2026-11-11): one with nothing inside the range stays, a gap on the chart and 無法計算 in the
// table, as on 杜邦 — 3158's 近四季 2024Q1 and Q3 had been dropped and the line drawn straight
// across them. A period missing only SOME of the three was always kept.
const ascending = computed<(MetricsHistoryEntry & { note?: string; remark?: string })[]>(() => {
  // 這一期的說明（2026-11-21，使用者 11-12 說「好」）：三率帶的同一則只寫一次，表格與提示框共用
  const list = trimEmptyEnds(activeSeries.value?.entries ?? [], entry => rateCodes.value.some(rateCode => entry.values[rateCode]?.value != null))
    .map(entry => ({ ...entry, remark: periodNotesText(rateCodes.value.map(rateCode => entry.values[rateCode])) || undefined }))
  if (basis.value === 'Q') return list
  // 近四季跨到只申報半年報那一年的期別：提示框寫原因（同杜邦）
  const quarterly = marginsData.value?.series?.entries ?? []
  return list.map(entry => ({ ...entry, note: semiannualWindowNote(entry, quarterly, rateCodes.value) }))
})
const periods = computed(() => historyTableRows(ascending.value))

const latest = computed(() => periods.value[0] ?? null)

const valueOf = (entry: MetricsHistoryEntry | null, metricCode: string): number | null => entry?.values[metricCode]?.value ?? null

const grossMargin = computed(() => valueOf(latest.value, 'grossMargin'))
const operatingMargin = computed(() => valueOf(latest.value, 'operatingMargin'))
const netProfitMargin = computed(() => valueOf(latest.value, 'netProfitMargin'))
const expenseRatio = computed(() => valueOf(latest.value, 'operatingExpenseRatio'))
const rdIntensity = computed(() => valueOf(latest.value, 'rdIntensity'))

// 數字一律固定兩位小數（rateText／signedText，shared/utils/number-format.ts）：拆解表要逐項加減對得起來

// The three rates all divide by the SAME 營收, which is the only reason they can be subtracted from
// each other at all — that is the whole mechanism this page exists to show, and it is also why a
// financial (whose income statement has no 營業收入 line in this sense) has no numbers here.
// 銀行有券商口徑的三率，但這一頁只給它純益率，所以拆解、瀑布圖、三率三升都看這一個（!netRevenue）
const hasRates = computed(() => !netRevenue.value && grossMargin.value !== null && operatingMargin.value !== null && netProfitMargin.value !== null)

// 毛利率 − 營業利益率 is an EXACT identity（both are ratios of the same denominator）, so the total
// operating-expense burden is always computable when the two rates exist. Its breakdown is not
// always available（a symbol may be missing one of the two expense ratios）, hence the two shapes.
const expenseTotal = computed(() => (grossMargin.value !== null && operatingMargin.value !== null ? grossMargin.value - operatingMargin.value : null))
const hasExpenseBreakdown = computed(() => expenseRatio.value !== null && rdIntensity.value !== null)
// What 推銷管理 + 研發 leave unexplained: 其他營業收益及費用 plus rounding. Measured at ±0.01 on six
// of seven non-financial symbols sampled and 0.18 on 2330 — shown as its own row rather than
// folded into another so no row ever carries a number it didn't earn.
//
// Signed as the amount to ADD to（毛利率 − 推銷管理 − 研發）to reach 營業利益率, i.e. om − that sum,
// NOT the leftover expense（expenseTotal − the two ratios）which is its negation. Written the other
// way round first and caught by reading the rendered table: 2330 printed「加減 … −0.18%」on a row a
// reader chains downward, where 55.92 + (−0.18) = 55.74 against a printed 56.10. Same convention as
// nonOperatingAndTax below, so both 加減 rows behave identically.
const otherOperating = computed(() =>
  hasExpenseBreakdown.value && grossMargin.value !== null && operatingMargin.value !== null
    ? operatingMargin.value - (grossMargin.value - expenseRatio.value! - rdIntensity.value!)
    : null
)
const nonOperatingAndTax = computed(() =>
  operatingMargin.value !== null && netProfitMargin.value !== null ? netProfitMargin.value - operatingMargin.value : null
)

const latestPeriodText = computed(() => (latest.value ? periodLabel(latest.value) : ''))

// The decomposition as a waterfall: one step per row of the table below, each carrying the y-range
// its bar spans（start → end）rather than a bare magnitude. Requested directly 2026-09-21
//（「三率之間是什麼關係section 那邊希望用瀑布圖而非表格」）— the table stayed, moved into a closed
// <details> beneath the chart, per this app's own document shape（question → answer → one chart,
// the rest in closed details）: a chart is the better READ of a chain of additions, but ECharts
// renders to canvas/SVG that no screen reader and no crawler can parse, so the numbers still have
// to exist as real table markup in the SSR HTML.
//
// `total: true` marks the three bars measured from zero（the rates themselves）; the others float
// between the running figure before and after them. Each delta's `end` is computed from the
// running total rather than by re-deriving it, so the bars are guaranteed to be the same chain the
// table prints — except the three totals, which are pinned to the rate's own filed value so a
// float-accumulated running figure can never drift the anchor bars off their real numbers.
// 保險業（2026 年 IFRS 17 起，數據中台的替代科目）：分母是保險收入、毛利是保險服務結果，營業利益還含投資等損益，所以營業利益率可能高過
// 毛利率（2816 2026Q3 15.46% 對 16.20%），不能照一般公司那樣逐項相減。推銷管理與研發費用率對它是 not_applicable_industry，用這個認；
// 拆解與瀑布圖只給逐項相減成立的公司（2026-11-20，「毛利率 15.46% 扣掉營業費用後是營業利益率 16.20%」那一句就是沒擋到）
const insurance = computed(() => !netRevenue.value && grossMargin.value !== null && latest.value?.values.operatingExpenseRatio?.nullReason === 'not_applicable_industry')
const decomposable = computed(() => hasRates.value && !insurance.value)

const waterfallSteps = computed<WaterfallStep[]>(() => {
  if (!decomposable.value || expenseTotal.value === null) return []
  const gross = grossMargin.value!
  const operating = operatingMargin.value!
  const net = netProfitMargin.value!
  const steps: WaterfallStep[] = [{ label: '毛利率', start: 0, end: gross, delta: null }]
  let running = gross
  const push = (label: string, amount: number) => {
    steps.push({ label, start: running, end: running + amount, delta: amount })
    running += amount
  }
  if (hasExpenseBreakdown.value) {
    push('推銷及管理', -expenseRatio.value!)
    push('研發', -rdIntensity.value!)
    // 正名「其他收益及費損」（2026-11-21，同每一期的說明用的詞）：這一段主要就是營業利益裡的其他收益及費損淨額，加上四捨五入差額
    push('其他收益及費損', otherOperating.value!)
  } else {
    push('營業費用', -expenseTotal.value)
  }
  steps.push({ label: '營業利益率', start: 0, end: operating, delta: null })
  running = operating
  push('業外與稅', nonOperatingAndTax.value!)
  steps.push({ label: '稅後淨利率', start: 0, end: net, delta: null })
  return steps
})

// 最新一期的每一率，缺的寫原因（證券沒有毛利率：「毛利率 不適用」）；銀行與金控只有純益率
const RATE_NAMES: Record<string, string> = { grossMargin: '毛利率', operatingMargin: '營業利益率', netProfitMargin: '稅後淨利率', [NET_REVENUE_MARGIN_CODE]: '純益率' }
const valueAnswer = computed(() => {
  const entry = latest.value
  if (!entry) return null
  const knowledgeDate = rateCodes.value.map(rateCode => entry.values[rateCode]?.knowledgeDate).find(Boolean)
  return joinClauses([
    ...rateCodes.value.map((rateCode, index) => `${index === 0 ? `${latestPeriodText.value}（${basisLabel.value}）` : ''}${RATE_NAMES[rateCode]} ${reasonedCellText(entry.values[rateCode], fixedRateText)}`),
    knowledgeDate ? `財報公告日 ${knowledgeDate}` : null
  ])
})

const relationAnswer = computed(() => {
  if (!decomposable.value || expenseTotal.value === null) return null
  return `三率的分母都是同一筆營收，可以逐項相減：毛利率 ${fixedRateText(grossMargin.value)} 扣掉營業費用後是營業利益率 ${fixedRateText(operatingMargin.value)}，再計入業外損益與所得稅後是稅後淨利率 ${fixedRateText(netProfitMargin.value)}。`
})

const history = computed(() => {
  const list = periods.value
  return historyTableText({ shortName: stockShortName.value, code: code.value, topic: netRevenue.value ? '純益率' : '財報三率', basis: basisLabel.value, count: list.length, from: list.length ? periodLabel(list.at(-1)!) : '', to: list.length ? periodLabel(list[0]!) : '' })
})
const historyAnswer = computed(() => (periods.value.length < 2 ? null : history.value.answer))
// 拆解表的表名（caption 藏起來，同 SharedTable 的 label；2026-10-13 統一）
const breakdownLabel = (topic: string) => `${stockShortName.value} ${code.value} ${latestPeriodText.value} 的${topic}拆解（${basisLabel.value}）`

// 三率三升（2026-09-21,「三率三升的徽章可以加上去了」）. Everything a reader sees here comes from
// the BACKEND — the badge's own summary, its threshold note, and the metric's own limitations and
// misreadings — with no sentence of this app's own beyond the question and the value line. That is
// the standing rule for metric prose, and it matters more than usual on this one: 三率三升 is an
// evaluative idiom, and the framing this page deliberately avoided when it was built（see this
// file's own top comment）is safe to show now precisely BECAUSE 數據中台 publishes it as a
// stated rule with a citation, a strict definition（雙重驗證: each rate must beat both the previous
// quarter and the same quarter last year）and its own misreadings warning that 3 分 says nothing
// about the SIZE of the profit. Writing that framing here instead would have been this app
// judging a company.
// Where this page's numbers come from, per metric, from the catalog — never a frontend copy.
// Added 2026-09-21 on finding this page cited no source at all; see collectMetricSources' own note.
const dataSources = computed(() => collectMetricSources(filterSchema.value?.categories ?? [], MARGIN_METRIC_CODES))
// 頁尾的相關頁面（2026-10-11 從「三率之間的關係」段落末移進 StockPageFooter）：每一率各自的頁，原始金額在損益表
// 頁尾第一個連結是新手專區的完整說明（2026-10-12「把教學、說明與指標頁面分開」）：這一頁只留一句定義
// 銀行與金控沒有三率的三頁可連，改連淨收益組成（2026-11-20）
const footerLinks = computed(() => netRevenue.value ? [
  { to: `/stock/${code.value}/net-revenue-composition`, label: '淨收益組成' },
  { to: `/stock/${code.value}/income-statement`, label: '損益表' }
] : [
  ...(learnStepForTerm('三率三升') ? [{ to: learnStepForTerm('三率三升')!, label: '三率三升怎麼看（新手專區）' }] : []),
  { to: `/stock/${code.value}/gross-margin`, label: '毛利率' },
  { to: `/stock/${code.value}/operating-margin`, label: '營業利益率' },
  { to: `/stock/${code.value}/net-profit-margin`, label: '稅後淨利率' },
  { to: `/stock/${code.value}/three-margins-rising`, label: '三率三升怎麼算的' },
  { to: `/stock/${code.value}/income-statement`, label: '損益表' }
])

const threeMarginsRising = computed(() => marginsData.value?.threeMarginsRising ?? null)
const risingBadge = computed(() =>
  findMetricInSchema(filterSchema.value?.categories ?? [], 'threeMarginsRising')?.metric ?? null
)

// Rendered even with NO reading, by direct instruction（「如果因為 歷史資料不夠 一樣要顯示徽章，
// 我們有區塊在做這件事情。這樣我看到了才有回補的機會」）— this REPLACES the first version, which
// hid the whole section unless the symbol had a score. Hiding it was the wrong call for exactly
// the reason given: threeMarginsRising is backfilled on 2330 and almost nowhere else（1 of 20
// large symbols, measured), and a section that disappears makes that gap invisible to the person
// who could go get it filled. Same treatment the badge TABLE on /stock/{code} already gives every
// other badge — 尚無資料 is a state worth showing, not an error to swallow.
//
// The educational half（summary / 判定方式 / 限制 / 常見誤讀）comes from the CATALOG, not from this
// symbol's reading, so it renders in full either way: a reader on a symbol with no score still
// learns what 三率三升 means and why this site defines it strictly.
const risingAnswer = computed(() => {
  const entry = threeMarginsRising.value
  const denominator = risingBadge.value?.badge?.threshold?.denominator ?? null
  if (!entry || entry.value === null) {
    // Deliberately does NOT name a cause. It said「資料還沒回補」while threeMarginsRising existed
    // only for 2330; after the 2026-09-21 market-wide backfill（1,745 of 2,058 symbols scored）the
    // remaining nulls are 數據中台's own insufficient_history / missing_input — a company
    // genuinely lacking a prior-quarter or year-ago figure, not a gap waiting to be filled. Stating
    // what the evaluation REQUIRES is true in both cases; blaming a backfill would not be.
    return `${stockShortName.value}最新一季的三率三升尚無資料。這項評定需要三個比率各自的單季數字，以及上一季與去年同季的同期數字，缺其中任何一項就沒有分數。`
  }
  const score = denominator ? `${entry.value} / ${denominator}` : String(entry.value)
  const verdict = entry.passed === null ? '無法判定' : entry.passed ? '符合' : '未符合'
  return joinClauses([
    `${stockShortName.value}最新一季的三率三升分數為 ${score}`,
    `判定 ${verdict}`,
    entry.knowledgeDate ? `財報公告日 ${entry.knowledgeDate}` : null
  ])
})

const description = computed(() => {
  if (!valueAnswer.value) return null
  const note = netRevenue.value ? '純益率是稅後損益占淨收益（利息淨收益加利息以外淨收益）的比率，銀行與金控適用。' : relationAnswer.value
  return clampDescription(`${stockShortName.value}（${code.value}）${joinSentences([valueAnswer.value, note]) ?? ''}`)
})

// noindex when this symbol has no rate at all（since 2026-11-20 banks and 金控 have 純益率 and brokers two of
// the three, so this is a company with no filings yet or a failed history call）. Same rule as the metric/badge templates: the page still renders whatever it has for
// a visitor who followed a link here, it just has nothing symbol-specific to be indexed for.
const noindex = computed(() => !valueAnswer.value)

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '財報三率關係與逐期數據',
  pathSuffix: '/margins',
  stock,
  summary,
  description,
  noindex,
  sectorCode: computed(() => profile.value?.sectorCode ?? null)
})

// The two chart OPTIONS that lived here moved to StockWaterfallChart.vue and
// StockMultiSeriesLineChart.vue on 2026-09-21, when the 償債能力比率 page（/stock/:code/solvency）
// needed both of them for its own chains. Extracted rather than copied: the waterfall's
// custom-series maths is tuned（the zero-crossing case, the 2px floor, label placement, the
// hand-applied text scale）and a second hand-maintained copy would have drifted from it silently.
// This page keeps what is ITS OWN — which steps the chain has, which codes the lines are, and how
// a number is formatted — and passes those in.
</script>

<template>
  <StockPageShell
    class="app-page app-page--compact stock-margins-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: dataSources, links: footerLinks }"
  >
    <StockQuestionSection id="stock-margins-value" :question="netRevenue ? `${stockShortName}（${code}）的純益率是多少？` : `${stockShortName}（${code}）的財報三率分別是多少？`" :answer="valueAnswer" :answer-skeleton="answerSkeleton">
      <StockRatioLinesChart v-if="anyRate" v-model:basis="basis" page="margins" :entries="ascending" />
      <SharedChartCard v-else-if="marginsPending"><div class="app-skeleton app-skeleton--chart" aria-hidden="true" /></SharedChartCard>
      <template v-else-if="readFailed" />
      <p v-else class="stock-margins-page__line">
        目前沒有這檔股票的財報三率資料。
      </p>
      <!-- 銀行與金控（2026-11-20）：為什麼這裡只有一率，寫在圖後面（卡片之前只放答句） -->
      <p v-if="insurance" class="stock-answer">保險業的三率（2026 年起）以保險收入為分母，毛利是保險服務結果，營業利益還含投資等損益，所以營業利益率可能高過毛利率，三率之間不能照一般公司那樣相減。</p>
      <p v-if="netRevenue" class="stock-answer">銀行與金控的損益表沒有營業收入、營業成本與毛利，這一頁看純益率：稅後損益占淨收益（利息淨收益加利息以外淨收益）的比率，算法同銀行年報的財務分析，銀行與金控之間可以互相比較。</p>
    </StockQuestionSection>

    <StockQuestionSection v-if="periods.length" id="stock-margins-history" :question="history.question" :answer="historyAnswer">
      <SharedTable :label="history.label">
        <thead>
          <tr>
            <th scope="col">期別</th>
            <th v-for="rateCode in rateCodes" :key="rateCode" scope="col" class="seo-table__num">{{ RATE_NAMES[rateCode] }}（%）</th>
            <th scope="col">財報公告日</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="entry in periods" :key="`${entry.fiscalYear}-${entry.fiscalQuarter}`">
            <tr>
              <th scope="row">{{ periodLabel(entry) }}</th>
              <td v-for="rateCode in rateCodes" :key="rateCode" class="seo-table__num" :title="nullReasonTitle(entry.values[rateCode])">{{ withoutUnit(reasonedCellText(entry.values[rateCode], fixedRateText), '%') }}</td>
              <td>{{ rateCodes.map(rateCode => entry.values[rateCode]?.knowledgeDate).find(Boolean) ?? '－' }}</td>
            </tr>
            <tr v-if="entry.remark" class="seo-table__remark">
              <td :colspan="rateCodes.length + 2"><span class="seo-table__remark-text">{{ entry.remark }}</span></td>
            </tr>
          </template>
        </tbody>
      </SharedTable>
    </StockQuestionSection>

    <StockQuestionSection v-if="relationAnswer" id="stock-margins-relation" question="三率之間是什麼關係？" :answer="relationAnswer">
      <!-- 瀑布圖 first, the table folded beneath it（2026-09-21,「三率之間是什麼關係section 那邊
           希望用瀑布圖而非表格」）. The table is kept rather than replaced: it is this section's
           only machine-readable and screen-reader-readable form of the same numbers — ECharts
           draws to SVG shapes with no semantics — and check-stock-pages.mjs's own `ssrTables`
           floor exists for exactly that reason. <details> is how the rest of this app parks a
           secondary view（see the document-shape rule: question → answer → one chart, rest in
           closed details）, and its contents are in the SSR HTML whether or not it is open. -->
      <StockWaterfallChart :steps="waterfallSteps" :format="fixedRateText" :format-signed="fixedSignedRateText" />

      <!-- Label sharpened 2026-09-21 after「瀑布圖底下的 看拆解表格 這樣還有意義嗎」— a fair
           question, since the waterfall now prints a signed value beside every bar and a sighted
           reader gets most of the table from the chart alone. It stays, for two reasons that
           have nothing to do with how it looks: ECharts draws to SVG shapes carrying no text
           semantics, so this table is the ONLY form of the decomposition a screen reader can
           read or a crawler can index — and the decomposition is this page's distinct content,
           the whole reason it isn't a thin re-print of the three per-rate pages. What the label
           says now is what a sighted reader actually gains by opening it: the full item names
           (the chart's axis has room for「推銷及管理」, not「推銷及管理費用率」) and the running
           figure at each step rather than just the step's own size. -->
      <details class="stock-margins-page__details">
        <summary>看完整項目名稱與逐列數字</summary>
        <SharedTable :label="breakdownLabel('財報三率')">
          <thead>
            <tr>
              <th scope="col">項目</th>
              <th scope="col" class="seo-table__num">占營收（%）</th>
            </tr>
          </thead>
          <tbody>
            <tr class="seo-table__result">
              <th scope="row" class="seo-table__step" data-op="">毛利率</th>
              <td class="seo-table__num">{{ withoutUnit(fixedRateText(grossMargin), '%') }}</td>
            </tr>
            <template v-if="hasExpenseBreakdown">
              <tr>
                <th scope="row" class="seo-table__text seo-table__step" data-op="−"><span class="visually-hidden">減：</span>推銷及管理費用率</th>
                <td class="seo-table__num">{{ withoutUnit(fixedRateText(expenseRatio), '%') }}</td>
              </tr>
              <tr>
                <th scope="row" class="seo-table__step" data-op="−"><span class="visually-hidden">減：</span>研發費用率</th>
                <td class="seo-table__num">{{ withoutUnit(fixedRateText(rdIntensity), '%') }}</td>
              </tr>
              <tr>
                <th scope="row" class="seo-table__text seo-table__step" data-op="±"><span class="visually-hidden">加減：</span>其他收益及費損（含四捨五入差額）</th>
                <td class="seo-table__num">{{ withoutUnit(fixedSignedRateText(otherOperating), '%') }}</td>
              </tr>
            </template>
            <tr v-else>
              <th scope="row" class="seo-table__text seo-table__step" data-op="−"><span class="visually-hidden">減：</span>營業費用合計</th>
              <td class="seo-table__num">{{ withoutUnit(fixedRateText(expenseTotal), '%') }}</td>
            </tr>
            <tr class="seo-table__result">
              <th scope="row" class="seo-table__step" data-op="＝"><span class="visually-hidden">等於：</span>營業利益率</th>
              <td class="seo-table__num">{{ withoutUnit(fixedRateText(operatingMargin), '%') }}</td>
            </tr>
            <tr>
              <th scope="row" class="seo-table__text seo-table__step" data-op="±"><span class="visually-hidden">加減：</span>業外損益與所得稅</th>
              <td class="seo-table__num">{{ withoutUnit(fixedSignedRateText(nonOperatingAndTax), '%') }}</td>
            </tr>
            <tr class="seo-table__result">
              <th scope="row" class="seo-table__step" data-op="＝"><span class="visually-hidden">等於：</span>稅後淨利率</th>
              <td class="seo-table__num">{{ withoutUnit(fixedRateText(netProfitMargin), '%') }}</td>
            </tr>
          </tbody>
        </SharedTable>
      </details>

    </StockQuestionSection>

    <!-- Gated on hasRates, NOT on having a score — see risingAnswer's own comment. A symbol whose
         three rates exist at all gets this section, with 尚無資料 when the evaluation isn't
         backfilled yet. A financial (no 營收 to divide by, so no rates at all) is the one case
         that skips it: the first section already explains why it has no 三率, and a second
         尚無資料 block would be noise rather than a visible gap.
         Placed last on purpose: it is a verdict about the TREND, and the table above is the
         trend it is a verdict about. -->
    <StockQuestionSection v-if="hasRates" id="stock-margins-rising" :question="`${stockShortName}最新一季是三率三升嗎？`" :answer="risingAnswer" />

    <!-- 三率三升一句定義（2026-10-12 起判定方式、限制、常見誤讀與出處在新手專區 /learn/three-margins-rising，頁尾第一個連結）。
         同樣只在有三率的公司出現。 -->
    <template #guide>
      <StockMetricGuide v-if="hasRates" id-prefix="stock-margins-rising" topic="三率三升" :definition="risingBadge?.badge?.summary ? [firstSentence(risingBadge.badge.summary)!] : []" />
    </template>
  </StockPageShell>
</template>

<style scoped>

/* One row per waterfall step, seven of them, each needing a full 16px label line plus its bar —
   so this is sized from the row count rather than reusing the line chart's height above. */
.stock-margins-page__details {
  margin-top: 16px;
}

/* ≥48px target for the disclosure toggle, this app's own floor — a <summary> is a real button to
   every browser but gets no size from the UA beyond its text's own line box. */
.stock-margins-page__details > summary {
  display: flex;
  align-items: center;
  min-height: 48px;
  cursor: pointer;
}

.stock-margins-page__line {
  margin: 0;
}
</style>
