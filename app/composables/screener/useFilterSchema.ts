export interface MetricField {
  // 欄位自己的 id（2026-12-09）：沒有就是「指標.期別」（fieldIdOf）。只有 ETF 合成一列的報酬率會給：同一個量的幾個期間放在同一個指標底下，
  // 欄位 id 照舊是上游欄位名＋.snapshot（return1y.snapshot），已存的條件、欄位組合、連結都不用換
  id?: string
  key: string
  name: string
  period: string
  // Plain-language explanation of what this field actually measures — only some fields need
  // one (a cryptic short name like Altman Z-Score's "X1" is meaningless on its own; "EPS"
  // isn't). Its mere presence IS the signal for whether to show an explanation affordance —
  // no separate "hasDescription" flag, `if (field.description)` is the whole check.
  description?: string
  // Alternate names a user might search by (e.g. "股東權益報酬率" for ROE) — the indicator
  // dialog's search matches against these too (see ScreenerIndicatorPickerBody.vue), but
  // they're never displayed; every UI that shows a field still shows only its own name.
  aliases?: string[]
  // Not a closed enum 業務中台 has committed to, so kept as a plain string — treat unrecognized
  // values as "no special formatting" rather than an error. Percent is '%' (measured 2026-10-06;
  // the 2026-09-01 vocabulary said 'percent', and code that still compared against that stopped
  // adding the % suffix without any error). See app/utils/screener-value.ts.
  // 沒有單位是 null；精簡版目錄不帶 null 的鍵，所以那裡是 undefined
  unit?: string | null
  // 0-based, scoped to sibling fields under the same metric — confirmed live with 業務中台
  // 2026-08-31 (not new data, just newly exposing the `position` column they already order
  // the query by; the array was already correctly ordered before this existed). Use this
  // instead of any name/alphabetical sort — see sortedFieldsOf in
  // ScreenerIndicatorPickerBody.vue, which used to alphabetize and got real cases wrong
  // (e.g. bias5d/bias20d/bias60d sorting as strings, not the intended numeric order).
  sort: number
}

// 常用範圍（2026-11-24，使用者：「挑選器也可以，但是要請數據中臺研究是否有範圍選項可以選。比如毛利大於六成 淨利大於兩成這個區間」，
// 再補「分位選項不需要每天重算，能找到一個合理的固定數值就好」）：固定的上下限，含等號、單位同指標，null 是不設那一邊；只用在 timeframes
// 列的期別（單季 ROE 沒有年化，17% 只給近四季與年度）。source 是出處，或「依 2026-11-24 全市場分布取整數」；note 是補充（當時的占比等）
export interface RangePreset {
  label: string
  min: number | null
  max: number | null
  timeframes: string[]
  source: string
  note: string | null
  // 預設值（2026-11-25，使用者要的三種選法之一）：同一支指標、同一個期別最多一個 true，新增條件時先按下它（ScreenerRangeEditor）。舊型錄沒有這個鍵
  isDefault?: boolean
}

