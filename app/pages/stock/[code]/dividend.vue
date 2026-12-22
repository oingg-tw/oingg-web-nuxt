<script setup lang="ts">
import type { StockDividendYieldHistoryResponse } from '#shared/types/stock-dividend-yield-history'
import type { CapitalIncreasesResponse } from '~/utils/capital-increases'
// 配股配息（路由 2026-09-17）。2026-09-19 依「畫面髒亂」改成文件式：問句區段、短答句、一張表。四段——殖利率是多少（答句＋
// 市場百分位量表）、近幾季的配息數字怎麼變化、歷年配了多少股利、下次除權息是什麼時候。資料全部在 SSR HTML 裡，來自
// /api/stock/:code/series?page=dividend（useStockPageDigest）。
// 2026-10-15 第一段改成先跟自己比（使用者：「重新設計 dividend 該指標都先跟自己比，就像其他多數指標一樣」）：殖利率歷年走勢＋答句
// 寫這檔自己近幾年的區間。殖利率歷史是業務中台 4dcd116 的 GET /stocks/:symbol/dividend-yield-history（月底取樣；2026-10-25 起自算的現金殖利率，同摘要卡的 liveCashDividendYield）。
// 原本第一段的全市場百分位與分布圖（StockDividendYieldPercentileCard）同日先拿掉（使用者：「跟其他配息公司比，殖利率在哪裡 這個
// 先刪掉。我另外想想怎麼辦」）；元件、分布圖的資料與 series 的 payerPercentile 2026-10-23 一起刪了（git 找得回來）。
// 2026-09-24 移出兩段：填息搬到 /stock/:code/dividend-fill（同一份 payload，填息仍在這裡的伺服器端算，只有渲染搬走）；
// 「股息從哪裡來」整段刪除（「這個區塊整個刪掉」，連同它唯一的卡片元件）。
const route = useRoute()
const code = computed(() => String(route.params.code))

const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)

// Always the route's own code — the earlier `stock.value ? [code] : []` was `[]` during SSR (the
// summary hadn't resolved when this ran), so the notices were never server-fetched and the
// ex-date clause appeared only after hydration (found 2026-09-19).
const { data: exDividendNotices } = useExDividendNotices(computed(() => [code.value]))
// 現金增資不是股利，下次除權息不寫它；這家有現增在進行時，答句下面一行連到現金增資頁（2026-11-26，使用者 11-25「好 案照建議」）。
// 只是一行指引，讀不到就不畫、不跳讀取失敗；等除權息也讀到才一起出現，換頁時答句不會先出現再被這一行推一次
const { data: capitalIncreases, status: capitalIncreaseStatus } = useFetch<CapitalIncreasesResponse>('/api/cached/market/capital-increases', {
  key: () => `capital-increases-${code.value}`,
  query: { symbols: code }
})
const capitalIncreaseLine = computed(() => (capitalIncreases.value ? stockCapitalIncreaseLine(capitalIncreases.value, code.value) : null))
const exDividendReady = computed(() => exDividendNotices.value && capitalIncreaseStatus.value !== 'pending' && capitalIncreaseStatus.value !== 'idle')

// 型錄、摘要、殖利率歷史同時抓（2026-10-26，冷啟動）：三支互不相依，原本一個等一個，業務中台冷的時候是三波一波等一波。
// 型錄仍在頁面頂層、卡片掛上之前 await 完（feedback_useasyncdata_shared_key_race memory），只是跟另外兩支一起等。
// lazy（2026-10-23，換頁延遲）：瀏覽器裡換頁不等摘要與殖利率歷史，第一段讀取中放骨架；伺服器照樣等。
// 殖利率歷史是次要資料，讀不到不擋整頁（scope section），只少第一段的圖與「自己的區間」那半句
const [, { digest, description, series }, { data: yieldHistory, pending: yieldPending, refresh: refreshYieldHistory }, { data: dividendText }] = await Promise.all([
  useFilterSchema(),
  useStockPageDigest(code, 'dividend', { shortName: stockShortName, exDividendNotices, lazy: true }),
  useFetch<StockDividendYieldHistoryResponse>(() => `/api/stock/${code.value}/dividend-yield-history`, {
    key: () => `stock-dividend-yield-history-${code.value}`,
    watch: [code],
    lazy: true
  }),
  // 定義段讀這一支的說明（長文字不在精簡目錄裡，2026-11-13）
  useMetricText('liveCashDividendYield')
])
const dividendDefinition = computed(() => firstSentence(dividendText.value?.description))
watchLoadFailure(() => `stock-dividend-yield-history:${code.value}`, () => yieldHistory.value?.entries === null, refreshYieldHistory, { scope: 'section' })
const yieldEntries = computed(() => yieldHistory.value?.entries ?? [])

