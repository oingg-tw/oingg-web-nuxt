<script setup lang="ts">
import type { StockSeriesResponse } from '#shared/types/stock-series'
import type { EndorsementsGuarantees, LoansToOthers, RelatedPartyTransactions } from '~/utils/guarantees'

// 背書保證與資金貸與（2026-11-23，數據中台第 4 項；設計 https://claude.ai/artifact/BffXAybhLkibJSNAcRTDkz 的 4，使用者 11-22「按照建議
// 執行」）：三段——替別人背書保證多少（兩條占淨值比的圖＋最新一期的明細）、借錢給別人多少、跟關係人交易有多大。占淨值比只算合併報表以外
// 的對象，表格照列全部、標出集團內外。明細全部列出、集團外在前（2026-11-30，使用者：「我認為直接展開比較合理」）。金融保險業不適用：說一句、不收錄。金額千元
const route = useRoute()
const code = computed(() => String(route.params.code))

const TOPIC = '背書保證與資金貸與'

const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)
// 四份一起抓，都經伺服器快取一天；等到了才換頁，資料晚到不會把版面往下推
const note = <T>(path: string) => useFetch<T>(() => `/api/cached/stocks/${code.value}/${path}`, { key: () => `stock-${path}-${code.value}`, watch: [code] })
const [guaranteesFetch, loansFetch, relatedFetch, { data: series }] = await Promise.all([
  note<EndorsementsGuarantees>('endorsements-guarantees'),
  note<LoansToOthers>('loans-to-others'),
  note<RelatedPartyTransactions>('related-party-transactions'),
  useFetch<StockSeriesResponse>(() => `/api/stock/${code.value}/series`, { query: { page: 'guarantees' }, key: () => `stock-series-guarantees-${code.value}`, watch: [code] })
])
const guarantees = guaranteesFetch.data
const loans = loansFetch.data
const related = relatedFetch.data
// 404（不在名單）是沒有資料，不是讀不到：讀不到時交給全站的讀取失敗提示，畫面不說「目前沒有」
const failure = computed(() => [guaranteesFetch, loansFetch, relatedFetch].map(fetched => fetched.error.value).find(error => error && error.statusCode !== 404) ?? null)
watchLoadFailure(() => `stock-guarantees:${code.value}`, () => failure.value, () => Promise.all([guaranteesFetch.refresh(), loansFetch.refresh(), relatedFetch.refresh()]))

const money = (thousand: number) => formatMoney(thousand * 1000)
const amount = (thousand: number | null) => (thousand === null ? '－' : money(thousand))
const entries = computed(() => series.value?.groups.Q_GUARANTEES_40?.entries ?? [])
// 金融保險業（類股 17）：三個比率都是 not_applicable_industry
const financial = computed(() => profile.value?.sectorCode === '17')

const guaranteeText = computed(() => (guarantees.value ? guaranteeAnswer(guarantees.value, money) : null))
const loanText = computed(() => (loans.value ? loanAnswer(loans.value, money) : null))
// 關係人交易的兩個比率讀指標的同一期（端點與指標都是最新一期有資產負債表的季）
const relatedText = computed(() => {
  const value = related.value
  if (!value) return null
  const entry = entries.value.find(item => item.fiscalYear === value.fiscalYear && item.fiscalQuarter === value.fiscalQuarter)
  return relatedPartyAnswer(value, entry?.values.relatedPartySalesToRevenue?.value ?? null, entry?.values.relatedPartyPurchasesToCostOfRevenue?.value ?? null)
})
const hasRows = computed(() => !!(guarantees.value?.entries.length || loans.value?.entries.length || related.value?.entries.length))
const emptyAnswer = computed(() => (financial.value
  ? `${stockShortName.value}屬金融保險業，背書保證、資金貸與與關係人交易的比率不適用。`
  : `目前沒有${stockShortName.value}的背書保證與資金貸與資料。`))

const guaranteeRows = computed(() => exposureOrder(guarantees.value?.entries ?? []))
const loanRows = computed(() => exposureOrder(loans.value?.entries ?? []))
const externalCount = (rows: { intraGroup: boolean | null }[]) => rows.filter(row => row.intraGroup !== true).length
const severalEndorsers = computed(() => hasSeveral(guaranteeRows.value.map(row => row.endorser)))
const severalLenders = computed(() => hasSeveral(loanRows.value.map(row => row.lender)))
// 要上下比的只有餘額與比率，其他接在對象底下一行（2026-12-22，同轉投資那一頁）
const detailText = (parts: (string | null)[]) => parts.filter(part => part && part !== '－').join('・')
const relatedColumns = computed(() => (related.value ? relatedPartyColumns(related.value) : null))

