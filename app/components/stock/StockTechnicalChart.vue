<script setup lang="ts">
import type { IndicatorLine } from '~/components/stock/StockPriceIndicatorChart.vue'

// 一支技術指標的圖卡：上面股價、下面指標（KD、RSI、MACD、MFI、OBV）。技術指標頁的五段與指標速覽的卡片是同一張（2026-12-25，使用者：「加入指標有技術指標了沒」；
// 速覽的圖就是那一頁的圖，12-08「以維持全站風格一致」）。日指標打開看近3個月（一年 245 個點，KD 上下跳動，手機看不出形狀），
// 一年以內畫每一天、更長的每週一點；週 KD 一律每週一點
const props = defineProps<{ page: TechnicalPage; indicator: TechnicalIndicator; compact?: boolean }>()

function useView<T extends DailyTechnicalColumns | WeeklyTechnicalColumns>(long: ComputedRef<T>, days?: ComputedRef<T>) {
  const { period, shown } = useChartPeriod({
    all: computed(() => long.value.dates.map((_, index) => index)),
    keyOf: index => long.value.dates[index]!,
    perYear: 52,
    choices: days && DAILY_LOOKBACK_YEARS,
    window: ref(days ? '近3個月' : '近1年')
  })
  const picked = computed(() => {
    const since = dailyWindowSince(period, days?.value.dates.at(-1))
    if (days && since !== null) return { source: days.value, indexes: days.value.dates.flatMap((date, index) => (date > since ? [index] : [])) }
    return { source: long.value, indexes: shown.value }
  })
  const pick = <V,>(key: keyof T) => picked.value.indexes.map(index => (picked.value.source[key] as V[])[index]!)
  return { period, dates: computed(() => pick<string>('dates')), pick: (key: keyof T) => pick<number | null>(key) }
}
const day = useView(computed(() => props.page.weeks), computed(() => props.page.days))
const week = useView(computed(() => props.page.weekly))
const kdUnit = ref<'day' | 'week'>('day')
const view = computed(() => (props.indicator === 'kd' && kdUnit.value === 'week' ? week : day))

const chart = computed((): { percentile?: boolean, unit?: string, format?: (value: number) => string, lines: IndicatorLine[] } => {
  if (props.indicator === 'kd') return { percentile: true, lines: [{ name: 'K 值', data: view.value.pick('kdK') }, { name: 'D 值', data: view.value.pick('kdD') }] }
  if (props.indicator === 'rsi') return { percentile: true, lines: [{ name: 'RSI（14 日）', data: day.pick('rsi14') }] }
  if (props.indicator === 'mfi') return { percentile: true, lines: [{ name: 'MFI（14 日）', data: day.pick('mfi14') }] }
  if (props.indicator === 'macd') return { unit: '元', lines: [{ name: 'DIF', data: day.pick('macdDif') }, { name: '9 日平均', data: day.pick('macdDifEma9') }, { name: '柱狀體', data: day.pick('macdHistogram'), bar: true, signed: true }] }
  // OBV 的大小跟從哪天開始累計有關，圖從畫出來的第一天起算，只看增減
  const { data, unit } = obvSinceStart(day.pick('obv'))
  return { unit, format: value => `${groupThousands(Number(value.toFixed(2)))} ${unit}`, lines: [{ name: 'OBV（從圖的第一天起累計）', data }] }
})
</script>

<template>
  <SharedChartCard :period="view.period">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <template v-if="indicator === 'kd'" #controls>
      <el-radio-group v-model="kdUnit" aria-label="日 KD 或週 KD">
        <el-radio-button value="day">日 KD</el-radio-button>
        <el-radio-button value="week">週 KD</el-radio-button>
      </el-radio-group>
    </template>
    <StockPriceIndicatorChart :compact="compact" :dates="view.dates.value" :close="view.pick('adjustedClose')" v-bind="chart" />
  </SharedChartCard>
</template>
