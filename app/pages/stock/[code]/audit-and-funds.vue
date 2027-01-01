<script setup lang="ts">
import type { OfficerChanges } from '~/utils/audit-and-funds'
import type { AuditOpinions } from '~/utils/audit-opinion'
import type { FactItem } from '~/components/shared/SharedFactList.vue'
import type { InsiderTransfers } from '~/utils/insider-transfers'
import type { MetricsHistoryPoint } from '#shared/types/metrics-history'
import type { StockSeriesResponse } from '#shared/types/stock-series'

// 查核與資金（2026-12-22，使用者選甲：每家公司都有、頁名照建議；怎麼來的在 utils/audit-and-funds.ts）：誰查核、現金與借款、賺的錢收進多少發出
// 多少、其他對照的數字，海外註冊的公司多一段註冊地與股利課稅。只列申報的數字：不寫門檻、不評等，內文不提是為了哪一類公司做的
const route = useRoute()
const code = computed(() => String(route.params.code))
const TOPIC = '查核與資金'

const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)
// 會計師意見讀不到（或 404：不在公司目錄）就不畫那一段，不寫成「沒有意見」，同基本資料頁
const optional = <T,>(path: string, query?: Record<string, number>) => useAsyncData<T | null>(
  () => `audit-and-funds-${path}-${code.value}`,
  () => apiFetch<T>(`/stocks/${code.value}/${path}`, { baseURL: BUSINESS_CACHED_BASE, query }).catch(() => null),
  { watch: [code] }
)
const [{ data: detail }, { data: audit }, { data: series }, { data: pledge }, { data: transfers }, { data: officers }] = await Promise.all([
  useCompanyProfileDetail(code),
  optional<AuditOpinions>('audit-opinions'),
  useFetch<StockSeriesResponse>(() => `/api/stock/${code.value}/series`, { query: { page: 'audit-and-funds' }, key: () => `stock-series-audit-and-funds-${code.value}`, watch: [code] }),
  optional<{ entries: { yearMonth: string, pledgePct: number | null }[] }>('pledge-ratio-history', { limit: 1 }),
  optional<InsiderTransfers>('insider-transfers', { limit: 100 }),
  optional<OfficerChanges>('officer-changes')
])
// 上游讀不到時伺服器回 200、那一組是 null
watchLoadFailure(() => `stock-audit-and-funds:${code.value}`, () => (series.value && Object.values(series.value.groups).some(group => group === null) ? new Error('series unavailable') : null), () => refreshNuxtData(`stock-series-audit-and-funds-${code.value}`))

const opinions = computed(() => audit.value?.entries ?? [])
const years = computed(() => opinionYears(opinions.value))
const auditText = computed(() => auditAndFundsAnswer(opinions.value, { name: detail.value?.auditingFirm ?? null, auditors: [detail.value?.auditor1 ?? null, detail.value?.auditor2 ?? null] }))

// 主管異動：讀不到不畫；很多次的只列最近 10 次
const OFFICER_ROWS = 10
const officerRows = computed(() => officerChangeRows(officers.value?.entries ?? []))

const balance = computed(() => withFundShares(series.value?.groups.Q_FUNDS_40?.entries ?? []))
const latestBalance = computed(() => balance.value.findLast(entry => entry.values[CASH_SHARE]?.value != null) ?? null)
const fundsText = computed(() => {
  const entry = latestBalance.value
  const debt = entry?.values[DEBT_SHARE]?.value
  return entry ? `${periodLabel(entry)} 現金與短期投資占總資產 ${fixedRateText(entry.values[CASH_SHARE]!.value!)}${debt == null ? '' : `，有息負債占 ${fixedRateText(debt)}`}。` : null
})

