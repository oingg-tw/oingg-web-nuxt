<script setup lang="ts">
import { CUTS, RATES, amount, flatRate, landlord, offered, ticks } from '~/utils/estate/letting'
import { TYPES, fmt, int } from '~/utils/estate/ways'

// 大房東的試算：同一間房子，自己租和交給包租業者，一年各拿到多少（使用者 2026-12-31 看過圖說「完美」）。只寫兩邊的數字，不說哪一種比較好
definePageMeta({ layout: 'estate', middleware: 'estate-map' })
const TITLE = '自己租，還是交給業者？'
useHubPageSeo({
  title: TITLE,
  description: '同一間房子，自己租和交給包租業者，一年各實拿多少？先看附近租多少，再填業者開的月租、空幾個月、你的稅率，算到一年空多久兩邊剛好一樣多。',
  path: '/estate/compare',
  breadcrumbs: [
    { label: '首頁', to: '/estate' },
    { label: TITLE, to: '/estate/compare' }
  ]
})
const { data: spots, error } = await useFetch('/api/estate/spots', { key: 'estate-spots' })
if (error.value) throw createError(error.value)
const { place, typed, whole, state } = useNearby('estate')
const rate = ref(12)

const county = computed(() => spots.value!.find(([, l]) => l.some(([, slug]) => slug === place.at))?.[0] ?? '')
const town = computed(() => spots.value!.flatMap(([, l]) => l).find(([, slug]) => slug === place.at)?.[0] ?? '')
const home = computed(() => `${place.n} 房${place.n === 4 ? '以上' : ''}`)
const wan = (v: number) => `${fmt(v / 1e4)} 萬元`

// 還沒填的先用附近的中位數，和假設的；房屋稅、修繕每一間差很多，要改成自己的
const rent = computed(() => amount(typed.rent, whole.value?.rent))
const OF = computed(() => ({ rent: whole.value?.rent, offer: rent.value === null ? null : offered(rent.value), empty: 1, hold: 18000, fix: 16000, fix2: 8000 }))
type Key = keyof typeof OF.value
const NAMES: Record<Key, string> = {
  rent: '自己租的月租',
  offer: '業者開的月租',
  empty: '自己租，一年空幾個月',
  hold: '一年的房屋稅、地價稅',
  fix: '自己租，一年修繕',
  fix2: '交給業者，一年修繕'
}
const v = computed(() => Object.fromEntries((Object.keys(NAMES) as Key[]).map((k) => [k, amount(typed[k], OF.value[k])])) as Record<Key, number | null>)
const need = computed(() => (Object.keys(NAMES) as Key[]).filter((k) => v.value[k] === null || (k === 'rent' && !v.value[k]) || (k === 'empty' && v.value[k]! > 12)))
const sum = computed(() => (need.value.length ? null : landlord({ ...(v.value as Record<Key, number>), rate: rate.value, county: county.value })))
const bars = computed(() => {
  const s = sum.value
  const top = s ? Math.max(s.own.left, s.firm.left, 1) : 1
  return [
    { name: '自己租', left: s?.own.left },
    { name: '交給業者', left: s?.firm.left }
  ].map((o) => ({ ...o, wide: `${(Math.max(0, o.left ?? 0) / top) * 100}%` }))
})
const even = computed(() => {
  const m = sum.value?.even
  if (m === undefined) return ''
  if (m <= 0) return '一個月都沒空，交給業者拿到的還是比較多。'
  return m > 12 ? '一整年都空著，自己租拿到的還是比較多。' : ''
})
const rows = computed(() => {
  const s = sum.value
  if (!s) return []
  const line = (name: string, f: (o: ReturnType<typeof landlord>['own']) => number) => ({ name, own: int(f(s.own)), firm: int(f(s.firm)) })
  return [
    line('收到的租金', (o) => o.got),
    line('所得稅', (o) => -o.tax),
    line('房屋稅、地價稅', (o) => -o.hold),
    line('修繕', (o) => -o.fix),
    line('一年實拿（元）', (o) => o.left)
  ]
})

