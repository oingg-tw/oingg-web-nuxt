<script setup lang="ts">
import type { BlockTrade, BlockTrades } from '~/utils/market-alerts'

// 鉅額交易（2026-12-06，使用者選「要，先做市場頁」：列出最近一個交易日的鉅額交易，依金額排序，每筆連到個股頁；個股頁等資料累積幾個月
// 再做）。數據中台 /market/block-trades，業務中台轉發：上市取自證交所的開放資料（政府資料開放平臺 11665），上櫃取自櫃買 OpenAPI，
// 兩所都收完的那一天才換（見 market-alerts.ts 的 blockTradesAnswer）。資料從 2026-12-04 起，證交所的來源不能帶日期，補不了更早的
const { data, error, refresh } = await useFetch<BlockTrades>('/api/cached/market/block-trades', { key: 'market-block-trades' })
watchLoadFailure('market-block-trades', () => error.value, refresh)

const items = computed(() => data.value?.entries ?? [])
const answer = computed(() => (data.value ? blockTradesAnswer(data.value) : ''))
// 名稱底下一行寫「代號・交易別」，同持股表名稱格的「代號・類別」：五欄在 375 要左右捲。手機再收起張數（app-wide-only，同產業殖利率頁的
// 區間欄；張數＝成交金額÷成交價），留股票、成交價、成交金額三欄，375 放得下、320 照全站表格左右捲。沒有簡稱的第一行是代號、第二行不重複
const subOf = (item: BlockTrade) => [item.companyName ? item.symbol : null, BLOCK_TRADE_TYPES[item.tradeType]].filter(Boolean).join('・')

const breadcrumbs = [
  { label: '首頁', to: '/' },
  { label: '鉅額交易', to: '/market/block-trades' }
]
useHubPageSeo({
  title: '台股鉅額交易：上市櫃最近一個交易日的逐筆明細',
  description: () => clampDescription(`${answer.value}上市櫃最近一個交易日的逐筆明細：交易別、成交價、張數與成交金額，資料取自臺灣證券交易所與證券櫃檯買賣中心。`),
  path: '/market/block-trades',
  breadcrumbs
})
const GUIDE = [
  '鉅額交易是一次買賣大量股票的方式：數量或金額達到交易所訂的門檻，就可以不在一般盤中撮合，另外申報成交，免得大筆買賣一下子推動股價。分兩種：配對交易是買賣雙方事先談好，申報後跟指定的對方成交；逐筆交易不指定對象，申報後跟其他鉅額申報撮合。',
  // 股票組合（2026-12-24 兩所說明）：上市的開放資料逐筆只給單一證券，12 月到 12-23 組合約占每月合計的 13%；上櫃拆成各檔、一檔一列，
  // 逐筆加總等於每月合計，沒有欄位標示哪幾列是同一個組合
  '這裡列的是上市、上櫃都收完的最近一個交易日，一筆鉅額交易一列，依成交金額由大到小。兩所的資料都在交易日晚上進來，上市有時要到隔天早上；兩所都到了才換成那一天，所以晚上或隔天早上有時列的還是前一個交易日。資料從 2026-12-04 開始收，更早的查不到。',
  '鉅額交易只看得出成交價、數量與金額，看不出買方與賣方是誰。一次買賣一籃子股票叫「股票組合」：上市的逐筆資料沒有給，所以沒列在這裡，上面的筆數與合計也沒算進去；上櫃的有，拆成一檔一列。張數是成交股數除以 1,000。'
]
</script>

<template>
  <div class="app-page app-page--compact">
    <h1 class="app-page__title">鉅額交易</h1>
    <StockBreadcrumb :items="breadcrumbs" />

    <section class="stock-page-section" aria-labelledby="block-trades-heading">
      <h2 id="block-trades-heading" class="stock-page-section__title">最近一個交易日有哪些鉅額交易？</h2>
      <p class="hub-answer">{{ answer }}</p>
      <SharedTable v-if="items.length" label="最近一個交易日的鉅額交易">
        <thead>
          <tr>
            <th scope="col">股票</th>
            <th scope="col" class="seo-table__num">成交價</th>
            <th scope="col" class="seo-table__num app-wide-only">張數</th>
            <th scope="col" class="seo-table__num">成交金額</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(item, index) in items" :key="`${item.symbol}-${index}`">
            <th scope="row" class="block-trades-page__name">
              <NuxtLink :to="securityPath(item.symbol)" class="seo-table__link">{{ item.companyName ?? item.symbol }}</NuxtLink>
              <span v-if="subOf(item)" class="block-trades-page__sub">{{ subOf(item) }}</span>
            </th>
            <td class="seo-table__num">{{ groupThousands(item.tradePrice) }}</td>
            <td class="seo-table__num app-wide-only">{{ groupThousands(item.volume / 1000) }}</td>
            <td class="seo-table__num">{{ formatMoney(item.turnoverNtd) }}</td>
          </tr>
        </tbody>
      </SharedTable>
      <SharedOpenDataSource source="金融監督管理委員會證券期貨局（2026）鉅額交易日成交資訊、上櫃鉅額交易日成交資訊" />
    </section>

    <StockMetricGuide id-prefix="block-trades" topic="鉅額交易" definition-question="鉅額交易是什麼？" :definition="GUIDE" />
  </div>
</template>

<style scoped>
/* 名稱格可以折行（表格的格子預設不折，同基本資料頁裁罰表的種類）：主動中信台灣收益這種長名稱在手機上折成兩行，不讓表格左右捲 */
.block-trades-page__name {
  white-space: normal;
  text-wrap: balance;
}

.block-trades-page__sub {
  display: block;
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 20px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}
</style>
