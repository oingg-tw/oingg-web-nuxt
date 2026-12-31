<!-- 一個社區：多少錢、行情、幾坪、跟鄰居隔多遠、附近、災害，和每一筆成交 -->
<script setup lang="ts">
import { apart, conds, core, middle, plates, ym, zoningFact } from '~/utils/estate/homes.ts'
import { ui } from '~/utils/estate/store.ts'
import type { Fact, Home } from '~/utils/estate/types.ts'
import { APART, FEW, FLOOD_SIM, TYPES, fmt, from, int } from '~/utils/estate/ways.ts'

const { g } = defineProps<{ g: Home }>()
const house = computed(() => g.k === 'h')
const town = computed(() => g.of.town)
// 照現在的條件算的
const now = computed(() => {
  void ui.tick
  const some = g.hit && g.now.length < g.s.length
  const n = core(g, 4).length
  const total = conds().total!.get(g)
  return {
    some,
    hit: new Set(some ? g.now : []),
    one: middle(g),
    top: [
      ['總價', total === null ? '－' : int(total), '萬'],
      ['屋齡', g.age ?? '－', g.age === null ? '' : '年'],
      ...(g.spot ? [['附近車位', int(g.spot), '萬']] : [])
    ] as [string, string | number, string][],
    about: `${g.hit ? '' : '沒有符合的，'}總價${n === 1 ? '只有 1 筆成交' : `是${g.hit ? (some ? '符合條件的' : '') : '全部'} ${n} 筆成交的中位數`}`
  }
})
const built = computed(() => [g.y && `${g.y.slice(0, 4)} 年 ${+g.y.slice(5)} 月完工`, g.n && `${g.n} 層樓`].filter(Boolean))
// 權狀拆開來：室內是主建物加陽台，公設比照權狀的寫法算，剩下的是雨遮這些附屬建物，三塊加起來 100%
const size = computed(() => {
  const s = now.value.one
  if (!s) return null
  const shared = s[10]
  const room = Math.min(100 - (shared ?? 0), Math.round((s[8]! / s[2]) * 100))
  return {
    rows: [
      ['權狀坪數', `${fmt(s[2])} 坪`, house.value ? '' : shared === undefined ? '含公設；車位沒寫幾坪，可能也算在裡面' : '含公設，不含車位'],
      ['室內坪數', `${fmt(s[8]!)} 坪`, s[9] ? `主建物加陽台，陽台 ${fmt(s[9])} 坪` : '主建物，陽台沒有分開寫']
    ] as Fact[],
    parts:
      house.value || shared === undefined
        ? []
        : (
            [
              ['in', '室內', room],
              ['eave', '雨遮等', 100 - room - shared],
              ['own', '公設比', shared]
            ] as [string, string, number][]
          ).filter(([n, , v]) => v || n === 'own')
  }
})
// 在哪一種分區、跟鄰居隔多遠、一層幾戶、有沒有管理組織
const door = computed<Fact[]>(() => {
  const shared = g.s.filter((s) => s[7]).length
  return [
    ...zoningFact(g),
    house.value
      ? [
          '最近的門牌',
          g.gap === undefined ? '沒有資料' : `${g.gap} 公尺`,
          g.gap! >= APART ? '可能是獨棟，不是保證' : g.gap === 0 ? '同一個位置還有別的門牌' : ''
        ]
      : [
          '一層幾戶',
          shared ? '有 3 戶以上的' : '沒有資料',
          shared && shared < g.s.length ? '其中幾個門號' : shared ? '' : '登錄的地址裡，沒看到同一層 3 戶以上'
        ],
    ['管理組織', g.org === undefined ? '沒有資料' : g.org ? '有' : '沒有', '實價登錄寫的']
  ]
})
// 買到以後可以怎麼租：能不能登記民宿只是說明，不替人篩掉
const use = computed<Fact[] | null>(() => {
  const t = town.value
  const k = t[g.k]
  const some = k[3]! >= FEW
  return !from().startsWith('buy')
    ? null
    : [
        ['租給長住的人', some ? `一個月 ${int(k[5]!)} 元` : '－', some ? `${t.t}的${TYPES[g.k]}整間，中位數` : `${t.t}的${TYPES[g.k]}租約太少`],
        house.value
          ? ['日租', '要先登記民宿', `${t.b[0] ? `${t.t}有 ${int(t.b[0])} 家登記的` : `${t.t}還沒有登記的民宿`}；土地、執照都符合才行`]
          : ['日租', '不能登記民宿', '公寓大廈的一戶不行，整棟一起申請才可以']
      ]
})
// 在範圍裡、旁邊 50 公尺內有、不在
const risk = computed<Fact[]>(() => {
  const d = g.of
  const where = (v: unknown, yes: string, name: string): [string, string] =>
    v && v !== -1 ? [yes, name] : [v ? '旁邊 50 公尺內有' : '不在範圍裡', name]
  const e = g.e
  const wet = g.w
  const salt = g.salt
  const deep = `${['0.3～0.5', '0.5～1', '1～2', '2～3', '3'][g.f! - 1]} 公尺${g.f === 5 ? '以上' : ''}`
  return [
    FLOOD_SIM && ['淹水模擬', ...(d.risk.includes('flood') ? where(g.f, deep, '一天下 500 毫米雨的模擬') : ['沒有資料', ''])],
    [
      '淹水紀錄',
      wet
        ? `${wet
            .slice(1)
            .map((n) => n + 2020)
            .join('、')} 年`
        : '沒有查到',
      wet ? (wet[0] ? `離 ${wet[0]} 公尺` : '就在旁邊') : '300 公尺內，2021～2025 年'
    ],
    [
      '淹過的範圍',
      ...(!d.asks
        ? ['沒有資料', '']
        : Array.isArray(e)
          ? [`${e.slice(1).join('、')} 年`, e[0] ? `最深 ${e[0] / 100} 公尺` : '沒有寫多深']
          : [e ? '旁邊 50 公尺內有' : '沒有畫到', town.value.c === '台北市' ? '1991～2026 年' : '2004～2016 年的大淹水'])
    ],
    ['斷層', ...where(g.q, '在範圍裡', typeof g.q === 'string' ? `${g.q}地質敏感區` : '已公告的 22 條，另外 5 條還沒有範圍檔')],
    ['山崩', ...where(g.l, '在範圍裡', '山崩與地滑地質敏感區')],
    d.risk.includes('sink') && ['地層下陷', g.s2 ? `一年 ${['1～2', '2～3', '3'][g.s2 - 1]} 公分${g.s2 === 3 ? '以上' : ''}` : '一年不到 1 公分', ''],
    !!d.salt && [
      '海砂屋',
      salt?.[3] ? '門牌在名冊上' : salt ? '附近有列管的' : '附近沒有列管的',
      salt ? `${salt[3] ? '' : `離 ${salt[0]} 公尺，`}${salt[1] ? '要拆除重建' : '可以補強'}` : '100 公尺內'
    ]
  ].filter(Boolean) as Fact[]
})
// 預售約交屋後才登錄，日期和價錢都是簽約那時候的
const early = computed(() => new Set(g.s.filter((s) => apart(g, s) === '預售約')))
</script>

