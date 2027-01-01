import type { FilterCriterion, ScreenerResultRow } from '~/composables/screener/useFilterSearch'
import type { ColumnPresetTemplate } from '~/composables/screener/useScreenerColumnPresets'
import type { SnapshotMetric, UniverseQuery, UniverseResult, UniverseSource, UniverseTemplate } from '~/composables/screener/useUniverseScreener'
import type { ScreenerResultTableColumn } from '~/components/shared/SharedMetricTable.vue'
import type { EtfFeeYear } from '#shared/types/screener-detail'
import type { EtfMonths } from '#shared/utils/etf-month'

// ETF 篩選的資料來源（2026-10-15 三組篩選重新設計）。型錄 GET /etf-screener/filters、查詢 POST /etf-screener，都是 業務中台。
// 畫面與「我的篩選」的儲存跟另外兩組共用（ScreenerPageShell、useUniverseScreener），這裡只放 ETF 自己的部分。
//
// 2026-09-07 起只存在這次瀏覽的兩組本地預設（useEtfFilterPresets／useEtfColumnPresets）拿掉了：業務中台 加了 universe 之後存進帳號。
// 原本的種子變成「新增篩選」「新增欄位組合」對話框裡的範本；「費用歷史」那一組是使用者 2026-09-08 直接要的，保留成範本。

interface EtfFilterField {
  field: string
  label: string
  // date：條件面板不能設，只列下一次股利事件日（DATE_COLUMN）當欄位；成立日有「成立年數」涵蓋（業務中台 045159d），收盤價交易日、淨值日是資料日期
  // history：一串逐年的值（expenseRatioHistory、annualReturnHistory），只能當欄位、不能排序，不放進挑選面板
  kind: 'numeric' | 'categorical' | 'date' | 'history'
  // 類別欄位的選項：原本全是字串（"true"、"7"），數據中台 2026-11-03 起照型別給（布林、整數）
  values?: (string | number | boolean)[]
  unit?: string
  // 同一個量只差期間的報酬率（2026-12-09，數據中台 92cc3aa、業務中台 b40055d；使用者：「不能等到 選擇數值範圍再來選擇 觀察年份嗎?」）：
  // 只有那 10 支有。挑選器照 measureKey 合成「累積報酬率」「年化報酬率」兩列，window 是期間（網站的期別代碼是 ETF_ 加上它）
  measureKey?: string
  measureDisplayName?: string
  window?: string
  // 可以指定年份的費用率才有：有哪幾年，由新到舊（2027-01-01）
  years?: number[]
}

interface EtfFilterCategory {
  categoryKey: string
  categoryDisplayName: string
  fields: EtfFilterField[]
}

type EtfValue = string | number | boolean | null

// fundName／companyName／category 沒有值：原本 ""，業務中台第 3 批起 null
interface EtfScreenerRow {
  symbol: string
  fundName: string | null
  // 簡稱（發行投信是 issuerName）
  companyName: string | null
  issuerName: string | null
  category: string | null
  // 基金月報的月份（"2026-09"）；一次回應每列都是同一個月。集保戶數與月增率的月份是 custodyYearMonth（etfFieldMonth）
  yearMonth?: string | null
  custodyYearMonth?: string | null
  values: Record<string, EtfValue | EtfFeeYear[]>
}

interface EtfScreenerResponse {
  count: number
  page: number
  pageSize: number
  totalPages: number
  entries: EtfScreenerRow[]
}

// 類別值的中文（上游給的是代碼或布林字串）
const VALUE_LABELS: Record<string, Record<string, string>> = {
  market: { sii: '上市', otc: '上櫃' },
  isActive: { true: '主動式', false: '被動式（追蹤指數）' },
  belowStatutoryThreshold: { true: '是', false: '否' },
  exDividendMonths: Object.fromEntries(EX_DIVIDEND_MONTH_OPTIONS.map(option => [option.value, option.label])),
  nextDividendEventKind: Object.fromEntries(NEXT_DIVIDEND_KIND_OPTIONS.map(option => [option.value, option.label]))
}
const DATE_COLUMN = 'nextDividendEventDate'

