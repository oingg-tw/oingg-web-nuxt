<script setup lang="ts">
import type { LoanInput } from '~/utils/my-loans'

// 安盈選貸：好幾筆貸款，先還哪一筆（2026-12-26）。貸款從「我的貸款」帶過來，讀者只填每個月總共能還多少。只比利息與時間，不寫該不該借、該不該還
const { mine, loans, figures, pending } = useMyLoans()

// 還沒填完的算不了，不放進來，底下寫有幾筆
const owed = computed(() => figures.value.flatMap(({ minimum, ...loan }) => (minimum === null ? [] : [{ ...loan, minimum }])))
const unfilled = computed(() => figures.value.length - owed.value.length)
type OwedLoan = (typeof owed.value)[number]
const minimum = computed(() => Math.ceil(owed.value.reduce((sum, loan) => sum + loan.minimum, 0)))
// 還沒填過：最低金額加五千，進位到千元
const suggested = computed(() => Math.ceil((minimum.value + 5000) / 1000) * 1000)
const budget = computed({
  get: () => mine.value.budget ?? suggested.value,
  set: (value: LoanInput) => { mine.value.budget = value }
})
const amount = computed(() => amountOf(budget.value))
const enough = computed(() => amount.value >= minimum.value)

const highRateFirst = computed(() => [...owed.value].sort((a, b) => b.ratePct - a.ratePct || a.balance - b.balance))
const smallFirst = computed(() => [...owed.value].sort((a, b) => a.balance - b.balance || b.ratePct - a.ratePct))
const planOf = (rows: OwedLoan[]) => payoffPlan(owed.value, amount.value, rows.map(loan => loan.id))
const plans = computed(() => {
  if (!enough.value || owed.value.length < 2) return null
  const best = planOf(highRateFirst.value)
  return best && { best, small: planOf(smallFirst.value)!, least: payoffPlan(owed.value, 0, []) }
})
// 兩種順序一樣時只列一種
const sameOrder = computed(() => highRateFirst.value.every((loan, index) => loan.id === smallFirst.value[index]!.id))
const comparison = computed(() => {
  if (!plans.value) return []
  const { best, small, least } = plans.value
  return [
    { name: '每一筆只還最低', note: `每個月從 ${yuan(minimum.value)}開始，還清一筆就少付一筆`, plan: least, chosen: false },
    ...(sameOrder.value ? [] : [{ name: '先還金額最小的', note: `每個月固定 ${yuan(amount.value)}`, plan: small, chosen: false }]),
    { name: sameOrder.value ? '先還利率最高、金額也最小的' : '先還利率最高的', note: `每個月固定 ${yuan(amount.value)}`, plan: best, chosen: true }
  ]
})

const yuan = (value: number) => `${groupThousands(Math.round(value))} 元`
const answer = computed(() => {
  if (owed.value.length < 2) return '有兩筆以上的貸款，才需要決定先還哪一筆。'
  if (!enough.value) return `每個月至少要還 ${yuan(minimum.value)}，這個金額還不夠。`
  if (!plans.value) return '照這些數字一直還不完，請再看一次利率有沒有填錯。'
  const { best, least } = plans.value
  const first = `多出來的 ${yuan(amount.value - minimum.value)}先還${highRateFirst.value[0]!.name}`
  if (!least || amount.value === minimum.value) return `${first}，利息付得最少，${monthsText(best.months)}全部還完。`
  return `${first}，利息比每一筆只還最低少付 ${formatMoney(least.interest - best.interest)}，早 ${monthsText(least.months - best.months)}還完。`
})

const breadcrumbs = [{ label: '首頁', to: '/loan' }, { label: '先還哪一筆', to: '/loan/payoff-order' }]
useHubPageSeo({
  title: '好幾筆貸款，先還哪一筆？還款順序試算',
  description: '有房貸、信貸又有卡費，每個月多還的錢該放在哪一筆？填上每個月總共能還多少，比較先還利率最高的、先還金額最小的和只還最低，利息各付多少、多久還完。',
  path: '/loan/payoff-order',
  breadcrumbs
})
</script>

