<script setup lang="ts">
import { amount, offered, sublet, ticks } from '~/utils/estate/letting'
import { ROOMS, TYPES, fmt, int } from '~/utils/estate/ways'

// 二房東的試算：租下來、裝修、分租出去，幾個月回本，空多久會賠，房東提早收回去還差多少（使用者 2026-12-31 看過圖說「完美」）
definePageMeta({ layout: 'estate', middleware: 'estate-map' })
const TITLE = '這間簽下來，多久回本？'
useHubPageSeo({
  title: TITLE,
  description: '租下來再分租，裝修的錢幾個月收得回來？填付給房東的月租、分租幾間、每間收多少，算出租約到期剩多少、空幾個月就會賠，房東提早收回去還差多少。',
  path: '/lease/payback',
  breadcrumbs: [
    { label: '首頁', to: '/lease' },
    { label: TITLE, to: '/lease/payback' }
  ]
})
const { data: spots, error } = await useFetch('/api/estate/spots', { key: 'estate-spots' })
if (error.value) throw createError(error.value)
const { place, typed, whole, room, state } = useNearby('lease')

const town = computed(() => spots.value!.flatMap(([, l]) => l).find(([, slug]) => slug === place.at)?.[0] ?? '')
const home = computed(() => `${place.n} 房${place.n === 4 ? '以上' : ''}${TYPES[place.k]}`)
const wan = (v: number) => `${fmt(Math.abs(v) / 1e4)} 萬元`

// 還沒填的先用附近的中位數，和假設的
const OF = computed(() => ({
  pay: whole.value && offered(whole.value.rent),
  years: 3,
  fit: place.as === 'r' ? 15 : 60,
  rooms: place.n,
  each: room.value?.rent,
  empty: 1,
  fix: 3000
}))
type Key = keyof typeof OF.value
const NAMES: Record<Key, string> = {
  pay: '付給房東的月租',
  years: '租約幾年',
  fit: '裝修和家具',
  rooms: '分租幾間',
  each: '每間收多少',
  empty: '每間一年空幾個月',
  fix: '每月固定花費'
}
const NEEDED: Key[] = ['pay', 'years', 'rooms', 'each'] // 不能是 0
const v = computed(() => Object.fromEntries((Object.keys(NAMES) as Key[]).map((k) => [k, amount(typed[k], OF.value[k])])) as Record<Key, number | null>)
const need = computed(() =>
  (Object.keys(NAMES) as Key[]).filter((k) => v.value[k] === null || (NEEDED.includes(k) && !v.value[k]) || (k === 'empty' && v.value[k]! > 12) || (k === 'years' && v.value[k]! > 30))
)
const deal = computed(() => {
  if (need.value.length) return null
  const o = v.value as Record<Key, number>
  return sublet({ ...o, years: Math.max(1, Math.round(o.years * 12)) / 12, fit: o.fit * 1e4 })
})
const now = computed(() => deal.value?.at(v.value.empty!))
const term = computed(() => `${v.value.years} 年`)

// 房東提早收回去：圖上的圓點拖到第幾個月
const cut = ref(12)
const month = computed(() => Math.min(cut.value, deal.value?.months ?? 12))
const left = computed(() => deal.value?.saved(month.value) ?? 0)

// 累積剩多少：從花掉裝修開始，一路到租約到期。x 是佔寬度的幾 %，y 是像素
const HIGH = 150
const chart = computed(() => {
  const d = deal.value
  if (!d) return null
  const start = -v.value.fit! * 1e4
  const { end, back } = now.value!
  const lines = ticks(Math.min(start, end, 0), Math.max(end, 0))
  const lo = Math.min(start, end, lines[0]!)
  const hi = Math.max(end, 0, lines.at(-1)!)
  const y = (won: number) => 24 + ((hi - won) / (hi - lo || 1)) * HIGH
  const x = (n: number) => `${(n / d.months) * 100}%`
  const every = Math.max(1, Math.ceil(d.months / 12 / 5)) * 12
  return {
    zero: y(0),
    foot: y(lo),
    start: y(start),
    end: { y: y(end), won: end },
    lines: lines.map((won) => ({ y: y(won), text: won ? int(won / 1e4) : '0', won })),
    dot: { x: x(month.value), y: y(left.value), share: month.value / d.months },
    back: back && { x: x(back), y: y(d.saved(back)), n: back, late: back / d.months > 0.55 },
    years: Array.from({ length: Math.floor(d.months / every) }, (_, i) => ({ x: x((i + 1) * every), n: ((i + 1) * every) / 12, last: (i + 1) * every === d.months })),
    reach: { left: `calc(${100 / d.months}% - 22px)`, width: `calc(${((d.months - 1) / d.months) * 100}% + 44px)` } // 拖曳用的拉桿：第 1 個月到最後一個月，左右各多半個圓點
  }
})
const rows = computed(() => {
  const d = deal.value
  return d ? [...new Set([0, 1, 2, 3, 4, v.value.empty!])].sort((a, b) => a - b).map((e) => d.at(e)) : []
})
</script>

