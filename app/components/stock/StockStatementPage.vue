<script setup lang="ts">
import type { StatementType } from '#shared/types/financial-statement'
// 三張「最新一期的單一報表」頁（/balance-sheet、/income-statement、/cash-flow-statement，2026-09-20 使用者要求各自一頁）共用的
// 頁面本體；三個路由檔只剩 <StockStatementPage statement="…" />（同 [slug].vue 的分派先例，網址與 sitemap 不變）。資料與格式
// 來自 useStockStatements（財務報表總覽頁也用它；期別選擇器與資料摘要只留在那一頁，這裡不重複）。
const props = defineProps<{ statement: StatementType }>()

const PAGES: Record<StatementType, { topic: string; titleKeywords: string; pathSuffix: string; quarterNote?: string; unitNote: string }> = {
  balanceSheet: { topic: '資產負債表', titleKeywords: '資產負債表：資產、負債與權益', pathSuffix: '/balance-sheet', unitNote: '單位為新台幣千元；沒有申報的科目寫「－」。' },
  incomeStatement: { topic: '損益表', titleKeywords: '損益表：營收與淨利', pathSuffix: '/income-statement', quarterNote: '數字是單季的，第 4 季由全年減去前三季得出。', unitNote: '單位為新台幣千元，每股盈餘（EPS）為元；沒有申報的科目寫「－」。' },
  cashFlowStatement: { topic: '現金流量表', titleKeywords: '現金流量表：營業、投資與籌資現金流', pathSuffix: '/cash-flow-statement', quarterNote: '數字是單季的：公司申報的現金流量表是年初累計，單季由前後兩期相減得出。', unitNote: '單位為新台幣千元；沒有申報的科目寫「－」。' }
}
// 每個路由檔是自己的頁面元件，換頁就重掛，所以這些不用是響應式的
const page = PAGES[props.statement]
const others = (Object.keys(PAGES) as StatementType[]).filter(key => key !== props.statement).map(key => PAGES[key])
const sectionId = `stock${page.pathSuffix.replace('/', '-')}`

const route = useRoute()
const code = computed(() => String(route.params.code))

const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)
// 型錄與報表同時抓（2026-10-26，冷啟動）：互不相依，原本一個等一個是兩波上游呼叫；型錄仍在頂層 await 完（shared-key race）
const [, { period, statementOf, isCumulative, labelsOf, statementQuestions, statementAnswers, readFailed, pending }] = await Promise.all([
  useFilterSchema(),
  useStockStatements(code, stockShortName, { lazy: true })
])
const definition = STATEMENT_DEFINITIONS.find(item => item.key === props.statement)!

// 問句已經帶公司名與期別，接上答句才穩定超過 50 個字的描述下限（只申報一兩個科目的公司，單靠名稱＋答句量過會不足）
const description = computed(() => {
  const answer = statementAnswers.value[props.statement]
  return answer ? clampDescription(`${statementQuestions.value[props.statement]}${answer}`) : null
})

const sectorCode = computed(() => profile.value?.sectorCode ?? null)
const { breadcrumbs } = useStockPageSeo({ code, shortName: stockShortName, topic: page.topic, titleKeywords: page.titleKeywords, pathSuffix: page.pathSuffix, stock, summary, description, sectorCode })
</script>

<template>
  <StockPageShell
    class="app-page stock-statement-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="page.topic"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: ['公開資訊觀測站（MOPS）公司申報資料'] }"
  >
    <StockQuestionSection v-if="period" :id="sectionId" :question="statementQuestions[statement]" :answer="statementAnswers[statement]">
      <StockFinancialStatementTable
        :title="`${stockShortName} ${code} 的${definition.label}`"
        :statement-type="statement"
        :current="statementOf(statement).current"
        :prior="statementOf(statement).prior"
        :current-label="labelsOf(statement).current"
        :prior-label="labelsOf(statement).prior"
      />
    </StockQuestionSection>
    <StockQuestionSection
      v-else-if="pending"
      :id="sectionId"
      :question="statementQuestions[statement]"
      :answer-skeleton="`營業收入 0.000兆元（年增 00.00%）、稅後淨利 0,000億元（年增 00.00%）、基本每股盈餘 00.00 元（年增 00.00%）。`"
    >
      <div class="app-skeleton app-skeleton--chart" aria-hidden="true" />
    </StockQuestionSection>
    <StockQuestionSection v-else-if="!readFailed" :id="sectionId" :question="`${stockShortName}的${page.topic}在哪裡？`">
      <p class="stock-answer">目前沒有這檔股票的財務報表申報資料。</p>
    </StockQuestionSection>

    <StockQuestionSection :id="`${sectionId}-more`" question="想看其他季度或其他報表？">
      <ul class="stock-statement-page__link-list">
        <li><NuxtLink :to="`/stock/${code}/financial-statements`">用年度與季別選擇器切換到其他季度</NuxtLink></li>
        <li v-for="other in others" :key="other.pathSuffix"><NuxtLink :to="`/stock/${code}${other.pathSuffix}`">看 {{ stockShortName }} {{ code }} 最新一期的{{ other.topic }}</NuxtLink></li>
      </ul>
    </StockQuestionSection>

    <StockQuestionSection :id="`${sectionId}-source`" question="這份報表的資料多久更新一次？" :answer="`${page.topic}整理自公開資訊觀測站（MOPS）的公司申報資料，公司每季申報後更新，非本站自行編製。`">
      <p class="stock-answer">{{ isCumulative(statement) ? '這家公司只申報半年報與年報，數字是從年初累計到期末的，不是單季。' : page.quarterNote }}{{ page.unitNote }}</p>
    </StockQuestionSection>
  </StockPageShell>
</template>

<style scoped>
.stock-statement-page__link-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stock-statement-page__link-list a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--el-color-primary-dark-2);
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
