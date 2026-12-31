<!-- 一個社區（門牌）讀哪幾所、附近有什麼：走路 30 分鐘內的景點和設施、15 分鐘內的嫌惡設施 -->
<script setup lang="ts">
import { LAYERS, LEVELS, conds, groupOf, mins, pct, planned, schoolOf } from '~/utils/estate/homes.ts'
import { guestName, ui } from '~/utils/estate/store.ts'
import type { Fact, Home, Renewal } from '~/utils/estate/types.ts'

const { g } = defineProps<{ g: Home }>()
const far = (k: string) => conds()[k]?.get(g) ?? g.near[k]![0]
const list = (group: string, most: number) =>
  Object.keys(LAYERS).filter((k) => k !== 'seen' && !g.district?.[k as 'el'] && groupOf(k) === group && g.near[k] && far(k) <= most)
const good = computed(() => {
  void ui.tick
  return list('near', 30)
})
const bad = computed(() => {
  void ui.tick
  return list('far', 15).sort((a, b) => g.near[a]![0] - g.near[b]![0])
})
// 讀哪一所、走過去幾分鐘；最近的那一所不是的話說一聲。有學區的，附近那一段就不再列國小、國中
const zones = computed<Fact[]>(() =>
  LEVELS.flatMap((k) => {
    const o = g.district?.[k]
    if (!o) return []
    const names = o.at.map(schoolOf)
    const near = g.near[k]?.[1].replace(/^(市立|縣立)/, '')
    const same = near && names.some((s) => s.replace(/\(.*$/, '').startsWith(near) || near.startsWith(s.replace(/\(.*$/, '')))
    const walk = o.w?.map((v) => (v === null ? '40 分鐘以上' : `${v} 分鐘`)).join('、')
    return [
      [
        LAYERS[k]![0],
        names.join('、'),
        [
          ...(!o.cond
            ? [names.length > 1 && '共同學區，可以選一所']
            : new Set(o.cond).size === 1
              ? [o.cond[0]]
              : o.cond.map((s, i) => s && `${names[i]}：${s}`)),
          walk && `走路約 ${walk}`,
          !!near && !same && `最近的是${near}，不是這裡的學區`
        ]
          .filter(Boolean)
          .join('\n')
      ] as Fact
    ]
  })
)
// 兩份表是同一年的寫一次；新竹縣的國中、國小不同年，台北市的國小沒寫是哪一年
const year = computed(() => {
  const l = LEVELS.flatMap((k) => (g.of.district?.[k] ? [[LAYERS[k]![0], g.of.district[k]!.y] as const] : []))
  return new Set(l.map(([, y]) => y)).size === 1 && l[0]![1] ? `${l[0]![1]} 學年度` : l.map(([s, y]) => (y ? `${s}是 ${y} 學年度` : `${s}的表沒寫哪一年`)).join('，')
})
const plan = (name: string) => {
  const o = (g.of.poi.renew as [string, number, number, 0, Renewal][]).find((p) => p[0] === name)?.[4] // 隔壁區的可能不在這一區的檔裡
  return o ? `都更案，${o.u ? `${planned(o)}，` : ''}${o.d.slice(0, 4)} 年核定` : '都更案'
}
const spots = computed(() => {
  void ui.tick
  return [...(g.spots ?? [])].sort((a, b) => pct(b[0]) - pct(a[0])).slice(0, 5)
})
</script>

<template>
  <template v-if="zones.length">
    <h3 class="cap">學區</h3>
    <EstateFacts :rows="zones" />
    <p class="small">{{ year }}。學校額滿會改分發，以學校通知為準。</p>
  </template>
  <template v-if="spots.length">
    <h3 class="cap">外國客去過的景點（走路 30 分鐘內）</h3>
    <ul class="nearby">
      <li v-for="[o, m] in spots" :key="o.n">
        <i :style="{ background: LAYERS.seen![2] }">景</i><span>{{ o.n }}</span>
        <small>{{ m ? `${!o.g ? '走到中心點' : o.to ? `走到${o.to}` : '走路'} ${m} 分鐘` : '在裡面' }}</small>
        <b>{{ pct(o) }}%</b>
      </li>
    </ul>
    <p class="small">% 是受訪的{{ guestName() }}旅客裡去過的比例，2025 年。</p>
  </template>
  <template
    v-for="{ title, l } in [
      { title: '附近（走路時間）', l: good },
      { title: '嫌惡設施（走路 15 分鐘內）', l: bad }
    ]"
    :key="title"
  >
    <h3 v-if="l.length || l === bad" class="cap">{{ title }}</h3>
    <ul v-if="l.length" class="nearby">
      <li v-for="k in l" :key="k">
        <i :style="{ background: LAYERS[k]![2] }">{{ LAYERS[k]![1] }}</i>
        <span>{{ k === 'renew' ? plan(g.near[k]![1]) : g.near[k]![1] || LAYERS[k]![0] }}</span>
        <b>{{ k === 'renew' ? '約 ' : '' }}{{ mins(far(k)) }}</b>
      </li>
    </ul>
  </template>
  <p class="small">{{ bad.length ? '' : '圖上查不到。' }}沒列出來的不代表沒有。</p>
</template>
