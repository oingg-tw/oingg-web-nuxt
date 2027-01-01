<script setup lang="ts">
import { ArrowRight, CircleCheck, Coin, DataLine, Discount, Folder, Histogram, Lock, Money, OfficeBuilding, PieChart, Postcard, PriceTag, Refresh, Search, Tickets, TrendCharts, User, Wallet } from '@element-plus/icons-vue'
import type { Component } from 'vue'
import type { MetricCategory, MetricField, Metric } from '~/composables/screener/useFilterSchema'
// Hollow-hexagon glyph for the 大師/量化 category — no matching glyph in Element Plus's icon
// set, see SharedIconHexagon.vue's own comment.
import IconHexagon from '~/components/shared/SharedIconHexagon.vue'

// The 大/中/小 (category/metric/field) navigation itself, mounted by two wrappers: the screener's
// ScreenerConditionPanel (conditions, 設定範圍) and SharedColumnSettings (欄位設定's 新增欄位 page).
// Labels use metricDisplayName so the
// 交易所／即時 variants of one name (本益比, 市值…) never come out identical (2026-10-20).
const props = defineProps<{
  categories: MetricCategory[]
  // The field already on the slot being edited, if any — lets this jump straight to that
  // field's own 大/中/小 location once opened, instead of always resetting to the first
  // category. Null for a fresh empty slot or the column picker, neither of which has a
  // "current" field to jump to.
  currentFieldId?: string | null
  // Toggled by the parent (dialog/popover open state) — resets the search box and
  // re-positions to currentFieldId's own category/metric every time this flips true.
  active: boolean
  // Condition-picking (true) collapses period variants of the same metric into one row —
  // picking a condition's field is now just "which metric", period is a refinement made
  // afterward in the range editor (see periodSiblingsOf in useFilterSchema.ts). Column-
  // picking (false) has no range editor to move period into, so it keeps showing every
  // period variant as its own row, same as before this redesign.
  hidePeriod: boolean
}>()

const emit = defineEmits<{
  select: [fieldId: string, fieldLabel: string]
}>()

interface IndicatorEntry {
  // The field actually assigned on click — in hidePeriod mode, the metric's default period
  // (defaultPeriodField: 河道位置 5 年, otherwise the best-ranked), since the row itself no longer says which one.
  fieldId: string
  fieldLabel: string
  // Every period-variant fieldId this row stands in for — just [fieldId] outside hidePeriod
  // mode. Used only to decide the row's own active-highlight state (see the template below),
  // so a condition already set to a non-default period (chosen later in the range editor)
  // still highlights the right row instead of none at all.
  fieldIds: string[]
  // From whichever field the row's own fieldId points at — a cryptic name (Altman Z-Score's
  // "X1") is exactly the case this exists for. Its presence alone decides whether the row
  // shows an ⓘ affordance at all (see the template), no separate flag needed.
  description?: string
}

const searchQuery = ref('')

// bySort (metrics/fields only, NOT categories — see sortedCategories' own comment below) — see
// Metric/MetricField.sort's own comments (confirmed live with 業務中台 2026-08-31, 0-based,
// scoped to siblings under the same parent). Replaces what used to be a client-side
// alphabetical/period guess for fields, which got real cases wrong, e.g. bias5d/bias20d/bias60d
// sorting as strings instead of the intended numeric order.
//
// Categories are a deliberate exception, per direct instruction from analysis-ts 2026-09-09
// ("這個順序是刻意排的...麻煩前端...直接照後端回傳的陣列順序呈現，不要自己重新排序"): the real
// `sort` field on each category object went stale the moment analysis-ts reordered the raw
// `categories` array itself (confirmed live: `sort` values are still 0-6 in the OLD
// dividend/efficiency/growth/... order, while the array itself now arrives in the real intended
// order 股東政策/安全韌性/獲利品質/估值水準/獲利能力/營運效率/成長動能，該類別 2026-09-21 由 財務韌性 更名) — sorting by `.sort`
// here would silently put categories back in the wrong, stale order. props.categories is used
// directly, unsorted, trusting the API's own array position as authoritative for this one level.
// 同名的幾支只留一支能挑（2026-10-21）：不列的那幾支與留下來的是哪一支、理由，都在 app/utils/replaced-metrics.ts（存過的條件與欄位
// 也照那張表換掉，2026-10-22）；只藏不換的（PICKER_UNLISTED_METRICS，2026-11-08）與分數（單位「分」，有常用範圍才列，11-24）在同一個檔案的 pickerHides
// 選條件時（hidePeriod）也不列只能當欄位的（Metric.columnOnly、日期型；isColumnOnly）
const sortedCategories = computed(() => props.categories.map(category => ({
  ...category,
  metrics: category.metrics.filter(metric => !pickerHides(metric) && !(props.hidePeriod && isColumnOnly(metric)))
})))

