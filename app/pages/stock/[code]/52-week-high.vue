<script setup lang="ts">
import type { FactorHistoryCode, MetricHistoryResponse } from '~/utils/factor-history'

// /stock/:code/52-week-high — 距 52 週高點（2026-12-22，#factor-pages 甲：個股輪廓「價格趨勢」用到的股價數字，有了每個月底的歷史後做成一頁，
// 放在指標總覽的「交易」、跟潰瘍指數同一組）。答句是最近一個交易日，圖是 2016 年以來每個月底，同潰瘍指數頁不放歷史表（132 個月太長）。
// 同一天晚一點型錄有了 52 週股價漲跌幅的說明，加一段。文字只寫數字與日期，不寫突破、支撐、新高之後會怎樣；百分位只在個股輪廓頁
const route = useRoute()
const code = computed(() => String(route.params.code))

const TOPIC = '距 52 週高點'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
const factorFetch = (metric: FactorHistoryCode) => useFetch<MetricHistoryResponse>(() => `/api/cached/stocks/${code.value}/metric-history`, { query: factorHistoryQuery(metric), key: () => `stock-factor-${metric}-${code.value}`, watch: [code] })
const [{ data, error, refresh }, yearReturn, { data: metricText }, { data: returnText }] = await Promise.all([
  factorFetch('distanceFrom52wHigh'),
  factorFetch('priceReturn52w'),
  useMetricText('distanceFrom52wHigh'),
  useMetricText('priceReturn52w')
])
// 404 是沒有資料，不是讀不到。讀不到的時候畫面不說「沒有」，交給全站的讀取失敗提示（它會自動重讀）
const failure = computed(() => (error.value && error.value.statusCode !== 404 ? error.value : null))
watchLoadFailure(() => `stock-52-week-high:${code.value}`, () => failure.value, refresh)
watchLoadFailure(() => `stock-52-week-return:${code.value}`, () => (yearReturn.error.value && yearReturn.error.value.statusCode !== 404 ? yearReturn.error.value : null), yearReturn.refresh)

const closes = useMonthCloses(code)
const entries = computed(() => factorHistoryEntries(data.value, 'distanceFrom52wHigh'))
const latest = computed(() => factorLatest(data.value))
const hasValue = computed(() => typeof latest.value?.value === 'number')
const returnEntries = computed(() => factorHistoryEntries(yearReturn.data.value, 'priceReturn52w'))
const returnAnswer = computed(() => factorAnswer(stockShortName.value, 'priceReturn52w', factorLatest(yearReturn.data.value)))
const historyAnswer = computed(() => distanceHistoryAnswer(entries.value))
const answer = computed(() => {
  if (failure.value) return ''
  return factorAnswer(stockShortName.value, 'distanceFrom52wHigh', latest.value) || `目前沒有${stockShortName.value}的距 52 週高點。上市未滿一年的股票沒有這個數字。`
})

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '距 52 週高點與歷年走勢',
  pathSuffix: '/52-week-high',
  stock,
  description: computed(() => clampDescription(`${stockShortName.value}（${code.value}）最新收盤比過去 52 週的最高收盤低多少，${entries.value[0]?.label?.slice(0, 4) ?? '近幾'} 年以來每個月底的距 52 週高點，離最遠的是哪個月、幾個月底收在新高。`)),
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !hasValue.value)
})

const profileAxisLink = useProfileAxisLink(code, '52-week-high')
const footer = computed(() => ({
  sources: ['收盤價：臺灣證券交易所、證券櫃檯買賣中心（不含現金股利；除權、分割、減資之前的收盤價換算成今天的股數基準）'],
  freshness: latest.value ? `資料日期 ${latest.value.date}` : null,
  links: [{ to: `/stock/${code.value}/ulcer-index`, label: '潰瘍指數' }, ...profileAxisLink.value],
  disclaimer: '距 52 週高點是過去股價的統計，不代表本站對此個股之評等或投資建議。'
}))
</script>

<template>
  <StockPageShell
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="footer"
  >
    <StockQuestionSection id="stock-52-week-high" :question="`${stockShortName}（${code}）的股價離 52 週高點多遠？`" :answer="answer" />
    <StockQuestionSection v-if="entries.length > 1" id="stock-52-week-high-history" :question="`${stockShortName}這幾年每個月底離 52 週高點多遠？`" :answer="historyAnswer">
      <StockFactorHistoryChart :entries="entries" code="distanceFrom52wHigh" name="每個月底的距 52 週高點" unit="%" :closes="closes" />
    </StockQuestionSection>
    <StockQuestionSection v-if="returnEntries.length > 1" id="stock-52-week-return" :question="`${stockShortName}（${code}）的股價比一年前漲跌多少？`" :answer="returnAnswer">
      <StockFactorHistoryChart :entries="returnEntries" code="priceReturn52w" name="每個月底的 52 週股價漲跌幅" unit="%" fence-cap :closes="closes" />
    </StockQuestionSection>
    <template #guide>
      <StockMetricGuide
        id-prefix="stock-52-week-high"
        :topic="TOPIC"
        :definition-question="returnEntries.length > 1 ? `${TOPIC}、${FACTOR_HISTORY.priceReturn52w.topic}是什麼？` : undefined"
        :definition="[metricText?.description, returnEntries.length > 1 ? returnText?.description : null, entries.length > 1 ? '圖上面那格是每個月最後一個交易日的收盤價，除息、除權、分割、減資之前的股價換算成今天的基準；下面的數字不算現金股利，所以有配息的公司兩格的漲跌會差一點。' : null].filter(text => !!text) as string[]"
      />
    </template>
  </StockPageShell>
</template>
