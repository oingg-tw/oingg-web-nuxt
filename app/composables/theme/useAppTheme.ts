// The parameters that drive the whole site's look — see the comment block at the top
// of theme.css for how each combination maps to actual CSS. Casing/values match the real
// 業務中台 contract exactly on purpose — no translation layer between what the API sends and
// what's stored here (see useUserTheme.ts for the actual GET/PUT calls, wired in below).
//
// 業務中台 contract as of 2026-08-31 (confirmed live with them, replacing an earlier combined
// PUT that no longer exists): GET /users/me/theme returns all three fields together
// ({ mode, accentColor, marketColorConvention }); each has its own separate PUT —
// /users/me/theme/mode, /users/me/theme/accent-color, /users/me/theme/market-color-convention
// — body is just that one field, required. GOLD is live in their accentColor enum and is now
// their own default for never-set accounts (an explicit prior BLUE choice is left alone).
// ACCESSIBLE is live in their marketColorConvention enum too — they only ever store the key,
// #648FFF/#FE6100 stay defined entirely on this side.
//
// `ThemeColor` is a closed set of pre-approved, contrast-verified keys (never an arbitrary
// hex from the backend) — all seven now have real, contrast-verified CSS values for BOTH
// dark and light mode (see theme.css's html.dark[data-theme-color='...'] and
// html:not(.dark)[data-theme-color='...'] blocks). RED/GREEN sit in the same hue family as
// this app's fixed price-up/down colors (--el-color-danger/success) — accepted as a real
// but non-blocking tradeoff (see theme.css's own comment for the reasoning), not excluded.
export type ThemeMode = 'LIGHT' | 'DARK' | 'SYSTEM'
export type ThemeColor = 'GOLD' | 'BLUE' | 'GREEN' | 'PURPLE' | 'ORANGE' | 'RED' | 'TEAL'

// Which color means "price went up" — Taiwan/most of Asia reads red as up, green as down;
// the US/Europe read it the other way round. See theme.css's --price-up-color/
// --price-down-color for how components actually consume this — they were never meant to
// hardcode --el-color-danger/success directly for an "up"/"down" class in the first place.
//
// 'ACCESSIBLE' is a third, independent option — not a variant of ASIA or WESTERN — built
// from docs/ui-ux/色盲友善股票介面設計.md's recommended IBM blue/orange pair (also independently
// recommended in docs/Dark-Mode Homepage Design Guide .md for the same CVD reasons; Bloomberg
// uses the same blue/red-family swap in its own CVD mode). Deliberately its own palette
// rather than a config of ASIA/WESTERN's red/green, since no amount of red/green retuning
// clears the red-green confusion line for protanopia/deuteranopia (~8% of men) — see that
// doc's "混淆線" section. Contrast re-verified against this app's actual dark surfaces
// (#121212/#1e1e1e/#2a2a2a, not the doc's own #131722 reference bg) — both colors clear
// 4.5:1 (AA normal text) against page and card, and 3:1 (AA UI/large text) against overlay.
export type MarketConvention = 'ASIA' | 'WESTERN' | 'ACCESSIBLE'

// LIGHT, not DARK — per 首頁.md §4 (2026-09-06 update): "決定預設主題的關鍵原則是session長度而非
// 美學"，正對比極性（深字淺底）在短暫瀏覽情境（如首次造訪的行銷頁）更利可讀與校對，深色留給使用者
// 自己切換。Only affects genuinely first-time visitors — this is the `useCookie` default, used
// only when no 'theme-mode' cookie exists yet; anyone who already has one (including everyone
// who visited under the old DARK default) keeps their own stored value untouched.
const DEFAULT_MODE: ThemeMode = 'LIGHT'
const DEFAULT_COLOR: ThemeColor = 'GOLD'
const DEFAULT_MARKET: MarketConvention = 'ASIA'
const THEME_MODES: readonly ThemeMode[] = ['LIGHT', 'DARK', 'SYSTEM']
const THEME_COLORS: readonly ThemeColor[] = ['GOLD', 'BLUE', 'GREEN', 'PURPLE', 'ORANGE', 'RED', 'TEAL']
const MARKET_CONVENTIONS: readonly MarketConvention[] = ['ASIA', 'WESTERN', 'ACCESSIBLE']

function resolveMode(mode: ThemeMode, prefersDark: boolean): 'LIGHT' | 'DARK' {
  return mode === 'SYSTEM' ? (prefersDark ? 'DARK' : 'LIGHT') : mode
}

// One year — deliberately long-lived. This cookie is what lets a refresh render the right
// theme immediately server-side (see the useHead() call below); it holds only which
// pre-approved enum key was picked, nothing sensitive, so a long expiry has no real downside.
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

