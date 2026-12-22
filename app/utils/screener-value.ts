// /screener/values 與 /screener 回傳的儲存格（字串）怎麼顯示。篩選器結果表與觀察清單的自訂欄位共用
// （2026-10-06 從 SharedMetricTable 搬出來；原本的理由註解留在那邊的呼叫處）。
// unit 來自 GET /metrics 型錄（locateFieldInSchema），只有百分比會加 %。
// 型錄的百分比單位是 '%'，不是早期的 'percent'（2026-10-06 實測 roe／grossMargin／dividendYield 全是 '%'）。
// 這裡原本比的是 'percent'，於是篩選器結果表的百分比欄位不知從哪天起就沒有 % 了；
// 其他地方早就是比 '%'。
// 個股殖利率 0 ＝ 最近一年度沒有配發現金股利（交易所的殖利率是最近一年度現金股利÷收盤價）。待辦清單
// 2026-10-01：「殖利率 0%」改寫成「不配息」。**只在個股層級**——類股中位數是 0 不等於整個類股不配息。
export const NO_DIVIDEND_TEXT = '不配息'

// 多值的類別欄位（除權息月份，上游寫成「1、7、11」，2026-10-22）逐項換成選項的名稱：「1 月、7 月、11 月」。三組篩選共用
export const labelEachValue = (raw: string | number, labelOf: (value: string) => string | undefined) => String(raw).split('、').map(value => labelOf(value) ?? value).join('、')

// 一格數字的資料時間（2026-10-23，使用者：「顯示資料時間 那邊 近四季的資料可以一律用 26Q1 26Q2這種表示方式嗎? 這才是用戶真正關心的」）：
// 有財報期別就寫期別——單季、累計、近四季是最後那一季（"2026Q2" 寫成 26Q2，同「最新財報季別」的選項），年度是年份（"2025"），月頻是
// 月份（"2026-09"）；逐日、窗口型與即時的沒有期別（null），照舊寫那一天。期別是每格帶的 fiscalYear／fiscalQuarter／yearMonth
// （2026-11-04 數據中台把 fiscalPeriod 字串拆成數字），不從 knowledgeDate 推（每季更新的年度指標，2026Q2 公布時的值是 2025 年度的）
export const cellPeriodText = (cell: { knowledgeDate: string | null; fiscalYear?: number | null; fiscalQuarter?: number | null; yearMonth?: string | null }) =>
  cell.fiscalYear != null && cell.fiscalQuarter != null
    ? `${String(cell.fiscalYear).slice(-2)}Q${cell.fiscalQuarter}`
    : cell.yearMonth ?? (cell.fiscalYear != null ? String(cell.fiscalYear) : cell.knowledgeDate)

// 除權息月份的選項（特別股自己列；值是整數，同普通股、ETF 型錄給的選項，名稱同樣是「1 月」）
export const EX_DIVIDEND_MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: `${index + 1} 月` }))

// 下一次股利是哪一種（2026-12-15，名稱照詞彙表）：普通股的型錄自己帶名稱；ETF 的型錄只有代碼，特別股的型錄是網站寫的，兩邊讀這一份
export const NEXT_DIVIDEND_KIND_OPTIONS = [
  { value: 'exDividend', label: '除息' },
  { value: 'exRights', label: '除權' },
  { value: 'exRightsDividend', label: '除權息' },
  { value: 'cashPayment', label: '現金股利發放' },
  { value: 'stockDistribution', label: '股票股利發放' }
]

// 類別選項（2026-10-23，analysis-ts 54e0699e）：最新財報季別的選項是相對值——value 是 latest、latest-1…latest-7、older，label 照樣
// 「26Q3」，fiscalYear＋fiscalQuarter 是實際季別（older 是 null）。格子的值 2026-11-04 起也是相對值；存檔與網址裡 10-23 以前的實際季別
// （"2026Q2"）靠這兩欄對回選項、換成相對值（不換的話業務中台回 400，見 useScreenerTabs 的 buildSlots）
export type ScreenerOption = { value: string | number; label: string; fiscalYear?: number | null; fiscalQuarter?: number | null }

// 類別條件送給業務中台時照型別送（2026-11-03 格式統一）：只有布林在畫面裡是 "true"／"false"（Element Plus 的勾選框群組不收布林），
// 送出前換回布林。其他值本來就是選項的型別（月份是整數，類股、季別代碼是字串）：網址與存檔讀回的字串先經 findScreenerOption 換成選項的值
export const wireValue = (value: string | number): string | number | boolean => (value === 'true' ? true : value === 'false' ? false : value)
export const wireFilters = <T extends { field: string; values?: (string | number)[] }>(filters: T[]) =>
  filters.map(filter => (filter.values ? { ...filter, values: filter.values.map(wireValue) } : filter))
export const findScreenerOption = (options: readonly ScreenerOption[] | null | undefined, raw: string | number): ScreenerOption | null =>
  options?.find(option => String(option.value) === String(raw) || (option.fiscalQuarter != null && `${option.fiscalYear}Q${option.fiscalQuarter}` === String(raw))) ?? null

