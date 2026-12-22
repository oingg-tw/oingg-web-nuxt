import { initializeApp } from 'firebase/app'
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth'

export default defineNuxtPlugin(() => {
  const { firebase: firebaseConfig } = useRuntimeConfig().public

  const app = initializeApp(firebaseConfig)
  const auth = getAuth(app)
  // GA：本機開發（pnpm dev）不送，自己點來點去和 Playwright 檢查都不該算進流量（使用者 2026-10-16）；部署的建置照送，ID 跟環境走。
  // 等頁面接手完成、瀏覽器閒下來才載（onNuxtReady），firebase/analytics 也改成動態載入：原本外掛 await isSupported()，Nuxt 要等
  // 外掛跑完才接手頁面，gtag 的下載與執行也擠在第一個畫面之前（2026-10-16 DEV 的 Lighthouse，手機每頁約 130 ms）
  // 2026-10-18 起還要使用者按過「接受」（useAnalyticsConsent，橫幅在 AppConsentBanner）；當下才按的，按了就載
  // 撤回（拒絕，或頁尾「Cookie 設定」清掉選擇）時已經載入的 GA 要停（setAnalyticsCollectionEnabled 設 ga-disable-<ID>）：只清 cookie 的話，
  // 同一個分頁裡 GA 下一次送出又會放回去（2026-11-09）。setCollection 同步指定，接受後馬上撤回也照順序生效
  // 網址本身就是鑰匙的頁一律不送（2026-12-22，管理站台校閱隱私權政策時發現，DEV 上量到 page_view 帶著）：分享連結的代碼、信件標頭退訂的 ?t=、
  // LINE 回呼的 code。GA 記的是整個網址；離開這幾頁之後才載或恢復。新的這種頁要加進 SECRET_URL
  const SECRET_URL = /^\/(share|newsletter|auth)\//
  const { consent, asks } = useAnalyticsConsent()
  if (asks) {
    const router = useRouter()
    let path = ''
    let setCollection: Promise<((enabled: boolean) => void) | null> | null = null
    const follow = () => {
      const allowed = consent.value === 'granted' && !SECRET_URL.test(path)
      if (!allowed && !setCollection) return
      setCollection ??= import('firebase/analytics').then(async ({ getAnalytics, isSupported, setAnalyticsCollectionEnabled }) => {
        if (!(await isSupported())) return null
        const analytics = getAnalytics(app)
        return (enabled: boolean) => setAnalyticsCollectionEnabled(analytics, enabled)
      })
      void setCollection.then(set => set?.(allowed))
    }
    onNuxtReady(() => {
      path = router.currentRoute.value.path
      watch(consent, follow, { immediate: true })
      // 在網址換掉之前就先停
      router.beforeResolve((to) => { path = to.path; follow() })
    })
  }

  // 登入狀態的來源是 modular 的 Auth（2026-10-16 起）。FirebaseUI 只會用 compat API，但 compat 只在打開登入視窗時才載入
  // （loadFirebaseCompatAuth）：原本在這裡靜態 import，compat 的 app＋auth 就包進每一頁都要下載、執行的入口檔（DEV 的
  // Lighthouse 量到入口 173 KiB）。compat 用同一份設定初始化時包的是同一個 [DEFAULT] app、沿用 getAuth 已經建好的那一個
  // Auth，所以 FirebaseUI 登入後，這裡的監聽一樣會觸發。single app-lifetime subscription, useCurrentUser() just reads this state.
  const currentUser = useState<User | null>('firebase-current-user', () => null)
  // Separate from currentUser being non-null — this flips true the first time
  // onAuthStateChanged fires AT ALL, including a real "signed out" resolution (currentUser
  // stays null in that case, so watching currentUser alone can't tell "not signed in" apart
  // from "haven't checked yet"). onAuthStateChanged's callback is always asynchronous, even
  // for a warm/cached session — see useAuthResolved.ts for why callers need this.
  const authResolved = useState('firebase-auth-resolved', () => false)
  // 這台瀏覽器有沒有登入中的帳號（2026-10-20，使用者：「重新整理的時候會閃動」）：登入狀態只在瀏覽器、要等 Firebase 非同步還原，
  // 伺服器不知道，頁首原本先畫「登入」、還原後才換成頭像。這個 cookie 只是給畫面的提示（不是憑證、不帶身分），讓頁首先留一個頭像大小
  // 的空位（UserMenuButton）
  const authHint = useCookie<boolean | null>('auth-hint', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
  onAuthStateChanged(auth, user => {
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
