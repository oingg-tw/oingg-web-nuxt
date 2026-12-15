<script setup lang="ts">
import type { StockMetricPageResponse } from '#shared/types/stock-metric-page'
import type { MetricsHistoryTimeframe } from '#shared/types/metrics-history'
// 指標的組成頁（2026-10-14，指標頁一致性盤點，使用者：「我本以為組成都有各自頁面了」→ 選了拆成獨立頁面）：營業費用、股東總回饋率
// 原本把組成段塞在指標頁裡，跟資產負債表的四張組成頁不一致。這裡是一張堆疊圖＋一張逐期組成表，指標頁回到「圖＋歷年表＋計算依據」。
// 資料跟指標頁讀同一支（/api/stock/:code/metric?slug=母項），母項與成分同一次取回，恆等式檢查在 StockMetricCompositionSection 裡。
// 2026-12-08 營業費用與股東總回饋率併回指標頁（METRIC_PAGES 的 partsOnPage，使用者：「股東回饋組成 與 股東總回饋率 似乎功能有重疊了？」）：
// 這個模板留給成分有正有負、疊起來不等於總數的業外損益組成與淨收益組成
const props = defineProps<{
  // 母項指標頁的 slug（METRIC_PAGES 裡帶 partMetricCodes 的那幾頁）
  parentSlug: string
  topic: string
  pathSuffix: string
  titleKeywords: string
}>()

const metricPage = findMetricPage(props.parentSlug)
if (!metricPage?.partMetricCodes) throw createError({ statusCode: 404, statusMessage: 'unknown composition page', fatal: true })
const partCodes = metricPage.partMetricCodes

const route = useRoute()
const code = computed(() => String(route.params.code))
const { stock, profile, stockShortName, stockPending, summary } = useStockDetailSummary(code)
// 型錄與母指標的資料同時抓（2026-10-26，冷啟動，同 StockMetricDetailPage）：互不相依，原本一個等一個是兩波上游呼叫。
// 跟指標頁同一個 key：從指標頁點過來不用重抓
// lazy（2026-10-23）：瀏覽器裡換頁不等這份，讀取中放同一段的問句、答句與圖的骨架（伺服器照樣等）
const [{ data: filterSchema }, { data: metricData, error, pending, refresh }, { data: metricText }] = await Promise.all([
  useFilterSchema(),
  useAsyncData<StockMetricPageResponse | null>(
    () => `stock-metric-${code.value}-${props.parentSlug}`,
    () => readOrNull($fetch<StockMetricPageResponse>(`/api/stock/${code.value}/metric`, { query: { slug: props.parentSlug }, retry: 0, timeout: BUSINESS_REQUEST_TIMEOUT_MS }), 'stock-metric'),
    { watch: [code], default: () => null, lazy: true }
  ),
  // 定義段讀母項的說明（長文字不在精簡目錄裡，2026-11-13）
  useMetricText(metricPage.metricCode)
])
watchLoadFailure(() => `stock-metric-composition:${props.parentSlug}:${code.value}`, () => error.value ?? (metricData.value?.series === null ? true : null), refresh)

const categories = computed(() => filterSchema.value?.categories ?? [])
const metricEntry = computed(() => findMetricInSchema(categories.value, metricPage.metricCode)?.metric ?? null)
const valueTopic = metricPage.valueTopic ?? metricPage.topic
const nameOf = (metricCode: string) => findMetricInSchema(categories.value, metricCode)?.metric.name ?? metricCode
const partNames = computed(() => partCodes.map(nameOf))
const availableTimeframes = computed<MetricsHistoryTimeframe[]>(() => {
  const periods = metricEntry.value?.fields.map(field => field.period) ?? []
  return (['TTM', 'Q', 'FY'] as const).filter(tf => periods.includes(tf))
})

const definition = computed(() => firstSentence(metricDefinition(findMetricCopy(metricPage.metricCode), metricText.value)))
const dataSources = computed(() => collectMetricSources(categories.value, [metricPage.metricCode, ...partCodes]))
// 成分自己有指標頁的才連（銀行業專用的幾支沒有）
const partPages = computed(() => partCodes.flatMap((partCode) => {
  const page = METRIC_PAGES.find(item => item.metricCode === partCode)
  return page ? [{ to: `/stock/${code.value}/${page.slug}`, label: page.topic }] : []
}))
// 頁尾第一個連結是教這個名詞的那一課（2026-12-06 起；原本是舊版新手專區的指標教學頁，同一天淘汰）：沒有一堂教的就不放
const learnStep = learnStepForTerm(metricPage.topic)
const footerLinks = computed(() => [
  ...(learnStep ? [{ to: learnStep, label: `${metricPage.topic}怎麼看（新手專區）` }] : []),
  { to: `/stock/${code.value}/${metricPage.slug}`, label: metricPage.topic },
  ...partPages.value,
  { to: `/stock/${code.value}/income-statement`, label: `${stockShortName.value} ${code.value} 最新一期的損益表` }
])

