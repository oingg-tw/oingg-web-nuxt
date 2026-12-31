<!-- 幾種房子（或土地）比多少：一列一條。list 是 [名字, 幾筆, 數字, 看幾年]，不到 10 筆的不畫 -->
<script setup lang="ts">
import { FEW, int } from '~/utils/estate/ways.ts'

const { list, least = 2 } = defineProps<{ title: string; list: [name: string, count: number, value: number, years?: number][]; least?: number }>()
const shown = computed(() => list.filter((x) => x[1] >= FEW))
const top = computed(() => Math.max(...shown.value.map((x) => x[2])))
const old = computed(() =>
  shown.value
    .filter((x) => x[3] === 3)
    .map((x) => x[0])
    .join('、')
)
</script>

<template>
  <template v-if="shown.length >= least">
    <figure>
      <figcaption>{{ title }}</figcaption>
      <div class="kinds">
        <template v-for="[name, , v] in shown" :key="name">
          <span>{{ name }}</span>
          <i :style="{ width: `${(v / top) * 100}%` }" /><b>{{ int(v) }}</b>
        </template>
      </div>
    </figure>
    <p v-if="old" class="small">{{ old }}一年不到 {{ FEW }} 份租約，取近三年的。</p>
  </template>
</template>
