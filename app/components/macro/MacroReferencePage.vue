<script setup lang="ts">
import type { MacroPageData } from '#shared/types/hub'
import type { MacroPageDefinition } from '#shared/utils/macro-pages'

// 總經的參考序列頁（2026-11-24，使用者 11-23：總經頁加回來、不疊大盤）：最新一期一句話、走勢圖（近N年與自訂區間）、這一頁自己的第二段
//（M2 組成、CPI 分項、各需求項目、貨品別、海關進出口、住宅建照）、近 5 年的逐期表、定義與出處。只寫數字是什麼，不寫對股市的解讀
const props = defineProps<{ page: MacroPageDefinition; data: MacroPageData }>()

const { unit } = props.page
const perYear = props.page.quarterly ? 4 : 12
const points = computed(() => trimEmptyEnds(props.data.series, point => props.page.series.some(spec => point.values[spec.key] != null)))
const latest = computed(() => points.value.at(-1) ?? null)
const answer = computed(() => macroSectionAnswer(props.page, latest.value))
// 外銷訂單的貨品別：11 類加起來小於總額（來源沒有列出其餘的貨品），占比用總額當分母，不湊一列「其他」
const goodsAnswer = computed(() => {
  const [first, second] = props.data.exportGoods ?? []
  const total = latest.value?.values[props.page.series[0]!.key]
  if (!first?.amount || !second?.amount || !total) return ''
  return `${latest.value!.period} 最大的兩類是${first.name}和${second.name}，合計占全部訂單的 ${Math.round((first.amount + second.amount) / total * 100)}%。`
})
// 逐期表的欄：每一支序列，有變動率的多一欄
const columns = props.page.series.flatMap(spec => [
  { key: spec.key, name: `${spec.name}${unit ? `（${unit}）` : ''}`, digits: props.page.digits },
  ...(spec.change ? [{ key: spec.change.key, name: `${spec.change.name}（%）`, digits: 2 }] : [])
])

// 逐期表：最近 12 個月或 8 季，新的在上（月資料 5 年是 60 列，表比圖還長；更早的看圖的自訂區間）
const tableCount = props.page.quarterly ? 8 : 12
const tableRows = computed(() => [...points.value].reverse().slice(0, tableCount))
const tableHeading = props.page.quarterly ? '最近 8 季' : '最近 12 個月'
const cadence = props.page.quarterly ? '每季一期' : '每月一期'

// 資料集名稱太長時（GDP 那一個有 30 個字），描述只寫機關：照長度截斷會把整段出處截掉，剩不到 60 字。完整的出處在頁面最後
function metaDescription(): string {
  const lead = `${answer.value}${props.page.titleKeywords}的歷年走勢與${tableHeading}的數字，${cadence}，資料來源：`
  const full = `${lead}${props.page.source}。`
  return clampDescription(full) === full ? full : clampDescription(`${lead}${props.page.source.split('（')[0]}。`)
}

const breadcrumbs = [
  { label: '首頁', to: '/macro' },
  { label: props.page.label ?? props.page.topic, to: macroPagePath(props.page.slug) }
]
useHubPageSeo({
  title: props.page.titleKeywords,
  description: metaDescription,
  path: macroPagePath(props.page.slug),
  breadcrumbs
})
</script>

<template>
  <div class="app-page app-page--compact macro-page">
    <h1 class="app-page__title">{{ page.titleKeywords }}</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <MacroNav />

    <MacroSeriesSection id="latest" :section="page" :points="data.series" :per-year="perYear" />

    <section v-if="data.exportGoods?.length && latest" class="stock-page-section" aria-labelledby="macro-goods-heading">
      <h2 id="macro-goods-heading" class="stock-page-section__title">訂單主要是哪些貨品？</h2>
      <p v-if="goodsAnswer" class="hub-answer">{{ goodsAnswer }}</p>
      <SharedTable :label="`${latest.period} 外銷訂單的貨品別`">
        <thead>
          <tr>
            <th scope="col">貨品</th>
            <th scope="col" class="seo-table__num">億美元</th>
            <th scope="col" class="seo-table__num">年增（%）</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in data.exportGoods" :key="item.code">
            <th scope="row" class="seo-table__text">{{ item.name }}</th>
            <td class="seo-table__num">{{ macroNumberText(item.amount, 1) }}</td>
            <td class="seo-table__num">{{ macroNumberText(item.yoyChangePct) }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </section>
    <MacroSeriesSection v-if="page.second && data.second?.length" id="second" :section="page.second" :points="data.second" :per-year="perYear" />
    <MacroCompositionSection v-if="data.composition?.length" :rows="data.composition" />
    <template v-if="data.cpiItems?.length">
      <MacroCpiItemsSection :items="data.cpiItems" />
      <MacroCpiItemsSection ten-year :items="data.cpiItems" />
    </template>
    <MacroGdpComponentsSection v-if="data.gdpComponents?.length" :components="data.gdpComponents" />

    <section v-if="tableRows.length" class="stock-page-section" aria-labelledby="macro-table-heading">
      <h2 id="macro-table-heading" class="stock-page-section__title">{{ tableHeading }}的{{ page.topic }}</h2>
      <SharedTable caption-visible :label="`${page.topic}逐期數據`" :caption="`${page.topic}（由新到舊，${cadence}）`">
        <thead>
          <tr>
            <th scope="col">期別</th>
            <th v-for="column in columns" :key="column.key" scope="col" class="seo-table__num">{{ column.name }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in tableRows" :key="row.period">
            <th scope="row">{{ row.period }}</th>
            <td v-for="column in columns" :key="column.key" class="seo-table__num">{{ macroNumberText(row.values[column.key], column.digits) }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </section>

    <StockMetricGuide id-prefix="macro" :topic="page.topic" :definition-question="`${page.topic}是什麼？`" :definition="page.guide ?? []" />
    <SharedOpenDataSource :source="page.source" />
  </div>
</template>