const sectorCode = computed(() => profile.value?.sectorCode ?? null)
const { breadcrumbs } = useStockPageSeo({ code, shortName: stockShortName, topic: '配股配息', titleKeywords: '股利、殖利率與配息紀錄', pathSuffix: '/dividend', stock, summary, description, sectorCode })

const history = computed(() => series.value?.dividendHistory?.entries ?? [])
// 董事會（或股東會）已經通過、還沒發放的股利（2026-11-24，數據中台 resolvedNotYetDistributed；使用者 11-23 核准「董事會通過的股利」）：
// 除權息預告要等公司訂了除息日才有，這一段補上更早的那一步。依決議日新到舊
// 已經除息的不會在清單裡：數據中台照分派公告的季別對（2026-11-24 3a9676b 補上沒填季別的半年配，以日期加金額對）。網站不自己篩：
// 照金額與日期猜會誤刪，例 2330 第一季與第二季都是 7 元，第一季 9-16 除息、第二季還沒
const resolved = computed(() => [...(series.value?.dividendHistory?.resolvedNotYetDistributed ?? [])]
  .sort((a, b) => (b.boardResolutionDate ?? '').localeCompare(a.boardResolutionDate ?? '')))
const resolvedText = (value: number | null) => (value === null ? '－' : dividendAmount(value))
const resolvedAnswer = computed(() => {
  const latest = resolved.value[0]
  if (!latest) return null
  const resolution = latest.shareholderMeetingDate ? `股東會 ${latest.shareholderMeetingDate} 通過` : latest.boardResolutionDate ? `董事會 ${latest.boardResolutionDate} 通過` : '已經通過'
  const amounts = joinClauses([
    latest.cashDividend ? `現金股利 ${dividendAmount(latest.cashDividend)} 元${latest.cashDividendFromCapitalSurplus ? `（其中 ${dividendAmount(latest.cashDividendFromCapitalSurplus)} 元來自資本公積）` : ''}` : null,
    latest.stockDividend ? `股票股利 ${dividendAmount(latest.stockDividend)} 元` : null
  ], '')
  const more = resolved.value.length > 1 ? `，另外還有 ${resolved.value.length - 1} 筆` : ''
  return `${resolution} ${dividendPeriodLabel(latest.fiscalYear, latest.dividendPeriodStartDate, latest.dividendPeriodEndDate)}的股利：${amounts || '金額待公告'}，除息日還沒公布${more}。`
})

// 一頁一張表（2026-10-15，使用者：「為什麼又有 每季配息歷年變化 又有 年度股利歷年變化? 我們沒有統一說一個指標只能留一個表嗎?」→
// 留年度股利）：原本的「每季配息」表（近四季每股股利、盈餘發放率、現金流量股利保障倍數）拿掉，後兩支有自己的指標頁，連結在頁尾。

