<script setup lang="ts">
import type { MortgageRates, RateAnswers } from '~/utils/loan-rates'
import type { LoanInput } from '~/utils/my-loans'

// 安盈選貸：評估房貸利率（2026-12-30，使用者：「要輸入各種屋況人況區域，用來評估貸款利率」）。選的條件只留在這一頁，不存也不送出去。
// 每一種條件都是選單：來源沒寫剛好 40 歲算在哪一組，讓讀者填數字就得替它決定。
// 先讀聯徵中心官網那一份（七種條件）。那裡寫「不得做為商業使用」，使用者同一天說「不得商用的部分就開放免費用 選貸網的其他地方再收費就好」：
// 當天晚上他再決定：安盈選貸以後收費或收推薦費，這一頁也可以繼續用。選股和回測不讀這支端點，頁面不寫成開放資料或已授權。來源要求下架時上游回 404，
// 這裡就退回開放資料那一支（只有縣市和年齡）；其他錯誤不是下架，照樣算讀取失敗
const { data, error, refresh } = await useAsyncData('loan-mortgage-rates', () =>
  apiFetch<MortgageRates>('/loans/home-purchase-loan-rates', { baseURL: BUSINESS_CACHED_BASE }).catch((reason) => {
    if (reason?.statusCode !== 404) throw reason
    return apiFetch<MortgageRates>('/loans/new-mortgage-rates', { baseURL: BUSINESS_CACHED_BASE })
  }))
watchLoadFailure('loan-mortgage-rates', () => error.value, refresh)
// 現在讀到的是不是聯徵中心官網那一份：說明與資料來源跟著換
const official = computed(() => data.value?.announcementDate !== undefined)

const JCIC_URL = 'https://www.jcic.org.tw/main_ch/docDetail.aspx?uid=217&pid=27&docid=333'

const answers = reactive<RateAnswers>(Object.fromEntries(RATE_FACTORS.map(({ factor }) => [factor, ''])))
const amount = ref<LoanInput>('')
const years = ref<LoanInput>('')
watch(() => answers.county, () => { answers.township = '' })

const factors = computed(() => RATE_FACTORS.filter(({ factor }) => data.value?.factors.some(item => item.factor === factor)))

// 鄉鎮要先選縣市；新竹市、嘉義市來源沒有分區
const townshipHint = computed(() => {
  if (!answers.county) return '先選縣市'
  return data.value && rateGroups(data.value, 'township', answers).length ? '' : '沒有分區'
})

const rows = computed(() => (data.value ? rateRows(data.value, answers) : []))
const answer = computed(() => (data.value ? rateCheckAnswer(data.value, answers) : ''))
const overall = computed(() => data.value?.overall)

// 每個月還多少：選了條件用那幾組最低到最高的平均，還沒選用全部平均
const payment = computed(() => {
  const principal = amountOf(amount.value) * 10000
  const months = Math.round(amountOf(years.value) * 12)
  const average = overall.value?.averageRatePct ?? null
  const range = (data.value && rateRange(data.value, answers)) ?? (average === null ? null : { low: average, high: average })
  if (!principal || !months || !range) return ''
  const [low, high] = [range.low, range.high].map(rate => groupThousands(Math.round(monthlyPayment(principal, rate, months))))
  return `借 ${groupThousands(amountOf(amount.value))} 萬元、分 ${amountOf(years.value)} 年還，每個月還 ${low === high ? low : `${low}～${high}`} 元。`
})

const breadcrumbs = [{ label: '首頁', to: '/loan' }, { label: '評估房貸利率', to: '/loan/rate-check' }]
useHubPageSeo({
  title: '評估房貸利率：你的條件大概借到幾 %',
  description: `選${official.value ? '縣市、鄉鎮、房屋類型、屋齡、年齡和年收入' : '房子在哪個縣市、你的年齡'}，看同一組的人新借房貸平均利率多少、比平均高還是低，再填想借多少錢，順便算出每個月大概要還多少。`,
  path: '/loan/rate-check',
  breadcrumbs
})
</script>