<template>
  <p class="sub">{{ TYPES[g.k] }}{{ g.nm || g.o! > 1 ? `・${plates(g)}` : '' }}</p>
  <EstateNumbers class="three" :list="now.top" />
  <p class="sub">
    {{ now.about
    }}<template v-for="s in built" :key="s"
      >・<span>{{ s }}</span>
    </template>
  </p>
  <EstateHomeWorth :g="g" />
  <template v-if="size">
    <h3 class="cap">坪數</h3>
    <EstateFacts :rows="size.rows" />
    <template v-if="size.parts.length">
      <p class="parts" aria-hidden="true">
        <template v-for="[n, , v] in size.parts" :key="n"><i v-if="v" :class="n" :style="{ flex: v }" /></template>
      </p>
      <ul class="shares">
        <li v-for="[n, name, v] in size.parts" :key="n">
          <i :class="n" />{{ name }} <b>{{ v }}%</b>
        </li>
      </ul>
    </template>
  </template>
  <h3 class="cap">跟鄰居</h3>
  <EstateFacts :rows="door" />
  <template v-if="use">
    <h3 class="cap">買到以後可以怎麼租</h3>
    <EstateFacts :rows="use" />
    <EstateReckonLink :g="g" />
  </template>
  <EstateNearby :g="g" />
  <h3 class="cap">災害範圍</h3>
  <EstateFacts :rows="risk" />
  <p class="small">
    {{ FLOOD_SIM ? '淹水模擬圖依規定只供防災參考。' : '' }}沒有查到、不在範圍裡，都不代表不會發生；靠近邊界的以公告的圖為準。{{
      g.of.salt ? '海砂屋只有台北市的名冊，沒列的不代表不是。' : ''
    }}
  </p>
  <details v-if="g.salt" class="fold">
    <summary>名冊上那一案的門牌</summary>
    <p>{{ g.salt[2] }}</p>
  </details>
  <h3 class="cap">近三年成交 {{ g.s.length }} 筆{{ now.some ? '，有底色的符合條件' : '' }}</h3>
  <p v-if="early.size" class="small">{{ early.size === g.s.length ? '都' : `其中 ${early.size} 筆` }}是預售約，價錢是簽約那時候談的。</p>
  <table class="deals">
    <thead>
      <tr>
        <th scope="col">成交</th>
        <th scope="col">樓層</th>
        <th scope="col">坪數</th>
        <th scope="col">總價<br />（萬元）</th>
        <th scope="col">每坪<br />（萬元）</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(s, i) in g.s.slice(0, 40)" :key="i" :class="{ hit: now.hit.has(s) }">
        <th scope="row">{{ ym(s[0]) }}<small v-if="early.has(s)">預售</small><small v-else-if="g.odd?.has(s)">特殊交易</small></th>
        <td>{{ house ? '整棟' : s[1] }}</td>
        <td>
          {{ fmt(s[2]) }}<small v-if="s[8] && s[6] && s.length < 11 && !house">可能含車位</small><small v-if="s[8]">室內 {{ fmt(s[8]) }}</small>
        </td>
        <td>
          {{ int(s[4]) }}<small v-if="s[6]">含車位{{ s[6] > 0 ? ` ${int(s[6])}` : '' }}</small>
        </td>
        <td>{{ s[5] ? fmt(s[5]) : '－' }}</td>
      </tr>
    </tbody>
  </table>
  <p v-if="g.s.length > 40" class="small">只列最近 40 筆。</p>
</template>
