<script setup lang="ts">
import type { PublicPayGrade, PublicPayPage } from '#shared/types/public-pay'

// 公務員、警察、老師、軍人一個月領多少（2027-01-01，使用者：「公務員、軍警和學校老師 這種GOV沒資料嗎?」，設計選橫條：「橫條更直觀，因為縱軸很好找自己」；
// 設計 https://claude.ai/artifact/VKy71NFbBo1Fz5VoJyXtCs）。職業薪水的調查沒有這四種人，從那一頁的搜尋進來。官方薪級表上的月薪，不跟那一頁的全年平均放在一起比
definePageMeta({ path: '/macro/occupations/:type(civil-servant|police-officer|teacher|soldier)' })
const LIST = '/macro/occupations'

const route = useRoute()
const kind = PUBLIC_PAY_KINDS.find(({ type }) => type === route.params.type)!
const { data, error, refresh } = await useFetch<PublicPayPage>('/api/hub/public-pay', { query: { type: kind.type }, key: `hub-public-pay-${kind.type}` })
if (error.value || !data.value) throw createError({ statusCode: 503, statusMessage: '薪級表的資料暫時無法取得', fatal: true })
watchLoadFailure(`hub-public-pay-${kind.type}`, () => error.value, refresh)

const grades = computed(() => data.value!.grades)
const picked = ref(firstGrade(data.value!, kind).name)
const me = computed(() => grades.value.find(grade => grade.name === picked.value) ?? grades.value[0]!)
const groups = computed(() => grades.value.reduce<{ name: string; title: string | null; grades: PublicPayGrade[] }[]>((all, grade) => {
  if (all.at(-1)?.name === grade.group) all.at(-1)!.grades.push(grade)
  else all.push({ name: grade.group, title: grade.groupTitle, grades: [grade] })
  return all
}, []))
const scale = computed(() => payScale(grades.value))
const yuan = (value: number) => groupThousands(String(value))
const pays = computed(() => monthlyPays(me.value))
const myTitle = computed(() => gradeTitle(me.value))

const payAnswer = computed(() => {
  const { people, serviceYears } = me.value
  const many = people === null ? '' : `全國 ${peopleText(people)}${isLargest(data.value!, me.value) ? `，人數最多的${kind.unit}` : ''}${serviceYears === null ? '' : `，平均年資 ${Math.round(serviceYears)} 年`}。`
  return `${myTitle.value}一個月 ${payRange(me.value)}。${many}${kind.missing}`
})

// 月薪的兩份：本俸會往上加，加給固定；寬度照金額
const parts = computed(() => {
  const all = me.value.steps, most = pays.value.at(-1)! + (me.value.supervisor ?? 0), share = (value: number) => `${(value / most * 100).toFixed(2)}%`
  return (all.length > 1 ? [{ label: '剛開始', step: all[0]! }, { label: '最高', step: all.at(-1)! }] : [{ label: '月薪', step: all[0]! }])
    .map(({ label, step }) => ({ label, ...step, widths: [share(step.base), share(step.allowance), share(me.value.supervisor ?? 0)] }))
})

const paths = computed(() => payPaths(me.value, data.value!.references))
const pathAnswer = computed(() => `${kind.rule}${myTitle.value}第 ${pays.value.length} 年到頂，比剛開始多 ${yuan(pays.value.at(-1)! - pays.value[0]!)} 元。`)
const limit = computed(() => SERVICE_LIMITS[me.value.name])

const since = computed(() => { const [year, month] = data.value!.effectiveFrom.split('-').map(Number); return `${year} 年 ${month} 月` })
const all = computed(() => grades.value.flatMap(monthlyPays))
const counted = computed(() => data.value!.peopleYear !== null)
const source = computed(() => `全國軍公教員工待遇支給要點（${since.value}起）`)
useHubPageSeo({
  title: () => `${kind.label}薪水：一個月 ${yuan(Math.min(...all.value))}～${yuan(Math.max(...all.value))} 元`,
  description: () => clampDescription(`${kind.label}每個${kind.unit}一個月領多少、怎麼組成、一直在同一階第幾年到頂。${payAnswer.value}${since.value}起的官方薪級表。`),
  path: publicPayPath(kind.type),
  breadcrumbs: [{ label: '首頁', to: '/macro' }, { label: '職業薪水', to: LIST }, { label: kind.label, to: publicPayPath(kind.type) }]
})
</script>

