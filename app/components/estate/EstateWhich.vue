<!-- 兩張試算的「換一間」：縣市、鄉鎮、哪一種房子、幾房。在租來再分租那一頁多一個分租成什麼 -->
<script setup lang="ts">
import type { Kind } from '~/utils/estate/types.ts'
import { ROOMS, TYPES } from '~/utils/estate/ways.ts'

interface Place {
  at: string
  k: Kind
  n: number
  as: 'r' | 'g'
}
const { place, spots, rooms } = defineProps<{ place: Place; spots: [county: string, towns: [name: string, slug: string][]][]; says: string; rooms?: boolean }>()
const emit = defineEmits<{ change: [Partial<Place>] }>()
const here = computed(() => spots.find(([, l]) => l.some(([, slug]) => slug === place.at)) ?? spots[0]!)
const set = (key: keyof Place) => (e: Event) => {
  const { value } = e.target as HTMLInputElement
  emit('change', { [key]: key === 'n' ? +value : value })
}
const move = (e: Event) => emit('change', { at: spots.find(([c]) => c === (e.target as HTMLSelectElement).value)![1][0]![1] })
const beds = rooms ? [2, 3, 4] : [1, 2, 3, 4]
</script>

<template>
  <details class="which">
    <summary>
      <span>{{ says }}</span><b>換一間</b>
    </summary>
    <div>
      <label
        >縣市<select class="from" :value="here[0]" @change="move">
          <option v-for="[c] in spots" :key="c">{{ c }}</option>
        </select>
      </label>
      <label
        >鄉鎮市區<select class="from" :value="place.at" @change="set('at')($event)">
          <option v-for="[name, slug] in here[1]" :key="slug" :value="slug">{{ name }}</option>
        </select>
      </label>
      <fieldset class="seg" @change="set('k')($event)">
        <legend class="vh">哪一種房子</legend>
        <label v-for="(name, k) in TYPES" :key="k"><input type="radio" name="k" :value="k" :checked="place.k === k" />{{ name }}</label>
      </fieldset>
      <fieldset class="seg" @change="set('n')($event)">
        <legend class="vh">幾房</legend>
        <label v-for="n in beds" :key="n"><input type="radio" name="n" :value="n" :checked="place.n === n" />{{ n }} 房{{ n === 4 ? '以上' : '' }}</label>
      </fieldset>
      <fieldset v-if="rooms" class="seg" @change="set('as')($event)">
        <legend class="vh">分租成什麼</legend>
        <label v-for="(name, as) in ROOMS" :key="as"><input type="radio" name="as" :value="as" :checked="place.as === as" />分租{{ name }}</label>
      </fieldset>
    </div>
  </details>
</template>