// 母項一期值都沒有（淨收益組成之於銀行與金控以外的公司，2026-11-20）：說一句為什麼，不放空的圖與來源段，noindex（同指標頁：沒有這一檔
// 自己的內容可以收錄）。產業不適用與單純沒資料分開說
const entries = computed(() => metricData.value?.series?.entries ?? [])
const parentValues = computed(() => entries.value.map(entry => entry.values[metricPage.metricCode]))
const hasParent = computed(() => parentValues.value.some(cell => cell?.value != null))
const parentNotApplicable = computed(() => !hasParent.value && parentValues.value.some(cell => cell?.nullReason === 'not_applicable_industry'))
// 畫不畫得成組成，跟 StockMetricCompositionSection 讀同一支。合計有值、組成畫不成（2026-11-28，使用者看 2615：「不少營業費用未拆解？」）：
// 原本整段不畫，2615 萬海（只有管理費用一項）、2618 長榮航（只申報合計）的營業費用組成是空白頁、還可以收錄；現在寫一句為什麼、noindex
const composition = computed(() => metricComposition(entries.value, metricPage.metricCode, partCodes, metricPage.negatedPartMetricCodes))
const noindex = computed(() => !composition.value.usable)
// 拆不開的那幾期為什麼：每一期拿一格帶說明的成分（數據中台的每一期說明目前只有營業費用有），好幾期寫成一句
const unsplitText = computed(() => mergedPeriodNotesText(composition.value.unsplit.map(entry => partCodes.map(partCode => entry.values[partCode]).find(cell => cell?.notes?.length)), true))

const emptyText = computed(() => {
  if (parentNotApplicable.value) return `${stockShortName.value}的財報沒有${valueTopic}（${NULL_REASON_SHORT_LABELS.not_applicable_industry}），這一頁沒有數字。`
  if (!hasParent.value) return `目前沒有${stockShortName.value}的${valueTopic}資料。`
  if (unsplitText.value) return `${stockShortName.value}的${valueTopic}拆不出組成：${unsplitText.value}`
  // 拆得開的期別夠、但每一項都是 0（沒配息也沒買回庫藏股的股東總回饋率）
  if (composition.value.rows.length >= 2) return `${stockShortName.value}近 ${composition.value.rows.length} 期的${valueTopic}都是 0，沒有組成。`
  return `${stockShortName.value}的${valueTopic}畫不出組成：各項加起來等於${valueTopic}的期別不到兩期。`
})
// 圖上「未拆解」的那幾期，寫在最後一段（卡片之前的文字只放答句）
const unsplitNote = computed(() => {
  const count = composition.value.unsplit.length
  return composition.value.usable && count ? `近 ${count + composition.value.rows.length} 期有 ${count} 期拆不出來，圖上畫成「未拆解」${unsplitText.value ? `：${unsplitText.value}` : '。'}` : ''
})
// 描述只寫這一檔真的有的成分，最大的兩項加「等 N 項」（同答句）：原本每一項都列（一般公司也列銀行的三項），超過長度從清單中間截斷
const description = computed(() => {
  if (!composition.value.usable) return clampDescription(`${stockShortName.value}（${code.value}）：${emptyText.value}`)
  const names = composition.value.shown.map(i => partNames.value[i])
  return clampDescription(`${stockShortName.value}（${code.value}）的${valueTopic}由${names.slice(0, 2).join('、')}${names.length > 2 ? `等 ${names.length} 項` : ''}組成：逐期列出各項的數值與占比，資料整理自公開資訊觀測站的財務報表。`)
})
const sectorCode = computed(() => profile.value?.sectorCode ?? null)
const { breadcrumbs } = useStockPageSeo({ code, shortName: stockShortName, topic: props.topic, titleKeywords: props.titleKeywords, pathSuffix: props.pathSuffix, stock, summary, description, noindex, sectorCode })
</script>

<template>
  <StockPageShell
    class="app-page stock-metric-composition-page"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="topic"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: dataSources, links: footerLinks }"
  >
    <StockQuestionSection
      v-if="metricData?.series && !composition.usable"
      id="stock-metric-composition"
      :question="`${valueTopic}由哪些項目組成？`"
      :answer="emptyText"
    />
    <StockMetricCompositionSection
      v-else-if="metricData?.series"
      :entries="entries"
      :parent-code="metricPage.metricCode"
      :part-codes="partCodes"
      :negated-part-codes="metricPage.negatedPartMetricCodes"
      :timeframe="metricPage.timeframe"
      :topic="valueTopic"
      :short-name="stockShortName"
      :code="code"
    >
      <StockMetricHistoryChartInteractive
        :symbol="code"
        :metric-code="metricPage.metricCode"
        :topic="valueTopic"
        :unit="metricEntry?.unit ?? ''"
        :default-timeframe="metricPage.timeframe"
        :available-timeframes="availableTimeframes"
        :part-codes="partCodes"
        :negated-part-codes="metricPage.negatedPartMetricCodes"
        :part-others="metricPage.partOthers"
        :part-totals="metricPage.partTotals"
        :part-names="partNames"
        :server-entries="entries"
      />
    </StockMetricCompositionSection>
    <StockQuestionSection
      v-else-if="pending"
      id="stock-metric-composition"
      :question="`${valueTopic}由哪些項目組成？`"
      :answer-skeleton="`${stockShortName}2026 Q2 的${valueTopic}為 00.00，其中最大的一項是 00.00（占 00%），其次是 00.00（占 00%）。`"
    >
      <SharedChartCard><div class="app-skeleton app-skeleton--chart" aria-hidden="true" /></SharedChartCard>
    </StockQuestionSection>

    <StockQuestionSection v-if="composition.usable" id="stock-metric-composition-source" question="這些數字是從哪份報表來的？" :answer="`${valueTopic}與各項成分都來自損益表與股利資料，整理自公開資訊觀測站（MOPS）的公司申報；各項加起來等於${valueTopic}的期別才列出來。${unsplitNote}`" />
    <template #guide>
      <StockMetricGuide id-prefix="stock-metric-composition" :topic="metricPage.topic" :definition="[...(definition ? [definition] : []), ...(metricPage.partsNote ? [metricPage.partsNote] : [])]" />
    </template>
  </StockPageShell>
</template>
