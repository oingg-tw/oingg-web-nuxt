<script setup lang="ts">
import type { RiverLatest, StockMetricPageResponse } from '#shared/types/stock-metric-page'
import type { MetricsHistoryTimeframe } from '#shared/types/metrics-history'
import type { MetricPageDefinition, RiverTimeframe } from '#shared/utils/metric-pages'
// Explicit, not auto-imported: a newly added file under shared/ isn't picked up until the dev
// server restarts, which showed up here as a live「findMetricCopy is not defined」500. The rest of
// this component's own helpers are imported explicitly too.
// The template for /stock/{code}/{slug} (2026-09-20): a metric's value, history, audit trail and
// definition, with no threshold to judge against and no 符合/未符合 anywhere on the page (the
// badge pages that had those joined METRIC_PAGES on 2026-11-26). Built from the direct
// request「stock/2330/eps 這樣的，我希望造訪的人除了看到 2330 EPS 多少，也可以知道甚麼是 EPS」,
// with「未來月營收等等的指標也可以比照這個模板去做」as the stated goal: adding a metric page is
// meant to be one entry in METRIC_PAGES (shared/utils/metric-pages.ts) and nothing else.
//
// Four question sections, the same document shape the rest of /stock/:code uses (question h2 →
// short number-led answer → one table): 目前值 → 逐期數據 → 怎麼看 → 是什麼. The 逐期數據 table is
// this page's required SSR table (check-stock-pages.mjs wants ≥1 on every sub-page).
//
const route = useRoute()
const code = computed(() => String(route.params.code))
const slug = computed(() => String(route.params.slug))

// 登記表的一筆，或照型錄自動開的頁（auto）：由分派的 [slug].vue 決定。換到別的 slug 會整頁重掛，所以這裡取一次就好
const props = defineProps<{ metricPage: MetricPageDefinition }>()
const metricPage = props.metricPage

const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)
// 型錄與這一頁的資料同時抓（2026-10-16）：互不相依，快取冷的時候原本要等型錄回來才開始問這一頁。
// lazy（2026-10-23，使用者：「手機…點按頁面以後，仍是呈現上一個頁面，經過一段時間以後才切換」）：瀏覽器裡換頁不等這一頁的資料，
// 先換上結構與骨架；伺服器照樣等資料再輸出（Nuxt 的 lazy 只影響瀏覽器，asyncData.js 的 onServerPrefetch）
const [{ data: filterSchema }, { data: fetchedMetric, error: metricError, status: metricStatus, pending: metricPending, refresh: refreshMetricData }, { data: pageText }, holdingText] = await Promise.all([
  useFilterSchema(),
  useAsyncData<StockMetricPageResponse | null>(
    () => `stock-metric-${code.value}-${slug.value}${metricPage.auto ? `-${metricPage.timeframe}` : ''}`,
    async () => {
      return readOrNull($fetch<StockMetricPageResponse>(`/api/stock/${code.value}/metric`, { query: { slug: slug.value, ...(metricPage.auto ? { period: metricPage.timeframe } : {}) }, retry: 0, timeout: BUSINESS_REQUEST_TIMEOUT_MS }), 'stock-metric')
    },
    { watch: [code, slug], default: () => null, lazy: true }
  ),
  // 說明與參考網址（長文字不在精簡目錄裡，2026-11-13）：只抓這一支
  useMetricText(metricPage.metricCode),
  // 金控改畫的那一支（集團資本適足率）的說明，同時抓
  metricPage.holdingMetricCode ? useMetricText(metricPage.holdingMetricCode) : null
])

// 金控的資本適足率頁畫金控集團資本適足率（MetricPageDefinition.holdingMetricCode）：跟伺服器同一份資料、同一支 drawnMetricCode
const metricCode = computed(() => drawnMetricCode(metricPage.metricCode, metricPage.holdingMetricCode, fetchedMetric.value?.series?.entries ?? []))
const drawsHolding = computed(() => metricCode.value !== metricPage.metricCode)
const metricText = computed(() => (drawsHolding.value ? holdingText?.data.value : pageText.value) ?? {})

// The metric's own catalog entry — unit, formula, sources and (when 數據中台 has written them)
// the description/limitations/misreadings prose. Never a frontend copy of any of it: this app
// reads metric metadata from GET /metrics precisely so the two can't disagree, and `eps` shipping
// with description/limitations/misreadings all null (2026-09-20, requested from analysis-ts) is
// exactly why every one of those sections below is conditional rather than assumed present.
const metricEntry = computed(() => findMetricInSchema(filterSchema.value?.categories ?? [], metricCode.value)?.metric ?? null)
const scale = computed(() => metricScale(metricEntry.value?.unit))
const unit = computed(() => (scale.value === 1 ? metricEntry.value?.unit ?? '' : '元'))
const metricData = computed(() => {
  const data = fetchedMetric.value
  if (!data || scale.value === 1) return data
  const { series, quarterly, provenance } = data
  return { ...data, series: scaleHistory(series, scale.value), quarterly: scaleHistory(quarterly, scale.value), provenance: provenance && { ...provenance, value: provenance.value === null ? null : provenance.value * scale.value } }
})
// 改畫的那一支的名字讀型錄（金控集團資本適足率）。圖表自己也判斷畫哪一支（指標速覽沒有這一頁的資料），所以給它的是名字本身
const holdingTopic = computed(() => {
  const metric = metricPage.holdingMetricCode ? findMetricInSchema(filterSchema.value?.categories ?? [], metricPage.holdingMetricCode)?.metric : undefined
  return metric ? metricDisplayName(metric) : undefined
})
// 頁面本身（標題、麵包屑）仍是 topic；說明段與頁尾的新手專區連結講的是畫出來的那一支
const guideTopic = computed(() => (drawsHolding.value && holdingTopic.value) || metricPage.topic)

