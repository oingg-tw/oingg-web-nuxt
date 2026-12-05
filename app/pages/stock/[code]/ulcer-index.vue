<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
import type { UlcerBreakdown, UlcerHistoryKind, UlcerYears } from '~/utils/ulcer-index'

// 潰瘍指數（2026-12-05，使用者 12-04：「可以加上潰瘍指數與潰瘍表現指數的圖表嗎」，選放在個股頁；設計圖
// https://claude.ai/artifact/QMs1L7jvBSpgNb7jVp7TDU，使用者選 B：兩張卡片、歷史不放表格）。
// 頁首切換計算期間（1／3／5／10 年，同篩選欄位的期別；網址 ?years=，篩選結果的欄位連過來帶著期別），整頁跟著換。
// 第一張卡片：這段期間的潰瘍指數、最大回落、離高點、潰瘍表現指數，下面是每天離高點跌多少的回落曲線。
// 第二張卡片：每個月底的同一段期間的兩個指數，用切換看（一次畫一條），圖的近N年是畫哪幾年，跟計算期間是兩件事。
// 數字全部是數據中台算好的（ulcer-breakdown）；文字只寫數字與事實，不寫好壞、不寫要不要買
const route = useRoute()
const router = useRouter()
const code = computed(() => String(route.params.code))
const years = computed<UlcerYears>(() => ulcerYearsOf(route.query.years))
function setYears(value: string | number | boolean | undefined) {
  const next = ulcerYearsOf(value)
  router.replace({ query: { ...route.query, years: next === 1 ? undefined : String(next) } })
}

const TOPIC = '潰瘍指數'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
const [{ data, error, refresh }, { data: ulcerText }, { data: performanceText }] = await Promise.all([
  useFetch<UlcerBreakdown>(() => `/api/cached/stocks/${code.value}/ulcer-breakdown`, { query: { lookbackYears: years }, key: () => `stock-ulcer-${code.value}-${years.value}`, watch: [code, years] }),
  useMetricText('ulcerIndex'),
  useMetricText('ulcerPerformanceIndex')
])
// 404（這檔沒有收盤價）是沒有資料，不是讀不到。讀不到的時候畫面不說「沒有」，交給全站的讀取失敗提示（它會自動重讀）
const failure = computed(() => (error.value && error.value.statusCode !== 404 ? error.value : null))
watchLoadFailure(() => `stock-ulcer:${code.value}:${years.value}`, () => failure.value, refresh)

const current = computed(() => data.value?.current ?? null)
const answer = computed(() => (failure.value ? '' : ulcerAnswer(stockShortName.value, years.value, data.value)))
const latestDrawdown = computed(() => ulcerLatestDrawdown(data.value))
const hasValue = computed(() => typeof current.value?.ulcerIndex === 'number')

// 第二張：看哪一個指數。潰瘍表現指數在回落接近 0 的月份會很大，超出多數月份的畫到邊上（fenceCap，同杜邦分析）
const kind = ref<UlcerHistoryKind>('ulcerIndex')
const historyEntries = computed(() => ulcerHistoryEntries(data.value, kind.value))
const { period, shown } = useChartPeriod({ all: historyEntries, keyOf: entry => entry.label!, perYear: 12 })
const historySeries = computed<LineSeriesSpec[]>(() => kind.value === 'ulcerIndex'
  ? [{ code: 'ulcerIndex', name: `每個月底的近 ${years.value} 年潰瘍指數`, lineType: 'solid', symbol: 'circle', format: ulcerPercentText }]
  : [{ code: 'ulcerPerformanceIndex', name: `每個月底的近 ${years.value} 年潰瘍表現指數`, lineType: 'solid', symbol: 'circle', format: ulcerRatioText, fenceCap: true, baseline: true }])
const historyAnswer = computed(() => ulcerHistoryAnswer(years.value, historyEntries.value, kind.value))

const description = computed(() => clampDescription(`${stockShortName.value}（${code.value}）的潰瘍指數與潰瘍表現指數：近 1、3、5、10 年股價從高點回落多深、多久，每天離高點跌多少，以及每個月底的歷史走勢。`))

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  // 標題至多 32 字（check-stock-pages）
  titleKeywords: '潰瘍指數與潰瘍表現指數',
  pathSuffix: '/ulcer-index',
  stock,
  description,
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !hasValue.value)
})

const footer = computed(() => ({
  sources: ['收盤價：臺灣證券交易所、證券櫃檯買賣中心（含息還原，指數由本站計算）；無風險利率：中央銀行重貼現率'],
  freshness: current.value?.tradeDate ? `資料日期 ${current.value.tradeDate}` : null,
  disclaimer: '潰瘍指數與潰瘍表現指數是過去股價的統計，不代表本站對此個股之評等或投資建議。'
}))
// 定義是型錄裡的文字（數據中台改了這裡跟著改），再補兩句這一頁自己的說明
const guide = computed(() => [
  ulcerText.value?.description ?? '',
  performanceText.value?.description ?? '',
  '回落用含息還原的收盤價算，除息那天的缺口不算回落。計算期間（頁首的 1、3、5、10 年）是指數用哪一段時間算，同篩選欄位的期別；歷史圖的「近N年」只是圖要畫哪幾年。'
].filter(Boolean))
</script>

