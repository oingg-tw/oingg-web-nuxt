<script setup lang="ts">
import type { BalanceCompositionPeriod, StockBalanceCompositionResponse } from '#shared/types/stock-balance-composition'
import type { CashFlowCompositionPeriod, StockCashFlowCompositionResponse } from '#shared/types/stock-cash-flow-composition'
// 流動資產組成／非流動資產組成／負債組成（2026-10-12）＋淨值組成（2026-10-14 從 /equity-source 拆出）。四個路由檔只剩 <StockBalanceCompositionPage kind="…" />（同 StockStatementPage 的分派）。
//
// 一開始照負債組成套指標頁模板、畫占總資產的百分比；使用者同日：「流動資產與非流動資產 是不是用存量表示而不用百分比較好」，選了
// 「圖用金額、答句與表格附占比」，接著「debt-composition 也改用數字而非比例」。理由：只看占比會騙人——總資產變大時存貨金額增加、
// 占比卻可能下降；也看不出公司長大了沒有。只看金額則不能跨公司比，所以表格每一格是「金額（占總資產%）」。
//
// 金額從資產負債表原始科目加總，分組對著 analysis-ts 的占比指標反推、多檔實測對得上（見 shared/utils/balance-composition.ts）。
// 圖與表的期別、近N年、單位在共用的 StockBalanceCompositionChart。答句固定講最新一季。金融業不分流動與非流動，拆不開就只說一句為什麼。
// 現金流量的組成（cashFlow，2026-10-17）也是這一頁：資料走 cash-flow-composition、答句講最新一個年度的收入與支出各由什麼組成。
// 無形資產（intangible，2026-10-23，使用者：「個股瀏覽新增指標頁面 無形資產 用柱狀圖」）：只有合計一組柱子，答句是金額與占總資產比
const props = defineProps<{ kind: 'current' | 'noncurrent' | 'debt' | 'bankAssets' | 'equity' | 'cashFlow' | 'intangible' }>()

// 合計名稱、各項名稱與 shareOfAssets 在 BALANCE_COMPOSITION_KINDS（指標速覽畫同一張圖，共用那一份）
const KINDS = {
  current: { ...BALANCE_COMPOSITION_KINDS.current, topic: '流動資產組成', pathSuffix: '/current-asset-composition', titleKeywords: '流動資產組成現金應收帳款與存貨', metricCode: 'currentAssetsToAssets', learnLabel: '流動資產占比怎麼看' },
  noncurrent: { ...BALANCE_COMPOSITION_KINDS.noncurrent, topic: '非流動資產組成', pathSuffix: '/non-current-asset-composition', titleKeywords: '非流動資產組成廠房設備轉投資與無形資產', metricCode: 'nonCurrentAssetsToAssets', learnLabel: '非流動資產占比怎麼看' },
  debt: { ...BALANCE_COMPOSITION_KINDS.debt, topic: '負債組成', pathSuffix: '/debt-composition', titleKeywords: '負債組成借款應付帳款與公司債', metricCode: 'debtRatio', learnLabel: '負債比率怎麼看' },
  // 資產組成（2026-11-21，銀行與金控；資料見 balance-composition.ts 的 BANK_*）：定義讀型錄的銀行資產總額
  bankAssets: { ...BALANCE_COMPOSITION_KINDS.bankAssets, topic: '資產組成', pathSuffix: '/asset-composition', titleKeywords: '資產組成放款金融資產與現金', metricCode: 'bankAssets', learnLabel: '銀行資產怎麼看' },
  // 淨值的各項占「淨值」而不是占總資產：保留盈餘占總資產幾 % 讀不出「淨值是賺來的還是投進來的」。合計是歸屬母公司權益。
  // 定義自己寫：型錄的股東權益比率（equityRatio）沒有說明文字（2026-10-14 實查 description 是 null），而這一頁問的是「淨值」本身；
  // 新手專區連到每股淨值，那一頁有完整說明
  // 保留盈餘會是負的（累積虧損），一次大賺也會讓它轉正：2026-12-09 使用者看 1213 問「每季保留盈餘 又有正的 又有負的 確定沒算錯嗎」
  // 定義自己寫：型錄沒有「現金流量」本身這一支；新手專區連到營業現金流對淨利比
  cashFlow: { ...CASH_FLOW_COMPOSITION_KIND, shareOfAssets: false, topic: '現金流量的組成', pathSuffix: '/cash-flow-composition', titleKeywords: '現金流量組成收入與支出占比', metricCode: 'ocfToNetIncome', learnLabel: '營業現金流對淨利比怎麼看', guideTopic: '現金流量', definition: '現金流量表記錄一段期間內真正收到與付出的現金，分成營業、投資、籌資三種活動；這一頁把收入與支出各拆成幾個大項。' },
  equity: { ...BALANCE_COMPOSITION_KINDS.equity, topic: '淨值組成', pathSuffix: '/equity-composition', titleKeywords: '淨值組成股本資本公積與保留盈餘', metricCode: 'equityRatio', learnMetricCode: 'bvps', learnLabel: '每股淨值怎麼看', definition: '淨值是公司的資產扣掉負債之後屬於股東的部分，也叫股東權益；這一頁拆的是歸屬母公司股東的那一份。保留盈餘是歷年賺的錢扣掉發出去的股利，留在公司裡的累積數字；過去虧的比賺的多，它就是負的，叫累積虧損。' },
  // 定義用型錄的無形資產占總資產比（括號裡列了專利、商標、軟體、客戶關係與商譽）
  intangible: { ...BALANCE_COMPOSITION_KINDS.intangible, topic: '無形資產', pathSuffix: '/intangible-assets', titleKeywords: '無形資產商譽專利商標與軟體', metricCode: 'intangibleAssetsToAssets', learnLabel: '無形資產占比怎麼看' }
} as const
const page = KINDS[props.kind]
const sectionId = `stock${page.pathSuffix.replace('/', '-')}`

