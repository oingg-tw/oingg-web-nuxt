<script setup lang="ts">
// 技術指標（2026-12-25，使用者 12-24「好照順序」；設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #technicals）：KD、RSI、MACD、MFI、OBV 五段，每段一張
// 上面股價、下面指標的圖（StockTechnicalChart，指標速覽的卡片也是它）。篩選的八支日、週指標都連到這裡。數字一律讀數據中台，網站不算
const route = useRoute()
const code = computed(() => String(route.params.code))
const TOPIC = '技術指標'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
const { data, error, refresh } = await useFetch<{ page: TechnicalPage | null }>(() => `/api/stock/${code.value}/technical-indicators`, { key: () => `stock-technical-indicators-${code.value}`, watch: [code] })
watchLoadFailure(() => `stock-technical-indicators:${code.value}`, () => error.value, refresh)
const page = computed(() => data.value?.page ?? null)

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '技術指標：KD、RSI、MACD、MFI、OBV',
  pathSuffix: '/technical-indicators',
  stock,
  description: computed(() => clampDescription(`${stockShortName.value}（${code.value}）最新的日 KD、週 KD、RSI、MACD 與 MFI 是多少，OBV 增加還是減少，跟股價畫在一起看近三個月到近十年的走勢。`)),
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
      <StockTechnicalChart v-if="page" indicator="kd" :page="page" />
    </StockQuestionSection>
    <template v-if="page">
      <StockQuestionSection id="stock-rsi" :question="`${stockShortName}的 RSI 是多少？`" :answer="rsiAnswer(stockShortName, page)">
        <StockTechnicalChart indicator="rsi" :page="page" />
      </StockQuestionSection>
      <StockQuestionSection id="stock-macd" :question="`${stockShortName}的 MACD 是多少？`" :answer="macdAnswer(stockShortName, page)">
        <StockTechnicalChart indicator="macd" :page="page" />
      </StockQuestionSection>
      <StockQuestionSection id="stock-mfi" :question="`${stockShortName}的 MFI 是多少？`" :answer="mfiAnswer(stockShortName, page)">
        <StockTechnicalChart indicator="mfi" :page="page" />
      </StockQuestionSection>
      <StockQuestionSection v-if="page.days.obv.some(value => value !== null)" id="stock-obv" :question="`${stockShortName}的 OBV 增加還是減少？`" :answer="obvAnswer(stockShortName, page)">
        <StockTechnicalChart indicator="obv" :page="page" />
      </StockQuestionSection>
    </template>
    <template #guide>
      <StockMetricGuide
        id-prefix="stock-technical-indicators"
        :topic="TOPIC"
        definition-question="KD、RSI、MACD、MFI、OBV 是什麼？"
        :definition="[
          'KD 看收盤價落在最近 9 天（週 KD 是 9 週）最高價與最低價之間的哪個位置，最低是 0、最高是 100。K 值是這個位置跟前一次的 K 值平均，新的占三分之一；D 值是 K 值用同樣的方法再平均一次。',
          'RSI 是最近 14 個交易日的平均漲幅，占平均漲幅加平均跌幅的比例。全部都漲是 100，全部都跌是 0，越近的日子比重越大。',
          'MACD 的 DIF 是收盤價的 12 日平均減 26 日平均，兩個平均都是越近的日子比重越大；柱狀體是 DIF 減掉它自己的 9 日平均。單位是元，所以股價高的公司數字比較大，不能跟別家公司直接比。',
          'MFI 是把成交量算進去的 RSI：最近 14 個交易日裡，價格上漲那幾天的成交金額，占上漲與下跌合計的比例，全部都漲是 100，全部都跌是 0。',
          'OBV 是成交量的累計：收盤比前一天高就加上當天的成交量，比前一天低就減掉。它的大小跟從哪一天開始累計有關，不同公司不能比，所以這裡只寫一段期間增加或減少多少張。',
          '一年以內的圖畫每一天，更長的畫每週最後一個交易日；週 KD 的最後一點是這一週到最新交易日為止，一週過完才定下來。這些指標都是過去的股價與成交量算出來的統計，不代表接下來會漲或會跌。'
        ]"
      />
    </template>
  </StockPageShell>
</template>
