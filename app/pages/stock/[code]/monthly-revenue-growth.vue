<script setup lang="ts">
import type { FactorHistoryCode, MetricHistoryResponse } from '~/utils/factor-history'

// /stock/:code/monthly-revenue-growth — 月營收年增率（2026-10-23 從 /monthly-revenue 拆出來，使用者：「monthly-revenue 現在比較像是
// 月營收年增率 而不是月營收 希望可以拆分為兩個頁面」），歸在成長動能。金額（月營收、月增率、累計營收）在 /monthly-revenue。
//
// EXACTLY ONE CHART（2026-09-23,「monthly-revenue 維持使用一個圖表就好」），the pair 財報狗 draws: 月均價 and 月營收年增率. Since
// 2026-10-14 the 年增率 is BARS coloured by sign（漲色正、跌色負，the metric pages' own bar rule）under the 月均價 line, chosen for
// how fast a negative month reads; the chart itself lives in StockMonthlyRevenueChart (measure="yoy").
//
// Why a year-on-year rate at all: Taiwanese monthly revenue is strongly seasonal, so a 電子 company's December against its February
// is not a comparison — the rate against the same month a year earlier is the series a reader can actually compare month to month.
//
// 月均價, not the month-end close: a month's revenue is a FLOW over the whole month, so the price beside it covers the whole month
// too（see MonthlyPrice's own comment）. Two axes because 元 and % share nothing. Not daily closes either: the user asked on 2026-11-15
// and kept 月均價（「你是對的」）. One price per bar keeps the tooltip on the month. Unadjusted daily closes drop on ex-dividend days and
// read as crashes. Five years would go from 60 points to about 1,250 on a weak phone. A price reaction to the release（around the 10th of
// the next month）would be a separate daily chart with release markers.
//
// SEPARATE FROM /stock/:code/revenue-growth, which is the metric page for revenueGrowthRate.Q — the same idea at QUARTERLY resolution,
// computed by 數據中台 from the financial statements. This page is the monthly filing（MOPS t187ap05_L）, which arrives on the 10th
// of the following month and is the earliest number a reader gets about a company's current trading.
const route = useRoute()
const code = computed(() => String(route.params.code))

const TOPIC = '月營收年增率'

// 個股輪廓用到的兩支月營收指標（2026-12-22，#factor-pages 甲：併進這一頁當兩段，不各開一頁）：標準化未預期營收、近三個月營收年增率變化。
// 跟這一頁的月營收一起讀（factor-history.ts）
const factorFetch = (metric: FactorHistoryCode) => useFetch<MetricHistoryResponse>(() => `/api/cached/stocks/${code.value}/metric-history`, { query: factorHistoryQuery(metric), key: () => `stock-factor-${metric}-${code.value}`, watch: [code] })
const [{ data, ascending, descending, latest, hasData, readFailed, dataSources, pending }, acceleration, surprise, { data: accelerationText }, { data: surpriseText }] = await Promise.all([
  useMonthlyRevenuePage(code),
  factorFetch('revenueYoy3mChange3m'),
  factorFetch('sus'),
  useMetricText('revenueYoy3mChange3m'),
  useMetricText('sus')
])
const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
// 讀不到（不是 404）時畫面不說「沒有」，交給全站的讀取失敗提示（它會自動重讀）
for (const [metric, read] of [['revenueYoy3mChange3m', acceleration], ['sus', surprise]] as const) {
  watchLoadFailure(() => `stock-factor:${metric}:${code.value}`, () => (read.error.value && read.error.value.statusCode !== 404 ? read.error.value : null), read.refresh)
}
const accelerationEntries = computed(() => factorHistoryEntries(acceleration.data.value, 'revenueYoy3mChange3m'))
const surpriseEntries = computed(() => factorHistoryEntries(surprise.data.value, 'sus'))
const accelerationAnswer = computed(() => factorAnswer(stockShortName.value, 'revenueYoy3mChange3m', factorLatest(acceleration.data.value)))
const surpriseAnswer = computed(() => factorAnswer(stockShortName.value, 'sus', factorLatest(surprise.data.value)))
const profileAxisLink = useProfileAxisLink(code, 'monthly-revenue-growth')
// 定義：月營收年增率，再接畫出來的那幾段的型錄說明（數據中台改了這裡跟著改）；標題列出這一頁畫到的數字
const guideParts = computed(() => [
  { topic: TOPIC_GUIDE.topic, text: TOPIC_GUIDE.summary },
  ...(accelerationEntries.value.length > 1 && accelerationText.value?.description ? [{ topic: '近三個月營收年增率變化', text: accelerationText.value.description }] : []),
  ...(surpriseEntries.value.length > 1 && surpriseText.value?.description ? [{ topic: '標準化未預期營收', text: surpriseText.value.description }] : [])
])
const TOPIC_GUIDE = findLearnTopic('monthly-revenue')!
const footerLinks = computed(() => [
  { to: `/stock/${code.value}/monthly-revenue`, label: '月營收' },
  ...(learnStepForTerm(TOPIC_GUIDE.topic) ? [{ to: learnStepForTerm(TOPIC_GUIDE.topic)!, label: `${TOPIC_GUIDE.topic}怎麼看（新手專區）` }] : []),
  { to: `/stock/${code.value}/revenue-growth`, label: '營收成長年增率（季報）' },
  ...profileAxisLink.value
])

