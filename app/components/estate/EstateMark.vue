<!-- 條件名字前面的小圖：設施是一個字，災害跟地圖上畫的一樣。沒有小圖的條件什麼都不畫 -->
<script setup lang="ts">
import { LAYERS } from '~/utils/estate/homes.ts'
import { TONE } from '~/utils/estate/map/draw.js'
import { renting } from '~/utils/estate/ways.ts'

const { of } = defineProps<{ of: string }>()
const { DEEP, RED, HATCH, SINK } = TONE
const RISK: Record<string, [tone: string[], look: string]> = {
  flood: [DEEP[2]!, ''],
  wet: [DEEP[4]!, 'pt'],
  fault: [RED, 'area'],
  slide: [HATCH, 'hz'],
  sink: [SINK, 'fade'],
  salt: [RED, 'dia']
}
const sign = computed(() => LAYERS[of]?.slice(1) ?? { jam: ['塞', '#c2410c'], price: [renting() ? '租' : '價', 'var(--accent)'] }[of])
const risk = computed(() => RISK[of])
</script>

<template>
  <i v-if="of === 'spot'" class="glyph price" />
  <i v-else-if="sign" class="glyph" :style="{ background: sign[1], color: of === 'price' ? 'var(--on-accent)' : undefined }" aria-hidden="true">{{
    sign[0]
  }}</i>
  <i v-else-if="risk" :class="risk[1]" :style="{ '--a': risk[0][0], '--b': risk[0][1], '--o': '55%' }" />
</template>
