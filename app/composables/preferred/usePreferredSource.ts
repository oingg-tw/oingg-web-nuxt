import type { FilterCriterion, ScreenerResultRow } from '~/composables/screener/useFilterSearch'
import type { ColumnPresetTemplate } from '~/composables/screener/useScreenerColumnPresets'
import type { UniverseQuery, UniverseResult, UniverseSource, UniverseTemplate } from '~/composables/screener/useUniverseScreener'
import type { ScreenerResultTableColumn } from '~/components/shared/SharedMetricTable.vue'
import type { IssuerCreditRating } from '#shared/types/screener-detail'

// 特別股篩選的資料來源（2026-10-15 三組篩選重新設計）。全部只有 28 檔（GET /stocks/preferred-stocks），一次讀進來、在瀏覽器裡篩與排，
// 所以結果表是 client 排序、沒有下一頁。畫面與「我的篩選」的儲存跟另外兩組共用（ScreenerPageShell、useUniverseScreener）。
//
// 欄位 id 用上游的欄位名（nominalDividendRatePct、cumulativeDividend…），存進帳號的條件與欄位組合也是這些名字，不用畫面另取的。
// 原本的三個固定分頁（全部／非累積型／累積型）變成「股息累積性」這個類別型條件；三組欄位預設變成「新增欄位組合」的範本。
// 每股淨值那些償債欄位（利息保障倍數、負債比…）上游一直是 null，不放。

// 陣列是除權息月份（[6, 7]，analysis-ts 617ba6bb）、沒配的年份，與 withDerivedFields 拿掉之前的評等
type PreferredValue = string | number | boolean | null | number[] | IssuerCreditRating[]

interface PreferredStockEntry {
  symbol: string
  // 特別股簡稱（例「富邦特」）
  companyName: string
  tradeDate: string | null
  [field: string]: PreferredValue
}

const yesNo = (yes: string, no: string) => [{ value: 'true', label: yes }, { value: 'false', label: no }]

const CATEGORIES = [
  snapshotCategory('yield', '股息與殖利率', 0, [
    { field: 'nominalDividendRatePct', name: '票面利率', unit: '%' },
    { field: 'currentYieldPct', name: '殖利率', unit: '%' },
    { field: 'ytwPct', name: '最差殖利率 YTW', unit: '%' },
    // 還沒到的月份看去年同月（同普通股、ETF 的上游定義，跟除權息月覽一致）
    { field: 'exDividendMonths', name: '除權息月份', kind: 'categorical', options: EX_DIVIDEND_MONTH_OPTIONS },
    // 下一次股利（2026-12-15，數據中台；名稱同普通股、ETF 的型錄）：三支第一版都只當欄位（isColumnOnly）
    { field: 'nextDividendEventDate', name: '下一次股利事件日', kind: 'date' },
    { field: 'nextDividendEventKind', name: '下一次股利事件', kind: 'categorical', options: NEXT_DIVIDEND_KIND_OPTIONS },
    { field: 'nextDividendCashPerShare', name: '下一次股利每股現金', unit: '元' },
    // 不配息是特別股的主要風險（2026-10-31，使用者選了不算期望值、只陳述事實）：配息年數（4/6（2020 起））只當欄位，篩停發用「曾經停發」。
    // 兩欄都是 withDerivedFields 從數據中台的 cashDividend* 組出來的
    { field: 'cashDividendYears', name: '配息年數', columnOnly: true, description: '完整年度裡有配現金股息的年數 ÷ 觀察的年數（配息紀錄 2020 年起才完整）' },
    { field: 'cashDividendSkipped', name: '曾經停發', kind: 'categorical', options: yesNo('曾經停發', '每年都有配') }
  ]),
  snapshotCategory('price', '價格', 1, [
    { field: 'close', name: '收盤價', unit: '元' },
    // 收盤價漲跌幅（2026-11-22，使用者 11-20「篩選欄位要多一個收盤價漲跌幅」）：對交易所的參考價算，除息、除權那天不算成下跌；跟 close 同一天
    { field: 'priceChangeRate', name: '收盤價漲跌幅', unit: '%' },
    // 漲跌金額（同日，觀察清單的「漲跌」也讀它）：收盤減參考價
    { field: 'priceChange', name: '收盤價漲跌', unit: '元' },
    { field: 'issuePrice', name: '發行價', unit: '元' },
    { field: 'premiumRatePct', name: '溢價率', unit: '%' }
  ]),
  snapshotCategory('terms', '股東權利與條款', 2, [
    { field: 'cumulativeDividend', name: '股息累積性', kind: 'categorical', options: yesNo('累積型', '非累積型') },
    { field: 'participatingExcessDividend', name: '股息參與權', kind: 'categorical', options: yesNo('參加型', '非參加型') },
    { field: 'liquidationPreference', name: '清算優先權', kind: 'categorical', options: yesNo('具優先權', '無優先權') },
    { field: 'votingRights', name: '表決權', kind: 'categorical', options: yesNo('有表決權', '無表決權') },
    { field: 'convertible', name: '可轉換普通股', kind: 'categorical', options: yesNo('可轉換', '不可轉換') },
    { field: 'redeemable', name: '公司可收回', kind: 'categorical', options: yesNo('可收回', '不可收回') },
    // 發行日（2026-10-31，使用者：「screener/preferred 能加上發行日不?」「就是欄位裡面找不到我再問的」）：YYYY-MM-DD 原樣顯示、照字串排序
    //（compareFieldValues）。shortcut: 只能當欄位（columnOnly），matches 只會比數字與類別、範圍編輯器沒有日期；要當條件時兩邊一起補
    { field: 'issueDate', name: '發行日', columnOnly: true },
    // 發行公司的信用評等（2026-10-31，使用者「screener/preferred 能加上發行公司的信用評等嗎」）：尺度混在一起（twAA、BBB、A+(twn)），
    // 排序與數字條件沒有意義，所以只當欄位；條件只有有沒有評等。不是這檔特別股本身的評等
    { field: 'issuerCreditRatingText', name: '發行公司信用評等', columnOnly: true, description: '發行公司申報的各家機構最新長期評等原文，不是這檔特別股本身的評等' },
    { field: 'hasIssuerCreditRating', name: '有發行公司信用評等', kind: 'categorical', options: yesNo('有評等', '沒有評等') },
    // 市場讀 market（sii／otc，2026-11-16 詞彙檢核 X15）：marketType（中文上市／上櫃）是退役的舊名，讀者先換、上游再停
    { field: 'market', name: '市場', kind: 'categorical', options: [{ value: 'sii', label: '上市' }, { value: 'otc', label: '上櫃' }] }
  ])
]

