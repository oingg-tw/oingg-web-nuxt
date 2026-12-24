<script setup lang="ts">
import type { HoldingsTraitsResult } from '~/utils/holdings-traits'

// 持股分析（2026-10-05）。使用者：「希望持股分析獨立出來一個 sidebar，這樣就可以評估產業占比。持股總覽那邊就可以
// 簡化 UIUX。跟占比分析有關的塞進新的功能。」
// 2026-10-19 使用者：「holdings/analysis 保留產業分析就好」——個股占比、持股的整體估值（本益比／股價淨值比）、上方一排數字卡都拿掉，
// 只剩產業占比：問句 → 答句 → 圖 → 表（站上的規矩，圖之後是同樣資料的表格，圖不是唯一的資料路徑）。只陳述占比，不說集中是好是壞
// （投信投顧法）。同日稍晚加回第二段「這組持股有什麼特色？」（加權的本益比、Beta、ROE…加大盤對照與標籤，分享時可以一起帶出去），
// 那一段的畫法在 HoldingsTraits、規則在 utils/holdings-traits.ts。
//
// 產業用證交所類股，業務中台 在 GET /holdings 每一列給 sectorName（3078dcf，2026-11-02；原本下載整份 /api/hub/directory，261KB）。
//
// Personal page: out of the index and the sitemap (/holdings/**).
useSeoMeta({ title: '持股分析', robots: 'noindex, nofollow' })

const authResolved = useAuthResolved()
const { holdings, pending, loadFailed, market, load, ensureLoaded, clear, fetchTraits, ledgerVersion } = useHoldings()
// 讀不到時交給全站的讀取失敗彈窗（AppLoadFailureDialog，2026-10-08），畫面上不再各自出訊息
watchLoadFailure('holdings', () => loadFailed.value, load)

const rows = computed(() => holdings.value.map((holding) => {
  const quote = market.value[holding.symbol]
  const figures = holdingRowFigures({ quantity: holding.quantity, costUnknownQuantity: holding.costUnknownQuantity, averageCost: holding.averageCost, price: quote?.price, dividendPerShare: quote?.dividendPerShare })
  return { symbol: holding.symbol, sector: sectorOfHolding(holding.symbol, holding.sectorName), marketValue: figures.marketValue }
}))

const totalValue = computed(() => rows.value.reduce((sum, row) => sum + (row.marketValue ?? 0), 0))
const unpricedCount = computed(() => rows.value.filter(row => row.marketValue === null).length)

const sectors = computed(() => groupByLabel(rows.value.map(row => ({ label: row.sector, value: row.marketValue }))))

// 表格用 HoldingsMetricTable（2026-10-07 a11y／mobile 盤點：el-table 在手機上把「市值」「占比」推到畫面外，
// 而那兩欄正是這頁的重點）。窄的時候每一列是一張小卡片，寬的時候是表格。
const sectorTableRows = computed(() => sectors.value.map(sector => ({
  name: sector.label,
  value: percent(sector.value / totalValue.value),
  market: `${holdingsMoney(sector.value)} 元`,
  meaning: `${sector.count} 檔`
})))
// 骨架的列數＝上次看到的產業數（useLayoutHint），資料到了下面的面板才不會被推動或拉上來；範例字讓欄寬跟真的表一樣
const sectorCountHint = useLayoutHint('analysis-sectors', 5)
// 產業名稱 2～8 個字：欄寬固定，不然名稱長短一變表頭就左右移
const SECTOR_COLUMN_WIDTHS = ['32%', '20%', '30%', '18%']
const skeletonSectorRows = computed(() => Array.from({ length: sectorCountHint.value }, () => ({ skeleton: true, name: '半導體業', value: '49.6%', market: '721,500 元', meaning: '1 檔' })))

function percent(value: number | null, digits = 1): string {
  return value === null ? '－' : `${(value * 100).toFixed(digits)}%`
}

// 答句：幾檔持股、分布在幾個產業、最大的是哪一個
const answer = computed(() => {
  const top = sectors.value[0]
  if (!top || totalValue.value <= 0) return ''
  return `${rows.value.length} 檔持股分布在 ${sectors.value.length} 個產業，占比最大的是${top.label}（${percent(top.value / totalValue.value)}）。`
})

// 有效產業數：依市值，相當於平均分散在幾個產業＝1 ÷ Σ產業占比²（跟業務中台 risk.sectors.effectiveSectorCount 同一個定義）。
// 用上面表格同一份占比在這裡算（2026-10-20）：原本等風險端點（回推一年股價，慢），答句晚一兩秒才多長出這半句（使用者：「重新整理的
// 時候會閃動」）；在這裡算也保證跟表格的產業分法一致
const effectiveSectorsText = computed(() => {
  if (totalValue.value <= 0) return ''
  const hhi = sectors.value.reduce((sum, sector) => sum + (sector.value / totalValue.value) ** 2, 0)
  return hhi > 0 ? `依市值，相當於平均分散在 ${(1 / hhi).toFixed(1)} 個產業。` : ''
})

