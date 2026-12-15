<script setup lang="ts">
import type { ConstructionCard, ConstructionGroup } from '~/utils/construction-profile'

// 建材營造卡片（/stock/{code}/metrics 最上面，2026-11-29；設計圖 https://claude.ai/artifact/X139So953faKx6cQZr8MY7）：分類的那一組——
// 建商看預收的房地款與存貨、營造看誰先付錢、建材看獲利與存貨；兩邊都有的兩組都放；最後是三類都看的有息負債權益比與負債比率。
// 只寫數字與名稱，說明不放進卡片（使用者同日看 3260 的卡片：「文字太多了 折到第二行就認知負擔略大了」）；哪一季寫在標題列一次
const props = defineProps<{ card: ConstructionCard, shortName: string }>()

const GROUP_LABELS: Record<ConstructionGroup, string> = { developer: '建商', contractor: '營造', materials: '建材' }
const profile = computed(() => props.card.profile)
const groups = computed(() => constructionGroups(profile.value))
const rowsOf = computed(() => Object.fromEntries(groups.value.map(group => [group, groupRows(group, profile.value, props.card.metrics)])) as Partial<Record<ConstructionGroup, ReturnType<typeof groupRows>>>)
const tag = computed(() => groups.value.map(group => GROUP_LABELS[group]).join('＋'))
const quarter = computed(() => {
  const { fiscalYear, fiscalQuarter } = profile.value.subIndustry
  return fiscalYear && fiscalQuarter ? `${fiscalYear} Q${fiscalQuarter}` : null
})
// 跟標題列同一季的不另寫
const periodNote = (period: string | null) => (period && period !== quarter.value ? period : null)

const metric = (code: string) => props.card.metrics[code]
const rateOf = (code: string) => {
  const latest = metric(code)
  return latest?.value == null ? nullReasonShortText(latest?.nullReason ?? null) : fixedRateText(latest.value)
}

// 存貨組成：一期的比例條（同持股人結構的股東類別），配色同組成圖
const { resolvedMode, color: accentColorName } = useAppTheme()
const parts = computed(() => {
  const colors = [getAccentColor(resolvedMode.value, accentColorName.value), ...getStackLayerColors(resolvedMode.value)]
  return inventoryParts(profile.value).map((part, index) => ({ ...part, color: colors[index] ?? colors.at(-1)!, text: `${part.label} ${part.share.toFixed(2)}%` }))
})
const partsLegend = computed(() => [{ items: parts.value.map(part => ({ name: part.text, color: part.color, kind: 'bar' as const })) }])

// 營造：合約資產與合約負債各占總資產，兩條以較大的為滿
const contractBars = computed(() => {
  const rows = [
    { code: 'contractAssetsToAssets', label: '合約資產占總資產' },
    { code: 'contractLiabilitiesToAssets', label: '合約負債占總資產' }
  ].map(row => ({ ...row, value: metric(row.code)?.value ?? null, text: rateOf(row.code) }))
  const full = Math.max(...rows.map(row => row.value ?? 0)) || 1
  return rows.map(row => ({ ...row, width: row.value === null ? 0 : (Math.max(0, row.value) / full) * 100 }))
})
</script>