<template>
  <EstatePaperPage site="lease" look="reckon" :notes="['租金：2025 年 12 月～2026 年 12 月簽的租約，內政部實價登錄']">
    <h1>{{ TITLE }}</h1>
    <EstateWhich
      :place="place"
      :spots="spots!"
      :says="`${town}・${TYPES[place.k]}・分租 ${v.rooms ?? place.n} 間${ROOMS[place.as]}`"
      rooms
      @change="Object.assign(place, $event)"
    />
    <section class="part">
      <div aria-live="polite">
        <p v-if="!deal" class="big"><b>－</b></p>
        <p v-else-if="now!.back" class="big">
          <b>{{ now!.back }} 個月</b>回本，<span
            >{{ term }}租約剩 <b>{{ wan(now!.end) }}</b></span
          >
        </p>
        <p v-else-if="now!.end >= 0" class="big">
          {{ term }}租約剩 <b>{{ wan(now!.end) }}</b>
        </p>
        <p v-else class="big">
          {{ term }}租約收不回裝修，<span
            >還差 <b>{{ wan(now!.end) }}</b></span
          >
        </p>
        <p v-if="need.length" class="told">{{ state === 'wait' ? '讀取中' : `填上${need.map((k) => `「${NAMES[k]}」`).join('')}就會算。` }}</p>
      </div>
      <div v-if="chart" class="line">
        <input
          v-model.number="cut"
          type="range"
          min="1"
          :max="deal!.months"
          :style="chart.reach"
          aria-label="房東第幾個月收回去"
          :aria-valuetext="`第 ${month} 個月，${left < 0 ? '還差' : '剩'} ${wan(left)}`"
        />
        <svg role="img" :aria-label="`扣掉裝修以後，累積剩多少（萬元）：從簽約的 −${v.fit} 萬元，到租約到期的 ${int(now!.end / 1e4)} 萬元`">
          <rect x="0" width="100%" :y="chart.zero" :height="chart.foot - chart.zero" class="owe" />
          <template v-for="t in chart.lines" :key="t.won">
            <line x1="0" x2="100%" :y1="t.y" :y2="t.y" :class="{ base: !t.won }" />
            <text x="-6" :y="t.y + 4" text-anchor="end">{{ t.text }}</text>
          </template>
          <line x1="0" x2="100%" :y1="chart.start" :y2="chart.end.y" class="path" />
          <line :x1="chart.dot.x" :x2="chart.dot.x" y1="22" :y2="chart.foot" class="cut" />
          <text :x="chart.dot.x" y="14" :text-anchor="chart.dot.share > 0.85 ? 'end' : chart.dot.share < 0.12 ? 'start' : 'middle'">第 {{ month }} 個月</text>
          <template v-if="chart.back">
            <circle :cx="chart.back.x" :cy="chart.back.y" r="5" class="knob" />
            <text :x="chart.back.x" :dx="chart.back.late ? -8 : 8" :y="chart.zero + 18" :text-anchor="chart.back.late ? 'end' : 'start'" class="mine">
              第 {{ chart.back.n }} 個月回本
            </text>
          </template>
          <circle cx="100%" :cy="chart.end.y" r="5" class="knob" />
          <circle :cx="chart.dot.x" :cy="chart.dot.y" r="8" class="grip" />
          <text x="0" y="192">簽約</text>
          <text v-for="t in chart.years" :key="t.n" :x="t.x" y="192" :text-anchor="t.last ? 'end' : 'middle'">{{ t.n }} 年</text>
        </svg>
      </div>
      <p v-if="chart" class="told">
        房東要是第 {{ month }} 個月收回去，裝修{{ left < 0 ? '還有' : '已經回本，剩' }} <b>{{ wan(left) }}</b
        >{{ left < 0 ? '沒回來' : '' }}。<span>左右拖圓點，換別的月份。</span>
      </p>
    </section>
    <section class="part mine">
      <h2>改成你的數字</h2>
      <EstateField
        id="pay"
        v-model="typed.pay"
        :name="NAMES.pay"
        :hint="whole ? `先假設${whole.close ? '附近' : town} ${home}的八折` : state === 'ready' ? `${town} ${home}的租約太少` : ''"
        unit="元"
        ph="例如 22,400"
        :of="OF.pay"
      />
      <EstateField id="years" v-model="typed.years" :name="NAMES.years" unit="年" ph="例如 3" :of="OF.years" />
      <EstateField id="fit" v-model="typed.fit" :name="NAMES.fit" hint="押金不算在裡面" unit="萬元" ph="例如 15" :of="OF.fit" />
      <EstateField id="rooms" v-model="typed.rooms" :name="NAMES.rooms" hint="照原本的隔間" unit="間" ph="例如 3" :of="OF.rooms" />
      <EstateField
        id="each"
        v-model="typed.each"
        :name="NAMES.each"
        :hint="room ? `${room.close ? '附近' : town} ${room.list.length} 份${ROOMS[place.as]}租約的中位數` : state === 'ready' ? `${town}分租${ROOMS[place.as]}的租約太少` : ''"
        unit="元"
        ph="例如 12,300"
        :of="OF.each"
      />
      <EstateField id="empty" v-model="typed.empty" :name="NAMES.empty" unit="個月" ph="例如 1" :of="OF.empty" />
      <EstateField id="fix" v-model="typed.fix" :name="NAMES.fix" hint="水電、網路、清潔" unit="元" ph="例如 3,000" :of="OF.fix" />
    </section>
    <section class="part">
      <h2>空多久就會賠</h2>
      <template v-if="deal">
        <EstateRuler
          v-if="deal.limit !== null"
          :need="`每間一年空 ${fmt(Math.floor(deal.limit * 10) / 10)} 個月以內，才收得回裝修`"
          :at="deal.limit / 12"
          :avg="`你填 ${v.empty} 個月`"
          :mark="v.empty! / 12"
          months
          :needs="8.8"
          :avgs="2.8"
          :label="`一年 12 個月的尺：每間空 ${fmt(Math.floor(deal.limit * 10) / 10)} 個月以內，才收得回裝修；你填 ${v.empty} 個月`"
        />
        <p v-else class="told">每間都沒空，{{ term }}也收不回裝修。</p>
        <table>
          <thead>
            <tr>
              <th scope="col">每間<br />一年空</th>
              <th scope="col">每月剩<br />（元）</th>
              <th scope="col">多久回本</th>
              <th scope="col">{{ term }}後<br />（萬元）</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.empty" :class="{ now: r.empty === v.empty }">
              <th scope="row">{{ r.empty ? `${r.empty} 個月` : '沒有空' }}</th>
              <td>{{ int(r.month) }}</td>
              <td>{{ r.back === null ? '收不回來' : `${r.back} 個月` }}</td>
              <td>{{ fmt(r.end / 1e4) }}</td>
            </tr>
          </tbody>
        </table>
      </template>
      <p v-else class="told">－</p>
      <p class="small">
        每月剩的是收到的租金，扣掉付給房東的、固定花費和營業稅，還沒扣所得稅。裝修和花費是假設的，請改成你自己的。
      </p>
      <p class="small">
        營業稅照領有包租業許可的公司算，只算收和付的差額（<EstateOutLink
          to="https://gazette.nat.gov.tw/EG_FileManager/eguploadpub/eg024132/ch04/type2/gov30/num6/Eg.pdf"
          >財政部的規定</EstateOutLink>）；沒有許可的要照租金全額算。個人轉租，沒有固定營業場所、網站、營業牌號，也沒有僱人的，不繳營業稅，照租賃所得繳所得稅（<EstateOutLink
          to="https://www.etax.nat.gov.tw/etwmain/tax-info/understanding/tax-q-and-a/national/business-tax/taxation-scope/bZ8a838"
          >稅務入口網</EstateOutLink>）。
      </p>
      <p class="small">分租要房東書面同意；長期當生意做，要開公司、領包租業許可，看<NuxtLink to="/lease/rules#sublet">轉租的規定</NuxtLink>。</p>
    </section>
  </EstatePaperPage>
</template>
