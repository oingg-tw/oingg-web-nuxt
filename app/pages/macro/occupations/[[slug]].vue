<script setup lang="ts">
import { Search } from '@element-plus/icons-vue'
import type { OccupationEntry, OccupationPageData } from '#shared/types/occupation'
import type { SortableColumn } from '~/components/shared/SharedSortableTable.vue'

// 職業薪水（2027-01-01，使用者：「職業設計圖放去總經，可以開工」；設計 https://claude.ai/artifact/N3Zvnz5aXRTuqHa8Bf8XGk）。/macro/occupations 是全部職業，
// /macro/occupations/nurse 是選好一種：每張圖都標出它（使用者：「泡泡太小我找不到我自己」）。圖在前、表收在最後（「圖表 > 表格 > 文字描述」）。
// 勞動部的抽樣調查，只有領薪水的全時員工；只寫過去的數字，不寫哪一行好、不寫未來
definePageMeta({ key: 'macro-occupations' })
const LIST = '/macro/occupations'

const route = useRoute()
const slug = computed(() => String(route.params.slug ?? ''))
const { data, error, refresh } = await useFetch<OccupationPageData>('/api/hub/occupations', { query: { slug }, key: 'hub-occupations' })
if (error.value || !data.value) throw createError(error.value?.statusCode === 404 ? { statusCode: 404, statusMessage: '找不到這個職業', fatal: true } : { statusCode: 503, statusMessage: '職業薪水的資料暫時無法取得', fatal: true })
watchLoadFailure('hub-occupations', () => error.value, refresh)
// 換職業時網址先變、資料後到：畫面照資料的那一種，兩邊才不會對不上
const occupations = computed(() => data.value!.occupations)
const me = computed(() => occupations.value.find(row => row.slug === data.value!.slug) ?? null)
const name = computed(() => (me.value ? flatName(me.value.name) : ''))
const year = computed(() => data.value!.payYear)
const findEntry = (code: string) => occupations.value.find(row => row.slug === code)!

// 一年領多少
const payAnswer = computed(() => {
  const top = occupations.value[0]!, bottom = occupations.value.filter(row => row.people >= MIN_COMPARED_PEOPLE).at(-1)!
  return me.value
    ? `${name.value} ${year.value} 年平均 ${payText(me.value.pay)} 萬元。100 個上班族裡，${shareBelow(occupations.value, me.value)} 個做的工作薪水比這個低。`
    : `${year.value} 年平均最高的是${flatName(top.name)}，${payText(top.pay)} 萬元；最低的是${flatName(bottom.name)}，${payText(bottom.pay)} 萬元。`
})
const near = computed(() => (me.value ? neighbours(occupations.value, me.value) : null))
const dotSize = (row: OccupationEntry) => `${Math.max(row === me.value ? 15 : 9, Math.min(38, 0.075 * Math.sqrt(row.people)))}px`

// 換一行差多少。行業多的職業只列最高 6 種與最低 4 種
const industries = computed(() => { const all = data.value!.industries; return all.length > 10 ? [...all.slice(0, 6), ...all.slice(-4)] : all })
const moveAnswer = computed(() => {
  if (!me.value) {
    const { slug: code, low, high } = data.value!.ranges[0]!
    return `差最多的是${flatName(findEntry(code).name)}：在${low.name}平均 ${payText(low.pay)} 萬元，在${high.name} ${payText(high.pay)} 萬元。`
  }
  const all = data.value!.industries
  if (all.length < 2) return all[0] ? `做這份工作的人大多在${all[0].name}，沒有別的行業可以比。` : '做這份工作的人太少，分不出各行業。'
  return `最高的是${all[0]!.name}，${payText(all[0]!.pay)} 萬元；最低的是${all.at(-1)!.name}，${payText(all.at(-1)!.pay)} 萬元。`
})
// 三十幾萬到三百多萬，用對數才看得出低薪那幾種的差別
const placeOf = (pay: number) => {
  const low = Math.min(...data.value!.ranges.map(row => row.low.pay)), high = Math.max(...data.value!.ranges.map(row => row.high.pay))
  return `${(Math.log(pay / low) / Math.log(high / low) * 100).toFixed(1)}%`
}

