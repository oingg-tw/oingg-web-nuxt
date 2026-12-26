<script setup lang="ts">
import type { FormInstance, FormRules } from 'element-plus'
import { Delete, Download, Plus, Upload } from '@element-plus/icons-vue'
import type { StockSuggestion } from '~/composables/stock/useStockSearch'
import type { OpeningPosition, Transaction } from '~/composables/holdings/holdings-model'
import type { ImportedTrade } from '~/utils/broker-trade-csv'
import type { HoldingsSymbolColumn } from '~/components/holdings/HoldingsSymbolTable.vue'
import type { HoldingRowFigures } from '~/utils/holdings-summary'
import type { SheetCopyValue } from '~/utils/sheet-grid'
import type { WatchlistKind, WatchlistRow } from '~/composables/watchlist/useWatchlistStocks'

// 持股管理（2026-10-05）。**持股是交易紀錄的唯讀投影**（業務中台 4467c44，使用者決定）：這一頁能做的
// 寫入只有「記一筆交易」「改／刪一筆交易」「刪除一檔（＝它的所有交易）」，股數與成本（先進先出）由
// 業務中台 重算。很久以前買、記不得日期的部位，日期照預設的最近一個交易日、股數與平均成本照券商現在的庫存記一筆（2026-11-10
// 使用者選的，不寫提示）：配股與分割會自動入帳，日期填得早，那天之後的會再算一次。
//
// 總市值、損益、預估股利在 app/utils/holdings-summary.ts 算——持股是個資，不送去任何新的伺服器路由。
//
// 刻意沒有的東西（投信投顧法、釋字 634）：買賣點、目標價、停損、健康燈號、開發者預設門檻的提醒；記一筆交易成功也只給中性提示。
// 「今日漲跌」原本也列在這裡（2026-10-05 我依反遊戲化的設計原則拿掉），2026-10-15 使用者要求加上（「holdings 要加上今日漲跌幅」）：
// 總覽一格、明細一欄，口徑跟觀察清單的「漲跌」相同。
//
// 之後的「稅後現金流試算」要注意：ETF 的配息組成（export.fundclear_etf_dividend 的 composition_*）
// 是發行人公告前的「預估」值，每列都帶 distribution_warning（sitca-ts 經 analysis-ts 轉告
// 2026-09-22）。拆解畫面必須標示為預估——收益平準金佔比正是投資人判斷「是不是配到自己本金」的數字。
//
// Personal/settings page: nothing here is content for a crawler — out of the index, and out of the
// sitemap via nuxt.config's own sitemap.exclude.
useSeoMeta({ title: '持股管理', robots: 'noindex, nofollow' })

const currentUser = useCurrentUser()
const authResolved = useAuthResolved()
const {
  holdings, pending, loadFailed, market, quotesFailed, etfWindow, transactions, marketYield,
  load, ensureLoaded, clear, loadTransactions, saveTransaction, removeHolding, removeTransaction, importTrades, clearAll
} = useHoldings()
const importVisible = ref(false)
// 讀不到時交給全站的讀取失敗彈窗（AppLoadFailureDialog，2026-10-08），畫面上不再各自出訊息
watchLoadFailure('holdings', () => loadFailed.value, load)
// 報價跟著 GET /holdings 回來（業務中台 136e5d6）：收盤價整批讀不到時重讀持股
watchLoadFailure('holdings-quotes', () => quotesFailed.value, load, { scope: 'section' })
usePostLoginLoader().registerPending(pending)

// ---- 交易紀錄（一次看一檔） ----

// 展開了交易紀錄的代號（可以同時展開好幾檔）。桌機用 el-table 的展開列、手機就在卡片裡。
const expanded = ref<string[]>([])

// 依使用者身分而不是只看 currentUser：登出要清空，換一個人登入要重新載入。
// 誰＋哪個帳戶（2026-10-19）：換帳戶就跟換人一樣重新載入
const { holdingsScope } = useHoldingsPortfolios()
// 開休市日（2026-11-28）：只給記一筆交易的預設日期用（holdingsLatestTradingDay）。登入後在瀏覽器讀一次、不擋畫面；讀不到就照平日交易、週末休市
const { data: marketCalendar, execute: loadMarketCalendar } = useLazyFetch<{ entries: { date: string; isTradingDay: boolean }[] }>(`${BUSINESS_CACHED_BASE}/market/calendar`, { server: false, immediate: false })
watch([authResolved, holdingsScope], ([resolved, uid]) => {
  if (!resolved) return
  expanded.value = []
  if (uid) ensureLoaded()
  else clear()
  if (uid && !marketCalendar.value) loadMarketCalendar()
}, { immediate: true })

const { keyword, fetchSuggestions, isCompanyEntry, routeFor } = useStockSearch()
// el-autocomplete 在沒有反白項目時把 aria-activedescendant 指到不存在的 "…-item--1"（axe critical），同頁首搜尋的處理
const symbolInputRef = ref<{ $el?: Node } | null>(null)
useAutocompleteActiveDescendantFix(symbolInputRef)
const companyByCode = useCompanyLookup(() => holdings.value.map(holding => holding.symbol))

function symbolLabel(symbol: string): string {
  const entry = companyByCode.value.get(symbol)
  return entry ? `${entry.name} ${symbol}` : symbol
}

// 骨架畫幾列＝上次看到的檔數（useLayoutHint，2026-10-20）：資料到了，表格下面的東西才不會被推動或拉上來
const holdingsCountHint = useLayoutHint('holdings-rows', 5)
watch(() => holdings.value.length, (count) => {
  if (count) holdingsCountHint.value = count
})

const baseRows = computed(() => holdings.value.map((holding) => {
  const quote = market.value[holding.symbol]
  const entry = companyByCode.value.get(holding.symbol)
  const input = { quantity: holding.quantity, costUnknownQuantity: holding.costUnknownQuantity, averageCost: holding.averageCost, price: quote?.price, dividendPerShare: quote?.dividendPerShare, dividendsReceived: holding.dividendsReceived }
  return {
    holding,
    symbol: holding.symbol,
    name: entry?.name ?? holding.symbol,
    label: symbolLabel(holding.symbol),
    kind: entry?.kind ?? 'common',
    sub: `${groupThousands(holding.quantity)} 股`,
    link: entry ? routeFor(entry) : securityPath(holding.symbol),
    input,
    figures: holdingRowFigures(input),
    dayInput: { quantity: holding.quantity, price: quote?.dayPrice, priceChange: quote?.priceChange, date: quote?.dayPriceDate }
  }
}))
const totals = computed(() => summarizeHoldings(baseRows.value.map(row => row.input)))
// 今日漲跌是哪一天的：各檔收盤日期最新的那天。總覽只加總那一天的——上市、上櫃約 14:15、興櫃約 15:10 才有當天收盤
// （twse-ts／tpex-ts 的 scheduler.config.ts，2026-12-28 起），中間那段兩邊差一天，加在一起只標一個日期是錯的
const dayDate = computed(() => Object.values(market.value).map(quote => quote.dayPriceDate).filter((date): date is string => !!date).sort().at(-1) ?? null)
const dayTotals = computed(() => summarizeDayChange(baseRows.value.map(row => row.dayInput), dayDate.value))
const shortDate = (date: string) => date.slice(5).replace('-', '/')
// 收盤還停在更早那一天的那一檔：漲跌照樣顯示，但標出是哪一天，不讓人當成今天。表格的第二行窄，日期寫在前面、不加括號（「11/25 +1.23%」）；
// 卡片有一整列，寫金額與漲跌幅，日期在後面
// 收盤還停在比較早那天的寫日期（「12/23」），已經更新的是 null
function staleDate(row: HoldingRow): string | null {
  const date = row.dayInput.date
  return date && dayDate.value && date < dayDate.value ? shortDate(date) : null
}

function dayChangeText(row: HoldingRow, card: boolean): string {
  const change = dayChange(row.dayInput)
  if (change.pct === null) return '－'
  const stale = staleDate(row)
  return card ? `${signedMoney(change.amount)} ${signedPct(change.pct)}${stale ? `（${stale}）` : ''}` : signedPct(change.pct)
}

// 明細表（寬螢幕表格、窄的是卡片、排序、展開）在 HoldingsSymbolTable.vue，已實現損益頁共用。
// 預設依市值由大到小（2026-10-05 UI 盤點：「哪幾檔最大」是看持股的第一個問題）。
// 占比、圓餅圖、產業占比都在「持股分析」頁（使用者 2026-10-05：「持股總覽那邊就可以簡化」）。
type HoldingRow = (typeof baseRows.value)[number]