<template>
  <div class="app-page app-page--compact public-pay">
    <h1 class="app-page__title">{{ kind.label }}一個月領多少？</h1>
    <StockBreadcrumb :items="[{ label: '首頁', to: '/macro' }, { label: '職業薪水', to: LIST }, { label: kind.label, to: publicPayPath(kind.type) }]" />
    <MacroNav :active-to="LIST" :current-label="kind.label" />

    <nav aria-label="換一種人">
      <ul class="hub-chip-list">
        <li v-for="other in PUBLIC_PAY_KINDS" :key="other.type"><NuxtLink :to="publicPayPath(other.type)" class="hub-chip">{{ other.label }}</NuxtLink></li>
      </ul>
    </nav>

    <section class="stock-page-section" aria-labelledby="public-pay-range">
      <h2 id="public-pay-range" class="stock-page-section__title">{{ kind.question }}</h2>
      <p class="hub-answer" aria-live="polite">{{ payAnswer }}</p>
      <fieldset class="app-card public-pay__card public-pay__rows">
        <legend class="visually-hidden">我的{{ kind.unit }}</legend>
        <div class="public-pay__axis" aria-hidden="true"><small>萬元</small><span><i v-for="{ tick, at } in scale.ticks" :key="tick" :style="{ left: `${at}%` }"><b>{{ tick }}</b></i></span></div>
        <div v-for="group in groups" :key="group.name" class="public-pay__group">
          <p v-if="group.title" class="public-pay__group-title">{{ group.title }}</p>
          <label v-for="grade in group.grades" :key="grade.name" class="public-pay__row" :class="{ 'public-pay__row--me': grade === me }">
            <input v-model="picked" type="radio" name="public-pay-grade" :value="grade.name" class="visually-hidden">
            <span class="public-pay__who"><span>{{ grade.name }}</span><small v-if="grade.people !== null">{{ peopleText(grade.people) }}</small></span>
            <span class="public-pay__rail" :style="{ '--left': `${scale.bar(grade).left}%`, '--right': `${scale.bar(grade).right}%` }"><i class="app-data-mark" /><span :class="{ 'public-pay__range--before': scale.bar(grade).left > scale.bar(grade).right }">{{ payRangeShort(grade) }}</span></span>
          </label>
        </div>
      </fieldset>
      <p class="hub-answer">橫條左邊是剛開始，右邊是最高。點自己的{{ kind.unit }}，下面的圖跟著換。</p>
    </section>

    <section class="stock-page-section" aria-labelledby="public-pay-parts">
      <h2 id="public-pay-parts" class="stock-page-section__title">{{ myTitle }}，月薪怎麼組成？</h2>
      <p class="hub-answer">每個月有{{ kind.allowance }}，{{ kind.base }}會一級一級往上加{{ kind.type === 'teacher' && parts.length > 1 && parts[0]!.allowance !== parts[1]!.allowance ? `，${kind.allowance}到一定的級數也會調高` : '' }}。</p>
      <div class="app-card public-pay__card">
        <ul class="public-pay__parts">
          <li v-for="row in parts" :key="row.label">
            <span>{{ row.label }}</span>
            <span class="public-pay__bar">
              <i class="app-data-mark public-pay__base" :style="{ width: row.widths[0] }"><span class="visually-hidden">{{ kind.base }}</span>{{ yuan(row.base) }}</i>
              <i class="app-data-mark public-pay__allowance" :style="{ width: row.widths[1] }"><span class="visually-hidden">，{{ kind.allowance }}</span>{{ yuan(row.allowance) }}</i>
              <i v-if="me.supervisor" class="public-pay__supervisor" :style="{ width: row.widths[2] }" />
            </span>
          </li>
        </ul>
        <ul class="public-pay__legend" aria-hidden="true">
          <li><i class="app-data-mark public-pay__base" />{{ kind.base }}</li>
          <li><i class="app-data-mark public-pay__allowance" />{{ kind.allowance }}</li>
          <li v-if="me.supervisor"><i class="public-pay__supervisor" />當主管再加 {{ yuan(me.supervisor) }} 元</li>
        </ul>
      </div>
      <p v-if="me.supervisor" class="visually-hidden">當主管每個月再加 {{ yuan(me.supervisor) }} 元。</p>
    </section>

    <section v-if="pays.length > 1" class="stock-page-section" aria-labelledby="public-pay-years">
      <h2 id="public-pay-years" class="stock-page-section__title">一直在同一階，會領多少？</h2>
      <p class="hub-answer">{{ pathAnswer }}</p>
      <div class="app-card public-pay__card">
        <p class="public-pay__unit" aria-hidden="true">萬元</p>
        <div class="public-pay__years" role="img" :aria-label="`每升一級的月薪，一年一級。${pathAnswer}`">
          <span v-for="{ tick, at } in paths.payTicks" :key="tick" class="public-pay__tick" :style="{ top: `${at}%` }"><b>{{ tick }}</b></span>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <g v-for="path in paths.paths" :key="path.label" :class="{ 'public-pay__path--me': path.mine }">
              <polyline :points="path.points" /><line v-if="path.flatTo !== null" :x1="path.end.x" :x2="path.flatTo" :y1="path.end.y" :y2="path.end.y" />
            </g>
          </svg>
          <template v-for="path in paths.paths" :key="path.label">
            <i :class="['public-pay__end', { 'public-pay__end--me': path.mine }]" :style="{ left: `${path.end.x}%`, top: `${path.end.y}%` }" />
            <span v-if="!path.mine" class="public-pay__label" :style="{ top: `${path.labelTop}%` }">{{ path.label }}</span>
            <span v-else class="public-pay__pin" :style="{ '--x': `${path.end.x}%`, top: `${path.end.y}%` }">第 {{ pays.length }} 年到頂 {{ payText(pays.at(-1)!) }} 萬</span>
          </template>
          <span v-for="{ year, at } in paths.yearTicks" :key="year" class="public-pay__year" :style="{ left: `${at}%` }">{{ year === 1 ? '第 1 年' : year }}</span>
        </div>
      </div>
      <p class="hub-answer">從第一級算起，沒有採計以前的年資，也沒算以後的調薪。虛線是到頂以後，要升上去才會再加。{{ limit ? `${me.name}最多服役 ${limit} 年，線畫到那裡。` : '' }}</p>
    </section>

    <section class="stock-page-section" aria-labelledby="public-pay-table">
      <h2 id="public-pay-table" class="stock-page-section__title">{{ myTitle }}，每一級的月薪</h2>
      <details class="app-disclosure">
        <summary>打開表格</summary>
        <SharedTable :label="`${myTitle}每一級的月薪`" :caption="`${myTitle}每一級的月薪（元），由低到高`" caption-visible>
          <thead><tr><th scope="col">第幾級</th><th scope="col" class="seo-table__num">{{ kind.base }}</th><th scope="col" class="seo-table__num">加給</th><th scope="col" class="seo-table__num">合計</th></tr></thead>
          <tbody><tr v-for="(step, index) in me.steps" :key="index"><th scope="row">{{ index + 1 }}</th><td class="seo-table__num">{{ yuan(step.base) }}</td><td class="seo-table__num">{{ yuan(step.allowance) }}</td><td class="seo-table__num">{{ yuan(step.total) }}</td></tr></tbody>
        </SharedTable>
      </details>
    </section>

    <section class="stock-page-section" aria-labelledby="public-pay-guide">
      <h2 id="public-pay-guide" class="stock-page-section__title">這些數字怎麼來的？</h2>
      <p class="hub-answer">金額照 {{ since }}起的官方薪級表，還沒扣保險和退休金，也不含年終和當主管的加給。{{ kind.type === 'civil-servant' ? '以一般行政機關為準，稅務、主計等機關的加給較高。' : kind.type === 'teacher' ? '公立學校的老師；兼行政工作的加給沒有算進去。' : kind.missing }}{{ kind.left }}</p>
      <!-- 三讀通過、金額換新以後拿掉這一句（數據核心中臺會通知） -->
      <p class="hub-answer">2027 年調薪 4% 截至 2027 年 1 月 1 日還在立法院審議，沒有算進去。</p>
      <p v-if="counted" class="hub-answer">人數是 {{ data!.peopleYear }} 年底的，只有行政機關，不含學校、公立醫院和國營事業。</p>
      <p class="hub-answer">其他工作的薪水看<NuxtLink :to="LIST" class="hub-inline-link">職業薪水</NuxtLink>。那一頁是一整年的平均，含獎金，跟這裡的月薪算法不同，不能直接比。</p>
    </section>

    <SharedOpenDataSource v-if="counted" source="銓敘部（2026）行政機關公務人員概況按職等分">薪級：{{ source }}。</SharedOpenDataSource>
    <p v-else class="hub-answer hub-sources"><NuxtLink to="/data-sources" class="hub-inline-link">資料來源</NuxtLink>：{{ source }}。</p>
  </div>
