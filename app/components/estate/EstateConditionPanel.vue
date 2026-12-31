<!-- 打開的那一個條件：名字、數字、有幾筆，底下是拉桿、選項，或一組裡的每一個（電腦） -->
<script setup lang="ts">
import { local } from '~/utils/estate/found.ts'
import { about, enter } from '~/utils/estate/go.ts'
import { SLOTS, conds, leasing, zoned } from '~/utils/estate/homes.ts'
import { TONE } from '~/utils/estate/map/draw.js'
import { areal, caught, forecast, free, hazard, inside, jammed, phone, renewals, risks, tidy, ui, unzoned, zone } from '~/utils/estate/store.ts'
import { lacks, rail, value, type Picker, type Tile } from '~/utils/estate/tiles.ts'
import { int, renting } from '~/utils/estate/ways.ts'

const { x, amount } = defineProps<{ x?: Tile; amount: string }>() // amount：符合幾筆
const small = computed(phone)
const c = computed(() => (x ? conds()[x.id] : undefined))
const tour = computed(() => small.value && x?.id === 'seen' && !!ui.visitors)
const picker = computed(() => x as Picker)
const flat = computed(() => !!c.value?.flat)
const line = computed(() => !!(x?.list || x?.risk || flat.value))
const school = computed(() => (small.value && /^(el|jr)$/.test(x?.id ?? '') ? x!.id : ''))
const both = computed(() => (x?.id === 'size' && !renting()) || !!school.value)
const name = computed(() =>
  !x
    ? ''
    : lacks(x) ||
      (x.jam
        ? ui.jams && !((jammed() >> SLOTS.findIndex(([k]) => k === x.now)) & 1)
          ? '這一帶沒有列'
          : forecast()
        : x.risk
          ? '災害'
          : flat.value
            ? '2019 年以後核定'
            : school.value && zoned(school.value)
              ? '學區'
              : !small.value && c.value
            ? c.value.name()
            : c.value?.layer && x.id !== 'spot'
              ? '走路'
              : x.name)
)
// 什麼都沒篩的時候不寫：那是全台的總數，跟打開的這一個沒有關係（使用者 2026-12-30：「46.4萬筆放在那裏意義不明」）
const sold = computed(() => (free() || !amount || flat.value ? '' : `符合 ${amount}${small.value && ui.hits.length ? ' ›' : ''}`))
const mark = (v: number) => `${tidy(v)}${c.value!.unit === '%' ? '' : ' '}${c.value!.unit}`
const ends = computed(() => {
  const o = c.value
  if (!o) return []
  void rail(x!.id)
  const [min, max] = o.range
  const l = o.stops && local(x!.id)
  return o.open
    ? ['不限', o.text(max).replace('走路 ', '')]
    : [o.least ?? (o.max ? mark(l?.[0] ?? min) : '不限'), o.least ? '不限' : `${mark(l?.hi ?? max)}${o.unit === '%' ? ' ' : ''}以上`]
})
// 手機把災害的顏色寫在這裡：先寫要看深淺、看數字才懂的，不到三行才寫其他的，它們的顏色就在按鈕上。看全台只寫剛點的那一種
const rows = computed(() => {
  void ui.tick
  const l = risks()
  if (!inside()) return l.slice(-1).map((of) => ({ of, line: undefined as number | undefined }))
  const out: { of: string; line?: number }[] = []
  for (const of of ['flood', 'wet', 'sink', 'salt', 'fault', 'slide'])
    if (l.includes(of) && (['flood', 'wet', 'sink'].includes(of) || out.length < 3))
      out.push(...(of === 'wet' ? [{ of, line: 0 }, ...(hazard()!.been ? [{ of, line: 1 }] : [])] : [{ of }]))
  return out
})
const near = computed(() => {
  void ui.tick
  const l = small.value && x?.risk && inside() && zone().list.length && !leasing() ? areal() : []
  return l.length ? `${caught(l)} 個在範圍裡` : ''
})
// 矮的手機，地圖不到六成五就從最後一行拿掉
const cut = ref(0)
const key = useTemplateRef('key')
watch(
  [rows, () => x?.id],
  async () => {
    cut.value = 0
    if (!small.value || !x?.risk) return
    await nextTick()
    const tune = key.value?.closest<HTMLElement>('.tune')
    const map = document.querySelector('.map')
    while (tune && map && rows.value.length - cut.value > 1 && map.getBoundingClientRect().top + tune.offsetHeight > innerHeight * 0.35) {
      cut.value++
      await nextTick()
    }
  },
  { flush: 'post' }
)
</script>

