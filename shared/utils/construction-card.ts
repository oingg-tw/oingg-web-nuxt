// 建材營造卡片要讀的型錄指標與期別（2026-11-29）：伺服器照這張表讀 metrics-history 的最新一期（cachedConstructionCard），
// 畫面的列在 app/utils/construction-profile.ts 照代碼取。改這裡兩邊一起生效
export const CONSTRUCTION_METRIC_FIELDS: Record<'Q' | 'TTM', readonly string[]> = {
  Q: ['contractLiabilitiesToShareCapital', 'contractAssetsToAssets', 'contractLiabilitiesToAssets', 'deRatio', 'debtRatio'],
  TTM: ['grossMargin', 'operatingMargin', 'inventoryDays']
}