// 瀏覽分類時的清單：個股輪廓只在搜尋時出現（PICKER_SEARCH_ONLY_METRICS）。搜尋與找回目前的欄位照舊用上面那份
const browseCategories = computed(() => sortedCategories.value
  .map(category => ({ ...category, metrics: category.metrics.filter(metric => !PICKER_SEARCH_ONLY_METRICS.includes(metric.key)) }))
  .filter(category => category.metrics.length))

// 指標多的分類分成幾段，每段一個小標（2026-12-22，使用者：「新增欄位 的型錄 打散重組會比較有利用戶找到他想要的指標或是因子嗎?」，
// 「型錄案照建議」；小標與順序是數據中台的 section）。只是清單裡的標題，不多一層點擊。沒有小標的排在最後，不會不見
const sectionsOf = (category?: MetricCategory) => [...(category?.sections ?? []), undefined]
  .map(name => ({ name, metrics: bySort(category?.metrics.filter(metric => metric.section === name) ?? []) }))
  .filter(section => section.metrics.length)
const firstMetricOf = (category?: MetricCategory) => sectionsOf(category)[0]?.metrics[0]

const activeCategoryKey = ref<string | undefined>(browseCategories.value[0]?.key)
const activeMetricKey = ref<string | undefined>(firstMetricOf(browseCategories.value[0])?.key)

const activeCategory = computed(() => browseCategories.value.find(category => category.key === activeCategoryKey.value))
const activeSections = computed(() => sectionsOf(activeCategory.value))
const activeMetrics = computed(() => activeSections.value.flatMap(section => section.metrics))
const sectionId = useId()
const activeMetric = computed(() => activeMetrics.value.find(metric => metric.key === activeMetricKey.value))

watch(
  browseCategories,
  categories => {
    if (!categories.some(category => category.key === activeCategoryKey.value)) {
      activeCategoryKey.value = categories[0]?.key
    }
  },
  { immediate: true }
)

// Metrics (中分類) are scoped to whichever category (大分類) is active — re-picks the first
// one whenever that category changes (including the reset above) so the middle column
// never sits pointed at a metric that belongs to some other category.
watch(
  activeMetrics,
  metrics => {
    if (!metrics.some(metric => metric.key === activeMetricKey.value)) {
      activeMetricKey.value = metrics[0]?.key
    }
  },
  { immediate: true }
)

// fieldId is "<metricKey>.<fieldKey>" — walk the tree rather than splitting the string, so
// a field key that happened to contain its own "." can't be misread.
function locateField(fieldId: string): { categoryKey: string; metricKey: string } | null {
  for (const category of sortedCategories.value) {
    for (const metric of category.metrics) {
      if (metric.fields.some(field => fieldIdOf(metric.key, field) === fieldId)) {
        return { categoryKey: category.key, metricKey: metric.key }
      }
    }
  }
  return null
}

// "Positioned to" means visible, not just marked active-and-possibly-off-screen below
// the 3.5-row fold each column is capped to (see the height comments further down) —
// scroll the matched row into view in each of the three columns once the picked field's
// metric has actually rendered its own field list. 打開時、從搜尋結果點選指標時都要（2026-10-22，使用者：「搜尋 ROE 點下
// 股東權益報酬率 有正常顯示 小項目 但是 中項目 沒有自動跳轉到 股東權益報酬率」——原本只有打開時捲）。只找這個面板自己的列：
// 原本查整份 document，同時開著兩個面板會捲到另一個
const rootRef = ref<HTMLElement>()
async function revealActive() {
  await nextTick()
  for (const selector of ['.indicator-dialog__category.is-active', '.indicator-dialog__metric.is-active', '.indicator-dialog__item.is-active']) {
    rootRef.value?.querySelector(selector)?.scrollIntoView({ block: 'nearest' })
  }
}

// Every time this opens, jump straight to wherever currentFieldId actually lives in the
// 大/中/小 hierarchy — a fresh empty slot or the column picker (currentFieldId null) just
// falls through to the first category/metric, same as before. Clearing the search box here
// matters too: a leftover query from last time would otherwise show the flat search-filtered
// list regardless of the category/metric this just selected.
//
// Also watches currentFieldId itself, not just active — clicking a different condition
// pill's field button while this is already open (never closes in between, e.g. the desktop
// popover re-anchoring straight to the new trigger) sets pickerVisible to `true` again, which
// is a no-op for Vue's reactivity since it was already `true`; only currentFieldId actually
// changes in that case. Watching active alone left the dialog positioned wherever it was last
// browsed to instead of jumping to the newly-targeted slot's real field (reported: clicking
// 營業利益率 opened the dialog still sitting on 資產負債率 from a previous pill).
watch(
  [() => props.active, () => props.currentFieldId],
  async ([active]) => {
    if (!active) return
    const location = props.currentFieldId ? locateField(props.currentFieldId) : null
    // 目前是只在搜尋出現的指標（個股輪廓）：分類裡沒有它，直接用它的名稱搜，結果就是它
    const searchOnly = location && PICKER_SEARCH_ONLY_METRICS.includes(location.metricKey) ? sortedCategories.value.flatMap(category => category.metrics).find(metric => metric.key === location.metricKey) : undefined
    searchQuery.value = searchOnly ? metricDisplayName(searchOnly) : ''
    activeCategoryKey.value = (searchOnly ? undefined : location?.categoryKey) ?? browseCategories.value[0]?.key
    activeMetricKey.value = (searchOnly ? undefined : location?.metricKey) ?? firstMetricOf(browseCategories.value[0])?.key
    await revealActive()
  },
  { immediate: true }
)