const METRICS = new Map(CATEGORIES.flatMap(category => category.metrics).map(metric => [metric.key, metric]))

// 型錄外、只當欄位顯示的（日期這一版的條件面板還不能設）

// 第一下由小到大：溢價率越低、離被收回的虧損越遠（舊表格的「負凸性」提示說的就是這件事）；下一次股利從近到遠
const ASCENDING_FIRST = new Set(['premiumRatePct', 'nextDividendEventDate'])

const FILTER_TEMPLATES: UniverseTemplate[] = [
  { id: 'cumulative', name: '累積型', category: '股息', description: '當期未發的股息會累積，之後補發', status: 'AVAILABLE', pendingReason: null, filters: [{ field: 'cumulativeDividend', min: null, max: null, exclude: false, values: ['true'] }] },
  { id: 'non-cumulative', name: '非累積型', category: '股息', description: '當期未發的股息不補發，虧損年度停發要留意', status: 'AVAILABLE', pendingReason: null, filters: [{ field: 'cumulativeDividend', min: null, max: null, exclude: false, values: ['false'] }] },
  { id: 'participating', name: '參加型', category: '股息', description: '除了約定股息，還能參加普通股的盈餘分配', status: 'AVAILABLE', pendingReason: null, filters: [{ field: 'participatingExcessDividend', min: null, max: null, exclude: false, values: ['true'] }] },
  { id: 'convertible', name: '可轉換', category: '條款', description: '可以轉換成普通股', status: 'AVAILABLE', pendingReason: null, filters: [{ field: 'convertible', min: null, max: null, exclude: false, values: ['true'] }] },
  { id: 'redeemable', name: '公司可收回', category: '條款', description: '發行公司可以依條款收回', status: 'AVAILABLE', pendingReason: null, filters: [{ field: 'redeemable', min: null, max: null, exclude: false, values: ['true'] }] }
]

const DEFAULT_COLUMNS = ['close', 'nominalDividendRatePct', 'currentYieldPct', 'ytwPct', 'cumulativeDividend', 'premiumRatePct'].map(snapshotFieldId)

