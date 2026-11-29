<script setup lang="ts">
import type { FinancialCard } from '~/utils/financial-profile'

// 金融卡片（/stock/{code}/metrics 最上面，2026-11-29；設計圖 https://claude.ai/artifact/X139So953faKx6cQZr8MY7 的 Main 第 5 版）：淨收益從哪來、
// 金控集團資本適足率（法定下限 100% 畫成參考線，線旁只寫法規字樣）、逾放比與覆蓋率（旗下銀行）、ROE。只寫數字與名稱，說明不放進卡片
const props = defineProps<{ card: FinancialCard, shortName: string }>()

const profile = computed(() => props.card.profile)
const windowText = computed(() => compositionWindow(profile.value))
const rows = computed(() => financialRows(profile.value, props.card.metrics))
const capital = computed(() => groupCapital(profile.value, props.card.metrics))
// 0～200% 的刻度：法定下限 100% 在正中間；超過 200% 畫滿
const capitalWidth = computed(() => (capital.value ? Math.min(100, Math.max(0, capital.value.value / 2)) : 0))
// 哪一季寫在標題列一次：列裡最多的那一季（同樣多取新的），跟它不同的列才另外標——每一列都帶季別，手機上名稱被擠成兩行（2026-11-29）
const quarter = computed(() => {
  const counts = new Map<string, number>()
  for (const period of rows.value.map(row => row.period)) if (period) counts.set(period, (counts.get(period) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null
})
const periodNote = (period: string | null) => (period && period !== quarter.value ? period : null)

const { resolvedMode, color: accentColorName } = useAppTheme()
const parts = computed(() => {
  const colors = [getAccentColor(resolvedMode.value, accentColorName.value), ...getStackLayerColors(resolvedMode.value)]
  return compositionParts(profile.value).map((part, index) => ({ ...part, color: colors[index] ?? colors.at(-1)!, text: `${part.label} ${fixedRateText(part.share)}` }))
})
const drawable = computed(() => compositionDrawable(parts.value))
const partsLegend = computed(() => [{ items: parts.value.map(part => ({ name: part.text, color: part.color, kind: 'bar' as const })) }])
</script>

<template>
  <div class="app-card financial-card">
    <div class="financial-card__head">
      <h3 class="financial-card__title">金融業輪廓</h3>
      <span class="financial-card__meta"><span class="financial-card__tag">{{ financialTag(profile) }}</span><span v-if="quarter">{{ quarter }}</span></span>
    </div>

    <div v-if="parts.length" class="financial-card__block">
      <p class="financial-card__label">淨收益從哪來<template v-if="windowText">（{{ windowText }}）</template></p>
      <template v-if="drawable">
        <SharedChartLegend :groups="partsLegend" />
        <div class="financial-card__bar" role="img" :aria-label="`${shortName}的淨收益組成：${parts.map(part => part.text).join('、')}`">
          <span v-for="part in parts" :key="part.key" :style="{ flexGrow: part.share, background: part.color }" />
        </div>
      </template>
      <!-- 有負的一項（投資、交易與其他是淨收益減前三項）畫不成比例條：只列數字 -->
      <dl v-else class="financial-card__rows">
        <div v-for="part in parts" :key="part.key"><dt>{{ part.label }}</dt><dd>{{ fixedRateText(part.share) }}</dd></div>
      </dl>
    </div>

    <div v-if="capital" class="financial-card__block">
      <p class="financial-card__capital">
        <span>集團資本適足率</span>
        <span><b>{{ fixedRateText(capital.value) }}</b><small v-if="periodNote(capital.period)">{{ periodNote(capital.period) }}</small></span>
      </p>
      <span class="financial-card__track" aria-hidden="true"><span class="financial-card__fill" :style="{ width: `${capitalWidth}%` }" /><span class="financial-card__line" /></span>
      <span class="financial-card__limit">法定下限 100%</span>
    </div>

    <dl v-if="rows.length" class="financial-card__rows">
      <div v-for="row in rows" :key="row.label">
        <dt>{{ row.label }}</dt>
        <dd>{{ row.value }}<small v-if="periodNote(row.period)">{{ periodNote(row.period) }}</small></dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.financial-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.financial-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.financial-card__title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.financial-card__meta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--el-text-color-secondary);
}

/* 類型是一個安靜的標籤：細框、一般字色，不是好壞的顏色 */
.financial-card__tag {
  padding: 2px 10px;
  border: 1px solid var(--el-border-color);
  border-radius: 999px;
  color: var(--el-text-color-regular);
}

.financial-card__block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.financial-card__label {
  margin: 0;
  color: var(--el-text-color-regular);
}

/* 淨收益組成的比例條：段與段之間留 2px 卡片底色（同持股人結構） */
.financial-card__bar {
  display: flex;
  gap: 2px;
  height: 20px;
  margin-top: 2px;
  border-radius: 4px;
  overflow: hidden;
}

.financial-card__capital {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  margin: 0;
  color: var(--el-text-color-regular);
}

.financial-card__capital b {
  font-weight: 600;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.financial-card__capital small,
.financial-card__rows small {
  margin-left: 8px;
  font-size: 0.8125rem;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

/* 0～200% 的條，100% 的法定下限是正中間一條虛線 */
.financial-card__track {
  position: relative;
  display: block;
  height: 12px;
}

.financial-card__track::before {
  content: '';
  position: absolute;
  inset: 4px 0;
  border-radius: 2px;
  background: var(--el-fill-color);
}

.financial-card__fill {
  position: absolute;
  inset: 4px auto 4px 0;
  border-radius: 2px;
  background: var(--el-color-primary);
}

.financial-card__line {
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  border-left: 2px dashed var(--el-text-color-secondary);
}

.financial-card__limit {
  align-self: center;
  font-size: 0.8125rem;
  color: var(--el-text-color-secondary);
}

/* 一列一項：名稱靠左、數字靠右，列與列之間淡線（同建材營造卡片） */
.financial-card__rows {
  margin: 0;
}

.financial-card__rows > div {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  padding: 8px 0;
  border-top: 1px solid var(--app-divider);
}

.financial-card__rows dt {
  color: var(--el-text-color-regular);
}

.financial-card__rows dd {
  margin: 0;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
</style>
