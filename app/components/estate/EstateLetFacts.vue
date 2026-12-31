<!-- 一區拿來出租怎麼樣：四種做法各一套（自己買／當二房東 × 日租／月租）。inAny：日租、月租一起看的時候，換做法的按鈕由外面放 -->
<script setup lang="ts">
import { ui } from '~/utils/estate/store.ts'
import type { Fact, Kind, Town, Way } from '~/utils/estate/types.ts'
import {
  FEW,
  LANDS,
  ROOMS,
  TYPES,
  WAYS,
  cost,
  floor,
  fmt,
  inn,
  int,
  layer,
  leased,
  ping,
  rent,
  room,
  state,
  sublet,
  times,
  wholeRent
} from '~/utils/estate/ways.ts'
import { flat, lack, leases, span, unlet, unpaid } from '~/utils/estate/why.ts'

const { t, way, inAny } = defineProps<{ t: Town; way: Way; inAny?: boolean }>()
const TITLE: Partial<Record<Way, string>> = {
  'buy-month': '租給長住的人',
  'buy-day': '做日租，買到再登記民宿',
  'rent-day': '做日租，要登記民宿',
  'rent-month': '分租給長住的人'
}
const day = computed(() => way.endsWith('day'))
const county = computed(() => ui.county.find((x) => x.c === t.c)!)
const as = computed(() => ROOMS[state.sub.as])
const kind = computed<Kind>(() => leased(t))
const whole = computed<Fact>(() => {
  const k = t[kind.value]
  const r = rent(t)
  return r ? [`${TYPES[kind.value]}整間月租`, `${int(r)} 元`, leases(k[3]!, k[6])] : ['整間月租', '－', unlet(t)]
})
const income = computed<Fact[]>(() => {
  const b = inn(t)
  return b
    ? [
        ['一間房一年收', `${fmt(b[4]!)} 萬元`, `住滿 ${int(b[2]! * 3.65)} 晚 × 每晚 ${int(b[3]!)} 元，2025 年`],
        ['登記的民宿', `${int(b[0]!)} 家`, `${int(b[1]!)} 間房`]
      ]
    : []
})
const FACTS: Partial<Record<Way, () => Fact[]>> = {
  'buy-month': () => {
    const [name, value, more] = whole.value
    const r = rent(t)
    const y = WAYS['buy-month'].conds.yield!.get(t)
    const size = kind.value === 'h' ? null : ping(t)
    return [
      [name, value, r && size ? `大約 ${int(size)} 坪・${more}` : more],
      ...(y
        ? [['一年租金占房價', `${fmt(y)}%`, `同樣大小買下來大約 ${int(cost(t)!)} 萬元；租滿 12 個月，還沒扣花費`] as Fact]
        : r
          ? [['一年租金占房價', '－', flat(t)] as Fact]
          : [])
    ]
  },
  'buy-day': () => {
    const [out, town] = t.z.map((z) => (z[0]! >= FEW ? z : null))
    return [
      ...income.value,
      ...(out && town ? [['透天，非都市土地', `${int(out[1]!)} 萬元`, `${out[0]} 筆；都市土地 ${int(town[1]!)} 萬元，${town[0]} 筆`] as Fact] : [])
    ]
  },
  'rent-day': () => {
    const h = wholeRent(t)
    const b = inn(t)
    return [
      ...income.value,
      whole.value,
      ...(h && kind.value !== 'h' ? [['透天整棟月租', `${int(h)} 元`, leases(t.h[3]!, t.h[6])] as Fact] : []),
      ...(h && b ? [['4 間房一年收', `${int(b[4]! * 4)} 萬元`, `是透天一年房租的 ${fmt((b[4]! * 4e4) / (h * 12))} 倍，還沒扣花費`] as Fact] : [])
    ]
  },
  'rent-month': () => {
    const f = floor(t)
    const r = room(t)
    const n = state.sub.n
    const q = t.q[sublet(t)][n - 2]!
    const g = t[state.sub.as]
    return [
      f ? [`租 ${layer(t)}`, `${int(f)} 元`, leases(q[0]!, q[2])] : [`租 ${n} 房${n === 4 ? '以上' : ''}`, '－', unpaid(t)],
      r ? [`分租一間${as.value}`, `${int(r)} 元`, leases(g[0]!, g[2])] : [`分租一間${as.value}`, '－', lack(g[0]!, '份租約', span(g[2]))],
      ...(f && r ? [[`${n} 間都租出去`, `${int(n * r)} 元`, `是付給房東的 ${times(t)!.toFixed(2)} 倍，還沒扣花費`] as Fact] : [])
    ]
  }
}
const rows = computed(() => FACTS[way]!())
// 民宿不到 10 家的，先說為什麼沒有收入
const few = computed(() =>
  !day.value || inn(t)
    ? ''
    : t.b[0]
      ? `${t.t}只有 ${t.b[0]} 家登記的民宿，太少，不列收入。`
      : `${t.t}沒有登記的民宿${county.value.k < FEW ? `，全${t.c}也只有 ${county.value.k} 家` : ''}。`
)
const RENTS = computed(
  () =>
    ({
      'buy-month': {
        title: '不同房子，整間租一個月（元）',
        list: [...(Object.entries(TYPES) as [Kind, string][]).map(([k, name]) => [name, t[k][3]!, t[k][5]!, t[k][6]]), ['獨立套房', ...t.u]]
      },
      'rent-month': {
        title: '一間房租一個月（元）',
        list: [
          ['雅房', ...t.r],
          ['分租套房', ...t.g],
          ['獨立套房', ...t.u]
        ]
      }
    })[way as string] as { title: string; list: [string, number, number, number?][] } | undefined
)
const months = computed(() => {
  const m = day.value ? county.value.m : []
  return m.map((v) => ({ v, edge: v === Math.max(...m) || v === Math.min(...m) }))
})
const lands = computed(() =>
  day.value && t.o?.slice(0, 4).some(Boolean) ? t.o.map((n, i) => [LANDS[i]!, n ? FEW : 0, n ?? 0] as [string, number, number]) : null
)
const other = computed(() =>
  inAny
    ? null
    : way === 'rent-day'
      ? times(t) && {
          to: 'rent-month' as Way,
          act: '看月租',
          name: `租 ${layer(t)}，分租 ${state.sub.n} 間${as.value}`,
          says: `收的是付的 ${fmt(times(t)!)} 倍`
        }
      : way === 'buy-day'
        ? rent(t) && { to: 'buy-month' as Way, act: '看月租', name: `${TYPES[kind.value]}整間租出去`, says: `一個月大約 ${int(rent(t)!)} 元` }
        : inn(t) && { to: way.replace('month', 'day') as Way, act: '看日租', name: '登記的民宿', says: `一間房一年收 ${fmt(t.b[4]!)} 萬元` }
)
</script>

<template>
  <h3 class="cap">{{ TITLE[way] }}</h3>
  <p v-if="few" class="say">{{ few }}</p>
  <EstateFacts :rows="rows" />
  <EstateBars v-if="RENTS" v-bind="RENTS" />
  <figure v-if="months.length">
    <figcaption>{{ county.c }}的民宿，2025 年每個月住滿多少（%）</figcaption>
    <div class="year" role="img" :aria-label="months.map(({ v }, i) => `${i + 1} 月 ${Math.round(v)}%`).join('、')">
      <div v-for="({ v, edge }, i) in months" :key="i">
        <span v-if="edge">{{ Math.round(v) }}</span>
        <i :style="{ height: `${(v / 40) * 52}px` }" /><span>{{ i + 1 }}</span>
      </div>
    </div>
  </figure>
  <template v-if="lands">
    <EstateBars title="登記的民宿在哪種土地（家，有的同時算兩種）" :list="lands" :least="1" />
    <p class="small">這只看得出民宿在哪種地區，不能判斷一塊地能不能登記。全台登記的民宿有 35% 在「其他」。</p>
  </template>
  <EstateSwap v-if="other" v-bind="other" />
</template>