const trailing = computed(() => series.value?.groups.TTM_FUNDS_20?.entries ?? [])
const flows = computed(() => flowYears(trailing.value))
const yuan = (value: number) => minusSign(value.toFixed(2))
const financial = computed(() => profile.value?.sectorCode === '17')
const columns = computed(() => flowCodes(financial.value))
const flowText = computed(() => flowAnswer(flows.value, yuan, columns.value))

const base = computed(() => `/stock/${code.value}`)
// 不適用這個產業的不列；其他沒有數字的照寫原因
const latest = (entries: { values: Record<string, MetricsHistoryPoint | null> }[], metricCode: string) => entries.at(-1)?.values[metricCode] ?? null
function fact(label: string, point: MetricsHistoryPoint | null, slug: string, format: (value: number) => string, note?: string): FactItem[] {
  if (!point || point.nullReason === 'not_applicable_industry') return []
  return [{ label, value: point.value === null ? nullReasonShortText(point.nullReason) : format(point.value), to: `${base.value}/${slug}`, ...(note && point.value !== null ? { note } : {}) }]
}
const today = useState('taipei-today', () => holdingsTaipeiDate())
const recentTransfers = computed(() => {
  const since = `${Number(today.value.slice(0, 4)) - 1}${today.value.slice(4)}`
  return transfers.value?.entries.filter(entry => entry.declarationDate > since).length ?? null
})
const facts = computed<FactItem[]>(() => {
  const quarters = series.value?.groups.Q_FUNDS_40?.entries ?? []
  const month = pledge.value?.entries[0]
  return [
    ...fact('背書保證占淨值', latest(quarters, 'endorsementGuaranteeToEquity'), 'guarantees', fixedRateText),
    ...fact('資金貸與占淨值', latest(quarters, 'loansToOthersToEquity'), 'guarantees', fixedRateText),
    ...fact('大陸投資占淨值', latest(quarters, 'mainlandChinaInvestmentToEquity'), 'investments', fixedRateText),
    ...fact('收現天數', latest(trailing.value, 'receivablesDays'), 'receivables-days', value => `${groupThousands(value.toFixed(1))} 天`, '近四季'),
    ...fact('逾期帳款占比', latest(quarters, 'receivablesOverdueRatio'), 'receivables-aging', fixedRateText),
    ...fact('毛利率', latest(trailing.value, 'grossMargin'), 'gross-margin', fixedRateText, '近四季'),
    ...fact('研發費用率', latest(trailing.value, 'rdIntensity'), 'rd-intensity', fixedRateText, '近四季'),
    ...(month?.pledgePct != null ? [{ label: '董監質押比例', value: fixedRateText(month.pledgePct), note: month.yearMonth, to: `${base.value}/holders` }] : []),
    ...(recentTransfers.value !== null ? [{ label: '內部人轉讓', value: `${recentTransfers.value} 筆`, note: '近一年', to: `${base.value}/insider-transfers` }] : [])
  ]
})
const factsPeriod = computed(() => (series.value?.groups.Q_FUNDS_40?.entries.at(-1) ? `季底的數字是 ${periodLabel(series.value.groups.Q_FUNDS_40.entries.at(-1)!)}；點數字看歷年變化與算法。` : null))

// 註冊地：外國公司才有（數據中台 profile 的 foreignRegistrationCountryName）
const abroad = computed(() => detail.value?.foreignRegistrationCountryName ?? null)
const abroadFacts = computed<FactItem[]>(() => (abroad.value
  ? [
      { label: '註冊地', value: abroad.value },
      ...(detail.value?.listingDate ? [{ label: '在台灣掛牌', value: detail.value.listingDate }] : []),
      { label: '現金股利', value: '海外所得', note: '全戶一年滿 100 萬元要申報' }
    ]
  : []))