const tableText = computed(() => historyTableText({ shortName: stockShortName.value, code: code.value, topic: '月營收年增率', count: ascending.value.length, countUnit: '個月', from: ascending.value[0]?.yearMonth ?? '', to: latest.value?.yearMonth ?? '' }))

const answer = computed(() => {
  const entry = latest.value
  if (!entry) return ''
  return `${stockShortName.value}（${code.value}）${entry.yearMonth} 月營收年增率 ${monthlyRevenueRateText(entry.yoyChangePct, entry.yoyChangePctNullReason)}、今年累計營收年增率 ${monthlyRevenueRateText(entry.cumulativeChangePct, entry.cumulativeChangePctNullReason)}。`
})

// The company's OWN filed explanation, shown verbatim and attributed. 「無」is a real answer — the company said nothing was unusual —
// and is kept distinct from having filed nothing at all. 變動原因說的是比去年同期多或少，所以在年增率這一頁
const latestNote = computed(() => {
  const note = latest.value?.note
  if (!note || note === '無') return null
  return note
})

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '月營收年增率',
  pathSuffix: '/monthly-revenue-growth',
  stock,
  description: computed(() =>
    clampDescription(
      hasData.value
        ? `${stockShortName.value}（${code.value}）近 ${ascending.value.length} 個月的月營收年增率與今年累計營收年增率，含公司自行說明的營收變動原因，資料來自公開資訊觀測站每月申報。`
        : `${stockShortName.value}（${code.value}）目前沒有月營收申報資料。`
    )
  ),
  sectorCode: computed(() => profile.value?.sectorCode ?? null)
})
</script>

