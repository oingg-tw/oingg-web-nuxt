<script setup lang="ts">
import { ArrowLeft, Message } from '@element-plus/icons-vue'

// 登入、註冊、重設密碼，全站一個（app.vue）。2026-12-28 起不用 FirebaseUI：它先用信箱查「這個人有沒有註冊過」再決定畫登入還是註冊，
// Firebase 開著「信箱列舉保護」時一律查不到，既有會員全被帶去註冊、登不進來（正式站的專案本來就開著）。改成登入與註冊分開，由使用者自己選
// firebase/auth 用到才載入：伺服器端不載它的 Node 版（同 UserEmailVerificationGate）
const { visible, reason, returnTo, open, close } = useLoginDialog()
const { arm: armPostLoginLoader } = usePostLoginLoader()
const auth = useFirebaseAuth()
const route = useRoute()
// Google 登入在 LINE 內建瀏覽器一定失敗（Google 擋嵌入式 WebView），那裡只留 LINE 與電子郵件
const inLine = isLineInAppBrowser()

type Mode = 'list' | 'signIn' | 'signUp' | 'reset'
const TITLES: Record<Mode, string> = { list: '登入或註冊', signIn: '登入', signUp: '註冊', reset: '重設密碼' }
const SUBMIT: Record<Exclude<Mode, 'list'>, string> = { signIn: '登入', signUp: '註冊', reset: '寄重設密碼的信' }
const mode = ref<Mode>('list')
const email = ref('')
const password = ref('')
const message = ref('')
const resetSentTo = ref('')
const busy = ref(false)
// 送出後被擋下的是哪幾欄：框變紅、讀屏器唸得到錯誤是那一欄的，焦點也回到那一欄。一改字就不再標紅
type Field = 'email' | 'password'
const invalid = ref<Field[]>([])
watch([email, password], () => { invalid.value = [] })

// 上次在這台裝置用哪一種登入（只存在這個瀏覽器）。用錯一種會變成另一個空帳號，所以標出來
const lastUsed = ref<string | null>(null)
watch(visible, (open) => { if (open) lastUsed.value = rememberedChoice('last-login-method') }, { immediate: true })

function show(next: Mode) {
  mode.value = next
  password.value = ''
  message.value = ''
  invalid.value = []
  resetSentTo.value = ''
  void nextTick(() => document.getElementById(next === 'list' ? 'login-with-email' : email.value && next !== 'reset' ? 'login-password' : 'login-email')?.focus())
}

// 第三個是要改的欄位，焦點回到最後一個
const ERROR_TEXT: [RegExp, string, ...Field[]][] = [
  // 關掉 Google 視窗是使用者自己決定的，不用說什麼
  [/popup-closed|cancelled-popup|user-cancelled/, ''],
  [/popup-blocked/, '瀏覽器擋住了 Google 的登入視窗，請允許彈出視窗後再按一次。'],
  [/invalid-credential|invalid-login-credentials|wrong-password|user-not-found/, '電子郵件或密碼不對。當初用 Google 或 LINE 註冊的，請用原本的方式登入。', 'email', 'password'],
  [/email-already-in-use/, '這個電子郵件已經註冊過，請改按「登入」。當初用 Google 註冊的，請用 Google 登入。', 'email'],
  [/account-exists-with-different-credential/, '這個電子郵件已經用別的方式註冊過，請用原本的方式登入。'],
  [/weak-password|password-does-not-meet/, '密碼太簡單，請換一個至少 6 個字元的密碼。', 'password'],
  [/invalid-email|missing-email/, '電子郵件的格式不對，請再看一次。', 'email'],
  [/too-many-requests/, '試了太多次，請過幾分鐘再試，或重設密碼。'],
  [/user-disabled/, '這個帳號已經停用，請來信跟我們聯絡。'],
  [/network-request-failed/, '連不上登入服務，請確認網路連線後再試一次。']
]

async function run(action: () => Promise<boolean>) {
  if (busy.value) return
  const pressed = document.activeElement as HTMLElement | null
  busy.value = true
  message.value = ''
  invalid.value = []
  try {
    if (!await action()) return
    armPostLoginLoader()
    close()
    if (returnTo.value) await navigateTo(returnTo.value, { replace: true })
  } catch (error) {
    const code = (error as { code?: string }).code ?? ''
    const [, text, ...fields] = ERROR_TEXT.find(([pattern]) => pattern.test(code)) ?? [null, '沒有成功，請稍後再試一次。']
    message.value = text
    invalid.value = fields
    // 處理中的按鈕是停用的，焦點會掉到頁面外：回到要改的那一欄（整段選起來，直接重打或按眼睛看都行），沒有就回到剛才按的按鈕
    busy.value = false
    await nextTick()
    const field = document.getElementById(`login-${fields.at(-1)}`) as HTMLInputElement | null
    if (field) field.select()
    else pressed?.focus()
  } finally {
    busy.value = false
  }
}

const signInWithGoogle = () => run(async () => {
  const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth')
  await signInWithPopup(auth, new GoogleAuthProvider())
  rememberChoice('last-login-method', 'google')
  return true
})