// 定義：前端優先，型錄墊底（2026-09-22,「這個部分的文案我想改為放在前端」）. Only the definition is the frontend's
// (shared/utils/metric-copy.ts has the reasoning); everything else about a metric — formula, unit, periods, sources,
// reference links — still comes from GET /metrics and always will. A metric with no entry renders the catalog's description.
// 相關指標（2026-09-22,「分開總覺得哪裡怪怪的，資訊散落」）— set per entry in the registry, never
// here, and resolved to the destination's own topic so a rename can't strand a stale label. Empty
// for most pages on purpose: a page that links to everything adjacent links to nothing.
const related = resolveRelatedPages(metricPage.related)
// 頁尾的相關頁面（2026-10-11 統一進 StockPageFooter）：原始數字 → 公開說明 → 接著可以看
// 頁尾第一個連結是教這個名詞的那一課（2026-12-06 起；原本是舊版新手專區的指標教學頁，同一天淘汰）：沒有一堂教的就不放。這一頁只留一句定義（2026-10-12「把教學、說明與指標頁面分開」）
const learnStep = computed(() => learnStepForTerm(guideTopic.value))
const footerLinks = computed(() => [
  ...(learnStep.value ? [{ to: learnStep.value, label: `${guideTopic.value}怎麼看（新手專區）` }] : []),
  { to: `/stock/${code.value}/financial-statements`, label: `${stockShortName.value} ${code.value} 的財務報表原始數字` },
  ...(metricText.value?.referenceUrl ? [{ to: metricText.value.referenceUrl, label: `${guideTopic.value}的公開說明`, external: true }] : []),
  ...related.map(item => ({ to: `/stock/${code.value}/${item.slug}`, label: item.topic })),
  ...profileAxisLink.value
])
// 個股輪廓用到這一頁的數字時，頁尾連回去（useProfileAxisLink）
const profileAxisLink = useProfileAxisLink(code, slug)

const copy = computed(() => findMetricCopy(metricCode.value))
// 數值句裡的名字；頁面本身（標題、「是什麼」）仍用 topic。見 MetricPageDefinition.valueTopic。金控畫集團資本適足率時用它的名字
const valueTopic = computed(() => (drawsHolding.value && holdingTopic.value) || (metricPage.valueTopic ?? metricPage.topic))

// 成分的顯示名稱從型錄取，前端不放第二份中文（2026-09-28）。順序跟 partMetricCodes 一一對應，圖那邊
// 只認索引。
// 一起畫的第二支指標的顯示名稱。配對本身是 registry 的策展決定（compareMetricCode），
// 讀者沒有選單可改——2026-09-29 做過一版讓讀者自選，型錄裡同單位的候選多到 33–41 支，
// 使用者的判斷是「很混淆難用」。名字仍然從型錄讀，這樣上游改名時不用動我們。
const compareName = computed(() => {
  const code = metricPage.compareMetricCode
  if (!code) return undefined
  const metric = findMetricInSchema(filterSchema.value?.categories ?? [], code)?.metric
  if (!metric) return undefined
  return metric.nameSuffix ? `${metric.nameSuffix} ${metric.name}` : metric.name
})

// 組成畫在這一頁（partsOnPage，2026-12-08：股東回饋組成、營業費用組成併進股東總回饋率、每股營業費用）：給圖與歷年表的成分代碼與型錄的名稱
const partCodes = metricPage.partsOnPage ? metricPage.partMetricCodes : undefined
const partNames = computed(() => partCodes?.map(partCode => findMetricInSchema(filterSchema.value?.categories ?? [], partCode)?.metric.name ?? partCode))

// 對照指標自己支援的期別，從同一份型錄取（見 StockMetricHistoryChartInteractive 的 compareTimeframes
// 註解：不給的話，切到對照指標沒有的期別會讓整個請求 400、連主指標都畫不出來）。
const compareTimeframes = computed<MetricsHistoryTimeframe[]>(() => {
  const code = metricPage.compareMetricCode
  if (!code) return []
  const periods = findMetricInSchema(filterSchema.value?.categories ?? [], code)?.metric.fields.map(field => field.period) ?? []
  return (['TTM', 'Q', 'FY'] as const).filter(tf => periods.includes(tf))
})

