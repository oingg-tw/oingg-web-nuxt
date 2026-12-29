<script setup lang="ts">
// 帳號與登入（2026-11-16 從 /profile 拆出來，見 AccountPageShell）：個人資料、登入方式（綁定 LINE、加上 Google）、刪除帳號。
// 方案與用量搬到 /account/plan。設定頁：不給搜尋引擎收錄，也不進 sitemap（nuxt.config 的 sitemap.exclude）
useSeoMeta({ title: '帳號與登入', robots: 'noindex, nofollow' })

import { SwitchButton } from '@element-plus/icons-vue'
import { EmailAuthProvider, GoogleAuthProvider, linkWithPopup, reauthenticateWithCredential, reauthenticateWithPopup, signOut } from 'firebase/auth'

const currentUser = useCurrentUser()
const auth = useFirebaseAuth()
const route = useRoute()

const displayLabel = computed(() => currentUser.value?.displayName || currentUser.value?.email || '')

// 舊網址 /profile#plan 轉過來時：伺服器轉址看不到 #，瀏覽器會把它接在 /account 後面。方案與用量現在是自己的一頁
onMounted(() => {
  if (route.hash === '#plan') void navigateTo('/account/plan', { replace: true })
})

async function handleSignOut() {
  await signOut(auth)
}

// ---- 刪除帳號（2026-10-18，治理盤點→使用者「先做功能」；個資法第 11 條的刪除權）----
// DELETE /users/me（業務中台 ca1ab52）刪掉這個人的全部資料與 Firebase 帳號。不能復原，所以：
//   - 一個對話框（不疊第二個）：列出會刪什麼、輸入自己的 email 才能按
//   - 最近 5 分鐘內沒登入過要先重新驗證（上游看 token 的 auth_time，回 401 reauth_required）：打開對話框就先看一次，在同一個對話框裡
//     驗證——密碼帳號輸入密碼，Google 帳號跳 Google 視窗。驗證完強制換新 token，否則送出去的還是舊的 auth_time
//   - 成功後立刻登出、不打任何其他 API：手上的 token 還能用約一小時，期間打到查方案的端點會重建一個空的使用者（業務中台提醒）
//   - 付費期間內（409 subscription_active）要等到期；別的寫入進行中（409 write_in_progress）稍後再試
const authedFetch = useAuthedFetch()
const REAUTH_WINDOW_MS = 4.5 * 60 * 1000
const deleteOpen = ref(false)
const deleteConfirmEmail = ref('')
const deletePassword = ref('')
const needsReauth = ref(false)
const deleting = ref(false)
const deleteMessage = ref('')
const providers = computed(() => currentUser.value?.providerData.map(provider => provider.providerId) ?? [])
// LINE 帳號（custom token，uid 是 line:…）沒有 email 可對：確認改成輸入「刪除帳號」
const lineAccount = computed(() => currentUser.value?.uid.startsWith('line:') ?? false)
// 這次是不是用 LINE 登入的（ID token 的 sign_in_provider 是 custom）。綁定之後，用 LINE 登入的也可能是 Google／email 帳號（2026-10-20）：
// 重新驗證要看「這次怎麼登入」，不能看 uid 開頭或 providerData——不然會跳 Google 視窗，而那在 LINE 內建瀏覽器裡一定失敗。
// 用 LINE 登入的只能再走一次 LINE 登入（跳轉回這一頁，auth_time 就是新的）
const lineSession = ref(false)
watch(currentUser, async (user) => {
  lineSession.value = (await user?.getIdTokenResult())?.signInProvider === 'custom'
}, { immediate: true })
const reauthWithGoogle = computed(() => !lineSession.value && providers.value.includes('google.com') && !providers.value.includes('password'))
const confirmText = computed(() => (lineAccount.value ? '刪除帳號' : currentUser.value?.email ?? ''))
const confirmMatches = computed(() => !!confirmText.value && deleteConfirmEmail.value.trim().toLowerCase() === confirmText.value.toLowerCase())

async function recentlySignedIn() {
  const result = await currentUser.value?.getIdTokenResult()
  return !!result && Date.now() - Date.parse(result.authTime) <= REAUTH_WINDOW_MS
}

async function openDelete() {
  deleteConfirmEmail.value = ''
  deletePassword.value = ''
  deleteMessage.value = ''
  deleteOpen.value = true
  needsReauth.value = !(await recentlySignedIn())
}

