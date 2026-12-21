<script setup lang="ts">
import type { MacroPageData } from '#shared/types/hub'
import type { ChartLegendGroup } from '~/components/shared/SharedChartLegend.vue'
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'
// /macro/{slug} — 總經特區's shared template（2026-09-22,「Sidebar 就放不同指標跟大盤比較」）.
//
// One template driven by MACRO_PAGES in shared/utils/macro-pages.ts（this series, against the index,
// over time）. 2026-10-11 精簡後只剩10 年期公債殖利率一頁；其餘總經頁（大事件年表、景氣時鐘；股票風險溢酬 2026-12-05 拿掉）
// 各有自己的 route file，Nuxt 會先解析那些靜態路由。不在註冊表裡的 slug 一律 404。
//
// NO CAUSAL CLAIM, the standing rule this zone needs most. Every one of these pairings has a folk
// story attached —「M1B 黃金交叉代表資金流入股市」、「藍燈買紅燈賣」、「升息股市跌」— and not one
// of them is a published, citable rule the way 三率三升 is. So the page draws both series, states
// what each number is, and stops.
//
// An unregistered ECharts piece throws nothing and silently draws nothing — found 2026-09-21 by
// counting shapes rather than eyeballing.

const route = useRoute()
const slug = String(route.params.slug)
const page = findMacroPage(slug)
if (!page) throw createError({ statusCode: 404, statusMessage: '找不到這個總經頁面', fatal: true })

const { data, error } = await useFetch<MacroPageData>(`/api/hub/macro/${slug}`, { key: `hub-macro-${slug}` })
if (error.value || !data.value) throw createError({ statusCode: 503, statusMessage: '總經資料暫時無法取得', fatal: true })

// The two series are joined on `period`, not on array index: they come from different upstreams
// with different start dates（CPI from 1981, the index from 1999）, so only the overlap can be
// drawn. Anything outside it would be one line floating over an empty axis.
const rows = computed(() => {
  const indexByPeriod = new Map(data.value?.taiex.map(point => [point.period, point.close]) ?? [])
  return (data.value?.series ?? [])
    .filter(point => indexByPeriod.has(point.period))
    .map(point => ({ period: point.period, values: point.values, close: indexByPeriod.get(point.period)! }))
})

const rowsDesc = computed(() => [...rows.value].reverse())
const latest = computed(() => rowsDesc.value[0] ?? null)

const unit = page.unit
const seriesValueText = (row: { values: Record<string, number | null> }, spec: { key: string }): string => {
  const value = row.values[spec.key]
  return value === null || value === undefined ? '尚無資料' : minusSign(`${value.toFixed(2)}${unit}`)
}


const latestAnswer = computed(() => {
  const row = latest.value
  if (!row) return null
  // A single series whose name IS the page's topic would otherwise read「的10 年期公債殖利率：
  // 10 年期公債殖利率 1.90%」— the label twice in one clause. Two series always keep their names,
  // since telling M1B from M2 is the point of that page.
  const single = page.series.length === 1 && page.series[0]!.name === page.topic
  const parts = page.series.map(spec => (single ? seriesValueText(row, spec) : `${spec.name} ${seriesValueText(row, spec)}`))
  return `${row.period} 的${page.topic}：${parts.join('、')}。同期加權股價指數收在 ${row.close.toLocaleString('zh-TW', { maximumFractionDigits: 0 })} 點。`
})

const spanFacts = computed(() => {
  const list = rows.value
  if (list.length < 2) return null
  return `每月一點，共 ${list.length} 期，涵蓋 ${list[0]!.period} 至 ${list[list.length - 1]!.period}`
})

const spanDescription = computed(() =>
  spanFacts.value ? `${page.topic}與加權股價指數的歷年對照，${spanFacts.value}。` : null
)

// 參考序列頁（2026-11-24，overlay 沒設）整頁交給 MacroReferencePage，SEO 也在那裡；下面這組只給對照大盤的頁
const breadcrumbs = [
  { label: '首頁', to: '/' },
  { label: '總經特區', to: '/macro' },
  { label: page.topic, to: macroPagePath(slug) }
]
if (page.overlay) useHubPageSeo({
  title: `台股${page.titleKeywords}`,
  // BOTH sentences, not just the latest reading: check-hub-pages holds every hub description to
  // 60–90 CJK-equivalent characters and the latest-value sentence alone measures 31–45 depending
  // on the page（caught by that check, not by eye）. The span sentence carries the cadence and the
  // covered range, which is genuinely what a searcher wants to know about a historical series.
  description: () => clampDescription(joinSentences([latestAnswer.value, spanDescription.value]) ?? `${page.topic}與加權股價指數的歷年對照。`),
  path: macroPagePath(slug),
  breadcrumbs
})