// 沒算進總覽的部分，合成一行（只在有的時候出現）。寫出是哪幾檔（2026-10-07「未計入：1 檔無報價 是哪一檔」）：
// 只有數字的話，使用者得逐列掃明細表找那一檔。判斷條件跟 summarizeHoldings 的三個計數一致；名單超過 5 檔
// 只列前 5 檔加「等」，免得這一行比總覽還長。
// 手機只寫件數與原因，名單收在「看哪幾檔」裡（2026-11-14，使用者選的手機整理）：short 是那一半
function excludedClause(count: number, label: string, pick: (row: (typeof baseRows.value)[number]) => boolean): { full: string, short: string } | null {
  if (!count) return null
  const names = baseRows.value.filter(pick).map(row => row.label)
  const shown = names.slice(0, 5).join('、')
  return { full: `${count} 檔${label}（${shown}${names.length > 5 ? ' 等' : ''}）`, short: `${count} 檔${label}` }
}
const excludedClauses = computed(() => [
  excludedClause(totals.value.unpricedCount, '無報價', row => row.figures.marketValue === null),
  excludedClause(totals.value.dividendMissingCount, '無股利資料', row => row.figures.annualDividend === null),
  excludedClause(totals.value.costUnknownCount, '有成本不明的股數', row => (row.input.costUnknownQuantity ?? 0) > 0),
  // 收盤還停在前一個交易日的（上市比上櫃晚更新），不算進總覽的今日漲跌
  excludedClause(dayTotals.value.staleCount, '今日漲跌尚未更新', row => !!row.dayInput.date && !!dayDate.value && row.dayInput.date < dayDate.value && dayChange(row.dayInput).pct !== null)
].filter(clause => clause !== null))
const excludedText = computed(() => excludedClauses.value.map(clause => clause.full).join('；'))
const excludedShort = computed(() => excludedClauses.value.map(clause => clause.short).join('；'))

const namesReady = useCompanyNamesReady()
const { sample: excludedSample, remember: rememberExcluded } = useLineHint('holdings-excluded')
const { sample: excludedShortSample, remember: rememberExcludedShort } = useLineHint('holdings-excluded-short')
// 有持股才記：重新整理一開始還沒開始讀（pending 還是 false）、持股是空的，那時記下的「沒有這一行」會讓骨架少畫一行（2026-11-14 量到推動 36px）
watch([excludedText, pending, namesReady], ([text, reading, ready]) => {
  if (!reading && ready && holdings.value.length) {
    rememberExcluded(text && `未計入：${text}`)
    rememberExcludedShort(excludedShort.value && `未計入：${excludedShort.value}`)
  }
})

// 組合殖利率 vs 大盤（使用者 2026-10-05 在 業務中台 問「殖利率跟大盤比呢」）：同一個來源（交易所公布的殖利率）、
// 依市值加權。只陳述，不評論——殖利率高也可能是股價跌下來的。
const portfolioYield = computed(() => weightedDividendYield(baseRows.value.map(row => ({ marketValue: row.figures.marketValue, yieldPct: market.value[row.holding.symbol]?.dividendYield ?? null }))))
const yieldDates = computed(() => {
  const dates = [...new Set(baseRows.value.map(row => market.value[row.holding.symbol]?.yieldDate).filter((date): date is string => !!date))].sort()
  if (!dates.length) return ''
  return dates.length === 1 ? dates[0]! : `${dates[0]}～${dates.at(-1)}`
})

// 各檔的報價日期可能不同（暫停交易的那一檔停在舊日期）；註腳寫最新的那一天。
// 那一天沒有收盤價、改用較早一筆的持股（持股列的 close／tradeDate 是最近一筆有成交的），照實寫出用的是哪一天
const olderPriceText = computed(() => {
  const latest = priceDates.value.at(-1)
  if (!latest) return ''
  return baseRows.value
    .flatMap(row => {
      const date = market.value[row.holding.symbol]?.priceDate
      return date && date < latest ? [`${row.label} 用 ${date} 的收盤價`] : []
    })
    .join('、')
})
const priceDates = computed(() => [...new Set(Object.values(market.value).map(quote => quote.priceDate).filter(Boolean))].sort() as string[])

const money = holdingsMoney
const signedMoney = holdingsSignedMoney

const toneOf = (value: number | null) => priceDirectionClass(value === null ? null : Math.round(value))

function signedPct(value: number | null): string {
  if (value === null) return ''
  const fixed = value.toFixed(2)
  if (Number(fixed) === 0) return '0.00%'
  return minusSign(`${value > 0 ? '+' : ''}${fixed}%`)
}

