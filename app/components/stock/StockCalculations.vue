<script setup lang="ts">
import type { MetricProvenanceResponse } from '#shared/types/metric-provenance'
import type { StockCalculation } from '#shared/types/stock-calculation'

// 這一頁的數字怎麼算出來的（2026-12-25，使用者經數據中台：「溯源通知 web 補上介面」）：頁面上有、但不是主要指標的數字，一個一列，點開才讀計算過程。
// 列哪幾支由 pageCalculations 照「這支指標連到哪一頁」決定，StockPageShell 畫在每一頁的定義區前面，頁面不用寫。主要指標的計算依據照舊是
// StockMetricProvenanceSection 那張表（伺服器就畫好）。畫法同總經的物價細項：一張卡片、一列名稱與數值，展開是清單，不再疊一張表格卡片
const props = defineProps<{ code: string; slug: string; topic: string }>()

const { data, error, refresh } = useFetch<StockCalculation[]>(() => `/api/stock/${props.code}/calculations`, { query: { page: props.slug }, key: () => `stock-calculations-${props.code}-${props.slug}`, default: () => [] })
watchLoadFailure(() => `stock-calculations:${props.code}:${props.slug}`, () => error.value, refresh, { scope: 'section' })
const question = computed(() => (findMetricPage(props.slug) ? `跟${props.topic}有關的其他數字怎麼算出來的？` : '這一頁的數字怎麼算出來的？'))

// 分（0／1 或 0～3 的計數）不寫單位；千元 formatScreenerValue 已經換成元；股照股寫，不換成張（打開的明細和說明都是股）。數字跟單位之間空一格，已經縮成萬、億、兆的不空
function valueText(row: StockCalculation): string {
  const text = row.values.map(value => formatScreenerValue(value, row.unit, row.unit === '股' ? undefined : `${row.code}.${row.timeframe}`, row.options)).join('、')
  const unit = row.options || row.unit === '%' || row.unit === '分' ? '' : (row.unit ?? '').replace('千元', '元')
  return `${unit ? `${text}${/\d$/.test(text) ? ' ' : ''}${unit}` : text}${row.isLowerBound ? '以上' : ''}`
}
// 「52 週」的名稱已經說了多久，不再接（1年）
const nameText = (row: StockCalculation) => (/^\d+Y_/.test(row.timeframe) && !row.label.includes('52 週') ? `${row.label}（${timeframeLabel(row.timeframe)}）` : row.label)
// 財報與月營收的寫是哪一期；逐日的日期在計算過程裡
const periodText = (row: StockCalculation) => (row.fiscalYear !== null ? formatProvenancePeriod(row.fiscalYear, row.timeframe === 'FY' ? null : row.fiscalQuarter) : row.yearMonth)

type Loaded = MetricProvenanceResponse | 'loading' | 'failed'
const loaded = ref<Record<string, Loaded | undefined>>({})
const idOf = (row: StockCalculation) => calculationId(row.code, row.timeframe)
async function open(row: StockCalculation) {
  const id = idOf(row)
  if (loaded.value[id] && loaded.value[id] !== 'failed') return
  loaded.value[id] = 'loading'
  try {
    loaded.value[id] = await $fetch<MetricProvenanceResponse>(`/api/cached/stocks/${props.code}/metric-provenance`, { query: { metricCode: row.code, timeframe: provenanceTimeframe(row.timeframe) } })
  } catch (error) {
    devWarn('calculations', `metric-provenance ${row.code} unavailable`, error)
    loaded.value[id] = 'failed'
  }
}
const resultOf = (row: StockCalculation) => { const result = loaded.value[idOf(row)]; return typeof result === 'object' ? result : null }
// 對帳，同 StockMetricProvenanceSection：跟上面寫的不是同一個數字就不列
function reconciles(row: StockCalculation, result: MetricProvenanceResponse): boolean {
  if (!result.entries.length || result.value === null || typeof row.leadValue !== 'number') return false
  return Math.abs(result.value - row.leadValue) <= Math.max(0.02, Math.abs(row.leadValue) * 0.002)
}
const annual = (row: StockCalculation) => isAnnualTimeframe(row.timeframe)
// 同一個項目的好幾期收成一組（topic），來源跟上一列一樣就不重複寫
function stepsOf(row: StockCalculation, result: MetricProvenanceResponse) {
  const steps = provenanceGroups(result.entries, annual(row)).flatMap(group => group.rows.map((step, index) => ({ ...step, topic: index ? null : group.topic, source: provenanceSourceText(step.item) })))
  return steps.map((step, index) => ({ ...step, source: step.source === '－' || step.source === steps[index - 1]?.source ? '' : step.source }))
}

