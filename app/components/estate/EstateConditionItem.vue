<!-- 電腦打開一組，裡面的一列。圖層有開關：打開就看得到位置，拉桿從預設值開始 -->
<script setup lang="ts">
import { conds, zoned } from '~/utils/estate/homes.ts'
import { renewals, says, used } from '~/utils/estate/store.ts'
import { isLit, lacks, rail, toggle, type Picker, type Tile } from '~/utils/estate/tiles.ts'
import { int, on, renting } from '~/utils/estate/ways.ts'

const { x } = defineProps<{ x: Tile }>()
const plain = computed(() => x.risk || x.price || x.jam)
const layered = computed(() => plain.value || x.id === 'zoning' || conds()[x.id]?.layer)
const lit = computed(() => (plain.value || x.id === 'zoning' ? isLit(x) : x.id in on()))
const slider = computed(() => !plain.value && !x.list && !conds()[x.id]?.flat && (lit.value || !layered.value))
const school = computed(() => /^(el|jr)$/.test(x.id))
const picker = computed(() => x as Picker)
const none = computed(() => lacks(x))
</script>

<template>
  <div class="lay">
    <component :is="layered ? 'label' : 'div'">
      <span><EstateMark :of="x.id" />{{ x.name }}</span>
      <small v-if="none">{{ none }}</small>
      <b v-if="slider" aria-hidden="true" :class="{ none: !used(x.id) }">{{ says(x.id) }}</b>
      <input v-if="layered" :id="`a-${x.id}`" type="checkbox" role="switch" :checked="!!lit" @change="toggle(x)" />
    </component>
    <EstateRoads v-if="x.jam && lit" :x="picker" />
    <EstateConditionOptions v-else-if="x.list && !x.jam && (lit || !layered)" :x="picker" />
    <template v-if="slider">
      <EstateAreaKind v-if="x.id === 'size' && !renting()" />
      <EstateGuestPicker v-if="x.id === 'seen'" />
      <EstateSchoolKind v-if="school" :k="x.id" />
      <EstateSchoolPicker v-if="school && zoned(x.id)" :k="x.id" />
      <EstateConditionRange v-else :key="rail(x.id)" :k="x.id" />
    </template>
    <p v-if="x.id === 'renew' && lit && !none" class="small">2019 年以後核定的 {{ int(renewals()) }} 案，位置是大概的，點一個看細節。</p>
  </div>
</template>
