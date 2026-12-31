<!-- 地圖頁：上面一條、標題、條件、地圖、清單。安盈選家的每一區和安盈收租的六種做法都是這一頁；地圖自己由 utils/estate/map/ 畫，這裡只放它要的那幾塊 -->
<script setup lang="ts">
import { begin, leavePlace, switchTo } from '~/utils/estate/go.ts'
import { leasing } from '~/utils/estate/homes.ts'
import { glide, overview } from '~/utils/estate/map/map.js'
import { W, inside, isHome, phone, sel, ui } from '~/utils/estate/store.ts'
import type { Way } from '~/utils/estate/types.ts'
import { WAYS, from, siteOf, state } from '~/utils/estate/ways.ts'

// first：直接打開某一區的網址，那一區的檔還沒讀好之前的標題
const { way, first } = defineProps<{ way: Way; first?: string }>()
// 伺服器一次畫完這一頁，中間不等東西，所以同時畫別頁也不會互相蓋到（scripts/sites/export.mjs 會查）。別在這裡加 await
state.way = state.from = way
const site = siteOf(way)
const OWNS = [
  ['buy', '自己買'],
  ['rent', '當二房東']
]
const MODES = [
  ['any', '不限'],
  ['day', '日租'],
  ['month', '月租']
]

const app = useTemplateRef('app')
const router = useRouter()
const { mainUrl } = useRuntimeConfig().public
let end = () => {}
onMounted(() => {
  end = begin(app.value!, router, mainUrl ? '' : `/${site}`)
})
onBeforeUnmount(() => end())

const there = computed(inside)
const page = computed(() => W())
const parts = computed(() => from().split('-'))
const city = computed(() => (there.value && !leasing() ? ui.city?.c : null))
const h1 = computed(() =>
  city.value ? page.value.h1.replace(ui.place!.town.t, city.value) : there.value || !first || (ui.ready && !ui.arriving) ? page.value.h1 : first
)
const rule = computed(() =>
  city.value && from() === 'home'
    ? '成交過符合條件的房子，那個社區就亮起來。筆數和清單算的是畫面上看得到的，看得到整個城市就是整個城市。'
    : page.value.rule
)
const law = computed(() => {
  const w = WAYS[from()]
  return { to: `/rent/rules${w.law}`, text: w.law ? `${parts.value[1] === 'day' ? '日租' : '月租'}${w.brief} ›` : '日租和月租怎麼分？有什麼規定？ ›' }
})
const span = computed(() =>
  there.value && leasing() ? `租約：${ui.term}` : there.value ? '成交：2023 年 12 月～2026 年 11 月' : '行情：2025 年 9 月～2026 年 8 月'
)
const guest = computed(() =>
  ui.visitors && 'seen' in (state.on[from()] ?? {}) && state.block.land ? ui.visitors.lands[state.block.land - 1]![0] : undefined
)
function turn(e: Event) {
  const { name, value } = e.target as HTMLInputElement
  const [own, mode] = parts.value
  switchTo((name === 'own' ? `${value}-${mode}` : `${own}-${value}`) as Way)
}

// 選到的地方：底下那張、細節。蓋上來的那一頁打開時，後面的都不能按；電腦的細節只蓋住左邊那一欄
const t = computed(() => {
  void ui.tick
  return ui.ready && ui.towns.length ? sel() : undefined
})
const cover = computed(() => (ui.where === 'src' ? 'panel' : ui.where === 'area' && t.value ? 'card' : ''))
const aside = computed(() => !phone() && !!t.value)
const off = (name: string) => (cover.value ? cover.value !== name : ui.tall && /map|legend/.test(name))

// 換一區、換做法，標題跟著換；還沒好之前用那一頁自己的
useHead({ title: () => (ui.ready && !ui.arriving ? page.value.title : undefined) })
</script>

<template>
  <div ref="app" class="app" :class="{ arriving: ui.arriving }" :data-way="from()">
    <EstateSiteHeader :site="site" :from="guest" :inert="!!cover">
      <span>{{ span }}</span>
    </EstateSiteHeader>
    <main class="body" :class="{ pulled: ui.where === 'list', tall: ui.tall }">
      <section class="ask gut" :inert="!!cover">
        <button type="button" class="up" :hidden="!there" :inert="aside" @click="leavePlace()">全台</button>
        <h1>{{ h1 }}</h1>
        <template v-if="site === 'rent'">
          <div class="ways" :inert="aside" @change="turn">
            <fieldset class="seg">
              <legend class="vh">房子怎麼來？</legend>
              <label v-for="o in OWNS" :key="o[0]"><input type="radio" name="own" :value="o[0]" :checked="parts[0] === o[0]" />{{ o[1] }}</label>
            </fieldset>
            <fieldset class="seg">
              <legend class="vh">怎麼租出去？</legend>
              <label v-for="o in MODES" :key="o[0]"><input type="radio" name="mode" :value="o[0]" :checked="parts[1] === o[0]" />{{ o[1] }}</label>
            </fieldset>
          </div>
          <p class="rules" :inert="aside">
            <NuxtLink :to="law.to">{{ law.text }}</NuxtLink>
          </p>
        </template>
      </section>
      <div class="map" :class="{ in: there, busy: ui.busy }" :inert="off('map')">
        <svg class="land" role="img" aria-label="台灣鄉鎮市區地圖，符合條件的地方會亮起來；同樣的結果在清單裡">
          <defs>
            <pattern id="hatch" patternUnits="userSpaceOnUse" width="6" height="6">
              <rect class="hatch-back" width="6" height="6" />
              <rect class="hatch-line" width="1.6" height="6" />
            </pattern>
          </defs>
          <path class="sel" :d="t && !isHome(t) ? t.d : ''" />
        </svg>
        <div class="streets" :class="{ near: ui.seep }" aria-hidden="true"><canvas /><canvas /></div>
        <canvas aria-hidden="true" />
        <svg class="names" aria-hidden="true" />
        <!-- 有開 JavaScript 的瀏覽器把 noscript 裡面當成一段字，寫成元素會跟伺服器畫的對不起來 -->
        <noscript v-html="'<p>這一頁的地圖和清單要開啟 JavaScript 才看得到。</p>'" />
        <div class="zoom">
          <button type="button" aria-label="放大" @click="glide(1.6)">＋</button>
          <button type="button" aria-label="縮小" @click="glide(0.625)">−</button>
          <button type="button" aria-label="看全台" @click="overview()">⤢</button>
        </div>
        <button type="button" class="all" :hidden="!ui.away" @click="overview()">看全台</button>
        <button type="button" class="back" @click="leavePlace()">全台</button>
      </div>
      <EstateMapLegend :inert="off('legend')" />
      <EstateConditions :inert="!!cover" />
      <EstatePlaceSheet :t="phone() ? t : undefined" :inert="!!cover" />
      <EstateResultList :open="cover === 'panel'" :inert="cover ? cover !== 'panel' : aside">
        <EstateSources :site="site" :rule="rule" />
      <SharedSiteFooter />
    </EstateResultList>
      <EstatePlaceCard :t="phone() && ui.where !== 'area' ? undefined : t" />
      <p class="vh" role="status">{{ ui.status }}</p>
    </main>
  </div>
</template>