// 右軸的第二支（registry 的 rightMetricCode；名稱、單位、期別從型錄讀）。rightMetricBar 畫成柱子（股本變化的流通股數）
const rightMetric = computed(() => {
  const code = metricPage.rightMetricCode
  const metric = code ? findMetricInSchema(filterSchema.value?.categories ?? [], code)?.metric : undefined
  if (!code || !metric) return undefined
  const periods = metric.fields.map(field => field.period)
  return { code, name: metric.name, unit: metric.unit ?? '', timeframes: (['TTM', 'Q', 'FY'] as const).filter(tf => periods.includes(tf)), bar: metricPage.rightMetricBar }
})

// 定義：前端改寫過的優先、型錄補空，組成頁也用同一個（metricDefinition）
const definition = computed(() => metricDefinition(copy.value, metricText.value))
// 歷年變化表一律單季口徑（2026-10-12）；沒有單季的指標退回頁面本身的口徑
const historySeries = computed(() => pickQuarterlyHistory(metricData.value?.quarterly, metricData.value?.series, metricCode.value))

// Which bases the 目前值 chart's toggle offers (2026-09-21, direct request「不是每個卡片都要用
// TTM，但是都要可以選擇1235年」) — read from the metric's own LIVE catalog entry (`fields`, the
// same array the screener's own field picker reads), never hardcoded per metricCode: a metric
// whose real basis set changes upstream picks that up automatically, the same reasoning every
// other "read from GET /metrics, don't keep a frontend copy" spot in this app already follows.
const availableTimeframes = computed<MetricsHistoryTimeframe[]>(() => {
  const periods = metricEntry.value?.fields.map(field => field.period) ?? []
  // N 年期排在年度後面、照年數（2026-12-09，保障倍數近 3 年、近 5 年兩頁併進這一頁：期別多了 3年、5年、10年）
  const lookbacks = periods.filter(period => period.endsWith('Y_FY')).sort((a, b) => Number.parseInt(a) - Number.parseInt(b)) as MetricsHistoryTimeframe[]
  return [...(['TTM', 'Q', 'FY'] as const).filter(tf => periods.includes(tf)), ...lookbacks]
})

// 這裡原本把伺服器抓的序列預熱進目前值圖表的快取（prewarmMetricHistoryChart），2026-10-21 刪掉：這一頁抓 20 期（STOCK_HISTORY_LIMIT，
// 「任何指標的歷史，放五年就好」），圖表要 40 期（近10年要 40 季），預熱從來沒對上過。圖本來就是瀏覽器掛載後才畫（vue-echarts），
// 伺服器畫佔位；資料晚到的 hydration 不一致由 useMetricsHistory 擋（hydration 結束前拿到的資料先不套用）

// 業務中台 returns oldest-first; newest-first is what both the lead sentence and the table want.
// 讀失敗 vs 真的沒資料（2026-09-30）。這兩件事在畫面上一直長得一模一樣——「目前沒有這檔股票的
// OO 資料」同時蓋掉了上游 400／502／逾時。業務中台 2026-09-30 給了一組實測過的判準：**「沒有資料」
// 在他們那一層只會以 200 出現**（found:false、空陣列、values 裡的 null），非 2xx 永遠不代表沒資料。
//
// 而我們這一層早就有這個 bit，只是沒有用：server 的 settle() 失敗時回 null，所以 `series === null`
// 就是「讀失敗」；200 但這家公司沒有這支指標的話，entries 照樣回來、只是 values 全 null（實測
// 2881 的存貨天數：20 期、值全 null）。所以不需要改 settle，也不需要新欄位。
// 2026-10-11：請求本身出錯（readOrNull 往上丟，4xx 才是 null）也算讀不到——原本只看 series，那種情況會說「目前沒有資料」
const readFailed = computed(() => metricStatus.value !== 'pending' && (!!metricError.value || metricData.value?.series === null))
// 讀不到時交給全站的讀取失敗彈窗（AppLoadFailureDialog），畫面上不再各自出訊息（2026-10-08）
watchLoadFailure(() => `stock-metric:${code.value}:${slug.value}`, () => metricError.value ?? readFailed.value, refreshMetricData)
// points／期別標籤／儲存格文字／歷年變化那一句都搬到 ~/utils/metric-history-points.ts
// （2026-10-01）：徽章頁也要那張歷年變化表，而這一頁除了表格之外還要用同一組數字算 <title>、
// meta description 與開頭那句，所以共用的是函式，不只是元件。
const points = computed(() => metricHistoryPoints(metricData.value?.series?.entries ?? [], metricCode.value, metricPage.timeframe))

const latest = computed(() => points.value[0] ?? null)
// 只有銀行有的指標（metricPage.bankOnly）在沒有任何一期有值的公司：寫誰才有，不畫空圖、不列一整排「無法計算」、不收錄
const bankless = computed(() => !!metricPage.bankOnly && !metricPending.value && !points.value.some(entry => entry.point?.value != null))