export interface Metric {
  key: string
  name: string
  // Added by analysis-ts 2026-09-11 alongside a breaking rename of `name` itself on 5 existing
  // metrics (e.g. exchangePeRatio's own name went from "交易所 PER" to plain "PER", with
  // "交易所" moved here) — a qualifier that distinguishes a metric from a related base variant
  // (交易所/非上市版/非製造業版/Greenblatt, and analysis-ts's own stated plan to reuse this for
  // the new live-valuation metrics too, e.g. liveGrahamNumber). Optional/absent on every metric
  // that doesn't need one — `name` alone is still the correct complete label in that case.
  // Never read `name` alone assuming it's the full original string; use metricDisplayName()
  // below, which reconstructs it.
  //
  // Field itself RENAMED from `displayNameSuffix` to `nameSuffix` by analysis-ts 2026-09-12 —
  // this metric-level "human-readable name" trio (name/nameSuffix/nameEn below) got unified onto
  // the same shared NamedEntity field names MetricBadge already uses (badge.name/nameEn/
  // nameSuffix), across all 94 metrics, not just the ~15 with a badge.
  nameSuffix?: string
  // Optional English name, added by analysis-ts 2026-09-12 alongside the nameSuffix rename above
  // — first only on the ~15 metrics that already had a guru badge (badge.nameEn existed first);
  // every metric carries one now (295 of 295 on 2026-12-06).
  nameEn?: string
  // 只給搜尋比對、畫面不顯示的別名：英文縮寫（PBR、P/B）、其他英文寫法、台灣俗稱（淨值比）。analysis-ts 9236756d（2026-10-22，
  // 使用者：「要建立別名表也是可以的喔 跟上游提需求」），每支都有，沒有是 []
  searchAliases?: string[]
  // 只能當欄位、不能當條件（2026-10-31，特別股的發行日：日期還不能設範圍）：「新增條件」的挑選器不列，新增欄位、欄位設定照常列
  columnOnly?: boolean
  // 精簡版目錄（/api/hub/filter-schema）不帶：沒有呼叫端在讀
  path?: string
  // 指標層級的單位（實測 GET /metrics 與各 field 的 `unit` 相同，如 "%"／"元"）；2026-09-10 加，一個指標一個單位。沒有單位同上
  unit?: string | null
  fields: MetricField[]
  // Same semantics as MetricField.sort, scoped to sibling metrics under the same category.
  sort: number
  // LaTeX string for this metric's own formula, added by analysis-ts 2026-09-10 (confirmed
  // live via 業務中台, commit f843118) so the frontend never has to maintain its own copy of a
  // formula that could drift from the real calculation. `null` (not merely absent) on every
  // metric that hasn't been backfilled yet — currently only roe/peRatio/sue/chowderNumber have
  // a real value, everything else is null; analysis-ts said they'll fill in the remaining ~85
  // over time, so callers must treat null as "no formula to show yet," not an error. Display-
  // only — analysis-ts's own explicit caution: their real values are bigint-precise, the
  // compute-engine family (KaTeX/mathlive) these formulas are written for evaluates in floating
  // point, so never use this to recompute a number, only to render the formula's shape.
  formulaLatex?: string | null
  // Real, checkable link to the methodology's own primary/secondary source — wired in by 業務中台
  // 2026-09-10 (commit 71572ca), same treatment as formulaLatex (relayed cross-session per
  // direct request: "後端有給 referenceUrl，你前端忠實呈現就好。不然這樣我管理起來要兩邊跑" —
  // don't maintain this twice). `null`/absent on any metric 數據中台 hasn't documented a
  // reference for yet; most of the 84 metrics already have a real value (mostly Wikipedia, a
  // few practitioner sources like Seeking Alpha for chowderNumber) on 2026-09-10 (154 of 295 on 2026-12-06). Replaces
  // the former guru-badges.ts's hardcoded `sourceUrl` field (git history; the file went with the 大師徽章 page on 2026-12-05).
  referenceUrl?: string | null
  // A direct link to the ORIGINAL academic paper (author/year/journal), distinct from
  // referenceUrl above (a general-reader explanation, often Wikipedia) — analysis-ts's own
  // distinction, confirmed by reading their metricDefinitionSpec.ts directly: "referenceUrl 給
  // 一般讀者看的白話解釋，academicSourceUrl 給想找原始論文的人". Only ever set on the curated
  // "guru badge" methodologies (13 of them per their own commit history), never on a plain
  // indicator — a badge can have neither, either, or both; when both exist, the badge dialog
  // should prefer this one (per direct request 2026-09-10: "徽章彈窗 有 academicSourceUrl 就用
  // 沒有的話 referenceUrl 才當備案"). Built ahead of 業務中台 forwarding it (0/86 metrics carried
  // it on 2026-09-10); it does now (33 of 295 metrics on 2026-12-06).
  academicSourceUrl?: string | null
  // Curated "guru badge" data — wired in by 業務中台 2026-09-10 (commit a128d28), migrated from
  // app/utils/guru-badges.ts's own former hardcoded GURU_BADGES array per direct request
  // ("畫面不變動，只把資料設定搬去後端"). Only present on the ~11 metrics that actually have a
  // real, literature-sourced badge (everything else is undefined); 三率三升 and the /learn pages
  // read it (the 大師徽章 page that drew every badge went on 2026-12-05). `badge.timeframe` is
  // missing (not just empty) on the one badge whose criterion spans two fields instead of one
  // (S&P 500 earnings eligibility, via allPositiveFieldIds) — 業務中台 confirmed this is
  // deliberate, not a bug, so callers must treat it as optional.
  badge?: MetricBadge | null
  // Data-provenance category labels (資產負債表/損益表/現金流量表/股本變動申報/證交所每日收盤價/
  // etc. — a fixed 9-label vocabulary), wired in by 業務中台 2026-09-10 (commit a1876eb), same
  // day it was requested — confirmed live, all 86 metrics carry a real, non-empty array now
  // (業務中台 treats a missing/malformed one as a hard sync failure on their side, same severity
  // as displayName/unit). A metric can list more than one, e.g. peRatio combines 損益表/股本變動
  // 申報/證交所每日收盤價. Kept optional here anyway (defensive typing, not because it's expected
  // to be absent) — matches this file's own convention for every other 業務中台-sourced field.
  //
  // NOT the same as 業務中台's own separate, existing `source` (singular) field on the real API
  // response — that one's a free-text tooltip 數據中台 has never populated (always null, still on 2026-12-06) and
  // isn't modeled in this interface at all. Don't conflate the two if extending this later.
  sources?: string[]
  // Whether GET /stocks/:symbol/metric-provenance supports this metricCode — added by analysis-ts
  // 2026-09-14 per direct request, replacing what used to be a hand-maintained frontend allowlist
  // (guru-badges.ts's own PROVENANCE_PILOT_METRIC_CODES, now removed) that a real user report
  // showed had gone stale the moment a non-badge metric (payablesTurnover) got provenance support
  // but wasn't a badge, so nothing in this app ever noticed. Read this field directly instead of
  // maintaining a second list — analysis-ts's own words: "之後我們每次擴大範圍，這個欄位會自動
  // 反映，你們不用再改". Optional because 業務中台 may omit it; read it as `hasProvenance ?? false`.
  hasProvenance?: boolean
  // Plain-language explanation trio added by analysis-ts 2026-09-19 (commit cf2d409a) on this
  // app's request for the /metrics/{code} explanation pages: one-sentence definition, the
  // metric's applicability limits / industry differences, and its common misreadings. Present
  // together or not at all; the first batch covers the 35 badge metrics. Optional here until
  // 業務中台 re-syncs its catalog cache（it only syncs at startup）— read with `?.`.
  description?: string | null
  limitations?: string | null
  misreadings?: string | null
  // 類別型條件（2026-10-15 三組篩選共用同一套條件元件）：特別股的累積／非累積、ETF 的資產類型這類「選項目」的欄位。
  // GET /metrics 的普通股指標都是數字型，不帶這兩個欄位；特別股與 ETF 的型錄由各自的資料來源轉成這個形狀時才會帶。
  // date（2026-12-09，數據中台的下一次股利日期）：值是 YYYY-MM-DD 字串，只能當欄位（isColumnOnly）
  kind?: 'numeric' | 'categorical' | 'date'
  // value 是字串（特別股、ETF 的型錄）或數字（GET /metrics 的類別型欄位，例如河道位置 0～6，2026-10-21）；條件原樣送回上游
  // count：勾選清單在名稱後面括號列的家數（類股）。不放進 label，結果表的欄寬照名稱估、膠囊只寫名稱
  // fiscalYear＋fiscalQuarter：相對值選項（最新財報季別的 latest、latest-1…）對應的實際季別（findScreenerOption）
  options?: { value: string | number, label: string, count?: number, fiscalYear?: number | null, fiscalQuarter?: number | null }[]
  // 條件裡有、選項裡沒有的值要怎麼寫（已經持有：刪掉的帳戶）；不給就照原值
  missingOptionLabel?: string
  // 設定範圍的常用範圍（數據中台 7f8792e，2026-11-24；沒有是空陣列，見 RangePreset）
  rangePresets?: RangePreset[]
  // 被合併的舊指標（2026-12-09，數據中台 dbff04cd：只差年數的 21 支合成 6 支，年數變成期別）：挑選器不列；存檔與連結裡的舊 id 由
  // RENAMED_FIELD_IDS 換成新的，業務中台遷移帳號裡的。網站、業務中台都換完，數據中台才從型錄拿掉
  replacedBy?: { metricCode: string, timeframe: string }
  // 一格的值可能是好幾個選項用「、」串起來（已經持有的帳戶名稱）：欄寬照全部選項串起來估
  joinedOptions?: boolean
}

