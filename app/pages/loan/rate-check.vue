<script setup lang="ts">
import type { MortgageRates, RateAnswers, RateFactor } from '~/utils/loan-rates'
import type { LoanInput } from '~/utils/my-loans'

// 安盈選貸：評估房貸利率（2026-12-30，使用者：「要輸入各種屋況人況區域，用來評估貸款利率」）。填的條件只留在這一頁，不存也不送出去。
// 現在只有縣市和年齡（開放資料）。屋齡、房屋類型、鄉鎮、年收入、學歷只有聯徵中心官網有，那裡寫「不得做為商業使用」：等使用者直接答應政府資料後台收，
// 端點多給，這裡就多出那幾格。使用者同一天說「不得商用的部分就開放免費用 選貸網的其他地方再收費就好」，所以這一頁不用登入、不分方案，
// 這支端點也不給收費功能讀；到時候下面的資料來源、房貸的範圍也要跟著換
const { data, error, refresh } = await useFetch<MortgageRates>('/api/cached/loans/new-mortgage-rates', { key: 'loan-new-mortgage-rates' })
watchLoadFailure('loan-new-mortgage-rates', () => error.value, refresh)

const answers = reactive<RateAnswers>({})
const amount = ref<LoanInput>('')
const years = ref<LoanInput>('')
watch(() => answers.county, () => { answers.township = '' })

const factors = computed(() => RATE_FACTORS.filter(({ factor }) => data.value && groupsOf(data.value, factor).length))
const optionsOf = ({ factor }: RateFactor) => groupsOf(data.value!, factor).filter(group => factor !== 'township' || group.countyCode === answers.county)

const rows = computed(() => (data.value ? rateRows(data.value, answers) : []))
const answer = computed(() => (data.value ? rateCheckAnswer(data.value, answers) : ''))
const overall = computed(() => data.value?.overall)
// 來源沒有核貸成數時，整欄不畫
const hasLoanToValue = computed(() => overall.value?.averageLoanToValuePct != null)

// 每個月還多少：填了條件用那幾組最低到最高的平均，還沒填用全部平均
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
  description: '填房子在哪個縣市、你的年齡和想借多少錢，看同一組的人新借房貸平均利率多少、比全部平均高還是低，再算出每個月大概要還多少。不用登入，填的內容不會送出去。',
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
        <p class="hub-answer">知道的再填就好。不用登入，填的內容只留在這一頁。</p>
        <div class="app-card loan-rate__fields">
          <template v-for="factor in factors" :key="factor.factor">
            <LoanNumberField v-if="'number' in factor" :model-value="(answers[factor.factor] as LoanInput) ?? ''" :label="`${factor.name}（${factor.unit}）`" :placeholder="`例如 ${factor.example}`" @update:model-value="answers[factor.factor] = $event" />
            <label v-else class="loan-rate__select">
              <span>{{ factor.name }}</span>
              <select :value="answers[factor.factor] ?? ''" class="app-select" :disabled="factor.factor === 'township' && !answers.county" @change="answers[factor.factor] = ($event.target as HTMLSelectElement).value">
                <option value="">{{ factor.factor === 'township' && !answers.county ? '先選縣市' : '不選' }}</option>
                <option v-for="group in optionsOf(factor)" :key="group.code" :value="group.code">{{ groupName(group, factor) }}</option>
              </select>
            </label>
          </template>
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
        <SharedTable label="各種條件的新借房貸平均利率" caption="各種條件的新借房貸平均利率，跟全部平均差多少">
          <thead>
            <tr>
              <th scope="col">條件</th>
              <th scope="col" class="seo-table__num">平均利率（%）</th>
              <th scope="col" class="seo-table__num">比全部平均</th>
              <th v-if="hasLoanToValue" scope="col" class="seo-table__num">核貸成數（%）</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.name">
              <th scope="row"><span class="seo-table__name">{{ row.group ?? row.name }}</span><span class="seo-table__sub">{{ row.group ? row.name : '還沒填' }}</span></th>
              <td class="seo-table__num">{{ row.rate }}</td>
              <td class="seo-table__num">{{ row.gap }}</td>
              <td v-if="hasLoanToValue" class="seo-table__num">{{ row.loanToValue }}</td>
            </tr>
            <tr class="seo-table__result">
              <th scope="row">全部新借房貸</th>
              <td class="seo-table__num">{{ overall?.averageRatePct?.toFixed(2) ?? '－' }}</td>
              <td class="seo-table__num">－</td>
              <td v-if="hasLoanToValue" class="seo-table__num">{{ overall!.averageLoanToValuePct!.toFixed(0) }}</td>
            </tr>
          </tbody>
        </SharedTable>
      </section>
    </template>

    <!-- 404 是沒有資料；其他讀不到的交給載入失敗提示，不說沒有 -->
    <p v-else-if="!error || error.statusCode === 404" class="hub-answer">目前沒有房貸利率的統計。</p>

    <section class="stock-page-section" aria-labelledby="loan-rate-guide-heading">
      <h2 id="loan-rate-guide-heading" class="stock-page-section__title">銀行給我的利率，會跟這裡一樣嗎？</h2>
      <p class="hub-answer">不一定。這裡是已經借到的人的平均，也包含修房子的貸款。而且一次只分一種條件：縣市那一列裡，什麼年齡的人都有。所以幾列不能加在一起算，只能看大概落在哪個範圍。</p>
      <p class="hub-answer">銀行核定利率時，還會看你的收入、信用紀錄、名下其他貸款，還有房子的屋齡和類型，實際利率以銀行核給你的為準。屋齡、房屋類型和收入的平均，可以到<a href="https://www.jcic.org.tw/main_ch/docDetail.aspx?uid=217&pid=27&docid=333" target="_blank" rel="noopener noreferrer" class="hub-inline-link">聯合徵信中心的購置住宅貸款統計資訊（另開新視窗）</a>查。</p>
      <p class="hub-answer">拿到兩家銀行的條件以後，可以用<NuxtLink to="/loan/compare" class="hub-inline-link">兩個方案比一比</NuxtLink>，把手續費也算進去再比。</p>
    </section>

    <SharedOpenDataSource v-if="data" source="財團法人金融聯合徵信中心（政府資料開放平臺登記機關：金融監督管理委員會銀行局，2026）金融聯合徵信中心房貸借款人各年齡層下的新增授信金額及利率統計表，金融聯合徵信中心房貸擔保品所在地區別下的新增授信金額及利率統計表" />
  </div>
</template>

<style scoped>
.loan-rate__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 16px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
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