// 畫面上的名稱（欄位名照上游，不改）：「主動式ETF：包含 被動式」讀不通。近 12 個月總費用率是估算（analysis-ts 803f6cd9：分母用
// 月底淨資產平均，官方用每日平均；2025 年 254 檔驗收，131 檔等於官方全年值、98 檔差 0.01、25 檔差 0.02～0.06），上游要求標「估算」
const LABEL_OVERRIDES: Record<string, string> = {
  isActive: '主動或被動',
  trailing12MonthExpenseRatioPct: '近12個月總費用率估算',
  trailing12MonthExpenseRatioMonths: '費用率涵蓋月數'
}

// 第一下由小到大：費用類，越低越是多數人要找的（同普通股的本益比）；下一次股利從近到遠
const ASCENDING_FIRST = /^((expenseRatio|managementFeeRate|custodianFeeRate|guaranteeFeeRate|otherFeeRate|commissionRate|transactionTaxRate|etfTradingFeeRate)\d*|trailing12MonthExpenseRatioPct|nextDividendEventDate)$/

// 費用率可以指定年份（2027-01-01，使用者：「ETF 費用欄位 需要有自己的選項 可以自己設定看哪一年的費用 就跟 個股有些可以選單季 TTM 一樣」）：
// 一支費用率一列，期別是「最新年度」或某一年。欄位 id 是上游欄位名接年份（managementFeeRate2024；expenseRatio2025 是 2026-09 起就有的，
// 存檔與網址照舊）。欄位合成一欄 feeHistory 送出、回來再展開（toRow）；條件送 { field, year }，排序送 sortField＋sortYear。有哪幾年看型錄的 years
const FEE_YEAR = /^(expenseRatio|managementFeeRate|custodianFeeRate|guaranteeFeeRate|otherFeeRate|commissionRate|transactionTaxRate|etfTradingFeeRate)(\d{4})$/
const feeYearOf = (field: string): { field: string, year: number } | null => {
  const [, base, year] = FEE_YEAR.exec(field) ?? []
  return base ? { field: base, year: Number(year) } : null
}
// 「費用歷史」欄位組合：一年一欄的總費用率，從台北的去年往前 25 年；型錄還沒有的年份不畫（knownField）
const LAST_FULL_YEAR = new Date(Date.now() + 8 * 3600_000).getUTCFullYear() - 1
const EXPENSE_RATIO_YEARS = Array.from({ length: 25 }, (_, index) => LAST_FULL_YEAR - index)
const TRAILING_EXPENSE = ['trailing12MonthExpenseRatioPct', 'trailing12MonthExpenseRatioMonths']

// 基金類型（2026-10-21 起用上游 fundType：投信投顧公會基金類型的第二層，analysis-ts 8dad5785）。原本是 assetClass——那是上市／上櫃的
// 掛牌分類，上市的 9 檔債券 ETF 被歸在「國外成分證券」（使用者：「請業務中台提供真正的資產類型欄位」）
const FUND_TYPES = ['股票型', '債券型', '槓桿型／反向型', '平衡型', '不動產證券化／其他']

const FILTER_TEMPLATES: UniverseTemplate[] = [
  ...FUND_TYPES.map(fundType => ({
    id: `fund-type-${fundType}`,
    name: fundType,
    category: '基金類型',
    description: `基金類型為「${fundType}」的 ETF`,
    status: 'AVAILABLE' as const,
    pendingReason: null,
    filters: [{ field: 'fundType', min: null, max: null, exclude: false, values: [fundType] }]
  })),
  { id: 'passive', name: '被動式', category: '主動或被動', description: '追蹤指數的被動式 ETF', status: 'AVAILABLE', pendingReason: null, filters: [{ field: 'isActive', min: null, max: null, exclude: false, values: ['false'] }] },
  { id: 'active', name: '主動式', category: '主動或被動', description: '由經理人選股的主動式 ETF', status: 'AVAILABLE', pendingReason: null, filters: [{ field: 'isActive', min: null, max: null, exclude: false, values: ['true'] }] }
]