// 報酬含息（2026-10-23，使用者 2026-10-05：「總覽要可以切換 含息 不含息 報酬率」；業務中台 1074647 每一列帶 dividendsReceived）：
// 打開時總覽與明細的損益、報酬率加上這批持股領過的現金股利，欄名改成「含息損益」「含息報酬率」；關著是只看股價的未實現損益（跟券商
// 對帳單一樣，預設）。這個瀏覽器記住選了哪一個（cookie：伺服器第一個畫面的欄名就是對的，不會先寫「未實現損益」再換字）
const withDividends = useCookie<boolean>('holdings-with-dividends', { default: () => false, maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
const pnlOf = (figures: HoldingRowFigures) => (withDividends.value ? figures.pnlWithDividends : figures.pnl)
const pnlPctOf = (figures: HoldingRowFigures) => (withDividends.value ? figures.pnlWithDividendsPct : figures.pnlPct)
const pnlLabel = computed(() => (withDividends.value ? '含息損益' : '未實現損益'))
const pnlPctLabel = computed(() => (withDividends.value ? '含息報酬率' : '報酬率'))

// 明細表的數字欄。卡片上一眼看到市值與未實現損益（帶報酬率），展開後接著看到其他數字（收盤價、平均成本、總成本…），再來才是交易。
// 表格裡上下是一對（under，2026-11-14「合併成兩行的格子」）：收盤價／平均成本、市值／總成本、未實現／已實現損益（2026-12-24，使用者看設計圖選丙：
//「總成本放進上面那張表」，展開之後只剩交易）；股數在代號後面。沒賣過的不寫已實現損益；損益、報酬率、今日漲跌各一欄（2026-11-19，使用者：「我主要希望把報酬率與損益拆開」；2026-12-24：「持股明細電腦版的報酬率與今日漲跌
// 不要疊再一起」，11-26 起今日漲跌在報酬率下面一行）。720 寬的表格（跟指標檢視同一條斷點）放不下全部，所以預估年股利夠寬才有（wide），
// 窄的在明細裡，同收盤價與平均成本。欄寬照量到的最寬數字（16px）：損益 150 放得下「▲ +60,600,000 元」、
// 報酬率 118 放得下表頭「含息報酬率」一行與「+1011.11%」、今日漲跌 104（收盤還沒更新的日期在下面一行小字）、預估年股利 96 放得下七位數。
// 放不下時 el-table 會在數字中間折行。
// 市值寫萬／億（2026-11-19，使用者看設計圖選 F1）：同篩選頁的市值欄，4 位有效數字（8,700萬、7.404萬），排序照精確的數字。
// 收盤價與平均成本（2026-12-21，使用者：「持股明細 損益的部分 可以看到平均持股成本 與 當天 收盤價嗎?」「我容許手機版本與電腦版本欄位顯示數量不同」，
// 看了設計圖「都按照建議實作」：電腦甲、手機甲）：名稱後面一格兩行，上面收盤價、下面平均成本，都寫到小數 2 位好比大小；表格 899 寬起才有（wide），
// 窄的表格與卡片在明細的「現在持有」。收盤價是算市值的那一個（最近有成交那天）；平均成本、總成本只算成本已知的股數，幾股成本不明也寫在那一列
const closePrice = (row: HoldingRow) => (row.figures.marketValue === null ? null : row.input.price ?? null)
const priceText = (row: HoldingRow) => (closePrice(row) === null ? '－' : groupThousands(closePrice(row)!))
// 平均成本只算成本已知的股數；有成本不明的股數時照實寫出來，不讓人以為均價涵蓋全部股數
function averageCostText({ holding }: HoldingRow): string {
  if (holding.averageCost === null) return '不明'
  const text = groupThousands(holding.averageCost)
  return holding.costUnknownQuantity > 0 ? `${text}（另 ${groupThousands(holding.costUnknownQuantity)} 股成本不明）` : text
}
const dividendText = (row: HoldingRow) => (row.figures.annualDividend === null ? '－' : `${money(row.figures.annualDividend)} 元`)
const columns = computed<HoldingsSymbolColumn<HoldingRow>[]>(() => [
  { key: 'price', label: '收盤價', minWidth: 96, wide: true, card: 'detail', cardText: priceText, text: row => (closePrice(row) === null ? '－' : groupThousands(closePrice(row)!.toFixed(2))), sortValue: closePrice },
  { key: 'averageCost', label: '平均成本', minWidth: 96, wide: true, under: 'price', card: 'detail', cardText: averageCostText, text: row => (row.holding.averageCost === null ? '成本不明' : groupThousands(row.holding.averageCost.toFixed(2))), sortValue: row => row.holding.averageCost },
  { key: 'quantity', label: '股數', minWidth: 100, hidden: true, text: row => groupThousands(row.holding.quantity), sortValue: row => row.holding.quantity },
  { key: 'marketValue', label: '市值', minWidth: 84, card: 'summary', text: row => row.figures.marketValue === null ? '－' : formatSignificantDigits(row.figures.marketValue, 4), sortValue: row => row.figures.marketValue },
  { key: 'totalCost', label: '總成本', minWidth: 84, under: 'marketValue', card: 'detail', cardText: row => (row.holding.averageCost === null ? '不明' : `${money(row.holding.totalCost)} 元`), text: row => (row.holding.averageCost === null ? '不明' : formatSignificantDigits(row.holding.totalCost, 4)), sortValue: row => (row.holding.averageCost === null ? null : row.holding.totalCost) },
  {
    key: 'pnl', label: pnlLabel.value, minWidth: 150, card: 'summary',
    text: row => signedMoney(pnlOf(row.figures)),
    cardText: row => `${signedMoney(pnlOf(row.figures))} ${signedPct(pnlPctOf(row.figures))}`,
    sortValue: row => pnlOf(row.figures),
    tone: (row) => {
      const pnl = pnlOf(row.figures)
      return pnl === null ? null : Math.round(pnl)
    }
  },
  {
    key: 'realized', label: '已實現損益', minWidth: 150, under: 'pnl', card: 'detail',
    text: row => (row.holding.realizedProfitLoss ? signedMoney(row.holding.realizedProfitLoss) : ''),
    sortValue: row => row.holding.realizedProfitLoss,
    tone: row => Math.round(row.holding.realizedProfitLoss)
  },
  {
    key: 'pnlPct', label: pnlPctLabel.value, minWidth: 118,
    text: row => signedPct(pnlPctOf(row.figures)) || '－',
    sortValue: row => pnlPctOf(row.figures),
    tone: (row) => {
      const pct = pnlPctOf(row.figures)
      return pct === null ? null : Number(pct.toFixed(2))
    }
  },
  // 表格只放漲跌幅，卡片一列寫金額與漲跌幅（同未實現損益的寫法）；組合的金額在總覽
  {
    key: 'dayChange', label: '今日漲跌', minWidth: 104, card: 'summary',
    text: row => dayChangeText(row, false),
    note: staleDate,
    cardText: row => dayChangeText(row, true),
    sortValue: row => dayChange(row.dayInput).pct,
    tone: (row) => {
      const pct = dayChange(row.dayInput).pct
      return pct === null ? null : Number(pct.toFixed(2))
    }
  },
  { key: 'annualDividend', label: '預估年股利', minWidth: 96, wide: true, card: 'detail', text: row => row.figures.annualDividend === null ? '－' : money(row.figures.annualDividend), sortValue: row => row.figures.annualDividend }
])

// ---- 持股明細的兩種檢視（2026-11-14，使用者：「持股管理 也要有地方可以切換顯示的欄位，共用欄位設定」，看過設計圖選方案 A：「A很好，請這樣做」）----
// 損益：持股自己的那一張表（上面的 columns，全部類別一起、依市值排）。指標：每一類一段、那一類篩選的欄位組合，表格同觀察清單（WatchlistTable，
// 篩選的結果表，窄的時候是卡片）；組合跟篩選、觀察清單同一組（useWatchlistColumns），在這裡換組合或改欄位，篩選與觀察清單也跟著變，反過來也是。
// 選了哪一個記在 cookie：重新整理時伺服器的第一個畫面就是那一個
const view = useCookie<'pnl' | 'metrics'>('holdings-view', { default: () => 'pnl', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
// 切換損益／指標時順序沿用（2026-11-19，使用者：「切換膠囊的時候 在上面的還是要在上面 不然對不到位置」「這樣我才知道我認為基本面可以加碼的
// 現在賺或是賠多少」）：換之前記下畫面上由上到下的代號，另一邊照這個順序排。指標分段：從損益過去每一段照損益的先後，回到損益照指標由上到下
// （普通股、ETF、特別股接起來）。兩邊預設都是市值由大到小，第一次切也對得上。不記在 cookie：重新整理回到市值
const sharedOrder = ref<string[] | null>(null)
const marketValueOrder = computed(() => sortRowsBy(baseRows.value, row => row.figures.marketValue, 'descending').map(row => row.symbol))
const orderIndex = computed(() => new Map((sharedOrder.value ?? marketValueOrder.value).map((symbol, index) => [symbol, index])))
const pnlTable = ref<{ displayedOrder: string[] } | null>(null)
type MetricTableHandle = { displayedSymbols: string[], exportMatrix: () => SheetCopyValue[][] }
const metricTables: Partial<Record<WatchlistKind, MetricTableHandle>> = {}
function switchView(next: 'pnl' | 'metrics') {
  if (next === view.value) return
  const known = new Set(baseRows.value.map(row => row.symbol))
  const shown = view.value === 'pnl' ? pnlTable.value?.displayedOrder ?? [] : WATCHLIST_KINDS.flatMap(kind => metricTables[kind]?.displayedSymbols ?? [])
  // 還在畫骨架（代號是假的）就不沿用
  const order = shown.filter(symbol => known.has(symbol))
  if (order.length) sharedOrder.value = order
  view.value = next
}
const { sources, loaded: columnsLoaded, load: loadColumns, clear: clearColumns, columnsOf, saveFields, categoriesOf, linksOf } = useWatchlistColumns()
onMounted(() => {
  watch(currentUser, (user) => {
    if (user) void loadColumns()
    else clearColumns()
  }, { immediate: true })
})
// 指標只在指標檢視才問：損益檢視用不到，不多發請求
const metricCodes = computed(() => (view.value === 'metrics' ? baseRows.value.map(row => row.symbol) : []))
const metricFields = computed(() => ({
  common: columnsOf('common').map(column => column.field),
  etf: columnsOf('etf').map(column => column.field),
  preferred: columnsOf('preferred').map(column => column.field)
}))
const { rows: metricRows, pending: metricPending, priceDate: metricPriceDate, kindsReady, settled: metricSettled } = useWatchlistStocks(metricCodes, metricFields, sources)
// 存這一類的欄位（同觀察清單的 saveSectionFields）：存好、新欄位的值也到了才算完，表格的讀取遮罩蓋到這時候
async function saveMetricFields(kind: WatchlistKind, fields: string[]) {
  const saved = await saveFields(kind, fields)
  if (saved) await metricSettled()
  return saved
}

// 指標的分段：只有這一類有持股才有這一段，只有一段時不寫標題（同觀察清單）。讀的時候照上次各類的檔數畫骨架列（useLayoutHint）；公司目錄到之前
// 分不出 ETF，也先畫骨架。第一次沒有分類的紀錄時，照上次的總檔數當成都是普通股
const kindRowHints: Record<WatchlistKind, WritableComputedRef<number>> = {
  common: useLayoutHint('holdings-rows-common', holdingsCountHint.value),
  etf: useLayoutHint('holdings-rows-etf', 0),
  preferred: useLayoutHint('holdings-rows-preferred', 0)
}
watch(() => (!pending.value && namesReady.value && holdings.value.length ? baseRows.value : null), (list) => {
  if (!list) return
  for (const kind of WATCHLIST_KINDS) kindRowHints[kind].value = list.filter(row => row.kind === kind).length
})
// 骨架列的代號跟真的一樣短（同觀察清單：表格拿它估欄寬）
const skeletonRowsOf = (kind: WatchlistKind) => Array.from({ length: kindRowHints[kind].value }, (_, index): WatchlistRow => ({
  code: `${kind[0]}${index}`, name: '', kind, values: {}
}))
// 讀完（HoldingsPageShell 的 loading）、分得出類別、欄位組合與第一批數字都到了才畫真的列
function metricSections(loading: boolean) {
  const waiting = loading || !namesReady.value || !columnsLoaded.value || (metricPending.value && !metricPriceDate.value) || (metricCodes.value.length > 0 && !kindsReady.value)
  const list = WATCHLIST_KINDS.flatMap((kind) => {
    const rows = waiting ? skeletonRowsOf(kind) : sortRowsBy(metricRows.value.filter(row => row.kind === kind), row => orderIndex.value.get(row.code) ?? null, 'ascending')
    return rows.length ? [{ kind, label: WATCHLIST_KIND_LABELS[kind], rows, skeleton: waiting }] : []
  })
  return list.map(section => ({ ...section, multi: list.length > 1 }))
}

// 平均成本只算成本已知的股數；有成本不明的股數時照實寫出來，不讓人以為均價涵蓋全部股數
function clearEverything() {
  expanded.value = []
  clearAll()
}

// ---- 帳戶（2026-10-19）----
// 記一筆、匯入都要知道記在哪個帳戶：預設是目前選的那個（全部帳戶時是第一個）。只有一個帳戶時不顯示欄位。
// 清除全部只清一個帳戶，所以全部帳戶又不只一個時不提供（writeTarget 是 null）
const { portfolios, selected: selectedPortfolio, writeTarget, ensurePortfolio } = useHoldingsPortfolios()
const clearButtonHint = useLayoutHint('holdings-clear-button', 1)
watch(() => (holdingsScope.value && !pending.value && holdings.value.length ? Number(!!writeTarget.value) : null), (shown) => {
  if (shown !== null) clearButtonHint.value = shown
})
const defaultAccountId = () => selectedPortfolio.value?.id ?? portfolios.value[0]?.id ?? null
const importAccountId = ref<string | null>(null)
watch(importVisible, (open) => { if (open) importAccountId.value = defaultAccountId() })
// ---- 匯出 CSV（2026-12-08，使用者：「持股明細 可以匯出為csv檔案嗎」，選「畫面是哪個就匯哪個」、免費版也能用）----
// 損益：畫面的排序與欄，數字是原始值（市值不寫萬、億），表頭帶單位，加上平均成本；指標：每一類一段（同畫面），多類時段落前一列寫類別、段落之間空一列。
// 全部帳戶的持股是跨帳戶加總、沒有帳戶這一欄，帳戶寫在檔名。檔案在瀏覽器裡產生（toCsv），不經過伺服器
const PNL_UNITS: Record<string, string> = { price: '元', marketValue: '元', totalCost: '元', realized: '元', pnl: '元', pnlPct: '%', dayChange: '%', annualDividend: '元' }
// 算出來的比率與金額帶浮點尾數（今日漲跌 2.0408163265306145）：百分比留 4 位、金額 2 位；股數照原數
const csvNumber = (value: number | string | null, unit: string | undefined) => (typeof value !== 'number' || !unit ? value : Number(value.toFixed(unit === '%' ? 4 : 2)))
function exportMatrix(): SheetCopyValue[][] {
  if (view.value === 'pnl') {
    const bySymbol = new Map(baseRows.value.map(row => [row.symbol, row]))
    const rows = (pnlTable.value?.displayedOrder ?? marketValueOrder.value).flatMap(symbol => bySymbol.get(symbol) ?? [])
    // 平均成本照舊自己一欄、寫完整的數（表格裡那一格只到小數 2 位）；收盤價不管畫面寬窄都匯出
    const csvColumns = columns.value.filter(column => column.key !== 'averageCost')
    return [
      ['代號', '名稱', '類別', '平均成本（元）', ...csvColumns.map(column => (PNL_UNITS[column.key] ? `${column.label}（${PNL_UNITS[column.key]}）` : column.label))],
      ...rows.map(row => [row.symbol, row.name, WATCHLIST_KIND_LABELS[row.kind], row.holding.averageCost, ...csvColumns.map(column => csvNumber(column.sortValue(row), PNL_UNITS[column.key]))])
    ]
  }
  const sections = metricSections(false)
  return sections.flatMap((section, index) => [...(index ? [[]] : []), ...(sections.length > 1 ? [[section.label]] : []), ...(metricTables[section.kind]?.exportMatrix() ?? [])])
}
function exportCsv() {
  const account = (selectedPortfolio.value?.name ?? '全部帳戶').replace(/[\\/:*?"<>|]/g, '_')
  const url = URL.createObjectURL(new Blob([`\uFEFF${toCsv(exportMatrix())}`], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: `持股明細（${view.value === 'pnl' ? '損益' : '指標'}）_${account}_${holdingsTaipeiDate()}.csv` })
  document.body.append(link)
  link.click()
  link.remove()
  // 太早收回網址，有的瀏覽器還沒開始下載（FileSaver 的做法：等 40 秒）
  setTimeout(() => URL.revokeObjectURL(url), 40_000)
}

const importIntoAccount = (source: string, trades: ImportedTrade[], openings: OpeningPosition[], dryRun: boolean, skipManualMatches: boolean) =>
  importAccountId.value
    ? importTrades(importAccountId.value, source, trades, openings, dryRun, skipManualMatches)
    : ensurePortfolio().then(id => (id ? importTrades(id, source, trades, openings, dryRun, skipManualMatches) : { kind: 'failed' as const, message: '請先選擇要匯入的帳戶' }))

// ---- 記一筆交易／編輯交易 ----

const dialogVisible = ref(false)
const editing = ref<Transaction | null>(null)
// 從某一檔的列上打開時，股票已經決定好了
const lockedSymbol = ref<string | null>(null)
const saving = ref(false)
const notice = ref('')
const formRef = ref<FormInstance>()
// 表單提示句以 aria-describedby 掛在對應的欄位上（朗讀器聚焦欄位時念出來，不只是視覺上在旁邊）
const hintId = { quantity: useId(), price: useId() }
const form = reactive({
  symbol: '',
  action: 'BUY' as 'BUY' | 'SELL',
  tradeDate: '',
  quantity: undefined as number | undefined,
  price: undefined as number | undefined,
  fee: 0,
  tax: 0,
  note: '',
  // 「不知道成本」（例如很久以前買的、券商紀錄已過期）：庫存照算、損益不計入。只限買進。
  costUnknown: false,
  portfolioId: null as string | null
})
let selectedLabel = ''

const dialogSymbol = computed(() => editing.value?.symbol ?? lockedSymbol.value)
const heldQuantity = computed(() => holdings.value.find(holding => holding.symbol === form.symbol)?.quantity ?? 0)

const rules: FormRules = {
  symbol: [{ validator: (_rule, _value, callback) => (form.symbol ? callback() : callback(new Error('請輸入完整代號，或從清單中選擇一檔股票'))) }],
  tradeDate: [{ required: true, message: '請選擇交易日期' }],
  quantity: [{ required: true, message: '請輸入股數' }],
  price: [{ validator: (_rule, _value, callback) => (form.price != null || (form.action === 'BUY' && form.costUnknown) ? callback() : callback(new Error('請輸入成交價'))) }]
}

// el-date-picker 給的是本地午夜的 Date；用本地日期比，不要 toISOString（UTC+8 會倒退一天）。
function disabledFutureDate(date: Date): boolean {
  const local = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  return local > holdingsTaipeiDate()
}

// 選好之後又改了文字＝那個選擇已經不算數
// 打完完整的代號（例如 2330）就直接帶入，不用再點清單（2026-10-21，使用者：「如果用戶輸入了 4碼 而且找的到 公司 就直接帶入 用戶省一個點選的
// 步驟」）。輸入框的字不改寫：特別股的代號是普通股代號再加字母（1101 → 1101B），打到 1101 就把字換掉的話，要記 1101B 的人打不下去；
// 照常往下打，帶入的會先取消，打完 1101B 再帶入那一檔。帶入了什麼寫在輸入框下面（autoFilledLabel）
watch(keyword, (value) => {
  if (dialogSymbol.value || value === selectedLabel) return
  const code = value.trim().toUpperCase()
  form.symbol = code.length >= 4 && companyByCode.value.has(code) ? code : ''
  // 先前離開欄位時可能已經標了「請輸入代號…」：帶入了就拿掉，不必等下一次驗證
  if (form.symbol) formRef.value?.clearValidate('symbol')
})
const autoFilledLabel = computed(() => (form.symbol && keyword.value !== selectedLabel ? symbolLabel(form.symbol) : null))

function selectStock(item: Record<string, unknown>) {
  const suggestion = item as unknown as StockSuggestion
  if (!isCompanyEntry(suggestion)) return
  selectedLabel = `${suggestion.code} ${suggestion.name}`
  form.symbol = suggestion.code
  keyword.value = selectedLabel
}

function openRecord(symbol: string | null = null) {
  editing.value = null
  lockedSymbol.value = symbol
  Object.assign(form, { symbol: symbol ?? '', action: 'BUY', tradeDate: holdingsLatestTradingDay(holdingsTaipeiDate(), marketCalendar.value?.entries), quantity: undefined, price: undefined, fee: 0, tax: 0, note: '', costUnknown: false, portfolioId: defaultAccountId() })
  selectedLabel = ''
  keyword.value = ''
  notice.value = ''
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function openEditTransaction(transaction: Transaction) {
  editing.value = transaction
  lockedSymbol.value = null
  Object.assign(form, {
    symbol: transaction.symbol,
    action: transaction.action,
    tradeDate: transaction.tradeDate,
    quantity: transaction.quantity,
    price: transaction.costUnknown ? undefined : transaction.price,
    fee: transaction.fee,
    tax: transaction.tax,
    note: transaction.note ?? '',
    costUnknown: transaction.costUnknown
  })
  notice.value = ''
  dialogVisible.value = true
  nextTick(() => formRef.value?.clearValidate())
}

function removeEditing() {
  const transaction = editing.value
  if (!transaction) return
  dialogVisible.value = false
  removeTransaction(transaction, ledgerEntryLabel(transaction, symbolLabel(transaction.symbol)))
}

async function submit() {
  if (!(await formRef.value?.validate().catch(() => false))) return
  saving.value = true
  notice.value = ''
  const result = await saveTransaction(editing.value?.id ?? null, {
    symbol: form.symbol,
    action: form.action,
    quantity: form.quantity!,
    price: form.price ?? 0,
    fee: form.fee ?? 0,
    tax: form.tax ?? 0,
    tradeDate: form.tradeDate,
    note: form.note,
    costUnknown: form.action === 'BUY' && form.costUnknown,
    portfolioId: form.portfolioId
  })
  saving.value = false
  if (result.ok) {
    dialogVisible.value = false
    ElMessage.success(editing.value ? '已更新這筆交易' : '已記錄')
    return
  }
  // 對話框不關、輸入保留——除了「那一筆已經不在了」
  if (result.reason === 'oversold') notice.value = result.message ?? ''
  else if (result.reason === 'unknown') notice.value = `系統目前無法確認代號 ${form.symbol}，暫時無法記錄。`
  else if (result.reason === 'gone') {
    dialogVisible.value = false
    ElMessage.warning('這筆交易已經不存在，可能已在其他裝置刪除')
  } else showErrorMessage(result.message ?? '儲存失敗，請稍後再試')
}
</script>

<template>
  <HoldingsPageShell title="持股管理" guest-title="登入後開始記錄持股" :pending="pending && !holdings.length">
    <template #actions="{ loading }">
      <!-- 讀的時候也畫、先不能按（2026-10-20）：手機上換行在標題下面，晚出現會把內容往下推；帳戶清單到之前按下去，寫入時會多建一個
           「我的帳戶」。讀完沒有持股就收起來，空狀態裡有同樣兩顆 -->
      <div v-if="!loadFailed && (loading || (currentUser && holdings.length))" class="holding-actions holdings-page__actions">
        <el-button size="large" :icon="Upload" :disabled="loading" @click="importVisible = true">匯入成交明細</el-button>
        <el-button type="primary" size="large" :icon="Plus" :disabled="loading" @click="openRecord()">記一筆交易</el-button>
      </div>
    </template>

    <template #default="{ loading }">
      <!-- 讀不到：彈窗會說明並自動重讀；留空佔住這一支，免得落到下面的「還沒有持股」 -->
      <template v-if="loadFailed" />

      <el-empty v-else-if="!loading && !holdings.length" description="還沒有記錄任何持股" :image-size="64">
        <p class="holdings-page__empty-hint">可以匯入券商的成交明細 CSV，或一筆一筆記。</p>
        <div class="holding-actions holding-actions--center">
          <el-button size="large" :icon="Upload" @click="importVisible = true">匯入成交明細</el-button>
          <el-button type="primary" size="large" :icon="Plus" @click="openRecord()">記一筆交易</el-button>
        </div>
      </el-empty>

      <template v-else>
        <section class="holdings-page__overview" aria-labelledby="holdings-summary-title">
          <!-- 報酬含息的開關跟總覽標題同一行：它同時切換總覽與明細的損益、報酬率（見 withDividends）。手機上標題只留給讀屏、開關放進總覽卡的右上角（2026-11-14） -->
          <div class="holdings-page__overview-head">
            <h2 id="holdings-summary-title" class="holdings-page__section-title">總覽</h2>
            <label class="holdings-page__basis">
              <el-switch v-model="withDividends" />
              <span>報酬含息</span>
            </label>
          </div>
          <!-- 總覽（2026-10-16 重新設計，使用者：「今日漲跌可以與未實現損益合併，預估年度股利可以與殖利率合併，請重新設計總覽」；
               先試的三格卡片版「合併以後看起來髒髒的」——各格內容長短不一、同一格紅綠兩色、括號太多）。改成一塊、不分格：總市值是唯一的
               大數字，下面三列對齊成「名稱｜金額｜比率」，損益兩列在上、股利一列在下。每列只有一種顏色；日期只在總市值寫一次 -->
          <!-- 讀的時候欄名照畫，數字是同樣長短的範例字骨架（2026-10-20）：欄寬照內容算，換成真的數字時不移動 -->
          <dl v-if="loading" class="app-card holdings-overview" aria-hidden="true">
            <div class="holdings-overview__hero">
              <dt>總市值<span class="holdings-overview__date app-skeleton app-skeleton--flow">（10/16 收盤）</span></dt>
              <dd><span class="app-skeleton app-skeleton--flow">1,234,567 元</span></dd>
            </div>
            <div class="holdings-overview__row">
              <dt>{{ pnlLabel }}</dt>
              <dd><span class="app-skeleton app-skeleton--flow">▲ +123,456 元</span></dd>
              <dd><span class="app-skeleton app-skeleton--flow">+12.34%</span></dd>
            </div>
            <div class="holdings-overview__row">
              <dt>今日漲跌</dt>
              <dd><span class="app-skeleton app-skeleton--flow">▲ +12,345 元</span></dd>
              <dd><span class="app-skeleton app-skeleton--flow">+1.23%</span></dd>
            </div>
            <div class="holdings-overview__row holdings-overview__row--dividend">
              <dt>預估年度股利</dt>
              <dd><span class="app-skeleton app-skeleton--flow">45,678 元</span></dd>
              <dd><span class="holdings-overview__yield-label">殖利率</span> <span class="holdings-overview__yield"><span class="app-skeleton app-skeleton--flow">3.45%</span></span><span class="holdings-overview__compare"><span class="app-skeleton app-skeleton--flow">（大盤 3.12%）</span></span></dd>
            </div>
          </dl>
          <dl v-else class="app-card holdings-overview">
            <div class="holdings-overview__hero">
              <dt>總市值<span v-if="priceDates.length" class="holdings-overview__date">（{{ shortDate(priceDates.at(-1)!) }} 收盤）</span></dt>
              <dd>{{ totals.marketValue === null ? '－' : `${money(totals.marketValue)} 元` }}</dd>
            </div>
            <div class="holdings-overview__row">
              <dt>{{ pnlLabel }}</dt>
              <dd :class="toneOf(withDividends ? totals.pnlWithDividends : totals.pnl)">{{ signedMoney(withDividends ? totals.pnlWithDividends : totals.pnl) }}</dd>
              <dd :class="toneOf(withDividends ? totals.pnlWithDividends : totals.pnl)">{{ signedPct(withDividends ? totals.pnlWithDividendsPct : totals.pnlPct) }}</dd>
            </div>
            <div class="holdings-overview__row">
              <!-- 跟總市值不是同一天時才寫日期（收盤還停在前一個交易日的情況，見 dayDate） -->
              <dt>今日漲跌<template v-if="dayDate && dayDate !== priceDates.at(-1)">（{{ shortDate(dayDate) }}）</template></dt>
              <dd :class="toneOf(dayTotals.amount)">{{ signedMoney(dayTotals.amount) }}</dd>
              <dd :class="toneOf(dayTotals.amount)">{{ signedPct(dayTotals.pct) }}</dd>
            </div>
            <div class="holdings-overview__row holdings-overview__row--dividend">
              <dt>預估年度股利</dt>
              <dd>{{ totals.annualDividend === null ? '－' : `${money(totals.annualDividend)} 元` }}</dd>
              <dd><span class="holdings-overview__yield-label">殖利率</span> <span class="holdings-overview__yield">{{ portfolioYield.value === null ? '－' : `${portfolioYield.value.toFixed(2)}%` }}</span><span v-if="marketYield" class="holdings-overview__compare">（大盤 {{ marketYield.value.toFixed(2) }}%）</span></dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="holdings-list-title">
          <!-- 標題、檢視切換、傳給朋友同一行（設計圖方案 A）：傳的是整份持股（側欄選的帳戶），兩種檢視都看得到 -->
          <div class="holdings-page__list-head">
            <h2 id="holdings-list-title" class="holdings-page__section-title">
              持股明細<span v-if="loading" class="app-skeleton app-skeleton--flow" aria-hidden="true">（{{ holdingsCountHint }} 檔）</span><template v-else>（{{ holdings.length }} 檔）</template>
            </h2>
            <!-- 切換與傳給朋友一組：放得下就跟標題同一行，放不下整組換到下一行、傳給朋友靠右 -->
            <div class="holdings-page__list-tools">
              <el-radio-group :model-value="view" class="holdings-page__view" aria-label="持股明細的檢視" @update:model-value="value => switchView(value as 'pnl' | 'metrics')">
                <el-radio-button value="pnl">損益</el-radio-button>
                <el-radio-button value="metrics">指標</el-radio-button>
              </el-radio-group>
              <!-- 手機不放（2026-12-08）：放不下第四個 -->
              <el-button class="holdings-page__export app-wide-only" :icon="Download" :disabled="loading || !holdings.length" @click="exportCsv">匯出 CSV</el-button>
              <SharedFriendList class="holdings-page__share" title="我的持股" :items="baseRows.map(row => ({ code: row.symbol, name: row.name }))" :disabled="loading || !namesReady" />
            </div>
          </div>
          <HoldingsSymbolTable
            v-if="view === 'pnl'"
            ref="pnlTable"
            class="holdings-page__pnl"
            :initial-order="sharedOrder"
            initial-order-label="沿用指標的順序"
            :skeleton-rows="loading ? holdingsCountHint : 0"
            v-model:expanded="expanded"
            :rows="baseRows"
            :columns="columns"
            default-sort="marketValue"
            :toggle-labels="['明細', '收合']"
            @open="loadTransactions"
          >
            <template #detail="{ row, variant, wide, columns: widths }">
              <HoldingsLedger
                :variant="variant"
                :columns="widths"
                :holding="row.holding"
                :facts="wide ? [] : [{ label: '收盤價', value: priceText(row) }, { label: '預估年股利', value: dividendText(row) }]"
                :label="row.label"
                :entries="transactions[row.symbol]"
                :reload="() => loadTransactions(row.symbol)"
                @record="openRecord(row.symbol)"
                @remove-holding="removeHolding(row.holding, row.label)"
                @edit="openEditTransaction"
                @remove="removeTransaction"
              />
            </template>
          </HoldingsSymbolTable>
          <div v-else class="holdings-page__metrics">
            <section v-for="section in metricSections(loading)" :key="section.kind" class="holdings-kind" :aria-label="section.label">
              <WatchlistTable
                :ref="table => (metricTables[section.kind] = (table as MetricTableHandle | null) ?? undefined)"
                :rows="section.rows"
                :columns="columnsOf(section.kind)"
                :categories="categoriesOf(section.kind)"
                :links="linksOf(section.kind)"
                :layout-key="`holdings-metrics-${section.kind}`"
                :label="section.multi ? `${section.label}持股的指標` : '持股的指標'"
                editable
                :skeleton="section.skeleton"
                :save="fields => saveMetricFields(section.kind, fields)"
              >
                <template #toolbar>
                  <h3 v-if="section.multi" class="holdings-kind__title">{{ section.label }}<span class="holdings-kind__count">{{ section.rows.length }} 檔</span></h3>
                  <WatchlistColumnSetSelect :kind="section.kind" />
                </template>
              </WatchlistTable>
            </section>
          </div>

          <details class="holdings-page__method app-disclosure">
            <summary>計算方式</summary>
            <ul>
              <li>股數與成本由交易紀錄以先進先出（跟券商相同）算出，買進手續費計入成本；平均成本是目前還持有的那幾批的平均。成本不明的股數市值照算，未實現損益只算成本已知的部分。</li>
              <li>「報酬含息」關著時，未實現損益與報酬率只看股價，不含已經領到的股利（跟券商對帳單相同）。打開時是含息損益＝未實現損益＋這批持股領過的現金股利：除息日計入，股數用除息前一天收盤時的持股（ETF 用每單位配息），各帳戶分開算，部位歸零後重新買進從 0 算，沒扣匯費與二代健保補充保費；含息報酬率＝含息損益 ÷ 成本。有成本不明的股數時，股利照股數比例只算成本已知的那一份。</li>
              <li v-if="priceDates.length">市值以 {{ priceDates.at(-1) }} 收盤價計算<template v-if="olderPriceText">；{{ olderPriceText }}</template>。</li>
              <li v-if="dayDate">今日漲跌是 {{ dayDate }} 的收盤價對前一個有成交日的收盤價（跟觀察清單的漲跌相同），總覽的漲跌幅依前一日市值加權；那天沒有成交的持股不計入。各市場的收盤價更新時間不同（見下面的資料更新時間），還沒更新的那幾檔，明細標出它的日期、不計入總覽。除息當天的漲跌包含配息造成的下跌，不是對除息參考價。</li>
              <li>預估年度股利＝持有股數 × 每股現金股利。普通股是一年份的現金股利（已換算配股後的股數）：{{ ANNUAL_CASH_DIVIDEND_BASIS }}。ETF 採近 12 個月已除息的配息<template v-if="etfWindow">，區間是 {{ etfWindow.from }}～{{ etfWindow.to }}</template>。特別股採發行條件所訂年股息。只反映已除息、董事會已決議或已公告的股利，不代表未來配息金額。</li>
              <li>殖利率是交易所公布的每檔殖利率，依市值加權<template v-if="yieldDates">（{{ yieldDates }}）</template><template v-if="portfolioYield.coverage < 0.995">，涵蓋 {{ (portfolioYield.coverage * 100).toFixed(0) }}% 的市值（ETF 等沒有公布殖利率的不計入）</template>。<template v-if="marketYield">大盤是上市公司依市值加權<template v-if="marketYield.date">（{{ marketYield.date }}）</template>，不含上櫃，台積電等權值股的占比很大。</template>殖利率是股利除以股價，股價下跌也會讓它變高，不是報酬率。</li>
              <!-- shortcut: 時間是數據中台讀得到的時刻（2026-12-06 回覆，依 PRD 11-23～12-04 平日的批次紀錄）：收盤價請求時直接讀交易所日行情
                   （上市 2026-12-24、上櫃 2026-12-28 起 14:10，興櫃 15:05 開始抓，加上處理的幾分鐘；成交量晚一點才到，上櫃 14:55、上市 17:50），交易所公布的殖利率要等批次跑完，股利現讀公開觀測站。
                   上游改排程不會通知這裡；上游有提供排程時間的 API 時改讀它 -->
              <li>資料更新時間（台北時間）：收盤價在每個交易日上市、上櫃約 14:15、興櫃約 15:10 更新；殖利率上市約 17:40、上櫃約 18:40；股利跟著公開資訊觀測站，每天早上一批，之後約每 3 小時一次。交易所或公司晚發布時會跟著延後。</li>
            </ul>
          </details>

          <!-- 沒算進總覽的部分，只在真的有東西沒算進去時出一行（使用者 2026-10-05：「holdings 希望減少不必要的說明，避免注意力分散」）。
               放在頁尾、計算方式下面（2026-11-14，使用者：「六檔無股利資料放到頁尾就好」；原本在總覽卡片下面）。
               手機是一行件數與原因、名單收在裡面（同日使用者選的手機整理）。讀的時候照上次那一行的長度畫同樣的一行，
               inert：骨架的 summary 不能按、Tab 與讀屏都跳過（只用 aria-hidden 的話它還拿得到焦點） -->
          <p v-if="loading || !namesReady ? excludedSample : excludedText" class="holdings-page__excluded app-wide-only">
            <span v-if="loading || !namesReady" class="app-skeleton app-skeleton--flow" aria-hidden="true">{{ excludedSample }}</span>
            <template v-else>未計入：{{ excludedText }}</template>
          </p>
          <details v-if="loading || !namesReady ? excludedShortSample : excludedText" class="holdings-page__excluded app-disclosure app-narrow-only" :inert="loading || !namesReady">
            <summary><span v-if="loading || !namesReady" class="app-skeleton app-skeleton--flow">{{ excludedShortSample }}</span><template v-else>未計入：{{ excludedShort }}</template></summary>
            <p v-if="!(loading || !namesReady)">{{ excludedText }}</p>
          </details>

          <!-- 可能重複的交易（2026-11-24）：手動記的跟匯入的對得上時出一行，按「檢查」刪掉手動那幾筆 -->
          <HoldingsDuplicates :symbol-label="symbolLabel" :loading="loading" />

          <!-- 清除全部放在最後（2026-10-21，使用者：「底下的 "清除按鈕" 還有計算方式看起來就像是沒設計過」）：很少用、又會刪資料的動作，
               不擋在讀完表格的路上；分隔線下一顆文字按鈕，不再是一整塊粉紅底。按下去有 10 秒可以復原（clearAll 的 undoToast）。
               讀的時候照上次有沒有這顆，畫一顆不能按的（2026-10-20）：有沒有要等帳戶清單（全部帳戶、又不只一個時沒有） -->
          <div v-if="loading ? clearButtonHint : writeTarget" class="app-clear-all">
            <el-button type="danger" link :icon="Delete" :disabled="loading" @click="clearEverything">{{ !loading && writeTarget && portfolios.length > 1 ? `清除「${writeTarget.name}」的全部持股與交易紀錄` : '清除全部持股與交易紀錄' }}</el-button>
          </div>
        </section>

      </template>

      <HoldingsImportDialog v-model="importVisible" v-model:account-id="importAccountId" :accounts="portfolios" :import-trades="importIntoAccount" :symbol-label="symbolLabel" />

      <el-dialog v-model="dialogVisible" :title="editing ? '編輯交易' : dialogSymbol ? `記一筆交易：${symbolLabel(dialogSymbol)}` : '記一筆交易'" width="min(520px, 92vw)">
        <el-alert v-if="notice" type="warning" :closable="false" show-icon :title="notice" class="holdings-form__notice" />
        <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="submit">
          <el-form-item v-if="!dialogSymbol" label="股票" prop="symbol">
            <el-autocomplete
              ref="symbolInputRef"
              v-model="keyword"
              :fetch-suggestions="fetchSuggestions"
              class="holdings-form__full"
              popper-class="app-search-popper"
              placeholder="代號或名稱，例如 2330"
              clearable
              @select="selectStock"
            >
              <template #default="{ item }"><StockSearchOption :item="item" /></template>
            </el-autocomplete>
            <p class="holdings-form__hint" role="status">{{ autoFilledLabel ? `已帶入：${autoFilledLabel}` : '' }}</p>
          </el-form-item>
          <p v-else class="holdings-form__fixed">股票：{{ symbolLabel(dialogSymbol) }}</p>
          <el-form-item v-if="!editing && portfolios.length > 1" label="帳戶" prop="portfolioId">
            <el-select v-model="form.portfolioId">
              <el-option v-for="portfolio in portfolios" :key="portfolio.id" :label="portfolio.name" :value="portfolio.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="買賣" prop="action">
            <el-radio-group v-model="form.action">
              <el-radio-button value="BUY">買進</el-radio-button>
              <el-radio-button value="SELL">賣出</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="交易日期" prop="tradeDate">
            <div class="holdings-form__full">
              <el-date-picker v-model="form.tradeDate" type="date" value-format="YYYY-MM-DD" format="YYYY/MM/DD" :disabled-date="disabledFutureDate" :clearable="false" />
            </div>
          </el-form-item>
          <el-form-item label="股數（股）" prop="quantity">
            <el-input-number v-model="form.quantity" placeholder="例如 1000" class="holdings-form__full" :min="1" :max="2147483647" :precision="0" :controls="false" align="left" v-describedby="hintId.quantity" />
            <p :id="hintId.quantity" class="holdings-form__hint">
              1 張＝1,000 股；零股請直接輸入股數<template v-if="form.action === 'SELL' && form.symbol">。目前持有 {{ groupThousands(heldQuantity) }} 股</template>
            </p>
          </el-form-item>
          <el-form-item label="成交價（元／股）" prop="price">
            <el-input-number v-model="form.price" :placeholder="form.action === 'BUY' && form.costUnknown ? '' : '例如 600'" class="holdings-form__full" :min="0" :controls="false" align="left" :disabled="form.action === 'BUY' && form.costUnknown" v-describedby="form.action === 'BUY' ? hintId.price : undefined" />
            <el-checkbox v-if="form.action === 'BUY'" v-model="form.costUnknown" size="large" class="holdings-form__cost-unknown">不知道成本（例如很久以前買的）</el-checkbox>
            <p v-if="form.action === 'BUY'" :id="hintId.price" class="holdings-form__hint">
              <template v-if="form.costUnknown">持股照算，這批股票賣出時的損益不計入績效。</template>
              <template v-else>配股、減資與分割大多會自動入帳；合併、股份轉換不會，請對照券商紀錄。</template>
            </p>
          </el-form-item>
          <el-form-item v-if="!(form.action === 'BUY' && form.costUnknown)" label="手續費（元）" prop="fee">
            <el-input-number v-model="form.fee" placeholder="沒有就空著" class="holdings-form__full" :min="0" :controls="false" align="left" />
          </el-form-item>
          <el-form-item v-if="form.action === 'SELL'" label="交易稅（元）" prop="tax">
            <el-input-number v-model="form.tax" placeholder="沒有就空著" class="holdings-form__full" :min="0" :controls="false" align="left" />
          </el-form-item>
          <el-form-item label="備註（選填）" prop="note">
            <el-input v-model="form.note" placeholder="例如：定期定額" maxlength="200" show-word-limit />
          </el-form-item>
        </el-form>
        <template #footer>
          <!-- 手機的交易紀錄放不下刪除那顆（2026-12-24），在這裡刪；一樣延後送出、可以復原 -->
          <el-button v-if="editing" type="danger" text size="large" class="holdings-form__remove" @click="removeEditing">刪除這一筆</el-button>
          <el-button size="large" @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" size="large" :loading="saving" @click="submit">儲存</el-button>
        </template>
      </el-dialog>
    </template>
  </HoldingsPageShell>
</template>

<style scoped>
.holdings-page__section-title {
  font-size: 1.125rem;
  font-weight: 600;
  margin: 0 0 12px;
}

/* 總覽標題與「報酬含息」開關同一行，開關靠右；標題的下邊距改由這一行給。手機（這一段窄於 480）標題只留給讀屏、開關疊在總覽卡的右上角
   （2026-11-14，使用者選的手機整理），見下面的 @container */
.holdings-page__overview-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 12px;
}

.holdings-page__overview-head .holdings-page__section-title {
  margin: 0;
}

.holdings-page__basis {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  color: var(--el-text-color-regular);
  cursor: pointer;
}

/* 總覽：一塊、不分格，每一列「名稱｜金額｜比率」用 subgrid 對齊，金額靠右（位數一眼比得出大小）。依這一段的寬度排三種（mobile first）：
   窄：總市值在上，下面一列一項、名稱靠左數字靠右，殖利率另起一列（2026-11-14，使用者：「手機版的 持股管理 summary 可以跟電腦版一樣
   左右印刷嗎?」，選了「每一列左右」，取代同日的 2×2 與 10-22 的 3C）；≥480：欄距放寬；≥720：總市值放左邊、三列放右邊 */
.holdings-page__overview {
  position: relative;
  container-type: inline-size;
}

/* 窄：名稱那欄吃剩下的寬（minmax(0, 1fr)），375 寬七位數的金額也排得進一列；更窄時名稱自己折行 */
.holdings-overview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content max-content;
  column-gap: 8px;
  row-gap: 8px;
  margin: 0;
  padding: 16px;
  font-variant-numeric: tabular-nums;
}

.holdings-overview dt {
  color: var(--el-text-color-regular);
}

.holdings-overview dd {
  margin: 0;
}

.holdings-overview__hero {
  grid-column: 1 / -1;
  margin-bottom: 8px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--app-divider);
}

.holdings-overview__hero dd {
  margin-top: 4px;
  font-size: 2rem;
  font-weight: 600;
}

/* 日期整段折行：320 寬時「總市值」一行、「（11/13 收盤）」一行，不會斷在「收盤」中間 */
.holdings-overview__date {
  white-space: nowrap;
}

/* gap: normal＝欄距跟外層的格子走（subgrid） */
.holdings-overview__row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: baseline;
  gap: normal;
}

/* 窄的時候 17px：375 寬七位數的金額跟比率排得進一列；≥480 是 18px */
.holdings-overview__row dd:first-of-type {
  justify-self: end;
  font-size: 1.0625rem;
  font-weight: 600;
}

.holdings-overview__compare {
  white-space: nowrap;
  color: var(--el-text-color-regular);
}

/* 窄：開關疊在總覽卡的右上角、標題只留給讀屏；殖利率另起一列，「殖利率」靠左、數字與大盤靠右（第三欄太窄放不下「（大盤 3.12%）」） */
@container not (min-width: 480px) {
  .holdings-page__overview-head {
    position: absolute;
    top: 4px;
    right: 12px;
    z-index: 1;
    margin: 0;
  }

  .holdings-page__overview-head .holdings-page__section-title {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* 右上角的開關不蓋住「總市值（11/13 收盤）」：320 寬時日期折到下一行 */
  .holdings-overview__hero dt {
    padding-right: 128px;
  }

  /* 列距同外層 8px（子格線只接欄，列距 normal 是 0） */
  .holdings-overview__row--dividend {
    row-gap: 8px;
  }

  .holdings-overview__row--dividend > dd:last-of-type {
    grid-column: 1 / -1;
    display: flex;
    align-items: baseline;
    gap: 8px;
  }

  .holdings-overview__yield-label {
    margin-right: auto;
    color: var(--el-text-color-regular);
  }
}

/* 更窄（320、360 寬，或字放大；21rem 跟著字級）：名稱那欄放不下「預估年度股利」，會斷成「今日漲／跌」——名稱自己一行，數字照樣靠右對齊 */
@container not (min-width: 21rem) {
  .holdings-overview__row {
    row-gap: 2px;
  }

  .holdings-overview__row > dt {
    grid-column: 1 / -1;
  }

  .holdings-overview__row > dd:first-of-type {
    grid-column: 2;
  }

  .holdings-overview__row:not(.holdings-overview__row--dividend) > dd:last-of-type {
    grid-column: 3;
  }

  .holdings-overview__row--dividend > dd:last-of-type {
    margin-top: 6px;
  }
}

@container (min-width: 480px) {
  .holdings-overview {
    grid-template-columns: max-content max-content 1fr;
    column-gap: 24px;
    padding: 20px 24px;
  }

  .holdings-overview__row dd:first-of-type {
    font-size: 1.125rem;
  }
}

@container (min-width: 720px) {
  .holdings-overview {
    grid-template-columns: max-content max-content max-content 1fr;
    align-items: center;
  }

  .holdings-overview__hero {
    grid-column: 1;
    grid-row: 1 / span 3;
    margin: 0 8px 0 0;
    padding: 0 32px 0 0;
    border-bottom: 0;
    border-right: 1px solid var(--app-divider);
  }

  .holdings-overview__row {
    grid-column: 2 / -1;
  }
}

/* 持股明細的標題、檢視切換、分享同一行，分享靠右（2026-11-14 設計圖方案 A） */
.holdings-page__list-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  margin-bottom: 8px;
}

.holdings-page__list-head .holdings-page__section-title {
  margin: 0;
}

/* 卡片模式的損益表最上面是有框的排序列，離標題列 8px（上下疊的控制項一律 8px；2026-11-15 C 方案，原本一行字貼著 4px）；
   表格與指標檢視離標題列 12px，自己補 4px。表格什麼時候出現由 HoldingsSymbolTable 自己的寬度決定，所以補在表格上（卡片模式它是 display: none） */
.holdings-page__pnl :deep(.view-table) {
  margin-top: 4px;
}

/* 換到下一行時整組撐滿那一行：切換在左、分享在右 */
.holdings-page__list-tools {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 16px;
}

.holdings-page__share {
  margin-left: auto;
}

/* 寬螢幕有匯出：匯出與分享一組靠右，高度同分享（44px，觸控高度） */
@media (min-width: 768px) {
  .holdings-page__export {
    min-height: var(--app-control-height);
    margin-left: auto;
  }

  .holdings-page__share {
    margin-left: 0;
  }
}

/* 手機照設計圖方案 B（2026-11-14，使用者：「持股明細除了卡片以外的UI比照B方案」）：標題、切換、傳給朋友之間 8px；切換左右內距 7px、傳給朋友 4px，
   375 寬不到 10 檔、390 寬兩位數檔數都排得進一行（量過：375 寬還有 4px）。傳給朋友是一行主色字，沒有框、也不放圖示：多一個圖示就換行 */
@media not all and (min-width: 768px) {
  .holdings-page__list-head,
  .holdings-page__list-tools {
    column-gap: 8px;
  }

  .holdings-page__view :deep(.el-radio-button__inner) {
    padding-inline: 7px;
  }

  .holdings-page__share {
    --el-button-bg-color: transparent;
    --el-button-border-color: transparent;
    --el-button-hover-bg-color: transparent;
    --el-button-hover-border-color: transparent;
    --el-button-active-bg-color: transparent;
    --el-button-active-border-color: transparent;
    --el-button-text-color: var(--el-color-primary);
    --el-button-hover-text-color: var(--el-color-primary);
    --el-button-active-text-color: var(--el-color-primary);
    min-width: 5rem;
    padding-inline: 4px;
    justify-content: flex-end;
  }

  .holdings-page__share :deep(.el-icon) {
    display: none;
  }

  .holdings-page__share :deep(.el-icon + span) {
    margin-left: 0;
  }
}

/* 指標檢視：每一類一張卡片（WatchlistTable），段與段之間同觀察清單 32px。類別標題電腦版跟顯示欄位同一行，卡片版面自己一排
   （2026-11-15 C 方案，同觀察清單的分段標題） */
.holdings-page__metrics {
  display: flex;
  flex-direction: column;
  gap: 32px;
  margin-top: 4px;
}

/* 自己一排，下面才是顯示欄位那一組（靠左，同篩選結果；見 WatchlistTable 的 .smt-toolbar__row） */
.holdings-kind__title {
  flex-basis: 100%;
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

.holdings-kind__count {
  margin-left: 8px;
  font-weight: 400;
  color: var(--el-text-color-regular);
}

/* 頁尾、計算方式下面：同計算方式的字色與上距 */
.holdings-page__excluded {
  margin: 8px 0 0;
  color: var(--el-text-color-regular);
}

.holdings-page__method {
  margin-top: 16px;
  color: var(--el-text-color-regular);
}

.holdings-page__method ul {
  margin: 0;
  padding-left: 20px;
  line-height: 1.7;
}

.holding-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 手機上頁首的兩顆等寬並排、撐滿整行（2026-11-14，使用者選的手機整理）；空狀態裡那兩顆照舊置中 */
@media not all and (min-width: 768px) {
  .holdings-page__actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.holding-actions--center {
  justify-content: center;
}

.holding-actions :deep(.el-button) {
  min-height: var(--app-control-height);
  margin: 0;
}

.holdings-form__notice {
  margin-bottom: 16px;
}

/* 刪除這一筆在按鈕列的最左邊，離儲存遠一點；字貼齊表單左緣 */
.holdings-form__remove {
  float: left;
  margin-left: -8px;
  padding-inline: 8px;
}

.holdings-form__full {
  width: 100%;
}

/* 日期框的寬度是它自己的變數（預設 220px），寫 width 蓋不過：只有它比其他欄窄 */
.holdings-form__full :deep(.el-date-editor) {
  --el-date-editor-width: 100%;
}

.holdings-form__cost-unknown {
  margin-top: 8px;
}

.holdings-form__hint {
  margin: 4px 0 0;
  color: var(--el-text-color-regular);
  line-height: 1.5;
}

.holdings-page__empty-hint {
  margin: 0 0 12px;
  color: var(--el-text-color-regular);
}

.holdings-form__fixed {
  margin: 0 0 16px;
  font-weight: 600;
}

</style>