const cellTextOf = (point: { value: number | null; nullReason: string | null } | null | undefined): string => metricCellText(point, unit.value)
// 單季那兩句講的是一個**有值**的數字，沒有 null 的分支要處理，所以不經過 cellTextOf。
const valueTextOf = (value: number | null): string => metricCellText({ value, nullReason: null }, unit.value)

// Through cellTextOf, not valueTextOf: this string is the lead sentence, the <title> and the meta
// description, and「尚無資料」was wrong on all three for a company whose newest figure is null WITH a
// reason（1101's FCF 轉換率 since the zero-denominator guard landed）. 無法計算 is the honest word.
const latestValueText = computed(() => cellTextOf(latest.value?.point ?? null))

// 型錄名稱後綴寫的回看期間（近 1 年、近 8 季；2026-12-22 個股輪廓的組成指標）：期別是 Q，數字卻不是單季，答句、歷年表與計算依據都寫期間。
// 後綴還有「即時」「交易所」這類，只認「近」開頭的
const windowLabel = computed(() => (metricEntry.value?.nameSuffix?.startsWith('近') ? metricEntry.value.nameSuffix : null))
const timeframeLabel = computed(() => windowLabel.value ?? formatPeriodLabel(metricPage.timeframe) ?? '')

// 河流圖頁（本益比、股價淨值比）的答句、title、meta description 用圖的最後一點（2026-11-01，使用者選「摘要用圖的最新一點」：原本寫的是
// 財報公告日那天的數字，5314 股價淨值比答句 10.89、圖上 10/30 是 17.26）。期別跟圖的切換同一個（v-model:timeframe）；圖自己的資料
// 到了就用它（riverLive，同一支端點、一定跟圖一樣），之前（伺服器畫的、圖還在讀）用伺服器那一份。財報公告日的數字留在歷年表
const riverTimeframe = ref<RiverTimeframe>(metricPage.riverKind ? RIVER_TIMEFRAMES[metricPage.riverKind][0]! : 'TTM')
const riverLive = ref<RiverLatest | null | undefined>()
const riverLatest = computed(() => (riverLive.value !== undefined ? riverLive.value : metricData.value?.riverLatest?.[riverTimeframe.value] ?? null))
const riverLead = computed(() => {
  const point = riverLatest.value
  return point ? `${stockShortName.value}以 ${point.tradeDate} 收盤 ${groupThousands(point.price)} 元、${point.baseLabel}${point.baseLabel.endsWith('）') ? '' : ' '}${point.base} 元計算，${valueTopic.value}為 ${valueTextOf(point.ratio)}` : null
})
// 河流圖頁的計算依據算的是歷年表最新的一列（財報公告日的收盤價），跟上面那個數字不同，表格上面先說清楚；股價淨值比上面預設還用近四季平均
// 每股淨值，表格是期末的
const provenanceAnswer = computed(() => {
  const point = riverLatest.value
  return point ? `這張表算的是歷年表最新的一列，用財報公告日的收盤價；頁面最上面的 ${valueTextOf(point.ratio)}用的是最新收盤價${riverTimeframe.value === metricPage.timeframe ? '' : `和${point.baseLabel}`}。` : null
})

// 單季 + YoY（2026-09-21，直接要求「eps 要可以呈現單季與YOY」，引用財報狗「XX 2026年第2季EPS為
// 0.28元，季增-24.32%，近四季EPS為1.51元」為目標句型）.
//
// The 2026-09-21 basis question landed HERE rather than on METRIC_PAGES' own `timeframe` after one
// round trip: the first instruction（「請讓指標預設只用單季數字」, reason: 用單季來搜尋的人遠勝使用
// 近四季）was applied by flipping that field to Q, which turned out to break a BADGE page's own
// headline（its threshold is evaluated at the backend's basis, so a Q chart contradicted the
// number beside it）. The settled form（「那就照樣使用TTM，但是文案上單季優先。而且要連動網頁title」）
// keeps TTM as the DATA basis everywhere and makes 單季 the thing the PROSE and the <title> lead
// with — which is the 財報狗 title shape the request cited verbatim.
//
// Always Q basis regardless of `timeframe`
// above — a growth rate only means anything against a single quarter. 業務中台 returns
// oldest-first, so the LAST entry is the newest; `value` filters out a null-valued newest row
// (found() still returns the row shape even with no figure in it) rather than showing "0" or
// silently falling back to a stale prior quarter without saying so.
const latestQuarterly = computed(() => {
  const entries = metricData.value?.quarterly?.entries ?? []
  const last = entries[entries.length - 1]
  const value = last?.values[metricCode.value]?.value ?? null
  if (!last || value === null) return null
  const growthPoint = metricPage.quarterlyGrowthMetricCode ? last.values[metricPage.quarterlyGrowthMetricCode] : null
  const prior = entries.find(entry => entry.fiscalYear === last.fiscalYear - 1 && entry.fiscalQuarter === last.fiscalQuarter)?.values[metricCode.value]?.value ?? null
  return { fiscalYear: last.fiscalYear, fiscalQuarter: last.fiscalQuarter, value, prior, growth: growthPoint?.value ?? null, growthNote: yearAgoNoteText(growthPoint?.notes), bankNames: last.values[metricCode.value]?.bankNames ?? [] }
})

