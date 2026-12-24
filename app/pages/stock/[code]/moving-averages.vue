<script setup lang="ts">
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'

// 均線（2026-12-23，徽章整套拿掉之後補的頁，使用者選甲「四條線畫在一起」；設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #ma-pages）。
// 個股輪廓「股價位置」用到的三支技術指標（均線排列、站上 60 日均線連續月數、週 DIF 為正）都在這一頁。近一年畫每一天，更長的畫每週最後一天
const route = useRoute()
const code = computed(() => String(route.params.code))
const TOPIC = '均線'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
const { data, error, refresh } = await useFetch<{ page: MovingAveragePage | null }>(() => `/api/stock/${code.value}/moving-averages`, { key: () => `stock-moving-averages-${code.value}`, watch: [code] })
watchLoadFailure(() => `stock-moving-averages:${code.value}`, () => error.value, refresh)
const page = computed(() => data.value?.page ?? null)

const answer = computed(() => (page.value ? movingAverageAnswer(stockShortName.value, page.value) : error.value ? '' : `目前沒有${stockShortName.value}的均線。`))
const rows = computed(() => (page.value ? movingAverageRows(page.value) : []))
const alignment = computed(() => (page.value ? alignmentAnswer(stockShortName.value, page.value.current) : null))
const above = computed(() => (page.value ? aboveMa60Answer(page.value) : null))
const dif = computed(() => weeklyDifAnswer(page.value?.dif ?? null))

const weeks = computed(() => (page.value ? movingAverageEntries(page.value.weeks) : []))
const days = computed(() => (page.value ? movingAverageEntries(page.value.days) : []))
const { period, shown: shownWeeks } = useChartPeriod({ all: weeks, keyOf: entry => entry.label!, perYear: 52, window: ref('近1年') })
const shown = computed(() => (!period.active.value && (period.window.value === '近1年' || period.window.value === null) ? days.value : shownWeeks.value))
const format = (value: number | null) => (value === null ? '－' : `${averagePriceText(value)} 元`)
const SERIES: LineSeriesSpec[] = MOVING_AVERAGE_LINES.map((line, index) => ({ code: line, name: MOVING_AVERAGE_NAMES[line], lineType: 'solid', symbol: (['circle', 'triangle', 'rect', 'diamond'] as const)[index]!, format }))

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '均線：月線、季線、半年線與排列',
  pathSuffix: '/moving-averages',
  stock,
  description: computed(() => clampDescription(`${stockShortName.value}（${code.value}）的收盤價在月線、季線、半年線之上還是之下，三條均線現在各是多少、是多頭排列還是空頭排列、從哪一天開始，以及近十年的走勢圖。`)),
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !page.value)
})
const profileAxisLink = useProfileAxisLink(code, 'moving-averages')
const footer = computed(() => ({
  sources: ['收盤價：臺灣證券交易所、證券櫃檯買賣中心（除息、除權、分割、減資之前的收盤價換算成今天的基準）'],
  freshness: page.value ? `資料日期 ${page.value.tradeDate}` : null,
  links: [{ to: `/stock/${code.value}/52-week-high`, label: '距 52 週高點' }, { to: `/stock/${code.value}/technical-indicators`, label: '技術指標' }, { to: `/stock/${code.value}/ulcer-index`, label: '潰瘍指數' }, ...profileAxisLink.value],
  disclaimer: '均線是過去股價的平均，不代表本站對此個股之評等或投資建議。'
}))
</script>

<template>
  <StockPageShell :code="code" :stock="stock" :pending="stockPending" :short-name="stockShortName" :topic="TOPIC" :breadcrumbs="breadcrumbs" :footer="footer">
    <StockQuestionSection id="stock-moving-averages" :question="`${stockShortName}（${code}）的收盤價在均線之上還是之下？`" :answer="answer">
      <template v-if="page">
        <SharedChartCard v-if="days.length > 1" :period="period">
          <StockMultiSeriesLineChart hero fit-data :entries="shown" :series="SERIES" unit="元" :format="format" />
        </SharedChartCard>
        <SharedTable :label="`${stockShortName}的收盤價跟均線差多少（${page.tradeDate}）`">
          <thead>
            <tr>
              <th scope="col">均線</th>
              <th scope="col" class="seo-table__num">價格（元）</th>
              <th scope="col" class="seo-table__num">收盤價高低（%）</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.code">
              <th scope="row">{{ row.name }}<span class="seo-table__sub">{{ row.alias }}</span></th>
              <td class="seo-table__num">{{ averagePriceText(row.value) }}</td>
              <td class="seo-table__num">{{ row.gapPct === null ? '－' : minusSign(`${row.gapPct > 0 ? '+' : ''}${row.gapPct.toFixed(2)}`) }}</td>
            </tr>
          </tbody>
        </SharedTable>
      </template>
    </StockQuestionSection>
    <StockQuestionSection v-if="alignment" id="stock-ma-alignment" :question="`${stockShortName}的均線是什麼排列？`" :answer="alignment" />
    <StockQuestionSection v-if="above && page" id="stock-above-ma60" :question="`${stockShortName}連續幾個月站上 60 日均線？`" :answer="above">
      <ol class="moving-averages-page__checks app-card" :aria-label="`近 ${page.checks.length} 次每月檢查`">
        <li v-for="item in page.checks" :key="item.date" :class="{ 'moving-averages-page__above': item.above }">
          <span>{{ Number(item.date.slice(5, 7)) }}/{{ Number(item.date.slice(8)) }}</span><strong>{{ item.above ? '之上' : '之下' }}</strong>
        </li>
      </ol>
    </StockQuestionSection>
    <StockQuestionSection v-if="dif" id="stock-weekly-dif" :question="`${stockShortName}的週 DIF 是正的還是負的？`" :answer="dif" />
    <template #guide>
      <StockMetricGuide
        id-prefix="stock-moving-averages"
        :topic="TOPIC"
        :definition="[
          '均線是最近幾個交易日收盤價的平均，每天往前移一天重算。5、20、60、120 日大約是一週、一個月、一季、半年，所以也叫週線、月線、季線、半年線。',
          '多頭排列是收盤價、20 日、60 日、120 日均線由高到低排，空頭排列是由低到高排，其他都是未形成排列。這是目前的順序，不是預測。',
          '週 DIF 是最近 12 週收盤價的平均減掉最近 26 週的平均，越近的週比重越大；正的代表近期的平均比較高。'
        ]"
      />
    </template>
  </StockPageShell>
</template>

<style scoped>
/* 每月一格：手機兩列各六格，寬螢幕一列十二格。之上的有底色，文字也寫出來，不只靠顏色 */
.moving-averages-page__checks {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding: 16px;
  list-style: none;
}

.moving-averages-page__checks li {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 0;
  border-radius: 8px;
  color: var(--el-text-color-regular);
}

.moving-averages-page__checks .moving-averages-page__above {
  background: var(--app-tonal);
  color: var(--el-text-color-primary);
}

@media (min-width: 768px) {
  .moving-averages-page__checks {
    grid-template-columns: repeat(12, minmax(0, 1fr));
  }
}
</style>
