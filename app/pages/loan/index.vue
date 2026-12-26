<script setup lang="ts">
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

const TITLE = '房貸、信貸、車貸試算：每月利息與還款'
useHubPageSeo({
  title: TITLE,
  description: '把房貸、信貸、車貸、學貸與信用卡欠款填在一起，算出一個月付多少利息、每個月至少要還多少，再看先還哪一筆利息最少。不用登入，數字只留在你的瀏覽器裡。',
  path: '/loan',
  breadcrumbs: [{ label: '首頁', to: '/loan' }]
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

.loan-home__add {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  .el-button {
    margin: 0;
  }
}
</style>
