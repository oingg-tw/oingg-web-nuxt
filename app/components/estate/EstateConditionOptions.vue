<!-- 用選的條件：一排按鈕，選了才在底下（手機在旁邊）寫一句說明 -->
<script setup lang="ts">
import { update } from '~/utils/estate/found.ts'
import { about } from '~/utils/estate/go.ts'
import { TONE } from '~/utils/estate/map/draw.js'
import { phone } from '~/utils/estate/store.ts'
import { guide, type Picker } from '~/utils/estate/tiles.ts'
import { APART, MAYBE, from, siteOf } from '~/utils/estate/ways.ts'

const { x } = defineProps<{ x: Picker }>()
const HINT: Record<string, string> = {
  reg: MAYBE,
  type: `離最近的門牌 ${APART} 公尺以上。用門牌的位置算的，不是保證。`,
  crowd: '拿掉登錄過同一層 3 戶以上的門號。沒看到的不代表戶數少。',
  org: '實價登錄寫的，有也不一定有警衛。',
  zoning: '分區圖僅供參考，以公告的都市計畫書圖為準。'
}
const small = computed(phone)
const says = computed(() => (x.id === 'type' ? String(x.now).includes('d') : small.value || !!x.now) && HINT[x.id])
const chosen = (v: string | number) => (x.multi && v ? String(x.now).includes(String(v)) : String(v) === String(x.now))
function choose(e: Event) {
  const box = e.target as HTMLInputElement
  x.set(box.value)
  update()
  nextTick(() => {
    box.checked = chosen(box.value)
  }) // 「不限」已經是選著的，再按一次瀏覽器會自己把它取消
}
</script>

<template>
  <div class="seg" :role="x.multi ? 'group' : 'radiogroup'" :aria-label="x.name">
    <label v-for="[v, text] in x.list" :key="v">
      <input :type="x.multi ? 'checkbox' : 'radio'" :name="`e-${x.id}`" :value="v" :checked="chosen(v)" @change="choose" /><i v-if="x.id === 'zoning' && v" class="bar" :style="{ '--a': TONE.ZONE[+v - 1]![0], '--b': TONE.ZONE[+v - 1]![1] }" />{{ text }}</label>
  </div>
  <NuxtLink v-if="x.id === 'mode'" class="brief" :to="`/${siteOf(from())}/rules${guide().law}`">{{ guide().brief }} ›</NuxtLink>
  <template v-else-if="says">
    <p v-if="!small" class="small">{{ says }}</p>
    <NuxtLink v-else-if="x.id === 'reg'" class="brief" :to="`/${siteOf(from())}/rules#reg`">不是保證 ›</NuxtLink>
    <button v-else type="button" class="brief" @click="about(x.id)">
      <template v-if="x.id === 'type'">不是<wbr />保證</template><template v-else>怎麼看</template> ›
    </button>
  </template>
</template>
