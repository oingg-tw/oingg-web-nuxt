// Shared visibility flag for the single global <LoginDialog/> mounted once in app.vue —
// lets any component (UserMenuButton, or a gated "+" action like the screener's) open the
// same login flow.
// reason（2026-10-20）：為什麼要登入的一句話，顯示在對話框裡（例如觀察清單的欄位設定）。open 常直接當 @click 用，
// 第一個參數會是事件物件，所以只收字串。
// returnTo（2026-12-29）：登入成功後要去的地方，null 是留在原頁。LINE 登入失敗的那一頁設：登入成功後停在失敗畫面，看起來像沒登入
export function useLoginDialog() {
  const visible = useState('login-dialog-visible', () => false)
  const reason = useState<string | null>('login-dialog-reason', () => null)
  const returnTo = useState<string | null>('login-dialog-return-to', () => null)
  return {
    visible,
    reason,
    returnTo,
    open: (why?: unknown) => {
      reason.value = typeof why === 'string' ? why : null
      visible.value = true
    },
    close: () => { visible.value = false }
  }
}
