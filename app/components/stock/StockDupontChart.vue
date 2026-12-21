<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
import type { StockDupontPageResponse } from '#shared/types/stock-dupont-page'
// 杜邦分析的圖卡（ROE 與三項因子四條線；外殼、近N年與自訂區間在 SharedChartCard）連同期別切換與空狀態說明（2026-10-14 從 pages/stock/[code]/dupont.vue 抽出，
// 使用者：「杜邦分析也該要可以釘選」——指標速覽畫得出圖才能釘，見 hasPinnableChart）。期別用 v-model:basis：杜邦頁的表格與答句
// 跟著同一個期別，所以由頁面持有；指標速覽不綁，元件自己記。
const props = defineProps<{ data: StockDupontPageResponse }>()
// 預設近四季：單季 ROE 是季報酬，9.71% 被讀成年化會高估約四倍
const basis = defineModel<'TTM' | 'Q'>('basis', { default: 'TTM' })

// 四條線（2026-09-22「線圖怎麼只剩下一條？請給我稅後淨利率 總資產周轉 權益乘數 ROE」）。原本只畫 ROE，理由是三個因子單位不同
//（%、次、倍）「不能共軸」、而指數化到共同基期被否決（淨利率在虧損年是負的，負基期會翻轉後面每一點的符號）。漏掉的是：不必共用一個
// 軸——百分比在左、倍數在右（次與倍都是 0–2 之間的無量綱比率），tooltip 各自標單位。四組不同的（線型, 符號）配對，不靠顏色就分得開
//（WCAG 1.4.1），也看得出哪條線屬於哪個軸。仍然不把 ROE 的變動歸因給某個因子。
// 名稱帶單位：權益乘數在右軸 1.5 附近，卻會穿過左軸 54 那條格線，圖例不寫「（倍）」就會被讀成 54%。
const ROE_SERIES = [
  // 左軸的單位寫在圖例那一列的最左邊；右軸兩條單位不同，名字裡各自寫
  // 左軸看多數期別（fenceCap，margin-cap.ts 的 fenceBounds）：3708 處分事業後營收幾乎是零，近四季稅後淨利率 +379%／−487%，跟 ROE
  // 共用的左軸被撐到 ±500%，ROE 的走勢壓成一條線（2026-11-15，使用者：「這個圖表上面已經看不出來 ROE的走勢了」）。四種畫法裡
  // 使用者選 B：「因為她更好的呈現了ROE這個主軸資訊」。±100% 的上限（財報三率那一條）還是讓 ROE 只佔五分之一高
  { code: 'roe', name: 'ROE', lineType: 'solid', symbol: 'circle', fenceCap: true },
  { code: 'netProfitMargin', name: '稅後淨利率', lineType: 'dashed', symbol: 'triangle', fenceCap: true },
  { code: 'assetTurnover', name: '資產週轉率（次）', lineType: 'dotted', symbol: 'rect', axis: 'right', format: dupontTimesText },
  { code: 'equityMultiplier', name: '權益乘數（倍）', lineType: 'solid', symbol: 'diamond', axis: 'right', format: dupontMultipleText }
] as const satisfies readonly LineSeriesSpec[]

// 銀行、保險與金控畫這三條（isFinancialDupont）：ROE ≈ 資產報酬率 × 權益乘數，配色 compare（主角強調色、對照灰）
const FINANCIAL_SERIES = [
  { code: 'roe', name: 'ROE', lineType: 'solid', symbol: 'circle', fenceCap: true },
  { code: 'roa', name: '資產報酬率', lineType: 'dashed', symbol: 'triangle', fenceCap: true },
  { code: 'equityMultiplier', name: '權益乘數（倍）', lineType: 'dotted', symbol: 'diamond', axis: 'right', format: dupontMultipleText }
] as const satisfies readonly LineSeriesSpec[]

// 淨利率三項（2026-12-19，使用者選「甲＋切換二」，設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #roe-five）：五因子＝三項裡的稅後淨利率
// 再拆三項（稅後淨利率 ＝ EBIT 利潤率 × 利息負擔 × 稅務負擔），資產週轉率、權益乘數不變，所以第二個畫面只畫稅後淨利率和它的三個來源：
// 四條線。「三項／五項」把六條線畫在兩個軸上，太擠，沒選。2026-12-22 起兩個軸（使用者：「杜邦分析 淨利率三項 我認為用雙y軸呈現 效果會比較好」）：
// 左軸是兩個利潤率，右軸是兩個負擔（多半在 80%～100%，跟利潤率擠在同一軸時貼在上緣、看不出起伏）。都是百分比，左右各自看多數期別
//（雄獅 2023 Q2 稅務負擔 197% 這種虧損前後的期別畫成右軸邊上的箭頭，原數字在提示框與表格）。右邊兩條的名字帶「（%）」，右組就不另寫單位：
// 手機上右組多了「超出範圍」時，「%」會自己掉到第三列（同 ROE 三項的「倍 / 次」，12-19 使用者「按照建議實作」）
const MARGIN_SERIES = [
  { code: 'netProfitMargin', name: '稅後淨利率', lineType: 'solid', symbol: 'circle', fenceCap: true },
  { code: 'dupontEbitMargin', name: 'EBIT 利潤率', lineType: 'dashed', symbol: 'triangle', fenceCap: true },
  { code: 'dupontInterestBurden', name: '利息負擔（%）', lineType: 'dotted', symbol: 'rect', axis: 'right', fenceCap: true },
  { code: 'dupontTaxBurden', name: '稅務負擔（%）', lineType: 'solid', symbol: 'diamond', axis: 'right', fenceCap: true }
] as const satisfies readonly LineSeriesSpec[]

