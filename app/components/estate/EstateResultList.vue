<!-- 清單：有幾個、照哪一欄排、前 60 個；底下是說明和資料來源（手機分成兩頁） -->
<script setup lang="ts">
import { cols, sortBy, sorted, update } from '~/utils/estate/found.ts'
import { go, goBack, pick } from '~/utils/estate/go.ts'
import { CELLS, conds, leasing, title } from '~/utils/estate/homes.ts'
import { cross } from '~/utils/estate/map/map.js'
import { focus, free, inside, isHome, phone, ui, zone } from '~/utils/estate/store.ts'
import { years } from '~/utils/estate/tiles.ts'
import type { Row } from '~/utils/estate/types.ts'
import { TYPES, int, sole, state } from '~/utils/estate/ways.ts'

defineProps<{ open: boolean }>()
const loaded = computed(() => ui.towns.length > 0)
const lets = computed(leasing)
const src = computed(() => ui.where === 'src')
const head = computed(() => {
  void ui.tick
  return inside() && !zone().list.length
    ? null
    : lets.value
      ? { n: int(ui.found.sum || 0), what: ` 份租約${free() ? '' : '符合'} `, where: '畫面上' }
      : { n: int(ui.hits.length), what: ` ${inside() ? '個社區' : '區'}${free() ? '' : '符合'}`, where: '' }
})
const span = computed(() => (ui.ready && !phone() ? years() : undefined))
// 手機的清單沒打開就不跟著換：每拉一格都重畫 60 列，舊手機會頓
interface Table {
  first: string
  heads: { k: string; text: string[]; sort?: 'ascending' | 'descending' }[]
  rows: { t: Row; i: number; name: string; about: string; cells: string[] }[]
}
const table = computed((was?: Table): Table => {
  if (was && phone() && ui.where !== 'list') return was
  if (was && !inside() && ui.rows[0] && isHome(ui.rows[0])) return was // 剛從一區退回來，全台的筆數還在讀，社區那張先留著
  void ui.tick
  const c = conds()
  const l = cols()
  const s = sorted()
  const one = sole()
  const about = (t: Row) =>
    !isHome(t)
      ? t.key === undefined && 'town' in t && t.town
        ? `${t.c}・${TYPES[t.k]}`
        : (t as { c: string }).c
      : `${ui.city ? `${t.of.town.t}・` : ''}${lets.value && t.nm ? `${t.a}・` : one ? (t.nm ? `${t.a}・` : '') : `${TYPES[t.k]}・`}${lets.value ? '' : `${t.now.length} 筆`}`.replace(
          /・$/,
          ''
        )
  return {
    first: lets.value && !ui.summary ? '門牌' : inside() && !lets.value ? '社區' : '鄉鎮市區',
    heads: l.map((k) => ({
      k,
      text: c[k]!.col().split('\n'),
      sort: s?.k === k ? (s.up ? ('ascending' as const) : ('descending' as const)) : undefined
    })),
    rows: ui.rows.slice(0, 60).map((t, i) => ({
      t,
      i,
      name: isHome(t) ? title(t) : t.t,
      about: about(t),
      cells: l.map((k) => {
        const v = c[k]!.get(t)
        return v === null ? '－' : c[k]!.cell(v)
      })
    }))
  }
})
function turn(e: Event) {
  span.value!.set((e.target as HTMLSelectElement).value)
  update()
}
function choose(t: Row) {
  if ('town' in t && t.town) return cross(t.town, CELLS * 0.9)
  state.within = ''
  pick(t)
  go(t)
  focus(phone() ? '.spot h2' : '.card h2')
}
</script>

<template>
  <section class="panel" :class="{ open }" :data-part="ui.where" aria-label="清單">
    <div class="head gut">
      <h2 tabindex="-1">
        <template v-if="src">說明和資料來源</template><template v-else-if="ui.failed">資料沒有載入，請重新整理這一頁</template>
        <template v-else-if="!loaded">資料載入中</template><template v-else-if="!head">只看得到週邊</template>
        <template v-else>
          <b>{{ head.n }}</b>{{ head.what }}<small v-if="head.where">{{ head.where }}</small>
        </template>
      </h2>
      <select v-if="span" class="span" aria-label="看幾年的成交" :value="span.now" @change="turn">
        <option v-for="[v, text] in span.list" :key="v" :value="v">{{ text }}</option>
      </select>
      <button type="button" class="x" aria-label="關閉" @click="goBack">×</button>
    </div>
    <p class="note gut" :hidden="src || !ui.found.note">{{ ui.found.note }}</p>
    <div class="scroll gut">
      <EstateCityDownload />
      <table class="hits">
        <thead>
          <tr v-if="table.rows.length">
            <th scope="col">{{ table.first }}</th>
            <th v-for="{ k, text, sort } in table.heads" :key="k" scope="col" :aria-sort="sort">
              <button type="button" :data-k="k" @click="sortBy(k)">
                <template v-for="(s, i) in text" :key="i"><br v-if="i" />{{ s }}</template>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ t, i, name, about, cells } in table.rows" :key="i">
            <th scope="row">
              <button type="button" @click="choose(t)">
                {{ name }}<small>{{ about }}</small>
              </button>
            </th>
            <td v-for="(v, j) in cells" :key="j">{{ v }}</td>
          </tr>
        </tbody>
      </table>
      <p class="small more" :hidden="ui.hits.length <= 60">清單只列前 60 個，其他的看地圖。</p>
      <slot />
    </div>
  </section>
</template>
