<script setup lang="ts">
import type { MetricsHistoryEntry, MetricsHistoryTimeframe } from '#shared/types/metrics-history'
// 「X 的歷年變化如何？」那一張逐期表，2026-10-01 從 StockMetricDetailPage 抽出來共用
//（「roe 沒有歷年變化的表格又是為什麼? 都補上好嗎?」）。
//
// 那 7 個徽章頁拿到的 series 跟指標頁是同一個端點、同一個形狀（實測 roe 20 期），缺的只是這張表——
// 所以這裡沒有任何徽章專屬的分支，兩個模板傳一樣的東西。
const props = defineProps<{
  entries: MetricsHistoryEntry[]
  metricCode: string
  timeframe: MetricsHistoryTimeframe
  topic: string
  unit: string
  shortName: string
  code: string
  // 上市櫃日（YYYY-MM-DD），只有用到股價的指標（河流圖那幾頁）傳。2026-10-17 6498 久禾光：2025-05-20 才上櫃，之前 7 季財報在 MOPS
  // 有、股價沒有，pbRatio 是 missing_input，原本寫「無法計算」讀起來像資料出錯
  listedOn?: string | null
  // 期間的名字，預設照期別（單季、近四季）。型錄寫了回看期間的（近 1 年、近 8 季，2026-12-22 個股輪廓的組成指標）期別是 Q、數字不是單季，傳期間
  basis?: string
  // 組成畫在指標頁的（partsOnPage，2026-12-08：股東總回饋率、每股營業費用，原本各有一頁組成）：多成分欄。只寫各項加起來等於這一支的期別
  //（metricComposition，同圖），拆不開的寫「－」、底下那一列寫為什麼。只有一項有數字的不加欄：那一欄跟這一支一模一樣（沒買回庫藏股的股東總回饋率）
  partCodes?: string[]
  partNames?: string[]
  negatedPartCodes?: string[]
}>()

// 財報公布（knowledgeDate）在上市櫃日之前、又沒有數值的列不列——那時沒有股價，不管 nullReason 是缺材料還是期數不足（6498 的本益比
// 兩種都有：興櫃時只有半年報，近四季湊不滿）都不可能有值。同日先試過寫「上市櫃前沒有股價」，使用者：「連 上市櫃前沒有股價 這個都
// 別顯示 直接隱藏多餘的row」。這些列都在最舊的那一端，拿掉不會在中間留缺口（中間的缺期照留，2026-10-13）
// 列最新一期往回 5 年（historyTableRows 照日曆算，2026-11-24：伺服器給 20 期，半年報的公司 20 期是六、七年）
const points = computed(() => metricHistoryPoints(historyTableRows(props.entries).reverse(), props.metricCode, props.timeframe).filter(entry =>
  !(props.listedOn && entry.point?.value === null && (entry.point.knowledgeDate ?? '') < props.listedOn)))
const text = computed(() => {
  const list = points.value
  return historyTableText({ ...props, basis: props.basis ?? timeframeLabel(props.timeframe), count: list.length, from: list.length ? periodLabel(list.at(-1)!, props.timeframe) : '', to: list.length ? periodLabel(list[0]!, props.timeframe) : '' })
})
const partTable = computed(() => (props.partCodes ? compositionTableColumns(props.entries, props.metricCode, props.partCodes, props.negatedPartCodes) : null))
const partColumns = computed(() => partTable.value?.columns ?? [])
const splitParts = computed(() => partTable.value?.partsByPeriod ?? new Map<string, number[]>())

// 只有一期時不寫涵蓋期間（同 metricHistoryAnswer 的 < 2 門檻）
const answer = computed(() => (points.value.length < 2 ? null : text.value.answer))

// 連續幾期都因為同一個原因算不出來，合成一列「2021 Q3～2025 Q4（18 期）」（2026-10-21，使用者看 6741 現金轉換循環：「為什麼歷史資料
// 要出現這麼多 "無法計算"」，選了先只合併顯示）。原因照舊放 title；只有一期的照舊一列。期數（答句的「共 N 期」）不變
const rows = computed(() => {
  const groups: (typeof points.value)[] = []
  for (const entry of points.value) {
    const head = groups.at(-1)?.[0]?.point
    if (entry.point?.value === null && head?.value === null && head.nullReason === entry.point.nullReason) groups.at(-1)!.push(entry)
    else groups.push([entry])
  }
  const list = groups.map((group) => {
    const newest = group[0]!
    const label = periodLabel(newest, props.timeframe)
    // 這一期的說明（2026-11-21，使用者 11-12 說「好」）：寫在那一期底下的一整列；併成一列的好幾期寫成一句「這 13 期…」
    const key = `${newest.fiscalYear}-${newest.fiscalQuarter}`
    const parts = group.length === 1 ? splitParts.value.get(key) ?? null : null
    // 拆不開的那一期（有合計、成分加不起來）：成分格是「－」，為什麼寫在底下（數據中台的說明在成分那幾格，同圖的「未拆解」）
    const unsplit = partColumns.value.length > 0 && !parts && newest.point?.value != null
    const texts = unsplit ? periodNoteList([newest.point, ...props.partCodes!.map(code => newest.values[code])], true) : group.length > 1 ? [mergedPeriodNotesText(group.map(entry => entry.point))] : periodNoteList([newest.point])
    return { key, entry: newest, label, texts, parts, period: group.length > 1 ? `${periodLabel(group.at(-1)!, props.timeframe)}～${label}（${group.length} 期）` : label }
  })
  const remarks = tableRemarks(list)
  return list.map((row, index) => ({ ...row, remark: remarks[index] }))
})
</script>

<template>
  <StockQuestionSection v-if="points.length" id="stock-metric-history" :question="text.question" :answer="answer">
    <!-- ssr="history"：指標頁一圖一表的那一張表（scripts/check-stock-pages.mjs 數它） -->
    <SharedTable :label="text.label" ssr="history">
      <thead>
        <tr>
          <th scope="col">期別</th>
          <!-- 名稱長的（企業價值對息稅折舊攤銷前盈餘比）在欄裡折行：表頭預設只在標點斷，320 寬時一欄就超出畫面 -->
          <th scope="col" class="seo-table__num" :class="{ 'seo-table__text': topic.length > 10 }">{{ topic }}{{ unit ? `（${unit}）` : '' }}</th>
          <th v-for="i in partColumns" :key="partCodes![i]" scope="col" class="seo-table__num">{{ partNames?.[i] ?? partCodes![i] }}{{ unit ? `（${unit}）` : '' }}</th>
          <th scope="col">財報公告日</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="{ key, entry, period, remark, parts } in rows" :key="key">
          <tr>
            <th scope="row">{{ period }}</th>
            <td class="seo-table__num" :title="entry.point ? nullReasonTitle(entry.point, metricCode) : undefined">{{ metricCellText(entry.point, '') }}</td>
            <td v-for="i in partColumns" :key="partCodes![i]" class="seo-table__num">{{ parts ? metricCellText({ value: parts[i]!, nullReason: null }, '') : '－' }}</td>
            <!-- 算不出數值的列不寫財報公告日（2026-10-17「沒上市 那為什麼會有資料時間?」）：那個日期是分母的財報公布日，不是這個數字的 -->
            <td>{{ entry.point?.value != null ? entry.point.knowledgeDate ?? '－' : '－' }}</td>
          </tr>
          <tr v-if="remark" class="seo-table__remark">
            <td :colspan="3 + partColumns.length"><span class="seo-table__remark-text">{{ remark }}</span></td>
          </tr>
        </template>
      </tbody>
    </SharedTable>
  </StockQuestionSection>
</template>

