import { ElMessage } from 'element-plus'
import type { ImportedTrade } from '~/utils/broker-trade-csv'
import type { DuplicateGroup, Holding, HoldingColumn, ImportOutcome, ImportResult, ImportShortfall, OpeningPosition, SaveColumnsResult, SaveResult, Transaction, TransactionInput } from '~/composables/holdings/holdings-model'

// 持股管理的帳本：業務中台 的 /holdings 與 /transactions（市場資料在 useHoldingsMarket、期間報表在 useHoldingsReports，2026-10-08 拆出）。
// 彙總本身在 app/utils/holdings-summary.ts，這裡只負責「拿到」與「改」。
// **持股是交易紀錄的唯讀投影**（業務中台 4467c44，2026-10-05 使用者決定）：沒有 POST／PATCH /holdings，新增或修改持股就是新增或修改
// 交易，股數與成本由 業務中台 以先進先出重算（比照券商，取代移動平均）。前端不自己推算——每次寫入之後重新 GET /holdings。
// **狀態是 useState，持股各頁共用一份**：切頁不重抓（2026-10-05 量過，瓶頸在上游不在請求數）。頁面用 ensureLoaded()：同一個使用者
// 載入過就不再打 API；明確的重新整理與寫入之後用 load()。換人的保護：loadedFor 記著是誰的資料，不同 uid 先 clear() 再載入。
const CLEAR_ALL_KEY = 'all'

