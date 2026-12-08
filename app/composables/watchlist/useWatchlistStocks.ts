import type { CompanyIndexEntry } from '~/composables/stock/useCompanyIndex'
import type { ScreenerFieldValue, UpstreamFieldValue } from '~/composables/screener/useFilterSearch'
import type { UniverseSource } from '~/composables/screener/useUniverseScreener'

// 觀察清單每一列的資料（2026-10-06 重寫，「設計觀察清單頁面」）。
//
// 原本每檔打兩支（GET /stocks/{code} ＋ daily-price-history），10 檔＝20 個請求，而且只認普通股。
// 現在整份清單兩個請求：
//   - 一次 POST /screener/values（持股頁 loadQuotes 同一支，≤200 檔）：股價、前一日收盤，加上表格上
//     每一個型錄欄位（固定的本益比等與使用者自己加的）。估值用交易所公布的 exchange*，不是
//     /stocks/{code} 的 live*——後者是數據中台自算、虧損公司是負的本益比（1101 = -21.49，交易所
//     為空值；業務中台 2026-10-06 確認兩者不同指標）。排行與產業頁也都用 exchange*。
//   - 「除息／發放」那一欄（GET /stocks/ex-dividend-notices 算的下一次事件）2026-12-08 拿掉，等數據中台的型錄欄位（使用者「請數據中台做，先拿掉」）
//
// 漲跌讀數據中台對交易所參考價算的漲跌與漲跌幅（2026-11-22，69bd3d3）：普通股是型錄的 livePriceChange、livePriceChangeRate，ETF 與特別股是
// 各自來源的 priceChange、priceChangeRate，跟券商 App 一樣，除息、除權那天不算成下跌。原本用 stock.previousClose 自己算，那是原始收盤價，
// 除息當天的漲跌含配息的那一跌
//
// ETF 與特別股也收（同日使用者決定）。實測 2026-10-06：0056／00878／2881A 的 stock.price
// 都有值。普通股型錄的 325 個欄位它們幾乎都沒有值（2026-11-06 量：ETF 0 個、特別股 1 個），所以清單依類別分段，
// 各段讀自己篩選的欄位（見 useWatchlistColumns）：ETF、特別股的欄位走各自的 UniverseSource.run，只要清單上的代號。
//
// 沒有股價的那一檔**不丟掉**，照樣列出、數字欄是空的：使用者自己加進來的東西不能在畫面上消失，
// 那會像是沒存到（舊版的 droppedCount 就是這個問題的補丁）。
//
// 每一列的 `values` 跟篩選器結果列同一個形狀（field id → 儲存格），表格直接共用 SharedMetricTable。
// 2026-12-08 起沒有「漲跌」「除息／發放」兩個假欄位：收盤價、漲跌是型錄的一般欄位（使用者選「拿掉固定欄」），有放進欄位組合才抓

export type WatchlistKind = CompanyIndexEntry['kind']
export type WatchlistSources = Record<Exclude<WatchlistKind, 'common'>, UniverseSource>

export interface WatchlistRow {
  code: string
  name: string
  kind: WatchlistKind
  values: Record<string, ScreenerFieldValue | null>
}

// 不論表格上有哪些欄位都要抓的：股價（頁首的收盤日從這裡來，三種類別都有）
const ALWAYS_FIELDS = ['stock.price']
// ponytail: /screener/values 一次 200 檔；超過的那幾檔數字是空的。
// 觀察清單目前的額度遠低於此，真的有人超過再分批。
const QUOTE_MAX = 200

