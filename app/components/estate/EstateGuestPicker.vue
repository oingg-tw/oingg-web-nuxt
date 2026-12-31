<!-- 外國客景點看哪一種旅客。手機是一排左右滑的，跟國道塞車選時段同一種（使用者 2026-12-30：「下拉選單放在那邊好醜」）；電腦夠寬，用選單 -->
<script setup lang="ts">
import { guest } from '~/utils/estate/cities.ts'
import { guests, phone, ranking, ui } from '~/utils/estate/store.ts'
import { int, state } from '~/utils/estate/ways.ts'

const list = computed(() => (ui.visitors ? guests() : []))
const row = useTemplateRef('row')
const choose = (e: Event) => guest((e.target as HTMLInputElement).value)
onMounted(() => {
  const s = row.value
  const i = s?.querySelector<HTMLElement>(':checked')?.parentElement
  if (s && i) s.scrollLeft = i.offsetLeft - (s.clientWidth - i.offsetWidth) / 2
})
</script>

<template>
  <p v-if="!ui.visitors" class="small">{{ ui.missed ? '沒有載入，請再按一次' : '讀取中' }}</p>
  <div v-else-if="phone()" ref="row" class="seg guests" role="radiogroup" aria-label="哪一種旅客">
    <label v-for="{ i, name } in list" :key="i">
      <input type="radio" name="guest" :value="i" :checked="i === state.block.land" @change="choose" />{{ name }}</label>
  </div>
  <div v-else class="whom">
    <label for="guest">哪一種旅客</label><NuxtLink class="brief" :to="ranking()">看排行 ›</NuxtLink>
    <select id="guest" class="from" :value="state.block.land" @change="choose">
      <option v-for="{ i, name, n } in list" :key="i" :value="i">{{ name }}（{{ int(n) }} 人）</option>
    </select>
  </div>
</template>