const description = computed(() => clampDescription(guaranteeText.value && !financial.value
  ? `${stockShortName.value}（${code.value}）的背書保證與資金貸與：${guaranteeText.value}資金貸與、關係人交易的明細，資料來自財報附註。`
  : emptyAnswer.value))
const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '背書保證、資金貸與與關係人交易',
  pathSuffix: '/guarantees',
  stock,
  summary,
  description,
  sectorCode: computed(() => profile.value?.sectorCode ?? null),
  noindex: computed(() => financial.value || !hasRows.value)
})

const footer = computed(() => ({
  sources: ['公開資訊觀測站：財務報告附註（為他人背書保證、資金貸與他人、關係人交易）'],
  links: [
    { to: `/stock/${code.value}/related-party-sales-to-revenue`, label: '關係人銷貨占營收比怎麼算的' },
    { to: `/stock/${code.value}/related-party-purchases-to-cost-of-revenue`, label: '關係人進貨占營業成本比怎麼算的' },
    { to: `/stock/${code.value}/investments`, label: '轉投資' },
    { to: `/stock/${code.value}/solvency`, label: '償債能力比率' },
    { to: `/stock/${code.value}/balance-sheet`, label: `${stockShortName.value} ${code.value} 最新一期的資產負債表` }
  ]
}))
const GUIDE = [
  '背書保證是公司替別人的借款或履約作擔保，對方還不出錢時要代為償還；資金貸與是公司把錢借給別人。兩種都要在財報附註逐筆揭露，金額是期末餘額。',
  '占淨值比只算合併報表以外的對象：替子公司背書、借錢給子公司，子公司的負債與資產已經在合併報表裡，所以不算；表格照列全部，標出集團內外。集團內外是比對同一份財報的合併個體與被投資公司名單判斷的，判不出的算在集團外。分母是歸屬母公司權益。',
  '資金貸與的期末餘額是董事會核准的額度，實際動支可能比較少，表格兩欄都列。背書保證的兩種限額是每家背書者自己訂的。',
  '關係人交易是跟關聯企業、合資與其他關係人的買賣；合併報表已經扣掉集團內互相買賣的部分。比率是單季的，第 4 季用全年減前三季推出來，年報只揭露全年，所以第 4 季的表格列全年。進貨與營業成本認列的時點不同，營收很小的公司會超過 100%。',
  '明細只列最新一期。附註沒有列出時比率算 0：申報寫「無」與沒有放附表分不出來。'
]
</script>