// fields：每一類表格上的欄位。普通股的全部擠在同一次 /screener/values，多一欄不多一個請求。
export function useWatchlistStocks(codes: Ref<string[]>, fields: Ref<Record<WatchlistKind, string[]>>, sources: WatchlistSources) {
  const { data: companies } = useCompanyIndex()
  // 分段看這份目錄：讀到之前分不出 ETF，畫出來會在普通股段，目錄一到就跳到別段
  const kindsReady = useCompanyNamesReady()
  const kindOf = (code: string) => companies.value.find(entry => entry.code === code)?.kind

  type Quote = Pick<WatchlistRow, 'values'>
  const quotes = ref<Record<string, Quote>>({})
  const pending = ref(false)
  const quotesFailed = ref(false)
  // 讀不到時交給全站的讀取失敗彈窗（AppLoadFailureDialog，2026-10-08）。失敗那一批沒進快取，load() 會補抓
  watchLoadFailure('watchlist-quotes', () => quotesFailed.value, () => load(), { scope: 'section' })
  let loadedFields = ''

  const codesOfKind = (kind: 'etf' | 'preferred', list: string[]) => list.filter(code => kindOf(code) === kind)
  async function universeRows(kind: 'etf' | 'preferred', symbols: string[]) {
    if (!symbols.length) return []
    const { rows } = await sources[kind].run({ filters: [], columns: [...new Set(fields.value[kind].map(snapshotField))], sort: null, page: 1, pageSize: QUOTE_MAX, symbols })
    return rows
  }

  // 手上這一次讀取，settled 等它：欄位設定按儲存後，表格的讀取遮罩蓋到新欄位的值到了才拿掉（2026-11-15，使用者：「新增欄位並按下儲存以後
  // 要立刻 出現loader」）
  let reading: Promise<void> = Promise.resolve()
  function load() {
    reading = fetchValues()
    return reading
  }
  // 等到讀取都回來；等的時候又開始的下一次（例如又改了欄位）也等。讀不到照舊交給 quotesFailed，這裡只等
  async function settled() {
    for (let current = reading; ; current = reading) {
      await current.catch(() => {})
      if (current === reading) return
    }
  }

  async function fetchValues() {
    // 伺服器端不抓：SSR 不會等這個請求（不是 useAsyncData），抓了也只是白打一次。分享頁的清單在 SSR 就知道，名稱先畫、數字到瀏覽器再補
    // 目錄到了才開始：要知道每檔是哪一類才知道問誰，畫面本來也在等它分段（2026-11-07：原本分不出的先全部問 ETF，ETF 讀不到時整批數字都沒了）
    if (import.meta.server || !kindsReady.value) return
    // 欄位組合變了（加／刪欄）就每一檔都重抓：快取是照「代號」存的，不知道少了哪一欄。但**舊的值留在畫面上**
    // 直到新的回來——原本是先清空，加一欄整張表就全部變「－」約一秒（2026-10-06 截圖時看到的）。
    const requested = [...new Set([...ALWAYS_FIELDS, ...fields.value.common])]
    const fieldsKey = JSON.stringify([requested, fields.value.etf, fields.value.preferred])
    const fieldsChanged = fieldsKey !== loadedFields
    loadedFields = fieldsKey
    // 欄位沒變就只抓還沒有的：移除、排序、改備註都不該重抓整份
    const missing = fieldsChanged ? [...codes.value] : codes.value.filter(code => !quotes.value[code])
    // 沒有要抓的就沒有失敗（失敗的那幾檔被移除時，旗標原本會一直留著）
    if (missing.length === 0) {
      quotesFailed.value = false
      return
    }
    pending.value = true
    const etfCodes = codesOfKind('etf', missing)
    const preferredCodes = codesOfKind('preferred', missing)
    const [screener, etfRows, preferredRows] = await Promise.all([
      fetchScreenerValues<UpstreamFieldValue>(missing.slice(0, QUOTE_MAX), requested).catch((error: unknown) => {
        devWarn('watchlist', 'POST /screener/values unavailable', error)
        return null
      }),
      universeRows('etf', etfCodes).catch((error: unknown) => {
        devWarn('watchlist', 'POST /etf-screener unavailable', error)
        return null
      }),
      universeRows('preferred', preferredCodes).catch((error: unknown) => {
        devWarn('watchlist', 'GET /stocks/preferred-stocks unavailable', error)
        return null
      })
    ])
    pending.value = false
    quotesFailed.value = screener === null || etfRows === null || preferredRows === null
    // 失敗的那一批不寫進快取，下一次 load 會再試；等待期間欄位又變了的話這一批也作廢。ETF 或特別股讀不到時只有那一類等重試，別的類照常顯示
    if (screener === null || fieldsKey !== loadedFields) return

    const bySymbol = new Map(screener.results.map(row => [row.symbol, row.values]))
    const universeValues = new Map([...etfRows ?? [], ...preferredRows ?? []].map(row => [row.symbol, row.values]))
    const retry = new Set([...(etfRows ? [] : etfCodes), ...(preferredRows ? [] : preferredCodes)])
    const next = { ...quotes.value }
    for (const code of missing.filter(item => !retry.has(item))) {
      const raw = Object.fromEntries(Object.entries(bySymbol.get(code) ?? {}).map(([field, cell]) => [field, joinedCell(cell)]))
      next[code] = { values: { ...raw, ...universeValues.get(code) } }
    }
    quotes.value = next
  }

  watch([codes, fields, kindsReady], load, { immediate: true })

  const rows = computed<WatchlistRow[]>(() =>
    codes.value.map(code => {
      const company = companies.value.find(entry => entry.code === code)
      return {
        code,
        name: company?.name ?? code,
        kind: company?.kind ?? 'common',
        values: {},
        ...quotes.value[code]
      }
    })
  )

  // 最新的收盤日，給頁首「10/05 收盤」用
  const priceDate = computed(() =>
    rows.value.map(row => row.values['stock.price']?.knowledgeDate).filter((date): date is string => !!date).sort().at(-1) ?? null
  )

  return { rows, pending, quotesFailed, priceDate, kindsReady, settled }
}