// 重新驗證（刪帳號與綁定 LINE 共用）：Google 帳號跳 Google 視窗，密碼帳號用 password。成功回 null，失敗回要顯示的訊息
async function reauthenticate(password: string): Promise<string | null> {
  const user = currentUser.value
  if (!user) return '身分驗證沒有成功，請再試一次。'
  try {
    if (reauthWithGoogle.value) await reauthenticateWithPopup(user, new GoogleAuthProvider())
    else await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email ?? '', password))
    await user.getIdToken(true)
    return null
  } catch (error) {
    const code = (error as { code?: string }).code ?? ''
    return /wrong-password|invalid-credential/.test(code)
      ? '密碼不正確，請再試一次。'
      : /popup-closed|cancelled-popup/.test(code) ? '驗證視窗關掉了，請再按一次。' : '身分驗證沒有成功，請再試一次。'
  }
}

// ---- 登入方式與綁定 LINE（2026-10-20，使用者：「之前用 gmail 登入，現在用 Line 登入卻沒看到任何交易紀錄與持股明細。該如何綁定？」）----
// 已用 Google／email 登入的人把 LINE 綁上來，之後用 LINE 登入就是這個帳號（業務中台 POST /auth/line/link 記下 LINE → 這個帳號）。
// 只有這一條：不做 email 自動對應（使用者聽完風險後決定——LINE 不保證 email 驗證過）。綁定成功後業務中台會刪掉空的 line:{sub}。
// 綁定會讓帳號多一種登入方式，所以最近 5 分鐘內沒登入過要先重新驗證（同刪帳號；業務中台也會再檢查一次）。
// lineLinked 來自 GET /auth/line/link：loading＝還在問；unknown＝讀不到（不給按鈕，按了也只會失敗）。
// LINE 那一列一開始就畫、右邊先留按鈕大小的空位，說明也固定一句：原本等回應才長出那一列與說明，把下面的方案往下推 120～145px
//（2026-10-20 正式建置量到 /profile 位移 0.013／0.048）。綁定與解除綁定在下面的 LINE 對話框（解除 2026-11-09，對話框 2026-11-24）
const lineStatus = ref<'loading' | 'linked' | 'unlinked' | 'unknown'>('loading')
const lineLinked = computed(() => lineStatus.value === 'linked')
// 綁定還在、LINE 登入停用（lineLinkRevoked，跟 LINE 登入回 line_link_revoked 同一個判斷）
const linePaused = ref(false)
watch(currentUser, async (user) => {
  lineStatus.value = 'loading'
  if (!user || user.uid.startsWith('line:')) return
  // 要多問一次 Firebase，所以只在這一頁讀。shortcut: 業務中台還沒上這一支時（404）退回 GET /users/me，那時不知道有沒有停用；測試站上了就拿掉
  const link = await authedFetch<{ lineLinked: boolean; lineLinkRevoked: boolean }>('/auth/line/link').catch(() => null)
  const linked = link?.lineLinked ?? await authedFetch<{ user: { lineLinked?: boolean } }>('/users/me').then(response => response.user.lineLinked, () => undefined)
  linePaused.value = link?.lineLinkRevoked ?? false
  lineStatus.value = linked === true ? 'linked' : linked === false ? 'unlinked' : 'unknown'
}, { immediate: true })
// 綁定與解除綁定 LINE 都在一個對話框裡走完（2026-11-24，使用者實測解除綁定覺得怪：「密碼欄離按鈕很遠」「要再按一次、確認問兩次」，
// 選「一個對話框走完」）。上面一句講後果；最近 5 分鐘內沒登入過，驗證就在同一個對話框裡（同刪除帳號：密碼欄、Google 視窗；這次用
// LINE 登入的就重新用 LINE 登入，回來自動打開同一個對話框），最後按一次就完成。解除之後再用 LINE 登入會進到另一個新的 LINE 帳號、
// 看不到這裡的資料，所以解除前要停下來決定（帳號的不可逆動作保留確認）。業務中台照舊：DELETE /auth/line/link 要 10 分鐘內登入過，
// 不然 401 reauth_required（2026-11-09 資安盤點 M1）；綁定的 POST /auth/line/link 也會再檢查一次
// 登出所有裝置也在這個對話框（2026-11-29，紫隊 M1 的缺口：偷到憑證的人用綁上的 LINE 登入過，解除綁定之後那個登入照樣能用。使用者在
// 業務中台選「加端點＋解除綁定也撤銷」）：POST /users/me/sessions/revoke 與解除綁定都會撤銷這個帳號全部的登入，連這一台的也作廢
//（手上的 token 還能用到過期，但換不到新的），所以兩者成功後這一台立刻登出；同樣要 10 分鐘內登入過
// relink（2026-12-29）：改過密碼或登出所有裝置之後，綁定還在、LINE 登入停用。同一組再綁一次就恢復，不用先解除（業務中台 POST /auth/line/link）
type SecurityAction = 'link' | 'relink' | 'unlink' | 'revoke'
const LINE_DIALOG_TEXT: Record<SecurityAction, { title: string, button: string }> = {
  link: { title: '綁定 LINE', button: '綁定 LINE' },
  relink: { title: '重新綁定 LINE', button: '重新綁定 LINE' },
  unlink: { title: '解除綁定 LINE', button: '解除綁定' },
  revoke: { title: '登出所有裝置', button: '登出所有裝置' }
}
const lineDialog = ref<SecurityAction | null>(null)
const lineDialogOpen = computed({ get: () => lineDialog.value !== null, set: (open) => { if (!open) lineDialog.value = null } })
const lineNeedsReauth = ref(false)
const linePassword = ref('')
const lineMessage = ref('')
const lineBusy = ref(false)

