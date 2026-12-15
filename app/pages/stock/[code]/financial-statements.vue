<script setup lang="ts">
import type { StatementPeriod, StatementType } from '#shared/types/financial-statement'
// 三大財務報表，任一期：年度與季別在上面選、報表種類在卡片的標題列選，每一期配去年同期，給用戶稽核用（2026-09-17 有自己的網址；三張最新一期
// 的表 2026-09-20 各自一頁）。表格、欄名與資料跟那三頁同一份（StockFinancialStatementTable、useStockStatements）
const route = useRoute()
const code = computed(() => String(route.params.code))

const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)

// 從指標頁的「計算依據」跳過來（useStatementRowFocus）：取走那一筆，直接讀那一張報表的那一期
const focusRequest = useStatementRowFocus()
const target = focusRequest.value
focusRequest.value = null
const chosen = ref<StatementPeriod | null>(target && target.period)
const statementType = ref<StatementType>(target?.statementType ?? 'balanceSheet')

// 型錄、報表、摘要同時抓（2026-10-26，冷啟動）：互不相依，原本一個等一個是三波上游呼叫。型錄仍在頂層、表格掛上之前
// await 完（feedback_useasyncdata_shared_key_race memory）
const [, { period, statementOf, labelsOf, pending }, { digest, description }] = await Promise.all([
  useFilterSchema(),
  useStockStatements(code, stockShortName, { period: chosen }),
  useStockPageDigest(code, 'financial-statements', { shortName: stockShortName })
])
const selected = computed({ get: () => chosen.value ?? period.value, set: value => { chosen.value = value } })
const label = computed(() => STATEMENT_DEFINITIONS.find(item => item.key === statementType.value)!.label)

// 捲到跳過來要看的那一列、亮兩秒
const browser = ref<HTMLElement | null>(null)
const showAll = ref(false)
const highlightedKey = ref<string | null>(null)
onMounted(async () => {
  if (!target) return
  const row = () => browser.value?.querySelector('.statement-table__row--highlighted')
  highlightedKey.value = target.rowKey
  await nextTick()
  // 那一列在精簡模式下可能併進「其他」：展開全部科目再找
  if (!row()) {
    showAll.value = true
    await nextTick()
  }
  // 換頁的捲動與版面變動還沒停，這時捲會被 Chromium 的捲動錨定拉回去，所以晚一點
  setTimeout(() => {
    row()?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' })
    setTimeout(() => { highlightedKey.value = null }, 2000)
  }, 150)
})

// 頁尾（2026-10-14）：最新一期三張報表各自的頁原本是第一段的小表，現在放這裡
const footerLinks = computed(() => [
  { to: `/stock/${code.value}/balance-sheet`, label: `${stockShortName.value} ${code.value} 最新一期的資產負債表` },
  { to: `/stock/${code.value}/income-statement`, label: `${stockShortName.value} ${code.value} 最新一期的損益表` },
  { to: `/stock/${code.value}/cash-flow-statement`, label: `${stockShortName.value} ${code.value} 最新一期的現金流量表` }
])

// title/description/og/robots/canonical/BreadcrumbList (2026-09-19) — see useStockPageSeo.ts.
const sectorCode = computed(() => profile.value?.sectorCode ?? null)
const { breadcrumbs } = useStockPageSeo({ code, shortName: stockShortName, topic: '三大財務報表', titleKeywords: '資產負債表、損益表與現金流量表', pathSuffix: '/financial-statements', stock, summary, description, sectorCode })
</script>

<template>
  <StockPageShell
    class="app-page stock-financial-statements-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    topic="三大財務報表"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: digest?.sources ?? [], freshness: digest && buildDigestFreshnessText(digest), links: footerLinks }"
  >
    <!-- 主角是三大財務報表本身（2026-10-14，使用者：「最新一期的三大財務報表在哪裡？裡面的連結應該放在頁尾。這一頁的主題就讓它是
         給用戶稽核用。主角是 "三大財務報表"」）：原本第一段是連到三張最新一期報表頁的小表，現在那三個連結在頁尾，第一段直接是可以切換
         年度與季別的三張表。 -->
    <StockQuestionSection id="stock-statements-browse" :question="`${stockShortName}（${code}）的三大財務報表，每一期是多少？`" answer="每一期都與去年同期並列。損益表與現金流量表選一季看單季，選「全年」看整年；只申報半年報與年報的公司是年初累計。">
      <StockPeriodSelector v-model="selected" :symbol="code" />
      <div ref="browser" v-loading="pending">
        <StockFinancialStatementTable
          v-model:show-all="showAll"
          :title="`${stockShortName} ${code} 的${label}`"
          :statement-type="statementType"
          :current="statementOf(statementType).current"
          :prior="statementOf(statementType).prior"
          :current-label="labelsOf(statementType).current"
          :prior-label="labelsOf(statementType).prior"
          :highlighted-key="highlightedKey"
        >
          <template #header>
            <div class="stock-financial-statements-page__header">
              <StockCardTitle title="三大財務報表" />
              <el-select v-model="statementType" class="stock-financial-statements-page__type" aria-label="報表種類">
                <el-option v-for="item in STATEMENT_DEFINITIONS" :key="item.key" :value="item.key" :label="item.label" />
              </el-select>
            </div>
          </template>
        </StockFinancialStatementTable>
      </div>
    </StockQuestionSection>

    <StockQuestionSection id="stock-statements-source" question="這三張報表的資料多久更新一次？" answer="資產負債表、損益表與現金流量表整理自公開資訊觀測站（MOPS）的公司申報資料，公司每季申報後更新，非本站自行編製。">
      <p class="stock-answer">公司申報的現金流量表與第 4 季的損益表是年初累計，單季的數字由前後兩期相減得出。單位為新台幣千元，每股盈餘（EPS）為元；沒有申報的科目寫「－」。</p>
    </StockQuestionSection>
  </StockPageShell>
</template>

<style scoped>
.stock-financial-statements-page__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stock-financial-statements-page__type {
  width: 140px;
}
</style>
