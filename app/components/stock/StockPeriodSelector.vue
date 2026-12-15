<script setup lang="ts">
import { Document } from '@element-plus/icons-vue'
import type { StatementPeriod } from '#shared/types/financial-statement'

const props = defineProps<{ symbol: string }>()
// 一張都沒申報過的公司沒有預設的期別：兩個選單空著，也沒有原文可以開
const period = defineModel<StatementPeriod | null>({ required: true })

// MOPS's own server-rendered financial-statement page — no filing-date lookup needed (unlike
// doc.twse.com.tw's PDF-direct-link pattern, which needs the exact 申報年月 nobody stores).
// Confirmed live by oingg-twse-ts 2026-09-06 against a real symbol/period (2330, 2025 Q4) —
// SYEAR is the WESTERN year.
// REPORT_ID=C is the 合併財報 (consolidated) code; no individual-statement code confirmed yet.
const reportUrl = computed(
  () => period.value && `https://mopsov.twse.com.tw/server-java/t164sb01?step=1&CO_ID=${props.symbol}&SYEAR=${period.value.year}&SSEASON=${period.value.quarter}&REPORT_ID=C`
)

// 近 10 年，跟站上圖表最長的一檔一樣
const currentYear = new Date().getFullYear()
const YEAR_OPTIONS = Array.from({ length: 10 }, (_, i) => currentYear - i)
const QUARTER_OPTIONS = [
  { value: 1, label: '第一季' },
  { value: 2, label: '第二季' },
  { value: 3, label: '第三季' },
  { value: 4, label: '第四季' },
  { value: 'year', label: '全年' }
]
const pick = (change: Partial<StatementPeriod>) => {
  period.value = { year: currentYear, quarter: 1, ...period.value, ...change }
}
const pickQuarter = (value: number | 'year') => pick(value === 'year' ? { quarter: 4, fullYear: true } : { quarter: value, fullYear: false })
</script>

<template>
  <div class="stock-period-selector">
    <span class="stock-period-selector__label">查看期別</span>
    <el-select :model-value="period?.year" class="stock-period-selector__year" aria-label="年度" @update:model-value="year => pick({ year })">
      <el-option v-for="option in YEAR_OPTIONS" :key="option" :value="option" :label="`${option}年`" />
    </el-select>
    <el-select :model-value="period?.fullYear ? 'year' : period?.quarter" class="stock-period-selector__quarter" aria-label="季別" @update:model-value="pickQuarter">
      <el-option v-for="option in QUARTER_OPTIONS" :key="option.value" :value="option.value" :label="option.label" />
    </el-select>
    <el-button v-if="reportUrl" tag="a" :href="reportUrl" target="_blank" rel="noopener" :icon="Document" title="在 MOPS 開啟原始財報">
      開啟財報原文（另開新視窗）
    </el-button>
  </div>
</template>

<style scoped>
.stock-period-selector {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.stock-period-selector__label {
  font-size: 1rem;
  color: var(--el-text-color-secondary);
}

.stock-period-selector__year {
  width: 100px;
}

.stock-period-selector__quarter {
  width: 100px;
}
</style>