function sortedFieldsOf(metric: Metric) {
  return bySort(metric.fields)
}

// One row per field, full "name（period）" label — column-picking mode (hidePeriod false),
// unchanged from before this redesign since there's no range editor downstream to move
// period into for a column.
//
// Real bug fixed 2026-09-09 (reported live: "點選選項後無反應 也沒送出API請求"): this used to
// build the label from field.name, not the metric's own name — confirmed against a live
// GET /filters response that field.name is ALWAYS just the field's own period code repeated
// (e.g. a field with period "TTM" has name "TTM" too; no metric anywhere in the real schema has
// a field whose name differs from its period). The metric's real display name only exists at
// the metric level, so it has to be threaded through explicitly instead of read off the field.
function expandFields(fields: MetricField[], metricKey: string, metricName: string): IndicatorEntry[] {
  return fields.map(field => ({
    fieldId: fieldIdOf(metricKey, field),
    fieldLabel: formatFieldLabel(metricName, field),
    fieldIds: [fieldIdOf(metricKey, field)],
    description: fieldTextOf(metricKey, field)?.description
  }))
}

// One row for the whole metric, collapsing every period variant into it — condition-picking
// mode (hidePeriod true). Used to group fields by their own field.name expecting genuinely
// different sub-measures under one metric — but per the real schema (see expandFields' own
// comment) every field's name is just its period code, so every field under one metric always
// differs in "name" from its siblings despite representing the same measure; the grouping never
// actually collapsed anything; it produced one row per period instead of one row per metric,
// each labeled with a raw period code ("Q"/"TTM"/"Q_ANN") instead of the metric's real name.
// There being nothing meaningful to group BY, this just collapses everything into the one row a
// hidden-period mode is supposed to show, labeled with the metric's own name. The row's own
// fieldId is the metric's default period (defaultPeriodField), so clicking it assigns a sensible
// default; the range editor is where that gets refined afterward (see periodSiblingsOf in
// useFilterSchema.ts).
function collapseFields(fields: MetricField[], metricKey: string, metricName: string): IndicatorEntry[] {
  if (fields.length === 0) return []
  const best = defaultPeriodField(metricKey, fields)!
  return [
    {
      fieldId: fieldIdOf(metricKey, best),
      fieldLabel: metricName,
      fieldIds: fields.map(field => fieldIdOf(metricKey, field)),
      // The best-ranked period's own description — every period variant of one concept
      // describes the same underlying thing, so this doesn't need to track which variant is
      // currently assigned the way fieldId does.
      description: fieldTextOf(metricKey, best)?.description
    }
  ]
}

function entriesOf(fields: MetricField[], metricKey: string, metricName: string): IndicatorEntry[] {
  return props.hidePeriod ? collapseFields(fields, metricKey, metricName) : expandFields(fields, metricKey, metricName)
}

function browseFieldsOf(metric: Metric): IndicatorEntry[] {
  return entriesOf(sortedFieldsOf(metric), metric.key, metricDisplayName(metric))
}

// A field counts as matching the query on the owning metric's name alone in hidePeriod mode
// (period isn't shown, and per expandFields' own comment field.name carries no real identity
// of its own to search against anyway), or the full name+period label otherwise — matches
// whatever's actually on screen either way. Also matches against aliases (e.g. "股東權益報酬率"
// finding ROE) even though those are never shown — search should find a field by a name the
// user knows it by, without the row itself needing to display every alternate name.
function fieldMatchesQuery(metricKey: string, metricName: string, field: MetricField, query: string): boolean {
  const label = props.hidePeriod ? metricName : formatFieldLabel(metricName, field)
  return searchKey(label).includes(query) || includesIgnoringSeparators(label, query) || (fieldTextOf(metricKey, field)?.aliases?.some(alias => searchKey(alias).includes(query) || includesIgnoringSeparators(alias, query)) ?? false)
}

