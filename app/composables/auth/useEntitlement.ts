// 這個帳號目前的方案與額度（GET /billing/entitlement，業務中台）。2026-10-06「完善付費方案」：使用者決定只有
// 免費＋專業版、價格等定價研究、這一輪不收款。
//
// 方案只能差在「能追蹤／儲存多少」（觀察清單檔數、組數與持股帳戶，2026-12-23 使用者定案）——個股分析、篩選結果、歷史長度、匯出、資料來源永遠不鎖
// （投信投顧法，conductor docs 09 與 Preset §2.2；業務中台也照這條做）。這裡只讀額度，不鎖內容。
//
// null ＝ 還沒問到或未登入；quotas 裡的 null ＝ 不限。

export type QuotaResource = 'watchlistItems' | 'watchlists' | 'portfolios' | 'screenerPresets' | 'columnPresets'

// 每一種額度的名稱與單位：個人資料頁的用量表、方案對照表（SharedPlanCompare）、額度彈窗（AppQuotaDialog）共用。
// 觀察清單組數與持股帳戶 2026-10-24 補上（業務中台 的 plans／entitlement／usage 早就有這兩項，這裡漏了）。
// 篩選與欄位組合是三組篩選合計（業務中台 84112d8），名稱要說清楚，不然在 ETF 這邊被擋的人會以為自己只建了一組。
// 持股欄位（customHoldingColumnCount）2026-12-21 跟 /holdings/columns 一起拿掉：業務中台照樣會回，網站不列
// same：每個帳號都一樣多，不分方案（業務中台 2026-12-23）
export const QUOTA_ROWS: readonly { resource: QuotaResource; label: string; unit: string; same?: boolean }[] = [
  { resource: 'watchlistItems', label: '觀察清單', unit: '檔' },
  { resource: 'watchlists', label: '觀察清單組數', unit: '組' },
  { resource: 'portfolios', label: '持股帳戶', unit: '個' },
  { resource: 'screenerPresets', label: '我的篩選（普通股、特別股、ETF 合計）', unit: '組', same: true },
  { resource: 'columnPresets', label: '欄位組合（普通股、特別股、ETF 合計）', unit: '組', same: true }
]

// 付費方案的名稱（2026-12-22，原本叫專業版；投顧法檢查：付費只差能存多少，名字要讓人一看就知道買的是空間，不是更好的分析）
export const PAID_PLAN_NAME = '大容量版'

// 業務中台 quotas 與 usage 的鍵（2026-11-16 詞彙檢核：數量用 Count 結尾）。額度 403 不帶這個名字，網站自己知道擋的是哪一種，所以只在讀這兩個物件時換
export const QUOTA_COUNT_KEY = {
  watchlistItems: 'watchlistItemCount',
  watchlists: 'watchlistCount',
  portfolios: 'portfolioCount',
  screenerPresets: 'screenerPresetCount',
  columnPresets: 'columnPresetCount'
} as const satisfies Record<QuotaResource, string>
export type QuotaCounts<T> = Partial<Record<(typeof QUOTA_COUNT_KEY)[QuotaResource], T>>

// undefined ＝ 不知道（沒問到）；null ＝ 不限
export const quotaLimitText = (value: number | null | undefined, unit: string) =>
  value === undefined ? '－' : value === null ? '不限' : `${value} ${unit}`

export interface Entitlement {
  tier: 'FREE' | 'PRO'
  // subscription：付費中；trial：註冊後 14 天的專業版反向試用；allowlist：開發用；none：免費版
  source: 'subscription' | 'trial' | 'allowlist' | 'none'
  status: string | null
  currentPeriodEndsAt: string | null
  trialEndsAt: string | null
  renewalMode: 'AUTOMATIC' | 'MANUAL' | null
  quotas: QuotaCounts<number | null>
  // 目前用量，跟額度檢查同一個算法（業務中台 79b4d81）
  usage: QuotaCounts<number>
}