// 金控的逾期放款比率、覆蓋率是旗下銀行的數字（2026-11-22，設計 https://claude.ai/artifact/BffXAybhLkibJSNAcRTDkz）：答句接在數字後面寫是哪幾家，
// 兩家以上是合計（2887 台新、新光）。名字是數據中台統一的簡稱（886374b：玉山銀行、合作金庫銀行）。純銀行、申報只寫「銀行子公司」的期別沒有名字，不寫
const bankNote = computed(() => {
  const names = latestQuarterly.value?.bankNames ?? []
  return names.length ? `（旗下${names.join('與')}${names.length > 1 ? '合計' : '的數字'}）` : ''
})

// 最新一季是 0、這一頁又有 zeroText（合約資產、合約負債）：答句說「資產負債表上沒有列出…」、<title> 用固定片語，不寫「為 0%」。
// 見 MetricPageDefinition.zeroText
const zeroNotListed = computed(() => latestQuarterly.value?.value === 0 && !!metricPage.zeroText)

// 「台積電2026年第2季EPS為 27.3元」— the one clause the lead sentence AND the <title> both open
// with, written once so the two can't drift apart（「文案上單季優先。而且要連動網頁title」）.
const quarterlyLead = computed(() => {
  const q = latestQuarterly.value
  if (q && zeroNotListed.value) return `${stockShortName.value} ${q.fiscalYear}年第${q.fiscalQuarter}季的${metricPage.zeroText}`
  // 「（單季）」只在答句與 meta description，<title> 有自己的一份（字數預算）。近四季那一句本來就寫「近四季」（2026-10-23，使用者：
  //「要標清楚 到底是單季還是近四季」）
  if (q && windowLabel.value) return `${stockShortName.value}截至 ${q.fiscalYear}年第${q.fiscalQuarter}季的${windowLabel.value}${valueTopic.value}為 ${valueTextOf(q.value)}`
  return q ? `${stockShortName.value} ${q.fiscalYear}年第${q.fiscalQuarter}季（單季）${valueTopic.value}為 ${valueTextOf(q.value)}${bankNote.value}` : null
})

// The <title>'s own keyword phrase. useStockPageSeo prefixes「{短名} {代碼} 」and appends the brand
// suffix, so this contributes only the middle — which is why it drops the company name the lead
// sentence above repeats（財報狗's own title carries it once too:「嘉實(3158)2026年第2季EPS為1.98元,
// 季增32.0%,近四季EPS為7.19元」）.
//
// Budget: scripts/check-stock-pages.mjs holds the whole title to 32 CJK-equivalent characters, and
// this one is built from live figures, so it is MEASURED against that budget rather than assumed
// to fit. The 年增 clause 財報狗's own title carries is dropped here unconditionally（it stays in
// the page's lead sentence, which has no budget）, and the 近四季 tail is dropped too whenever the
// full form would overflow — which it does for a long topic name:「台積電 2330 2026年第2季營業利益
// 率為 60.3%，近四季 56.1%｜安盈選股」measures 32.5, over by half a character. Degrading by
// measurement rather than by shortening the wording keeps this correct for a long company name as
// well, which eats the same budget from the other end.
//
// Falls back to the static phrase before the Q figure has loaded, and on any metric with no Q
// basis at all, rather than emitting a title with a hole in it.
const TITLE_BUDGET = 32
// 「｜安盈選股」— appended by useStockPageSeo, outside what this computed returns.
const TITLE_BRAND_COST = 5

// Same full-width-counts-1 measure check-stock-pages.mjs applies, kept identical to it on purpose:
// a title that passes here must pass there.
function cjkLength(text: string): number {
  let length = 0
  for (const char of text) length += /[　-鿿＀-￯]/.test(char) ? 1 : 0.5
  return length
}

// Whether this page HAS a 近四季 figure distinct from its 單季 one. False on a Q-only metric, where
// `latest`（the timeframe series）and `latestQuarterly`（the Q fetch）are the very same period:
// without this guard such a page printed one number twice with the second labelled 近四季
//（「2026年第2季PBR為 9.66倍、近四季PBR為 9.66倍」）. pbRatio, added 2026-09-21 with the 市場估值
// group, is the first Q-only metric page — the bug did not exist before it because every entry in
// METRIC_PAGES until then was TTM.
const hasTrailingFigure = computed(() => metricPage.timeframe === 'TTM' && latest.value !== null)
// 答句與描述接在單季後面的那一句；近四季沒有數字時說為什麼，不寫成「為 無法計算」（nullAnswer 是整句都沒有數字的）
const trailingClause = computed(() => {
  if (!hasTrailingFigure.value) return null
  const point = latest.value?.point
  return point && point.value === null ? `近四季${nullReasonBrief(point.nullReason)}` : `近四季${valueTopic.value}為 ${latestValueText.value}`
})

