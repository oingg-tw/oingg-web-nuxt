<!-- 國小、國中看走路幾分鐘，還是看學區。那裡沒有公布學區的，學區按不下去 -->
<script setup lang="ts">
import { LAYERS, zoned } from '~/utils/estate/homes.ts'
import { unzoned } from '~/utils/estate/store.ts'
import { zoneBy } from '~/utils/estate/tiles.ts'

const { k } = defineProps<{ k: string }>()
</script>

<template>
  <div class="seg" role="radiogroup" :aria-label="`${LAYERS[k]![0]}看什麼`">
    <label><input type="radio" :name="`z-${k}`" value="walk" :checked="!zoned(k)" @change="zoneBy(k, false)" />走路</label>
    <label><input type="radio" :name="`z-${k}`" value="zone" :checked="!!zoned(k)" :disabled="unzoned(k) && !zoned(k)" @change="zoneBy(k, true)" />學區<small v-if="unzoned(k)">沒有資料</small></label>
  </div>
</template>