// 指標本身的名稱（nameEn 2026-09-26 起也比對：使用者問「metrics 的 ROIC 不見了？」，畫面上寫的是「投入資本報酬率」；只加在比對裡，
// 中文名稱仍是標題。比對 metricDisplayName 而不是 name，2026-09-28：同名的幾組只靠「交易所」「即時」分辨，使用者搜的是看得到的字）：畫面上的中文、英文名、上游的搜尋別名（searchAliases：縮寫、其他英文寫法、俗稱，2026-10-22）、代碼，以及母指標的
// 這些（2026-10-21，使用者：「新增欄位彈窗 希望用英文也可以搜尋 比如用PBR 可以撈出 淨值比 河道 位置」）。衍生指標的代碼是母指標的
// 代碼加後綴（pbRatio → pbRatioRiverBand、psr → psrRiverBand、eps → epsGrowthRate），從型錄找母指標。
// 代碼只比對整個相同，不比對片段——operatingIncomePerShare 裡面也有 per
const allMetrics = computed(() => props.categories.flatMap(category => category.metrics))
// 英文名、別名、期別的說明不在精簡目錄裡（2026-11-13）：面板一掛上就抓整份長文字（篩選頁在閒下來時已經先抓了），到之前只比對中文名稱
const { texts: metricTexts, load: loadMetricTexts } = useMetricTexts()
onMounted(loadMetricTexts)
const fieldTextOf = (metricKey: string, field: MetricField) => metricTexts.value?.[metricKey]?.fields?.[field.key]
// 前端自己加的指標（類股、已經持有）沒有上游文字，別名寫在指標本身（2026-11-15，使用者：「用 產業 當關鍵字搜不到任何東西」）
const englishNames = (metric: Metric) => {
  const text = metricTexts.value?.[metric.key]
  return [text?.nameEn, ...(text?.searchAliases ?? []), ...(metric.searchAliases ?? [])].filter((name): name is string => !!name)
}
function metricNameMatches(metric: Metric, query: string): boolean {
  const own = (target: Metric) => target.key.toLowerCase() === query || englishNames(target).some(name => nameEnMatches(name, query) || includesIgnoringSeparators(name, query))
  if (searchKey(metricDisplayName(metric)).includes(query) || includesIgnoringSeparators(metricDisplayName(metric), query) || own(metric)) return true
  return allMetrics.value.some(base => base.key !== metric.key && metric.key.startsWith(base.key) && /[A-Z]/.test(metric.key[base.key.length] ?? '') && own(base))
}

// 英文名與別名：一個字的查詢比對每個字的開頭，虛詞（per、to、of…，不分大小寫）不算，全大寫的縮寫照算——否則搜「PER」會撈出 30 幾支
//「… Per Share」，本益比的縮寫才是 PER（2026-10-21 實測）。帶空白或符號的查詢（P/B、gross margin）與中文俗稱照舊比對整串。
// 查詢是某個縮寫的開頭（per → PER、gm → GM）就只比對縮寫（2026-10-22）：英文名補齊之後，PER 還會撈出 Non-Performing Loan Ratio、
// Personnel Expense per Share 這種一般單字
const NAME_EN_FUNCTION_WORDS = new Set(['per', 'to', 'of', 'and', 'in', 'on', 'from', 'vs', 's'])
const isAcronym = (word: string) => word.length > 1 && word === word.toUpperCase() && /[A-Z]/.test(word)
const wordsOf = (name: string) => name.split(/[^A-Za-z0-9]+/)
const acronymOnly = computed(() => {
  const query = searchKey(searchQuery.value)
  return /^[a-z0-9]+$/.test(query) && allMetrics.value.some(metric => englishNames(metric).some(name => wordsOf(name).some(word => isAcronym(word) && word.toLowerCase().startsWith(query))))
})
function nameEnMatches(nameEn: string, query: string): boolean {
  if (/[^a-z0-9]/.test(query)) return nameEn.toLowerCase().includes(query)
  return wordsOf(nameEn).some(word => (isAcronym(word) || (!acronymOnly.value && !NAME_EN_FUNCTION_WORDS.has(word.toLowerCase()))) && word.toLowerCase().startsWith(query))
}

// 搜尋時只有一個結果清單（2026-12-07，使用者：「中分類只對應一個小分類，在手機版使用就顯得無意義，只是增加用戶使用難度」）：
// 原本分類、指標、小分類三個清單都在，挑條件時每一支指標只有一列（期別到設定範圍才選），所以指標清單跟結果清單一模一樣；
// 挑欄位時 298 支有 207 支只有一個期別，也是重複。現在搜尋時藏起分類與指標，結果一列一個可以直接點的項目（挑條件是指標名稱，
// 挑欄位是「名稱（期別）」），手機上那一個清單跟原本分類＋指標兩個一樣高，一開始打字面板不會跳
const searching = computed(() => !!searchKey(searchQuery.value))

// Metrics flattened across every category for the search results, category-then-metric ordered (each level via bySort).
// 名稱跟查詢字一樣的排第一、名稱含查詢字的其次，只靠別名或英文名對到的最後（2026-10-22）：別名是子字串比對，搜「負債比率」也會找到
// 別名有「流動負債比率」的流動負債占總資產比，它的分類順序在前、原本排第一。sort 是穩定的，同一層照分類順序
const searchOrderedMetrics = computed<Metric[]>(() => {
  const query = searchKey(searchQuery.value)
  const tier = (metric: Metric) => {
    const name = searchKey(metricDisplayName(metric))
    return name === query ? 0 : name.includes(query) ? 1 : 2
  }
  return sortedCategories.value.flatMap(category => bySort(category.metrics)).sort((a, b) => tier(a) - tier(b))
})


