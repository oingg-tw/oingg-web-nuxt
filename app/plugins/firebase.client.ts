import { initializeApp } from 'firebase/app'
import { getAuth, onIdTokenChanged, type User } from 'firebase/auth'

export default defineNuxtPlugin((nuxtApp) => {
  const { firebase: firebaseConfig } = useRuntimeConfig().public

  if (!firebaseConfig.apiKey) return // 靜態輸出的網站（scripts/sites/export.mjs）沒有登入
  const app = initializeApp(firebaseConfig)
  const auth = getAuth(app)
  // 驗證信、重設密碼信與 Google 登入視窗用中文（2026-12-28；不設就照專案的預設，是英文）
  auth.languageCode = 'zh-TW'
  // GA：本機開發（pnpm dev）不送，自己點來點去和 Playwright 檢查都不該算進流量（使用者 2026-10-16）；部署的建置照送，ID 跟環境走。
  // 2026-12-28 起直接載 gtag.js，只要一個評估 ID：firebase/analytics 會拿登入那個專案的 appId 去問設定，登入換到別的專案，統計就跟著走了。
  // 等頁面接手完成、瀏覽器閒下來才載（onNuxtReady）：gtag 的下載與執行不擠在第一個畫面之前（2026-10-16 DEV 的 Lighthouse，手機每頁約 130 ms）
  // 2026-10-18 起還要使用者按過「接受」（useAnalyticsConsent，橫幅在 AppConsentBanner）；當下才按的，按了就載
  // 撤回（拒絕，或頁尾「Cookie 設定」清掉選擇）時已經載入的 GA 要停（ga-disable-<ID>，gtag.js 每次送之前都看）：只清 cookie 的話，
  // 同一個分頁裡 GA 下一次送出又會放回去（2026-11-09）
  // 網址本身就是鑰匙的頁一律不送（2026-12-22，管理站台校閱隱私權政策時發現，DEV 上量到 page_view 帶著）：分享連結的代碼、信件標頭退訂的 ?t=、
  // LINE 回呼的 code。離開這幾頁之後才載或恢復。新的這種頁要加進 SECRET_URL
  // 2026-12-29 起每換一頁都送一次 page_view（使用者：「要 這樣才可以追用戶輪廓」；原本只有每次造訪的第一頁，gtag.js 不知道站內換頁）。
  // 網址只留路徑與廣告來源（utm_、gclid）：清單、帳戶的代號與篩選條件都在參數裡，隱私權政策寫了不傳帳號與持股資料。
  // GA 後台「加強型評估」的「瀏覽器記錄事件」要維持關著，開了會重複算
  const SECRET_URL = /^\/(share|newsletter|auth)\//
  const { consent, asks } = useAnalyticsConsent()
  if (asks) {
    const router = useRouter()
    const { measurementId } = firebaseConfig
    const page = window as unknown as Record<string, unknown> & { dataLayer?: unknown[] }
    let path = ''
    let loaded = false
    let allowed = false
    const queue = page.dataLayer ??= []
    // gtag.js 只認 arguments 物件，換成陣列它不會執行
    // eslint-disable-next-line prefer-rest-params
    function gtag(..._args: unknown[]) { queue.push(arguments) }
    const pageView = () => {
      if (!allowed) return
      const url = new URL(location.href)
      url.search = new URLSearchParams([...url.searchParams].filter(([key]) => /^(utm_|gclid$)/.test(key))).toString()
      url.hash = ''
      // set：同一頁之後的事件也用這個網址
      gtag('set', { page_location: url.href, page_title: document.title })
      gtag('event', 'page_view')
    }
    const follow = () => {
      allowed = consent.value === 'granted' && !SECRET_URL.test(path)
      page[`ga-disable-${measurementId}`] = !allowed
      if (!allowed || loaded) return
      loaded = true
      gtag('js', new Date())
      gtag('config', measurementId, { send_page_view: false })
      const script = document.createElement('script')
      script.async = true
      script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`
      document.head.append(script)
    }
    onNuxtReady(() => {
      path = router.currentRoute.value.path
      watch(consent, () => { follow(); pageView() }, { immediate: true })
      // 在網址換掉之前就先停
      router.beforeResolve((to) => { path = to.path; follow() })
      // 新的一頁畫好、標題也換了才送
      nuxtApp.hook('page:finish', () => { setTimeout(pageView, 100) })
    })
  }

  // single app-lifetime subscription, useCurrentUser() just reads this state.
  const currentUser = useState<User | null>('firebase-current-user', () => null)
  // Separate from currentUser being non-null — this flips true the first time
  // onIdTokenChanged fires AT ALL, including a real "signed out" resolution (currentUser
  // stays null in that case, so watching currentUser alone can't tell "not signed in" apart
  // from "haven't checked yet"). onIdTokenChanged's callback is always asynchronous, even
  // for a warm/cached session — see useAuthResolved.ts for why callers need this.
  const authResolved = useState('firebase-auth-resolved', () => false)
  // 這台瀏覽器有沒有登入中的帳號（2026-10-20，使用者：「重新整理的時候會閃動」）：登入狀態只在瀏覽器、要等 Firebase 非同步還原，
  // 伺服器不知道，頁首原本先畫「登入」、還原後才換成頭像。這個 cookie 只是給畫面的提示（不是憑證、不帶身分），讓頁首先留一個頭像大小
  // 的空位（UserMenuButton）
  const authHint = useCookie<boolean | null>('auth-hint', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
  // 不用 onAuthStateChanged（2026-12-29，使用者：「按下了用line重新登入，但是仍是無法點按登出所有裝置」）：同一個帳號再登入一次，Firebase 換了一個
  // User 物件卻不通知它，畫面拿著舊的那個，登入時間一直是舊的、一直要求重新驗證。定時換憑證時是同一個物件，設回去不會觸發 watch
  onIdTokenChanged(auth, user => {
    currentUser.value = user
    authResolved.value = true
    authHint.value = user ? true : null
  })

  return {
    provide: {
      firebaseAuth: auth
    }
  }
})
