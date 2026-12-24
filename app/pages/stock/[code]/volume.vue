<script setup lang="ts">
import type { StockVolumePage } from '#shared/utils/trading-flows'
import type { LineSeriesSpec } from '~/components/stock/StockMultiSeriesLineChart.vue'

// 成交量（2026-12-23，使用者：「量很有用啊」，設計待選頁 #new-data 選甲）：每月日均的柱、最近 10 個交易日的表。只寫張數與是平常的幾倍，
// 不寫量增量縮代表什麼。盤後定價與盤後零股不放（使用者：「盤後定價量太小就不要放」，零股一樣小：2330 一天 20～140 張），當沖只有市場合計
const route = useRoute()
const code = computed(() => String(route.params.code))

const TOPIC = '成交量'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
const { data, error, refresh } = await useFetch<StockVolumePage>(() => `/api/stock/${code.value}/volume`, { key: () => `stock-volume-${code.value}`, watch: [code] })
watchLoadFailure(() => `stock-volume:${code.value}`, () => error.value, refresh)

const recent = computed(() => data.value?.recent ?? [])
const answer = computed(() => (data.value ? volumeAnswer(data.value, stockShortName.value) : ''))

const plotted = computed(() => (data.value?.months ?? []).map(month => ({ label: month.month, values: { volume: { value: month.averageDailyLots } } })))
const SERIES: LineSeriesSpec[] = [{ code: 'volume', name: '每月日均成交量', type: 'bar', lineType: 'solid', symbol: 'rect', format: volumeLots }]
const { period, shown } = useChartPeriod({ all: plotted, keyOf: entry => entry.label, perYear: 12 })

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '成交量：每天成交幾張與歷年每月日均',
  pathSuffix: '/volume',
  stock,
  description: computed(() => clampDescription(`${stockShortName.value}（${code.value}）最近 10 個交易日的成交量與收盤價，以及近 10 年每個月平均一天成交幾張，資料取自臺灣證券交易所與證券櫃檯買賣中心。`)),
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !recent.value.length)
})

const footer = {
  sources: ['每日行情：臺灣證券交易所、證券櫃檯買賣中心'],
  links: [{ to: '/rank/volume', label: '成交量排行' }],
  disclaimer: '成交量是過去的統計，不代表本站對此個股之評等或投資建議。'
}
const GUIDE = [
  '成交量是一天裡買賣成交的股數，1 張是 1,000 股。一筆成交有一個買方和一個賣方，只算一次。',
  '圖是每個月平均一個交易日成交幾張，這個月還沒過完的算到最新一天；表是最近 10 個交易日。',
  '當天的成交量要到傍晚才算完整：鉅額交易那時候才併進去，數字可能會再更正。',
  '股票分割或減資之後股數會變，前後的張數不能直接比。'
]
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
    <StockQuestionSection id="stock-volume" :question="`${stockShortName}一天成交多少？`" :answer="answer">
      <SharedChartCard v-if="plotted.length" :period="period">
        <StockMultiSeriesLineChart :entries="shown" :series="SERIES" palette="accent" unit="張" :format="volumeLots" />
      </SharedChartCard>
    </StockQuestionSection>

    <StockQuestionSection v-if="recent.length" id="stock-volume-recent" :question="`${stockShortName}最近 10 個交易日成交多少？`">
      <SharedTable :label="`${stockShortName}最近 10 個交易日的成交量（張）`">
        <thead>
          <tr>
            <th scope="col">日期</th>
            <th scope="col" class="seo-table__num">成交量（張）</th>
            <th scope="col" class="seo-table__num">收盤價</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="(day, index) in recent" :key="day.tradeDate">
            <tr>
              <th scope="row">{{ day.tradeDate }}</th>
              <td class="seo-table__num">{{ volumeNumber(day.volume === null ? null : day.volume / 1000) }}</td>
              <td class="seo-table__num">{{ day.close === null ? '－' : groupThousands(day.close.toFixed(2)) }}</td>
            </tr>
            <!-- 收盤價 14:10 就有，量晚一點才到：上市 17:50（2026-12-24 起）、上櫃 14:55（2026-12-28 起） -->
            <tr v-if="index === 0 && day.volume === null && day.close !== null" class="seo-table__remark">
              <td colspan="3"><span class="seo-table__remark-text">這一天的成交量還沒公布，會比收盤價晚一點。</span></td>
            </tr>
          </template>
        </tbody>
      </SharedTable>
    </StockQuestionSection>

    <template #guide>
      <StockMetricGuide id-prefix="stock-volume" :topic="TOPIC" definition-question="成交量是什麼？" :definition="GUIDE" />
    </template>
  </StockPageShell>
</template>