const pick = (period: BalanceCompositionPeriod | CashFlowCompositionPeriod) => {
  if ('cashFlow' in period) return period.cashFlow ? { total: period.cashFlow.netChange, parts: period.cashFlow.parts as Record<string, number> } : null
  return props.kind === 'cashFlow' ? null : pickBalanceComposition(props.kind, period)
}

const route = useRoute()
const code = computed(() => String(route.params.code))
const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)
// await 在頂層：同 key 的 useAsyncData 沒 await 會被多個同時掛載的元件卡在初始值（2026-09-09 根因過一次）。
// 型錄與組成同時抓（2026-10-26，冷啟動）：互不相依，原本一個等一個是兩波上游呼叫。
// lazy（2026-10-23）：瀏覽器裡換頁不等組成，讀取中放答句與圖的骨架、不落到「沒有申報」（伺服器照樣等）
const [{ data: filterSchema }, { data, error, pending, refresh }, { data: metricText }] = await Promise.all([
  useFilterSchema(),
  useAsyncData(
    () => `stock-${props.kind === 'cashFlow' ? 'cash-flow' : 'balance'}-composition-${code.value}`,
    () => $fetch<StockBalanceCompositionResponse | StockCashFlowCompositionResponse>(`/api/stock/${code.value}/${props.kind === 'cashFlow' ? 'cash-flow' : 'balance'}-composition`),
    { watch: [code], default: () => null, lazy: true }
  ),
  // 沒有自己定義的頁，定義段讀這一支的說明（長文字不在精簡目錄裡，2026-11-13）
  useMetricText(page.metricCode)
])
watchLoadFailure(() => `stock-balance-composition:${code.value}`, () => error.value, refresh)

const periods = computed<(BalanceCompositionPeriod | CashFlowCompositionPeriod)[]>(() => data.value?.periods ?? [])
// 現金流量講最新一個年度（沒有完整年度才講最新一季）；資產負債表講最新一季
const latestPeriod = computed(() => {
  const usable = [...periods.value].reverse().filter(period => pick(period) !== null)
  return (props.kind === 'cashFlow' ? usable.find(period => period.fiscalQuarter === null) : null) ?? usable.find(period => period.fiscalQuarter !== null) ?? null
})
const periodName = (period: { fiscalYear: number; fiscalQuarter: number | null }) => (period.fiscalQuarter === null ? `${period.fiscalYear} 年` : `${period.fiscalYear} Q${period.fiscalQuarter}`)

const money = (thousand: number) => formatMoney(thousand * 1000)
const share = (thousand: number, totalAssets: number) => `${((thousand / totalAssets) * 100).toFixed(1)}%`

const question = computed(() => (props.kind === 'cashFlow'
  ? `${stockShortName.value}（${code.value}）的現金從哪裡來、花到哪裡去？`
  : props.kind === 'intangible'
    ? `${stockShortName.value}（${code.value}）帳上有多少無形資產？`
    : `${stockShortName.value}（${code.value}）的${page.total}由哪些項目組成？`))
