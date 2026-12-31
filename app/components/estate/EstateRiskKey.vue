<!-- 一種災害的顏色怎麼看。電腦寫在圖例，手機寫在底下那張；line 是只要第幾行（手機放不下就從最後一行拿掉） -->
<script setup lang="ts">
import { TONE } from '~/utils/estate/map/draw.js'
import { hazard } from '~/utils/estate/store.ts'

const { of, line } = defineProps<{ of: string; line?: number }>()
const { DEEP, RED, HATCH, SINK, SUNK } = TONE
const paint = ([a, b]: string[], o?: string) => ({ '--a': a, '--b': b, '--o': o })
const FLOOD = ['0.3', '0.5', '1', '2', '3\u00A0以上']
const SINKING = ['1～2', '2～3', '3\u00A0以上']
const here = computed(hazard)
const past = computed(() => (here.value?.taipei ? '1991～2026' : '2004～2016'))
</script>

<template>
  <template v-if="of === 'flood'"
    >淹水幾公尺
    <template v-for="(v, i) in FLOOD" :key="v">
      <span><i :style="paint(DEEP[i]!)" />{{ v }}</span>{{ ' ' }}</template>
    </template>
  <!-- 看全台的那張圖沒有寫幾年，點和範圍合成一張 -->
  <template v-else-if="of === 'wet' && !here">
    <i class="pt" :style="paint(DEEP[4]!)" />五年內淹過的地方・<i class="past" :style="paint(DEEP[4]!)" />2004～2016 年淹過的範圍（台北市 1991～2026
    年）</template>
  <template v-else-if="of === 'wet'">
    <template v-if="line !== 1"
      >五年裡淹過幾年 <span><i class="pt" :style="paint(DEEP[4]!)" />1 年</span>{{ ' ' }}<span><i class="pt n" :style="paint(DEEP[4]!)">3</i>3 年</span>
    </template>
    <template v-if="line !== 0 && here?.been">
      <br v-if="line === undefined" /><i class="past" :style="paint(DEEP[4]!)" />{{ past }} 年淹過的範圍</template>
  </template>
  <template v-else-if="of === 'fault'">
    <i class="area" :style="paint(RED)" />活動斷層地質敏感區{{ here?.faults ? `：${here.faults.join('、')}` : '' }}</template>
  <template v-else-if="of === 'slide'"><i class="hz" :style="paint(HATCH)" />山崩與地滑地質敏感區</template>
  <template v-else-if="of === 'sink'"
    >一年下陷幾公分
    <template v-for="(v, i) in SINKING" :key="v">
      <span><i class="fade" :style="paint(SINK, `${SUNK[i]! * 100}%`)" />{{ v }}</span>{{ ' ' }}</template>
    </template>
  <template v-else><i class="dia" :style="paint(RED)" />台北市列管的，沒列的不代表不是</template>
</template>