export interface MetricBadgeThreshold {
  // 通過那一端的條件。只有警示的徽章沒有這個鍵（2026-11-27 數據中台：Beneish M、Zmijewski、外資持股三個月變化）
  description?: string | null
  // 警示那一端的條件（Piotroski 的 ≤ 2 從 2026-09-20 就有，2026-11-27 徽章換成「正向 5 個、警示 5 個」後才畫出來）。
  // 精簡版型錄只留 description；note、comparator、thresholdLatex 沒有人讀
  warning?: { description: string } | null
  denominator: number
  // Present on the eight badges whose threshold is a market position（「前 20%」「最低十分位」）rather
  // than a value. Typed 2026-09-22 the same way `note` was the day before: the field was already in
  // every live response（confirmed on rdIntensity / sue / beta）and simply undeclared here. Only the
  // presence was read, by the 大師徽章 page; nothing reads it since that page went (2026-12-05).
  // direction → order：上游 2026-10-24 拿掉 direction，業務中台照原樣轉送、不加別名
  percentileRank?: { scope: string; order: 'asc' | 'desc'; topPct: number } | null
  // Prose explaining HOW the threshold is applied, distinct from `description` (which is just the
  // comparison, e.g. "3 / 3"). Typed 2026-09-21 when /stock/:code/margins began rendering it for
  // the 三率三升 badge — the field was already being sent（confirmed live）and simply had no
  // declaration here, which is why that page's first build failed typecheck on `threshold.note`
  // rather than on anything the backend was missing. Optional because most badges omit it.
  note?: string | null
  // 'in_range' added 2026-09-10 (analysis-ts commit dcb1f17) — a real correction, not a new
  // feature request: the Fidelity payout-ratio badge's own original "< 60%" reading turned out
  // to be wrong. The user directly compared the source PDF and found its actual conclusion is a
  // 40–60% RANGE (too low wastes capital-allocation leverage, too high raises sustainability
  // doubt), not a one-sided "below 60% is safe" floor — the single-sided comparator vocabulary
  // literally couldn't express the paper's real point. Uses valueMin/valueMax (both required
  // together when this comparator is used), not a second `value` field.
  comparator?: 'gt' | 'lt' | 'gte' | 'abs_lt' | 'in_range'
  value?: number
  valueMin?: number
  valueMax?: number
  // Compares against ANOTHER field's own value instead of a fixed constant (e.g. Graham Number/
  // NCAV compare the stock's own price against the metric's value) — direction is always
  // `(value at this fieldId) <comparator> (this metric's own value)`.
  compareAgainstFieldId?: string
  // Compound "every one of these fields must be positive" case (S&P 500 earnings eligibility) —
  // when present, `comparator`/`value` are absent; the first fieldId here is this badge's own
  // metric field, the rest are extra fields to check alongside it.
  allPositiveFieldIds?: string[]
}