<template>
  <div class="drop" role="group" :class="{ tour }" :aria-label="x?.name" :hidden="!x">
    <EstateGuestPicker v-if="tour" />
    <div class="say" :hidden="!x || !!ui.road || !!x.items">
      <span>{{ name }}<small v-if="x?.risk && name === '災害'" class="hint">可多選</small><small v-if="x?.multi">可多選</small><small v-if="small && x?.id === 'zoning' && !lacks(x)"><template v-if="ui.riskLost">沒有載入，請再按一次</template><template v-else><i class="bar" :style="{ '--a': TONE.ZONE[2]![0], '--b': TONE.ZONE[2]![1] }" />工業區</template></small></span>
      <b :aria-hidden="c ? 'true' : undefined">{{ flat ? (lacks(x!) ? '' : `${int(renewals())} 案`) : c && !x?.list ? value(x!.id) : near }}</b>
      <template v-if="!tour">
        <button v-if="small" type="button" class="sold" :hidden="!sold" :disabled="!ui.hits.length" @click="enter('list')">{{ sold }}</button>
        <span v-else class="sold" :hidden="!sold">{{ sold }}</span>
      </template>
    </div>
    <div class="edit" :class="{ line: line && !ui.road, both: both && !line && !ui.road }">
      <template v-if="x">
        <EstateRoadTicket v-if="ui.road && 'r' in ui.road" :road="ui.road" />
        <EstateRenewalTicket v-else-if="ui.road" :key="ui.road.n" :plan="ui.road" />
        <template v-else-if="x.items">
          <EstateConditionItem v-for="m in x.items" :key="m.id" :x="m" />
          <a v-if="x.id === 'risk'" class="brief" href="#risk" @click.prevent="about('risk')">範圍怎麼看 ›</a>
          <p v-if="x.id === 'floors'" class="small">透天是整棟，算在沒電梯，不看樓層。</p>
        </template>
        <EstateRoads v-else-if="x.jam" :x="picker" />
        <EstateConditionOptions v-else-if="x.list" :key="x.id" :x="picker" />
        <template v-else-if="x.risk">
          <p ref="key" class="key">
            <template v-if="ui.riskLost">沒有載入，請再按一次</template>
            <template v-else-if="!rows.length">點一種，就畫在地圖上</template>
            <template v-for="({ of, line: n }, i) in rows.slice(0, rows.length - cut)" v-else :key="`${of}${n}`">
              <br v-if="i" /><EstateRiskKey :of="of" :line="n" />
            </template>
          </p>
          <button type="button" class="brief" @click="about('risk')">怎麼看 ›</button>
        </template>
        <template v-else-if="flat">
          <p class="key">位置是大概的，點一個看細節</p>
          <button type="button" class="brief" @click="about('renew')">怎麼看 ›</button>
        </template>
        <template v-else-if="school && zoned(school)">
          <EstateSchoolPicker :key="school" :k="school" />
          <EstateSchoolKind :k="school" />
        </template>
        <template v-else>
          <EstateConditionRange :key="rail(x.id)" :k="x.id" :chart="!c?.layer" />
          <div class="ends" aria-hidden="true">
            <span v-for="(e, i) in ends" :key="i">{{ e }}</span>
          </div>
          <p v-if="x.id === 'seen' && !ui.visitors" class="small">{{ ui.missed ? '沒有載入，請再按一次' : '讀取中' }}</p>
          <EstateSchoolKind v-if="school" :k="school" />
          <EstateAreaKind v-else-if="both" tight />
        </template>
      </template>
    </div>
  </div>
</template>