// 總費用率（最近完整年度，官方值）旁邊放近 12 個月估算：今年才成立的 ETF 沒有完整年度，只有後者（使用者 2026-10-15「新增近 12 個月總費用率欄位」）。
// 收盤價排第一欄（2026-10-31，使用者：「ETF 基本欄位 設計下排序 收盤價應該要放前面的」，同普通股），淨值緊接在後，兩個並排看得出
// 折溢價（2026-10-30 數據中台補上 close，使用者「screener/etf 能補上市價嗎?」）
// 公會獨有的欄位（SITCA_ONLY_ETF_FIELDS，2026-11-23）從預設與範本濾掉，近 12 個月估算現在不在預設裡
const shown = (fields: string[]) => fields.filter(field => !SITCA_ONLY_ETF_FIELDS.has(field)).map(snapshotFieldId)
const DEFAULT_COLUMNS = shown(['close', 'nav', 'aum', 'return1y', 'expenseRatio', 'trailing12MonthExpenseRatioPct', 'market', 'fundType'])

const COLUMN_TEMPLATES: ColumnPresetTemplate[] = [
  // 說明只寫看得到的欄位（近 2 年、定期定額、近 12 個月估算先藏）
  // 年化報酬率（2026-11-23，使用者：「etf 欄位要加上不同持續時間的年化報酬率」）接在累積報酬後面；集保戶數與月增率接在受益人數後面
  { key: 'performance', name: '績效表現', description: '近 3 月到近 10 年的累積報酬率，以及近 3、5、10 年的年化報酬率', fieldKeys: shown(['return3m', 'return6m', 'returnYtd', 'return1y', 'return2y', 'return3y', 'return5y', 'return10y', 'annualizedReturn3y', 'annualizedReturn5y', 'annualizedReturn10y']) },
  { key: 'size', name: '規模與資金', description: '規模、受益人數、集保戶數與月增率、淨申購、定期定額與市占率', fieldKeys: shown(['aum', 'holders', 'custodyAccountCount', 'custodyAccountCountMonthlyChangeRate', 'netFlow', 'dcaAmount', 'dcaAccountCount', 'marketShareRate']) },
  { key: 'cost', name: '費用歷史', description: '每一個完整年度的總費用率，新的在前', fieldKeys: shown([...TRAILING_EXPENSE, ...EXPENSE_RATIO_YEARS.map(year => `expenseRatio${year}`)]) }
]

function valueLabel(field: string, value: string): string {
  return VALUE_LABELS[field]?.[value] ?? value
}

// 可以選年份的費用率，年份寫在期別，名稱裡的「（最新完整年度）」不重複寫
function displayLabel(field: EtfFilterField): string {
  return LABEL_OVERRIDES[field.field] ?? (field.years ? field.label.replace('（最新完整年度）', '') : field.label)
}

function formatValue(field: EtfFilterField | undefined, raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '－'
  if (field?.kind === 'categorical') return labelEachValue(raw, value => valueLabel(field.field, value))
  if (typeof raw !== 'number') return raw
  // 風險等級寫成 RR1～RR5（2026-11-21）
  if (field?.field === 'riskLevel') return etfRiskText(raw)
  if (field?.field === 'nextDividendCashPerShare') return perShareText(raw)
  // 淨值、收盤價是每單位的價格（兩位小數），其他「元」是金額（規模、淨申購）
  if (field?.unit === '元') return field.field === 'nav' || field.field === 'close' ? groupThousands(raw.toFixed(2)) : formatMoney(raw)
  // 百分比固定兩位（2026-11-24）：債券 ETF 的報酬率上游給四位（00679B 近1年 0.6827），同一欄有「66.75%」「75.3%」「0.6827%」對不齊；
  // ETF 頁的 etfPct 也是兩位。同貝他的前例，只改顯示，排序與篩選照原值
  if (field?.unit === '%') return minusSign(`${raw.toFixed(2)}%`)
  // 總費用率年度、費用率細項年度是年份，不分千位（原本寫「2,025 年」）；成立年數也是年，不到千
  if (field?.unit === '年') return `${raw} 年`
  return field?.unit ? `${groupThousands(raw)} ${field.unit}` : groupThousands(raw)
}

