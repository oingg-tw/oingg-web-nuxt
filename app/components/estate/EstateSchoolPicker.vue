<!-- 看學區的時候選哪一所。手機是一排左右滑的，電腦用選單；點地圖上的「小」「中」也可以 -->
<script setup lang="ts">
import { survey } from '~/utils/estate/go.ts'
import { LAYERS, attending } from '~/utils/estate/homes.ts'
import { inside, phone, schools, unzoned } from '~/utils/estate/store.ts'
import { attend } from '~/utils/estate/tiles.ts'
import type { Level } from '~/utils/estate/types.ts'
import { int, renting } from '~/utils/estate/ways.ts'

const { k } = defineProps<{ k: string }>()
const list = computed(() => schools(k))
const now = computed(() => attending(k))
const brief = (s: string) => s.replace(/\(?(國小|國中|國中部|國小部)\)?$/, '') // 都是國小（國中），手機不用每一個都寫
const choose = (e: Event) => {
  const id = (e.target as HTMLInputElement).value
  attend(k, id)
  if (id) survey(k as Level, id)
}
const row = useTemplateRef('row')
const seek = () => {
  const s = row.value
  const i = s?.querySelector<HTMLElement>(':checked')?.parentElement
  if (s && i) s.scrollLeft = i.offsetLeft - (s.clientWidth - i.offsetWidth) / 2
}
onMounted(seek)
watch([now, list], seek, { flush: 'post' })
</script>

<template>
  <p v-if="!list.length" class="small">{{ inside() && unzoned(k) ? '這裡沒有資料' : '放大到一區，再選學校' }}</p>
  <div v-else-if="phone()" ref="row" class="seg guests" role="radiogroup" :aria-label="`哪一所${LAYERS[k]![0]}`">
    <label><input type="radio" :name="`s-${k}`" value="" :checked="!now" @change="choose" />不限</label>
    <label v-for="{ id, name } in list" :key="id">
      <input type="radio" :name="`s-${k}`" :value="id" :checked="id === now" @change="choose" />{{ brief(name) }}</label>
  </div>
  <select v-else class="from" :aria-label="`哪一所${LAYERS[k]![0]}`" :value="now" @change="choose">
    <option value="">選一所，或點地圖上的「{{ LAYERS[k]![1] }}」</option>
    <option v-for="{ id, name, n } in list" :key="id" :value="id">{{ name }}{{ n === null ? '' : `（${int(n)} 個${renting() ? '門牌' : '社區'}）` }}</option>
  </select>
</template>
