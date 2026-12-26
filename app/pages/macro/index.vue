<script setup lang="ts">
import type { MacroHomeData } from '#shared/types/hub'
import type { MacroHomeRow } from '#shared/utils/macro-home'

// 安盈總經的首頁（2026-12-26，使用者選甲，設計待選 #macro-site）：最上面一條深色回答「現在怎麼樣」，下面一張表列每一項的最新一期與去年同期，
// 點名稱到那一頁看歷年走勢。只列公布的數字，不寫好壞、不寫對股市的影響。10-21～12-26 的首頁是景氣時鐘（business-cycle-clock.vue）
definePageMeta({
  layout: 'landing',
  // 景氣時鐘還是首頁時，選了哪一次循環記在 /macro?cycle=N
  middleware: to => (to.query.cycle ? navigateTo({ path: macroPagePath('business-cycle-clock'), query: to.query }, { redirectCode: 301 }) : undefined)
})

const { data, error } = await useFetch<MacroHomeData>('/api/hub/macro-home', { key: 'hub-macro-home' })
if (error.value || !Object.values(data.value ?? {}).some(Boolean)) throw createError({ statusCode: 503, statusMessage: '總經資料暫時無法取得', fatal: true })

const periodText = (period: string) => {
  const quarter = /^(\d{4}) Q(\d)$/.exec(period)
  if (quarter) return `${quarter[1]} 年第 ${quarter[2]} 季`
  const [year, month] = period.split('-')
  return `${year} 年 ${Number(month)} 月`
}
const rowOf = ({ slug, name, digits, unit }: MacroHomeRow) => {
  const point = data.value![slug]
  const text = (value: number | null | undefined) => (value == null ? '－' : minusSign(`${value.toFixed(digits)}${unit ?? ''}`))
  return {
    slug,
    name,
    period: point ? periodText(point.period) : '暫時讀不到',
    value: text(point?.value),
    yearAgo: text(point?.yearAgo),
    path: sparkPath(point?.line ?? [])
  }
}
const groups = computed(() => MACRO_HOME_GROUPS.map(({ title, rows }) => ({ title, rows: rows.map(rowOf) })))
const leads = computed(() => groups.value.flatMap(group => group.rows).filter(row => MACRO_HOME_LEADS.includes(row.slug)))