async function openLineDialog(mode: SecurityAction) {
  linePassword.value = ''
  lineMessage.value = ''
  lineDialog.value = mode
  lineNeedsReauth.value = !(await recentlySignedIn())
}
// 對話框上面那一句：按下去之後會怎樣
const lineDialogText = computed(() => {
  if (lineDialog.value === 'unlink') return '解除之後，所有裝置（包括這一台）都會登出、要重新登入；用 LINE 登入會變成另一個新帳號，看不到這裡的持股與觀察清單，要再用 LINE 登入這個帳號，得重新綁定。'
  if (lineDialog.value === 'relink') return '這個帳號綁定 LINE 之後改過密碼或登出了所有裝置，為了安全，LINE 登入先停用。按下「重新綁定 LINE」會先到 LINE 授權，再回到這裡，之後就能再用 LINE 登入這個帳號。'
  if (lineDialog.value === 'revoke') return `所有登入這個帳號的裝置都會登出，包括這一台，要重新登入才能再用。${lineLinked.value ? '綁定的 LINE 也要重新綁定，才能再用 LINE 登入。' : ''}`
  return '綁定之後，用 LINE 登入（例如在 LINE 裡打開網站）就是這個帳號，看得到同一份持股與觀察清單。按下「綁定 LINE」會先到 LINE 授權，再回到這裡。'
})

async function confirmLineDialog() {
  const mode = lineDialog.value
  // 這次用 LINE 登入的只能重新用 LINE 登入（按鈕在對話框裡），這顆按鈕是灰的
  if (!mode || (lineNeedsReauth.value && lineSession.value)) return
  lineMessage.value = ''
  lineBusy.value = true
  try {
    if (lineNeedsReauth.value) {
      const failed = await reauthenticate(linePassword.value)
      if (failed) {
        lineMessage.value = failed
        return
      }
      lineNeedsReauth.value = false
    }
    if (mode === 'link' || mode === 'relink') {
      // 沒有綁成功會回到這裡：停用中的再打開同一個對話框（綁成功一律回 /account，見 auth/line.vue）
      startLineLogin(mode === 'relink' ? '/account?line=relink' : '/account', 'link')
      return
    }
    if (mode === 'unlink') await authedFetch('/auth/line/link', { method: 'DELETE' })
    else await authedFetch('/users/me/sessions/revoke', { method: 'POST' })
    lineDialog.value = null
    await signOut(auth)
    ElMessage.success(mode === 'unlink' ? '已解除綁定 LINE，所有裝置都已登出，請重新登入。' : '已登出所有裝置，請重新登入。')
    await navigateTo('/')
  } catch (error) {
    const code = businessErrorCode(error)
    if (code === 'reauth_required') {
      lineNeedsReauth.value = true
      lineMessage.value = '為了安全，請再驗證一次身分。'
    } else if (code === 'line_account_cannot_unlink') {
      lineMessage.value = '這是用 LINE 建立的帳號，沒辦法解除綁定。'
    } else {
      lineMessage.value = mode === 'revoke' ? '沒有登出所有裝置，請稍後再試。' : '沒有解除綁定，請稍後再試。'
    }
  } finally {
    lineBusy.value = false
  }
}