export interface MetricBadge {
  // `id` was removed by analysis-ts 2026-09-12 (duplicated the parent Metric's own `key`,
  // e.g. ncavBadge.id === 'ncav' === metric.key) — use the parent metric's `key` to identify a
  // badge instead.
  name: string
  nameEn: string
  // Reserved for future use by 數據中台 — undefined on every badge (still so on 2026-12-06).
  nameSuffix?: string
  author: string
  summary: string
  detail: string
  // The timeframe/period this badge's threshold reads from (e.g. "TTM"/"Q"/"FY"/"EOD") — absent when
  // the threshold spans multiple fields with no single one to name (see allPositiveFieldIds
  // above). Named `token` here until 2026-09-14, when a real bug was found live (reported: "不管
  // 怎麼重新整理都顯示資料不足") — 業務中台's actual field is `timeframe`, confirmed by curling
  // GET /metrics directly (e.g. liveGrahamNumber's badge carries `"timeframe":"EOD"`, no `token`
  // key at all); this file's own type had never been updated to match, so every badge whose
  // fieldId depended on this field (nearly all of them — only the allPositiveFieldIds/
  // compareAgainstFieldId shapes and the hardcoded Piotroski trio don't) silently built a fieldId
  // like "sue.undefined", which the backend correctly 400'd as an unknown filter field. Renamed
  // to match reality.
  timeframe?: string
  threshold: MetricBadgeThreshold
  // The BADGE's own source link, added by analysis-ts 2026-09-20 (commit 2fc57f6b) to fix a
  // structural problem, not a batch of wrong URLs: badges had no source field of their own, so
  // every badge UI fell back to the parent METRIC's referenceUrl/academicSourceUrl — and those
  // answer「這支指標是什麼、公式怎麼算」(a Wikipedia article on gross margin), never「為什麼門檻
  // 是 40%」. A user reported exactly that:「徽章連結點過去根本沒看到公式或門檻」.
  //
  // The contract here is stricter than referenceUrl's: analysis-ts opened every URL and confirmed
  // the page states that threshold number verbatim (their per-badge file comments record the
  // quote). 21 of 23 badges have one; grossMargin/netProfitMargin are deliberately EMPTY because
  // their threshold comes from a print book (Mary Buffett & David Clark, 2008) with no legal free
  // full text.
  //
  // When it's absent, render NO link — never fall back to the metric's own referenceUrl, which is
  // the exact bug this field exists to fix. An empty sourceUrl does NOT mean the threshold is this
  // app's own invention: the attribution is still real and nameable, in `author`.
  sourceUrl?: string | null
}