const displayedIndicators = computed<IndicatorEntry[]>(() => {
  const query = searchKey(searchQuery.value)
  if (query) {
    // A metric-name match (e.g. "杜" matching "杜邦分析") pulls in all of that metric's
    // fields, not just the ones whose own label happens to contain the query too — search
    // is meant to land you on the right metric, not just the right field.
    // sortedCategories/bySort here too — this branch used to filter metric.fields directly
    // with no sort applied at all (a real gap: browsing a metric normally showed fields in
    // bySort order, searching for the same metric's name showed them in raw API order
    // instead, silently inconsistent with each other).
    return searchOrderedMetrics.value.flatMap(metric => {
      // 英文縮寫也算（2026-10-20）：搜「ROE」原本只在中欄找到指標，右欄卻是空的、沒有東西可以點
      const nameMatches = metricNameMatches(metric, query)
      // 一年一個期別的（ETF 費用率，二十幾年）只列最新年度，不然搜「費用」出來上百列；打了年份（總費用率2023）就列那一年。
      // 加進表格之後也能從表頭換年份
      if (metric.fields.some(field => yearOfPeriod(field.period) !== null)) {
        const [, name, year] = /^(.+?)\s*(\d{4})年?$/.exec(query) ?? []
        const asked = name && metricNameMatches(metric, name) ? metric.fields.find(field => yearOfPeriod(field.period) === Number(year)) : undefined
        const field = asked ?? (nameMatches ? defaultPeriodField(metric.key, metric.fields) : undefined)
        return field ? entriesOf([field], metric.key, metricDisplayName(metric)) : []
      }
      const matchingFields = bySort(metric.fields.filter(field => nameMatches || fieldMatchesQuery(metric.key, metricDisplayName(metric), field, query)))
      return entriesOf(matchingFields, metric.key, metricDisplayName(metric))
    })
  }
  return activeMetric.value ? browseFieldsOf(activeMetric.value) : []
})

// The fields column only earns its place when there's more than one row to choose between — a metric with exactly one field
// is picked by clicking the metric itself (selectMetric below). While searching it is the results list, even with one match.
const showItemsColumn = computed(() => searching.value || displayedIndicators.value.length > 1)

// Categories don't carry their own icon from the API — this maps the real /filters
// category keys to one, matched by key first (covers every category the live backend
// actually returns) and falling back to keyword matching against the Chinese name so a
// category the backend renames or adds still lands on a reasonable icon instead of none at
// all. Anything that matches neither gets a generic default, logged in dev so it's easy to
// notice and give a proper icon later — same pattern as formatPeriodLabel above.
//
// Re-synced 2026-09-09 to the schema's ACTUAL current 7 category keys (dividend/efficiency/
// growth/profitability/quality/resilience/valuation) — the previous key set here (cashFlow/
// solvency/turnover/guru/portfolio) was stale, from an earlier schema iteration that no
// longer exists. It went unnoticed because category.name was English at the time
// (categoryDisplayName not yet added — see useFilterSchema.ts's own MetricCategory comment),
// so the Chinese-only keyword fallback below could never have matched anyway; every category
// silently fell through to the generic Folder icon regardless of which lookup "worked."
// Confirmed against a live GET /filters response before rewriting this, not guessed.
//
// Every icon in this dictionary must be distinct (per direct request "每個分類 icon 不重複") —
// profitability and quality both being 獲利-something originally shared TrendCharts, which read
// as the same category twice at a glance. quality now gets its own icon (CircleCheck — a
// "checked/verified" mark distinct from profitability's growth-chart glyph) instead.
const CATEGORY_ICONS_BY_KEY: Record<string, Component> = {
  dividend: Coin,
  efficiency: Refresh,
  growth: DataLine,
  profitability: TrendCharts,
  quality: CircleCheck,
  resilience: Lock,
  valuation: Money,
  // 普通股的「類股」條件（2026-10-15，證交所類股改成類別型條件）
  sector: OfficeBuilding,
  // 普通股的基本資料（市場別、交易狀態、最新財報季別），同 ETF 的基本資料（identity）
  profile: Postcard,
  // 籌碼面（2026-12-08，使用者：「希望把籌碼面的指標跟其他基本資料區分開來」；數據中台的 key，大戶持股、外資、融資融券這幾支從基本資料搬過來）
  positioning: User,
  // 股價與技術（2026-12-22，數據中台的型錄重組：Beta、波動度、潰瘍與技術指標從市場評價搬出來）
  priceAction: Histogram,
  // ETF（/etf-screener/filters 的 categoryKey）與特別股（usePreferredSource）的分類，2026-10-15 三組共用這個面板；同一組裡不重複
  identity: Postcard,
  sizeAndFlow: Wallet,
  navAndPrice: PriceTag,
  performance: TrendCharts,
  cost: Discount,
  yield: Coin,
  price: PriceTag,
  terms: Tickets
}