// ① 殖利率是多少？— scoped down to just the cash yield itself (2026-09-21, direct request
// 「stock/2330/dividend 不要有總覽概念，這樣資訊會太多。dividend 就讓它是現金殖利率就好。總回饋律那邊
// 才把股票股利與買回等等加總看」). Used to also state dividendPerShare/dividendPayoutRatio/
// shareholderYield/consecutiveDividendYears from the digest's fact texts — dropped, not trimmed for length:
// those four are a different question (how much did the company pay in total, from which
// mechanisms) than this one (what's the cash yield), and shareholderYield in particular now has
// its own dedicated page (/stock/:code/shareholder-yield, 2026-09-21) that IS the "add cash
// dividends + buybacks together" view — restating it here would be the same kind of duplication
// already removed from the badge/metric 目前值 cards.
const todayYieldText = computed(() => {
  const valuation = summary.value?.valuation
  if (valuation?.dividendYield === 0) return `${ZERO_YIELD_TEXT}（${valuation.dividendYieldDate}）。`
  return valuation?.dividendYield !== null && valuation?.dividendYield !== undefined
    ? `現金殖利率 ${valuation.dividendYield.toFixed(2)}%（${valuation.dividendYieldDate}）。`
    : null
})
// ① 先跟自己比：這檔自己每月月底的殖利率落在哪個區間。只陳述數字，不說高低代表什麼（不是買賣建議）
const ownRangeText = computed(() => {
  const values = yieldEntries.value.flatMap(entry => (entry.value === null ? [] : [entry.value]))
  if (values.length < 12) return null
  const sorted = [...values].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]!
  const from = yieldEntries.value[0]!.tradeDate.slice(0, 7)
  // 前一句已經寫了「目前沒有可計入殖利率的現金股利」就不在括號裡再寫一次（3710，2026-12-20）
  if (sorted.at(-1) === 0) return `${from} 以來每個月月底的現金殖利率都是 0${summary.value?.valuation?.dividendYield === 0 ? '' : `（${ZERO_YIELD_TEXT}）`}。`
  return `${from} 以來每月月底的現金殖利率介於 ${sorted[0]!.toFixed(2)}% 到 ${sorted.at(-1)!.toFixed(2)}%，中位數 ${median.toFixed(2)}%。`
})
const overviewAnswer = computed(() => joinSentences([todayYieldText.value, ownRangeText.value]))


const footerLinks = computed(() => [
  // 配息從哪來（2026-12-06 起是第 1 堂的真的公司對照頁：這家公司的毛利率、淨利率、每股盈餘到現金股利跟巷口咖啡並排；原本的 /learn/dividend-source 淘汰）
  { to: learnRealPath('earnings', code.value), label: `${stockShortName.value} ${code.value} 的配息從哪來（新手專區）` },
  { to: `/stock/${code.value}/dividend-payout-ratio`, label: '盈餘發放率' },
  { to: `/stock/${code.value}/dividend-coverage-ratio`, label: '現金流量股利保障倍數' },
  { to: `/stock/${code.value}/dividend-per-share`, label: '每股股利怎麼算的' },
  { to: `/stock/${code.value}/dividend-growth-rate`, label: '股利成長率怎麼算的' },
  { to: `/stock/${code.value}/consecutive-dividend-years`, label: '連續配息年數怎麼算的' }
])

// ③ the year rows summed（cash and stock separately）, newest year quoted.
const historyAnswer = computed(() => {
  const entries = history.value
  if (!entries.length) return null
  const latest = [...entries].sort((a, b) => b.fiscalYear - a.fiscalYear)[0]!
  const latestClauses = joinClauses([
    latest.cashDividend !== null ? `現金股利 ${dividendAmount(latest.cashDividend)} 元` : null,
    latest.exDividendDate ? `除息日 ${latest.exDividendDate}` : null
  ])
  return `${historyText.value.answer}${latestClauses ? `最近一個年度（${latest.fiscalYear} 年）：${latestClauses}` : ''}`
})
const historyText = computed(() => {
  const years = history.value.map(entry => entry.fiscalYear)
  return historyTableText({ shortName: stockShortName.value, code: code.value, topic: '年度股利', count: years.length, countUnit: '個年度', from: years.length ? `${Math.min(...years)} 年` : '', to: years.length ? `${Math.max(...years)} 年` : '' })
})

// ⑤ nearest scheduled ex-date（the notices endpoint only returns future events）.
const exDividendAnswer = computed(() => {
  const notices = exDividendNotices.value?.[code.value] ?? []
  if (!notices.length) return exDividendNotices.value ? '目前查無排定的除權息。' : null
  const next = [...notices].sort((a, b) => a.exDate.localeCompare(b.exDate))[0]!
  return joinClauses([`下次除${next.exType}日 ${next.exDate}`, next.cashDividend ? `現金股利 ${dividendAmount(next.cashDividend)} 元` : null, next.stockDividendRatio ? `每張配股 ${sharesPerLotText(next.stockDividendRatio)} 股` : null])
})
</script>

