<!-- 安盈選股：一年裡每個月有幾檔除權息。電腦的寫數字（text），手機的圖小到讀不出來就不寫 -->
<script setup lang="ts">
import { COLORS, dividends, f1 } from '~/utils/company/data.ts'

const { width, height, text } = defineProps<{ width: number; height: number; text?: boolean }>()
const { year, counts } = dividends
const max = Math.max(...counts)
const top = text ? 24 : 0
const base = height - (text ? 28 : 0)
const step = width / 12
const bar = step * 0.64
const months = counts.map((count, i) => ({ count, hot: count === max, x: step * (i + 0.5), high: (count / max) * (base - top) }))
const label = `${year} 年每個月的除權息檔數：${counts.map((n, i) => `${i + 1} 月 ${n} 檔`).join('、')}`
</script>

<template>
  <CompanyChartFrame :label="label" :view="`0 0 ${width} ${height}`">
    <template v-for="({ count, hot, x, high }, i) in months" :key="i">
      <rect :x="f1(x - bar / 2)" :y="f1(base - high)" :width="f1(bar)" :height="f1(high)" rx="2.5" :fill="hot ? COLORS.ink : COLORS.soft" />
      <template v-if="text">
        <text :x="f1(x)" :y="f1(base - high - 8)" :fill="hot ? COLORS.ink : undefined" :font-weight="hot ? 700 : undefined">{{ count }}</text>
        <text :x="f1(x)" :y="height - 6">{{ i + 1 }}</text>
      </template>
    </template>
  </CompanyChartFrame>
</template>