<template>
  <div class="app-card construction-card">
    <div class="construction-card__head">
      <h3 class="construction-card__title">營建業輪廓</h3>
      <span class="construction-card__meta"><span class="construction-card__tag">{{ tag }}</span><span v-if="quarter">{{ quarter }}</span></span>
    </div>

    <template v-for="group in groups" :key="group">
      <div v-if="group === 'developer'" class="construction-card__group">
        <p class="construction-card__headline">
          <span class="construction-card__big">{{ rateOf('contractLiabilitiesToShareCapital') }}</span>
          <span class="construction-card__caption">合約負債占股本<template v-if="periodNote(metric('contractLiabilitiesToShareCapital')?.period ?? null)">（{{ periodNote(metric('contractLiabilitiesToShareCapital')?.period ?? null) }}）</template></span>
        </p>
        <div v-if="parts.length" class="construction-card__inventory">
          <SharedChartLegend :groups="partsLegend" />
          <div class="construction-card__bar" role="img" :aria-label="`${shortName}的存貨組成：${parts.map(part => part.text).join('、')}`">
            <span v-for="part in parts" :key="part.key" class="app-data-mark" :style="{ flexGrow: part.share, background: part.color }" />
          </div>
        </div>
        <dl class="construction-card__rows">
          <div v-for="row in rowsOf.developer" :key="row.label">
            <dt>{{ row.label }}<template v-if="periodNote(row.period)">（{{ periodNote(row.period) }}）</template></dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>
      </div>

      <div v-else-if="group === 'contractor'" class="construction-card__group">
        <div class="construction-card__compare">
          <div v-for="bar in contractBars" :key="bar.code" class="construction-card__compare-row">
            <span class="construction-card__compare-label">{{ bar.label }}</span>
            <span class="construction-card__track app-data-mark" aria-hidden="true"><span :style="{ width: `${bar.width}%` }" /></span>
            <span class="construction-card__compare-value">{{ bar.text }}</span>
          </div>
          <p v-if="contractRatioText(profile)" class="construction-card__note">{{ contractRatioText(profile) }}</p>
        </div>
        <dl v-if="rowsOf.contractor?.length" class="construction-card__rows">
          <div v-for="row in rowsOf.contractor" :key="row.label">
            <dt>{{ row.label }}<template v-if="periodNote(row.period)">（{{ periodNote(row.period) }}）</template></dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>
      </div>

      <dl v-else class="construction-card__rows">
        <div v-for="row in rowsOf.materials" :key="row.label">
          <dt>{{ row.label }}<template v-if="periodNote(row.period)">（{{ periodNote(row.period) }}）</template></dt>
          <dd>{{ row.value }}</dd>
        </div>
      </dl>
    </template>

    <dl class="construction-card__rows construction-card__rows--shared">
      <div v-for="row in sharedRows(card.metrics)" :key="row.label">
        <dt>{{ row.label }}<template v-if="periodNote(row.period)">（{{ periodNote(row.period) }}）</template></dt>
        <dd>{{ row.value }}</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.construction-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.construction-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.construction-card__title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.construction-card__meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--el-text-color-secondary);
}

/* 類型是一個安靜的標籤：細框、一般字色，不是好壞的顏色 */
.construction-card__tag {
  padding: 2px 10px;
  border: 1px solid var(--el-border-color);
  border-radius: 999px;
  color: var(--el-text-color-regular);
}

.construction-card__group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.construction-card__headline {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  margin: 0;
}

.construction-card__big {
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.construction-card__caption {
  color: var(--el-text-color-secondary);
}

/* 存貨組成的比例條：段與段之間留 2px 卡片底色（同持股人結構） */
.construction-card__bar {
  display: flex;
  gap: 2px;
  height: 20px;
  margin-top: 8px;
  border-radius: 4px;
  overflow: hidden;
}

.construction-card__compare {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.construction-card__compare-row {
  display: grid;
  grid-template-columns: auto minmax(4rem, 1fr) auto;
  align-items: center;
  gap: 12px;
}

.construction-card__compare-label {
  color: var(--el-text-color-regular);
}

.construction-card__track {
  position: relative;
  height: 12px;
  border-radius: 6px;
  background: var(--app-track-bg);
}

.construction-card__track > span {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 6px;
  background: var(--el-color-primary);
}

.construction-card__compare-value {
  text-align: right;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.construction-card__note {
  margin: 0;
  color: var(--el-text-color-secondary);
}

/* 一列一項：名稱靠左、數字靠右（同持股卡片的數字列），列與列之間淡線 */
.construction-card__rows {
  margin: 0;
}

.construction-card__rows > div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  padding: 8px 0;
  border-top: 1px solid var(--app-divider);
}

.construction-card__rows dt {
  color: var(--el-text-color-regular);
}

.construction-card__rows dd {
  margin: 0;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
</style>
