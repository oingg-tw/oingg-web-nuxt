<script setup lang="ts">
// 技術指標（2026-12-25，使用者 12-24「好照順序」；設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #technicals）：KD、RSI、MACD 三段，每段一張
// 上面股價、下面指標的圖（StockPriceIndicatorChart）。篩選的八支日、週指標都連到這裡。數字一律讀數據中台，網站不算
const route = useRoute()
const code = computed(() => String(route.params.code))
const TOPIC = '技術指標'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
const { data, error, refresh } = await useFetch<{ page: TechnicalPage | null }>(() => `/api/stock/${code.value}/technical-indicators`, { key: () => `stock-technical-indicators-${code.value}`, watch: [code] })
watchLoadFailure(() => `stock-technical-indicators:${code.value}`, () => error.value, refresh)
const page = computed(() => data.value?.page ?? null)

// 一張圖的期間：日指標打開看近3個月（一年 245 個點，KD 上下跳動，手機看不出形狀），一年以內畫每一天、更長的每週一點；週 KD 一律每週一點
const DAY_WINDOWS: Record<string, number> = { 近3個月: 3, 近6個月: 6, 近1年: 12 }
function useView<T extends DailyTechnicalColumns | WeeklyTechnicalColumns>(long: ComputedRef<T | undefined>, days?: ComputedRef<T | undefined>) {
  const { period, shown } = useChartPeriod({
    all: computed(() => long.value?.dates.map((_, index) => index) ?? []),
    keyOf: index => long.value!.dates[index]!,
    perYear: 52,
    choices: days && DAILY_LOOKBACK_YEARS,
    window: ref(days ? '近3個月' : '近1年')
  })
  const picked = computed(() => {
    const window = period.window.value
    // 不到三個月的歷史（window 是 null）：全部的每一天
    if (days?.value && !period.active.value && (window === null || window in DAY_WINDOWS)) {
      const since = window === null ? '' : holdingsMonthsBefore(days.value.dates.at(-1)!, DAY_WINDOWS[window]!)
      return { source: days.value, indexes: days.value.dates.flatMap((date, index) => (date > since ? [index] : [])) }
    }
    return { source: long.value, indexes: shown.value }
  })
  const pick = <V,>(key: keyof T) => picked.value.indexes.map(index => (picked.value.source![key] as V[])[index]!)
  return { period, dates: computed(() => pick<string>('dates')), pick: (key: keyof T) => pick<number | null>(key) }
}
const weeks = computed(() => page.value?.weeks)
const days = computed(() => page.value?.days)
const [dayKd, rsi, macd] = [useView(weeks, days), useView(weeks, days), useView(weeks, days)]
const weekKd = useView(computed(() => page.value?.weekly))
const kdUnit = ref<'day' | 'week'>('day')
const kd = computed(() => (kdUnit.value === 'week' ? weekKd : dayKd))

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '技術指標：KD、RSI、MACD',
  pathSuffix: '/technical-indicators',
  stock,
  description: computed(() => clampDescription(`${stockShortName.value}（${code.value}）最新的日 KD、週 KD、14 日 RSI 與 MACD 是多少，跟股價畫在一起看近三個月到近十年的走勢，以及這幾個數字怎麼算出來的。`)),
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !page.value)
})
const footer = computed(() => ({
  sources: ['收盤價、最高價、最低價：臺灣證券交易所、證券櫃檯買賣中心（除息、除權、分割、減資之前的股價換算成今天的基準）'],
  freshness: page.value ? `資料日期 ${page.value.tradeDate}` : null,
  links: [{ to: `/stock/${code.value}/moving-averages`, label: '均線' }, { to: `/stock/${code.value}/52-week-high`, label: '距 52 週高點' }, { to: `/stock/${code.value}/volume`, label: '成交量' }],
  disclaimer: '技術指標是過去股價算出來的統計，不代表本站對此個股之評等或投資建議。'
}))
</script>

<template>
  <StockPageShell :code="code" :stock="stock" :pending="stockPending" :short-name="stockShortName" :topic="TOPIC" :breadcrumbs="breadcrumbs" :footer="footer">
    <StockQuestionSection id="stock-kd" :question="`${stockShortName}（${code}）的 KD 是多少？`" :answer="page ? kdAnswer(stockShortName, page) : error ? '' : `目前沒有${stockShortName}的技術指標。`">
      <SharedChartCard v-if="page" :period="kd.period">
        <template #controls>
          <el-radio-group v-model="kdUnit" aria-label="日 KD 或週 KD">
            <el-radio-button value="day">日 KD</el-radio-button>
            <el-radio-button value="week">週 KD</el-radio-button>
          </el-radio-group>
        </template>
        <StockPriceIndicatorChart percentile :dates="kd.dates.value" :close="kd.pick('adjustedClose')" :lines="[{ name: 'K 值', data: kd.pick('kdK') }, { name: 'D 值', data: kd.pick('kdD') }]" />
      </SharedChartCard>
    </StockQuestionSection>
    <template v-if="page">
      <StockQuestionSection id="stock-rsi" :question="`${stockShortName}的 RSI 是多少？`" :answer="rsiAnswer(stockShortName, page)">
        <SharedChartCard :period="rsi.period">
          <StockPriceIndicatorChart percentile :dates="rsi.dates.value" :close="rsi.pick('adjustedClose')" :lines="[{ name: 'RSI（14 日）', data: rsi.pick('rsi14') }]" />
        </SharedChartCard>
      </StockQuestionSection>
      <StockQuestionSection id="stock-macd" :question="`${stockShortName}的 MACD 是多少？`" :answer="macdAnswer(stockShortName, page)">
        <SharedChartCard :period="macd.period">
          <StockPriceIndicatorChart unit="元" :dates="macd.dates.value" :close="macd.pick('adjustedClose')" :lines="[{ name: 'DIF', data: macd.pick('macdDif') }, { name: '9 日平均', data: macd.pick('macdDifEma9') }, { name: '柱狀體', data: macd.pick('macdHistogram'), bar: true, signed: true }]" />
        </SharedChartCard>
      </StockQuestionSection>
    </template>
    <template #guide>
      <StockMetricGuide
        id-prefix="stock-technical-indicators"
        :topic="TOPIC"
        definition-question="KD、RSI、MACD 是什麼？"
        :definition="[
          'KD 看收盤價落在最近 9 天（週 KD 是 9 週）最高價與最低價之間的哪個位置，最低是 0、最高是 100。K 值是這個位置跟前一次的 K 值平均，新的占三分之一；D 值是 K 值用同樣的方法再平均一次。',
          'RSI 是最近 14 個交易日的平均漲幅，占平均漲幅加平均跌幅的比例。全部都漲是 100，全部都跌是 0，越近的日子比重越大。',
          'MACD 的 DIF 是收盤價的 12 日平均減 26 日平均，兩個平均都是越近的日子比重越大；柱狀體是 DIF 減掉它自己的 9 日平均。單位是元，所以股價高的公司數字比較大，不能跟別家公司直接比。',
          '一年以內的圖畫每一天，更長的畫每週最後一個交易日；週 KD 的最後一點是這一週到最新交易日為止，一週過完才定下來。這三個指標都是過去股價算出來的統計，不代表接下來會漲或會跌。'
        ]"
      />
    </template>
  </StockPageShell>
</template>