// Cookie-backed (not useState) and isomorphic — the whole reason for this is that a cookie
// rides along with the very first server-rendered request, so useHead() below can render the
// CORRECT html attributes in the SSR response itself, before any client JS runs. useState's
// defaults would only ever be right for a guest; every signed-in refresh would render wrong
// defaults first and visibly flip once the client-side GET resolved (this was a real reported
// bug — the flash was especially bad on slow networks/devices, looked broken). A cookie set
// once (on sign-in sync, or on every local change) makes every subsequent request — including
// a hard refresh — start correct with no round-trip and no flash.
export function useAppTheme() {
  const mode = useCookie<ThemeMode>('theme-mode', { default: () => DEFAULT_MODE, maxAge: COOKIE_MAX_AGE, sameSite: 'lax' })
  const color = useCookie<ThemeColor>('theme-color', { default: () => DEFAULT_COLOR, maxAge: COOKIE_MAX_AGE, sameSite: 'lax' })
  const market = useCookie<MarketConvention>('theme-market', { default: () => DEFAULT_MARKET, maxAge: COOKIE_MAX_AGE, sameSite: 'lax' })
  // cookie 是信任邊界：不在清單上的值（舊版本、手改、小寫）會讓 getAccentColor 的查表拿到 undefined，整站 SSR 500
  // （2026-10-08 實測 theme-mode=light）。讀到就改回預設，不往下傳。
  if (!THEME_MODES.includes(mode.value)) mode.value = DEFAULT_MODE
  if (!THEME_COLORS.includes(color.value)) color.value = DEFAULT_COLOR
  if (!MARKET_CONVENTIONS.includes(market.value)) market.value = DEFAULT_MARKET
  // Cookie-backed like the three above (same SSR-correctness reasoning — a layout-width
  // flip after hydration is a much more jarring jump than a color flip, so this needs the
  // no-flash-on-refresh treatment even more). Own key ('layout-full-width'), separate from
  // useContentWidthMode's old localStorage-only key ('oingg-content-width-mode') — this
  // replaces that as the source of truth (see useContentWidthMode.ts, now a thin adapter
  // over this). Default flipped to false (centered) 2026-09-01 per the user's own call —
  // was true (full-width), matching 業務中台's own isFullWidth default at the time for the
  // same "fresh account and fresh device agree" reason; 業務中台 needs to flip theirs to
  // false too, or a freshly-synced account with no saved preference will visibly jump from
  // centered to full-width the moment sign-in resolves. See the message to 業務中台 about this.
  const fullWidth = useCookie<boolean>('layout-full-width', { default: () => false, maxAge: COOKIE_MAX_AGE, sameSite: 'lax' })
  // 系統是不是深色（只有 mode 是 SYSTEM 時用得到）。從 cookie 起算（2026-10-20，使用者：「重新整理的時候會閃動，好像其他畫面也有」）：
  // 原本伺服器與 hydration 一律當成深色、onMounted 才讀 matchMedia——「跟隨系統」又是淺色系統的帳號，每一頁重新整理都先黑一下再變白
  // （dev 量到 1.6 秒）。onMounted 讀到的值寫回 cookie，伺服器下次就畫對；只剩「這台瀏覽器第一次、而且是跟隨系統」會猜一次。
  // useState 才是畫面用的那一份：它跟著 SSR payload 傳到瀏覽器，hydration 跟伺服器看到同一個值，不會 mismatch
  const systemDarkCookie = useCookie<boolean>('theme-system-dark', { default: () => true, maxAge: COOKIE_MAX_AGE, sameSite: 'lax' })
  const prefersDark = useState('app-theme-prefers-dark', () => systemDarkCookie.value !== false)
  // Guards the matchMedia listener + currentUser watcher so they start once per app — first
  // component to mount this, not once per every component that calls useAppTheme() — same
  // pattern as useSystemHealth's own polling-interval guard.
  const applying = useState('app-theme-applying-started', () => false)
  // Guards the server-preference fetch below the same way — once per session, not once per
  // component, and never re-fetched just because currentUser happens to re-emit.
  const syncedFromServer = useState('app-theme-synced-from-server', () => false)

  const currentUser = useCurrentUser()
  const { fetchTheme, putTheme } = useUserTheme()

  // 登入後的 loader 登記（usePostLoginLoader）放在下面有 applying 守門的 onMounted 裡，不放這裡：useAppTheme() 有很多呼叫端
  // （app.vue、appearance.vue…），registerPending() 每次呼叫都建自己的 watcher／計數，在這裡登記會把同一個 GET 算
  // 好幾次。這一次往返真的等 currentUser 解析（見 usePostLoginLoader 的註解，固定計時器不是解法）。
  const themeSyncPending = useState('app-theme-sync-pending', () => false)

  // Windows 的對比佈景主題（forced-colors，2026-12-15）：底色與字由系統畫，網站的深淺只剩 canvas 圖表與 SVG 在用。照網站的設定走，系統選深色
  // 配色時座標軸是黑底深灰字（#66686d 對黑 3.8:1），所以這時一律跟系統那組配色的深淺（prefers-color-scheme 由它決定）。讀者選的那一個
  // （chosenMode，外觀設定頁按下的）不動
  const forcedColors = useState('app-theme-forced-colors', () => false)
  const chosenMode = computed(() => resolveMode(mode.value, prefersDark.value))
  const resolvedMode = computed(() => (forcedColors.value ? resolveMode('SYSTEM', prefersDark.value) : chosenMode.value))

  // Runs on both server and client (unlike the onMounted block below) — this is what actually
  // renders the right theme into the SSR HTML from the cookie, no client JS required for
  // first paint to be correct. Safe to call from every useAppTheme() consumer: every call
  // reads the same cookie-backed refs, so redundant registrations just resolve to the same
  // values rather than fighting each other.
  useHead({
    htmlAttrs: {
      class: computed(() => (resolvedMode.value === 'DARK' ? 'dark' : '')),
      'data-theme-color': color,
      'data-market': market
    }
  })

  onMounted(() => {
    if (applying.value) return
    applying.value = true

    // Registered here, once per app lifetime (guarded by the same applying flag as the
    // currentUser watcher below), not at the top of useAppTheme() — see themeSyncPending's own
    // comment for why registering on every call site would multiply-count the same fetch.
    usePostLoginLoader().registerPending(themeSyncPending)

    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    prefersDark.value = systemDarkCookie.value = mql.matches
    mql.addEventListener('change', event => {
      prefersDark.value = systemDarkCookie.value = event.matches
    })
    const contrast = window.matchMedia('(forced-colors: active)')
    forcedColors.value = contrast.matches
    contrast.addEventListener('change', event => {
      forcedColors.value = event.matches
    })

    // Once, the first time a signed-in user is known — not on every auth-state change, and
    // never for a guest (fetchTheme itself no-ops without a token, but checking here first
    // avoids the pointless call). An account's saved preference intentionally overrides
    // whatever this device was showing pre-login (matches how the rest of this app treats
    // signed-in state as the source of truth over local/guest state).
    watch(
      currentUser,
      async user => {
        if (import.meta.dev) {
          console.log(`[app-theme] currentUser watcher fired: ${user ? `signed in (${user.uid})` : 'signed out'}, syncedFromServer=${syncedFromServer.value}`)
        }
        if (!user || syncedFromServer.value) return
        syncedFromServer.value = true
        themeSyncPending.value = true
        const remote = await fetchTheme()
        themeSyncPending.value = false
        if (import.meta.dev) console.log('[app-theme] GET /users/me/theme returned:', remote)
        if (!remote) return
        // A field can come back null/undefined if the account never set it (e.g.
        // marketColorConvention before this control existed) — never let that stomp the
        // local default with an invalid value.
        // 列舉值：業務中台 2026-11-24 起輸出小寫（詞彙統一），網站裡一律用大寫（佈景的 cookie、比對都是大寫），在這裡換；送出照舊大寫，上游兩種都收
        if (remote.mode) mode.value = remote.mode.toUpperCase() as ThemeMode
        if (remote.accentColor) color.value = remote.accentColor.toUpperCase() as ThemeColor
        if (remote.marketColorConvention) market.value = remote.marketColorConvention.toUpperCase() as MarketConvention
        // Boolean, not string-enum like the three above — a bare truthy check would wrongly
        // skip a legitimate `false`, so this checks the field actually came back as a
        // boolean instead (業務中台 guarantees it always does, never null/undefined, but this
        // stays defensive the same way the others guard against a field that predates them).
        if (typeof remote.isFullWidth === 'boolean') fullWidth.value = remote.isFullWidth
        if (import.meta.dev) {
          console.log(
            `[app-theme] applied from server: mode=${mode.value} color=${color.value} market=${market.value} fullWidth=${fullWidth.value}`
          )
        }
      },
      { immediate: true }
    )
  })

  // Applies locally first (synchronous, so the UI never waits on the network for its own
  // theme change), then persists in the background if signed in — a failed PUT here leaves
  // this device showing the right thing regardless, just unsaved to the account until the
  // next successful sync (see useUserTheme.ts's own warn() for why this doesn't surface a
  // toast).
  function setMode(next: ThemeMode) {
    mode.value = next
    if (currentUser.value) putTheme('mode', { mode: next })
  }

  function setColor(next: ThemeColor) {
    color.value = next
    if (currentUser.value) putTheme('accent-color', { accentColor: next })
  }

  function setMarket(next: MarketConvention) {
    market.value = next
    if (currentUser.value) putTheme('market-color-convention', { marketColorConvention: next })
  }

  function setFullWidth(next: boolean) {
    fullWidth.value = next
    if (currentUser.value) putTheme('full-width', { isFullWidth: next })
  }

  return { mode, color, market, fullWidth, chosenMode, resolvedMode, setMode, setColor, setMarket, setFullWidth }
}