<template>
  <StockPageShell
    class="stock-guarantees-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="footer"
  >
    <template v-if="!financial && guaranteeText && guarantees">
      <StockQuestionSection id="stock-guarantees" :question="`${stockShortName}（${code}）替別人背書保證多少？`" :answer="guaranteeText">
        <StockRatioLinesChart page="guarantees" :entries="entries" />
        <template v-if="guaranteeRows.length">
          <SharedTable :label="`${stockShortName} ${notePeriodLabel(guarantees)}的背書保證`">
            <thead>
              <tr>
                <th scope="col">背書保證對象</th>
                <th scope="col" class="seo-table__num">期末餘額（元）</th>
                <th scope="col" class="seo-table__num">占淨值（%）</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="(row, index) in guaranteeRows" :key="index">
                <tr>
                  <th scope="row" class="seo-table__text seo-table__name">{{ row.counterparty ?? '－' }}</th>
                  <td class="seo-table__num">{{ withoutUnit(amount(row.endingBalance), '元') }}</td>
                  <td class="seo-table__num">{{ withoutUnit(percentText(row.endingBalanceToEquity), '%') }}</td>
                </tr>
                <tr class="seo-table__remark">
                  <td colspan="3">
                    <span class="seo-table__remark-text">{{ detailText([severalEndorsers && row.endorser ? `由 ${row.endorser} 背書` : null, groupText(row.intraGroup), relationshipText(row), `限額（單一對象／總額）${guaranteeLimitText(row, money)}`]) }}</span>
                    <span v-if="zeroBalanceRemark(row, '保證', money)" class="seo-table__remark-text">{{ zeroBalanceRemark(row, '保證', money) }}</span>
                  </td>
                </tr>
              </template>
              <tr class="seo-table__result">
                <th scope="row">集團外 {{ externalCount(guaranteeRows) }} 筆合計</th>
                <td class="seo-table__num">{{ withoutUnit(amount(guarantees.totals.externalEndingBalance), '元') }}</td>
                <td class="seo-table__num">{{ withoutUnit(percentText(guarantees.totals.externalEndingBalanceToEquity), '%') }}</td>
              </tr>
              <tr class="seo-table__result">
                <th scope="row">全部 {{ guaranteeRows.length }} 筆合計</th>
                <td class="seo-table__num">{{ withoutUnit(amount(guarantees.totals.endingBalance), '元') }}</td>
                <td class="seo-table__num">{{ withoutUnit(percentText(guarantees.totals.endingBalanceToEquity), '%') }}</td>
              </tr>
            </tbody>
          </SharedTable>
        </template>
      </StockQuestionSection>
      <StockQuestionSection v-if="loanText && loans" id="stock-guarantees-loans" :question="`${stockShortName}借錢給別人多少？`" :answer="loanText">
        <template v-if="loanRows.length">
          <SharedTable :label="`${stockShortName} ${notePeriodLabel(loans)}的資金貸與`">
            <thead>
              <tr>
                <th scope="col">資金貸與對象</th>
                <th scope="col" class="seo-table__num">期末餘額（元）</th>
                <th scope="col" class="seo-table__num">實際動支（元）</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="(row, index) in loanRows" :key="index">
                <tr>
                  <th scope="row" class="seo-table__text seo-table__name">{{ row.counterparty ?? '－' }}</th>
                  <td class="seo-table__num">{{ withoutUnit(amount(row.endingBalance), '元') }}</td>
                  <td class="seo-table__num">{{ withoutUnit(amount(row.actualAmountProvided), '元') }}</td>
                </tr>
                <tr class="seo-table__remark">
                  <td colspan="3">
                    <span class="seo-table__remark-text">{{ detailText([severalLenders && row.lender ? `由 ${row.lender} 貸出` : null, groupText(row.intraGroup), row.isRelatedParty === null ? null : row.isRelatedParty ? '關係人' : '非關係人', natureText(row), interestRateText(row) === '－' ? null : `利率 ${interestRateText(row)}`]) }}</span>
                    <span v-if="zeroBalanceRemark(row, '借出', money)" class="seo-table__remark-text">{{ zeroBalanceRemark(row, '借出', money) }}</span>
                  </td>
                </tr>
              </template>
              <tr class="seo-table__result">
                <th scope="row">集團外 {{ externalCount(loanRows) }} 筆合計</th>
                <td class="seo-table__num">{{ withoutUnit(amount(loans.totals.externalEndingBalance), '元') }}</td>
                <td />
              </tr>
              <tr class="seo-table__result">
                <th scope="row">全部 {{ loanRows.length }} 筆合計</th>
                <td class="seo-table__num">{{ withoutUnit(amount(loans.totals.endingBalance), '元') }}</td>
                <td />
              </tr>
            </tbody>
          </SharedTable>
        </template>
      </StockQuestionSection>
      <StockQuestionSection v-if="relatedText && related" id="stock-guarantees-related" :question="`${stockShortName}跟關係人交易有多大？`" :answer="relatedText">
        <SharedTable v-if="related.entries.length && relatedColumns" :label="`${stockShortName} ${notePeriodLabel(related)}的關係人交易`">
          <thead>
            <tr>
              <th scope="col">科目</th>
              <th scope="col">對象類別</th>
              <th v-for="label in relatedColumns.labels" :key="label" scope="col" class="seo-table__num">{{ label }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in related.entries" :key="index">
              <th scope="row" class="seo-table__text">{{ row.account ?? '－' }}</th>
              <td class="seo-table__text">{{ row.category ?? '－' }}</td>
              <td class="seo-table__num">{{ amount(relatedColumns.ytd ? row.amountYtd : row.amountQuarter) }}</td>
              <td class="seo-table__num">{{ amount(relatedColumns.ytd ? row.amountPriorYearYtd : row.amountPriorYearQuarter) }}</td>
            </tr>
          </tbody>
        </SharedTable>
      </StockQuestionSection>
    </template>
    <StockQuestionSection v-else-if="financial || !failure" id="stock-guarantees" :question="`${stockShortName}（${code}）替別人背書保證多少？`" :answer="emptyAnswer" />
    <template #guide>
      <StockMetricGuide id-prefix="stock-guarantees" :topic="TOPIC" :definition="GUIDE" />
    </template>
  </StockPageShell>
</template>