export function useEtfSource(): UniverseSource {
  const catalog = useState<EtfFilterCategory[] | null>('etf-screener-catalog', () => null)
  const catalogFailure = shallowRef<unknown>(null)
  // 記在 cookie：欄寬照欄名估，月份晚到的話欄名先短後長，整排欄位左右移（/watchlist 重新整理時）。基金月報與集保各一個月份（2026-12-14 起）
  const reportMonths = useCookie<EtfMonths | null>('etf-report-months', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })

  async function loadCatalog() {
    try {
      catalog.value = (await apiFetch<{ entries: EtfFilterCategory[] }>('/etf-screener/filters', { baseURL: BUSINESS_CACHED_BASE })).entries
      catalogFailure.value = null
    } catch (error) {
      catalogFailure.value = error
      devWarn('etf-screener', `GET ${BUSINESS_BASE}/etf-screener/filters unavailable`, error)
    }
  }
  if (import.meta.client && catalog.value === null) loadCatalog()
  watchLoadFailure('etf-screener-catalog', () => catalogFailure.value, loadCatalog, { scope: 'section' })

  const fieldsByKey = computed(() => new Map((catalog.value ?? []).flatMap(category => category.fields).filter(field => field.kind !== 'history' && !SITCA_ONLY_ETF_FIELDS.has(field.field)).map(field => [field.field, field])))

  // 已經持有（2026-10-22，見 screener-tab-model.ts 的 HELD_FIELD_ID）：登入的人才有，查詢要帶身分
  const currentUser = useCurrentUser()
  const authedFetch = useAuthedFetch()
  const { portfolios: heldPortfolios } = useHeldSymbols()

  const catalogCategories = computed(() => (catalog.value ?? []).map((category, index) => snapshotCategory(
    category.categoryKey,
    category.categoryDisplayName,
    index,
    withMeasures(category.fields
      .filter(field => (field.kind !== 'date' || field.field === DATE_COLUMN) && field.kind !== 'history' && !SITCA_ONLY_ETF_FIELDS.has(field.field)))
  )))
  const categories = computed(() => (currentUser.value ? withHeldCondition(catalogCategories.value, heldPortfolios.value, snapshotFieldId(HELD_FIELD_ID)) : catalogCategories.value))

  // 一個欄位一列；帶 measureKey 的合成一列，放在那個量第一個欄位的位置
  function withMeasures(fields: EtfFilterField[]): SnapshotMetric[] {
    const measures = new Map<string, SnapshotMetric>()
    return fields.flatMap((field) => {
      if (field.years?.length) return [{ ...snapshotMetricOf(field), periods: [{ field: field.field, period: 'ETF_LATEST' }, ...field.years.map(year => ({ field: `${field.field}${year}`, period: `ETF_Y${year}` }))] }]
      if (!field.measureKey || !field.window) return [snapshotMetricOf(field)]
      const period = { field: field.field, period: `ETF_${field.window}` }
      const measure = measures.get(field.measureKey)
      if (measure) {
        measure.periods!.push(period)
        return []
      }
      const created: SnapshotMetric = { field: field.measureKey, name: field.measureDisplayName ?? displayLabel(field), unit: field.unit, periods: [period] }
      measures.set(field.measureKey, created)
      return [created]
    })
  }

  function snapshotMetricOf(field: EtfFilterField): SnapshotMetric {
    return {
      field: field.field,
      name: displayLabel(field),
      unit: field.unit,
      kind: field.kind === 'history' ? 'numeric' : field.kind,
      // 布林選項寫成 "true"／"false"：Element Plus 的勾選框群組不收布林，範本與存檔也是字串；業務中台送上游前換回布林（2026-11-03）
      options: field.values?.map(value => ({ value: typeof value === 'boolean' ? String(value) : value, label: valueLabel(field.field, String(value)) }))
    }
  }

  function column(fieldId: string): ScreenerResultTableColumn {
    const field = snapshotField(fieldId)
    // 業務中台 不能排這一欄，只排已載入的列（同普通股）；欄名同普通股的回應
    if (field === HELD_FIELD_ID) return { field: fieldId, label: '持有帳戶', format: raw => (raw === null || raw === undefined ? '－' : String(raw)), sortable: 'client' }
    const feeYear = feeYearOf(field)
    const meta = fieldsByKey.value.get(feeYear?.field ?? field)
    const base = meta ? displayLabel(meta) : LABEL_OVERRIDES[field] ?? field
    const name = feeYear && meta ? `${base} ${feeYear.year}` : base
    const facet = etfFieldFacet(field)
    return {
      field: fieldId,
      // 費用率的年份不用「（2025）」：型錄欄名自己有括號（淨申購（申購-贖回）），開關拿掉的只有月份（periodSuffix）
      // 基金月報的欄位（規模與資金、報酬率）寫上月份，才不會跟逐日的收盤價看成同一天；集保戶數寫集保的月份。月份要等查詢回來，欄位物件早就建好了，所以用 getter
      get label() {
        const month = facet === 'size' || facet === 'returns' ? etfFieldMonth(field, reportMonths.value) : null
        return month ? `${name} ${month}` : name
      },
      format: raw => formatValue(meta, raw),
      sortable: 'server',
      ascendingFirst: ASCENDING_FIRST.test(field)
    }
  }

  // 指定年份的費用率看型錄有沒有那一年；型錄讀不到的時候不判斷
  // 公會獨有的欄位一律當成不存在，型錄還沒讀到時也一樣（不然第一次查詢會把它帶出去）
  function knownField(fieldId: string): boolean {
    const field = snapshotField(fieldId)
    if (SITCA_ONLY_ETF_FIELDS.has(field)) return false
    if (field === HELD_FIELD_ID || !catalog.value) return true
    const feeYear = feeYearOf(field)
    return feeYear ? !!fieldsByKey.value.get(feeYear.field)?.years?.includes(feeYear.year) : fieldsByKey.value.has(field)
  }

  // 排除（exclude）兩種都直接送（analysis-ts 17079ab，本機與 DEV 2026-10-15 都上線）。對 null 的處理不同，照上游：類別型排除保留 null
  // （2026-10-15 量：排除掛牌分類「槓桿型」＝322 檔＝339−17，含 40 檔沒有分類的），數字型排除 null 一律不留（不知道 null 在不在範圍外）
  function toEtfFilter({ field, ...filter }: FilterCriterion) {
    const exclude = filter.exclude ? { exclude: true } : {}
    const feeYear = feeYearOf(field)
    if (feeYear) return { ...feeYear, min: filter.min, max: filter.max, ...exclude }
    return filter.values
      ? { field, values: filter.values.map(wireValue), ...exclude }
      : { field, min: filter.min, max: filter.max, ...exclude }
  }

  function toRow(row: EtfScreenerRow): ScreenerResultRow {
    // 逐年費用率展開成每年一欄（managementFeeRate2024…）；沒有那一年的值就沒有那一格（畫面寫「－」）
    const { feeHistory, ...values } = row.values
    const years = Array.isArray(feeHistory) ? feeHistory.flatMap(({ year, ...rates }) => Object.entries(rates).map(([field, rate]) => [`${field}${year}`, rate] as const)) : []
    return {
      symbol: row.symbol,
      name: row.companyName || row.symbol,
      values: Object.fromEntries([...Object.entries(values), ...years].map(([field, value]) => [
        snapshotFieldId(field),
        // 數字照數字放（2026-11-03，原本 String() 存成字串、顯示時再 Number() 回來）；布林、陣列（業務中台改成保留陣列）寫成文字
        { value: value === null || typeof value === 'number' || typeof value === 'string' ? value : Array.isArray(value) ? (value as unknown[]).join('、') || null : String(value), knowledgeDate: '', nullReason: null }
      ]))
    }
  }

  async function run(query: UniverseQuery): Promise<UniverseResult> {
    // 型錄沒有的欄位不送：業務中台對不認得的欄位整個查詢回 400（例如存起來的欄位組合用到上游已拿掉的欄位，或新欄位還沒上到這個環境）。
    // 濾完一欄都不剩（存了空的欄位組合、或組合裡的欄位上游全拿掉了）就改用預設欄位：沒有條件又沒有欄位，業務中台回 400
    //「"filters" or "columns" must have at least one item」，一進頁面就跳錯誤（2026-10-18）
    // 指定年份的費用率合成一欄 feeHistory 送出，回來在 toRow 展開
    const known = (fields: string[]) => fields.filter(field => knownField(field))
    const columns = [...new Set(known(query.columns).map(field => (feeYearOf(field) ? 'feeHistory' : field)))]
    const body: Record<string, unknown> = {
      columns: (columns.length ? columns : known(DEFAULT_COLUMNS.map(snapshotField))).map(field => ({ field })),
      page: query.page,
      pageSize: query.pageSize
    }
    // 已經持有存在篩選組合裡是一個普通的類別條件（ETF 的組合原樣存），送出時拿出來放到 body 最上層
    const held = query.filters.find(filter => filter.field === HELD_FIELD_ID)
    const filters = query.filters.filter(filter => filter !== held)
    if (filters.length) body.filters = filters.map(toEtfFilter)
    if (held?.values?.length) body[held.exclude ? 'excludeHeldPortfolioIds' : 'heldPortfolioIds'] = held.values.map(String)
    if (query.symbols) body.symbols = query.symbols
    // 預設順序是規模由大到小（2026-10-31，使用者：「ETF 篩選 希望預設排序按照規模」）：沒選排序就照規模排，表頭不標箭頭。業務中台只排
    // 請求裡有的欄位（sortField 不在 columns 回 400），這一組的欄位沒有規模時多帶這一欄，畫面上不會多出來
    // 上游拿掉的欄位照預設的規模排。指定年份的費用率：sortField 是欄位、sortYear 是年份
    const wanted = query.sort && knownField(query.sort.field) ? query.sort : { field: 'aum', order: 'desc' }
    const sortFee = feeYearOf(wanted.field)
    const sort = { ...wanted, field: sortFee?.field ?? wanted.field }
    const sentColumns = body.columns as { field: string }[]
    if (!sentColumns.some(column => column.field === sort.field) && sort.field !== 'symbol') sentColumns.push({ field: sort.field })
    body.sortField = sort.field
    if (sortFee) body.sortYear = sortFee.year
    body.order = sort.order
    const response = await (currentUser.value ? authedFetch : apiFetch)<EtfScreenerResponse>('/etf-screener', { method: 'POST', body })
    // 有列才換：照這次回應的月份，不留上一次的（集保的月份上游還沒給時是 null，欄名改寫 yearMonth）
    const first = response.entries[0]
    if (first) reportMonths.value = { yearMonth: first.yearMonth ?? null, custodyYearMonth: first.custodyYearMonth ?? null }
    return { rows: response.entries.map(toRow), total: response.count, totalPages: response.totalPages }
  }

  return {
    universe: 'etf',
    allName: '全部 ETF',
    categories,
    ready: computed(() => catalog.value !== null || catalogFailure.value !== null),
    defaultColumns: DEFAULT_COLUMNS,
    // 掛牌分類 2026-10-21 從 assetClass 改名 listingCategory（值一樣），上游 2026-11-04 拿掉舊名、送舊名回 400。2026-10-21 以前的「資產類型」
    // 範本存下來的篩選、欄位組合與書籤還寫 assetClass。ponytail: 帳號裡的存檔不改寫，下次儲存才換；網址永遠可能是舊的，這一行留著
    renamedFields: { assetClass: 'listingCategory' },
    filterTemplates: FILTER_TEMPLATES,
    columnTemplates: COLUMN_TEMPLATES,
    column,
    knownField,
    run,
    rowLink: etfPath,
    cellLink: (symbol: string, fieldId: string) => {
      const field = snapshotField(fieldId)
      const facet = etfFieldFacet(field)
      // 集保戶數在規模那一頁是自己一段，在 35 個月的表格下面，直接跳過去（2026-12-14）
      return facet ? `${etfFacetPath(symbol, facet)}${isEtfCustodyField(field) ? '#etf-custody' : ''}` : null
    },
    sortMode: 'server',
    // 「顯示期別」關掉時拿掉的是下面 label 寫上的月份（比照普通股，2026-12-22）；費用率的年份是欄位本身的意思，不在裡面
    periodSuffix: / \d{4}-\d\d$/
  }
}