const COLUMN_TEMPLATES: ColumnPresetTemplate[] = [
  { key: 'valuation', name: '估值與報酬', description: '發行價、收盤價、票面利率、殖利率、最差殖利率', fieldKeys: ['issuePrice', 'close', 'nominalDividendRatePct', 'currentYieldPct', 'ytwPct'].map(snapshotFieldId) },
  { key: 'rights', name: '股東權利', description: '股息累積性、參與權、清算優先權、表決權、可轉換', fieldKeys: ['cumulativeDividend', 'participatingExcessDividend', 'liquidationPreference', 'votingRights', 'convertible'].map(snapshotFieldId) },
  { key: 'call-risk', name: '收回資訊', description: '發行日、公司可收回、溢價率', fieldKeys: ['issueDate', 'redeemable', 'premiumRatePct'].map(snapshotFieldId) }
]

function formatValue(field: string, raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '－'
  const metric = METRICS.get(field)
  if (metric?.kind === 'categorical') return labelEachValue(raw, value => findScreenerOption(metric.options, value)?.label)
  if (!metric || typeof raw !== 'number') return String(raw)
  if (field === 'nextDividendCashPerShare') return perShareText(raw)
  return metric.unit === '%' ? minusSign(`${raw.toFixed(2)}%`) : groupThousands(raw.toFixed(2))
}

function matches(entry: PreferredStockEntry, filter: FilterCriterion): boolean {
  const raw = entry[filter.field]
  if (filter.values) {
    // 陣列（除權息月份）任一個在選的項目裡就算有；排除＝一個都沒有，沒有除權息的也留下（同上游普通股、ETF 的語意）。
    // 選項照資料的型別（月份是整數），只有布林在勾選框裡是 "true"／"false"
    const hit = [raw].flat().some(value => value !== null && value !== undefined && filter.values!.some(selected => selected === (typeof value === 'boolean' ? String(value) : value)))
    return filter.exclude ? !hit : hit
  }
  if (typeof raw !== 'number') return false
  const inRange = (filter.min === null || raw >= filter.min) && (filter.max === null || raw <= filter.max)
  return filter.exclude ? !inRange : inRange
}

// 從上游欄位組出來的幾欄（見 CATEGORIES）：配息年數、曾經停發（還沒有完整年度的是 null：不知道，不是沒停發），發行公司信用評等與有沒有評等。
// 評等陣列本身不留在列上（toRow 會把陣列接成字串）
function withDerivedFields(entry: PreferredStockEntry): PreferredStockEntry {
  const { issuerCreditRatings, ...rest } = entry
  const ratings = (Array.isArray(issuerCreditRatings) ? issuerCreditRatings : []) as unknown as IssuerCreditRating[]
  const observed = entry.cashDividendObservedYears
  const missed = entry.cashDividendMissedYears
  const hasYears = typeof observed === 'number' && observed > 0
  return {
    ...rest,
    cashDividendYears: hasYears ? `${entry.cashDividendPaidYears}/${observed}（${entry.cashDividendObservedFromYear} 起）` : null,
    cashDividendSkipped: hasYears ? Array.isArray(missed) && missed.length > 0 : null,
    issuerCreditRatingText: issuerRatingsText(ratings),
    hasIssuerCreditRating: ratings.length > 0
  }
}

function toRow(entry: PreferredStockEntry): ScreenerResultRow {
  return {
    symbol: entry.symbol,
    name: entry.companyName,
    // 陣列寫成跟 ETF、普通股上游一樣的「6、7」，空的是 null
    values: Object.fromEntries(Object.entries(entry).map(([field, value]) => [
      snapshotFieldId(field),
      // 數字照數字放（2026-11-03，原本 String() 存成字串、顯示時再 Number() 回來）
      { value: Array.isArray(value) ? value.join('、') || null : value === null || typeof value === 'number' || typeof value === 'string' ? value : String(value), knowledgeDate: '', nullReason: null }
    ]))
  }
}