// 重新用 LINE 登入回來（?line=unlink／?line=delete）：打開原本那個對話框，停在最後一步，不用再按一次。解除綁定要等知道已綁定
const router = useRouter()
function reopenAfterLineLogin(target: string) {
  if (route.query.line !== target) return false
  const { line: _line, ...query } = route.query
  void router.replace({ query })
  return true
}
watch(lineStatus, (status) => {
  if (status === 'linked' && reopenAfterLineLogin('unlink')) void openLineDialog('unlink')
  // LINE 登入停用的人改用別的方式登入後（auth/line.vue 的 revoked）。登入的這個帳號沒有綁 LINE，就是登入到另一個帳號了
  if (status === 'linked' && reopenAfterLineLogin('relink')) {
    linePaused.value = true
    void openLineDialog('relink')
  }
  if (status === 'unlinked' && reopenAfterLineLogin('relink')) showClosableMessage('這個帳號沒有綁定 LINE。剛才的 LINE 綁在你的另一個帳號上，請登出後改用那個帳號登入。', 'info', 10000)
}, { immediate: true })
onMounted(() => {
  if (reopenAfterLineLogin('delete')) void openDelete()
  else if (reopenAfterLineLogin('revoke')) void openLineDialog('revoke')
})

// ---- LINE 帳號加上 Google 登入（2026-10-20，使用者：「這樣對方初次登入就是用 Line 怎麼處理？」→「我想補上」）----
// 第一次就用 LINE 的人原本只能用 LINE 登入（沒有 email、換用 Google 會變成另一個空帳號）。Firebase 可以把 Google 掛到同一個
// uid 上（linkWithPopup），之後用 Google 登入就是這個帳號，業務中台不用改（GET /users/me 會把 email 補進 User 列）。
// 只做 Google：Google 已經驗證過 email、而且要真的登入那個 Google 才掛得上。電子郵件＋密碼是先掛上再寄驗證信，別人可以在自己的
// LINE 帳號掛上你的 email 搶先佔用——要做得先驗證再掛（email 連結登入），還沒做。
// LINE 內建瀏覽器擋 Google 視窗：那裡只給「用外部瀏覽器開啟」（LINE 官方參數 openExternalBrowser）
const inLineBrowser = ref(false)
onMounted(() => (inLineBrowser.value = isLineInAppBrowser()))
const googleBusy = ref(false)
const googleMessage = ref('')
async function addGoogle() {
  const user = currentUser.value
  if (!user) return
  googleMessage.value = ''
  googleBusy.value = true
  try {
    await linkWithPopup(user, new GoogleAuthProvider())
    // linkWithPopup 不觸發 onAuthStateChanged：providerData 換了，要自己通知畫面（同 UserEmailVerificationGate 的作法）
    await user.reload()
    triggerRef(currentUser)
    // 換新 token 再打 /users/me，業務中台才會把 Google 的 email 寫進 User 列
    await user.getIdToken(true)
    await authedFetch('/users/me').catch(() => undefined)
    ElMessage.success('已加上 Google 登入，之後用 Google 或 LINE 登入都是這個帳號。')
  } catch (error) {
    const code = (error as { code?: string }).code ?? ''
    if (code === 'auth/provider-already-linked') return
    googleMessage.value = /credential-already-in-use|email-already-in-use|account-exists/.test(code)
      ? '這個 Google 帳號已經是另一個帳號了（之前用它登入過），沒辦法加到這裡。'
      : /requires-recent-login/.test(code)
        ? '為了安全，請先重新用 LINE 登入，再按一次「加上 Google 登入」。'
        : /popup-blocked/.test(code)
          ? '瀏覽器擋住了 Google 視窗，請允許彈出視窗後再試一次。'
          : /popup-closed|cancelled-popup/.test(code) ? 'Google 視窗關掉了，請再按一次。' : '沒有加上 Google 登入，請稍後再試。'
  } finally {
    googleBusy.value = false
  }
}

async function reauthForDelete() {
  deleting.value = true
  const failed = await reauthenticate('')
  deleting.value = false
  deleteMessage.value = failed ?? ''
  needsReauth.value = !!failed
}