<template>
  <StockPageShell
    class="stock-ulcer-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="footer"
  >
    <div class="stock-ulcer-page__years">
      <span id="stock-ulcer-years" class="stock-ulcer-page__years-label">計算期間</span>
      <el-radio-group :model-value="years" class="app-radio-fill" aria-labelledby="stock-ulcer-years" @update:model-value="setYears">
        <el-radio-button v-for="option in ULCER_YEARS" :key="option" :value="option">近 {{ option }} 年</el-radio-button>
      </el-radio-group>
    </div>
    <StockQuestionSection id="stock-ulcer" :question="`${stockShortName}近 ${years} 年的回落有多深？`" :answer="answer">
      <SharedChartCard v-if="hasValue">
        <dl class="stock-ulcer-page__stats">
          <div>
            <dt>潰瘍指數</dt>
            <dd>{{ ulcerPercentText(current?.ulcerIndex) }}</dd>
          </div>
          <div>
            <dt>最大回落</dt>
            <dd>{{ ulcerPercentText(current?.maxDrawdownPct) }}</dd>
            <dd v-if="current?.peakDate && current.troughDate && current.maxDrawdownPct" class="stock-ulcer-page__stat-note">{{ ulcerDateText(current.peakDate, current.tradeDate) }} 高點 → {{ ulcerDateText(current.troughDate, current.tradeDate) }}</dd>
          </div>
          <div>
            <dt>離高點</dt>
            <dd>{{ ulcerPercentText(latestDrawdown) }}</dd>
            <dd v-if="current?.tradeDate" class="stock-ulcer-page__stat-note">{{ ulcerDateText(current.tradeDate, current.tradeDate) }} 收盤</dd>
          </div>
          <div>
            <dt>潰瘍表現指數</dt>
            <dd>{{ typeof current?.ulcerPerformanceIndex === 'number' ? ulcerRatioText(current.ulcerPerformanceIndex) : (current?.ulcerPerformanceIndexNullReason ? nullReasonShortText(current.ulcerPerformanceIndexNullReason) : '－') }}</dd>
            <dd v-if="typeof current?.annualizedReturnPct === 'number' && typeof current.averageRiskFreeRatePct === 'number'" class="stock-ulcer-page__stat-note">年化含息報酬 {{ ulcerPercentText(current.annualizedReturnPct) }}，無風險利率 {{ ulcerPercentText(current.averageRiskFreeRatePct) }}</dd>
          </div>
        </dl>
        <StockUlcerDrawdownChart :breakdown="data ?? null" />
      </SharedChartCard>
    </StockQuestionSection>
    <StockQuestionSection v-if="hasValue && historyEntries.length > 1" id="stock-ulcer-history" :question="`${stockShortName}的潰瘍指數與潰瘍表現指數這幾年怎麼變？`" :answer="historyAnswer">
      <SharedChartCard :period="period">
        <template #controls>
          <el-radio-group v-model="kind" class="app-radio-fill stock-ulcer-page__kind" aria-label="看哪一個指數">
            <el-radio-button value="ulcerIndex">潰瘍指數</el-radio-button>
            <el-radio-button value="ulcerPerformanceIndex">潰瘍表現指數</el-radio-button>
          </el-radio-group>
        </template>
        <StockMultiSeriesLineChart :entries="shown" :series="historySeries" palette="accent" :unit="kind === 'ulcerIndex' ? '%' : ''" :format="kind === 'ulcerIndex' ? ulcerPercentText : ulcerRatioText" />
      </SharedChartCard>
    </StockQuestionSection>
    <template #guide>
      <StockMetricGuide id-prefix="stock-ulcer" :topic="TOPIC" definition-question="潰瘍指數與潰瘍表現指數是什麼？" :definition="guide" />
    </template>
  </StockPageShell>
</template>

<style scoped>
.stock-ulcer-page__years {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.stock-ulcer-page__years-label {
  color: var(--el-text-color-regular);
}

/* 四個數字一列；卡片窄（手機）兩個一列。520px：四欄各 120px 放得下「−22.63%」與底下一行小字 */
.stock-ulcer-page__stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
  margin: 0 0 12px;
}

@container (min-width: 520px) {
  .stock-ulcer-page__stats {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.stock-ulcer-page__stats dt {
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.stock-ulcer-page__stats dd {
  margin: 0;
  font-size: 1.375rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.stock-ulcer-page__stats .stock-ulcer-page__stat-note {
  color: var(--el-text-color-secondary);
  font-size: 0.8125rem;
  font-weight: 400;
}
</style>
