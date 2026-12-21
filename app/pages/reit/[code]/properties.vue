<script setup lang="ts">
import type { ReitProperty } from '#shared/types/screener-detail'

// REITs 面向：標的不動產（2026-10-30，數據中台 3a8fd18 的 properties）。一筆一列，不加總：各筆的估價日不一定相同。
// 面積與估價是結構化欄位（業務中台 055b7f2：坪數、估價機構／金額／估價日）
const reitData = await useReit()
const { code, reit, shortName } = reitData

const properties = computed(() => reit.value?.properties ?? [])
// 要對照的只有估價，其他接在名稱底下（2026-12-22，使用者的表格設計）：原本七欄，長句擠在窄格子裡，手機要左右捲。備註只寫估價日的不列（跟估價重複）
const detailLines = (property: ReitProperty): string[] => [
  [property.propertyType, property.areaPing == null ? null : `${groupThousands(property.areaPing)} 坪`].filter(Boolean).join('・'),
  [property.address, property.floors].filter(Boolean).join('・'),
  property.note && !property.note.startsWith('估價日期') ? property.note : ''
].filter(Boolean)

const answer = computed(() => {
  if (!reit.value) return null
  if (!properties.value.length) return `目前沒有${shortName.value}（${code.value}）的標的不動產資料。`
  // 原文的「無」（01010T 有一筆）是沒有分類，不算一種類型；表格照原文列
  const types = [...new Set(properties.value.map(property => property.propertyType).filter(type => type && type !== '無'))]
  return `${shortName.value}（${code.value}）公告的標的不動產共 ${properties.value.length} 筆${types.length ? `，類型有${types.join('、')}` : ''}。`
})
</script>

<template>
  <ReitPage :reit-data="reitData" facet="properties" :description="answer">
    <StockQuestionSection id="reit-properties" :question="`${shortName}（${code}）持有哪些不動產？`" :answer="answer">
      <SharedTable v-if="properties.length" :label="`${shortName}的標的不動產`" :caption="`${shortName} ${code} 的標的不動產：名稱、類型、面積、地址、樓層與估價金額`" table-class="reit-properties__table">
        <thead>
          <tr>
            <th scope="col">不動產</th>
            <th scope="col" class="seo-table__num">估價金額</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(property, index) in properties" :key="index">
            <th scope="row" class="seo-table__text seo-table__name reit-properties__name">
              {{ property.name ?? '－' }}
              <span v-for="line in detailLines(property)" :key="line" class="seo-table__sub">{{ line }}</span>
            </th>
            <td class="seo-table__num">
              <template v-for="item in property.appraisals" :key="item.appraiser">
                {{ formatMoney(item.appraisalValueNtd) }}<span class="seo-table__sub">{{ [item.appraiser, item.appraisalDate].filter(Boolean).join('・') }}</span>
              </template>
              <template v-if="!property.appraisals.length">－</template>
            </td>
          </tr>
        </tbody>
      </SharedTable>
      <p class="hub-answer">以上整理自公開資訊觀測站的公告（面積換算成坪），面積、估價金額與估價機構以受託機構的正式公告為準。</p>
    </StockQuestionSection>
  </ReitPage>
</template>

<style scoped>
/* 名稱欄可以比全站的 9em 窄一點：320 寬的手機，估價公司與日期（不折行）才放得下 */
.reit-properties__table .reit-properties__name {
  min-width: 7em;
}
</style>
