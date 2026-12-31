<!-- 算一算：這一區要收多少才打平。預設值：房價、房租、每晚收用這一區的數字，花費是假設的；填過的，換一區也留著 -->
<script setup lang="ts">
import { W, buy, day, sub } from '~/utils/estate/store.ts'
import type { Town } from '~/utils/estate/types.ts'
import { ROOMS, TYPES, cost, floor, inn, int, layer, leased, ping, price, rent, room, state, wholeRent } from '~/utils/estate/ways.ts'

const { t } = defineProps<{ t: Town }>()
// both：四種做法共用同一格；need：不能是 0
interface Field {
  name: string
  unit: string
  of: number | null | undefined
  hint?: string
  ph: string
  both?: boolean
  need?: boolean
}
const FIELDS = computed<Record<string, Field>>(() => {
  const daily = day()
  const lets = sub()
  const worth = (daily ? price : cost)(t)
  const kind = leased(t)
  return {
    price: {
      name: '房價',
      unit: '萬元',
      of: worth,
      hint: worth === null ? '這一區的資料不夠' : daily || kind === 'h' ? '這一區透天的中位數' : `這一區${TYPES[kind]}，${int(ping(t)!)} 坪`,
      ph: '例如 1,000'
    },
    down: { name: '自備款', unit: '%', of: 30, hint: '第三間房以上最多貸四成', ph: '例如 30', both: true },
    rate: { name: '房貸利率', unit: '%', of: 2.36, hint: '2026 年 11 月新房貸的平均', ph: '例如 2.4', both: true },
    years: { name: '貸幾年', unit: '年', of: 30, ph: '例如 30', both: true, need: true },
    pay: {
      name: '付給房東的月租',
      unit: '元',
      of: daily ? wholeRent(t) : floor(t),
      hint: daily ? '這一區整棟透天的中位數' : `這一區 ${layer(t)}的中位數`,
      ph: '例如 25,000'
    },
    years2: { name: '租約幾年', unit: '年', of: 3, hint: '裝潢要在這幾年裡攤完', ph: '例如 3', both: true, need: true },
    fit: {
      name: '裝潢和家具',
      unit: '萬元',
      of: lets ? (daily ? 100 : state.sub.as === 'r' ? 15 : 60) : daily ? 200 : 40,
      hint: lets ? '押金不算在裡面' : '分 10 年攤',
      ph: '例如 100'
    },
    rooms: { name: state.way === 'rent-month' ? '分租幾間' : '幾間房', unit: '間', of: daily ? 4 : state.sub.n, ph: '例如 4', need: true },
    adr: { name: '每晚收', unit: '元', of: inn(t)?.[3], hint: '這一區 2025 年平均', ph: '例如 2,500' },
    cost: { name: '每住一晚要花', unit: '元', of: 600, hint: '清潔、備品、平台抽成', ph: '例如 600' },
    let: { name: '一年租出', unit: '個月', of: 11, ph: '例如 11', need: true },
    fix: {
      name: '每月固定花費',
      unit: '元',
      of: daily ? 10000 : 3000,
      hint: lets ? (daily ? '水電、保險' : '水電、網路') : daily ? '水電、保險、稅' : '管理費、保險、稅',
      ph: '例如 3,000'
    }
  }
})
const slot = (k: string) => (FIELDS.value[k]!.both ? k : `${state.way}-${k}`)
const shown = (k: string) => state.typed[slot(k)] ?? FIELDS.value[k]!.of?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? ''
const read = (k: string) => {
  const s = shown(k).replaceAll(',', '').trim()
  const v = Number(s)
  return s === '' || !(v >= 0) || (FIELDS.value[k]!.need && !v) ? null : v
}
const fields = computed(() => W().fields!)