export interface MetricCategory {
  key: string
  name: string
  metrics: Metric[]
  // Same semantics as MetricField.sort, scoped to sibling categories (top-level).
  sort: number
}

export interface MetricCatalog {
  categories: MetricCategory[]
}

// Shared by every place that renders categories/metrics/fields — see MetricField.sort's own
// comment for where this value comes from. Returns a new array (doesn't mutate `items`),
// matching how every other list transform in this app's screener code works.
export function bySort<T extends { sort: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.sort - b.sort)
}

// 期別標籤在 shared/utils/timeframe-labels.ts（2026-10-11 收斂成全站一份）。

// Same fields the picker lists, ordered by how useful the period generally is for
// screening — TTM smooths out single-quarter noise, so it's the sensible default to land
// on first within a metric's field list. Anything not named here (a period introduced
// later) sorts after all of these, in whatever order the API returned it.
const PERIOD_SORT_ORDER: Record<string, number> = {
  TTM: 0,
  Q_ANN: 1,
  Q: 2,
  EOD: 3,
  FY: 4,
  // 幾年的期別照年數排（2026-11-30，使用者為潰瘍指數選「預設近 1 年」：按鈕原本排成「5年／1年／3年／10年」）。哪一個是預設看下面的
  // DEFAULT_PERIODS：河道位置照舊 5 年，其餘落在最前面的近 1 年
  '1Y_1D': 5,
  '2Y_1D': 6,
  '3Y_1D': 7,
  '5Y_1D': 8,
  '10Y_1D': 9,
  '2Y_1W': 10,
  '3Y_1W': 11,
  '5Y_1M': 12,
  '10Y_1M': 13,
  // 只差年數的成長率、保障倍數、成本殖利率合成一支之後的期別（2026-12-09，數據中台 dbff04cd）：年度值隔 N 年比（_FY）、今天跟 N 年前那天比（_EOD）
  '1Y_FY': 14,
  '3Y_FY': 15,
  '5Y_FY': 16,
  '10Y_FY': 17,
  '1Y_EOD': 18,
  '3Y_EOD': 19,
  '5Y_EOD': 20,
  '10Y_EOD': 21,
  // ETF 報酬率的期間（2026-12-09，數據中台的 window，照它給的順序）：代碼前面加 ETF_，因為上游的 YTD 是「今年以來」，網站的 YTD 已經是普通股的「累計」
  ETF_3M: 22,
  ETF_6M: 23,
  ETF_YTD: 24,
  ETF_1Y: 25,
  ETF_3Y: 26,
  ETF_5Y: 27,
  ETF_10Y: 28
}

