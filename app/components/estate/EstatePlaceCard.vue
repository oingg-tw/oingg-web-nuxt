<!-- 選到的地方的細節：電腦蓋在清單上，手機蓋整頁。收租的頁多一個「算一算」 -->
<script setup lang="ts">
import { nth, queue } from '~/utils/estate/found.ts'
import { close, goBack } from '~/utils/estate/go.ts'
import { leasing } from '~/utils/estate/homes.ts'
import { W, called, isHome, phone, ui } from '~/utils/estate/store.ts'
import type { Home, Town } from '~/utils/estate/types.ts'
import { state } from '~/utils/estate/ways.ts'

const { t } = defineProps<{ t?: Town | Home }>()
const TABS = { area: '這一區', sum: '算一算' }
const town = computed(() => (t && !isHome(t) ? t : null))
const home = computed(() => (t && isHome(t) ? t : null))
const place = computed(() => {
  void ui.tick
  const l = queue()
  return t && nth(t, l, l.indexOf(t))
})
const tabs = computed(() => !!town.value && !!W().fields)
const tab = computed(() => (tabs.value ? state.tab : 'area'))
</script>

<template>
  <section class="card" :class="{ open: phone() && t }" aria-label="選到的地方，細節" :hidden="!t">
    <template v-if="t">
      <header v-if="phone()" class="gut">
        <h2 tabindex="-1">{{ called(t) }}</h2>
        <button type="button" class="x" aria-label="關閉" @click="goBack">×</button>
      </header>
      <template v-else>
        <header class="gut">
          <button type="button" class="x list-back" @click="close">清單</button><small class="nth">{{ place }}</small>
          <EstateStepper :t="t" />
        </header>
        <h2 class="gut" tabindex="-1">{{ called(t) }}</h2>
      </template>
      <div v-if="tabs" class="gut">
        <div class="seg" role="radiogroup" aria-label="看什麼">
          <label v-for="(name, k) in TABS" :key="k"><input v-model="state.tab" type="radio" name="tab" :value="k" />{{ name }}</label>
        </div>
      </div>
      <div :key="`${state.sel} ${tab}`" class="pane gut" tabindex="0" role="group" :aria-label="TABS[tab]">
        <template v-if="home"><EstateLeaseFacts v-if="leasing()" :g="home" /><EstateHomeFacts v-else :g="home" /></template>
        <EstateCalculator v-else-if="tab === 'sum'" :t="town!" />
        <EstateTownFacts v-else :t="town!" />
      </div>
    </template>
  </section>
</template>