export function usePreferredSource(): UniverseSource & { dataDate: Readonly<Ref<string | null>> } {
  const entries = useState<PreferredStockEntry[] | null>('preferred-stock-entries', () => null)
  let inFlight: Promise<PreferredStockEntry[]> | null = null

  // 讀不到就往上丟，交給 useUniverseScreener 的全站讀取失敗彈窗；重試會再走到這裡
  function loadEntries(): Promise<PreferredStockEntry[]> {
    if (entries.value) return Promise.resolve(entries.value)
    inFlight ??= apiFetch<{ entries: PreferredStockEntry[] }>('/stocks/preferred-stocks', { baseURL: BUSINESS_CACHED_BASE })
      .then(response => (entries.value = response.entries.map(withDerivedFields)))
      .finally(() => { inFlight = null })
    return inFlight
  }
  // 一進來就先抓清單（2026-10-16）：第一次搜尋要等登入狀態確定（hydration 之後）才會來問，那時多半已經到了。失敗在這裡吞掉，
  // 搜尋時會再試一次，讀取失敗照舊由搜尋那條路報給彈窗
  if (import.meta.client) loadEntries().catch(() => {})

  // 已經持有（2026-10-22，見 screener-tab-model.ts 的 HELD_FIELD_ID）：清單是公開快取、不能混個人資料，所以在這裡用各帳戶持有的代號篩、算欄位
  const currentUser = useCurrentUser()
  const held = useHeldSymbols()
  const categories = computed(() => (currentUser.value ? withHeldCondition(CATEGORIES, held.portfolios.value, snapshotFieldId(HELD_FIELD_ID)) : CATEGORIES))

  function column(fieldId: string): ScreenerResultTableColumn {
    const field = snapshotField(fieldId)
    if (field === HELD_FIELD_ID) return { field: fieldId, label: '持有帳戶', format: raw => (raw === null || raw === undefined ? '－' : String(raw)), sortable: 'client' }
    return {
      field: fieldId,
      label: METRICS.get(field)?.name ?? field,
      format: raw => formatValue(field, raw),
      sortable: 'client',
      ascendingFirst: ASCENDING_FIRST.has(field),
      wide: field === 'issuerCreditRatingText'
    }
  }

  function knownField(fieldId: string): boolean {
    const field = snapshotField(fieldId)
    return field === HELD_FIELD_ID || METRICS.has(field)
  }

  async function run(query: UniverseQuery): Promise<UniverseResult> {
    const heldFilter = query.filters.find(filter => filter.field === HELD_FIELD_ID)
    const wantsHeld = !!heldFilter || query.columns.includes(HELD_FIELD_ID)
    const [list, portfolios] = await Promise.all([loadEntries(), wantsHeld ? (held.portfolios.value ?? held.load()) : null])
    const holders = (symbol: string) => (portfolios ?? []).filter(portfolio => portfolio.symbols.includes(symbol))
    // 包含＝選的帳戶裡任一個有；排除＝選的帳戶都沒有（同 業務中台 對普通股、ETF 的定義）
    const heldMatch = (symbol: string) => {
      const hit = holders(symbol).some(portfolio => heldFilter!.values!.map(String).includes(portfolio.portfolioId))
      return heldFilter!.exclude ? !hit : hit
    }
    const rows = list.filter(entry => (!query.symbols || query.symbols.includes(entry.symbol)) && query.filters.every(filter => (filter === heldFilter ? heldMatch(entry.symbol) : matches(entry, filter))))
    return {
      rows: rows.map((entry) => {
        const row = toRow(entry)
        if (wantsHeld) row.values[snapshotFieldId(HELD_FIELD_ID)] = { value: holders(entry.symbol).map(portfolio => portfolio.name).join('、') || null, knowledgeDate: '', nullReason: null }
        return row
      }),
      total: rows.length,
      totalPages: 1
    }
  }

  // 每一檔的股價、殖利率都是同一個交易日的快照，取最新的那天就夠
  const dataDate = computed(() => (entries.value ?? []).reduce<string | null>((latest, entry) => (entry.tradeDate && (!latest || entry.tradeDate > latest) ? entry.tradeDate : latest), null))

  return {
    universe: 'preferred',
    allName: '全部特別股',
    categories,
    // 表頭不需要等任何資料（欄名寫在 METRICS；2026-10-16 拿掉表頭說明之前要等欄位公式），所以一進來就能建表頭
    ready: computed(() => true),
    defaultColumns: DEFAULT_COLUMNS,
    // 2026-11-16 以前存的條件、欄位組合與書籤寫 marketType，值是中文；讀進來換成 market 與 sii／otc。收盤價同一天從 latestClosePrice
    // 改叫 close（詞彙檢核 X2）。shortcut: 帳號裡的存檔不改寫，下次儲存才換；網址永遠可能是舊的，這幾行留著（同 ETF 的 assetClass）
    renamedFields: { marketType: 'market', latestClosePrice: 'close' },
    renamedValues: { market: { 上市: 'sii', 上櫃: 'otc' } },
    filterTemplates: FILTER_TEMPLATES,
    columnTemplates: COLUMN_TEMPLATES,
    column,
    knownField,
    run,
    rowLink: preferredStockPath,
    cellLink: (symbol: string, fieldId: string) => preferredFieldPath(symbol, snapshotField(fieldId)),
    sortMode: 'client',
    dataDate
  }
}
