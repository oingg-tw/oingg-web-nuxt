<script setup lang="ts">
import type { PrepaymentPenalties } from '~/utils/loan-penalties'

// 安盈選貸：各銀行提前還款違約金（2026-12-28，子網站設計文件）。一種方案一列、照來源的順序不排名；比率是逐家讀原文整理的，所以原文整份放在下面
const { data, error, refresh } = await useFetch<PrepaymentPenalties>('/api/cached/loans/prepayment-penalties', { key: 'loan-prepayment-penalties' })
watchLoadFailure('loan-prepayment-penalties', () => error.value, refresh)

const years = computed(() => (data.value ? penaltyYears(data.value) : 0))
// 選一家：表只留它的幾列，底下接三種貸款的條款原文
const bankName = ref('')
const bank = computed(() => data.value?.entries.find(entry => entry.bankName === bankName.value))
const rows = computed(() => (data.value ? penaltyRows(data.value) : []).filter(row => !bank.value || row.bank === bank.value.bankName))
const answer = computed(() => penaltyAnswer(data.value))
const terms = computed(() => (bank.value ? [
  { name: '房貸', text: bank.value.mortgageTerms },
  { name: '信貸', text: bank.value.personalLoanTerms },
  { name: '車貸', text: bank.value.autoLoanTerms }
] : []))

const breadcrumbs = [{ label: '首頁', to: '/loan' }, { label: '提前還款違約金', to: '/loan/prepayment-penalty' }]
useHubPageSeo({
  title: '各銀行提前還款違約金：房貸、信貸、車貸',
  description: () => clampDescription(`${answer.value}每家銀行第一年到第三年各收多少、還一部分收不收、照哪個金額算，房貸、信貸、車貸的條款原文也列在一起。`),
  path: '/loan/prepayment-penalty',
  breadcrumbs
})
</script>

<template>
  <div class="app-page app-page--compact">
    <h1 class="app-page__title">提前還清，要付多少違約金？</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <LoanNav />

    <section v-if="data?.entries.length" class="stock-page-section" aria-labelledby="loan-penalty-heading">
      <h2 id="loan-penalty-heading" class="stock-page-section__title">房貸提前還，每家銀行收幾 %？</h2>
      <p class="hub-answer">{{ answer }}</p>
      <SharedTable label="各銀行房貸提前還款違約金" caption="各銀行房貸提前還款違約金的比率，撥款後第幾年還">
        <template #header>
          <label class="loan-penalty__bank">
            <span>選一家銀行，看它的信貸、車貸和條款原文</span>
            <select v-model="bankName" class="app-select">
              <option value="">全部 {{ data.entries.length }} 家</option>
              <option v-for="entry in data.entries" :key="entry.bankName" :value="entry.bankName">{{ entry.bankName }}</option>
            </select>
          </label>
        </template>
        <thead>
          <tr>
            <th scope="col">銀行</th>
            <th v-for="year in years" :key="year" scope="col" class="seo-table__num">第&nbsp;{{ year }}&nbsp;年</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in rows" :key="`${row.bank}${row.plan}${row.note}`">
            <tr>
              <th scope="row" class="loan-penalty__name">{{ row.bank }}</th>
              <td v-for="(cell, year) in row.years" :key="year" class="seo-table__num">{{ cell }}</td>
            </tr>
            <tr class="seo-table__remark">
              <td :colspan="1 + years"><span class="seo-table__remark-text"><template v-if="row.plan">{{ row.plan }}：</template>{{ row.note }}</span></td>
            </tr>
          </template>
        </tbody>
      </SharedTable>
    </section>

    <!-- 404 是沒有資料；其他讀不到的交給載入失敗提示，不說沒有 -->
    <p v-else-if="!error || error.statusCode === 404" class="hub-answer">目前沒有各家銀行的違約金資料。</p>

    <section v-if="bank" class="stock-page-section" aria-labelledby="loan-penalty-terms-heading">
      <h2 id="loan-penalty-terms-heading" class="stock-page-section__title">{{ bank.bankName }}的條款原文</h2>
      <dl class="app-card loan-penalty__terms">
        <template v-for="item in terms" :key="item.name">
          <dt>{{ item.name }}</dt>
          <dd>{{ item.text ?? '來源沒有資料，不代表免收' }}</dd>
        </template>
      </dl>
    </section>

    <section class="stock-page-section" aria-labelledby="loan-penalty-guide-heading">
      <h2 id="loan-penalty-guide-heading" class="stock-page-section__title">違約金怎麼算？</h2>
      <p class="hub-answer">比率乘上本金。例如第一年提前還 300 萬元，比率 1%，違約金就是 3 萬元。約定的期間過了，再提前還就不收。</p>
      <p class="hub-answer">塗銷抵押是房貸還完以後，到地政事務所取消銀行對房子的抵押登記，賣房子或換銀行通常會走到這一步。寫「還清並塗銷抵押才收」的銀行，只多還一部分不用付；照「塗銷前三個月還的本金」算的，更早以前多還的不算進去。</p>
      <p class="hub-answer">打算換銀行的話，把這筆違約金加進<NuxtLink to="/loan/compare" class="hub-inline-link">兩個方案比一比</NuxtLink>的「一次收的費用」，再看哪一家總共付得少。</p>
    </section>

    <SharedOpenDataSource :source="`金融監督管理委員會銀行局（${data?.asOf?.slice(0, 4) ?? '2025'}）銀行辦理各項消費性貸款提前清償違約金收費標準`">房貸的比率由本站照原文整理。</SharedOpenDataSource>
  </div>
</template>

<style scoped>
.loan-penalty__bank {
  display: grid;
  gap: 4px;
  max-width: 24rem;
  color: var(--el-text-color-regular);
}

/* 三年的比率在 360 寬的手機上不用左右捲：銀行名稱六個字一行，臺灣中小企業銀行折成兩行 */
.loan-penalty__name {
  min-width: calc(6em + 28px);
  white-space: normal;
}

.loan-penalty__terms {
  margin: 0;
  padding: 16px;

  dt {
    font-weight: 600;
  }

  dd {
    margin: 4px 0 16px;
    line-height: 1.7;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  dd:last-child {
    margin-bottom: 0;
  }
}
</style>