async function deleteAccount() {
  deleteMessage.value = ''
  deleting.value = true
  try {
    if (needsReauth.value) {
      const failed = await reauthenticate(deletePassword.value)
      if (failed) {
        deleteMessage.value = failed
        return
      }
      needsReauth.value = false
    }
    await authedFetch('/users/me', { method: 'DELETE' })
    // 立刻登出，中間不打任何 API（見上面）。登出後外殼（AccountPageShell）的 watcher 會回首頁
    await signOut(auth)
    deleteOpen.value = false
    ElMessage.success('帳號與資料已經刪除')
  } catch (error) {
    const code = businessErrorCode(error)
    if (code === 'reauth_required') {
      needsReauth.value = true
      deleteMessage.value = '為了安全，請再驗證一次身分後再按刪除。'
    } else if (code === 'subscription_active') {
      const end = (error as { data?: { currentPeriodEndsAt?: string } }).data?.currentPeriodEndsAt
      deleteMessage.value = `付費期間${end ? `到 ${dateText(end)} ` : ''}還沒結束，到期之後才能刪除帳號。`
    } else if (code === 'write_in_progress') {
      deleteMessage.value = '有其他資料正在儲存，請稍等幾秒再按一次。'
    } else {
      deleteMessage.value = '刪除沒有成功，請稍後再試；你的資料都還在。'
    }
  } finally {
    deleting.value = false
  }
}

const dateText = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei' }) : '')
</script>