const hasContent = computed(() => years.value.length > 0 || !!latestBalance.value)
const emptyAnswer = computed(() => `目前沒有${stockShortName.value}的查核意見與資金資料。`)
const description = computed(() => clampDescription([`${stockShortName.value}（${code.value}）的會計師查核意見與資金：`, auditText.value, fundsText.value].filter(Boolean).join('')))
const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '會計師意見、現金與借款',
  pathSuffix: '/audit-and-funds',
  stock,
  summary,
  description,
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => !hasContent.value)
})
const footer = computed(() => ({
  sources: ['公開資訊觀測站：會計師查核（核閱）報告、重大訊息（主管異動）、財務報告、董監事持股質押、內部人持股轉讓事前申報'],
  links: [
    { to: `${base.value}/profile`, label: '基本資料' },
    { to: `${base.value}/cash-flow-composition`, label: '現金流量的組成' },
    { to: `${base.value}/debt-composition`, label: '負債組成' }
  ]
}))
const GUIDE = computed(() => [
  '這一頁列會計師對每一期財報的意見，和公司申報的現金、借款、股利等數字，不做評等。查核是會計師逐項驗證後表示意見，核閱的程序比較少，所以季報大多是核閱、年報是查核。季報寫「保留」多半是部分子公司的財報沒有經過會計師核閱；「加註」是無保留、另外加了強調事項或其他事項的段落；「繼續經營疑慮」是會計師寫明公司繼續經營的能力有重大不確定性。同一家事務所內的簽證會計師本來就會定期輪調。',
  '主管異動是公司在公開資訊觀測站公告的董事長、總經理與財務、會計、內部稽核主管更換，原因照公告的寫法分類；同一個人續任、更正、代子公司公告和看不出有沒有換人的不列，也不列姓名。',
  '現金與短期投資是現金及約當現金加流動金融資產；有息負債是短期借款、一年內到期的長期負債、長期借款與應付公司債，都是占總資產的比率。營業現金是本業收進的現金，自由現金再扣掉資本支出；股利是除息日落在那一年的現金股利。每股數字都換算成今天的股數。'
])
</script>