export function periodSortRank(period: string): number {
  return PERIOD_SORT_ORDER[period] ?? Object.keys(PERIOD_SORT_ORDER).length
}

// 預設落在哪個期別：沒列的照排序最前面的那個。河道位置（2026-10-21）預設 5 年，跟河流圖預設的「近5年」是同一格位置
// 合成一支的成長率、成本殖利率預設 5 年（2026-12-09，使用者：「5 年」）；現金流量股利保障倍數照舊落在最前面的近四季。
// ETF 的累積報酬率預設近 1 年（同 ETF 篩選的預設欄位），年化報酬率預設 5 年（同普通股的 5 年）
const DEFAULT_PERIODS: Record<string, string> = {
  peRatioRiverBand: '5Y_1D',
  pbRatioRiverBand: '5Y_1D',
  psrRiverBand: '5Y_1D',
  revenueCagr: '5Y_FY',
  epsCagr: '5Y_FY',
  dividendGrowthRate: '5Y_FY',
  holdingDividendGrowthRate: '5Y_EOD',
  yieldOnCost: '5Y_EOD',
  cumulativeReturn: 'ETF_1Y',
  annualizedReturn: 'ETF_5Y'
}
export function defaultPeriodField<T extends { period: string }>(metricKey: string, fields: T[]): T | undefined {
  return fields.find(field => field.period === DEFAULT_PERIODS[metricKey]) ?? [...fields].sort((a, b) => periodSortRank(a.period) - periodSortRank(b.period))[0]
}

// 'snapshot'：特別股與 ETF 的欄位只有「最新」一個值（資料來源轉型錄時用的期別），沒有期別可標，也不是漏了對照
const UNLABELLED_PERIODS = new Set(['snapshot'])

export function formatPeriodLabel(period: string): string | null {
  if (UNLABELLED_PERIODS.has(period)) return null
  const label = (TIMEFRAME_LABELS as Record<string, string | undefined>)[period]
  if (!label && import.meta.dev) {
    console.warn(`[filters] no display label mapped for period "${period}" — add one to shared/utils/timeframe-labels.ts`)
  }
  return label ?? null
}

// Real bug fixed 2026-09-09 (reported live: "點選選項後無反應 也沒送出API請求" — traced to
// every field label in the indicator picker showing a raw period code like "TTM" instead of a
// real name). This comment used to claim "field.name is just the metric's own name now" — true
// at some earlier point, but confirmed FALSE against a live GET /filters response: field.name is
// always just the field's own period code repeated (e.g. period "TTM" → name "TTM" too), never a
// distinct display name — apparently a backend contract that silently reverted at some point
// without this comment (or the code relying on it) getting updated. metricName has to come from
// the caller now (the metric's own `name`, threaded through from ScreenerIndicatorPickerBody),
// there's nothing usable on the field itself.
export function formatFieldLabel(metricName: string, field: MetricField): string {
  const periodLabel = formatPeriodLabel(field.period)
  return periodLabel ? `${metricName}（${periodLabel}）` : metricName
}

// Same "metricName + period" combination as formatFieldLabel above, but for a screener RESULT
// column (POST /screener's own {metricName, fieldName} pair) rather than a schema MetricField —
// `fieldName` there is 業務中台's own raw period token (Q/TTM/...) for a period-based column, or
// already a real sub-label (e.g. "股價" for stock.price) for one that isn't. Moved here 2026-09-11
// from useScreenerTabs.ts once useGuestScreener.ts needed the exact same logic for the stateless
// anonymous run's own result columns — one shared home instead of two copies that could drift.
// 直接查表、不經 formatPeriodLabel：「股價」這種本來就是名稱的 fieldName 不是漏了對照，不該在開發時每次都警告（新的期別代號
// 仍會在型錄那一條路 formatFieldLabel 被警告到）
export function columnLabelFrom(metricName: string, fieldName: string): string {
  const periodLabel = (TIMEFRAME_LABELS as Record<string, string | undefined>)[fieldName]
  return periodLabel ? `${metricName}（${periodLabel}）` : fieldName || metricName
}

