// 選股策略頁（/screener/strategies）的出處說明：業務中台範本說明「——」後面那段（前面是看哪幾支指標，那一列已經寫了）；沒有「——」就整段。
// scripts/check-screener-strategies.mjs 直接 import 這個檔案，所以不寫 import
export function strategyIntro(description: string | null | undefined): string {
  const text = (description ?? '').trim()
  const cut = text.indexOf('——')
  return cut >= 0 ? text.slice(cut + 2).trim() : text
}
