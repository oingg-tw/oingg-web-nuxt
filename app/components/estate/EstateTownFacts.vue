<!-- 一個鄉鎮市區的數字：走進去的按鈕、房子多少錢、這一頁比的那幾樣、外國客去過的景點 -->
<script setup lang="ts">
import { enterPlace } from '~/utils/estate/go.ts'
import { LAYERS, pct } from '~/utils/estate/homes.ts'
import { abroad, guestName, mapped, own, picky, ranking, sub, ui } from '~/utils/estate/store.ts'
import type { Fact, Town, Way } from '~/utils/estate/types.ts'
import { FEW, TYPES, WAYS, fmt, int, liked, newer, sole, state, wanted } from '~/utils/estate/ways.ts'
import { PRICED, lack, why } from '~/utils/estate/why.ts'

const { t } = defineProps<{ t: Town }>()
const way = computed(() => state.way as Way)
const any = computed(() => way.value.endsWith('any'))
const letting = computed(() => sub() && !!t.s[5])
const say = computed(() => {
  void ui.tick
  return t.none && `${{ hatch: '地圖上畫斜線：', bare: '地圖上沒有上色：', reg: '地圖上沒有上色：' }[t.none]}${why(t)}。`
})
// 成交幾筆、各種房子多少錢；沒有剛好選一種的，有行情的都列
const prices = computed<Fact[]>(() => {
  void ui.tick
  const one = sole()
  const kinds = one ? [one] : wanted().filter((k) => t[k][0]! >= FEW)
  return [
    ...(t.cnt === null ? [] : [[picky() ? '符合的成交' : '成交', `${int(t.cnt)} 筆`, state.block.span === 1 ? '近一年' : '近三年'] as Fact]),
    ...kinds.map((k): Fact => {
      const h = t[k]
      const [lo, hi] = t.k[k] ?? []
      const tall = k === 'h'
      const what = tall ? '透天總價' : `${TYPES[k]}每坪`
      const late = newer(t, k)
      return h[0]! >= FEW
        ? [
            what,
            `${tall ? int(h[2]!) : fmt(h[1]!)} 萬元`,
            `${tall ? `每坪 ${fmt(h[1]!)} 萬元，含土地` : `一半落在 ${fmt(lo!)}～${fmt(hi!)} 萬元`}・${tall ? '' : '樓上 '}${int(h[0]!)} 筆${late && `\n${late}`}`
          ]
        : [what, '－', lack(h[0]!, tall ? '筆成交' : PRICED)]
    })
  ]
})
const people = computed<Fact[]>(() => {
  const { years, pop, kid, old } = WAYS.home.conds
  const n = pop!.get(t)!
  const y = years!.get(t)
  return [
    ...(y === null ? [] : [[years!.name(), `${fmt(y)} 年`, sole() ? '' : `用${TYPES[liked(t)]}算${liked(t) === 'h' ? '' : '，30 坪'}`] as Fact]),
    ['所得中位數', `${fmt(t.i / 10)} 萬元`, '2023 年報稅的，比實際領的少'],
    ['人口', `${int(t.n)} 人`, n ? `五年${n < 0 ? '減少' : '增加'} ${fmt(Math.abs(n))}%` : '跟五年前差不多'],
    ['0～14 歲', `${fmt(kid!.get(t)!)}%`],
    ['65 歲以上', `${fmt(old!.get(t)!)}%`]
  ]
})
// 那一區有的景點，去過的人多的先
const spots = computed(() => {
  const v = abroad() && ui.visitors
  const i = ui.towns.indexOf(t)
  return v ? v.list.filter((o) => o.t === i && pct(o) >= 1).sort((a, b) => pct(b) - pct(a)) : null
})
</script>

<template>
  <p v-if="say" class="say">{{ say }}</p>
  <button v-if="mapped(t)" type="button" class="swap into" :disabled="!!ui.coming" @click="enterPlace(t)">
    <span>
      <small>{{ own() ? '這一區的社區' : letting ? '每個門牌的月租、週邊' : '捷運、醫院、學校、嫌惡設施、災害' }}</small>{{ own() ? `${int(t.s[1])} 個有成交` : letting ? `${int(t.s[5]!)} 份租約` : `${t.t}的週邊` }}</span>
    <b><EstateEnterText :t="t" /></b>
  </button>
  <EstateFacts v-if="own()" :rows="[...prices, ...people]" />
  <template v-else>
    <template v-if="way.startsWith('buy')">
      <h3 class="cap">買之前先看</h3>
      <EstateFacts :rows="prices" />
    </template>
    <EstateLetFacts v-if="!any" :t="t" :way="way" />
    <!-- 日租、月租不限：先看房子，再看兩種租法，要試算各自進去 -->
    <div v-for="(name, mode) in { month: '月租', day: '日租' }" v-else :key="mode">
      <EstateLetFacts :t="t" :way="way.replace('any', mode) as Way" in-any />
      <EstateSwap :to="way.replace('any', mode) as Way" act="算一算" :name="name" says="收多少才打平" sum />
    </div>
  </template>
  <template v-if="spots">
    <h3 class="cap">外國客去過的景點</h3>
    <ul v-if="spots.length" class="nearby">
      <li v-for="o in spots.slice(0, 5)" :key="o.n">
        <i :style="{ background: LAYERS.seen![2] }">景</i><span>{{ o.n }}</span>
        <b>{{ pct(o) }}%</b>
      </li>
    </ul>
    <p v-if="spots.length" class="small">
      受訪的{{ guestName() }}旅客裡去過的比例，2025 年。<NuxtLink v-if="spots.length > 5" :to="ranking()"
        >另外 {{ spots.length - 5 }} 個看排行</NuxtLink>
    </p>
    <p v-else class="small">這裡沒有 1% 以上受訪{{ guestName() }}旅客去過的景點。</p>
  </template>
  <p v-if="!mapped(t)" class="small">
    {{ t.s[3] * 2 > t.s[2]! ? '這一區的成交多半沒有門牌位置，看不到各個社區。' : '這一區的成交太少，看不到各個社區。' }}
  </p>
</template>