export function useHoldings() {
  // 沒登入會丟 401：這裡的呼叫端都在 try 裡、而且只在登入後才被頁面叫到
  const request = useAuthedFetch()
  const holdings = useState<Holding[]>('holdings-list', () => [])
  const pending = useState('holdings-pending', () => false)
  const loadFailed = useState('holdings-load-failed', () => false)
  const loadedFor = useState<string | null>('holdings-loaded-for', () => null)
  const { market, quotesFailed, etfWindow, marketYield, applyHoldingMarket, loadQuotes, loadMarketYield } = useHoldingsMarket()
  const { fetchPerformance, fetchRisk, fetchRealized, fetchDividends, fetchTraits, clearPeriodCache, ledgerVersion } = useHoldingsReports()
  // 帳戶（2026-10-19）：讀取帶 scopeQuery（全部帳戶就不帶），loadedFor 記的是「誰＋哪個帳戶」，寫入一定帶 portfolioId
  const { portfolios, selected, scopeQuery, holdingsScope, writeTarget, ensurePortfolio } = useHoldingsPortfolios()

  // 等待刪除中的代號（復原視窗還開著）。重新載入時要把它們濾掉，否則剛刪的那一列會在
  // 復原提示還在的時候又冒回來。
  const pendingDeletes = new Map<string, () => void>()

  async function load() {
    clearPeriodCache()
    pending.value = true
    loadFailed.value = false
    try {
      // 大盤殖利率跟持股無關，同時發出。每一列的報價、股利跟著持股一起回來（業務中台 136e5d6）
      const [response] = await Promise.all([request<{ holdings: Holding[] }>('/holdings', { query: scopeQuery.value }), loadMarketYield()])
      // undefined（問不到）與 []（真的沒有）分開：前者是 loadFailed，後者是一份可以直接套用的答案。
      const next = pendingDeletes.has(CLEAR_ALL_KEY)
        ? []
        : (response.holdings ?? []).filter(holding => !pendingDeletes.has(`holding:${holding.symbol}`))
      // loadedFor 照舊在拿到持股時就標：載入中又被 ensureLoaded() 叫一次的話，看到同一個帳戶就不會清掉重來（移到報價之後時量到
      // 整段多載一輪、慢約 1 秒）
      loadedFor.value = holdingsScope.value ?? null
      // 報價先寫進 market 再放持股（2026-10-20，使用者：「holdings/analysis 重新整理的時候會閃動」）：各頁不會先畫一次「N 檔目前沒有報價」
      applyHoldingMarket(next)
      holdings.value = next
    } catch (error) {
      loadFailed.value = true
      devWarn('holdings', 'GET /holdings unavailable', error)
    } finally {
      pending.value = false
    }
  }

  function clear() {
    clearPeriodCache()
    holdings.value = []
    transactions.value = {}
    market.value = {}
    loadFailed.value = false
    quotesFailed.value = false
    loadedFor.value = null
  }

  // 頁面進入時用這個：同一個使用者、同一個帳戶已經載入過就不打 API（側欄切頁 0 個請求）；換了人或帳戶先清空再載入。
  async function ensureLoaded() {
    const scope = holdingsScope.value ?? null
    if (loadedFor.value !== null && loadedFor.value === scope && !loadFailed.value) return
    if (loadedFor.value !== scope) clear()
    await load()
  }

  // ---- 交易紀錄 ----

  // 依代號分開存，只在使用者打開那一檔的紀錄時才抓。
  const transactions = useState<Record<string, Transaction[] | 'failed'>>('holdings-transactions', () => ({}))

  async function loadTransactions(symbol: string) {
    try {
      const response = await request<{ transactions: Transaction[] }>('/transactions', { query: { symbol, ...scopeQuery.value } })
      // 列舉值：業務中台 2026-11-24 起輸出小寫（詞彙統一），網站裡一律用大寫（佈景的 cookie、比對都是大寫），在這裡換；送出照舊大寫，上游兩種都收（BUY／SELL，系統加的 REDUCE 也一樣）
      transactions.value = { ...transactions.value, [symbol]: (response.transactions ?? []).map(entry => ({ ...entry, action: entry.action.toUpperCase() as Transaction['action'] })) }
    } catch (error) {
      transactions.value = { ...transactions.value, [symbol]: 'failed' }
      devWarn('holdings', `GET /transactions?symbol=${symbol} unavailable`, error)
    }
  }

  // 一次動到很多檔（匯入、撤銷匯入）之後：已經打開過的那幾檔紀錄全部重抓。
  async function reloadLoadedTransactions() {
    await Promise.all(Object.keys(transactions.value).map(loadTransactions))
  }

  // 寫入之後的唯一真相來源是伺服器重算的結果：重新抓持股，以及（有打開的話）那一檔的紀錄。
  // 帳本改了：持股重讀，舊報表作廢，開著的報表頁跟著重讀（ledgerVersion）。每一條寫入都走這裡
  async function reloadAfterWrite() {
    ledgerVersion.value++
    await load()
  }

  async function refreshAfterWrite(symbol: string) {
    await Promise.all([reloadAfterWrite(), symbol in transactions.value ? loadTransactions(symbol) : null])
  }

  // 交易筆數上限（業務中台 48a1c34，2026-11-09）：每個會員 50,000 筆，超過回 409 transaction_limit_reached，延伸欄位 limit／used；
  // 匯入的 dryRun 也會回。不是這個錯誤回 null
  function transactionLimitText(error: unknown, action: string): string | null {
    if (businessErrorCode(error) !== 'transaction_limit_reached') return null
    const data = (error as { data?: { limit?: number; used?: number } }).data
    const used = typeof data?.used === 'number' ? `，現在已經有 ${groupThousands(data.used)} 筆` : ''
    return `交易紀錄最多 ${groupThousands(data?.limit ?? 50_000)} 筆${used}。請先刪掉不需要的紀錄，再${action}。`
  }

  // 新增與編輯**不做樂觀更新**：對話框本來就有等待狀態，而股數與均價只有伺服器算得出來。
  async function saveTransaction(id: string | null, input: TransactionInput): Promise<SaveResult> {
    const note = input.note?.trim() ?? ''
    // 成本不明只限買進，而且 price／fee／tax 必須是 0（業務中台 規定，非 0 回 400）
    const costUnknown = input.action === 'BUY' && input.costUnknown
    const body = {
      action: input.action,
      quantity: input.quantity,
      // 欄位是 Decimal(18,4)：送出前就四捨五入，不讓資料庫替我們決定怎麼截。
      price: costUnknown ? 0 : Math.round(input.price * 1e4) / 1e4,
      fee: costUnknown ? 0 : Math.round(input.fee * 1e4) / 1e4,
      tax: input.action === 'SELL' ? Math.round(input.tax * 1e4) / 1e4 : 0,
      tradeDate: input.tradeDate,
      note: note === '' ? null : note,
      costUnknown
    }
    try {
      // 還在復原期間的刪除先送出：刪一整檔、清除全部是照代號、照帳戶刪，晚一步送就會把這一筆一起刪掉
      await commitUndoToasts('holdings')
      if (id) await request(`/transactions/${id}`, { method: 'PATCH', body })
      else {
        const portfolioId = await ensurePortfolio(input.portfolioId)
        if (!portfolioId) return { ok: false, reason: 'failed', message: '請先選擇要記在哪個帳戶' }
        await request('/transactions', { method: 'POST', body: { portfolioId, symbol: input.symbol, ...body } })
      }
      await refreshAfterWrite(input.symbol)
      return { ok: true }
    } catch (error) {
      const status = businessErrorStatus(error)
      const message = describeBusinessError(error)
      // 超賣帶原文（英文）：oversoldMessage 從裡面讀日期與股數，自己寫中文
      if (businessErrorCode(error) === LEDGER_OVERSOLD) return { ok: false, reason: 'oversold', message: businessErrorDetail(error) }
      const limit = transactionLimitText(error, '新增')
      if (limit) return { ok: false, reason: 'failed', message: limit }
      if (status === 404 && !id) return { ok: false, reason: 'unknown', message }
      if (status === 404) {
        await refreshAfterWrite(input.symbol)
        return { ok: false, reason: 'gone', message: null }
      }
      return { ok: false, reason: 'failed', message }
    }
  }

  // ---- 可復原的刪除 ----
  //
  // **DELETE 延到提示關閉才送**，而不是先刪、按復原時再重建。重建一整檔的交易在網路失敗時會**永久
  // 弄丟**紀錄；延後送出只會往安全的方向失敗：最壞的情況是那些紀錄還在。
  //
  // ponytail: 在復原視窗內直接關掉分頁＝取消刪除（安全的方向）。如果有人回報「刪掉的又回來了」，
  // 再加一個 pagehide 時用預先取好的 header 送 keepalive DELETE。
  function deferDelete(key: string, label: string, hide: () => () => void, send: () => Promise<string | null>, symbol: string) {
    const restore = hide()
    let undone = false
    const instance = undoToast(`已刪除 ${label}`, () => {
      undone = true
      restore()
    }, async () => {
      // 逾時、Esc、或離開頁面時的 flush 都走到這裡——只有一條送出 DELETE 的路
      pendingDeletes.delete(key)
      if (undone) return
      const failure = await send()
      if (failure === null) {
        await refreshAfterWrite(symbol)
      } else {
        restore()
        showErrorMessage(`刪除 ${label} 失敗：${failure}紀錄仍保留。`)
      }
    }, 'holdings')
    pendingDeletes.set(key, () => instance.close())
  }

  // 寫入失敗的原因，接在句子中間（2026-12-03）：原本一律寫「暫時無法連線」，業務中台回了錯誤也這麼說（匯入檔有 ETN 時回英文的 404），
  // 讓人以為是自己的網路。沒拿到回應才是連不上，其他是我們這邊沒處理成功
  const failureCause = (error: unknown) => (['offline', 'network'].includes(classifyApiError(error).kind) ? '暫時連不上網站，' : '很抱歉，我們的系統這次沒有處理成功，')

  // null ＝ 成功；字串 ＝ 給使用者看的失敗原因。
  async function sendDelete(path: string): Promise<string | null> {
    try {
      await request(path, { method: 'DELETE' })
      return null
    } catch (error) {
      // 404：已經不在了——對刪除來說那就是想要的結果。
      if (businessErrorStatus(error) === 404) return null
      if (businessErrorCode(error) === LEDGER_OVERSOLD) return `刪掉這筆買進會讓之後的賣出超過當時持有的股數，`
      devWarn('holdings', `DELETE ${path} failed`, error)
      return failureCause(error)
    }
  }

  // 刪除一檔持股＝刪除那個代號底下的所有交易（DELETE /holdings/:symbol?portfolioId=，帳戶必填）。全部帳戶模式下就是每個帳戶各刪一次
  //（那個帳戶沒有這一檔時業務中台照樣成功）。
  // 沒持有這一檔的帳戶回 404（業務中台）：sendDelete 把 404 當成功，所以迴圈照樣往下，不算刪除失敗
  async function sendRemoveHolding(symbol: string): Promise<string | null> {
    const ids = selected.value ? [selected.value.id] : portfolios.value.map(portfolio => portfolio.id)
    for (const portfolioId of ids) {
      const failure = await sendDelete(`/holdings/${encodeURIComponent(symbol)}?portfolioId=${encodeURIComponent(portfolioId)}`)
      if (failure) return failure
    }
    return null
  }

  function removeHolding(holding: Holding, label: string) {
    deferDelete(`holding:${holding.symbol}`, `${label} 的所有交易紀錄`, () => {
      const index = holdings.value.findIndex(item => item.symbol === holding.symbol)
      holdings.value = holdings.value.filter(item => item.symbol !== holding.symbol)
      return () => {
        const next = [...holdings.value]
        next.splice(Math.min(index, next.length), 0, holding)
        holdings.value = next
      }
    }, () => sendRemoveHolding(holding.symbol), holding.symbol)
  }

  // ---- 可能重複的交易（業務中台 b6a6990，2026-11-24，使用者「怎麼去重複」）----
  // 讀不到回 null（頁面不畫那一行）；全部帳戶時不帶 portfolioId
  async function fetchDuplicates(): Promise<DuplicateGroup[] | null> {
    try {
      return (await request<{ entries: DuplicateGroup[] }>('/transactions/duplicates', { query: scopeQuery.value })).entries ?? []
    } catch (error) {
      devWarn('holdings', 'GET /transactions/duplicates unavailable', error)
      return null
    }
  }

  // 一次刪好幾筆（POST /transactions/bulk-delete，全刪或全不刪）：同單筆刪除，先藏起來、10 秒後才送
  async function sendBulkDelete(ids: string[]): Promise<string | null> {
    try {
      await request('/transactions/bulk-delete', { method: 'POST', body: { ids } })
      await reloadLoadedTransactions()
      return null
    } catch (error) {
      if (businessErrorStatus(error) === 422) return '刪掉這些交易會讓之後的賣出超過當時持有的股數，'
      if (businessErrorStatus(error) === 404) return '有幾筆交易已經不在了，請重新整理後再試；'
      devWarn('holdings', 'POST /transactions/bulk-delete failed', error)
      return failureCause(error)
    }
  }

  function removeTransactions(ids: string[], label: string, hide: () => () => void) {
    deferDelete(`transactions:${ids.join(',')}`, label, hide, () => sendBulkDelete(ids), '')
  }

  // 刪除一筆交易。伺服器會重跑整段：刪掉一筆買進可能讓之後的賣出變成賣超，那時回 400、紀錄保留。
  function removeTransaction(transaction: Transaction, label: string) {
    deferDelete(`transaction:${transaction.id}`, label, () => {
      const list = transactions.value[transaction.symbol]
      if (!Array.isArray(list)) return () => {}
      transactions.value = { ...transactions.value, [transaction.symbol]: list.filter(item => item.id !== transaction.id) }
      return () => {
        transactions.value = { ...transactions.value, [transaction.symbol]: list }
      }
    }, () => sendDelete(`/transactions/${transaction.id}`), transaction.symbol)
  }

  // ---- 匯入券商成交明細（POST /transactions/import，業務中台 f3388fd） ----
  //
  // 一次全寫或全不寫；以 (source, externalRef) 去重，所以重匯有重疊期間的檔案是安全的。dryRun 跑同一套
  // 驗證但不寫入，預覽畫面的持股就是它算的——前端不另寫一份 replay。
  // 去重、期初部位、賣超檢查都只看 portfolioId 那個帳戶（業務中台）：同一份檔案可以分別匯進兩個帳戶
  // skipManualMatches（2026-11-24）：true 時跟手動交易對上的列不寫（使用者選的「不匯入這幾筆」）；false 兩筆都留
  async function importTrades(portfolioId: string, source: string, trades: ImportedTrade[], openingPositions: OpeningPosition[], dryRun: boolean, skipManualMatches = true): Promise<ImportOutcome> {
    try {
      // 同 saveTransaction；預覽也先送出，預覽的帳本才是匯入時那一份
      await commitUndoToasts('holdings')
      const result = await request<ImportResult>('/transactions/import', {
        method: 'POST',
        body: {
          portfolioId,
          source,
          dryRun,
          skipManualMatches,
          openingPositions,
          transactions: trades.map(({ externalRef, tradeDate, symbol, action, quantity, price, fee, tax, costUnknown }) => ({ externalRef, tradeDate, symbol, action, quantity, price, fee, tax, ...(costUnknown ? { costUnknown } : {}) }))
        }
      })
      if (!dryRun) {
        await Promise.all([reloadAfterWrite(), reloadLoadedTransactions()])
        if (result.importId) announceImport(result.importId, result.insertedCount)
      }
      return { kind: 'ok', result }
    } catch (error) {
      // shortfalls 在回應主體最上層（problem+json 的延伸欄位）
      const data = (error as { data?: { shortfalls?: ImportShortfall[] } }).data
      if (businessErrorCode(error) === LEDGER_SHORTFALL && Array.isArray(data?.shortfalls)) return { kind: 'shortfalls', shortfalls: data.shortfalls }
      return { kind: 'failed', message: transactionLimitText(error, '匯入') ?? describeBusinessError(error) ?? `${failureCause(error)}請稍後再試` }
    }
  }

  // ponytail: 撤銷只在匯入後的提示裡（10 秒）。之後要撤銷就得逐檔刪除；有人需要再在交易紀錄依 importId 加一顆鈕。
  function announceImport(importId: string, inserted: number) {
    undoToast(`已匯入 ${groupThousands(inserted)} 筆交易`, async () => {
      try {
        const response = await request<{ deletedCount: number }>(`/transactions/import/${importId}`, { method: 'DELETE' })
        ElMessage.success(`已撤銷這次匯入（${groupThousands(response.deletedCount)} 筆）`)
      } catch (error) {
        showErrorMessage(businessErrorCode(error) === LEDGER_SHORTFALL
          ? '無法撤銷：撤銷會讓之後手動記的賣出超過持有股數，所以一筆都沒有刪除。請先刪掉那幾筆手動交易。'
          : '撤銷失敗，這次匯入的交易仍保留')
      }
      await Promise.all([reloadAfterWrite(), reloadLoadedTransactions()])
    }, () => {})
  }

  // 清除全部持股與交易紀錄（使用者 2026-10-05 要求「一個按鈕清除所有持股明細」）。跟其他刪除一樣是
  // 延後送出、可以復原，不跳確認視窗（使用者先前定的刪除規則）。
  //
  // 一個請求、一個資料庫交易：`DELETE /transactions?all=true`（業務中台 99ba0ca）會刪掉這個使用者的每一筆
  // 交易，包括期初部位與匯入的列，所以已出清、只剩紀錄的代號也一起清掉。少了 `all=true` 會回 400——
  // 那是 業務中台 的保險：`/transactions/` 帶尾斜線也會落到這條路由，空字串 id 不能清掉整本帳。
  // 帳戶（2026-10-19）：只清一個帳戶（業務中台的 portfolioId 必填）。全部帳戶又不只一個時頁面不提供這顆按鈕（writeTarget 是 null）
  function clearAll() {
    const portfolioId = writeTarget.value?.id
    if (!portfolioId) return
    const savedHoldings = holdings.value
    const savedTransactions = transactions.value
    let undone = false
    holdings.value = []
    transactions.value = {}
    const instance = undoToast('已清除全部持股與交易紀錄', () => {
      undone = true
      holdings.value = savedHoldings
      transactions.value = savedTransactions
    }, async () => {
      pendingDeletes.delete(CLEAR_ALL_KEY)
      if (undone) return
      const failure = await sendClearAll(portfolioId)
      await reloadAfterWrite()
      if (failure) showErrorMessage(failure)
    }, 'holdings')
    pendingDeletes.set(CLEAR_ALL_KEY, () => instance.close())
  }

  // null ＝ 全部清掉；字串 ＝ 給使用者看的失敗說明。
  async function sendClearAll(portfolioId: string): Promise<string | null> {
    try {
      await request('/transactions', { method: 'DELETE', query: { all: 'true', portfolioId } })
      return null
    } catch (error) {
      devWarn('holdings', 'DELETE /transactions?all=true failed', error)
      return `清除失敗：${failureCause(error)}資料仍保留。`
    }
  }

  // ---- 自訂欄位 ----

  // undefined ＝ 讀不到；null ＝ 這個帳號從來沒存過（套用預設範例）；[] ＝ 使用者把欄位全部刪了。三者不同。
  async function fetchColumns(): Promise<HoldingColumn[] | null | undefined> {
    try {
      const response = await request<{ holdingColumns: { columns: HoldingColumn[] | null } }>('/users/me/holding-columns')
      return response.holdingColumns?.columns ?? null
    } catch (error) {
      devWarn('holdings', 'GET /users/me/holding-columns unavailable', error)
      return undefined
    }
  }

  async function saveColumns(columns: HoldingColumn[]): Promise<SaveColumnsResult> {
    try {
      await request('/users/me/holding-columns', { method: 'PUT', body: { columns } })
      return { ok: true }
    } catch (error) {
      // 欄位數是訂閱方案的「廣度」分級：超過上限回 403 code quota_exceeded（業務中台 38cf8dc）。看 code 不看狀態碼——
      // 403 也可能是別的原因；上限本身從 entitlement 讀，不從訊息解析。
      if (businessErrorCode(error) === 'quota_exceeded') return { ok: false, reason: 'quota', message: describeBusinessError(error) }
      devWarn('holdings', 'PUT /users/me/holding-columns failed', error)
      return { ok: false, reason: 'failed', message: describeBusinessError(error) }
    }
  }

  // 離開頁面＝確定刪除：把所有還開著的復原提示關掉，各自的 onClose 會送出 DELETE。
  onBeforeUnmount(() => {
    for (const flush of pendingDeletes.values()) flush()
  })

  return {
    holdings, pending, loadFailed, market, quotesFailed, etfWindow, transactions, marketYield, ledgerVersion,
    load, reloadAfterWrite, ensureLoaded, clear, loadQuotes, loadTransactions, saveTransaction, removeHolding, removeTransaction, removeTransactions, fetchDuplicates, importTrades, clearAll, fetchRealized, fetchDividends, fetchTraits, fetchPerformance, fetchRisk, fetchColumns, saveColumns
  }
}