<template>
  <AccountPageShell title="帳號與登入">
    <template v-if="currentUser">
      <div class="account-page__layout">
        <AccountSection title="個人資料">
          <div class="app-card account-page__card">
            <el-avatar :size="72" :src="currentUser.photoURL ?? undefined" alt="" class="account-page__avatar">
              {{ displayLabel.slice(0, 1).toUpperCase() }}
            </el-avatar>
            <div class="account-page__identity">
              <p class="account-page__name">{{ currentUser.displayName || '未設定名稱' }}</p>
              <p class="account-page__email">{{ currentUser.email }}</p>
            </div>
            <el-button :icon="SwitchButton" class="account-page__signout" @click="handleSignOut">登出</el-button>
          </div>
        </AccountSection>

        <AccountSection id="sign-in-methods-title" title="登入方式">
          <ul class="app-card account-page__methods">
            <li v-if="providers.includes('google.com')" class="account-page__method"><span>Google</span><span class="account-page__method-note">{{ currentUser.email }}</span></li>
            <li v-if="providers.includes('password')" class="account-page__method"><span>電子郵件</span><span class="account-page__method-note">{{ currentUser.email }}</span></li>
            <li class="account-page__method">
              <span>LINE</span>
              <span v-if="lineAccount" class="account-page__method-note">已綁定</span>
              <span v-else-if="lineLinked" class="account-page__method-actions">
                <span class="account-page__method-note">{{ linePaused ? '已停用' : '已綁定' }}</span>
                <el-button v-if="linePaused" type="primary" @click="openLineDialog('relink')">重新綁定</el-button>
                <el-button @click="openLineDialog('unlink')">解除綁定</el-button>
              </span>
              <el-button v-else-if="lineStatus === 'unlinked'" @click="openLineDialog('link')">綁定 LINE</el-button>
              <span v-else-if="lineStatus === 'loading'" class="account-page__method-pending" aria-hidden="true" />
            </li>
            <!-- LINE 建立的帳號還沒有 Google：加上去之後上面就會多一列 Google -->
            <li v-if="lineAccount && !providers.includes('google.com')" class="account-page__method">
              <span>Google</span>
              <a v-if="inLineBrowser" href="/account?openExternalBrowser=1" class="account-page__method-link">用外部瀏覽器開啟</a>
              <el-button v-else :loading="googleBusy" @click="addGoogle">加上 Google 登入</el-button>
            </li>
          </ul>
          <p v-if="googleMessage" class="account-page__message" role="alert">{{ googleMessage }}</p>
          <el-button v-if="googleMessage.startsWith('為了安全')" @click="startLineLogin('/account')">重新用 LINE 登入</el-button>
          <p v-if="lineAccount && inLineBrowser && !providers.includes('google.com')" class="account-page__note">LINE 內建瀏覽器打不開 Google 的登入視窗：用外部瀏覽器開啟這一頁、用 LINE 登入後，再按「加上 Google 登入」。</p>
          <p v-if="lineAccount && !providers.includes('google.com')" class="account-page__note">這是用 LINE 建立的帳號。加上 Google 登入後，換到沒有 LINE 的電腦也能用 Google 登入同一個帳號。（之前已經用 Google 或電子郵件建過帳號的話，請改用那個方式登入，再綁定 LINE。）</p>
          <p v-else-if="!lineAccount" class="account-page__note">綁定 LINE 之後，用 LINE 登入（例如在 LINE 裡打開網站）就是這個帳號、看得到同一份持股與觀察清單。</p>
          <p class="account-page__note">在別人的電腦登入過忘了登出，或擔心帳號被別人用了，可以一次登出所有裝置。</p>
          <el-button class="account-page__revoke" @click="openLineDialog('revoke')">登出所有裝置…</el-button>
        </AccountSection>

        <AccountSection title="刪除帳號">
          <p class="account-page__text">刪除帳號會把你在這裡的資料一起刪掉，而且無法復原。</p>
          <el-button type="danger" plain class="account-page__delete-button" @click="openDelete">刪除帳號…</el-button>
        </AccountSection>
      </div>

      <el-dialog v-model="deleteOpen" title="永久刪除帳號" width="min(480px, 92vw)">
        <p class="account-page__text">以下資料會一起刪除，無法復原：</p>
        <ul class="account-page__delete-list">
          <li>持股與全部交易紀錄（含匯入的對帳單）</li>
          <li>觀察清單與備註</li>
          <li>篩選分頁、欄位組合、釘選指標與外觀設定</li>
          <li>登入帳號本身（之後要用需要重新註冊）</li>
        </ul>
        <!-- 業務中台刪完帳號會記下 email 與 LINE 帳號的 HMAC 雜湊 365 天（2026-11-09 資安盤點 L8，只用來防止重複試用）：按下去之前要說
             （2026-11-09，使用者：「加」） -->
        <p class="account-page__text">刪除後還有幾樣會留一段時間：用你的 email 和 LINE 帳號算出的代碼一年（無法反推回原本的內容，只用來讓同一個人重新註冊時，不再有 14 天大容量版試用）、系統備份 7 天、伺服器日誌最長 365 天、管理人員查閱你資料的紀錄五年。詳細寫在<NuxtLink to="/privacy" class="hub-inline-link">隱私權政策</NuxtLink>。</p>
        <template v-if="needsReauth">
          <p class="account-page__text">為了安全，刪除前請再驗證一次身分。</p>
          <el-button v-if="lineSession" @click="startLineLogin('/account?line=delete')">用 LINE 重新登入</el-button>
          <el-button v-else-if="reauthWithGoogle" :loading="deleting" @click="reauthForDelete">用 Google 重新驗證</el-button>
          <template v-else>
            <label for="delete-account-password" class="account-page__label">密碼</label>
            <el-input id="delete-account-password" v-model="deletePassword" type="password" show-password autocomplete="current-password" />
          </template>
        </template>
        <label for="delete-account-email" class="account-page__label">
          {{ lineAccount ? `請輸入「${confirmText}」確認` : `請輸入你的電子郵件 ${confirmText} 確認` }}
        </label>
        <el-input id="delete-account-email" v-model="deleteConfirmEmail" autocomplete="off" />
        <p v-if="deleteMessage" class="account-page__message account-page__delete-message" role="alert">{{ deleteMessage }}</p>
        <template #footer>
          <el-button @click="deleteOpen = false">取消</el-button>
          <el-button
            type="danger"
            :loading="deleting"
            :disabled="!confirmMatches || (needsReauth && (lineSession || (!reauthWithGoogle && !deletePassword)))"
            @click="deleteAccount"
          >
            永久刪除
          </el-button>
        </template>
      </el-dialog>

      <el-dialog v-model="lineDialogOpen" :title="lineDialog ? LINE_DIALOG_TEXT[lineDialog].title : ''" width="min(480px, 92vw)">
        <p class="account-page__text">{{ lineDialogText }}</p>
        <template v-if="lineNeedsReauth">
          <template v-if="lineSession">
            <p class="account-page__text">為了安全，請先重新用 LINE 登入；回來會自動打開這個視窗。</p>
            <el-button @click="startLineLogin(`/account?line=${lineDialog}`)">用 LINE 重新登入</el-button>
          </template>
          <p v-else-if="reauthWithGoogle" class="account-page__text">為了安全，按下「{{ lineDialog && LINE_DIALOG_TEXT[lineDialog].button }}」時會先跳出 Google 視窗，確認是你本人。</p>
          <template v-else>
            <label for="line-dialog-password" class="account-page__label">為了安全，請輸入密碼</label>
            <el-input id="line-dialog-password" v-model="linePassword" type="password" show-password autocomplete="current-password" @keyup.enter="confirmLineDialog" />
          </template>
        </template>
        <p v-if="lineMessage" class="account-page__message account-page__delete-message" role="alert">{{ lineMessage }}</p>
        <template #footer>
          <el-button @click="lineDialog = null">取消</el-button>
          <el-button
            :type="lineDialog === 'link' || lineDialog === 'relink' ? 'primary' : 'danger'"
            :loading="lineBusy"
            :disabled="lineNeedsReauth && (lineSession || (!reauthWithGoogle && !linePassword))"
            @click="confirmLineDialog"
          >
            {{ lineDialog && LINE_DIALOG_TEXT[lineDialog].button }}
          </el-button>
        </template>
      </el-dialog>
    </template>
  </AccountPageShell>
