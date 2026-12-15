// 業務中台的錯誤回應（RFC 9457 problem+json：`detail` 是說明、`code` 給程式分支用），讀法只寫這一份。
//
// `error` 是 unknown，網路層的失敗沒有 data，每一層都可能不是物件：在這裡擋掉、不丟 TypeError，呼叫端的契約是「同步失敗不要把畫面弄壞」
function problemOf(error: unknown): { detail?: unknown; code?: unknown; field?: unknown } {
  const data = (error as { data?: unknown } | null | undefined)?.data
  return data && typeof data === 'object' ? data : {}
}

// 原文，給程式讀（超賣的日期與股數，oversoldMessage）；要顯示給使用者的用下面的 describeBusinessError。沒有說明時是 null、不給預設字串：
// 呼叫端要分得出「上游給了理由」與「這是一次沒有理由的失敗」
export function businessErrorDetail(error: unknown): string | null {
  const { detail } = problemOf(error)
  return typeof detail === 'string' && detail ? detail : null
}

// 給使用者看的那句，只收中文：業務中台的 detail 都是英文，正式環境的 502 也照帶「Could not reach the analysis service」
// （2026-11-08 查過；業務中台 同一天起讀不到減資或分割事件時，持股的讀寫也回這個 502），放進提示就是一句看不懂的英文。
// null 時呼叫端用自己的中文預設句。
// ponytail: 認的是「有沒有漢字」，業務中台哪天帶了不該給人看的中文也會照顯示；要更嚴就改成依 businessErrorCode 對照中文
export function describeBusinessError(error: unknown): string | null {
  const detail = businessErrorDetail(error)
  return detail && /\p{Script=Han}/u.test(detail) ? detail : null
}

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