// Reconstructs the metric's own full original label — see Metric.nameSuffix's own
// comment for why `metric.name` alone can no longer be assumed complete (analysis-ts split e.g.
// exchangePeRatio's "交易所 PER" into name:"PER" + nameSuffix:"交易所"). Every call site
// that used to read `metric.name` directly as a complete display string should read this instead.
export function metricDisplayName(metric: Metric): string {
  return metric.nameSuffix ? `${metric.nameSuffix} ${metric.name}` : metric.name
}

// 欄位 id：「指標.期別」，欄位自己帶了 id 就用它（見 MetricField.id）
export function fieldIdOf(metricKey: string, field: { key: string, id?: string }): string {
  return field.id ?? `${metricKey}.${field.key}`
}

export function locateFieldInSchema(categories: MetricCategory[], fieldId: string): { metric: Metric; field: MetricField } | null {
  for (const category of categories) {
    for (const metric of category.metrics) {
      for (const field of metric.fields) {
        if (fieldIdOf(metric.key, field) === fieldId) return { metric, field }
      }
    }
  }
  return null
}

export interface PeriodOption {
  fieldId: string
  period: string
  label: string
}

// Every field of fieldId's own metric — each one is a period variant of the same thing (ROE 單季／近四季／年度) — sorted by
// periodSortRank so the most useful one leads. Powers the range editor's period switcher: picking a condition's field no
// longer asks for a period up front (see ScreenerIndicatorPickerBody's condition-mode collapsing), so this is the one place
// left to change it, as a refinement alongside min/max/exclude rather than a totally separate field choice.
//
// 2026-10-21（使用者：「篩選條件 要可以 調整區間 比如單季 變成 TTM」）：這裡原本只留跟 fieldId 同 field.name 的欄位，但 field.name
// 一律就是期別代碼（Q、TTM、FY，見 ScreenerIndicatorPickerBody 的 expandFields）——76 個多期別指標沒有一個欄位同名，永遠只找到自己，
// 範圍編輯器的期別切換（periods.length > 1 才畫）從來沒出現過。改成跟 collapseFields 一樣：同一個指標的欄位都是期別變體
export function periodSiblingsOf(categories: MetricCategory[], fieldId: string | null): PeriodOption[] {
  if (!fieldId) return []
  const location = locateFieldInSchema(categories, fieldId)
  if (!location) return []
  return location.metric.fields
    .map(field => ({
      fieldId: fieldIdOf(location.metric.key, field),
      period: field.period,
      label: formatPeriodLabel(field.period) ?? field.period
    }))
    .sort((a, b) => periodSortRank(a.period) - periodSortRank(b.period))
}