// 現金流量：收入與支出各列最大的幾項與占比（答句一項、meta description 三項），最後是現金增減。只陳述數字，不評價
const flowAnswer = (period: BalanceCompositionPeriod | CashFlowCompositionPeriod, picked: { total: number; parts: Record<string, number> }, top: number) => {
  const side = (sign: 1 | -1) => {
    const keys = Object.keys(page.labels).filter(key => Math.sign(picked.parts[key] ?? 0) === sign).sort((a, b) => Math.abs(picked.parts[b]!) - Math.abs(picked.parts[a]!))
    const whole = keys.reduce((sum, key) => sum + Math.abs(picked.parts[key]!), 0)
    return { whole, text: keys.slice(0, top).map(key => `${page.labels[key]} ${share(Math.abs(picked.parts[key]!), whole)}`).join('、') }
  }
  const income = side(1)
  const spending = side(-1)
  return `${periodName(period)}現金收入 ${money(income.whole)}，${income.text}；支出 ${money(spending.whole)}，${spending.text}；現金${picked.total >= 0 ? '增加' : '減少'} ${money(Math.abs(picked.total))}。`
}
// 答句講最新一季：合計與最大的兩項，附占比（資產與負債占總資產、淨值占淨值）。原本逐項列完（2026-11-06，使用者：「卡片之前的文字描述過多了，會失焦」：
// 每一項都在圖例與表格裡）；逐項的長句留給 meta description（搜尋結果的摘要要 50 字以上）
function answerFor(detailed: boolean) {
  const period = latestPeriod.value
  const picked = period && pick(period)
  if (!period || !picked) return null
  if (!('totalAssets' in period)) return flowAnswer(period, picked, detailed ? 3 : 1)
  if (props.kind === 'intangible') return `${period.fiscalYear} Q${period.fiscalQuarter} 的無形資產 ${money(picked.total)}，占總資產 ${share(picked.total, period.totalAssets)}。`
  const base = page.shareOfAssets ? period.totalAssets : picked.total
  const keys = Object.keys(page.labels)
    .filter(key => (picked.parts[key] ?? 0) > 0)
    .sort((a, b) => picked.parts[b]! - picked.parts[a]!)
  // 資產組成的合計就是總資產，不寫「占總資產 100%」
  const head = props.kind === 'bankAssets'
    ? `${period.fiscalYear} Q${period.fiscalQuarter} 的${page.total} ${money(picked.total)}`
    : page.shareOfAssets
    ? `${period.fiscalYear} Q${period.fiscalQuarter} 的${page.total} ${money(picked.total)}，占總資產 ${share(picked.total, period.totalAssets)}`
    : `${period.fiscalYear} Q${period.fiscalQuarter} 的${page.total}（歸屬母公司權益）${money(picked.total)}`
  if (detailed) return `${head}：${keys.map(key => `${page.labels[key]} ${money(picked.parts[key]!)}（${share(picked.parts[key]!, base)}）`).join('、')}。`
  const top = keys.slice(0, 2).map(key => `${page.labels[key]} ${share(picked.parts[key]!, base)}`).join('、')
  return top ? `${head}，其中${top}。` : `${head}。`
}
const answer = computed(() => answerFor(false))
const emptyAnswer = computed(() => (props.kind === 'intangible'
  ? `${stockShortName.value}近幾季的資產負債表沒有申報無形資產。`
  : props.kind === 'equity' || props.kind === 'cashFlow'
    ? `${stockShortName.value}目前沒有可以拆開的${props.kind === 'equity' ? '淨值' : '現金流量'}資料。`
    : props.kind === 'bankAssets'
      ? `${stockShortName.value}不是銀行或金控，這一頁沒有數字；一般公司的資產看流動資產組成與非流動資產組成。`
      : props.kind === 'debt'
        // 銀行與金控 2026-11-21 起有自己的拆法，還不適用的是保險與證券
        ? `${stockShortName.value}沒有可以拆開的負債。保險與證券業的資產負債表不分流動與非流動，這一頁還不適用。`
        : `${stockShortName.value}沒有可以拆開的${page.total}。銀行、保險、證券與金控的資產負債表不分流動與非流動，這一頁不適用；銀行與金控看資產組成。`))

