<script setup lang="ts">
import type { LoanInput } from '~/utils/my-loans'

// 安盈選貸的數字欄位：名稱（帶單位）在上、輸入框在下。原生的 number：手機跳數字鍵盤，沒有加減鈕
defineProps<{ label: string; step?: number; max?: number; disabled?: boolean }>()
const model = defineModel<LoanInput>({ required: true })
</script>

<template>
  <label class="loan-number-field">
    <span>{{ label }}</span>
    <input v-model.number="model" type="number" inputmode="decimal" min="0" :max="max" :step="step ?? 'any'" class="app-input" :disabled="disabled">
  </label>
</template>

<style scoped>
.loan-number-field {
  display: grid;
  gap: 4px;
  align-content: end;
  min-width: 0;
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

.app-input {
  width: 100%;
  appearance: textfield;
  font-size: 1rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;

  &::-webkit-inner-spin-button {
    appearance: none;
  }
}
</style>
