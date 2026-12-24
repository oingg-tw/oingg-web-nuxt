// 業務中台的錯誤回應（RFC 9457 problem+json：`detail` 是說明、`code` 給程式分支用），讀法只寫這一份。
//
// `error` 是 unknown，網路層的失敗沒有 data，每一層都可能不是物件：在這裡擋掉、不丟 TypeError，呼叫端的契約是「同步失敗不要把畫面弄壞」
function problemOf(error: unknown): { detail?: unknown; code?: unknown; field?: unknown } {
  const data = (error as { data?: unknown } | null | undefined)?.data
  return data && typeof data === 'object' ? data : {}
}

// 業務中台的說明（detail）不給使用者看，也不從裡面找字（2026-12-25）：那是寫給接 API 的人看的，語言與措辭都會變。提示用呼叫端自己的中文，
// 要分支看 businessErrorCode，要數字看回應裡各自的欄位（earliestPriceDate、shortfalls…）

// 同一個錯誤的 HTTP 狀態碼。2026-10-05 從 useUserWatchlist.ts 搬過來：持股管理是第二個需要分辨
// 409（重複）／404（不存在）的呼叫端。
//
// 名字刻意不叫 statusOf：app/utils 的 export 會被自動匯入到整個 app，通名遲早被某個檔案的同名區域
// 函式靜默遮蔽——那正是這一天稍早 REQUEST_TIMEOUT_MS 能並存九份沒人發現的原因。
export function businessErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null
  const status = (error as { statusCode?: unknown; status?: unknown }).statusCode ?? (error as { status?: unknown }).status
  return typeof status === 'number' ? status : null
}

// 業務中台的錯誤代碼：只有呼叫端需要分支的錯誤才帶，帶了就是回應裡唯一穩定的部分（`detail` 的措辭不保證）。一律轉小寫，比對點不用管大小寫
export function businessErrorCode(error: unknown): string | null {
  const { code } = problemOf(error)
  return typeof code === 'string' ? code.toLowerCase() : null
}

// 跟著代碼一起給的欄位代號（unknown_filter_field）
export function businessErrorField(error: unknown): string | null {
  const { field } = problemOf(error)
  return typeof field === 'string' ? field : null
}