// options：類別型欄位（型錄的 kind categorical，例如河道位置）的選項，選項的 value 是數字，用字串比對後顯示中文（破底…破頂）；
// 對不到的照原值（2026-10-21）。值：數值欄位是 JSON 數字，文字欄位是字串，照原樣顯示
export function formatScreenerValue(raw: string | number | null | undefined, unit: string | null | undefined, field?: string, options?: readonly ScreenerOption[] | null): string {
  if (raw === null || raw === undefined) return '－'
  if (options?.length) return labelEachValue(raw, value => findScreenerOption(options, value)?.label)
  if (typeof raw !== 'number') return raw
  if (field === 'dividendYield.EOD' && raw === 0) return NO_DIVIDEND_TEXT
  // 同股東月曆：最多 4 位小數（2330 申報的是 7.00000137），0 是「－」（除權、發股票的那一次沒有現金）
  if (field?.startsWith('nextDividendCashPerShare.')) return perShareText(raw)
  if (unit === '%') return minusSign(`${raw}%`)
  // 貝他固定兩位小數（2026-11-16，使用者：「這個屬於前端顯示web 所以不是交給數據中台」）：富邦（MoneyDJ）、玩股網、Yahoo Finance 都寫
  // 1.14、0.99 這樣。數據中台給四位、尾巴的 0 會省掉（0.084），欄位對不齊、看起來比估計得出的還精確。只改顯示，排序與篩選照原值
  if (field?.startsWith('beta.')) return minusSign(raw.toFixed(2))
  // 千元先換成元再進位到萬／億／兆（2026-12-13：國泰金的資產總額 14,906,745,192 千元寫成「149.1億」，實際是 14.91兆）
  // 元最多四位小數（2026-12-16）：每股股利是公司公告的原始小數位，2330 是 7.00000137
  const value = unit === '千元' ? Math.round(raw * 1000) : unit === '元' ? Number(raw.toFixed(4)) : raw
  if (Math.abs(value) >= 1e6) return formatSignificantDigits(value, 4)
  return groupThousands(value)
}

// 金額總數的條件用億填（設計待選的甲，2026-12-14 使用者「都按照建議實作」）：市值這類 11 位數的原值，手機上設定範圍的框只看得到「100000000(」，膠囊寫「≥ 10000000000」
// 看不出是 100 億。網址、存檔與上游照原值（元、千元），只有畫面換算；常用範圍本來就寫「100 億元以上」。
// 型錄沒標哪些是總額（元也用在每股數字、ETF 的淨值與員工薪資的平均數、中位數）：千元的都是總額，元的列在這裡（普通股四支、ETF 四支）。
// shortcut: 元的總額是網站列的，型錄有標記時改讀型錄
const YUAN_TOTALS = new Set(['marketCap', 'liveMarketCap', 'ncav', 'nonManagerialEmployeeSalaryTotal', 'aum', 'netFlow', 'dcaAmount', 'statutoryAumThreshold'])
export const AMOUNT_INPUT_UNIT = '億'
export const amountInputScale = (fieldId: string | null | undefined, unit: string | null | undefined): number | null =>
  unit === '千元' ? 1e5 : unit === '元' && YUAN_TOTALS.has(fieldId?.split('.')[0] ?? '') ? 1e8 : null

// 只能當欄位、不能當條件：特別股的發行日（columnOnly）與型錄的日期型欄位（kind: 'date'，2026-12-09 數據中台的下一次股利日期；
// 使用者定第一版只排序和顯示）。日期原樣顯示 YYYY-MM-DD、照字串排（compareFieldValues），第一下從近到遠（SharedMetricTable 的 sortOrdersFor）。
// 下一次股利的另外兩支（種類、每股現金）第一版也只當欄位（數據中台 12-09 照使用者的「第一版只能排序和顯示」三支一起讀；要開放哪一支，它先問使用者再通知）。
// shortcut: 範圍編輯器沒有日期，要當條件時跟 ScreenerRangeEditor 一起補
const COLUMN_ONLY_METRICS = new Set(['nextDividendEventDate', 'nextDividendEventKind', 'nextDividendCashPerShare'])
export const isColumnOnly = (metric: { key?: string, columnOnly?: boolean, kind?: string } | null | undefined): boolean =>
  !!metric?.columnOnly || metric?.kind === 'date' || COLUMN_ONLY_METRICS.has(metric?.key ?? '')

// 兩個欄位值的升冪比較：數字比數字，文字（例如日期）照字串比。null 由呼叫端決定放哪裡。
// 觀察清單的表格（el-table 的 sort-method）與手機卡片的排序選單共用（2026-10-08）。
// 選項帶財報年季的（最新財報季別）照時間比，「更早」最小：值是 latest、latest-1…，照字串比的話最新的 latest 最小（2026-11-14，使用者：
//「最新財報季別 由小到大排序 為什麼是 26Q3 在上面?」）
export function compareFieldValues(x: string | number, y: string | number, options?: readonly ScreenerOption[] | null): number {
  if (options?.some(option => option.fiscalYear != null)) {
    const rank = (value: string | number) => {
      const option = findScreenerOption(options, value)
      return option ? (option.fiscalYear ?? 0) * 10 + (option.fiscalQuarter ?? 0) : null
    }
    const [rx, ry] = [rank(x), rank(y)]
    if (rx !== null && ry !== null) return rx - ry
  }
  return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
}

// 一個欄位在全部上市櫃公司的分布（GET /screener/distribution 的 quantiles）：只說位置，不說高低好壞。缺哪一個就少寫那一段；都沒有回 null。
// text：數字的寫法（單位由呼叫端接）
export function conditionSpreadText(spread: { p20: number | null, p50?: number | null, p80: number | null }, text: (value: number) => string): string | null {
  const parts = [
    spread.p20 === null ? null : `最低的兩成在 ${text(spread.p20)}以下`,
    spread.p50 == null ? null : `中位數 ${text(spread.p50)}`,
    spread.p80 === null ? null : `最高的兩成在 ${text(spread.p80)}以上`
  ].filter(part => part !== null)
  return parts.length ? `全部上市櫃公司：${parts.join('，')}。` : null
}
