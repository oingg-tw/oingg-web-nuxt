import { ElMessageBox } from 'element-plus'
import type { Auth } from 'firebase/auth'

const FLAG = 'sign-in-again'
let asking = false

// 登入失效（useAuthedFetch）：說一聲、登出，整頁重載後打開登入視窗。要重載是因為開著沒重新整理的分頁還拿舊的登入設定，在原地登入
// 會拿到同一種不收的憑證。好幾個請求同時失效只問一次
export async function askToSignInAgain(auth: Auth) {
  if (asking) return
  asking = true
  await ElMessageBox.alert('你的登入已經失效，請重新登入。', '請重新登入', {
    confirmButtonText: '重新登入', showClose: false, closeOnClickModal: false, closeOnPressEscape: false
  }).catch(() => {})
  const { signOut } = await import('firebase/auth')
  await signOut(auth).catch(() => {})
  // 無痕視窗可能不給存：登入視窗不會自己打開，頁首的「登入」還在
  try { sessionStorage.setItem(FLAG, '1') } catch {}
  window.location.reload()
}

export function takeSignInAgain(): boolean {
  try {
    const again = sessionStorage.getItem(FLAG) === '1'
    sessionStorage.removeItem(FLAG)
    return again
  } catch {
    return false
  }
}