// 薪水 × 加薪
const means = computed(() => ({ pay: average(occupations.value, row => row.pay), change: average(occupations.value, row => row.change) }))
const changeAnswer = computed(() => {
  const { pay, change } = means.value
  if (me.value) return me.value.change === null ? `${name.value}沒有 ${data.value!.comparedYear} 年可以比的數字，圖上沒有這一種。` : `${name.value}兩年${changeWords(me.value.change)}，全部職業平均${changeWords(change)}。`
  const both = occupations.value.filter(row => row.pay > pay && (row.change ?? 0) > change).sort((a, b) => b.people - a.people).slice(0, 3)
  return `兩個都比平均高的工作裡，人最多的是${both.map(row => flatName(row.name)).join('、')}。全部職業平均 ${payText(pay)} 萬元，兩年${changeWords(change)}。`
})

// 我的工作：站上同一種下拉。找不到時留一列說明，不能選
const keyword = ref('')
const autocompleteRef = ref<{ $el?: Node, focus?: () => void } | null>(null)
useAutocompleteActiveDescendantFix(autocompleteRef)
type Option = { to: string; name: string; source: string; value: string }
function suggest(text: string, callback: (options: Option[]) => void) {
  // 公務員、警察、老師、軍人不在這份調查裡，另外一頁用官方的薪級表寫
  const found = [
    ...searchPublicPay(text).map(({ type, label }) => ({ to: publicPayPath(type), name: label, source: '照官方薪級表', value: label })),
    ...searchOccupations(occupations.value, text).map(row => ({ to: `${LIST}/${row.slug}`, name: flatName(row.name), source: row.source, value: flatName(row.name) }))
  ]
  callback(found.length || !text.trim() ? found : [{ to: '', name: `找不到「${text.trim()}」，換個說法試試`, source: '', value: text }])
}
function pick(option: Record<string, unknown>) {
  if (!option.to) return
  keyword.value = ''
  void navigateTo(String(option.to))
}
// 按「換一個」回到全部職業，資料到了、輸入框畫出來以後把游標放進去
let refocus = false
function change() {
  refocus = true
  void navigateTo(LIST)
}
watch(me, async () => {
  if (me.value || !refocus) return
  refocus = false
  await nextTick()
  autocompleteRef.value?.focus?.()
})
const QUICK = ['office-clerk', 'sales-representative', 'shop-assistant', 'nurse', 'software-engineer', 'assembler']
const quick = computed(() => QUICK.flatMap(code => occupations.value.find(row => row.slug === code) ?? []))

const columns: SortableColumn<OccupationEntry>[] = [
  { key: 'name', label: '職業' },
  { key: 'pay', label: '薪水（萬元）', num: true, sortValue: row => row.pay },
  { key: 'change', label: '兩年加了（%）', num: true, sortValue: row => row.change },
  { key: 'people', label: '人數', num: true, sortValue: row => row.people }
]

const heading = computed(() => (me.value ? `${name.value}一年領多少？` : '各種工作一年領多少？'))
const breadcrumbs = computed(() => [{ label: '首頁', to: '/macro' }, { label: '職業薪水', to: LIST }, ...(me.value ? [{ label: name.value, to: `${LIST}/${me.value.slug}` }] : [])])
useHubPageSeo({
  title: () => (me.value ? `${name.value}薪水：平均年薪 ${payText(me.value.pay)} 萬元` : '各職業平均薪水：200 多種工作一年領多少'),
  description: () => clampDescription(me.value
    ? `${payAnswer.value}${moveAnswer.value}${me.value.change === null ? '' : `兩年${changeWords(me.value.change)}。`}資料來源：勞動部職類別薪資調查。`
    : `${payAnswer.value}選自己的工作，看薪水排在哪裡、換一個行業差多少、兩年加了多少。資料來源：勞動部職類別薪資調查。`),
  path: () => (me.value ? `${LIST}/${me.value.slug}` : LIST),
  breadcrumbs
})
</script>