<template>
  <StockPageShell
    class="stock-monthly-revenue-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: dataSources, links: footerLinks }"
  >
    <StockQuestionSection
      id="stock-monthly-revenue-growth"
      :question="`${stockShortName}（${code}）的月營收比去年同月多還是少？`"
      :answer="answer"
      :answer-skeleton="pending ? `${stockShortName}（${code}）2026-09 月營收年增率 00.00%、今年累計營收年增率 00.00%。` : null"
    >
      <StockMonthlyRevenueChart v-if="hasData && data" measure="yoy" :entries="ascending" :monthly-prices="data.monthlyPrices" :price-break-months="data.priceBreakMonths" />
      <SharedChartCard v-else-if="pending"><div class="app-skeleton app-skeleton--chart" aria-hidden="true" /></SharedChartCard>
      <!-- 讀不到：彈窗會說明並自動重讀；這裡留空，免得落到下一行「沒有申報資料」 -->
      <template v-else-if="readFailed" />
      <p v-else class="stock-monthly-revenue-page__line">
        這檔股票目前沒有月營收申報資料。興櫃公司與剛上市的公司可能還沒有紀錄。
      </p>
    </StockQuestionSection>

    <StockQuestionSection
      v-if="latestNote"
      id="stock-monthly-revenue-note"
      :question="`${stockShortName}自己怎麼說明營收變動？`"
      :answer="`以下是${stockShortName}在 ${latest?.yearMonth.slice(0, 4)} 年 ${Number(latest?.yearMonth.slice(5, 7))} 月的營收申報裡自己寫的變動原因，原文照錄。`"
    >
      <el-card shadow="never" class="stock-monthly-revenue-page__card">
        <blockquote class="stock-monthly-revenue-page__note">{{ latestNote }}</blockquote>
      </el-card>
    </StockQuestionSection>

    <StockQuestionSection
      v-if="hasData"
      id="stock-monthly-revenue-growth-table"
      :question="tableText.question"
      :answer="tableText.answer"
    >
      <SharedTable :label="tableText.label">
        <thead>
          <tr>
            <th scope="col">月份</th>
            <th scope="col" class="seo-table__num">年增率（%）</th>
            <th scope="col" class="seo-table__num">今年累計年增率（%）</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="entry in descending" :key="entry.yearMonth">
            <tr>
              <th scope="row">{{ entry.yearMonth }}</th>
              <td class="seo-table__num" :title="monthlyRevenueRateTitle(entry.yoyChangePct, entry.yoyChangePctNullReason)">{{ monthlyRevenueRateText(entry.yoyChangePct, entry.yoyChangePctNullReason) }}</td>
              <td class="seo-table__num" :title="monthlyRevenueRateTitle(entry.cumulativeChangePct, entry.cumulativeChangePctNullReason)">{{ monthlyRevenueRateText(entry.cumulativeChangePct, entry.cumulativeChangePctNullReason) }}</td>
            </tr>
            <tr v-if="periodNotesText([entry])" class="seo-table__remark">
              <td colspan="3"><span class="seo-table__remark-text">{{ periodNotesText([entry]) }}</span></td>
            </tr>
          </template>
        </tbody>
      </SharedTable>
    </StockQuestionSection>
    <StockQuestionSection
      v-if="accelerationEntries.length > 1"
      id="stock-revenue-acceleration"
      :question="`${stockShortName}（${code}）近三個月的營收年增率，比 3 個月前高還是低？`"
      :answer="accelerationAnswer"
    >
      <StockFactorHistoryChart :entries="accelerationEntries" code="revenueYoy3mChange3m" name="近三個月營收年增率變化" unit="個百分點" fence-cap />
    </StockQuestionSection>

    <StockQuestionSection
      v-if="surpriseEntries.length > 1"
      id="stock-revenue-surprise"
      :question="`${stockShortName}（${code}）這個月的營收，跟自己往常的規律差多少？`"
      :answer="surpriseAnswer"
    >
      <StockFactorHistoryChart :entries="surpriseEntries" code="sus" name="標準化未預期營收" unit="個標準差" fence-cap />
    </StockQuestionSection>
    <template #guide>
      <StockMetricGuide
        id-prefix="stock-monthly-revenue-growth"
        :topic="TOPIC_GUIDE.topic"
        :definition-question="`${guideParts.map(part => part.topic).join('、')}是什麼？`"
        :definition="guideParts.map(part => part.text)"
      />
    </template>
  </StockPageShell>
</template>

<style scoped>
.stock-monthly-revenue-page__line {
  margin: 0;
  font-size: 1rem;
  line-height: 1.7;
}

/* The company's own words, set apart so it is visibly a quotation rather than this site's description of the company. */
.stock-monthly-revenue-page__note {
  margin: 0;
  padding-left: 12px;
  border-left: 3px solid var(--el-border-color);
  font-size: 1rem;
  line-height: 1.8;
  white-space: pre-wrap;
}
</style>