// 近十年的走勢：各自的最低到最高撐滿高度，沒有值的月份斷開。只是輪廓，數字在旁邊兩欄，讀屏器略過
const SPARK = { width: 160, height: 34, pad: 2 }
function sparkPath(line: readonly (number | null)[]): string {
  const values = line.filter(value => value !== null)
  if (values.length < 2) return ''
  const low = Math.min(...values)
  const span = Math.max(...values) - low || 1
  return line.map((value, index) => {
    if (value === null) return ''
    const x = SPARK.pad + index / (line.length - 1) * (SPARK.width - 2 * SPARK.pad)
    const y = SPARK.height - SPARK.pad - (value - low) / span * (SPARK.height - 2 * SPARK.pad)
    return `${line[index - 1] == null ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join('')
}

useHubPageSeo({
  title: '台灣經濟最新數據：景氣、物價、利率、匯率',
  description: '景氣領先指標、經濟成長率、消費者物價、失業率、利率、貨幣供給與新台幣匯率，最新一期跟去年同期放在一起，每一項都能往回看歷年走勢，只列官方公布的數字。',
  path: '/macro',
  breadcrumbs: [{ label: '首頁', to: '/macro' }]
})
const SOURCE = '國家發展委員會（2026）景氣指標及燈號；行政院主計總處（2026）國民所得統計-國內生產毛額及平減指數依支出分-季(1981以後)、消費者物價基本分類指數、人力資源調查失業率；中央銀行（2026）中央銀行利率、資本市場利率、貨幣總計數、美元即期匯率及遠期信用狀美金利率'
</script>

<template>
  <div class="landing-page">
    <section class="landing-band macro-home__band" aria-labelledby="macro-home-title">
      <div>
        <h1 id="macro-home-title" class="landing-band__title">台灣的經濟<wbr>現在怎麼樣？</h1>
        <p class="landing-band__lead">景氣、物價、利率、匯率，官方統計的最新數字放在一起，每一項都能往回看歷年走勢。</p>
        <p class="landing-band__source">資料來自中央銀行、行政院主計總處、國家發展委員會。只列公布的數字，不做預測。</p>
      </div>
      <ul class="macro-home__leads" aria-label="四個主要數字">
        <li v-for="row in leads" :key="row.slug"><span>{{ row.name }}</span> <b>{{ row.value }}</b> <small>{{ row.period }}</small></li>
      </ul>
    </section>

    <section class="landing-page__section" aria-labelledby="macro-home-latest">
      <h2 id="macro-home-latest" class="landing-page__section-title">每一項最新是多少？</h2>
      <SharedTable table-class="macro-home__table" label="總經指標的最新數字" caption="台灣總經指標的最新一期與去年同期">
        <thead>
          <tr>
            <th scope="col">項目</th>
            <th scope="col" class="app-wide-only">近十年</th>
            <th scope="col" class="seo-table__num">最新一期</th>
            <th scope="col" class="seo-table__num">去年同期</th>
          </tr>
        </thead>
        <tbody v-for="group in groups" :key="group.title">
          <tr class="seo-table__group"><th scope="rowgroup" colspan="4">{{ group.title }}</th></tr>
          <tr v-for="row in group.rows" :key="row.slug">
            <th scope="row"><NuxtLink :to="macroPagePath(row.slug)">{{ row.name }}</NuxtLink><small class="seo-table__sub">{{ row.period }}</small></th>
            <td class="app-wide-only"><svg v-if="row.path" class="macro-home__spark" :viewBox="`0 0 ${SPARK.width} ${SPARK.height}`" aria-hidden="true"><path :d="row.path" /></svg></td>
            <td class="seo-table__num macro-home__latest">{{ row.value }}</td>
            <td class="seo-table__num">{{ row.yearAgo }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </section>

    <section class="landing-page__section" aria-labelledby="macro-home-more">
      <h2 id="macro-home-more" class="landing-page__section-title">接著可以看</h2>
      <ul class="macro-home__more">
        <li><NuxtLink to="/macro/market-events"><b>大事件年表</b><span>歷次重大事件前後，加權股價指數怎麼走</span></NuxtLink></li>
        <li><NuxtLink to="/"><b>安盈選股</b><span>看每一檔上市櫃公司的財報與股價</span></NuxtLink></li>
      </ul>
      <SharedOpenDataSource :source="SOURCE" />
    </section>
  </div>
</template>

<style src="~/assets/css/landing.css"></style>

<style scoped>
/* 320 寬的手機：欄與欄的間距收成一半，三欄才放得下 */
:deep(.macro-home__table) :is(th, td) {
  @container not (min-width: 330px) {
    padding-inline: 6px;
  }

  &:first-child {
    padding-left: 16px;
  }

  &:last-child {
    padding-right: 16px;
  }
}

/* 四個數字各有名稱與期別，兩欄要 380px（安盈選股的首頁只有名稱，260px） */
.macro-home__band {
  @container (min-width: 964px) {
    grid-template-columns: minmax(0, 1fr) 380px;
    align-items: center;
  }
}

.macro-home__leads {
  list-style: none;
  margin: 28px 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  row-gap: 20px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    column-gap: 24px;
    margin-top: 40px;
  }

  @container (min-width: 964px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 32px;
    margin-top: 0;
  }

  li {
    display: flex;
    flex-direction: column;
    font-size: 0.9375rem;
  }

  li:nth-child(even) {
    border-left: 1px solid color-mix(in srgb, var(--app-band-title) 16%, transparent);

    @media (min-width: 768px) {
      border-left: 0;
    }
  }

  b {
    font-size: 1.875rem;
    font-weight: 600;
    line-height: 1.25;
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
    color: var(--app-band-accent);

    @media (min-width: 768px) {
      font-size: 2.5rem;
    }
  }

  small {
    font-size: 0.875rem;
    color: var(--app-band-muted);
  }
}

.macro-home__latest {
  font-weight: 700;
}

.macro-home__spark {
  display: block;
  width: 160px;
  height: 34px;

  path {
    fill: none;
    stroke: var(--el-color-primary);
    stroke-width: 2;
    stroke-linejoin: round;
  }
}

.macro-home__more {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--app-surface-border);

  li {
    border-bottom: 1px solid var(--app-surface-border);
  }

  a {
    display: grid;
    gap: 0 16px;
    padding-block: 14px;
    color: var(--el-text-color-regular);
    text-decoration: none;

    @container (min-width: 700px) {
      grid-template-columns: 10rem minmax(0, 1fr);
    }
  }

  b {
    color: var(--el-color-primary-dark-2);
    text-decoration: underline;
    text-underline-offset: 4px;
  }
}
</style>