interface Ruler {
  need: string
  at: number
  avg?: string
  mark?: number
  nights?: boolean
  label: string
}
const answer = computed<{ head: string; note: string; ruler?: Ruler }>(() => {
  const need = fields.value.filter((k) => read(k) === null)
  const v = Object.fromEntries(fields.value.map((k) => [k, read(k)!])) as Record<string, number>
  if (need.length) return { head: '－', note: `填上${need.map((k) => `「${FIELDS.value[k]!.name}」`).join('')}就會算` }
  // 每個月付給銀行或房東的錢；裝潢自己買的分 10 年、二房東在租約裡攤完
  const loan = v.price! * 1e4 * Math.max(0, 1 - v.down! / 100)
  const i = v.rate! / 1200
  const n = v.years! * 12
  const pay = buy() ? (i ? (loan * i) / (1 - (1 + i) ** -n) : loan / n) : v.pay!
  const year = 12 * (pay + v.fix!) + (v.fit! * 1e4) / (sub() ? v.years2! : 10)
  const paid = `${sub() ? '房租' : '房貸'}一個月付 ${int(pay)} 元`
  if (day()) {
    const night = v.rooms! * (v.adr! - v.cost!)
    const x = Math.ceil(year / night)
    const b = inn(t)
    const avg = b && Math.round(b[2]! * 3.65)
    const what = `${t.t}的民宿平均 ${avg} 晚`
    if (night <= 0 || x > 365)
      return { head: night <= 0 ? '每晚收的沒有比花的多，住再滿也打不平' : '365 晚都住滿，也打不平', note: `一年要付 ${int(year)} 元，${paid}` }
    return {
      head: `每間房一年要住滿 ${x} 晚才打平`,
      note: `大約一個月 ${Math.max(1, Math.round(x / 12))} 晚，${paid}`,
      ruler: {
        need: `打平 ${x} 晚`,
        at: x / 365,
        ...(avg && { avg: what, mark: avg / 365 }),
        nights: true,
        label: `一年 365 晚的尺：打平 ${x} 晚${avg ? `，${what}` : ''}`
      }
    }
  }
  const x = year / v.let! / (sub() ? v.rooms! : 1)
  const r = sub() ? room(t) : rent(t)
  const top = Math.max(x, r ?? 0) * 1.25
  const what = `${sub() ? `${t.t}一間${ROOMS[state.sub.as]}` : `${t.t}的${TYPES[leased(t)]}`}大約 ${int(r ?? 0)} 元`
  return {
    head: `${sub() ? '每間' : '月租'}收到 ${int(x)} 元才打平`,
    note: `${paid}，一年租出 ${v.let} 個月`,
    ruler: { need: `打平 ${int(x)} 元`, at: x / top, ...(r && { avg: what, mark: r / top }), label: `打平要收 ${int(x)} 元${r ? `，${what}` : ''}` }
  }
})
// 字寫在尺上那個位置，不超出兩邊；half 是半個字寬
const spot = (r: number, half: number) => `clamp(${half}rem,${Math.min(100, r * 100)}%,calc(100% - ${half}rem))`
</script>

<template>
  <div class="ans" aria-live="polite">
    <p>
      <strong>{{ answer.head }}</strong>
    </p>
    <p class="note">{{ answer.note }}</p>
    <div v-if="answer.ruler" class="ruler" role="img" :aria-label="answer.ruler.label">
      <span class="need" :style="{ left: spot(answer.ruler.at, 3.4) }">{{ answer.ruler.need }}</span>
      <div class="ruler__bar" :class="{ nights: answer.ruler.nights }"><i :style="{ width: `${answer.ruler.at * 100}%` }" /></div>
      <template v-if="answer.ruler.mark">
        <div class="ruler__mark" :style="{ left: `${Math.min(100, answer.ruler.mark * 100)}%` }" />
        <span class="avg" :style="{ left: spot(answer.ruler.mark, 6) }">{{ answer.ruler.avg }}</span>
      </template>
    </div>
  </div>
  <div v-for="k in fields" :key="k" class="field">
    <label :for="`f-${k}`"
      >{{ FIELDS[k]!.name }}<small v-if="FIELDS[k]!.hint">{{ FIELDS[k]!.hint }}</small>
    </label>
    <div class="box">
      <input
        :id="`f-${k}`"
        inputmode="decimal"
        autocomplete="off"
        :placeholder="FIELDS[k]!.ph"
        :value="shown(k)"
        @input="state.typed[slot(k)] = ($event.target as HTMLInputElement).value"
      /><span>{{ FIELDS[k]!.unit }}</span>
    </div>
  </div>
  <p class="small">
    打平是一年收的錢剛好付完{{ sub() ? '房租' : '房貸' }}、裝潢和花費；{{
      buy() ? '自備款' : '押金'
    }}和所得稅沒有算進去。裝潢和花費是假設的，請改成你自己的。
  </p>
</template>