// 持股特色（2026-10-19，使用者：「PER、BETA、ROE…有些是低 Beta、有些是景氣循環專精，分享的時候可以一起帶出去」）：
// 業務中台 算好的加權數字＋大盤對照，產業之後一段（HoldingsTraits，分享頁共用）。讀不到交給全站彈窗，只影響這一段
const traits = ref<HoldingsTraitsResult | null>(null)
const traitsFailed = ref(false)
async function loadTraits() {
  const result = await fetchTraits()
  traits.value = result
  traitsFailed.value = result === null
}
watchLoadFailure('holdings-traits', () => traitsFailed.value, () => loadTraits(), { scope: 'section' })
// 持股與特色到齊才一起畫（2026-10-20，使用者：「卡片的部分顯示閃動」）：特色晚到的話，產業那段先畫好、特色的面板才從下面
// 長出來。讀不到的不等，交給全站彈窗
const firstPaintPending = computed(() => (pending.value && !holdings.value.length)
  || (holdings.value.length > 0 && !traits.value && !traitsFailed.value))
watch([sectorTableRows, firstPaintPending], ([rows, waiting]) => {
  if (rows.length && !waiting) sectorCountHint.value = rows.length
})

// 哪幾檔拉低、拉高營收成長（2026-12-24，規則在 growthEffects）：成長率要等持股到了才知道問哪幾檔，這一段在頁尾，晚到不推動別的，所以自己畫骨架
// shortcut: 在瀏覽器算、用 /screener/values 補成長率；業務中台的 GET /holdings/traits 附上每檔的影響之後改讀它的
type GrowthValue = { value: number | null; fiscalYear: number | null; fiscalQuarter: number | null }
const GROWTH_FIELD = 'revenueGrowthRate.TTM'
const growthValues = ref<Record<string, GrowthValue | undefined> | null>(null)
const growthFailed = ref(false)
const symbolKey = computed(() => holdings.value.map(holding => holding.symbol).join(','))
async function loadGrowth() {
  const key = symbolKey.value
  growthFailed.value = false
  try {
    const response = await fetchScreenerValues<GrowthValue>(key.split(',').slice(0, 200), [GROWTH_FIELD])
    if (key === symbolKey.value) growthValues.value = Object.fromEntries(response.results.map(row => [row.symbol, row.values[GROWTH_FIELD]]))
  } catch (error) {
    if (key === symbolKey.value) growthFailed.value = true
    devWarn('holdings', 'POST /screener/values unavailable', error)
  }
}
watch(symbolKey, (key) => {
  growthValues.value = null
  if (key) loadGrowth()
}, { immediate: true })
watchLoadFailure('holdings-growth', () => growthFailed.value, loadGrowth, { scope: 'section' })
const companyByCode = useCompanyLookup(() => holdings.value.map(holding => holding.symbol))
const namesReady = useCompanyNamesReady()
const growthLoading = computed(() => !growthValues.value || !namesReady.value)
const growthRows = computed(() => growthEffects(rows.value.map(row => ({ ...row, name: companyByCode.value.get(row.symbol)?.name ?? row.symbol, growth: growthValues.value?.[row.symbol]?.value ?? null }))))
// 期別只在跟最新一季不同的那幾檔寫
const quarterOf = (symbol: string) => { const value = growthValues.value?.[symbol]; return value?.fiscalYear ? `${value.fiscalYear} Q${value.fiscalQuarter}` : '' }
const latestQuarter = computed(() => growthRows.value.map(row => quarterOf(row.symbol)).sort().at(-1))
const withoutGrowth = computed(() => rows.value.length - growthRows.value.length)
// 只有一檔算得出來就沒有誰拉低誰，整段不畫；0 也記下來，下次重新整理不先畫骨架再收掉
const growthCountHint = useLayoutHint('analysis-growth', 5)
watch([growthRows, growthLoading], ([list, waiting]) => {
  if (!waiting) growthCountHint.value = list.length > 1 ? list.length : 0
})

// 誰＋哪個帳戶（2026-10-19）：換帳戶就跟換人一樣重新載入
const { holdingsScope } = useHoldingsPortfolios()
watch([authResolved, holdingsScope, ledgerVersion], ([resolved, uid]) => {
  if (!resolved) return
  if (uid) {
    ensureLoaded()
    // 上一個帳戶的特色不留著，免得先畫舊的再換
    traits.value = null
    traitsFailed.value = false
    loadTraits()
  } else {
    clear()
    traits.value = null
  }
}, { immediate: true })
</script>