const CATEGORY_ICON_KEYWORDS: { pattern: RegExp; icon: Component }[] = [
  { pattern: /股利|配息|現金流/, icon: Coin },
  { pattern: /營運|週轉|效率/, icon: Refresh },
  { pattern: /成長/, icon: DataLine },
  // 品質 checked before the plainer 獲利 below — 獲利品質 would otherwise match 獲利 first and
  // land on the same icon as 獲利能力 (profitability), the exact duplication this whole
  // re-sync was meant to fix.
  { pattern: /品質/, icon: CircleCheck },
  { pattern: /獲利/, icon: TrendCharts },
  { pattern: /財務|償債|破產|體質/, icon: Lock },
  { pattern: /估值|評價/, icon: Money },
  { pattern: /大師|量化/, icon: IconHexagon },
  { pattern: /投資組合|持股/, icon: PieChart }
]

function iconForCategory(category: MetricCategory): Component {
  const byKey = CATEGORY_ICONS_BY_KEY[category.key]
  if (byKey) return byKey
  const byKeyword = CATEGORY_ICON_KEYWORDS.find(({ pattern }) => pattern.test(category.name))
  if (byKeyword) return byKeyword.icon
  if (import.meta.dev) {
    console.warn(`[filters] no icon mapped for category "${category.name}" (key: ${category.key}) — add one in ScreenerIndicatorPickerBody.vue`)
  }
  return Folder
}

// 中分類有沒有下一層可以點（2026-10-06「有子分類的改用一個 icon 標示」）。只有一列時 selectMetric 會直接
// 選定，所以那種不需要箭頭；兩列以上才會展開第三欄，箭頭告訴使用者按下去是「打開」不是「選定」。
function hasSubItems(metric: Metric): boolean {
  return browseFieldsOf(metric).length > 1
}

// 分類與指標兩個清單只在沒有搜尋時出現，點的一定是目前這個分類底下的指標
function selectCategory(key: string) {
  activeCategoryKey.value = key
  // 換分類時清單回到最上面（第一支），不留在上一個分類捲到的位置
  revealActive()
}

function selectMetric(key: string) {
  activeMetricKey.value = key
  revealActive()

  // Skip the extra click into the field column when there's only one row it could ever show
  // — selecting the metric already IS selecting the field at that point, nothing left to
  // disambiguate. Uses the same entriesOf/browseFieldsOf a normal browse would show (so this
  // respects hidePeriod's own collapsing: one row here can mean either a metric with
  // genuinely one field, or one with several period variants of the same name collapsed into
  // one row in condition-picking mode).
  const metric = activeMetrics.value.find(item => item.key === key)
  if (!metric) return
  const entries = browseFieldsOf(metric)
  if (entries.length === 1) selectIndicator(entries[0]!)
}

function selectIndicator(entry: IndicatorEntry) {
  emit('select', entry.fieldId, entry.fieldLabel)
}
</script>

