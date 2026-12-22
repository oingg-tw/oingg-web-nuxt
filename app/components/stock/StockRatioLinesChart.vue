<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
import type { MetricsHistoryEntry } from '#shared/types/metrics-history'
import { NET_REVENUE_MARGIN_CODE, usesNetRevenueMargin } from '#shared/types/stock-margins-page'
// 財報三率（/margins）、償債能力比率（/solvency）、背書保證與資金貸與（/guarantees）、轉投資（/investments）的比率折線圖卡（2026-10-16 從兩頁抽出：指標速覽要畫同一張，「指標速覽沒有顯示所有的
// 指標圖」）。外殼、近N年與自訂區間在 SharedChartCard＋useChartPeriod，區間是這張圖自己的，只切圖、不切頁面上的表。
const props = defineProps<{
  page: 'margins' | 'solvency' | 'guarantees' | 'investments' | 'audit-and-funds'
  // 由舊到新，原樣傳進來；note 交給提示框（財報三率的近四季，semiannualWindowNote）
  entries: (MetricsHistoryEntry & { note?: string })[]
}>()
// 期別切換（2026-11-01，財報三率頁）：有綁 v-model:basis 才畫，指標速覽與償債能力比率不綁；資料由頁面換（同 StockDupontChart）
const basis = defineModel<'TTM' | 'Q'>('basis')

// 一張圖三條線。三率 2026-09-30 曾拆成上下兩張（高齡友善的折線規格一張圖最多兩條線），2026-10-24 合回一張（使用者：「三率的關係
// 正名 財報三率 並且 合併 三條線，也就是把圖表合併成一個」）。2026-09-30 抽 61 檔、912 期量過：營業利益率沒有一期高過毛利率
// （差距＝營業費用率）；稅後淨利率有 46.3% 的期別高過營業利益率，那兩條交叉的地方就是業外損益大過所得稅
const SERIES: Record<typeof props.page, readonly LineSeriesSpec[]> = {
  margins: [
    { code: 'grossMargin', name: '毛利率', lineType: 'solid', symbol: 'circle', marginCap: true },
    { code: 'operatingMargin', name: '營業利益率', lineType: 'dashed', symbol: 'triangle', marginCap: true },
    { code: 'netProfitMargin', name: '稅後淨利率', lineType: 'dotted', symbol: 'rect', marginCap: true }
  ],
  solvency: [
    { code: 'currentRatio', name: '流動比率', lineType: 'solid', symbol: 'circle' },
    { code: 'quickRatio', name: '速動比率', lineType: 'dashed', symbol: 'triangle' },
    { code: 'cashRatio', name: '現金比率', lineType: 'dotted', symbol: 'rect' }
  ],
  // 背書保證與資金貸與（2026-11-23，設計稿第 4 張）：兩個占淨值比都只算集團外，同一個分母
  guarantees: [
    { code: 'endorsementGuaranteeToEquity', name: '背書保證占淨值比', lineType: 'solid', symbol: 'circle' },
    { code: 'loansToOthersToEquity', name: '資金貸與占淨值比', lineType: 'dashed', symbol: 'triangle' }
  ],
  // 轉投資（同日，第 5 張）：大陸投資帳面占淨值比
  investments: [
    { code: 'mainlandChinaInvestmentToEquity', name: '大陸投資帳面占淨值比', lineType: 'solid', symbol: 'circle' }
  ],
  // 查核與資金（2026-12-22）：都占總資產，entries 先經過 withFundShares 加總
  'audit-and-funds': [
    { code: CASH_SHARE, name: '現金與短期投資', lineType: 'solid', symbol: 'circle' },
    { code: DEBT_SHARE, name: '有息負債', lineType: 'dashed', symbol: 'triangle' }
  ]
}
// 銀行與金控（2026-11-20）：一條純益率，不畫券商口徑的三率（usesNetRevenueMargin）。一期值都沒有的線不畫：證券沒有毛利率、保險的近四季
// 要等 2026 年湊滿四季，畫出來只是圖例上一條找不到的線
const NET_REVENUE_SERIES: readonly LineSeriesSpec[] = [{ code: NET_REVENUE_MARGIN_CODE, name: '純益率', lineType: 'solid', symbol: 'circle', marginCap: true }]
const series = computed(() => (props.page === 'margins' && usesNetRevenueMargin(props.entries) ? NET_REVENUE_SERIES : SERIES[props.page])
  .filter(spec => props.entries.some(entry => entry.values[spec.code]?.value != null)))

// 頭尾一條線都沒有值的期別不畫（金融業會拿到 20 期全是 null，2891 實測），中間的留著空白
const plotted = computed(() => trimEmptyEnds(props.entries, entry => series.value.some(spec => entry.values[spec.code]?.value != null)))
const { period, shown } = useChartPeriod({ all: plotted, keyOf: entry => `${entry.fiscalYear}Q${entry.fiscalQuarter}`, labelOf: key => key.replace('Q', ' Q') })

// 固定兩位小數（rateText，shared/utils/number-format.ts）：兩頁的表格要逐項加減對得起來
</script>

<template>
  <SharedChartCard :period="plotted.length ? period : undefined">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <!-- 期別在近N年的左邊，同 StockDupontChart。這一個期別沒有資料時也留著（保險的近四季），不然切不回另一個 -->
    <template v-if="basis" #controls>
      <el-radio-group v-model="basis" aria-label="期別（單季或近四季）">
        <el-radio-button value="TTM">近四季</el-radio-button>
        <el-radio-button value="Q">單季</el-radio-button>
      </el-radio-group>
    </template>
    <StockMultiSeriesLineChart v-if="plotted.length" :entries="shown" :series="series" unit="%" :format="fixedRateText" />
    <p v-else class="stock-ratio-lines-chart__line">目前沒有這張圖的資料。</p>
  </SharedChartCard>
</template>

<style scoped>
.stock-ratio-lines-chart__line {
  margin: 0;
}
</style>