// Renamed GET /filters -> GET /metrics 2026-09-10 (relayed live by 業務中台) — analysis-ts's own
// upstream endpoint was renamed first (it returns metric definitions, not filters), and 業務中台
// then renamed its own public path to match for ubiquitous language, per direct request. Same
// response shape, no payload change. The old /filters path now 404s — confirmed live.
// NO SAMPLE SCHEMA, in dev or anywhere else. A 2-category MOCK_FILTER_SCHEMA used to stand in
// when GET /metrics failed — unconditionally until 2026-09-14, then dev-only, and deleted
// outright on 2026-09-22 by direct decision:「後端掛掉，整個篩選器也不可能正常操作，就算可以也
// 沒有意義」. That is the whole argument: a filter builder backed by a fake catalog lets someone
// compose conditions against metrics that will never be queried, and every path out of it —
// running the screener, opening a stock page — needs the same backend that just failed.
//
// In DEV the fake schema was actively harmful: it hid the one signal worth seeing, that the
// backend is unreachable. An empty schema makes consuming pages show their own real empty state,
// which is what a production outage looks like too — so dev and production now fail the same way
// instead of only production being honest.
export function useFilterSchema() {
  const EMPTY_SCHEMA: MetricCatalog = { categories: [] }

  // 讀取失敗（2026-10-11）：不再回空型錄——那會被 getCachedData 留一整個 session，指標選單、大師指標頁都變成「找不到」。
  // 失敗往上丟、交給全站讀取失敗彈窗；data 維持預設的空型錄，畫面不會壞。
  const result = useAsyncData<MetricCatalog>(
    'filter-schema',
    async () => {
      try {
        // 精簡版目錄（2026-10-16，server/api/hub/filter-schema.get.ts）：同一份伺服器快取一小時的 GET /metrics，只留這個 app 讀得到的
        // 欄位。整份序列化進 payload 是 271 KB（個股頁 payload 的 92%），長文字只有 /learn、/rank 會畫，它們讀完整的 /api/hub/metrics。
        // 要用目錄裡新的欄位，先加進 getFilterSchemaCatalog 的白名單
        const catalog = await apiFetch<MetricCatalog>('/filter-schema', { baseURL: '/api/hub' })
        // 是／否欄位（2026-11-04 起：交易方法、注意股票、處置狀態、停止買賣狀態）的選項是布林：畫面裡寫成 "true"／"false"，同 ETF
        // （Element Plus 的勾選框群組不收布林），送出時 wireValue 換回布林；格子的布林值照 findScreenerOption 的字串比對顯示名稱
        for (const metric of catalog.categories.flatMap(category => category.metrics)) {
          metric.options = metric.options?.map(option => ({ ...option, value: typeof option.value === 'boolean' ? String(option.value) : option.value }))
        }
        return catalog
      } catch (error) {
        devWarn('metrics', 'GET /api/hub/filter-schema unavailable', error)
        throw error
      }
    },
    {
      default: () => EMPTY_SCHEMA,
      // Without this, useAsyncData only dedupes the SSR→hydration handoff — a later
      // client-side remount (e.g. navigating away from /screener and back) calls this
      // composable fresh and refetches over the network by default, even though the schema
      // never changes mid-session. Since the screener page awaits this at the top of its setup,
      // that refetch blocked the whole page from rendering anything until it resolved —
      // reported as a jitter/blank flash switching pages into the screener. Reusing whatever
      // is already in the payload (SSR) or static cache (a prior client fetch) skips that
      // network round-trip entirely on every visit after the first.
      getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key],
      // 同一個 key 在請求進行中又被呼叫（頁面與 useStockPageDigest 同時要型錄，2026-10-16 頁面改成並行抓）：等同一個請求，
      // 不要預設的 'cancel' 取消前一個再重抓（同 useCompanyIndex 的理由）
      dedupe: 'defer'
    }
  )
  watchLoadFailure('filter-schema', () => result.error.value, () => result.refresh(), { scope: 'section' })
  return result
}

// 精簡目錄拿掉的長文字（2026-11-13，PageSpeed 第二階段；server/utils/hub-data.ts 的 getMetricTexts）。每一頁的 payload 都帶它們
// 有 70 KB，讀的卻只有挑指標的面板與幾頁的定義段、參考連結
export interface MetricText {
  nameEn?: string
  searchAliases?: string[]
  description?: string | null
  referenceUrl?: string | null
  // 期別代號 → 那一期的說明與搜尋別名（只有有字的期別）
  fields?: Record<string, { description?: string, aliases?: string[] }>
}

// 伺服器要畫的那一支：payload 只多這一支的字。讀不到就沒有定義段與參考連結，不擋整頁
export function useMetricText(metricKey: string) {
  return useFetch<MetricText>('/api/hub/metric-texts', { key: `metric-text-${metricKey}`, query: { key: metricKey }, default: () => ({}) })
}

// 整份（挑指標的面板）：只在瀏覽器抓、抓一次，同一頁的面板共用。篩選頁在閒下來時先抓（ScreenerConditionPanel），打開面板不用等；
// 沒抓到時搜尋仍比對中文名稱，只少了英文名、別名與期別說明
let metricTextsRequest: Promise<void> | null = null
export function useMetricTexts() {
  const texts = useState<Record<string, MetricText> | null>('metric-texts', () => null)
  const load = () => {
    if (texts.value || metricTextsRequest) return
    metricTextsRequest = $fetch<Record<string, MetricText>>('/api/hub/metric-texts')
      .then((result) => { texts.value = result })
      .catch((error) => { devWarn('metrics', 'GET /api/hub/metric-texts unavailable', error) })
      .finally(() => { metricTextsRequest = null })
  }
  return { texts, load }
}