</template>

<style scoped>
.account-page__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 32px 16px;
}

.account-page__avatar {
  background: var(--el-color-primary);
  margin-bottom: 8px;
}

.account-page__name {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.account-page__email {
  margin: 0 0 16px;
  font-size: 1rem;
  color: var(--el-text-color-secondary);
}

/* 內容區 960 以上（2026-11-16，使用者：「重心不穩 而且又留白過多」）：個人資料在左一欄，登入方式與刪除帳號疊在右邊兩欄寬，
   左右差不多高。兩欄都要放得下：個人資料卡至少 300、登入方式那張至少 600（email 與綁定按鈕同一列） */
.account-page__layout {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

@container (min-width: 960px) {
  .account-page__layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    align-items: start;
  }

  .account-page__layout > :first-child {
    grid-row: span 2;
  }
}

.account-page__identity {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.account-page__signout {
  width: 100%;
  max-width: 240px;
}

/* 一欄很寬時（平板直拿、內容區 720～959）：大頭貼、名稱與 email、登出排成一列，不是一張寬卡片中間一小塊。容器是這一段的內容欄：
   手機與電腦版左欄都窄，照手機的直排 */
@container (min-width: 720px) {
  .account-page__card {
    flex-direction: row;
    gap: 16px;
    padding: 16px 24px;
  }

  .account-page__avatar {
    flex: none;
    margin-bottom: 0;
  }

  .account-page__identity {
    flex: 1;
    align-items: flex-start;
    gap: 2px;
  }

  .account-page__email {
    margin-bottom: 0;
  }

  .account-page__signout {
    width: auto;
  }
}

.account-page__text {
  margin: 0 0 12px;
}

/* 登入方式：一行一種，名稱靠左、狀態或按鈕靠右（同卡片的框） */
.account-page__methods {
  margin: 0 0 12px;
  padding: 0;
  list-style: none;
}

.account-page__method {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  min-height: 44px;
  padding: 8px 16px;
}

.account-page__method + .account-page__method {
  border-top: 1px solid var(--app-divider);
}

.account-page__method-note {
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}

.account-page__method-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.account-page__method .el-button {
  min-height: var(--app-control-height);
  margin: 0;
}

/* 還在問有沒有綁定：跟「綁定 LINE」按鈕差不多大的空位，答案回來時這一列不變高 */
.account-page__method-pending {
  width: 6.5em;
  height: 44px;
}

.account-page__method-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--el-color-primary-dark-2);
}

.account-page__note {
  margin: 0;
  color: var(--el-text-color-regular);
}

.account-page__note + .account-page__note,
.account-page__note + .el-button {
  margin-top: 12px;
}

.account-page__delete-list {
  margin: 0 0 16px;
  padding-left: 1.25em;
}

.account-page__label {
  display: block;
  margin: 12px 0 6px;
}

.account-page__message {
  margin: 12px 0 0;
  color: var(--el-color-danger);
}

.account-page__delete-button,
.account-page__revoke {
  min-height: var(--app-control-height);
}

/* 登入方式那一段是直排：按鈕照自己的寬，不撐滿 */
.account-page__revoke {
  align-self: flex-start;
}
</style>