<template>
  <div class="app-page app-page--compact">
    <h1 class="app-page__title">好幾筆貸款，先還哪一筆？</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <LoanNav />

    <section class="stock-page-section" aria-labelledby="payoff-order-heading">
      <h2 id="payoff-order-heading" class="stock-page-section__title">每個月多還的錢，放在哪一筆？</h2>
      <p class="hub-answer" :class="{ 'payoff-order--pending': pending }">{{ answer }}</p>
      <div class="app-card payoff-order__budget">
        <LoanNumberField v-model="budget" label="每個月總共能還（元）" :placeholder="`例如 ${suggested}`" :step="500" :disabled="pending" />
        <p>至少要還 <strong :class="{ 'payoff-order--pending': pending }">{{ yuan(minimum) }}</strong></p>
      </div>
      <SharedTable v-if="plans" label="還款順序" caption="還款順序：先還利率最高的，每一筆多久還完" :class="{ 'app-skeleton app-skeleton--cover': pending }">
        <thead>
          <tr>
            <th scope="col">順序</th>
            <th scope="col" class="seo-table__num">利率</th>
            <th scope="col" class="seo-table__num">多久還完</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(loan, index) in highRateFirst" :key="loan.id">
            <th scope="row" class="seo-table__name">{{ index + 1 }}. {{ loan.name }}<small class="seo-table__sub">還欠 {{ formatMoney(loan.balance) }}</small></th>
            <td class="seo-table__num">{{ loan.ratePct.toFixed(2) }}%</td>
            <td class="seo-table__num">{{ monthsText(plans.best.clearedAt[loan.id]!) }}</td>
          </tr>
        </tbody>
      </SharedTable>
      <p v-if="!pending && (unfilled || !plans)" class="hub-answer">{{ unfilled ? `有 ${unfilled} 筆還沒填完，沒有算進來。` : '' }}在<NuxtLink to="/loan" class="hub-inline-link">我的貸款</NuxtLink>可以加一筆，或改每一筆的數字。</p>
    </section>

    <section v-if="plans" class="stock-page-section" aria-labelledby="payoff-compare-heading">
      <h2 id="payoff-compare-heading" class="stock-page-section__title">{{ sameOrder ? '兩種還法' : '三種還法' }}，利息差多少？</h2>
      <SharedTable label="還法比較" caption="還法比較：利息一共付多少、多久全部還完" :class="{ 'app-skeleton app-skeleton--cover': pending }">
        <thead>
          <tr>
            <th scope="col">還法</th>
            <th scope="col" class="seo-table__num">利息一共</th>
            <th scope="col" class="seo-table__num">多久還完</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in comparison" :key="row.name" :class="{ 'seo-table__result': row.chosen }">
            <th scope="row" class="seo-table__name seo-table__text">{{ row.name }}<small class="seo-table__sub">{{ row.note }}</small></th>
            <td class="seo-table__num">{{ row.plan ? formatMoney(row.plan.interest) : '還不完' }}</td>
            <td class="seo-table__num">{{ row.plan ? monthsText(row.plan.months) : '－' }}</td>
          </tr>
        </tbody>
      </SharedTable>
      <p v-if="!sameOrder" class="hub-answer">先還金額最小的，會比較快少掉一筆，利息多付 {{ formatMoney(plans.small.interest - plans.best.interest) }}。</p>
    </section>

    <section class="stock-page-section" aria-labelledby="payoff-notes-heading">
      <h2 id="payoff-notes-heading" class="stock-page-section__title">這些數字怎麼算的？</h2>
      <p class="hub-answer">每個月固定還同一個金額：每一筆先還最低，剩下的全部加在排第一的那一筆，還清了就移到下一筆。房貸、信貸、車貸和學貸的最低，是照剩下的年數本息平均攤還；信用卡用現在欠款的 5%、至少 1,000 元估，請以帳單為準。假設利率以後不變，也不再刷卡。</p>
      <p class="hub-answer">房貸和信貸提前還，有的銀行會收違約金，要看契約怎麼寫。</p>
      <p class="hub-answer">連最低的錢都繳不出來時，可以直接打電話跟往來的銀行談。金管會 2026 年 8 月重申，<a href="https://ec.ltn.com.tw/article/breakingnews/5546587" target="_blank" rel="noopener noreferrer" class="hub-inline-link">銀行不收代辦轉來的案件（新聞，另開新視窗）</a>。</p>
    </section>
  </div>
</template>

<style scoped>
.payoff-order--pending {
  visibility: hidden;
}

.payoff-order__budget {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 8px 24px;
  padding: 16px;

  .loan-number-field {
    width: 12rem;
  }

  p {
    display: flex;
    align-items: center;
    gap: 0.25em;
    min-height: var(--app-control-height);
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
}
</style>
