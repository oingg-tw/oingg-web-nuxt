<script setup lang="ts">
import type { StockVolumePage } from '#shared/utils/trading-flows'

// 成交量（2026-12-23，使用者：「量很有用啊」，設計待選頁 #new-data 選甲）：每天的柱加 5 日、20 日均量線，三年以上是每月日均（2026-12-25，使用者選甲「上漲日紅、下跌日綠」，設計待選頁 #volume-indicators），上面一格是股價；
// 最近 10 個交易日的表多一欄週轉率，不另外畫圖：流通股數幾乎不變，畫出來跟成交量一模一樣。只寫張數與是平常的幾倍，
// 不寫量增量縮代表什麼。盤後定價與盤後零股不放（使用者：「盤後定價量太小就不要放」，零股一樣小：2330 一天 20～140 張），當沖只有市場合計
const route = useRoute()
const code = computed(() => String(route.params.code))

const TOPIC = '成交量'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
const { data, error, refresh } = await useFetch<StockVolumePage>(() => `/api/stock/${code.value}/volume`, { key: () => `stock-volume-${code.value}`, watch: [code] })
watchLoadFailure(() => `stock-volume:${code.value}`, () => error.value, refresh)

const recent = computed(() => data.value?.recent ?? [])
const answer = computed(() => (data.value ? volumeAnswer(data.value.days, stockShortName.value) : ''))

const months = computed(() => data.value?.months ?? [])
const { period, shown } = useChartPeriod({ all: months, keyOf: month => month.month, perYear: 12, choices: DAILY_LOOKBACK_YEARS, window: ref('近3個月') })
// 一年以內畫每一天、加均量線；更長的（與自訂區間）畫每月日均
const daily = computed(() => dailyWindowSince(period, data.value?.days.at(-1)?.date))
const chart = computed(() => {
  if (daily.value === null) {
    return { dates: shown.value.map(month => month.month), close: shown.value.map(month => month.close), lines: [{ name: '每月日均成交量', data: shown.value.map(month => month.averageDailyLots), bar: true, directions: shown.value.map(month => month.change), directionNames: ['上漲月的日均成交量', '下跌月'] as [string, string] }] }
  }
  const days = data.value!.days.filter(day => day.date > daily.value!)
  return {
    dates: days.map(day => day.date),
    close: days.map(day => day.close),
    lines: [{ name: '5 日平均', data: days.map(day => day.ma5) }, { name: '20 日平均', data: days.map(day => day.ma20) }, { name: '成交量', data: days.map(day => day.volume), bar: true, directions: days.map(day => day.change), directionNames: ['上漲日成交量', '下跌日'] as [string, string] }]
  }
})

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '成交量：每天成交幾張、均量線與週轉率',
  pathSuffix: '/volume',
  stock,
  description: computed(() => clampDescription(`${stockShortName.value}（${code.value}）每天成交幾張、5 日與 20 日平均、週轉率，以及近 10 年每個月平均一天成交幾張，資料取自臺灣證券交易所與證券櫃檯買賣中心。`)),
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !recent.value.length)
})

const footer = {
  sources: ['每日行情：臺灣證券交易所、證券櫃檯買賣中心'],
  links: [{ to: '/rank/volume', label: '成交量排行' }],
  disclaimer: '成交量是過去的統計，不代表本站對此個股之評等或投資建議。'
}
const GUIDE = [
  '成交量是一天裡買賣成交的股數，1 張是 1,000 股。一筆成交有一個買方和一個賣方，只算一次。均量線是最近 5 天、20 天成交量的平均，每天往前移一天重算。',
  '週轉率是當天成交的股數占流通股數的比例，公司大小不同也可以比。',
  '圖下面那格一年以內是每一天，更長的是每個月平均一個交易日成交幾張。柱子的顏色是那一天（那個月）的收盤價比前一天（前一個月）高還是低，沒有漲跌的是灰色。上面那格是收盤價，除息、除權、分割、減資之前的股價與張數都換算成今天的基準。',
  '表是最近 10 個交易日，成交量與收盤價是當天的數字，沒有換算。當天的成交量要到傍晚才算完整：鉅額交易那時候才併進去，數字可能會再更正。'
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
      <SharedChartCard v-if="months.length" :period="period">
        <StockPriceIndicatorChart unit="張" v-bind="chart" :format="volumeLots" />
      </SharedChartCard>
    </StockQuestionSection>

    <StockQuestionSection v-if="recent.length" id="stock-volume-recent" :question="`${stockShortName}最近 10 個交易日成交多少？`">
      <SharedTable :label="`${stockShortName}最近 10 個交易日的成交量（張）`">
        <thead>
          <tr>
            <th scope="col">日期</th>
            <th scope="col" class="seo-table__num">成交量<br>（張）</th>
            <th scope="col" class="seo-table__num">週轉率<br>（%）</th>
            <th scope="col" class="seo-table__num">收盤價</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="(day, index) in recent" :key="day.tradeDate">
            <tr>
              <th scope="row">{{ day.tradeDate }}</th>
              <td class="seo-table__num">{{ volumeNumber(day.volume === null ? null : day.volume / 1000) }}</td>
              <td class="seo-table__num">{{ day.turnoverRate === null ? '－' : day.turnoverRate.toFixed(2) }}</td>
              <td class="seo-table__num">{{ day.close === null ? '－' : groupThousands(day.close.toFixed(2)) }}</td>
            </tr>
            <!-- 收盤價 14:10 就有，量晚一點才到：上市 17:50（2026-12-24 起）、上櫃 14:55（2026-12-28 起） -->
            <tr v-if="index === 0 && day.volume === null && day.close !== null" class="seo-table__remark">
              <td colspan="4"><span class="seo-table__remark-text">這一天的成交量還沒公布，會比收盤價晚一點。</span></td>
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
