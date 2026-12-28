<script setup lang="ts">
import type { BorrowerStatistics, CreditCardRates } from '~/utils/loan-averages'
import type { LoanKind } from '~/utils/my-loans'

// 安盈選貸的首頁（2026-12-26，使用者：「安盈總經 安盈選貸 都會放在子網域」；草稿 https://claude.ai/artifact/8G2TimWiM4oJBrkAYvdphZ）：
// 把自己的貸款一筆一筆填進來，最上面那一條寫一個月付多少利息。只做試算，不介紹貸款、不寫哪一家銀行好；填的數字只在這個瀏覽器（useMyLoans）
definePageMeta({ layout: 'landing' })

const { loans, figures, pending, untouched, add, remove, clear } = useMyLoans()
const sum = (key: 'interest' | 'balance' | 'minimum') => figures.value.reduce((total, loan) => total + (loan[key] ?? 0), 0)
const yuan = (value: number | null) => (value === null ? '－' : `${groupThousands(Math.round(value))} 元`)

const listRef = ref<HTMLElement>()
async function addLoan(kind: LoanKind) {
  add(kind)
  await nextTick()
  listRef.value?.querySelector<HTMLElement>('li:last-child input')?.focus()
}

// 跟別人比（2026-12-28）：聯合徵信中心的統計，自己的那一列由瀏覽器補上，不傳出去
const [{ data: borrowers, error: borrowersError, refresh: refreshBorrowers }, { data: cardRates, error: cardError, refresh: refreshCards }] = await Promise.all([
  useFetch<BorrowerStatistics>('/api/cached/loans/borrower-statistics', { key: 'loan-borrower-statistics' }),
  useFetch<CreditCardRates>('/api/cached/loans/credit-card-rates', { key: 'loan-credit-card-rates' })
])
watchLoadFailure('loan-borrower-statistics', () => borrowersError.value, refreshBorrowers)
watchLoadFailure('loan-credit-card-rates', () => cardError.value, refreshCards)

const mineName = computed(() => (untouched.value ? '例子' : '你的'))
const comparisons = computed(() => {
  if (!borrowers.value) return []
  const rates = rateTable(borrowers.value)
  const amounts = amountTable(borrowers.value)
  return [
    { id: 'rate', title: '同年齡的人，利率多少？', answer: rateAnswer(rates), label: `平均年利率（%），${rates.months}`, head: '年齡', table: rates, key: 'ratePct' as const, text: (value: number) => value.toFixed(2) },
    { id: 'amount', title: '有貸款的人還欠多少？', answer: amountAnswer(amounts), label: `每個人還欠多少（萬元），${amounts.months}`, head: '還欠多少', table: amounts, key: 'balance' as const, text: (value: number) => groupThousands(Math.round(value)) }
  ].filter(item => item.answer).map(({ table, key, text, ...item }) => ({
    ...item,
    columns: table.columns,
    mine: table.columns.map(({ kind }) => mineOf(loans.value, kind)[key]).map(value => (value === null ? '－' : text(value))),
    rows: table.rows.map(row => ({ name: row.name, cells: row.cells.map(value => (value === null ? '－' : text(value))) }))
  }))
})
const cardBands = computed(() => {
  const entries = cardRates.value?.entries ?? []
  const most = Math.max(...entries.map(entry => entry.sharePct))
  const rate = pending.value ? null : mineOf(loans.value, 'card').ratePct
  return entries.map(entry => ({ name: cardBandName(entry), share: entry.sharePct, width: entry.sharePct / most * 100, mine: rate !== null && inCardBand(entry, rate) }))
})
const SOURCE = '財團法人金融聯合徵信中心（政府資料開放平臺登記機關：金融監督管理委員會銀行局，2026）金融聯合徵信中心房貸、信貸、車貸借款人各年齡層下的授信金額及利率統計表，個人房屋、信用、汽車貸款狀況統計趨勢資料(已去識別化)，個人學生貸款狀況統計趨勢資料，不同利率區隔下信用卡適用利率分布統計表'

const TITLE = '房貸、信貸、車貸試算：每月利息與還款'
useHubPageSeo({
  title: TITLE,
  description: '把房貸、信貸、車貸、學貸與信用卡欠款填在一起，算出一個月付多少利息、每個月至少要還多少，再看先還哪一筆利息最少。不用登入，數字只留在你的瀏覽器裡。',
  path: '/loan',
  breadcrumbs: []
})
</script>