<template>
  <div ref="rootRef" class="indicator-dialog">
    <el-input v-model="searchQuery" placeholder="搜尋指標名稱" aria-label="搜尋指標名稱" clearable class="indicator-dialog__search">
      <template #prefix>
        <el-icon><Search /></el-icon>
      </template>
    </el-input>

    <!-- 大分類（category）→ 中分類（metric）→ 小分類（field）: three tiers, each its own
         scrollable list. Desktop lays them out side by side; the mobile media query below
         stacks them top to bottom instead. Every list is sized to exactly 3.5 rows tall
         (see the row-height comments below) so a row sitting half cut-off at the bottom
         does the job of hinting "scroll for more" on its own — no separate scrollbar or
         label needed to notice there's more underneath. -->
    <!-- 三層的每一列都是 role="button"＋tabindex＋Enter／Space（2026-10-06）：原本是只有 click 的 div，
         鍵盤使用者選不到任何指標。觀察清單的「新增欄位」共用這個挑選器時發現的，篩選器同時修好。 -->
    <div class="indicator-dialog__body">
      <div v-show="!searching" class="indicator-dialog__categories">
        <div
          v-for="category in browseCategories"
          :key="category.key"
          class="indicator-dialog__category"
          :class="{ 'is-active': !searchQuery && activeCategoryKey === category.key }"
          :aria-current="!searchQuery && activeCategoryKey === category.key ? 'true' : undefined"
          role="button"
          tabindex="0"
          @click="selectCategory(category.key)"
          @keydown.enter.prevent="selectCategory(category.key)"
          @keydown.space.prevent="selectCategory(category.key)"
        >
          <el-icon class="indicator-dialog__category-icon"><component :is="iconForCategory(category)" /></el-icon>
          <span class="indicator-dialog__category-label">{{ category.name }}</span>
        </div>
      </div>

      <div v-show="!searching" class="indicator-dialog__metrics" :class="{ 'indicator-dialog__metrics--expanded': !showItemsColumn }">
        <div
          v-for="(section, index) in activeSections"
          :key="section.name ?? ''"
          :role="section.name ? 'group' : undefined"
          :aria-labelledby="section.name ? `${sectionId}-${index}` : undefined"
        >
          <p v-if="section.name" :id="`${sectionId}-${index}`" class="indicator-dialog__section">{{ section.name }}</p>
          <div
            v-for="metric in section.metrics"
            :key="metric.key"
            class="indicator-dialog__metric"
            :class="{ 'is-active': !searchQuery && activeMetricKey === metric.key }"
            :aria-current="!searchQuery && activeMetricKey === metric.key ? 'true' : undefined"
            role="button"
            tabindex="0"
            @click="selectMetric(metric.key)"
            @keydown.enter.prevent="selectMetric(metric.key)"
            @keydown.space.prevent="selectMetric(metric.key)"
          >
            <span class="indicator-dialog__metric-label">{{ metricDisplayName(metric) }}</span>
            <!-- 2026-10-06 同一天兩次精簡：先拿掉公式（𝑓），再拿掉說明（ⓘ）（「我希望把 info icon 拿掉。有子分類的
                 改用一個 icon 標示，這樣 UIUX 比較順」）。公式與說明都在 /metrics/{code} 指標說明頁上。
                 箭頭只在有下一層時出現；螢幕閱讀器另外念「有子項目」。 -->
            <template v-if="hasSubItems(metric)">
              <el-icon class="indicator-dialog__metric-more" aria-hidden="true"><ArrowRight /></el-icon>
              <span class="visually-hidden">，有子項目</span>
            </template>
          </div>
        </div>
      </div>

      <div v-if="showItemsColumn" class="indicator-dialog__items" :class="{ 'indicator-dialog__items--results': searching }">
        <div
          v-for="entry in displayedIndicators"
          :key="entry.fieldId"
          class="indicator-dialog__item"
          :class="{ 'is-active': !searchQuery && !!currentFieldId && entry.fieldIds.includes(currentFieldId) }"
          :aria-current="!searchQuery && !!currentFieldId && entry.fieldIds.includes(currentFieldId) ? 'true' : undefined"
          role="button"
          tabindex="0"
          @click="selectIndicator(entry)"
          @keydown.enter.prevent="selectIndicator(entry)"
          @keydown.space.prevent="selectIndicator(entry)"
        >
          <span class="indicator-dialog__item-label">{{ entry.fieldLabel }}</span>
        </div>
        <div v-if="!displayedIndicators.length" role="status">
          <el-empty description="沒有符合的指標" :image-size="60" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Capped and centered so a wide layout (the dialog's fullscreen frame on mobile, or the
   popover's own width on desktop) doesn't stretch this into uncomfortably wide, hard-to-scan
   columns — same reasoning as AppFeatureMenu's fullscreen nav grid. */
.indicator-dialog {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 720px;
  margin: 0 auto;
  --indicator-row-height: 44px;
  /* Mobile (fullscreen dialog) shows 3.5 rows — enough of a 4th peeks in at the bottom to
     hint "scroll for more" without eating too much of a small screen. Desktop (the popover,
     see the media query below) has room to spare, so it shows 5.5 instead. */
  --indicator-rows: 3.5;
}

@media (min-width: 768px) {
  .indicator-dialog {
    --indicator-rows: 5.5;
  }
}

.indicator-dialog__search {
  flex-shrink: 0;
}

/* Element Plus's 14px default is an accepted exception for dense table/form cells, not for a
   primary, always-reachable search input like this one. */
.indicator-dialog__search :deep(.el-input__inner) {
  font-size: 1rem;
}

.indicator-dialog__body {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.indicator-dialog__categories,
.indicator-dialog__metrics {
  /* See --indicator-rows below — a fractional row peeks in at the bottom to read as "cut
     off, scroll me" rather than "that's everything." */
  height: calc(var(--indicator-row-height) * var(--indicator-rows));
  overflow-y: auto;
  /* Without this, a touch-scroll that runs past this list's own top/bottom edge "chains"
     into scrolling whatever's behind it (the page behind a fullscreen dialog, or the
     popover's own positioning) — this contains that momentum at this list's own edge. */
  overscroll-behavior: contain;
  border-right: 1px solid var(--app-divider);
  padding-right: 8px;
}

/* Categories (大分類) keep their original share — it was already sized right for the
   consistently-short (4 Chinese character) category names. Metrics (中分類) routinely run
   much longer ("毛利率 營業利益率 稅後淨利率", "股東權益報酬率 ROE") and were cramped at the
   same width, so they get more room — taken from the flexible fields column (小分類, which
   is usually just a short term like "EPS" or "ROE" and doesn't need as much), not from
   categories. */
.indicator-dialog__categories {
  flex: 0 0 27%;
}

.indicator-dialog__metrics {
  flex: 0 0 38%;
}

/* Applied when the fields column is hidden (see showItemsColumn) — without this, removing
   that column would leave its reclaimed width as plain empty space to the right of metrics'
   fixed 38%, instead of the metrics list actually growing to fill it. */
.indicator-dialog__metrics--expanded {
  flex: 1;
}

/* All three tiers are single-line rows now that a field's period lives inside its own
   label (see formatFieldLabel) instead of a second caption line — one shared 44px row
   height across categories, metrics, and fields, so the "3.5 rows" scroll-hint math is
   the same everywhere instead of two different row heights to keep in sync. */
.indicator-dialog__category,
.indicator-dialog__metric,
.indicator-dialog__item {
  height: 44px;
  display: flex;
  align-items: center;
  padding: 0 10px;
  border-radius: 8px;
  font-size: 1rem;
  cursor: pointer;
}

/* 小標黏在清單上緣：一段常常比清單長（資產負債結構 24 支、清單只看得到 3 列半），捲到中間仍看得到在哪一段。
   scroll-padding 讓鍵盤移到的那一列不會躲在小標底下 */
.indicator-dialog__section {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 0;
  padding: 8px 10px 4px;
  background: var(--el-dialog-bg-color);
  font-size: 0.875rem;
  line-height: 1.25rem;
  color: var(--el-text-color-secondary);
}

.indicator-dialog__metrics {
  scroll-padding-top: 2rem;
}

/* 只有大分類有前置 icon（使用者指定）；有子項目的指標帶一個 ›。標籤可以換行（2026-10-08，原本 nowrap＋省略號：被截掉的
   名稱只能靠 title 看，放大字級或窄螢幕就讀不到），icon 與箭頭 flex-shrink:0 不被擠 */
.indicator-dialog__metric,
.indicator-dialog__item {
  gap: 4px;
}

.indicator-dialog__item-label,
.indicator-dialog__metric-label {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.indicator-dialog__metric-more {
  flex-shrink: 0;
  font-size: 1rem;
  color: var(--el-text-color-regular);
}

.indicator-dialog__category {
  gap: 8px;
}

.indicator-dialog__category-icon {
  flex-shrink: 0;
  font-size: 1.125rem;
  /* Always the accent color regardless of active state — matches AppPinnedSidebar's own
     icon+label rows, where only the label (below) shifts color/weight for the active item. */
  color: var(--el-color-primary);
}

.indicator-dialog__category-label {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.indicator-dialog__category:hover,
.indicator-dialog__metric:hover,
.indicator-dialog__item:hover {
  background: var(--el-fill-color-light);
}

.indicator-dialog__category.is-active,
.indicator-dialog__metric.is-active,
.indicator-dialog__item.is-active {
  background: var(--el-color-primary-light-9);
  color: var(--el-color-primary);
  font-weight: 600;
}

/* Windows 高對比：底色被系統換掉，目前的分類、指標、期別改畫系統的選取色（同 .hub-chip） */
@media (forced-colors: active) {
  .indicator-dialog__category.is-active,
  .indicator-dialog__metric.is-active,
  .indicator-dialog__item.is-active {
    forced-color-adjust: none;
    background: Highlight;
    color: HighlightText;
  }

  .is-active .indicator-dialog__category-icon,
  .is-active .indicator-dialog__metric-more {
    color: HighlightText;
  }
}

.indicator-dialog__items {
  flex: 1;
  min-width: 0;
  height: calc(var(--indicator-row-height) * var(--indicator-rows));
  overflow-y: auto;
  /* See the matching comment on .indicator-dialog__categories — stops this list's own
     scroll from chaining into whatever's behind it once it hits its end. */
  overscroll-behavior: contain;
}

/* Mobile (this only ever mounts inside the fullscreen dialog at this width — the desktop
   popover branch never gets this narrow): three-tier vertical stack instead of three
   side-by-side columns — category list, then its metrics, then that metric's fields. Each
   keeps its own 3.5-row height from above; only the layout direction and dividers (bottom
   instead of right) change. */
@media not all and (min-width: 768px) {
  .indicator-dialog__body {
    flex-direction: column;
  }

  .indicator-dialog__categories,
  .indicator-dialog__metrics {
    flex: none;
    width: 100%;
    border-right: none;
    border-bottom: 1px solid var(--app-divider);
    padding-right: 0;
    padding-bottom: 8px;
  }

  /* .indicator-dialog__items keeps the desktop rule's `flex: 1` otherwise — harmless in
     row mode (grows to fill the remaining WIDTH once the other two columns take their
     fixed 27% each), but in this column-stacked layout the main axis is now height, so
     that same `flex: 1` (flex-basis: 0%, flex-grow: 1) would win over the explicit
     `height: 154px` and let the list grow to fit however many fields are in the active
     metric instead of capping and scrolling — exactly the "跑版" a metric with more than
     ~3 fields produced before this override. `flex: none` here (matching the other two
     columns) makes the fixed height hold in both layouts. */
  .indicator-dialog__items {
    flex: none;
    width: 100%;
  }

  /* 搜尋結果是唯一的清單：跟原本分類＋指標兩個清單（加中間的間距）一樣高，打字時面板不跳 */
  .indicator-dialog__items--results {
    height: calc(var(--indicator-row-height) * var(--indicator-rows) * 2 + 8px);
  }
}
</style>
