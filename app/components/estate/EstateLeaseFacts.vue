<!-- 租金地圖上的一個門牌：月租的中位數，和近一年在那裡簽的每一份租約 -->
<script setup lang="ts">
import { conds, kind, ym, zoningFact } from '~/utils/estate/homes.ts'
import { ui } from '~/utils/estate/store.ts'
import type { Home } from '~/utils/estate/types.ts'
import { KINDS, TYPES, fmt, int } from '~/utils/estate/ways.ts'

const { g } = defineProps<{ g: Home }>()
const all = computed(() => g.s.filter((s) => s[5] === kind()))
const now = computed(() => {
  void ui.tick
  const n = g.now.length
  const some = g.hit && n < all.value.length
  const rents = g.now.map((s) => s[4])
  const size = conds().size!.get(g)
  const about = [
    n > 1
      ? `${!g.hit ? '沒有符合的，這是全部 ' : some ? '符合條件的 ' : ''}${n} 份租約的中位數`
      : `只有一份${g.hit ? (some ? '符合條件' : '租約') : '租約，不符合'}`,
    n > 1 && `${int(Math.min(...rents))}～${int(Math.max(...rents))} 元`,
    g.y && `${g.y.slice(0, 4)} 年 ${+g.y.slice(5)} 月完工`
  ]
  return {
    some,
    hit: new Set(some ? g.now : []),
    about: about.filter(Boolean).join('・'),
    top: [
      ['月租', int(conds().rent!.get(g)!), '元'],
      ['坪數', size === null ? '－' : fmt(size), size === null ? '' : '坪'],
      ['屋齡', g.age ?? '－', g.age === null ? '' : '年'],
      ['租約', int(n), '份']
    ] as [string, string | number, string][]
  }
})
const floor = (v: string | number) => (v === '全' ? '整棟' : String(v).length > 4 ? '－' : v || '－')
</script>

<template>
  <p class="sub">{{ TYPES[g.k] }}{{ g.nm ? `・${g.a}` : '' }}</p>
  <EstateNumbers :list="now.top" />
  <p class="sub">{{ now.about }}</p>
  <EstateReckonLink :g="g" />
  <h3 class="cap">近一年簽的 {{ all.length }} 份{{ KINDS[kind()] }}租約{{ now.some ? '，有底色的符合條件' : '' }}</h3>
  <table class="deals">
    <thead>
      <tr>
        <th scope="col">簽約</th>
        <th scope="col">樓層</th>
        <th v-if="!kind()" scope="col">幾房</th>
        <th scope="col">坪數</th>
        <th scope="col">月租<br />（元）</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(s, i) in all.slice(0, 40)" :key="i" :class="{ hit: now.hit.has(s) }">
        <th scope="row">{{ ym(s[0]) }}</th>
        <td>{{ floor(s[1]) }}</td>
        <td v-if="!kind()">{{ s[3] || '－' }}</td>
        <td>{{ fmt(s[2]) }}</td>
        <td>{{ int(s[4]) }}</td>
      </tr>
    </tbody>
  </table>
  <p class="small">月租不含車位。{{ all.length > 40 ? '只列最近 40 份。' : '' }}</p>
  <h3 class="cap">跟鄰居</h3>
  <EstateFacts :rows="[...zoningFact(g), ['管理組織', g.org === undefined ? '沒有資料' : g.org ? '有' : '沒有', '實價登錄寫的']]" />
  <EstateNearby :g="g" />
</template>
