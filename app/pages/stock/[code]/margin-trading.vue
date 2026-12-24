<script setup lang="ts">
import type { MarginTradingPage } from '#shared/utils/trading-flows'

// 信用交易（2026-11-24，使用者 11-23 選的「信用交易（融資融券、借券）」，數據中台 00185-jqq、業務中台轉發）：融資餘額與使用率、融券餘額與
// 券資比、上櫃的借券賣出餘額。圖是每月月底，表是最近 10 個交易日。上市的借券賣出餘額只在證交所網站、不在開放資料，這一頁不畫，定義段說明。
// 證交所的借券賣出上限（TWT96U，上市上櫃都有，2026-11-12 起）只寫最新一天的一句：還沒有幾天的歷史，不畫圖、表格也不加欄。
// 停資停券預告（2026-11-28）也是一句，有預告才有那一段；現在有沒有暫停是融資那一句後半（latest 的旗標），兩件事分開寫
const route = useRoute()
const code = computed(() => String(route.params.code))

const TOPIC = '信用交易'

const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)
const { data, error, refresh } = await useFetch<MarginTradingPage>(() => `/api/stock/${code.value}/margin-trading`, { key: () => `stock-margin-trading-${code.value}`, watch: [code] })
watchLoadFailure(() => `stock-margin-trading:${code.value}`, () => error.value, refresh)

const months = computed(() => data.value?.months ?? [])
const last = computed(() => months.value.at(-1))
const recent = computed(() => data.value?.recent ?? [])
// 每天的增減與買賣：有數字才寫（2026-12-24 起，數據中台的六欄；它還沒給值時業務中台送 null，不是沒有這個鍵）
const hasChange = computed(() => recent.value.some(day => typeof day.marginBalanceChangeLots === 'number' || typeof day.shortBalanceChangeLots === 'number'))
const tradesText = computed(() => marginTradesAnswer(recent.value[0]))
const hasSbl = computed(() => data.value?.sblShortBalanceSource === 'tpex' && months.value.some(month => month.sblShortBalanceLots !== null))
const history = computed(() => ({ latest: data.value?.latest ?? null }))
// 讀不到時不答（彈窗會重讀），免得寫成「不能信用交易」
// 404 是沒有這家的資料（已經離開市場的公司）
const marginText = computed(() => (data.value ? marginAnswer(last.value, history.value, stockShortName.value) : error.value?.statusCode === 404 ? `目前沒有${stockShortName.value}的信用交易資料。` : ''))
const shortText = computed(() => (data.value ? shortAnswer(last.value, stockShortName.value) : ''))
const sblText = computed(() => {
  const value = last.value?.sblShortBalanceLots ?? null
  return value === null ? '' : `${last.value!.tradeDate} 借券賣出餘額 ${lotsNumber(value)} 張。`
})
const sblLimitText = computed(() => sblLimitAnswer(last.value))
// 伺服器算的「今天」帶到瀏覽器，hydration 時不會差一天
const today = useState('taipei-today', () => holdingsTaipeiDate())
const suspensionText = computed(() => (data.value ? suspensionNoticeText(data.value, today.value) : ''))
const dayTradeSuspended = computed(() => suspensionText.value.includes('當沖'))

const description = computed(() => clampDescription(`${stockShortName.value}（${code.value}）的融資餘額與融資使用率、融券餘額與券資比，每月月底的走勢與最近 10 個交易日的數字，資料取自臺灣證券交易所與證券櫃檯買賣中心。`))

const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '信用交易：融資餘額、融資使用率、融券餘額與券資比',
  pathSuffix: '/margin-trading',
  stock,
  description,
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !months.value.length)
})