const titleKeywords = computed(() => {
  // 河流圖頁跟著答句（「要連動網頁title」）：最後一點的數字與日期，超過字數就用固定片語
  const point = riverLatest.value
  if (point) {
    const river = `${valueTopic.value}為 ${valueTextOf(point.ratio)}（${dayInYear(point.tradeDate, holdingsTaipeiDate().slice(0, 4))} 收盤）`
    return cjkLength(`${stockShortName.value} ${code.value} `) + cjkLength(river) + TITLE_BRAND_COST <= TITLE_BUDGET ? river : metricPage.titleKeywords
  }
  const q = latestQuarterly.value
  // 值是 0 的那一句不放進 <title>：兩頁（合約負債占總資產比、占股本比）會變成同一個標題，主題名稱也不見了
  if (!q || metricPage.valueTopic || zeroNotListed.value) return metricPage.titleKeywords
  const quarterly = `${q.fiscalYear}年第${q.fiscalQuarter}季${windowLabel.value ?? ''}${valueTopic.value}為 ${valueTextOf(q.value)}`
  const prefix = cjkLength(`${stockShortName.value} ${code.value} `)
  if (latest.value?.point?.value == null || !hasTrailingFigure.value) return prefix + cjkLength(quarterly) + TITLE_BRAND_COST <= TITLE_BUDGET ? quarterly : metricPage.titleKeywords
  const full = `${quarterly}，近四季 ${latestValueText.value}`
  return prefix + cjkLength(full) + TITLE_BRAND_COST <= TITLE_BUDGET ? full : quarterly
})

// 讀取中的答句骨架：跟真的答句差不多長（單季、近四季、資料時間），字是透明的，只用來佔同樣的行數
const answerSkeleton = computed(() => (metricPending.value ? `${stockShortName.value} 2026年第2季（單季）${valueTopic.value}為 00.00、近四季${valueTopic.value}為 00.00、財報公告日 2026-08-11。` : null))

// 整個產業不適用（金融保險業的危機預警模型；2026-11-25 數據中台起，金融業的合約負債占股本比）：跟組成頁、河流圖一樣說「X依產業或財報格式不適用」，
// 不寫成「為 不適用、期別…」
const notApplicableAnswer = computed(() => (latest.value?.point?.nullReason === 'not_applicable_industry' ? `${stockShortName.value}的${valueTopic.value}${NOT_APPLICABLE_TEXT}。` : null))
// 最新一期沒有數字：說原因，不寫成「為 無法計算、期別…」（2026-12-03，nullValueAnswer）。meta description 也用這一句（2026-12-12：
// 2528 的答句說了口徑轉換，描述還是「營業現金流利潤率：無法計算、期別 近四季、資料期間 2026 Q3」）
const nullAnswer = computed(() => {
  const point = latest.value?.point
  if (!latest.value || !point || point.value !== null) return null
  const period = periodLabel(latest.value, metricPage.timeframe)
  return nonPositiveBaseAnswer(stockShortName.value, period, valueTopic.value, metricPage.riverKind, point.nullReason) ?? nullValueAnswer(stockShortName.value, `${period}（${timeframeLabel.value}）`, valueTopic.value, point.nullReason, metricPage.metricCode)
})

const valueAnswer = computed(() => {
  if (riverLead.value) return joinClauses([riverLead.value])
  if (!latest.value || bankless.value) return null
  if (notApplicableAnswer.value) return notApplicableAnswer.value
  // 財報狗's own shape when a real 單季 figure exists: 單季值 → 年增（財報狗原句是季增，這個目錄
  // 沒有季增率可用，改用年增，見 METRIC_PAGES 裡 eps 這筆自己的註解）→ 近四季值. Falls back to the
  // original TTM-only sentence for any metric page with no quarterlyGrowthMetricCode declared —
  // not every future metric (revenue, ROA, …) will have one the day it ships.
  const q = latestQuarterly.value
  if (q) {
    const yearAgo = q.growth !== null ? yearAgoClause(q.value, q.prior, fixedRateText(q.growth), valueTextOf) : null
    return joinClauses([
      quarterlyLead.value,
      yearAgo && yearAgo + q.growthNote,
      trailingClause.value,
      latest.value.point?.knowledgeDate ? `財報公告日 ${latest.value.point.knowledgeDate}` : null
    ])
  }
  if (nullAnswer.value) return nullAnswer.value
  // No「目前」in front of the figure. It was there until 2026-09-21 and was accurate enough while
  // every metric page was a filed accounting figure, but the 市場估值 group added price-based
  // ratios and analysis-ts confirmed how those are built: peRatio/pbRatio divide by the close on
  // the FILING's own knowledge date, a frozen historical price, not today's. 「目前的PER」beside
  // 「資料時間 2026-08-11」was claiming something the number does not carry. The clauses that
  // follow already state the period and the knowledge date, so deleting the word costs nothing and
  // is correct for every metric rather than just the price-based ones.
  return joinClauses([
    `${stockShortName.value}的${valueTopic.value}為 ${latestValueText.value}`,
    `期別 ${timeframeLabel.value}`,
    `資料期間 ${periodLabel(latest.value, metricPage.timeframe)}`,
    latest.value.point?.knowledgeDate ? `財報公告日 ${latest.value.point.knowledgeDate}` : null
  ])
})