<template>
  <StockPageShell :code="code" :stock="stock" :pending="stockPending" :short-name="stockShortName" :topic="TOPIC" :breadcrumbs="breadcrumbs" :footer="footer">
    <StockQuestionSection v-if="years.length" id="stock-audit" :question="`誰查核${stockShortName}的財報，意見是什麼？`" :answer="auditText">
      <SharedTable :label="`${stockShortName} ${code} 各期財報的會計師意見`" table-class="stock-audit-table">
        <thead>
          <tr>
            <th scope="col">年度</th>
            <th v-for="quarter in 4" :key="quarter" scope="col">Q{{ quarter }}</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="row in years" :key="row.year">
            <tr>
              <th scope="row">{{ row.year }}</th>
              <td v-for="(entry, index) in row.quarters" :key="index">
                <template v-if="entry"><span :title="opinionName(entry) ?? undefined">{{ shortOpinion(entry) }}</span><span class="seo-table__sub">{{ entry.reportKind === 'review' ? '核閱' : '查核' }}</span></template>
                <template v-else>－</template>
              </td>
            </tr>
            <tr v-if="row.changes.length" class="seo-table__remark">
              <td colspan="5"><span class="seo-table__remark-text">{{ row.changes.map(accountantChangeText).join('') }}</span></td>
            </tr>
          </template>
        </tbody>
      </SharedTable>
    </StockQuestionSection>
    <StockQuestionSection v-else-if="!hasContent" id="stock-audit" :question="`誰查核${stockShortName}的財報，意見是什麼？`" :answer="emptyAnswer" />

    <StockQuestionSection v-if="officers" id="stock-officers" :question="`${stockShortName}換過哪些主管？`" :answer="officerChangeAnswer(officerRows, officers.dataSince, stockShortName)">
      <SharedTable v-if="officerRows.length" :label="`${stockShortName} ${code} 董事長、總經理與財務、會計、內部稽核主管的異動`">
        <thead>
          <tr>
            <th scope="col">公告日</th>
            <th scope="col">職務</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in officerRows.slice(0, OFFICER_ROWS)" :key="`${row.announcementDate}${row.role}`">
            <th scope="row">{{ row.announcementDate }}</th>
            <td>{{ officerRoleText(row) }}<span class="seo-table__sub">{{ officerNoteText(row) }}</span></td>
          </tr>
        </tbody>
      </SharedTable>
      <p v-if="officerRows.length > OFFICER_ROWS" class="hub-answer">列出最近 {{ OFFICER_ROWS }} 次。</p>
    </StockQuestionSection>

    <StockQuestionSection v-if="latestBalance" id="stock-funds" :question="`${stockShortName}手上的現金多，還是借款多？`" :answer="fundsText">
      <StockRatioLinesChart page="audit-and-funds" :entries="balance" />
    </StockQuestionSection>

    <StockQuestionSection v-if="flows.length" id="stock-flows" :question="financial ? `${stockShortName}賺的錢，發出多少股利？` : `${stockShortName}賺的錢，收進多少現金、發出多少股利？`" :answer="flowText">
      <SharedTable :label="`${stockShortName} ${code} 每年每股的盈餘${financial ? '' : '、現金'}與股利（元）`" ssr="history" table-class="stock-flows-table">
        <template #header><p class="stock-audit-page__unit">每股，單位：元</p></template>
        <thead>
          <tr>
            <th scope="col">年度</th>
            <th v-for="metricCode in columns" :key="metricCode" scope="col" class="seo-table__num">{{ FLOW_COLUMNS[metricCode] }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in flows" :key="entry.fiscalYear">
            <th scope="row">{{ entry.fiscalYear }}</th>
            <td v-for="metricCode in columns" :key="metricCode" class="seo-table__num" :title="entry.values[metricCode] ? nullReasonTitle(entry.values[metricCode]!) : undefined">{{ entry.values[metricCode]?.value == null ? '－' : yuan(entry.values[metricCode]!.value!) }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </StockQuestionSection>

    <StockQuestionSection v-if="facts.length" id="stock-audit-facts" :question="`${stockShortName}還有哪些數字可以對照？`" :answer="factsPeriod">
      <el-card shadow="never" class="stock-audit-page__facts"><SharedFactList :items="facts" :label="`${stockShortName}可以對照的數字`" /></el-card>
    </StockQuestionSection>

    <StockQuestionSection v-if="abroad" id="stock-registration" :question="`${stockShortName}在哪裡註冊，股利怎麼課稅？`" :answer="`${stockShortName}註冊在${abroad}，在台灣掛牌；它發給個人的現金股利屬於海外所得，不併入綜合所得。`">
      <el-card shadow="never" class="stock-audit-page__facts"><SharedFactList :items="abroadFacts" :label="`${stockShortName}的註冊地與股利課稅`" /></el-card>
    </StockQuestionSection>

    <template #guide>
      <StockMetricGuide id-prefix="stock-audit-and-funds" :topic="TOPIC" definition-question="這一頁列了什麼？" :definition="GUIDE" />
    </template>
  </StockPageShell>
</template>

<style scoped>
/* 五欄一樣寬：手機上每一格放得下「無保留」三個字，長的在格子裡折行 */
.shared-table :deep(.stock-audit-table) {
  table-layout: fixed;
}

.shared-table :deep(.stock-audit-table td:not([colspan])) {
  vertical-align: top;
  white-space: normal;
}

/* 五欄在 375 寬剛好放得下，左右留白比一般表格少一點 */
@media not all and (min-width: 768px) {
  .shared-table :deep(.stock-flows-table tr > :not(:first-child):not(:last-child)) {
    padding-inline: 6px;
  }
}

.stock-audit-page__unit {
  margin: 0;
  color: var(--el-text-color-secondary);
}

/* SharedFactList 照自己那張卡片的寬度決定一欄或兩欄 */
.stock-audit-page__facts :deep(.el-card__body) {
  container-type: inline-size;
}
</style>