const footer = {
  // 提供機關照政府資料開放平臺的登記，六份都是證期局（兩所 2026-12-20 查的）。名稱：上櫃照平臺登記；上市照實際抓的 OpenAPI，因為平臺上
  // 可借券賣出股數那份登記的名稱跟內容對不上（11872「集中交易市場融資融券額度調整之有價證券」），另兩份是同一份資料的另一個連結
  sources: ['金融監督管理委員會證券期貨局（2026）集中市場融資融券餘額、上市上櫃股票當日可借券賣出股數、集中市場停資停券預告表、上櫃股票融資融券餘額、上櫃股票融券借券賣出餘額、上櫃融資融券暫停融券賣出預告表'],
  links: [{ to: 'https://data.gov.tw/license', label: '政府資料開放授權條款第 1 版', external: true }],
  disclaimer: '以上數字依政府資料開放授權條款第 1 版，取自臺灣證券交易所與證券櫃檯買賣中心的開放資料，不代表本站對此個股之評等或投資建議。'
}
const GUIDE = [
  '融資是向券商借錢買股票，融券是向券商借股票來賣。融資使用率＝融資餘額 ÷ 融資限額，券資比＝融券餘額 ÷ 融資餘額。1 張是 1,000 股。',
  '圖是每個月最後一個交易日的餘額，這個月還沒過完的是最新一天；表是最近 10 個交易日。不在融資融券名單上的日子沒有數字，限額是 0 的日子是暫停，沒有使用率。',
  '借券賣出是向證券金融公司或其他投資人借股票來賣，跟融券分開計算。上櫃公司的借券賣出餘額取自證券櫃檯買賣中心；上市公司的只放在臺灣證券交易所的網站、不在開放資料裡，本站目前沒有。',
  '借券賣出的上限是臺灣證券交易所每天公布、那一天可以借券賣出的額度，上市、上櫃都有。它照規定算出來，規定改了就跟著變；它不是借券的庫存，也不是已經賣出的量。',
  '暫停融資融券的預告取自臺灣證券交易所的停資停券預告表與證券櫃檯買賣中心的暫停融券賣出預告表，原因照交易所寫的列出。上櫃的預告只列融券、不寫原因，也不一定每一段都列；現在有沒有暫停，以每天的融資融券資料為準。'
]
// 有這種預告的公司才說明
const guide = computed(() => [
  ...GUIDE,
  // 上市 2026-02-23、04-09、06-18 各有三到六成的股票是這樣（數據中台 12-25 查的），分割、減資、合併那幾天也會
  ...(hasChange.value ? ['餘額底下的增減，是當天的買賣與償還造成的。交易所有時會調整前一天的餘額，所以可能跟表上兩天的餘額相減不一樣。'] : []),
  ...(tradesText.value ? ['融資買進是借錢買股票，融資賣出是賣掉股票還錢；融券賣出是借股票來賣，融券買進是買回來還。買進減賣出不一定等於餘額的增減，因為也可以直接拿現金還融資、拿股票還融券。'] : []),
  ...(dayTradeSuspended.value ? ['暫停先賣後買的當沖，是那幾天不能當天先賣出、再買回來；先買進、當天再賣出不受影響。'] : [])
])
</script>