const historyAnswer = computed(() => metricHistoryAnswer(points.value, { shortName: stockShortName.value, topic: valueTopic.value, timeframe: metricPage.timeframe }))

const description = computed(() => {
  if (!latest.value) return null
  // 單季 first here too（「文案上單季優先」）— this is the snippet a searcher reads under the title,
  // so it opens on the same figure the title does. The TTM value follows in the same sentence
  // rather than being dropped: the two together are what the 財報狗 shape states.
  const lead = riverLead.value
    ? joinClauses([riverLead.value])
    : notApplicableAnswer.value
    ? notApplicableAnswer.value
    : quarterlyLead.value
    ? joinClauses([quarterlyLead.value, trailingClause.value])
    : nullAnswer.value
    ? nullAnswer.value
    : joinClauses([
      `${stockShortName.value}（${code.value}）${valueTopic.value}：${latestValueText.value}`,
      `期別 ${timeframeLabel.value}`,
      `資料期間 ${periodLabel(latest.value, metricPage.timeframe)}`
    ])
  return clampDescription(joinSentences([lead, historyAnswer.value, definition.value]) ?? '')
})

// noindex whenever the page has nothing symbol-specific to say, the same rule the badge template
// uses: no value at all, or a catalog entry so bare that the「是什麼」section can only show a
// formula and a link. Both degrade the page rather than erroring it — a visitor who followed a
// link here still gets whatever there is.
// 照型錄自動開的頁同一條規則：有定義就收錄（使用者 2026-12-22「維持不收錄，等定義補齊再開放」，12-25 型錄全部補齊）；格子連到別頁的那幾支
//（METRIC_PAGE_ALIASES）在那一頁已經有同一個數字，自動開的這一頁不收錄
const duplicate = !!metricPage.auto && (METRIC_PAGE_ALIASES[metricPage.metricCode] ?? metricPage.slug) !== metricPage.slug
const noindex = computed(() => duplicate || !latest.value || bankless.value || !definition.value)

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: metricPage.topic,
  titleKeywords,
  pathSuffix: `/${metricPage.slug}`,
  stock,
  summary,
  description,
  noindex,
  sectorCode: computed(() => profile.value?.sectorCode ?? null)
})
</script>