<template>
  <HoldingsPageShell title="持股分析" guest-title="登入後查看你的持股分析" :pending="firstPaintPending">

    <template #default="{ loading }">
      <!-- 讀不到：彈窗會說明並自動重讀；留空佔住這一支，免得落到下面的「還沒有持股」 -->
      <template v-if="loadFailed" />

      <el-empty v-else-if="!loading && !holdings.length" description="還沒有記錄任何持股，先到持股總覽記一筆交易或匯入成交明細" :image-size="64" />

      <!-- 讀的時候問句、表頭、註腳照畫，答句、圖、表格的列是同樣大小的骨架（2026-10-20） -->
      <div v-else class="analysis-page__sections">
        <section aria-labelledby="analysis-sector-title" :aria-busy="loading">
          <h2 id="analysis-sector-title" class="analysis-page__section-title">資金分布在哪些產業？</h2>
          <template v-if="loading">
            <p class="analysis-page__answer"><span class="app-skeleton app-skeleton--flow" aria-hidden="true">6 檔持股分布在 6 個產業，占比最大的是半導體業（49.6%）。依市值，相當於平均分散在 3.3 個產業。</span></p>
            <HoldingsAllocationChart title="產業占比" :items="[]" loading />
            <HoldingsMetricTable caption="各產業的市值與占比" :rows="skeletonSectorRows" name-label="產業" value-label="占比" market-label="市值" meaning-label="檔數" :widths="SECTOR_COLUMN_WIDTHS" loading />
          </template>
          <template v-else>
            <p v-if="answer" class="analysis-page__answer">{{ answer }}<template v-if="effectiveSectorsText">{{ effectiveSectorsText }}</template></p>
            <p v-if="unpricedCount" class="analysis-page__note">{{ unpricedCount }} 檔目前沒有報價，未計入占比。</p>
            <HoldingsAllocationChart title="產業占比" :items="sectors.map(sector => ({ label: sector.label, value: sector.value }))" />
            <HoldingsMetricTable caption="各產業的市值與占比" :rows="sectorTableRows" name-label="產業" value-label="占比" market-label="市值" meaning-label="檔數" :widths="SECTOR_COLUMN_WIDTHS" />
          </template>
          <p class="analysis-page__footnote">產業是證交所與櫃買中心的類股分類。ETF 自成一類；特別股歸到發行公司的產業。占比＝市值 ÷ 總市值，以最新收盤價計算。</p>
        </section>

        <HoldingsTraits v-if="loading || traits" :traits="loading ? null : traits" heading-id="analysis-traits-title" />

        <section v-if="!growthFailed && (loading || growthLoading ? growthCountHint : growthRows.length > 1)" aria-labelledby="analysis-growth-title" :aria-busy="loading || growthLoading">
          <h2 id="analysis-growth-title" class="analysis-page__section-title">哪幾檔拉低、哪幾檔拉高營收成長？</h2>
          <p class="analysis-page__answer">
            <span v-if="loading || growthLoading" class="app-skeleton app-skeleton--flow" aria-hidden="true">拉低最多的是中華電，讓整組少 2.9 個百分點；拉高最多的是台積電，多 3.5 個百分點。</span>
            <template v-else>{{ growthEffectAnswer(growthRows) }}</template>
          </p>
          <SharedTable caption="每檔持股對整組營收成長率的影響">
            <thead>
              <tr><th scope="col">名稱</th><th scope="col" class="seo-table__num">營收成長率</th><th scope="col" class="seo-table__num">影響<br>（百分點）</th></tr>
            </thead>
            <tbody v-if="loading || growthLoading" aria-hidden="true">
              <tr v-for="index in growthCountHint" :key="index">
                <th scope="row"><span class="seo-table__name"><span class="app-skeleton app-skeleton--flow">台積電</span></span><span class="seo-table__sub"><span class="app-skeleton app-skeleton--flow">占 31.4%</span></span></th>
                <td class="seo-table__num"><span class="app-skeleton app-skeleton--flow">+36.2%</span></td>
                <td class="seo-table__num"><span class="app-skeleton app-skeleton--flow">+3.5</span></td>
              </tr>
            </tbody>
            <tbody v-else>
              <tr v-for="row in growthRows" :key="row.symbol">
                <th scope="row"><NuxtLink :to="`/stock/${row.symbol}/revenue-growth`" class="seo-table__name">{{ row.name }}</NuxtLink><span class="seo-table__sub">占 {{ row.share.toFixed(1) }}%<template v-if="quarterOf(row.symbol) !== latestQuarter">・{{ quarterOf(row.symbol) }}</template></span></th>
                <td class="seo-table__num">{{ signedText(row.growth) }}%</td>
                <td class="seo-table__num">{{ signedText(row.effect) }}</td>
              </tr>
            </tbody>
          </SharedTable>
          <p class="analysis-page__footnote">
            影響＝占比 ×（它的成長率 − 整組的成長率），全部加起來是 0。營收成長率是近四季跟前一年同期比。<template v-if="!loading && !growthLoading && withoutGrowth">另外 {{ withoutGrowth }} 檔沒有營收成長率（例如 ETF、特別股、金融業），不算在內，占比也只算表上這幾檔。</template>
          </p>
        </section>
      </div>
    </template>
  </HoldingsPageShell>
</template>

<style scoped>
.analysis-page__sections {
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.analysis-page__section-title {
  font-size: 1.125rem;
  font-weight: 600;
  margin: 0 0 12px;
}

.analysis-page__answer {
  margin: 0 0 12px;
}

.analysis-page__note {
  margin: 0 0 12px;
  color: var(--el-text-color-regular);
}

.analysis-page__footnote {
  margin: 12px 0 0;
  color: var(--el-text-color-regular);
  line-height: 1.7;
}
</style>