<template>
  <StockPageShell
    class="stock-margin-trading-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="footer"
  >
    <StockQuestionSection id="stock-margin" :question="`${stockShortName}的融資用了多少？`" :answer="marginText">
      <StockMarginChart v-if="!error" kind="margin" :months="months" />
    </StockQuestionSection>

    <StockQuestionSection v-if="months.length" id="stock-short" :question="`${stockShortName}的融券有多少？`" :answer="shortText">
      <StockMarginChart kind="short" :months="months" />
    </StockQuestionSection>

    <StockQuestionSection v-if="suspensionText" id="stock-margin-suspension" :question="`${stockShortName}什麼時候暫停融資融券${dayTradeSuspended ? '或當沖' : ''}？`" :answer="suspensionText" />

    <StockQuestionSection v-if="hasSbl" id="stock-sbl" :question="`${stockShortName}的借券賣出餘額多少？`" :answer="sblText">
      <StockMarginChart kind="sbl" :months="months" />
    </StockQuestionSection>

    <StockQuestionSection v-if="sblLimitText" id="stock-sbl-limit" :question="`${stockShortName}能借券賣出多少？`" :answer="sblLimitText" />

    <StockQuestionSection v-if="recent.length" id="stock-margin-recent" :question="`${stockShortName}最近 10 個交易日的融資融券`">
      <SharedTable :label="`${stockShortName}最近 10 個交易日的融資融券（張）`">
        <thead>
          <tr>
            <th scope="col">日期</th>
            <th scope="col" class="seo-table__num">融資<br>餘額<span v-if="hasChange" class="seo-table__sub">增減</span></th>
            <th scope="col" class="seo-table__num">融資<br>使用率</th>
            <th scope="col" class="seo-table__num">融券<br>餘額<span v-if="hasChange" class="seo-table__sub">增減</span></th>
            <th scope="col" class="seo-table__num">券資比</th>
            <th v-if="hasSbl" scope="col" class="seo-table__num">借券賣<br>出餘額</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="day in recent" :key="day.tradeDate">
            <th scope="row">{{ monthDay(day.tradeDate) }}</th>
            <td class="seo-table__num">{{ lotsNumber(day.marginBalanceLots) }}<span v-if="hasChange" class="seo-table__sub"><span :class="priceDirectionClass(day.marginBalanceChangeLots)">{{ signedLots(day.marginBalanceChangeLots ?? null) }}</span></span></td>
            <td class="seo-table__num">{{ ratePct(day.marginUtilizationRate) }}</td>
            <td class="seo-table__num">{{ lotsNumber(day.shortBalanceLots) }}<span v-if="hasChange" class="seo-table__sub"><span :class="priceDirectionClass(day.shortBalanceChangeLots)">{{ signedLots(day.shortBalanceChangeLots ?? null) }}</span></span></td>
            <td class="seo-table__num">{{ ratePct(day.shortToMarginRatio) }}</td>
            <td v-if="hasSbl" class="seo-table__num">{{ lotsNumber(day.sblShortBalanceLots) }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </StockQuestionSection>

    <!-- 買進用漲的顏色、賣出用跌的（2026-12-24，使用者：「買賣請上買賣的顏色」）：台股買紅賣綠，讀者改了漲跌慣例或色盲配色就跟著換 -->
    <StockQuestionSection v-if="tradesText" id="stock-margin-trades" :question="`${stockShortName}每天融資融券買賣多少？`" :answer="tradesText">
      <SharedTable :label="`${stockShortName}最近 10 個交易日的融資融券買賣（張）`">
        <thead>
          <tr>
            <th scope="col">日期</th>
            <th scope="col" class="seo-table__num">融資<br>買進</th>
            <th scope="col" class="seo-table__num">融資<br>賣出</th>
            <th scope="col" class="seo-table__num">融券<br>賣出</th>
            <th scope="col" class="seo-table__num">融券<br>買進</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="day in recent" :key="day.tradeDate">
            <th scope="row">{{ monthDay(day.tradeDate) }}</th>
            <td class="seo-table__num" :class="priceDirectionClass(day.marginBuyLots)">{{ lotsNumber(day.marginBuyLots ?? null) }}</td>
            <td class="seo-table__num" :class="priceDirectionClass(-(day.marginSellLots ?? 0))">{{ lotsNumber(day.marginSellLots ?? null) }}</td>
            <td class="seo-table__num" :class="priceDirectionClass(-(day.shortSellLots ?? 0))">{{ lotsNumber(day.shortSellLots ?? null) }}</td>
            <td class="seo-table__num" :class="priceDirectionClass(day.shortBuyLots)">{{ lotsNumber(day.shortBuyLots ?? null) }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </StockQuestionSection>

    <template #guide>
      <StockMetricGuide id-prefix="stock-margin-trading" :topic="TOPIC" definition-question="融資、融券與券資比是什麼？" :definition="guide" />
    </template>
  </StockPageShell>
</template>