<template>
  <StockPageShell
    class="app-page stock-dividend-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    topic="配股配息"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: digest?.sources ?? [], freshness: digest && buildDigestFreshnessText(digest), links: footerLinks }"
  >
    <!-- 讀取中整句用骨架：答句的後半句要等殖利率歷史，先出前半句再長出後半句會把下面推動 -->
    <StockQuestionSection
      id="stock-dividend-yield"
      :question="`${stockShortName}（${code}）現金殖利率是多少？`"
      :answer="yieldPending ? null : overviewAnswer"
      :answer-skeleton="yieldPending ? '現金殖利率 0.00%（2026-10-22）。2021-10 以來每月月底的現金殖利率介於 0.00% 到 0.00%，中位數 0.00%。' : null"
    >
      <StockDividendYieldHistoryChart v-if="yieldEntries.length" :entries="yieldEntries" :cash-dividends="yieldHistory?.cashDividends ?? []" />
      <SharedChartCard v-else-if="yieldPending"><div class="app-skeleton app-skeleton--chart" aria-hidden="true" /></SharedChartCard>
    </StockQuestionSection>

    <StockQuestionSection v-if="history.length" id="stock-dividend-history" :question="historyText.question" :answer="historyAnswer">
      <StockDividendHistoryTable :entries="history" :label="historyText.label" />
    </StockQuestionSection>

    <StockQuestionSection v-if="resolved.length" id="stock-dividend-resolved" :question="`${stockShortName}已經通過、還沒發放的股利有哪些？`" :answer="resolvedAnswer">
      <SharedTable :label="`${stockShortName}已經通過、還沒發放的股利`" :caption="`${stockShortName}已經通過、還沒發放的股利（董事會或股東會通過的，新的在上）`">
        <thead>
          <tr>
            <th scope="col">股利期間</th>
            <th scope="col">決議日</th>
            <th scope="col" class="seo-table__num">現金股利（元）</th>
            <th scope="col" class="seo-table__num">其中資本公積（元）</th>
            <th scope="col" class="seo-table__num">股票股利（元）</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in resolved" :key="`${item.fiscalYear}-${item.dividendPeriodStartDate}`">
            <th scope="row">{{ dividendPeriodLabel(item.fiscalYear, item.dividendPeriodStartDate, item.dividendPeriodEndDate) }}</th>
            <td>{{ item.shareholderMeetingDate ? `股東會 ${item.shareholderMeetingDate}` : item.boardResolutionDate ? `董事會 ${item.boardResolutionDate}` : '－' }}</td>
            <td class="seo-table__num">{{ resolvedText(item.cashDividend) }}</td>
            <td class="seo-table__num">{{ resolvedText(item.cashDividendFromCapitalSurplus) }}</td>
            <td class="seo-table__num">{{ resolvedText(item.stockDividend) }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </StockQuestionSection>

    <StockQuestionSection id="stock-dividend-ex-date" question="下次除權息是什麼時候？" :answer="exDividendAnswer" answer-skeleton="目前查無排定的除權息。">
      <!-- 「下次除權息」卡片 2026-12-20 拿掉（使用者「按照建議執行」）：日期、現金股利、每張配股跟答句一字不差，沒排定時兩邊都是同一句。
           發放日除息前多半還沒公告（12/21～1 月底 28 家普通股全空），能多寫的只剩「最後買進日」，寫在具名公司旁邊像在提醒買進，不寫 -->
      <p v-if="exDividendReady && capitalIncreaseLine" class="stock-dividend-page__capital-increase">
        {{ capitalIncreaseLine }}。<NuxtLink :to="`/calendar/capital-increases#ci-${code}`" class="hub-inline-link stock-dividend-page__more">看現金增資明細 ›</NuxtLink>
      </p>
    </StockQuestionSection>

    <!-- 頁尾前的定義區（2026-10-14 指標頁一致性盤點，「關係頁補定義區」）：這一頁的主線是殖利率 -->
    <template #guide>
      <StockMetricGuide id-prefix="stock-dividend" topic="現金殖利率" :definition="dividendDefinition ? [dividendDefinition] : []" />
    </template>
  </StockPageShell>
</template>

<style scoped>
.stock-dividend-page__capital-increase {
  margin: 0;
}

/* 連結整段一起折，「›」不會單獨掉到下一行 */
.stock-dividend-page__more {
  white-space: nowrap;
}
</style>