export function useEntitlement() {
  const entitlement = useState<Entitlement | null>('billing-entitlement', () => null)
  // 讀不到（2026-10-11）：交給全站讀取失敗彈窗（useEntitlementSync 從 app.vue 掛）；4xx 照舊當不知道、不報
  const entitlementFailure = useState<unknown>('billing-entitlement-failure', () => null)
  const currentUser = useCurrentUser()
  const authedFetch = useAuthedFetch()

  async function refresh(): Promise<void> {
    if (!currentUser.value) {
      entitlement.value = null
      entitlementFailure.value = null
      return
    }
    try {
      const raw = await authedFetch<Entitlement>('/billing/entitlement')
      // 列舉值：業務中台 2026-11-24 起輸出小寫（詞彙統一），網站裡一律用大寫（佈景的 cookie、比對都是大寫），在這裡換；送出照舊大寫，上游兩種都收
      entitlement.value = { ...raw, tier: raw.tier.toUpperCase() as Entitlement['tier'] }
      entitlementFailure.value = null
    } catch (error) {
      // 問不到就當不知道（null）：不擋使用者，伺服器的 403 仍是最後一道
      devWarn('entitlement', 'GET /billing/entitlement unavailable', error)
      entitlementFailure.value = classifyApiError(error).kind === 'client' ? null : error
    }
  }

  const isTrial = computed(() => entitlement.value?.source === 'trial')
  // 試用剩幾天：以台北的日曆日計（到期那天算 0 天＝今天最後一天）
  const trialDaysLeft = computed(() => {
    const end = entitlement.value?.trialEndsAt
    if (!end) return null
    return Math.max(0, Math.ceil((new Date(end).getTime() - Date.now()) / 86_400_000))
  })
  // undefined ＝ 不知道（沒問到）；null ＝ 不限；數字 ＝ 上限
  const quotaOf = (resource: QuotaResource): number | null | undefined =>
    entitlement.value ? entitlement.value.quotas[QUOTA_COUNT_KEY[resource]] ?? null : undefined

  return { entitlement, entitlementFailure, refresh, isTrial, trialDaysLeft, quotaOf }
}

// 登入時：先 GET /users/me，再 GET /billing/entitlement。
//
// **GET /users/me 是建立 User 列的唯一入口**，而 14 天專業版試用是從 User.createdAt 起算——前端在
// 2026-10-06 之前從沒呼叫過它（只打 /users/me/* 子路徑），業務中台 實測新帳號因此一直是免費版，等於沒有人
// 拿得到試用。這支同時修好那件事。
//
// 跟其他同步一樣從 app.vue 呼叫，watcher 不綁在元件上（useAppOnce）。
export function useEntitlementSync() {
  useAppOnce('entitlement-sync', () => {
    const { entitlement, entitlementFailure, refresh } = useEntitlement()
    watchLoadFailure('billing-entitlement', () => entitlementFailure.value, refresh, { scope: 'section' })
    const authedFetch = useAuthedFetch()
    const currentUser = useCurrentUser()
    const authResolved = useAuthResolved()
    const pending = useState('entitlement-sync-pending', () => false)
    const inboxUnseen = useInboxUnseen()
    usePostLoginLoader().registerPending(pending)

    watch(
      [authResolved, () => currentUser.value?.uid ?? null],
      async ([resolved, uid]) => {
        if (!resolved) return
        if (!uid) {
          entitlement.value = null
          entitlementFailure.value = null
          inboxUnseen.value = 0
          return
        }
        pending.value = true
        try {
          // 同一支也帶回站內信的未讀數（2026-11-16，見 useInboxUnseen）
          const me = await authedFetch<{ user?: { unseenInboxCount?: number } }>('/users/me')
          inboxUnseen.value = me.user?.unseenInboxCount ?? 0
        } catch (error) {
          devWarn('entitlement', 'GET /users/me (provisioning) failed', error)
        }
        await refresh()
        pending.value = false
      },
      { immediate: true }
    )
  })
}