// 篩選結果的格子連到其中一列（#calc-…）：展開它、捲過去。資料到了、列畫出來才找得到
const route = useRoute()
const root = ref<HTMLElement | null>(null)
onMounted(() => {
  watch(data, async () => {
    if (!route.hash.startsWith('#calc-')) return
    await nextTick()
    const row = root.value?.querySelector<HTMLDetailsElement>(`[id="${CSS.escape(route.hash.slice(1))}"]`)
    if (!row) return
    row.open = true
    row.scrollIntoView({ block: 'center' })
  }, { immediate: true })
})
</script>

<template>
  <StockQuestionSection v-if="data.length" id="stock-calculations" :question="question">
    <div ref="root" class="app-card stock-calculations">
      <details v-for="row in data" :id="idOf(row)" :key="idOf(row)" class="app-disclosure app-disclosure--wrap stock-calculations__row" @toggle="event => (event.target as HTMLDetailsElement).open && open(row)">
        <summary class="stock-calculations__summary">
          <span class="stock-calculations__name">{{ nameText(row) }}<span v-if="periodText(row)" class="stock-calculations__period">{{ periodText(row) }}</span></span>
          <span class="stock-calculations__value">{{ valueText(row) }}</span>
        </summary>
        <div class="stock-calculations__body">
          <p v-if="loaded[idOf(row)] === 'failed'">計算過程暫時讀不到，請收起來再打開一次。</p>
          <template v-else-if="resultOf(row)">
            <template v-if="reconciles(row, resultOf(row)!)">
              <ul class="stock-calculations__list">
                <template v-for="(step, index) in stepsOf(row, resultOf(row)!)" :key="index">
                  <li v-if="step.topic" class="stock-calculations__topic">{{ step.topic }}</li>
                  <li class="stock-calculations__item">
                    <span class="stock-calculations__label">
                      <button v-if="opensStatement(step.item)" type="button" class="stock-calculations__link" @click="openProvenanceEntry(step.item, opensFullYear(step.item, annual(row)))">{{ step.label }}</button>
                      <template v-else>{{ step.label }}</template>
                      <span v-if="step.source" class="stock-calculations__source">{{ step.source }}</span>
                    </span>
                    <span class="stock-calculations__number">{{ formatProvenanceValue(step.item) }}</span>
                  </li>
                </template>
              </ul>
              <p v-if="resultOf(row)!.methodologyNote">{{ resultOf(row)!.methodologyNote }}</p>
              <p v-if="periodNotesText([resultOf(row)])">{{ periodNotesText([resultOf(row)]) }}</p>
            </template>
            <p v-else>計算過程正在更新，跟上面的數字對不起來，先不列。</p>
          </template>
          <p v-else aria-hidden="true"><span class="app-skeleton app-skeleton--flow">收盤價（2026-12-24，還原後）　2,120</span></p>
        </div>
      </details>
    </div>
  </StockQuestionSection>
</template>

<style scoped>
.stock-calculations {
  padding: 4px 16px;
}

.stock-calculations__row {
  scroll-margin-top: calc(var(--app-header-height) + var(--app-banner-height) + 16px);
}

.stock-calculations__row + .stock-calculations__row {
  border-top: 1px solid var(--app-divider);
}

/* 名稱在左、數值靠右；放不下時數值換到下一行，照舊靠右 */
.stock-calculations__summary {
  flex-wrap: wrap;
  column-gap: 16px;
  row-gap: 2px;
}

.stock-calculations__name {
  flex: 1 1 auto;
  min-width: 0;
}

.stock-calculations__period,
.stock-calculations__source {
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.stock-calculations__period {
  margin-left: 8px;
  white-space: nowrap;
}

.stock-calculations__value,
.stock-calculations__number {
  margin: 0 0 0 auto;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.stock-calculations__body {
  padding: 0 0 12px 23px;
  line-height: 1.7;
  color: var(--el-text-color-regular);
}

.stock-calculations__body p {
  margin: 12px 0 0;
}

.stock-calculations__body p:first-child {
  margin-top: 0;
}

.stock-calculations__topic {
  margin-top: 6px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.stock-calculations__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.stock-calculations__item {
  display: flex;
  align-items: baseline;
  gap: 16px;
  padding: 6px 0;
}

.stock-calculations__label {
  flex: 1 1 0;
  min-width: 0;
  color: var(--el-text-color-primary);
}

.stock-calculations__number {
  flex: none;
  max-width: 50%;
  color: var(--el-text-color-primary);
}

.stock-calculations__source {
  display: block;
}

/* 同 StockMetricProvenanceSection：真的按鈕，按了到那一期的財報那一列 */
.stock-calculations__link {
  padding: 0;
  border: none;
  background: transparent;
  font: inherit;
  text-align: inherit;
  color: var(--el-color-primary-dark-2);
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
</style>