// 長短天期利差（2026-11-24，使用者 11-23 選的「只做利差」）：10 年期公債殖利率減商業本票 31～90 天利率，一條線加零基準線，提示框寫兩個利率
const termSpread = computed(() => trimEmptyEnds(data.value?.termSpread ?? [], point => point.spreadPct !== null))
const ratePoint = (value: number | null) => (value === null ? '－' : `${value.toFixed(2)}%`)
const spreadText = (value: number | null) => (value === null ? '－' : minusSign(`${value.toFixed(2)} 個百分點`))
const spreadEntries = computed(() => termSpread.value.map(point => ({ label: point.period, values: { spread: { value: point.spreadPct } }, remark: `10 年期公債 ${ratePoint(point.longRatePct)}、商業本票 ${ratePoint(point.shortRatePct)}` })))
const SPREAD_SERIES: LineSeriesSpec[] = [{ code: 'spread', name: '長短天期利差', lineType: 'solid', symbol: 'circle', baseline: true, format: spreadText }]
const { period: spreadPeriod, shown: spreadShown } = useChartPeriod({ all: spreadEntries, keyOf: entry => entry.label, perYear: 12 })
const spreadAnswer = computed(() => {
  const point = termSpread.value.at(-1)
  return point ? `${point.period} 的長短天期利差是 ${spreadText(point.spreadPct)}：10 年期公債殖利率 ${ratePoint(point.longRatePct)}，商業本票 31～90 天利率 ${ratePoint(point.shortRatePct)}。` : ''
})

const { resolvedMode, color: accentColorName } = useAppTheme()
const chartInk = computed(() => getChartInk(resolvedMode.value))

// Log for the index, linear for the macro series. The index spans 13× over this window and
// flattens its own first decade on a linear axis（the reason the old rate pages switched）; a
// percentage or a score does not, and forcing log on it would distort a scale a reader reads
// directly.

interface AxisTooltipParam { dataIndex?: number }

const seriesColors = computed(() => [chartInk.value.primary, getChartAccentGold(resolvedMode.value)])

// 圖例與單位畫在圖外（SharedChartLegend）：左邊是這一頁的序列，右邊是加權指數（ECharts 線的預設點是空心圓）
const legendGroups = computed<ChartLegendGroup[]>(() => [
  { unit, items: page.series.map((spec, index) => ({ name: spec.name, color: seriesColors.value[index] ?? chartInk.value.primary, kind: 'line', dash: spec.lineType, symbol: spec.symbol })) },
  { unit: '指數', items: [{ name: '加權股價指數', color: getAccentColor(resolvedMode.value, accentColorName.value), kind: 'line', symbol: 'emptyCircle' }], right: true }
])

const chartOption = computed(() => {
  const list = rows.value
  const accent = getAccentColor(resolvedMode.value, accentColorName.value)
  const macroColors = seriesColors.value
  const closes = list.map(row => row.close).filter(close => close > 0)
  const indexExtent = closes.length ? { min: Math.min(...closes), max: Math.max(...closes) } : null
  return {
    // 圖例與單位在圖外（SharedChartLegend），上緣只留最上面那個刻度的半格
    grid: { left: 0, right: 0, top: 12, bottom: 28, containLabel: true },
    tooltip: {
      trigger: 'axis',
      formatter: (params: AxisTooltipParam | AxisTooltipParam[]) => {
        const row = list[(Array.isArray(params) ? params[0] : params)?.dataIndex ?? 0]
        if (!row) return ''
        const lines = page.series.map(spec => `<div>${spec.name} ${seriesValueText(row, spec)}</div>`).join('')
        return `<div style="font-size:1rem"><div style="font-weight:600;margin-bottom:4px">${row.period}</div>${lines}`
          + `<div style="color:${CHART_TOOLTIP_INK.secondary}">加權指數 ${row.close.toLocaleString('zh-TW', { maximumFractionDigits: 0 })}</div></div>`
      }
    },
    xAxis: {
      type: 'category',
      data: list.map(row => row.period),
    },
    yAxis: [
      {
        type: 'value',
      },
      {
        type: 'log',
        logBase: 10,
        ...(indexExtent ? { min: indexExtent.min, max: indexExtent.max } : {}),
        splitLine: { show: false },
        axisLabel: { formatter: formatLogAxisTick }
      }
    ],
    series: [
      ...page.series.map((spec, index) => ({
        name: spec.name,
        type: 'line',
        yAxisIndex: 0,
        symbol: spec.symbol,
        showSymbol: true,
        symbolSize: 8,
        lineStyle: { width: 2.5, type: spec.lineType, color: macroColors[index] ?? chartInk.value.primary },
        itemStyle: { color: macroColors[index] ?? chartInk.value.primary },
        // A gap stays a gap: the 1987 monetary rows genuinely have no year-on-year figure, and
        // joining across them would draw a line through data that was never reported.
        connectNulls: false,
        data: list.map(row => row.values[spec.key] ?? null)
      })),
      // 高齡友善規格（2026-09-30）：折線 ≤ 2 條、線寬 ≥ 2.5px、轉折點 8px 實心標記。
        // showSymbol 交給 ECharts 的密度判斷——月序列實測 333 點，全部畫成 8px 會連成一塊。
      {
        name: '加權股價指數',
        type: 'line',
        yAxisIndex: 1,
        showSymbol: true,
        symbolSize: 8,
        lineStyle: { width: 2.5, color: accent },
        itemStyle: { color: accent },
        data: list.map(row => row.close)
      }
    ]
  }
})