</template>

<style scoped>
.public-pay > section {
  margin-top: 16px;
}

.public-pay__card {
  --name: 6rem;
  padding: 16px;
}

/* 一階一列：名稱、最低到最高的橫條、金額。整列都能點，鍵盤用方向鍵換 */
.public-pay__rows {
  position: relative;
  min-width: 0;
  margin: 0;
}

.public-pay__axis,
.public-pay__row {
  display: grid;
  grid-template-columns: var(--name) minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}

.public-pay__axis {
  height: 1.5rem;
  color: var(--el-text-color-secondary);

  /* 格線從刻度往下畫到最後一列 */
  > span {
    position: absolute;
    inset: 16px 16px 16px calc(16px + var(--name) + 8px);
  }

  i {
    position: absolute;
    inset-block: 1.5rem 0;
    border-left: 1px solid var(--app-divider);
  }

  b {
    position: absolute;
    top: -1.5rem;
    font-size: 0.875rem;
    font-style: normal;
    font-weight: 400;
    transform: translateX(-50%);
  }

  small {
    font-size: 0.875rem;
  }
}

.public-pay__group + .public-pay__group {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--app-divider);
}

.public-pay__group-title {
  margin: 0;
  padding: 4px 0;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.public-pay__row {
  position: relative;
  min-height: max(2.5rem, var(--app-control-height));
  margin-inline: -8px;
  padding: 2px 8px;
  border-radius: 8px;
  line-height: 1.3;
  cursor: pointer;
}

@media (hover: hover) {
  .public-pay__row:hover {
    background: var(--app-tonal);
  }
}

.public-pay__row:has(:focus-visible) {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.public-pay__who small {
  display: block;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.public-pay__rail {
  position: relative;
  height: 1rem;
  font-variant-numeric: tabular-nums;

  i {
    position: absolute;
    inset: 0 var(--right) 0 var(--left);
    min-width: 6px;
    border-radius: 4px;
    background: var(--el-color-primary-light-5);
  }

  /* 金額寫在橫條旁邊：偏左的寫右邊，偏右的寫左邊，窄手機也放得下 */
  span {
    position: absolute;
    top: 50%;
    left: calc(100% - var(--right) + 8px);
    white-space: nowrap;
    transform: translateY(-50%);
  }

  .public-pay__range--before {
    right: calc(100% - var(--left) + 8px);
    left: auto;
  }
}

.public-pay__row--me {
  background: var(--el-color-primary-light-9);
  font-weight: 700;

  .public-pay__rail i {
    background: var(--el-color-primary);
  }

  small {
    font-weight: 400;
  }
}

/* 月薪的組成 */
.public-pay__parts,
.public-pay__legend {
  margin: 0;
  padding: 0;
  list-style: none;
}

.public-pay__parts li {
  display: grid;
  grid-template-columns: 3.5rem minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}

.public-pay__parts li + li {
  margin-top: 12px;
}

.public-pay__bar {
  display: flex;

  i {
    box-sizing: border-box;
    height: 2.25rem;
    border-right: 2px solid var(--app-card-bg);
    border-radius: 4px;
    font-style: normal;
    font-variant-numeric: tabular-nums;
    line-height: 2.25rem;
    text-align: center;
  }
}

.public-pay__base {
  background: var(--el-color-primary-light-5);
}

.public-pay__allowance {
  background: var(--el-color-primary-light-8);
}

.public-pay__bar .public-pay__supervisor,
.public-pay__legend .public-pay__supervisor {
  border: 1.5px dashed var(--el-color-primary);
}

.public-pay__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 12px;
  color: var(--el-text-color-regular);
  font-size: 0.875rem;

  li {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  i {
    box-sizing: border-box;
    width: 0.875rem;
    height: 0.875rem;
    border-radius: 3px;
  }
}

/* 一直在同一階：線用百分比座標畫，字與點另外放，不跟著拉長 */
.public-pay__unit {
  margin: 0 0 8px;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
  line-height: 1;
}

.public-pay__years {
  position: relative;
  height: 16.25rem;
  margin: 0 4px 1.75rem 2rem;
  font-size: 0.875rem;
  line-height: 1.3;

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
}

.public-pay__years :is(polyline, line) {
  fill: none;
  stroke: var(--el-color-primary-light-5);
  stroke-width: 2px;
  vector-effect: non-scaling-stroke;
}

.public-pay__years line {
  stroke-dasharray: 2 5;
}

.public-pay__years .public-pay__path--me :is(polyline, line) {
  stroke: var(--el-color-primary);
  stroke-width: 3.5px;
}

.public-pay__tick {
  position: absolute;
  inset-inline: 0;
  border-top: 1px solid var(--app-divider);

  b {
    position: absolute;
    right: calc(100% + 8px);
    color: var(--el-text-color-secondary);
    font-weight: 400;
    transform: translateY(-50%);
  }
}

.public-pay__end {
  position: absolute;
  width: 8px;
  height: 8px;
  margin: -4px;
  border-radius: 50%;
  background: var(--el-color-primary-light-5);
}

.public-pay__end--me {
  width: 12px;
  height: 12px;
  margin: -6px;
  background: var(--el-color-primary);
}

.public-pay__label {
  position: absolute;
  right: 0;
  background: var(--app-card-bg);
  color: var(--el-text-color-regular);
  white-space: nowrap;
}

.public-pay__pin {
  position: absolute;
  left: clamp(5.5rem, var(--x), 100% - 5.5rem);
  z-index: 1;
  padding: 3px 12px;
  border-radius: 999px;
  background: var(--el-text-color-primary);
  color: var(--app-card-bg);
  font-weight: 600;
  white-space: nowrap;
  transform: translate(-50%, calc(-100% - 12px));
}

.public-pay__year {
  position: absolute;
  top: calc(100% + 8px);
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.public-pay__year + .public-pay__year {
  transform: translateX(-50%);
}

@media (min-width: 768px) {
  .public-pay__card {
    --name: 13rem;
  }

  /* 電腦上人數跟名稱排成一行，兩欄各自對齊 */
  .public-pay__who {
    display: grid;
    grid-template-columns: 7rem 1fr;
    align-items: baseline;
  }

  .public-pay__parts li {
    grid-template-columns: 4.5rem minmax(0, 1fr);
  }
}
</style>