<template>
  <div class="app-page app-page--compact">
    <h1 class="app-page__title">你的房貸利率大概多少？</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <LoanNav />

    <template v-if="data && rows.length">
      <section class="stock-page-section" aria-labelledby="loan-rate-form-heading">
        <h2 id="loan-rate-form-heading" class="stock-page-section__title">房子和你的條件是什麼？</h2>
        <p class="hub-answer">知道的再選就好。不用登入，選的和填的都只留在這一頁。</p>
        <div class="app-card loan-rate__fields">
          <label v-for="{ factor, name } in factors" :key="factor" class="loan-rate__select">
            <span>{{ name }}</span>
            <select v-model="answers[factor]" class="app-select" :disabled="factor === 'township' && !!townshipHint">
              <option value="">{{ (factor === 'township' && townshipHint) || '不選' }}</option>
              <option v-for="group in rateGroups(data, factor, answers)" :key="group.code" :value="group.code" :disabled="group.averageRatePct === null">{{ group.name }}{{ group.averageRatePct === null ? '（資料不足）' : '' }}</option>
              <!-- 開放資料那一支，連江縣有人借的月份才列 -->
              <option v-if="factor === 'county' && !rateGroups(data, factor, answers).some(group => group.code === 'Z')" value="Z" disabled>連江縣（資料不足）</option>
            </select>
          </label>
          <LoanNumberField v-model="amount" label="借多少（萬元）" placeholder="例如 800" />
          <LoanNumberField v-model="years" label="分幾年還" placeholder="例如 30" :max="40" />
        </div>
      </section>

      <section class="stock-page-section" aria-labelledby="loan-rate-result-heading">
        <h2 id="loan-rate-result-heading" class="stock-page-section__title">同一組的人，平均借到幾 %？</h2>
        <div aria-live="polite">
          <p class="hub-answer">{{ answer }}</p>
          <p v-if="payment" class="hub-answer">{{ payment }}</p>
        </div>
        <SharedTable label="各種條件的新借房貸平均利率" caption="各種條件的新借房貸平均利率，跟同一種條件的平均差多少">
          <thead>
            <tr>
              <th scope="col">條件</th>
              <th scope="col" class="seo-table__num">平均利率（%）</th>
              <th scope="col" class="seo-table__num">比平均</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.factor">
              <th scope="row"><span class="seo-table__name loan-rate__name">{{ row.name }}</span><span class="seo-table__sub">{{ row.note }}</span><span v-if="row.few" class="seo-table__sub">{{ row.few }}</span></th>
              <td class="seo-table__num">{{ row.rate }}</td>
              <td class="seo-table__num">{{ row.gap }}</td>
            </tr>
            <tr class="seo-table__result">
              <th scope="row">全部新借房貸</th>
              <td class="seo-table__num">{{ overall?.averageRatePct?.toFixed(2) ?? '－' }}</td>
              <td class="seo-table__num">－</td>
            </tr>
          </tbody>
        </SharedTable>
      </section>
    </template>

    <!-- 404 是沒有資料；其他讀不到的交給載入失敗提示，不說沒有 -->
    <p v-else-if="!error || error.statusCode === 404" class="hub-answer">目前沒有房貸利率的統計。</p>

    <section class="stock-page-section" aria-labelledby="loan-rate-guide-heading">
      <h2 id="loan-rate-guide-heading" class="stock-page-section__title">銀行給我的利率，會跟這裡一樣嗎？</h2>
      <p class="hub-answer">不一定。這裡是已經借到的人的平均，{{ official ? '借多借少都算一筆' : '也包含修房子的貸款' }}。而且一次只分一種條件：縣市那一列裡，什麼年齡的人都有，借幾成、收入多少也不一樣。所以幾列不能加在一起算，利率高低也不能說是縣市或年齡造成的，只能看大概落在哪個範圍。</p>
      <p v-if="official" class="hub-answer">全部和各組的平均利率，是聯合徵信中心公布的數字。同一種條件的平均（例如「縣市平均」）是本站照筆數加權算的，「比平均」就是跟它比；每個月還多少也是本站算的。有些人沒有填學歷，所以各學歷的平均跟全部的不一樣。不到 10 筆的來源不公布，選單裡寫「資料不足」；不到 30 筆的會寫出筆數，一兩筆就會把平均拉高或拉低。</p>
      <p v-else class="hub-answer">各縣市的平均比全部的低一點，是因為有些案件沒有登記縣市，那些的利率比較高。平均利率是本站把這三個月的統計照貸款金額加權算的，每個月還多少也是本站算的。表裡的「比平均」，是跟同一種條件的平均比。</p>
      <p class="hub-answer">銀行核定利率時，還會看你的信用紀錄、名下其他貸款、借幾成{{ official ? '' : '，還有收入、房子的屋齡和類型' }}，實際利率以銀行核給你的為準。不要把這一頁當成買房或借款的唯一依據。<template v-if="!official">屋齡、房屋類型和收入的平均，可以到<a :href="JCIC_URL" target="_blank" rel="noopener noreferrer" class="hub-inline-link">聯合徵信中心的購置住宅貸款統計資訊（另開新視窗）</a>查。</template></p>
      <p class="hub-answer">拿到兩家銀行的條件以後，可以用<NuxtLink to="/loan/compare" class="hub-inline-link">兩個方案比一比</NuxtLink>，把手續費也算進去再比。</p>
    </section>

    <!-- 不是開放資料，不寫授權條款；發布日期是使用者的條件之一 -->
    <p v-if="data && official" class="hub-answer hub-sources"><NuxtLink to="/data-sources" class="hub-inline-link">資料來源</NuxtLink>：財團法人金融聯合徵信中心<a :href="JCIC_URL" target="_blank" rel="noopener noreferrer" class="hub-inline-link">購置住宅貸款統計資訊（另開新視窗）</a>{{ data.announcementDate ? `，${data.announcementDate} 發布` : '' }}。</p>
    <SharedOpenDataSource v-else-if="data" source="財團法人金融聯合徵信中心（政府資料開放平臺登記機關：金融監督管理委員會銀行局，2026）金融聯合徵信中心房貸借款人各年齡層下的新增授信金額及利率統計表，金融聯合徵信中心房貸擔保品所在地區別下的新增授信金額及利率統計表" />
  </div>
</template>

<style scoped>
.loan-rate__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 16px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

/* 320 寬的手機，「100～120 萬元」不折就會把表格撐出螢幕 */
.loan-rate__name {
  white-space: normal;
}

/* 跟旁邊的 LoanNumberField 同一個樣子：名稱在上、框在下 */
.loan-rate__select {
  display: grid;
  gap: 4px;
  align-content: end;
  min-width: 0;
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);

  .app-select {
    width: 100%;
    font-size: 1rem;
    font-weight: 600;
    text-overflow: ellipsis;
  }
}
</style>
