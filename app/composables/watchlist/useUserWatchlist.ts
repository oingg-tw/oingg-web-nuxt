// 業務中台 的 GET/POST/DELETE /watchlist（契約 2026-09-28 向 業務中台 取得並實測確認；在那之前我們從沒接過它，
// 使用者加進去的股票重新整理就不見）。
//
// 形狀跟 pinnedMetricSlugs 那種「整份取代的使用者設定」不一樣，不能照搬 useStockPinnedMetricsSync：
//   - 每一筆有自己的 UUID，刪除是 DELETE /watchlist/{uuid}，不是 /watchlist/{symbol}——前端必須保留 id。
//   - 新增是單筆 POST，沒有整份取代；**不是冪等**：重複加入回 409，未知代號回 404（業務中台寫入前先對證券清單查一次；當時是跟 analysis-ts 查報價）。
// 配額不要硬編碼：GET /billing/entitlement 的 quotas.watchlistItems 是唯一權威（null = 無限）。業務中台 2026-09-28 實測回報那個
// 上限**目前沒有被強制**（enforceQuota 漏掛在 watchlist），補上之後會回 403 code: "quota_exceeded"，這裡已經準備好那條路。
export interface UserWatchlistItem {
  id: string
  // 哪一組清單（2026-10-19 多組觀察清單，業務中台 e987bb2）
  watchlistId: string
  symbol: string
  note: string | null
}

// 一組清單（GET／POST／PATCH／DELETE /watchlists）。沒有任何一組時業務中台回 []、不自動建，第一次加入時前端先建「我的觀察清單」。
export interface Watchlist {
  id: string
  name: string
}

const toWatchlist = ({ id, name }: Watchlist): Watchlist => ({ id, name })

// 整批建立的結果（POST /watchlists 帶 symbols）：lists＝組數額度；items＝檔數額度，room＝還能加幾檔
export type CreateWithItemsResult =
  | { ok: true; watchlist: Watchlist; items: UserWatchlistItem[]; skipped: string[] }
  | { ok: false; reason: 'duplicate' | 'lists' | 'failed' }
  | { ok: false; reason: 'items'; room: number }

// 建立、改名的結果：duplicate＝同名（409，檢查在額度之前）；invalid＝名稱 1～20 字以外（400）；quota＝FREE 3 組（403 quota_exceeded）
export type WatchlistNameResult = { ok: true; watchlist: Watchlist } | { ok: false; reason: 'duplicate' | 'invalid' | 'quota' | 'failed' }

export type AddWatchlistResult =
  | { ok: true; item: UserWatchlistItem }
  // duplicate：後端已經有了，本地照樣顯示；unknown：代號不存在，要把本地那一筆收回去
  | { ok: false; reason: 'duplicate' | 'unknown' | 'quota' | 'offline' }