const submit = () => run(async () => {
  const { createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword } = await import('firebase/auth')
  const address = email.value.trim()
  if (mode.value === 'reset') {
    await sendPasswordResetEmail(auth, address)
    resetSentTo.value = address
    void nextTick(() => document.getElementById('login-back')?.focus())
    return false
  }
  if (mode.value === 'signIn') {
    await signInWithEmailAndPassword(auth, address, password.value)
    rememberChoice('last-login-method', 'email')
    return true
  }
  const { user } = await createUserWithEmailAndPassword(auth, address, password.value)
  rememberChoice('last-login-method', 'email')
  // 寄不出去不算註冊失敗：驗證那一頁（UserEmailVerificationGate）有重新寄送
  sendEmailVerification(user).catch(error => devWarn('login', 'verification email failed', error))
  return true
})

// 登入失效後整頁重載回來的（useAuthedFetch），直接打開
onMounted(() => { if (takeSignInAgain()) open() })
</script>

<template>
  <!-- el-dialog teleports to <body> and renders (closed) regardless of login state, so it
       always mounts during SSR too. Vue's SSR renderer buffers teleported content into a
       pass that runs after the rest of the tree, while the client mounts it in normal
       document order — that shifts the shared useId() counter differently on each side and
       can desync id-based siblings that come later (e.g. the header search's autocomplete).
       Login only ever happens after a click, well after hydration, so deferring this to
       client-only is free. -->
  <ClientOnly>
    <!-- 手機是貼底的面板、電腦是置中對話框，跟全站的面板同一套（main.css 的 .condition-panel） -->
    <el-dialog v-model="visible" class="login-dialog condition-panel condition-panel--narrow" modal-class="condition-panel-overlay" @closed="show('list')">
      <template #header="{ titleId, titleClass }">
        <div class="login-dialog__header">
          <el-button v-if="mode !== 'list' && !resetSentTo" text class="login-dialog__back" :aria-label="mode === 'reset' ? '回到登入' : '其他登入方式'" @click="show(mode === 'reset' ? 'signIn' : 'list')"><el-icon size="1.25rem"><ArrowLeft /></el-icon></el-button>
          <h2 :id="titleId" :class="titleClass">{{ TITLES[mode] }}</h2>
        </div>
      </template>
      <template v-if="mode === 'list'">
        <p v-if="reason" class="login-dialog__text">{{ reason }}</p>
        <p v-if="inLine" class="login-dialog__text">在 LINE 裡無法用 Google 登入，請用 LINE 或電子郵件。</p>
        <ul class="login-dialog__providers">
          <li v-if="!inLine">
            <el-button :disabled="busy" @click="signInWithGoogle"><img src="/images/google-icon.svg" alt="" class="login-dialog__icon">使用 Google 帳號登入<span v-if="lastUsed === 'google'" class="login-dialog__last">上次使用</span></el-button>
          </li>
          <!-- LINE 登入是一般的網頁跳轉（app/utils/line-login.ts），不經過 Firebase 的登入方式 -->
          <li>
            <el-button :disabled="busy" @click="startLineLogin(returnTo ?? route.fullPath)"><img src="/images/line-icon.svg" alt="" class="login-dialog__icon">使用 LINE 帳號登入<span v-if="lastUsed === 'line'" class="login-dialog__last">上次使用</span></el-button>
          </li>
          <li>
            <el-button id="login-with-email" :disabled="busy" @click="show('signIn')"><el-icon class="login-dialog__icon" size="1.25rem"><Message /></el-icon>使用電子郵件登入<span v-if="lastUsed === 'email'" class="login-dialog__last">上次使用</span></el-button>
          </li>
        </ul>
        <p v-if="message" class="login-dialog__text login-dialog__error" role="alert">{{ message }}</p>
      </template>

      <template v-else-if="resetSentTo">
        <p class="login-dialog__text" role="status">如果 {{ resetSentTo }} 註冊過，重設密碼的信已經寄出，請點信裡的連結換新密碼。沒收到的話，看看垃圾郵件匣。</p>
        <el-button id="login-back" type="primary" class="login-dialog__submit" @click="show('signIn')">回到登入</el-button>
      </template>

      <form v-else class="login-dialog__form" @submit.prevent="submit">
        <div class="login-dialog__field">
          <label for="login-email">電子郵件</label>
          <el-input
            id="login-email" v-model="email" name="email" type="email" autocomplete="username" maxlength="254" required placeholder="name@example.com"
            :class="{ 'is-invalid': invalid.includes('email') }" :aria-invalid="invalid.includes('email')" :aria-describedby="invalid.includes('email') ? 'login-error' : undefined" />
        </div>
        <div v-if="mode !== 'reset'" class="login-dialog__field">
          <label for="login-password">密碼</label>
          <el-input
            id="login-password" :key="mode" v-model="password" name="password" type="password" show-password required
            :autocomplete="mode === 'signUp' ? 'new-password' : 'current-password'"
            :minlength="mode === 'signUp' ? 6 : undefined"
            :placeholder="mode === 'signUp' ? '設定密碼' : '輸入密碼'"
            :class="{ 'is-invalid': invalid.includes('password') }" :aria-invalid="invalid.includes('password')"
            :aria-describedby="invalid.includes('password') ? 'login-error' : mode === 'signUp' ? 'login-password-rule' : undefined"
          />
          <p v-if="mode === 'signUp'" id="login-password-rule" class="login-dialog__hint">至少 6 個字元</p>
          <!-- 畫在「密碼」那一行的右邊，順序在密碼欄之後：按 Tab 從信箱直接到密碼 -->
          <el-button v-else text type="primary" class="login-dialog__forgot" @click="show('reset')">忘記密碼</el-button>
        </div>
        <p v-if="message" id="login-error" class="login-dialog__text login-dialog__error" role="alert">{{ message }}</p>
        <el-button type="primary" native-type="submit" class="login-dialog__submit" :loading="busy">{{ SUBMIT[mode as Exclude<Mode, 'list'>] }}</el-button>
        <p v-if="mode !== 'reset'" class="login-dialog__switch">
          {{ mode === 'signIn' ? '還沒有帳號？' : '已經有帳號？' }}<el-button text type="primary" @click="show(mode === 'signIn' ? 'signUp' : 'signIn')">{{ mode === 'signIn' ? '註冊' : '登入' }}</el-button>
        </p>
      </form>

      <!-- 用 Google、LINE 第一次登入就會建立帳號，所以清單與註冊表單都寫（2026-12-22，使用者：「註冊畫面加上」）。另開新視窗，填到一半的表單才不會不見 -->
      <p v-if="mode === 'list' || mode === 'signUp'" class="login-dialog__consent">
        {{ mode === 'list' ? '第一次登入就會註冊帳號；' : '' }}註冊即表示你同意<a href="/terms" target="_blank" rel="noopener" class="hub-inline-link">使用條款<span aria-hidden="true">&nbsp;↗</span><span class="visually-hidden">（另開新視窗）</span></a>、<a href="/privacy" target="_blank" rel="noopener" class="hub-inline-link">隱私權政策<span aria-hidden="true">&nbsp;↗</span><span class="visually-hidden">（另開新視窗）</span></a>與<a href="/disclaimer" target="_blank" rel="noopener" class="hub-inline-link">免責聲明<span aria-hidden="true">&nbsp;↗</span><span class="visually-hidden">（另開新視窗）</span></a>。
      </p>
    </el-dialog>
  </ClientOnly>
</template>

<style scoped>
.login-dialog__header {
  display: flex;
  align-items: center;
  min-height: 24px;
}

.login-dialog__header h2 {
  margin: 0;
  font-weight: 600;
}

/* 圖示對齊標題的左緣（16px），按的範圍照樣 44 */
.login-dialog__back {
  width: var(--app-control-height);
  height: var(--app-control-height);
  margin: -8px 0 -8px -12px;
}

.login-dialog__text {
  margin: 0 0 12px;
  line-height: 1.7;
}

.login-dialog__error {
  color: var(--el-color-danger);
}

.login-dialog__providers {
  display: grid;
  gap: 12px;
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
}

/* 整排寬，字置中，圖示固定在左邊；「上次使用」在右邊，不影響字的位置 */
.login-dialog__providers .el-button {
  position: relative;
  width: 100%;
}

.login-dialog__icon {
  position: absolute;
  left: 16px;
  width: 1.25rem;
  height: 1.25rem;
}

.login-dialog__last {
  position: absolute;
  right: 12px;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
  font-weight: 400;
}

.login-dialog__form {
  display: grid;
  gap: 16px;
}

.login-dialog__field {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 8px;
}

.login-dialog__field > .el-input,
.login-dialog__hint {
  grid-column: 1 / -1;
}

/* 跟「密碼」同一行，不把那一行撐高：按的範圍（觸控 44）用負的 margin 退回去 */
.login-dialog__forgot {
  grid-area: 1 / 2;
  height: var(--app-control-height);
  margin: calc((1.5rem - var(--app-control-height)) / 2) 0;
  padding: 0;
}

.login-dialog__form .login-dialog__error {
  margin: 0;
}

.login-dialog__form .is-invalid {
  --el-input-border-color: var(--el-color-danger);
  --el-input-hover-border-color: var(--el-color-danger);
}

.login-dialog__hint {
  margin: 0;
  color: var(--el-text-color-secondary);
}

.login-dialog__submit {
  width: 100%;
}

.login-dialog__switch {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: -8px 0;
}

.login-dialog__switch .el-button {
  padding-inline: 4px;
}

.login-dialog__consent {
  margin: 0;
  color: var(--el-text-color-regular);
  line-height: 1.7;
}

.login-dialog__consent a {
  white-space: nowrap;
}

.login-dialog__form + .login-dialog__consent {
  margin-top: 16px;
}
</style>

<!-- 面板掛在 <body>：寬度蓋過 .condition-panel--narrow 的 600 -->
<style>
@media (min-width: 768px) {
  html .el-dialog.condition-panel.login-dialog {
    width: min(400px, 92vw) !important;
  }
}
</style>