</script>

<template>
  <MacroReferencePage v-if="!page.overlay && data" :page="page" :data="data" />
  <div v-else-if="page.overlay" class="app-page app-page--compact macro-page">
    <h1 class="app-page__title macro-page__title">台股{{ page.topic }}與大盤對照</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <MacroNav />

    <section class="stock-page-section" aria-labelledby="macro-latest-heading">
      <h2 id="macro-latest-heading" class="stock-page-section__title">最新一期的{{ page.topic }}是多少？</h2>
      <p v-if="latestAnswer" class="hub-answer">{{ latestAnswer }}</p>
    </section>

    <section class="stock-page-section" aria-labelledby="macro-chart-heading">
      <h2 id="macro-chart-heading" class="stock-page-section__title">{{ page.topic }}與大盤走勢如何對照？</h2>
      <p v-if="spanFacts" class="hub-answer">{{ spanFacts }}。</p>
      <el-card shadow="never" class="macro-page__card">
        <template v-if="rows.length > 1">
          <SharedChartLegend :groups="legendGroups" />
          <SharedChart class="app-chart macro-page__chart" :option="chartOption" autoresize />
        </template>
      </el-card>
      <p v-if="spanFacts" class="hub-answer">兩者起始時間不同，只畫兩邊都有資料的期間。</p>
    </section>

    <section v-if="termSpread.length" class="stock-page-section" aria-labelledby="macro-spread-heading">
      <h2 id="macro-spread-heading" class="stock-page-section__title">長短天期利差是多少？</h2>
      <p class="hub-answer">{{ spreadAnswer }}</p>
      <SharedChartCard :period="spreadPeriod">
        <StockMultiSeriesLineChart :entries="spreadShown" :series="SPREAD_SERIES" palette="accent" unit="個百分點" :format="spreadText" />
      </SharedChartCard>
      <p class="hub-answer">利差是10 年期公債次級市場殖利率減商業本票 31～90 天次級市場利率，每月一點。利差是負的時候，短天期利率高過長天期，稱為殖利率曲線倒掛。</p>
    </section>

    <section class="stock-page-section" aria-labelledby="macro-table-heading">
      <h2 id="macro-table-heading" class="stock-page-section__title">{{ page.topic }}的逐期數據是什麼？</h2>
      <SharedTable caption-visible :label="`${page.topic}與加權股價指數逐期數據`" :caption="`${page.topic}與加權股價指數（由新到舊，每月一期）`">
        <thead>
          <tr>
            <th scope="col">期別</th>
            <th v-for="spec in page.series" :key="spec.key" scope="col" class="seo-table__num">{{ spec.name }}{{ unit ? `（${unit}）` : '' }}</th>
            <th scope="col" class="seo-table__num">加權股價指數</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rowsDesc" :key="row.period">
            <th scope="row">{{ row.period }}</th>
            <td v-for="spec in page.series" :key="spec.key" class="seo-table__num">{{ withoutUnit(seriesValueText(row, spec), unit) }}</td>
            <td class="seo-table__num">{{ row.close.toLocaleString('zh-TW', { maximumFractionDigits: 0 }) }}</td>
          </tr>
        </tbody>
      </SharedTable>
      <p class="hub-answer hub-sources macro-page__sources">資料來源：{{ page.source }}。</p>
    </section>
  </div>
</template>

<style scoped>
</style>
