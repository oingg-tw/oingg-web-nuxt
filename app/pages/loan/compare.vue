<script setup lang="ts">
import type { LoanInput, MyLoan, OfferFigures } from '~/utils/my-loans'

// 安盈選貸：兩個方案比一比（2026-12-26）。利率、優惠期與一次收的費用合成總費用年百分率與總共付的錢。方案的數字讀者自己填，不列任何銀行
const { mine, loans, pending } = useMyLoans()
const offer = computed(() => mine.value.offer)
const NAMES = ['甲', '乙'] as const

const amount = computed(() => amountOf(offer.value.amount) * 10000)
const results = computed(() => (amount.value && amountOf(offer.value.years) && offer.value.plans.every(plan => plan.ratePct !== '') ? offer.value.plans.map(plan => offerFigures(plan, amount.value, offer.value.years)) : null))
const yuan = (value: number) => `${groupThousands(Math.round(value))} 元`

const answer = computed(() => {
  if (!results.value) return '先填要借多少、分幾年還，還有兩個方案的利率。'
  const [first, second] = results.value as [OfferFigures, OfferFigures]
  const gap = Math.round(second.total - first.total)
  if (!gap) return '兩個方案總共付的錢一樣。'
  const less = gap > 0 ? 0 : 1
  return `${NAMES[less]}總共少付 ${formatMoney(Math.abs(gap))}，總費用年百分率 ${results.value[less]!.apr.toFixed(2)}%，${NAMES[1 - less]}是 ${results.value[1 - less]!.apr.toFixed(2)}%。`
})

// 有優惠期的方案才有「優惠結束後」，兩個都沒有就不列那一列
const rows = computed(() => {
  if (!results.value) return []
  const hasIntro = results.value.some(result => result.introMonths)
  return [
    { name: '總費用年百分率', cells: results.value.map(result => `${result.apr.toFixed(2)}%`) },
    { name: '每月付', cells: results.value.map(result => yuan(result.first)) },
    ...(hasIntro ? [{ name: '優惠結束後每月付', cells: results.value.map(result => (result.introMonths ? yuan(result.later) : '－')) }] : []),
    { name: '全部付完，含費用', cells: results.value.map(result => yuan(result.total)), total: true }
  ]
})

// 信用卡不是分期貸款，不能帶進來比
const fillable = computed(() => loans.value.filter(loan => loan.kind !== 'card' && amountOf(loan.balance)))
function fill(loan: MyLoan) {
  const same = { ratePct: loan.ratePct, fee: '' as LoanInput, introMonths: '' as const, introRatePct: '' as const }
  mine.value.offer = { amount: loan.balance, years: loan.years, plans: [{ ...same }, { ...same }] }
}

const breadcrumbs = [{ label: '首頁', to: '/loan' }, { label: '兩個方案比一比', to: '/loan/compare' }]
useHubPageSeo({
  title: '兩個貸款方案，哪個總共付得少？',
  description: '一個首月利率很低、一個手續費少，怎麼比？填上利率、優惠期和一次收的費用，算出兩個貸款方案的總費用年百分率、每個月付多少，還有全部付完差多少錢。',
  path: '/loan/compare',
  breadcrumbs
})
</script>

<template>
  <div class="app-page app-page--compact">
    <h1 class="app-page__title">兩個方案，哪個總共付得少？</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <LoanNav />

    <section class="stock-page-section" aria-labelledby="loan-compare-heading">
      <h2 id="loan-compare-heading" class="stock-page-section__title">銀行給你的條件是什麼？</h2>
      <div class="app-card loan-compare__card">
        <div class="loan-compare__fields">
          <LoanNumberField v-model="offer.amount" label="借多少（萬元）" placeholder="例如 30" />
          <LoanNumberField v-model="offer.years" label="分幾年還" placeholder="例如 5" :max="40" />
        </div>
        <div v-if="fillable.length" class="loan-compare__fill" role="group" aria-label="帶入我的貸款">
          <el-button v-for="loan in fillable" :key="loan.id" :disabled="pending" @click="fill(loan)">帶入我的{{ LOAN_KINDS[loan.kind].name }}</el-button>
        </div>
      </div>
      <div class="loan-compare__plans">
        <fieldset v-for="(plan, index) in offer.plans" :key="index" class="app-card loan-compare__card">
          <legend class="visually-hidden">方案{{ NAMES[index] }}</legend>
          <h3 aria-hidden="true">方案{{ NAMES[index] }}</h3>
          <div class="loan-compare__fields">
            <LoanNumberField v-model="plan.ratePct" label="利率（%）" placeholder="例如 6.5" :max="100" />
            <LoanNumberField v-model="plan.fee" label="一次收的費用（元）" placeholder="沒有就空著" />
            <LoanNumberField v-model="plan.introMonths" label="前幾個月有優惠" placeholder="沒有就空著" />
            <LoanNumberField v-model="plan.introRatePct" label="優惠利率（%）" placeholder="沒有就空著" :max="100" />
          </div>
        </fieldset>
      </div>
    </section>

    <section class="stock-page-section" aria-labelledby="loan-compare-result-heading">
      <h2 id="loan-compare-result-heading" class="stock-page-section__title">全部付完差多少？</h2>
      <p class="hub-answer">{{ answer }}</p>
      <SharedTable v-if="rows.length" label="兩個方案的比較" caption="兩個方案的比較：總費用年百分率、每個月付多少、全部付完多少">
        <thead>
          <tr>
            <th scope="col">項目</th>
            <th v-for="name in NAMES" :key="name" scope="col" class="seo-table__num">方案{{ name }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.name" :class="{ 'seo-table__result': row.total }">
            <th scope="row" class="seo-table__text">{{ row.name }}</th>
            <td v-for="(cell, index) in row.cells" :key="index" class="seo-table__num">{{ cell }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </section>

    <section class="stock-page-section" aria-labelledby="loan-compare-guide-heading">
      <h2 id="loan-compare-guide-heading" class="stock-page-section__title">總費用年百分率是什麼？</h2>
      <p class="hub-answer">把利息和開辦費、帳管費這些一次收的錢合在一起，換算成一年的利率。銀行的貸款廣告也要寫這個數字，算法跟這裡一樣，所以可以直接拿來比。</p>
      <p class="hub-answer">這裡用本息平均攤還算，優惠期結束後照剩下的本金重算。換銀行時，原本那家的<NuxtLink to="/loan/prepayment-penalty" class="hub-inline-link">提前還款違約金</NuxtLink>、新銀行的設定費和代書費，都加進「一次收的費用」。</p>
    </section>
  </div>
</template>

<style scoped>
.loan-compare__card {
  min-width: 0;
  margin: 0;
  padding: 16px;

  h3 {
    margin: 0 0 8px;
    font-size: 1rem;
    font-weight: 700;
  }
}

.loan-compare__fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  max-width: 30rem;
}

.loan-compare__fill {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;

  .el-button {
    margin: 0;
  }
}

.loan-compare__plans {
  display: grid;
  gap: 16px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