// 附近每一份租約一個點，業者開的是一條線。頭尾收在九成五，再遠的畫在邊上
const COLUMNS = 34
const strip = computed(() => {
  const l = whole.value?.list
  if (!l) return null
  const offer = v.value.offer ?? l[0]!
  const at = (p: number) => l[Math.round((l.length - 1) * p)]!
  const lo = Math.min(at(0.05), offer)
  const hi = Math.max(at(0.95), offer)
  const pad = (hi - lo) * 0.08 || 1000
  const x = (rent: number) => Math.min(1, Math.max(0, (rent - lo + pad) / (hi - lo + pad * 2)))
  const seen: number[] = []
  const dots = l.map((rent) => {
    const i = Math.round(x(rent) * COLUMNS)
    return { x: `${(i / COLUMNS) * 100}%`, n: (seen[i] = (seen[i] ?? 0) + 1) - 1 }
  })
  const step = Math.min(9, 40 / Math.max(1, Math.max(...seen.filter(Boolean)) - 1))
  return {
    dots: dots.map(({ x, n }) => ({ x, y: 66 - n * step })),
    offer: `${x(offer) * 100}%`,
    ticks: ticks(lo - pad, hi + pad).map((rent) => ({ rent, x: `${x(rent) * 100}%` }))
  }
})
</script>

