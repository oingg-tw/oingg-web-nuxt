<!-- 圖例：顏色、點、牌子是什麼意思。放大到哪裡、街道透出來多少由地圖告訴它（ui 的 seep、many，和 map.js 寫在這上面的 --veil） -->
<script setup lang="ts">
import { TONE, shades } from '~/utils/estate/map/draw.js'
import { ZONES, leasing } from '~/utils/estate/homes.ts'
import { about } from '~/utils/estate/go.ts'
import { areal, caught, free, gaze, inside, painted, phone, quiet, risks, seeing, shownLayers, tidy, ui, zone } from '~/utils/estate/store.ts'
import { WAYS, from, int, on, state } from '~/utils/estate/ways.ts'

const there = computed(inside)
const small = computed(phone)
const lets = computed(leasing)
const tone = computed(() => (there.value ? undefined : ui.found.legend.tone))
const lack = computed(() => (there.value ? undefined : ui.found.legend.lack))
const parking = computed(() => (there.value && shownLayers().includes('spot') ? (shades(zone()) as [number, string, string, string][]) : null))
// 走幾分鐘是照 OpenStreetMap 的路算的，鐵路、公墓、電塔也是它的：打開了，看全台也要寫
const osm = computed(() => !there.value && (seeing() || shownLayers().some((k) => k !== 'inn')))
const visitors = computed(() => (ui.far && gaze() ? 'share' : seeing() || (there.value && shownLayers().includes('seen')) ? 'spot' : ''))
const keys = computed(() => {
  void ui.tick
  const l = there.value ? areal() : []
  return small.value ? [] : risks().map((k) => ({ k, n: l.includes(k) && zone().list.length && !lets.value ? caught([k]) : null }))
})
</script>

<template>
  <ul class="legend gut" :class="{ in: there, near: ui.seep, scaled: tone || parking, many: ui.many, hush: quiet() }">
    <template v-if="ui.towns.length">
      <li v-if="visitors === 'share'" class="round">
        <span>受訪旅客去過{{ small ? '' : '幾' }} %</span>
        <template v-if="state.block.land"><i class="hot" />{{ small ? '比其他人常去' : '比其他旅客常去' }}</template>
      </li>
      <li v-else-if="visitors" class="round"><i />受訪旅客去過幾 %，圈越大越多</li>
      <li v-if="parking" class="scale">
        車位幾萬<template v-for="[, a, b, text] in parking" :key="text"><i :style="{ '--a': a, '--b': b }" />{{ text }}</template>
      </li>
      <li v-if="!small && painted().includes('zoning')" class="key">
        分區
        <template v-for="([a, b], i) in TONE.ZONE" :key="i"
          ><span><i :style="{ '--a': a, '--b': b }" />{{ ZONES[i + 1] }}</span>{{ ' ' }}</template>
      </li>
      <li v-if="ui.riskLost && !small" class="key">沒有載入，請再按一次</li>
      <li v-for="{ k, n } in keys" v-else :key="k" class="key"><EstateRiskKey :of="k" />{{ n === null ? '' : `・${int(n)} 個社區在範圍裡` }}</li>
      <template v-if="there">
        <template v-if="ui.found.legend.homes">
          <li v-if="lets" class="homes">
            {{ small ? '' : '數字是' }}月租（萬元）<span class="cells">{{ small ? '' : '，圈越大租約越多' }}</span>
            <span class="doors">{{ small ? '・幾份租約' : '和租約份數' }}</span>
          </li>
          <li v-else-if="small" class="homes unit">數字是每坪（萬元）</li>
          <li v-else class="homes"><i />{{ free() ? '' : '符合的' }}社區<span class="unit">，數字是每坪（萬元）</span></li>
        </template>
      </template>
      <template v-else>
        <li v-if="tone" class="scale">
          <span>{{ tone.name }}</span>
          <i :class="`s${tone.from}`" /><template v-for="(v, i) in tone.cuts" :key="v">{{ tidy(v) }}<i :class="`s${tone.from + 1 + i}`" /></template>
        </li>
        <li v-else-if="ui.found.legend.hit && !small"><i />符合</li>
        <li v-if="'inn' in on()" class="dots"><i class="dot" />登記的民宿</li>
        <li v-if="lack" class="lack"><i :class="lack" />{{ lack === 'bare' && WAYS[from()].sets && !small ? '月租的' : '' }}資料不夠</li>
      </template>
    </template>
    <li>
      <span v-if="ui.towns.length" class="osm" :class="{ on: osm }">
        <EstateOutLink to="https://www.openstreetmap.org/copyright">© OpenStreetMap</EstateOutLink>・</span>
      <a href="#credits" @click.prevent="about('credits')">資料來源</a>
    </li>
  </ul>
</template>