<template>
  <div class="landing-page">
    <section class="landing-band loan-home__band" aria-labelledby="loan-home-title">
      <div>
        <h1 id="loan-home-title" class="landing-band__title">你的貸款，<wbr>一個月付多少利息？</h1>
        <p class="landing-band__lead">把每一筆填進來，就算出這個月的利息、每個月要還多少，還有先還哪一筆。</p>
        <p class="landing-band__source">不用登入，數字只記在這台裝置裡。</p>
      </div>
      <dl class="loan-home__total" :class="{ 'loan-home__total--pending': pending }">
        <div class="loan-home__interest"><dt>這個月的利息</dt><dd>{{ groupThousands(Math.round(sum('interest'))) }}<small> 元</small></dd></div>
        <div><dt>每個月至少要還</dt><dd>{{ yuan(Math.ceil(sum('minimum'))) }}</dd></div>
        <div><dt>一共還欠</dt><dd>{{ formatMoney(sum('balance')) }}</dd></div>
      </dl>
    </section>

    <section class="landing-page__section" aria-labelledby="loan-home-loans">
      <h2 id="loan-home-loans" class="landing-page__section-title">你有哪些貸款？</h2>
      <div class="loan-home__intro">
        <p>{{ untouched ? '先放了三筆例子，改成你的就好。' : '改了就會重新算，下次打開還在。' }}</p>
        <el-button v-if="loans.length" link :disabled="pending" @click="clear">全部清掉</el-button>
      </div>

      <ul v-if="loans.length" ref="listRef" class="loan-home__loans">
        <li v-for="(loan, index) in loans" :key="loan.id" class="app-card" :class="{ 'app-skeleton app-skeleton--cover': pending }">
          <div class="loan-home__head">
            <h3>{{ LOAN_KINDS[loan.kind].name }}</h3>
            <el-button link :aria-label="`拿掉這筆${LOAN_KINDS[loan.kind].name}`" @click="remove(loan)">拿掉</el-button>
          </div>
          <div class="loan-home__fields">
            <LoanNumberField v-model="loan.balance" label="還欠幾萬" :placeholder="`例如 ${LOAN_KINDS[loan.kind].balance}`" />
            <LoanNumberField v-model="loan.ratePct" label="利率（%）" :placeholder="`例如 ${LOAN_KINDS[loan.kind].ratePct}`" :max="100" />
            <LoanNumberField v-if="loan.kind !== 'card'" v-model="loan.years" label="還剩幾年" :placeholder="`例如 ${LOAN_KINDS[loan.kind].years}`" :max="40" />
          </div>
          <dl class="loan-home__figures">
            <div><dt>這個月的利息</dt><dd>{{ yuan(figures[index]!.interest) }}</dd></div>
            <div><dt>{{ loan.kind === 'card' ? '至少要還（估）' : '每個月要還' }}</dt><dd>{{ yuan(figures[index]!.minimum) }}</dd></div>
          </dl>
        </li>
      </ul>
      <SharedEmptyState v-else class="app-card" description="還沒有貸款，從下面加一筆。" />

      <div class="loan-home__add" role="group" aria-label="再加一筆">
        <el-button v-for="(kind, key) in LOAN_KINDS" :key="key" :disabled="pending" @click="addLoan(key)">＋ {{ kind.name }}</el-button>
      </div>
    </section>

    <section v-for="item in comparisons" :key="item.id" class="landing-page__section" :aria-labelledby="`loan-home-${item.id}`">
      <h2 :id="`loan-home-${item.id}`" class="landing-page__section-title">{{ item.title }}</h2>
      <p class="hub-answer">{{ item.answer }}</p>
      <SharedTable :label="item.label" caption-visible>
        <thead>
          <tr>
            <th scope="col">{{ item.head }}</th>
            <th v-for="column in item.columns" :key="column.kind" scope="col" class="seo-table__num">{{ column.name }}</th>
          </tr>
        </thead>
        <tbody>
          <tr class="seo-table__result">
            <th scope="row">{{ mineName }}</th>
            <td v-for="(cell, index) in item.mine" :key="index" class="seo-table__num"><span :class="{ 'app-skeleton app-skeleton--inline app-skeleton--flow': pending }">{{ cell }}</span></td>
          </tr>
          <tr v-for="row in item.rows" :key="row.name">
            <th scope="row" class="loan-home__row">{{ row.name }}</th>
            <td v-for="(cell, index) in row.cells" :key="index" class="seo-table__num">{{ cell }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </section>

    <!-- 說明與出處是上面兩張表與信用卡這張共用的：信用卡那支讀不到時也要寫 -->
    <section v-if="comparisons.length || cardRates?.entries.length" class="landing-page__section" :aria-labelledby="cardRates?.entries.length ? 'loan-home-card' : undefined">
      <h2 v-if="cardRates?.entries.length" id="loan-home-card" class="landing-page__section-title">信用卡利率在哪一級？</h2>
      <p v-if="cardRates?.entries.length" class="hub-answer">{{ cardAnswer(cardRates) }}</p>
      <SharedTable v-if="cardRates?.entries.length" label="信用卡年利率各級的占比">
        <thead>
          <tr>
            <th scope="col">年利率</th>
            <th scope="col" class="seo-table__num">占比（%）</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="band in cardBands" :key="band.name" :class="{ 'seo-table__result': band.mine }">
            <th scope="row" class="loan-home__band-name">{{ band.name }}<template v-if="band.mine">（{{ mineName }}）</template></th>
            <td><div class="loan-home__share"><span class="loan-home__track" aria-hidden="true"><span class="app-data-mark" :style="{ width: `${band.width}%` }" /></span><span class="loan-home__percent">{{ band.share.toFixed(2) }}</span></div></td>
          </tr>
        </tbody>
      </SharedTable>
      <p class="hub-answer">以上是聯合徵信中心的統計，每季更新，不含逾期、催收與呆帳。平均利率算的是還沒還完的貸款；同一種貸款有好幾筆的人，欠款加起來算一個人。信用卡各級的占比，來源沒有說是照卡數還是金額算。</p>
      <SharedOpenDataSource :source="SOURCE" />
    </section>

    <section class="landing-page__section" aria-labelledby="loan-home-more">
      <h2 id="loan-home-more" class="landing-page__section-title">接著可以看</h2>
      <ul class="landing-more">
        <li v-for="item in LOAN_NAV_ITEMS.slice(1)" :key="item.to"><NuxtLink :to="item.to"><b>{{ item.label }}</b><span>{{ item.description }}</span></NuxtLink></li>
        <li><NuxtLink to="/macro/policy-rate"><b>安盈總經</b><span>中央銀行的利率這幾年怎麼變</span></NuxtLink></li>
      </ul>
      <p class="hub-answer">每個月要還的錢用本息平均攤還估，實際照你跟銀行的約定。信用卡各家的最低應繳不一樣，這裡用欠款的 5%、至少 1,000 元估，請以帳單為準。</p>
    </section>
  </div>
</template>

<style src="~/assets/css/landing.css"></style>

<style scoped>
/* 三個數字各一行，跟文字並排要 300px */
.loan-home__band {
  @container (min-width: 964px) {
    grid-template-columns: minmax(0, 1fr) 300px;
    align-items: center;
  }
}

.loan-home__total {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 28px 0 0;
  font-variant-numeric: tabular-nums;

  @media (min-width: 768px) {
    margin-top: 40px;
  }

  @container (min-width: 964px) {
    grid-template-columns: minmax(0, 1fr);
    margin-top: 0;
  }

  dt {
    font-size: 0.9375rem;
  }

  dd {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 600;
    color: var(--app-band-title);
  }

  .loan-home__interest {
    grid-column: 1 / -1;
  }

  .loan-home__interest dd {
    font-size: 2.75rem;
    line-height: 1.2;
    letter-spacing: 0;
    color: var(--app-band-accent);
  }

  small {
    font-size: 1.125rem;
  }
}

.loan-home__total--pending dd {
  visibility: hidden;
}

.loan-home__intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: var(--app-control-height);
  margin-top: -16px;

  p {
    margin: 0;
  }
}