// 同步失敗不彈錯誤訊息（跟主題偏好同一個理由）：本地已經改好了，失敗只代表這一次沒存到帳號，下一次成功的同步會蓋回去。
// 加入／刪除的**語意性**失敗（重複、代號不存在、超過配額）另外由回傳值表達，那些要讓使用者知道。
export function useUserWatchlist() {
  const currentUser = useCurrentUser()
  const authedFetch = useAuthedFetch()

  // undefined = 這次根本沒問到（未登入／網路或驗證失敗），呼叫端要保留本地狀態不動；
  // 空陣列 = 問到了而且帳號裡真的沒有東西，那是可以直接套用的答案。這兩件事分開，
  // 是因為把前者當成後者會在一次網路失敗之後清空使用者的清單。
  async function fetchWatchlist(): Promise<UserWatchlistItem[] | undefined> {
    if (!currentUser.value) return undefined
    try {
      // entries：2026-11-16 詞彙檢核前叫 items。回應裡沒有這份清單（例如又改了名）算沒問到，不當成空清單：當成空的會把清單清掉
      const response = await authedFetch<{ entries?: UserWatchlistItem[] }>('/watchlist')
      return Array.isArray(response.entries) ? response.entries : undefined
    } catch (error) {
      devWarn('user-watchlist', 'GET /watchlist failed', error)
      return undefined
    }
  }

  async function addToWatchlist(watchlistId: string, symbol: string): Promise<AddWatchlistResult> {
    if (!currentUser.value) return { ok: false, reason: 'offline' }
    try {
      const response = await authedFetch<{ item: UserWatchlistItem }>('/watchlist', { method: 'POST', body: { watchlistId, symbol } })
      return { ok: true, item: response.item }
    } catch (error) {
      const status = businessErrorStatus(error)
      if (status === 409) return { ok: false, reason: 'duplicate' }
      if (status === 404) return { ok: false, reason: 'unknown' }
      // 看 code 不看狀態碼：403 不一定是額度
      if (businessErrorCode(error) === 'quota_exceeded') return { ok: false, reason: 'quota' }
      devWarn('user-watchlist', 'POST /watchlist failed', error)
      return { ok: false, reason: 'offline' }
    }
  }

  async function removeFromWatchlist(id: string): Promise<boolean> {
    if (!currentUser.value) return false
    try {
      await authedFetch(`/watchlist/${id}`, { method: 'DELETE' })
      return true
    } catch (error) {
      // 404 代表那一筆已經不在了——對「刪除」來說那就是想要的結果，不算失敗。
      if (businessErrorStatus(error) === 404) return true
      devWarn('user-watchlist', 'DELETE /watchlist/{id} failed', error)
      return false
    }
  }

  // 一次清空一組（清單本身留著）。兩個參數都要，少了回 400（業務中台的保險，同 DELETE /transactions?all=true）
  async function removeAllFromWatchlist(watchlistId: string): Promise<boolean> {
    if (!currentUser.value) return false
    try {
      await authedFetch('/watchlist', { method: 'DELETE', query: { all: 'true', watchlistId } })
      return true
    } catch (error) {
      // 404：這一組已經在別處刪掉了，結果一樣
      if (businessErrorStatus(error) === 404) return true
      devWarn('user-watchlist', 'DELETE /watchlist?all=true failed', error)
      return false
    }
  }

  // ---- 清單本身（/watchlists）----
  async function fetchWatchlists(): Promise<Watchlist[] | undefined> {
    if (!currentUser.value) return undefined
    try {
      const response = await authedFetch<{ watchlists: Watchlist[] }>('/watchlists')
      return (response.watchlists ?? []).map(toWatchlist)
    } catch (error) {
      devWarn('user-watchlist', 'GET /watchlists failed', error)
      return undefined
    }
  }

  async function saveWatchlistName(name: string, id?: string): Promise<WatchlistNameResult> {
    if (!currentUser.value) return { ok: false, reason: 'failed' }
    try {
      const response = id
        ? await authedFetch<{ watchlist: Watchlist }>(`/watchlists/${id}`, { method: 'PATCH', body: { name } })
        : await authedFetch<{ watchlist: Watchlist }>('/watchlists', { method: 'POST', body: { name } })
      return { ok: true, watchlist: toWatchlist(response.watchlist) }
    } catch (error) {
      const status = businessErrorStatus(error)
      if (status === 409) return { ok: false, reason: 'duplicate' }
      if (status === 400) return { ok: false, reason: 'invalid' }
      if (businessErrorCode(error) === 'quota_exceeded') return { ok: false, reason: 'quota' }
      devWarn('user-watchlist', 'POST/PATCH /watchlists failed', error)
      return { ok: false, reason: 'failed' }
    }
  }

  // 一次建好整批（POST /watchlists 帶 symbols，業務中台 670db40；從檔案匯入用）：清單與項目同一個交易、照 symbols 的順序，不在總表的跳過（skipped）。
  // 額度整批算：放不下就 403、什麼都不建，resource／limit／used 在 problem+json 的頂層
  async function createWatchlistWithItems(name: string, symbols: string[]): Promise<CreateWithItemsResult> {
    if (!currentUser.value) return { ok: false, reason: 'failed' }
    try {
      // watchlistItems：業務中台詞彙統一改的名（2026-11-24；舊名 items 同日 13:37 拿掉）
      const response = await authedFetch<{ watchlist: Watchlist; watchlistItems: UserWatchlistItem[]; skipped: string[] }>('/watchlists', {
        method: 'POST',
        body: { name, symbols }
      })
      return { ok: true, watchlist: toWatchlist(response.watchlist), items: response.watchlistItems ?? [], skipped: response.skipped ?? [] }
    } catch (error) {
      if (businessErrorStatus(error) === 409) return { ok: false, reason: 'duplicate' }
      if (businessErrorCode(error) === 'quota_exceeded') {
        const data = (error as { data?: { resource?: string; limit?: number; used?: number } }).data
        return data?.resource === 'watchlistItems' ? { ok: false, reason: 'items', room: Math.max(0, (data.limit ?? 0) - (data.used ?? 0)) } : { ok: false, reason: 'lists' }
      }
      devWarn('user-watchlist', 'POST /watchlists with symbols failed', error)
      return { ok: false, reason: 'failed' }
    }
  }

  async function deleteWatchlist(id: string): Promise<boolean> {
    if (!currentUser.value) return false
    try {
      await authedFetch(`/watchlists/${id}`, { method: 'DELETE' })
      return true
    } catch (error) {
      if (businessErrorStatus(error) === 404) return true
      devWarn('user-watchlist', 'DELETE /watchlists/{id} failed', error)
      return false
    }
  }

  // ids 要剛好是自己全部清單的 id（否則 400 reorder_mismatch）
  async function reorderWatchlists(ids: string[]): Promise<boolean> {
    if (!currentUser.value) return false
    try {
      await authedFetch('/watchlists/reorder', { method: 'POST', body: { ids } })
      return true
    } catch (error) {
      devWarn('user-watchlist', 'POST /watchlists/reorder failed', error)
      return false
    }
  }

  // PATCH /watchlist/{id} { note }（業務中台 既有端點，2026-10-06 讀原始碼確認；只能改 note）。null ＝ 清空。
  // 跟加入不同，這裡失敗要讓使用者知道：備註是使用者打的字，靜默沒存到就是弄丟了。
  async function updateNote(id: string, note: string | null): Promise<boolean> {
    if (!currentUser.value) return false
    try {
      await authedFetch(`/watchlist/${id}`, { method: 'PATCH', body: { note } })
      return true
    } catch (error) {
      devWarn('user-watchlist', 'PATCH /watchlist/{id} failed', error)
      return false
    }
  }

  return { fetchWatchlist, addToWatchlist, removeFromWatchlist, removeAllFromWatchlist, updateNote, fetchWatchlists, saveWatchlistName, createWatchlistWithItems, deleteWatchlist, reorderWatchlists }
}