<template>
  <EstatePaperPage site="estate" look="reckon" :notes="['租金：2025 年 12 月～2026 年 12 月簽的租約，內政部實價登錄']">
    <h1>{{ TITLE }}</h1>
    <EstateWhich :place="place" :spots="spots!" :says="`${town}・${TYPES[place.k]}・${home}`" @change="Object.assign(place, $event)" />
    <section class="part near">
      <h2>附近租多少</h2>
      <div>
        <p class="big">
          <b>{{ whole ? int(whole.rent) : '－' }}</b> 元一個月
        </p>
        <p class="told">
          <template v-if="whole">
            <span>{{ whole.close ? '附近 500 公尺，' : `整個${town}，` }}</span><span>近一年 {{ whole.list.length }} 份租約的中位數</span>
          </template>
          <template v-else-if="state === 'wait'">讀取中</template>
          <template v-else-if="state === 'lost'">附近的租金沒有讀到，重新整理再試一次。</template>
          <template v-else>{{ town }}的 {{ home }}{{ TYPES[place.k] }}，近一年的租約太少或集中在同一棟，沒有中位數。先填你自己的數字。</template>
        </p>
      </div>
      <svg v-if="strip" class="strip" role="img" :aria-label="`附近 ${whole!.list.length} 份租約的月租，和業者開的 ${int(v.offer ?? 0)} 元`">
        <line x1="0" x2="100%" y1="66" y2="66" class="base" />
        <circle v-for="(d, i) in strip.dots" :key="i" :cx="d.x" :cy="d.y" r="4.5" />
        <g v-if="v.offer">
          <line :x1="strip.offer" :x2="strip.offer" y1="18" y2="74" class="mine" />
          <text :x="strip.offer" y="12" text-anchor="middle" class="mine">業者開 {{ int(v.offer) }}</text>
        </g>
        <text v-for="t in strip.ticks" :key="t.rent" :x="t.x" y="90" text-anchor="middle">{{ int(t.rent) }}</text>
      </svg>
    </section>
    <section class="part" aria-live="polite">
      <h2>一年實拿</h2>
      <p v-for="b in bars" :key="b.name" class="bar-of">
        <span>{{ b.name }}</span><i><i :style="{ width: b.wide }" /></i><b>{{ b.left === undefined ? '－' : wan(b.left) }}</b>
      </p>
      <p v-if="need.length" class="told">{{ state === 'wait' ? '讀取中' : `填上${need.map((k) => `「${NAMES[k]}」`).join('')}就會算。` }}</p>
      <p v-else-if="even" class="told">{{ even }}</p>
      <EstateRuler
        v-else
        :need="`一年空 ${fmt(sum!.even)} 個月，兩邊一樣多`"
        :at="sum!.even / 12"
        :avg="`你填 ${v.empty} 個月`"
        :mark="v.empty! / 12"
        months
        :needs="6.4"
        :avgs="2.8"
        :label="`一年 12 個月的尺：自己租空 ${fmt(sum!.even)} 個月，兩邊一樣多；你填 ${v.empty} 個月`"
      />
    </section>
    <section class="part mine">
      <h2>改成你的數字</h2>
      <EstateField id="rent" v-model="typed.rent" :name="NAMES.rent" :hint="whole ? '附近的中位數' : ''" unit="元" ph="例如 28,000" :of="OF.rent" />
      <EstateField id="offer" v-model="typed.offer" :name="NAMES.offer" hint="先假設自己租的八折" unit="元" ph="例如 22,400" :of="OF.offer" />
      <EstateField id="empty" v-model="typed.empty" :name="NAMES.empty" hint="業者包租的，空著也照付" unit="個月" ph="例如 1" :of="OF.empty" />
      <fieldset class="rates">
        <legend>你的所得稅率</legend>
        <div class="seg">
          <label v-for="r in RATES" :key="r"><input v-model="rate" type="radio" name="rate" :value="r" />{{ r }}%</label>
        </div>
      </fieldset>
      <EstateField id="hold" v-model="typed.hold" :name="NAMES.hold" :hint="CUTS[county] ? '交給業者各減四成，上限各 1 萬元' : '照你的稅單填'" unit="元" ph="例如 18,000" :of="OF.hold" />
      <EstateField id="fix" v-model="typed.fix" :name="NAMES.fix" unit="元" ph="例如 16,000" :of="OF.fix" />
      <EstateField id="fix2" v-model="typed.fix2" :name="NAMES.fix2" hint="大修還是房東出" unit="元" ph="例如 8,000" :of="OF.fix2" />
    </section>
    <section class="part">
      <h2>怎麼算的</h2>
      <table v-if="rows.length">
        <thead>
          <tr>
            <td></td>
            <th scope="col">自己租</th>
            <th scope="col">交給業者</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.name">
            <th scope="row">{{ r.name }}</th>
            <td>{{ r.own }}</td>
            <td>{{ r.firm }}</td>
          </tr>
        </tbody>
      </table>
      <p class="small">
        自己租：租金減掉 43% 的必要費用，剩下的算所得稅（2025 年的標準）。交給有登記的業者、租約一年以上：每月租金 6,000 元以下免稅，6,000～20,000
        元的部分減 53%，超過 20,000 元的減 43%。房東是個人才有，到 2028 年 6 月 26 日（<EstateOutLink
          to="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0060125&flno=17"
          >租賃住宅市場發展及管理條例第 17 條</EstateOutLink>）。
      </p>
      <p class="small">
        <template v-if="CUTS[county]"
          >{{ county }}：交給業者，房屋稅、地價稅各減 40%，每屋各最多 1 萬元，要自己向稅捐處申請（<EstateOutLink
            to="https://laws.gov.taipei/Law/LawSearch/LawArticleContent/FL097617"
            >臺北市的自治條例</EstateOutLink>）。</template
        ><template v-else>{{ county }}：查不到交給業者可以減房屋稅、地價稅的規定，兩邊算一樣（2026 年 12 月查的）。</template
        >房子多的人，交給業者的那一間不算進名下的戶數，房屋稅的稅率是 {{ flatRate(county) }}，這裡沒有算。
      </p>
      <p class="small">房貸兩邊一樣，沒有列。稅單、修繕的數字是假設的，請改成你自己的。</p>
    </section>
  </EstatePaperPage>
</template>
