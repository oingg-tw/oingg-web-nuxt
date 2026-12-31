<!-- 安盈收租：台北市十二區電梯大樓整戶月租的中位數（萬元） -->
<script setup lang="ts">
import { COLORS, rents } from '~/utils/company/data.ts'

const label = `台北市電梯大樓整戶月租的中位數：${rents.towns.map((t) => `${t.name} ${t.value} 萬元`).join('、')}`
</script>

<template>
  <CompanyChartFrame :label="label" :view="rents.view">
    <g stroke="#fff"><path v-for="t in rents.towns" :key="t.name" :fill="COLORS.steps[t.step]" :d="t.d" /></g>
    <text
      v-for="t in rents.towns"
      :key="t.name"
      class="wide"
      :x="t.x.toFixed(1)"
      :y="t.y.toFixed(1)"
      :fill="t.step === 3 ? '#fff' : '#1a1a1a'"
      :style="{ fontSize: `${t.size}px` }"
      font-weight="700"
      >{{ t.value }}</text>
  </CompanyChartFrame>
</template>