.loan-home__loans {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 16px;

  /* 一張卡片的三個欄位要 300px，兩欄加間距 */
  @container (min-width: 700px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .app-card {
    padding: 12px 16px 16px;
  }
}

.loan-home__head {
  display: flex;
  align-items: center;
  justify-content: space-between;

  h3 {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
  }
}

/* 信用卡只有兩格，寬度照樣是三分之一：每張卡片的欄位才上下對齊 */
.loan-home__fields {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 4px;
}

.loan-home__figures {
  display: grid;
  gap: 4px;
  margin: 16px 0 0;

  div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }

  dd {
    margin: 0;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
}

/* 「四分之三的人不到」在手機上折成兩行，四種貸款才放得下 */
.loan-home__row {
  white-space: normal;
}

/* 寬度照「12%～14%（你的）」留好：讀到讀者的利率、補上字時，旁邊的長條不動 */
.loan-home__band-name {
  width: 10em;
}

/* 長條照最多的那一級撐滿，數字靠右對齊 */
.loan-home__share {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 3em;
  align-items: center;
  gap: 8px;
}

.loan-home__track > span {
  display: block;
  height: 10px;
  border-radius: 2px;
  background: var(--el-color-primary);
}

.loan-home__percent {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.loan-home__add {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  .el-button {
    margin: 0;
  }
}
</style>
