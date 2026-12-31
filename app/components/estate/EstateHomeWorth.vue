<!-- 成交行情：每坪的中位數、過去十筆有八筆落在哪裡、用了幾筆（make/make-worth.mjs 先算好）。湊不到就說看不出行情，不硬寫 -->
<script setup lang="ts">
import { SPAN, apart, lately, med, one, ym } from '~/utils/estate/homes.ts'
import type { Home } from '~/utils/estate/types.ts'
import { TYPES, fmt, int } from '~/utils/estate/ways.ts'

const { g } = defineProps<{ g: Home }>()
const kind = computed(() => TYPES[g.k])
const town = computed(() => g.of.town.t)
const deals = computed(() => g.s.filter((s) => s[5]))
const own = computed(() => deals.value.filter((s) => !apart(g, s)))
const odd = computed(() => [...new Set(deals.value.map((s) => apart(g, s)).filter(Boolean))].join('、'))
const worth = computed(() => {
  if (!g.v) return null
  const [mid, pct, n, near] = g.v
  const at = (p: number) => int(mid * (1 + p / 100))
  return { mid, n, near, lo: at(-pct), hi: at(pct) }
})
// 看附近的、寫不出行情的，說明這個社區自己的：地圖上的價錢牌寫的是這個
const self = computed(() => {
  const year = own.value.filter(lately)
  const mine = year.length >= 3 ? year : own.value
  return mine.length
    ? `這個社區自己近 ${mine === year ? 1 : 3} 年 ${mine.length} 筆，中位數 ${fmt(one(med(mine.map((s) => s[5])))!)} 萬。`
    : deals.value.length
      ? `這個社區自己的只有${odd.value}。`
      : '這個社區自己的算不出每坪：車位沒有寫價錢或坪數。'
})
// 曲線是同一區、同一種房子的行情，一個點是這個社區的一筆成交，空心的不算行情
const line = computed(() => g.of.trend?.[g.k] ?? [])
const chart = computed(() => {
  const u = deals.value
  const trend = line.value
  if (!trend.length && u.length < 5) return null
  const said = trend.filter((n) => n) as number[]
  const v = [...u.map((s) => s[5]), ...said]
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  const step = [5, 10, 20, 50, 100].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) < 5) ?? 200
  const a = Math.floor(lo / step) * step
  const z = Math.max(a + step, Math.ceil(hi / step) * step)
  const x = (m: number) => 34 + (m / (SPAN - 1)) * 306
  const y = (n: number) => 100 - ((n - a) / (z - a)) * 88
  const each = u.map((s) => s[5])
  return {
    label: `近三年每坪，萬元。${said.length ? `${town.value}${kind.value}從 ${fmt(said[0]!)} 到 ${fmt(said.at(-1)!)}；` : ''}${u.length ? `這個社區 ${u.length} 筆，最低 ${fmt(Math.min(...each))}、最高 ${fmt(Math.max(...each))}` : '這個社區沒有算得出每坪的成交'}`,
    scale: Array.from({ length: Math.round((z - a) / step) + 1 }, (_, i) => a + i * step).map((n) => ({ n, y: y(n) })),
    years: [7, 19, 31].map((m) => ({ x: x(m), text: ym(m).slice(0, 4) })),
    path: trend.map((n, m) => (n === null ? '' : `${trend[m - 1] ? 'L' : 'M'}${x(m).toFixed(1)},${y(n).toFixed(1)}`)).join(''),
    dots: u.map((s) => ({ x: x(s[0]).toFixed(1), y: y(s[5]).toFixed(1), hit: own.value.includes(s) }))
  }
})
</script>

<template>
  <h3 class="cap">成交行情</h3>
  <template v-if="g.k === 'h'">
    <p class="worth none">透天每一間差太多，不寫行情</p>
    <p class="sub">直接看下面一筆一筆的成交。</p>
  </template>
  <template v-else>
    <template v-if="worth">
      <p class="worth">
        <b>{{ fmt(worth.mid) }}</b> 萬一坪
      </p>
      <p class="ten">
        過去十筆有八筆落在 <b>{{ worth.lo }}～{{ worth.hi }} 萬</b>
      </p>
      <template v-if="worth.near">
        <p class="sub">
          附近 500 公尺、屋齡相近的{{ kind }}，<span>近 1 年 {{ worth.n }} 筆的中位數</span>
        </p>
        <p class="sub">{{ self }}</p>
      </template>
      <p v-else class="sub">這個社區近 1 年 {{ worth.n }} 筆的中位數</p>
    </template>
    <template v-else>
      <p class="worth none">成交太少，看不出行情</p>
      <p class="sub">附近 500 公尺內，近 1 年也不夠。</p>
      <p class="sub">{{ self }}</p>
    </template>
    <template v-if="chart">
      <svg class="dots-chart" viewBox="0 0 352 122" role="img" :aria-label="chart.label">
        <template v-for="s in chart.scale" :key="s.n">
          <path :d="`M34,${s.y}h312`" />
          <text x="28" :y="s.y + 4" text-anchor="end">{{ s.n }}</text>
        </template>
        <text v-for="s in chart.years" :key="s.text" :x="s.x" y="118" text-anchor="middle">{{ s.text }}</text>
        <path v-if="chart.path" class="trend" :d="chart.path" />
        <circle v-for="(s, i) in chart.dots" :key="i" :cx="s.x" :cy="s.y" r="3.6" :class="{ hit: s.hit }" />
      </svg>
      <ul class="marks">
        <li v-if="chart.path"><i class="line" />{{ town }}{{ kind }}的行情</li>
        <li v-if="own.length"><i />這裡的一筆成交</li>
        <li v-if="odd"><i class="open" />{{ odd }}，不算在內</li>
      </ul>
    </template>
    <p v-if="worth" class="small">
      {{ line.length ? '曲線每一點是往回看半年的中位數。' : '' }}沒有算座向、屋況、漏水、凶宅、頂樓加蓋和裝潢，這些沒有公開資料。
    </p>
  </template>
</template>