<template>
  <div class="app-page app-page--compact occupation-page">
    <h1 class="app-page__title">{{ heading }}</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <MacroNav :active-to="LIST" :current-label="name || undefined" />

    <div v-if="me" class="occupation-page__who app-sticky-bar">
      <span class="occupation-page__mine"><span>我的工作</span><b>{{ name }}</b></span>
      <el-button @click="change">換一個</el-button>
    </div>
    <div v-else class="occupation-page__pick">
      <label id="occupation-pick-label" for="occupation-pick">我的工作是</label>
      <ClientOnly>
        <el-autocomplete id="occupation-pick" ref="autocompleteRef" v-model="keyword" class="occupation-page__input" popper-class="app-search-popper" :fetch-suggestions="suggest" placeholder="例如 會計、護理師" aria-label="我的工作是" clearable highlight-first-item @select="pick">
          <template #prefix><el-icon><Search /></el-icon></template>
          <template #default="{ item }">
            <span class="occupation-page__option">{{ item.name }}<small v-if="item.source && item.source !== item.name">{{ item.source }}</small></span>
          </template>
        </el-autocomplete>
        <template #fallback><span class="occupation-page__input select-placeholder">例如 會計、護理師</span></template>
      </ClientOnly>
      <ul class="hub-chip-list">
        <li v-for="row in quick" :key="row.slug"><NuxtLink :to="`${LIST}/${row.slug}`" class="hub-chip">{{ flatName(row.name) }}</NuxtLink></li>
      </ul>
    </div>

    <section class="stock-page-section" aria-labelledby="occupation-pay">
      <h2 id="occupation-pay" class="stock-page-section__title">{{ me ? `${name}的薪水在哪一層？` : '哪些工作薪水高，做的人多？' }}</h2>
      <p class="hub-answer">{{ payAnswer }}</p>
      <div class="app-card occupation-page__card" :class="{ 'occupation-page__split': near }">
        <MacroOccupationFloors :occupations="occupations" :me="me" />
        <ol v-if="near" class="occupation-page__near" aria-label="薪水跟這份工作差不多的職業（萬元）">
          <li class="occupation-page__end">{{ near.top ? '最高' : '↑ 薪水更高' }}</li>
          <li v-for="row in near.rows" :key="row.slug" :class="{ 'occupation-page__near-me': row === me }">
            <span class="occupation-page__pay">{{ payText(row.pay) }}</span>
            <i class="app-data-mark" :style="{ width: dotSize(row), height: dotSize(row) }" />
            <span><b v-if="row === me">{{ name }}</b><NuxtLink v-else :to="`${LIST}/${row.slug}`">{{ flatName(row.name) }}</NuxtLink><small>{{ peopleText(row.people) }}{{ row.people < MIN_COMPARED_PEOPLE ? '，人數少，數字起伏大' : '' }}</small></span>
          </li>
          <li class="occupation-page__end">{{ near.bottom ? '最低' : '↓ 薪水更低' }}</li>
        </ol>
      </div>
      <p class="hub-answer">一層是一種薪水，房間越大，做的人越多。點一層可以走進去看。</p>
    </section>

    <section class="stock-page-section" aria-labelledby="occupation-move">
      <h2 id="occupation-move" class="stock-page-section__title">{{ me ? `${name}，去哪一行領得多？` : '同樣的工作，換一行差多少？' }}</h2>
      <p class="hub-answer">{{ moveAnswer }}</p>
      <div v-if="me ? industries.length > 1 : data!.ranges.length" class="app-card occupation-page__card">
        <p class="occupation-page__unit">一年，萬元</p>
        <ul v-if="me" class="occupation-page__bars" :style="{ '--mean': me.pay / industries[0]!.pay }">
          <li v-for="row in industries" :key="row.code">
            <span class="occupation-page__bar-name">{{ row.name }}</span>
            <span class="occupation-page__bar"><i class="app-data-mark" :class="{ 'occupation-page__bar--over': row.pay >= me.pay }" :style="{ '--share': row.pay / industries[0]!.pay }" /><span>{{ payText(row.pay) }}</span></span>
          </li>
        </ul>
        <ul v-else class="occupation-page__ranges">
          <li v-for="{ slug: code, low, high } in data!.ranges" :key="code">
            <NuxtLink :to="`${LIST}/${code}`">{{ flatName(findEntry(code).name) }}</NuxtLink>
            <span class="occupation-page__mean">平均 {{ payText(findEntry(code).pay) }}</span>
            <span class="occupation-page__rail"><i class="app-data-mark" :style="{ left: placeOf(low.pay), right: `calc(100% - ${placeOf(high.pay)})` }" /><b class="app-data-mark" :style="{ left: placeOf(findEntry(code).pay) }" /></span>
            <span class="occupation-page__low">{{ low.name }} {{ payText(low.pay) }}</span>
            <span class="occupation-page__high">{{ high.name }} {{ payText(high.pay) }}</span>
          </li>
        </ul>
      </div>
      <p v-if="me && data!.industries.length > 1" class="hub-answer">虛線是這份工作的平均 {{ payText(me.pay) }} 萬元。{{ data!.industries.length > 10 ? `${data!.industries.length} 種行業裡，列出最高的 6 種和最低的 4 種。` : '' }}</p>
    </section>

    <section class="stock-page-section" aria-labelledby="occupation-change">
      <h2 id="occupation-change" class="stock-page-section__title">哪些工作薪水高，又加得多？</h2>
      <p class="hub-answer">{{ changeAnswer }}</p>
      <div class="app-card occupation-page__card">
        <MacroOccupationQuadrant :occupations="occupations" :me="me" :label="`每一種職業一個圓，越右邊薪水越高，越上面兩年加得越多。${changeAnswer}`" />
      </div>
      <p class="hub-answer">「兩年加了」是 {{ year }} 年的薪水跟 {{ data!.comparedYear }} 年比。虛線是全部職業的平均，圓越大做的人越多。</p>
    </section>

    <section class="stock-page-section" aria-labelledby="occupation-all">
      <h2 id="occupation-all" class="stock-page-section__title">全部 {{ occupations.length }} 種職業的薪水</h2>
      <p v-if="me" class="hub-answer"><NuxtLink :to="`${LIST}#occupation-all`" class="hub-inline-link">看全部職業的表格</NuxtLink></p>
      <details v-else class="app-disclosure">
        <summary>打開表格</summary>
        <SharedSortableTable :rows="occupations" :columns="columns" :row-key="row => row.slug" label="各職業的薪水、加薪和人數" :caption="`${year} 年的平均全年薪水，加薪是跟 ${data!.comparedYear} 年比`">
          <template #row="{ row }">
            <th scope="row" class="seo-table__text"><NuxtLink :to="`${LIST}/${row.slug}`">{{ flatName(row.name) }}</NuxtLink><small v-if="row.people < MIN_COMPARED_PEOPLE" class="seo-table__sub">人數少，數字起伏大</small></th>
            <td class="seo-table__num">{{ payText(row.pay) }}</td>
            <td class="seo-table__num">{{ row.change === null ? '－' : minusSign(row.change.toFixed(1)) }}</td>
            <td class="seo-table__num">{{ groupThousands(String(row.people)) }}</td>
          </template>
        </SharedSortableTable>
      </details>
    </section>

    <section class="stock-page-section" aria-labelledby="occupation-guide">
      <h2 id="occupation-guide" class="stock-page-section__title">這些數字怎麼來的？</h2>
      <p v-if="me" class="hub-answer">{{ name }}在勞動部的調查裡叫「{{ me.source }}」。</p>
      <p class="hub-answer">勞動部每年抽大約 1 萬家公司來問，不是問每一個人。只有領薪水的全時員工，不含自己當老闆和接案的人，也沒有農林漁牧業、政府機關和各級學校。<template v-for="(other, index) in PUBLIC_PAY_KINDS" :key="other.type">{{ index ? '、' : '' }}<NuxtLink :to="publicPayPath(other.type)" class="hub-inline-link">{{ other.label }}</NuxtLink></template>的薪水另外照官方薪級表寫。</p>
      <p class="hub-answer">薪水是一整年的平均，含獎金，不含加班費和免稅的伙食津貼。少數人領很多時會把平均拉高。「兩年加了」沒有扣掉物價上漲。不到 1,000 人的職業，數字容易忽高忽低，不拿來跟別的比；不到 100 人的沒有列。</p>
    </section>

    <SharedOpenDataSource source="勞動部（2026）受僱員工人數、每人薪資-工業及服務業(按職類別分) 等各行業的資料集（職類別薪資調查）" />
  </div>