const metricEntry = computed(() => findMetricInSchema(filterSchema.value?.categories ?? [], page.metricCode)?.metric ?? null)
const definition = computed(() => ('definition' in page ? page.definition : firstSentence(metricText.value?.description)))
const SIBLINGS = [
  { slug: 'current-asset-composition', topic: '流動資產組成' },
  { slug: 'non-current-asset-composition', topic: '非流動資產組成' },
  { slug: 'debt-composition', topic: '負債組成' },
  { slug: 'equity-composition', topic: '淨值組成' }
]
// 銀行與金控（有 bank 那組數字）的同類頁：資產組成取代流動、非流動那兩頁
const BANK_SIBLINGS = [
  { slug: 'asset-composition', topic: '資產組成' },
  { slug: 'debt-composition', topic: '負債組成' },
  { slug: 'equity-composition', topic: '淨值組成' }
]
const isBank = computed(() => periods.value.some(period => 'bank' in period && !!period.bank))
// 現金流量的組成連到現金流那一組的頁面與現金流量表，不連資產負債表那四頁
const CASH_FLOW_LINKS = [
  { slug: 'ocf-to-net-income', topic: '營業現金流對淨利比' },
  { slug: 'fcf-conversion-rate', topic: '自由現金流轉換率' },
  { slug: 'capex-to-revenue', topic: '資本支出占營收比' }
]
// 頁尾第一個連結是教這個名詞的那一課（2026-12-06 起；原本是舊版新手專區的指標教學頁，同一天淘汰）：沒有一堂教的就不放
const learnStep = learnStepForTerm(page.topic)
const learnLink = learnStep ? [{ to: learnStep, label: `${page.learnLabel}（新手專區）` }] : []
const footerLinks = computed(() => props.kind === 'cashFlow' ? [
  ...learnLink,
  ...CASH_FLOW_LINKS.map(link => ({ to: `/stock/${code.value}/${link.slug}`, label: link.topic })),
  { to: `/stock/${code.value}/cash-flow-statement`, label: `${stockShortName.value} ${code.value} 最新一期的現金流量表` }
] : [
  ...learnLink,
  ...(isBank.value ? BANK_SIBLINGS : SIBLINGS).filter(sibling => `/${sibling.slug}` !== page.pathSuffix).map(sibling => ({ to: `/stock/${code.value}/${sibling.slug}`, label: sibling.topic })),
  ...(props.kind === 'debt' ? [{ to: `/stock/${code.value}/debt-ratio`, label: '負債比率' }] : []),
  ...(props.kind === 'equity' ? [{ to: `/stock/${code.value}/equity-source`, label: '淨值從哪來' }, { to: `/stock/${code.value}/equity-growth`, label: '淨值成長年增率' }] : []),
  { to: `/stock/${code.value}/balance-sheet`, label: `${stockShortName.value} ${code.value} 最新一期的資產負債表` }
])

// 無形資產的答句只有一句，當描述太短（搜尋結果的摘要要 50 字以上）：補上資料最早那一期，在搜尋結果就看得到這幾年的變化
const earliestClause = computed(() => {
  const first = periods.value.find(period => pick(period) !== null)
  const picked = first && pick(first)
  if (props.kind !== 'intangible' || !first || !picked || !('totalAssets' in first) || first === latestPeriod.value) return ''
  return `資料最早的 ${first.fiscalYear} Q${first.fiscalQuarter} 是 ${money(picked.total)}，占總資產 ${share(picked.total, first.totalAssets)}；每季底的金額與占比列在表格裡。`
})
const description = computed(() => clampDescription(answer.value ? `${answerFor(true)}${earliestClause.value}` : emptyAnswer.value))
const sectorCode = computed(() => profile.value?.sectorCode ?? null)
// 沒有可以拆開的數字就 noindex（2026-11-21：金融股的流動資產組成、一般公司的資產組成都只有一句不適用）
const noindex = computed(() => !answer.value)
const { breadcrumbs } = useStockPageSeo({ code, shortName: stockShortName, topic: page.topic, titleKeywords: page.titleKeywords, pathSuffix: page.pathSuffix, stock, summary, description, noindex, sectorCode })
</script>

<template>
  <StockPageShell
    class="app-page stock-balance-composition-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="page.topic"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: metricEntry?.sources ?? [], links: footerLinks }"
  >
    <StockQuestionSection v-if="answer" :id="sectionId" :question="question" :answer="answer">
      <StockBalanceCompositionChart :periods="periods" :kind="kind" :short-name="stockShortName" :code="code" :table-section-id="`${sectionId}-table`" />
    </StockQuestionSection>
    <StockQuestionSection
      v-else-if="pending"
      :id="sectionId"
      :question="question"
      :answer-skeleton="`2026 Q2 的合計 0.000兆元，占總資產 00.0%，其中最大的一項 00.0%、第二大的一項 00.0%。`"
    >
      <SharedChartCard><div class="app-skeleton app-skeleton--chart" aria-hidden="true" /></SharedChartCard>
    </StockQuestionSection>
    <StockQuestionSection v-else-if="!error" :id="sectionId" :question="question" :answer="emptyAnswer" />
    <template #guide>
      <StockMetricGuide :id-prefix="sectionId" :topic="'guideTopic' in page ? page.guideTopic : page.total" :definition="definition ? [definition] : []" />
    </template>
  </StockPageShell>
</template>