<template>
  <StockPageShell
    class="stock-metric-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="metricPage.topic"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: metricEntry?.sources ?? [], links: footerLinks }"
  >
    <StockQuestionSection id="stock-metric-value" :question="`${stockShortName}（${code}）的${valueTopic}是多少？`" :answer="valueAnswer" :answer-skeleton="answerSkeleton">
      <!-- 期別/資料期間/資料時間 lines removed 2026-09-21（直接要求「stock-page-section
           stock-question-section 移除重複資訊」）— StockQuestionSection's own :answer prop
           (valueAnswer below) already states all three in one sentence directly above this
           card; these were the exact same three facts restated as separate lines right under
           it. The big number stays — it's a different visual role (large, scannable at a
           glance), not a duplicate of the sentence in the way plain repeated text is. -->
      <template v-if="!bankless && (latest || metricPending)">
        <!-- No big value number here. There WAS one（a bare 2rem figure until 2026-09-21,
             then briefly a labelled stat block）, removed by direct decision after「看久了很
             突兀，有其他方式可以優化UIUX嗎?」and a look at the labelled version. The reason it
             read badly was never its size: the section's own answer sentence directly above
             already states the value, its period and its knowledge date, and the chart below
             plots the same series — so any figure here was the same fact a third time. The
             sentence and the chart both stay; nothing was lost with it. -->
        <StockValuationRiverChart v-if="metricPage.riverKind" v-model:timeframe="riverTimeframe" :symbol="code" :kind="metricPage.riverKind" @latest="value => { riverLive = value }" />
        <StockMetricHistoryChartInteractive
          v-else
          :symbol="code"
          :metric-code="metricPage.metricCode"
          :holding-metric-code="metricPage.holdingMetricCode"
          :holding-topic="holdingTopic"
          :topic="valueTopic"
          :unit="unit"
          :scale="scale"
          :default-timeframe="metricPage.timeframe"
          :available-timeframes="availableTimeframes"
          :compare-metric-code="metricPage.compareMetricCode"
          :compare-name="compareName"
          :compare-timeframes="compareTimeframes"
          :right-metric="rightMetric"
          :line="metricPage.line"
          :part-codes="partCodes"
          :part-names="partNames"
          :server-entries="partCodes && metricData?.series?.entries"
          :negated-part-codes="partCodes && metricPage.negatedPartMetricCodes"
          :part-others="partCodes && metricPage.partOthers"
        />
      </template>
      <!-- 讀不到：彈窗會說明並自動重讀；這裡留空，免得落到下一行「目前沒有資料」 -->
      <template v-else-if="readFailed" />
      <p v-else class="stock-metric-page__line">{{ metricPage.bankOnly && metricPage.auto ? `${valueTopic}${metricPage.bankOnly}，${stockShortName}不適用。` : metricPage.bankOnly ? `${stockShortName}沒有${valueTopic}：${metricPage.bankOnly}。` : `目前沒有這檔股票的${valueTopic}資料。` }}</p>
    </StockQuestionSection>

    <!-- 段落統一（2026-10-14，指標頁一致性盤點，使用者：「每個單獨頁面，就是一張圖 一張表，通常表就是歷史的資料」「審計功能要保留」）：
         圖 → 歷年表 → 計算依據（審計）→ 定義 → 頁尾。同類股中位數拿掉（只有 5 頁有）；組成段搬到各自的組成頁
        （StockMetricCompositionPage）；拆不出組成的說明（compositionNote）併進定義。2026-12-08 起營業費用與股東總回饋率的組成
         畫回這一頁（partsOnPage）：圖就是疊起來的長條，歷年表多成分欄，仍是一張圖一張表 -->
    <StockMetricHistorySection
      v-if="historySeries && !bankless"
      :entries="historySeries.entries"
      :metric-code="metricCode"
      :timeframe="historySeries.timeframe"
      :topic="valueTopic"
      :unit="unit"
      :short-name="stockShortName"
      :code="code"
      :listed-on="metricPage.riverKind ? profile?.listedDate?.toISOString().slice(0, 10) : null"
      :basis="windowLabel ?? undefined"
      :part-codes="partCodes"
      :part-names="partNames"
      :negated-part-codes="partCodes && metricPage.negatedPartMetricCodes"
    />

    <!-- 沒算進每股盈餘的賣股利益（2026-12-25，使用者選甲）：近四季不小的公司才有 -->
    <StockDisposalGainSection v-if="metricData?.disposalGain" :code="code" :short-name="stockShortName" :rows="metricData.disposalGain" :slug="autoMetricSlug(metricPage.disposalGainMetricCode!)" />

    <!-- 減資（2026-11-24）：股本為什麼變少，接在股數的歷年表後面 -->
    <StockCapitalReductionsSection v-if="metricPage.capitalReductions" :code="code" :short-name="stockShortName" />

    <!-- 計算依據（2026-10-01 補上）。徽章頁從 2026-09-20 就有這張表，46 個指標頁一直沒有——
         同一個端點、同一個元件。14 支損益表逐行的每股指標上游還不支援（見 metric.get.ts 的註解），
         那些頁面的 provenance 是 null，這一段不渲染。 -->
    <StockMetricProvenanceSection :symbol="code" :short-name="stockShortName" :topic="valueTopic" :provenance="bankless ? null : metricData?.provenance ?? null" :expected-value="latest?.point?.value ?? null" :result="latest ? { value: latestValueText, basis: timeframeLabel, period: periodLabel(latest, metricPage.timeframe) } : null" :answer="provenanceAnswer" :note="historySeries?.timeframe === metricPage.timeframe ? null : periodNotesText([metricData?.provenance])" />

    <!-- 段落分三區（2026-09-30 重排，順序 2026-10-01 調整）：前面是**這家公司自己的數字**
         （是多少／組成／歷年變化／怎麼算出來的），
         這裡開始是**任何公司都適用的通則**，最後是頁尾。
         分區的理由是讀者分得出哪句話是這家公司的、哪句是常識——混在一起就分不出來。
         2026-10-12 起通則只留一句定義（「把教學、說明與指標頁面分開」）：變大或變小、要跟誰比、什麼時候會看錯
         搬到新手專區 /learn/{指標}；那些頁 12-06 淘汰，文案 12-13 刪掉（使用者選）。頁尾第一個連結是教這個名詞的那一課。

         「是什麼」從最後搬到通則區的最前面。它原本擺最後不是「定義放最後」的決定：那一段掛著
         「X 是什麼？」的標題，但五行裡有四行是出處與導航（資料來源、看原始財報、公開說明、
         接著可以看），真正答「是什麼」的只有第一行——擺最後的是頁尾，定義只是被順路帶下去。
         拆開之後定義回到它該在的位置，頁尾留在頁尾、不再假裝是一個問句段落。

         沒有搬到第 1 位（看到數字後立刻定義），是因為讀者搜的是「台積電 資產報酬率」，答案要在
         最前面——那是本站既有的立場，不為這件事翻掉；而且擠進去會把公司事實那三段切開。 -->
    <template #guide>
      <StockMetricGuide id-prefix="stock-metric" :topic="guideTopic" :definition="[...(definition ? [firstSentence(definition)!] : []), ...(metricPage.compositionNote ? [metricPage.compositionNote] : []), ...(partCodes && metricPage.partsNote ? [metricPage.partsNote] : []), ...(metricPage.chartNote ? [metricPage.chartNote] : []), ...(metricPage.riverKind ? [RIVER_NOTE] : [])]" />
    </template>
  </StockPageShell>
</template>

<style scoped>
.stock-metric-page__line {
  margin: 8px 0 0;
  font-size: 1rem;
  line-height: 1.7;
  color: var(--el-text-color-primary);
}
</style>