</template>

<style scoped>
.occupation-page > section {
  margin-top: 16px;
}

.occupation-page__card {
  padding: 16px;
}

/* 選好以後黏在頁首下面（手機），捲到哪張圖都知道在看誰 */
.occupation-page__who {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.occupation-page__mine {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;

  span {
    flex: none;
    color: var(--el-text-color-secondary);
  }

  b {
    overflow: hidden;
    font-size: 1.125rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.occupation-page__pick {
  display: grid;
  gap: 8px;

  label {
    font-weight: 600;
  }
}

/* :deep：el-autocomplete 的根元素沒帶這一頁的 scope 屬性（同課程的換一家公司） */
.occupation-page__pick :deep(.occupation-page__input),
.occupation-page__input {
  width: 100%;
  max-width: 24rem;
}

.occupation-page__option {
  display: flex;
  align-items: baseline;
  gap: 10px;

  small {
    overflow: hidden;
    color: var(--el-text-color-secondary);
    font-size: 0.875rem;
    text-overflow: ellipsis;
  }
}

.occupation-page__split {
  display: grid;
  gap: 20px;
}

@media (min-width: 768px) {
  .occupation-page__split {
    grid-template-columns: minmax(0, 1fr) 17rem;
    align-items: start;
    gap: 24px;
  }
}

/* 薪水跟我差不多的幾種：一條直線，點的大小是人數 */
.occupation-page__near {
  margin: 0;
  padding: 0;
  list-style: none;
}

.occupation-page__near li {
  position: relative;
  display: grid;
  grid-template-columns: 3.25rem 3.25rem minmax(0, 1fr);
  align-items: center;
  min-height: 3rem;
  line-height: 1.35;
}

.occupation-page__near li::before {
  content: '';
  position: absolute;
  inset-block: 0;
  left: 4.875rem;
  border-left: 2px solid var(--app-divider);
}

.occupation-page__near i {
  position: relative;
  justify-self: center;
  border: 1px solid var(--el-color-primary);
  border-radius: 50%;
  background: var(--el-color-primary-light-7);
}

.occupation-page__near small {
  display: block;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.occupation-page__near a {
  color: var(--el-text-color-primary);
  text-decoration: none;
}

.occupation-page__near a:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.occupation-page__near a:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.occupation-page__pay {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.occupation-page__near .occupation-page__near-me {
  border-radius: 8px;
  background: var(--el-color-primary-light-9);
  font-weight: 700;

  i {
    background: var(--el-color-primary);
  }

  small {
    font-weight: 400;
  }
}

.occupation-page__near .occupation-page__end {
  display: block;
  min-height: 0;
  padding: 2px 0 2px 6.5rem;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.occupation-page__near .occupation-page__end::before {
  display: none;
}

.occupation-page__unit {
  margin: 0 0 8px;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
  text-align: right;
}

.occupation-page__bars,
.occupation-page__ranges {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 各行業的長條；虛線是這份工作的平均，一列一段接起來 */
.occupation-page__bars li {
  display: grid;
  gap: 4px;
  padding-block: 6px;
}

.occupation-page__bar-name {
  font-weight: 600;
}

.occupation-page__bar {
  --room: calc(100% - 4rem);
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  font-variant-numeric: tabular-nums;

  i {
    flex: none;
    width: calc(var(--room) * var(--share));
    height: 1.25rem;
    border-radius: 0 4px 4px 0;
    background: var(--el-color-primary-light-7);
  }

  .occupation-page__bar--over {
    background: var(--el-color-primary-light-3);
  }

  /* 數字墊卡片的底色，平均那條虛線穿過去時不壓到字 */
  span {
    z-index: 1;
    background: var(--app-card-bg);
  }
}

.occupation-page__bar::after {
  content: '';
  position: absolute;
  inset-block: -6px;
  left: calc(var(--room) * var(--mean));
  border-left: 1px dashed var(--el-text-color-primary);
}

/* 同一種工作：線的兩頭是最低和最高的行業，點是平均 */
.occupation-page__ranges li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px 12px;
  padding-block: 10px;
  border-top: 1px solid var(--app-divider);
}

.occupation-page__ranges li:first-child {
  border-top: 0;
}

.occupation-page__ranges a {
  justify-self: start;
  color: var(--el-color-primary-dark-2);
  font-weight: 600;
  text-underline-offset: 3px;
}

.occupation-page__mean,
.occupation-page__low,
.occupation-page__high {
  color: var(--el-text-color-regular);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.occupation-page__high {
  text-align: right;
}

.occupation-page__rail {
  position: relative;
  grid-column: 1 / -1;
  height: 1rem;

  i {
    position: absolute;
    top: 4px;
    height: 8px;
    border-radius: 4px;
    background: var(--el-color-primary-light-7);
  }

  b {
    position: absolute;
    top: 1px;
    width: 14px;
    height: 14px;
    margin-left: -7px;
    border: 2px solid var(--app-card-bg);
    border-radius: 50%;
    background: var(--el-color-primary);
  }
}

@media (min-width: 768px) {
  .occupation-page__bars li {
    grid-template-columns: 11rem minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    padding-block: 5px;
  }

  .occupation-page__bar::after {
    inset-block: -5px;
  }

  .occupation-page__ranges li {
    grid-template-columns: 7rem 6rem 9rem minmax(0, 1fr) 11rem;
    align-items: center;
  }

  .occupation-page__rail {
    grid-column: auto;
    order: 1;
  }

  .occupation-page__low {
    text-align: right;
  }

  .occupation-page__high {
    order: 2;
    text-align: left;
  }
}
</style>