const financial = computed(() => isFinancialDupont(props.data))
// 金融業不拆（資產週轉率不適用）；一般公司要有 EBIT 利潤率才有第二個畫面。看近四季那一串，切單季時切換鈕不會忽有忽無
const hasMarginView = computed(() => !financial.value && !!props.data.series?.entries.some(entry => entry.values.dupontEbitMargin?.value != null))
const view = ref<'roe' | 'margin'>('roe')
const lines = computed(() => (financial.value ? FINANCIAL_SERIES : hasMarginView.value && view.value === 'margin' ? MARGIN_SERIES : ROE_SERIES))

const ascending = computed(() => {
  const list = trimDupontEntries((basis.value === 'Q' ? props.data.quarterlySeries : props.data.series)?.entries ?? [], financial.value)
  if (basis.value === 'Q') return list
  // 近四季跨到只申報半年報那一年的期別：空白照留，提示框寫原因（使用者 2026-11-11 對 3158 選 B）
  const quarterly = props.data.quarterlySeries?.entries ?? []
  return list.map(entry => ({ ...entry, note: semiannualWindowNote(entry, quarterly, lines.value.map(series => series.code)) }))
})

// 圖表區間（2026-09-22「圖表要可以選 1235 年」）與自訂區間：useChartPeriod＋SharedChartCard，從已載入的期數切片不重抓。停用的
// 近N年依「篩選後的筆數」逐基準量（2330 的近四季 equityMultiplier 曾經只回溯 2.5 年）。
const { period, shown } = useChartPeriod({
  all: ascending,
  keyOf: entry => `${entry.fiscalYear}Q${entry.fiscalQuarter}`,
  labelOf: key => key.replace('Q', ' Q')
})

// 沒有圖的原因（2026-09-22 之前無條件寫成「銀行、保險與金控」，但歷史淺的 2207 和泰車不是金融股）：有期別卻缺因子是歷史還不夠，
// 什麼都沒有才是一般的「沒有資料」。金融股 2026-11-19 起畫三條線，連 ROE 都沒有才落到這裡
const emptyReason = computed<'history' | 'none'>(() => (props.data.series?.entries.length && !financial.value ? 'history' : 'none'))
</script>

<template>
  <SharedChartCard :period="ascending.length ? period : undefined">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <!-- 期別在近N年的左邊，同 StockMetricHistoryChartInteractive 的排法 -->
    <template v-if="ascending.length" #controls>
      <el-radio-group v-if="hasMarginView" v-model="view" aria-label="畫哪一層">
        <el-radio-button value="roe">ROE 三項</el-radio-button>
        <el-radio-button value="margin">淨利率三項</el-radio-button>
      </el-radio-group>
      <el-radio-group v-model="basis" aria-label="期別（單季或近四季）">
        <el-radio-button value="TTM">近四季</el-radio-button>
        <el-radio-button value="Q">單季</el-radio-button>
      </el-radio-group>
    </template>
    <StockMultiSeriesLineChart v-if="ascending.length" :class="{ 'stock-dupont-chart__plain': !hasMarginView }" :entries="shown" :series="lines" hero :palette="financial ? 'compare' : undefined" unit="%" :unit-right="lines === MARGIN_SERIES ? '%' : financial ? '倍' : '倍 / 次'" :format="fixedRateText" />
    <p v-else-if="emptyReason === 'history'" class="stock-dupont-chart__line">
      三項裡有一項還算不出來，所以暫時沒有這張圖。
    </p>
    <p v-else class="stock-dupont-chart__line">
      目前沒有這檔股票的杜邦拆解資料。
    </p>
  </SharedChartCard>
</template>

<style scoped>
/* 沒有「ROE 三項／淨利率三項」切換的公司（銀行、保險、金控，以及沒有 EBIT 利潤率的，例如 1409、2905）：窄卡片（SharedChartCard 的 520）
   少一列控制項，圖補上那一列的高度，卡片跟有切換的一樣高。速覽的佔位與記下的高度一份用到所有公司，伺服器那一刻也分不出是哪一種，
   高度不一樣的話換一家就跳一次（2026-12-20 量到 2881 比 2330 矮 44px） */
@container chart-card not (min-width: 520px) {
  .stock-dupont-chart__plain {
    --line-chart-extra-height: calc(var(--app-control-height) + 8px);
  }
}

.stock-dupont-chart__line {
  margin: 0;
  font-size: 1rem;
  line-height: 1.7;
}
</style>
