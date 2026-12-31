<!-- 安盈轉租：簽約花掉裝修，之後每個月剩一點，第幾個月回本。跟安盈轉租的試算同一個算式 -->
<script setup lang="ts">
import { COLORS, f1, payback } from '~/utils/company/data.ts'

const { width, height, text } = defineProps<{ width: number; height: number; text?: boolean }>()
const { months, back, start, end, mid } = payback
const left = text ? 40 : 2
const right = width - (text ? 14 : 8)
const top = text ? 14 : 6
const base = height - (text ? 28 : 6)
const x = (n: number) => f1(left + (n / months) * (right - left))
const y = (won: number) => f1(base - ((won - start) / (end - start)) * (base - top))
</script>

<template>
  <CompanyChartFrame :label="`例子：簽約先花 ${-start / 1e4} 萬元裝修，每個月剩一點，第 ${back} 個月回本，3 年租約到期剩 ${f1(end / 1e4)} 萬元`" :view="`0 0 ${width} ${height}`">
    <rect :x="left" :y="y(0)" :width="f1(right - left)" :height="f1(base - y(0))" :fill="COLORS.soft" opacity="0.45" />
    <path :d="`M${left},${y(0)}H${right}`" :stroke="COLORS.muted" stroke-width="1.5" />
    <path fill="none" :stroke="COLORS.ink" :stroke-width="text ? 2.5 : 2" :d="`M${x(0)},${y(start)}L${x(months)},${y(end)}`" />
    <circle :cx="x(back)" :cy="y(mid)" :r="text ? 5 : 4.5" :fill="COLORS.ink" />
    <template v-if="text">
      <text v-for="won in [1e5, 0, -1e5]" :key="won" :x="left - 8" :y="f1(y(won) + 4.5)" text-anchor="end">{{ won < 0 ? '−' : '' }}{{ Math.abs(won) / 1e4 }}</text>
      <text :x="f1(x(back) + 8)" :y="f1(y(0) + 22)" text-anchor="start" :fill="COLORS.ink" font-weight="700">第 {{ back }} 個月回本</text>
      <text :x="left" :y="height - 6" text-anchor="start">簽約</text>
      <text v-for="year in [1, 2, 3]" :key="year" :x="x(year * 12)" :y="height - 6" :text-anchor="year === 3 ? 'end' : 'middle'">{{ year }} 年</text>
    </template>
  </CompanyChartFrame>
</template>
