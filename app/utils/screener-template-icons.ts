import { CircleCheck, Clock, Collection, Coin, DataAnalysis, Histogram, Key, Lock, Money, OfficeBuilding, Odometer, PieChart, Refresh, TrendCharts, Trophy, Umbrella, Wallet } from '@element-plus/icons-vue'
import type { Component } from 'vue'
import type { ScreenerTemplate } from '~/composables/screener/useScreenerTemplates'
import type { ColumnPresetTemplate } from '~/composables/screener/useScreenerColumnPresets'

// 2026-09-11 從 ScreenerNewPresetDialog／ScreenerNewColumnPresetDialog 抽出：訪客的策略挑選器（現在是 ScreenerGuestStrategyPicker）
// 也要同一份「先比穩定 key、再退回中文名關鍵字」的範本→圖示對應（同 ScreenerIndicatorPickerBody 的 iconForCategory）；三份會漂，
// 兩份已經漂了。

// 範本分類的圖示。普通股的 category 是業務中台給的，2026-11-26 起是六種投資風格（0035）；後四個是 ETF 與特別股篩選自己的範本分類
//（useEtfSource、usePreferredSource）。這張表原本列的是 2026-09 的舊分類（大師策略、量化因子、台股籌碼面、存股主題），改成投資風格後一個都
// 對不上：新增篩選的分類格子全是同一個預設圖示，訪客挑選器 12 組裡 5 組也是（2026-11-28 改）。不認得的分類照舊用預設圖示，開發時在主控台
// 提醒：上游改分類名稱時這張表要跟著改
const FILTER_TEMPLATE_CATEGORY_ICONS: Record<string, Component> = {
  價值型: Money,
  成長型: TrendCharts,
  股利型: Coin,
  品質型: CircleCheck,
  趨勢型: Odometer,
  防禦型: Umbrella,
  // 2026-12-23 起改寫看的是哪一類數字（業務中台），上面六個拿掉之後刪
  估值: Money,
  成長: TrendCharts,
  股利: Coin,
  財務: CircleCheck,
  波動: Umbrella,
  基金類型: PieChart,
  主動或被動: DataAnalysis,
  股息: Coin,
  條款: Key
}

export function filterTemplateCategoryIcon(category: string): Component {
  const icon = FILTER_TEMPLATE_CATEGORY_ICONS[category]
  if (!icon && import.meta.dev) console.warn(`[screener-templates] no icon mapped for category "${category}" — add one in screener-template-icons.ts`)
  return icon ?? Collection
}

// Per-template icon, distinct from the category grid above — real design gap fixed 2026-09-11
// (reported live: most of GET /screener/templates' 7 free entries share the same 大師策略
// category, so keying off category alone painted almost every tile in the guest onboarding
// dialog's own grid with the identical Trophy icon, defeating the point of an icon grid).
// Matched by the template's own NAME against this app's already-established financial-dimension
// icon vocabulary (the one the 大師徽章 page used until 2026-12-05) — each strategy's real subject
// (value/volatility/dividend stability/resilience/earnings quality/turnaround/growth) already
// maps cleanly onto one of those 8 dimensions, a much more meaningful signal than which internal
// catalog bucket 數據中台 happened to file it under. Falls back to the category icon (never a
// bare unmatched default) so a future template this list hasn't been updated for still gets a
// reasonable icon instead of none.
const FILTER_TEMPLATE_NAME_KEYWORDS: { pattern: RegExp; icon: Component }[] = [
  { pattern: /價值|安全邊際|低估/, icon: Money },
  { pattern: /波動|穩定|防禦/, icon: Umbrella },
  { pattern: /股利|殖利率|存股|配息/, icon: Coin },
  { pattern: /韌性|風險|預警|地雷|危機/, icon: Lock },
  { pattern: /品質|操縱|保守|真實/, icon: CircleCheck },
  { pattern: /轉機|反轉|困境|翻身/, icon: Refresh },
  { pattern: /成長|動能/, icon: TrendCharts }
]

export function filterTemplateIcon(template: ScreenerTemplate): Component {
  // 分類先（2026-11-28）：分類現在是投資風格，同一種風格同一個圖示（挑選器照風格排，看得出哪幾組是一類）；分類不認得才看名稱的關鍵字
  return FILTER_TEMPLATE_CATEGORY_ICONS[template.category] ?? FILTER_TEMPLATE_NAME_KEYWORDS.find(({ pattern }) => pattern.test(template.name))?.icon ?? filterTemplateCategoryIcon(template.category)
}

// Real bug fixed 2026-09-11 (see ScreenerNewColumnPresetDialog.vue's own git history) — rewritten
// against GET /screener/column-preset-templates' real 9 keys (overview/valuation/dividendIncome/
// profitability/dupont/balanceSheetHealth/operatingEfficiency/growth/cashFlowQuality), reusing
// this app's own already-established icon vocabulary for the same financial-analysis dimensions
// (the one the 大師徽章 page used until 2026-12-05) rather than inventing a second, competing icon set.
const COLUMN_TEMPLATE_ICONS_BY_KEY: Record<string, Component> = {
  overview: Odometer,
  valuation: Money,
  dividendIncome: Coin,
  profitability: PieChart,
  dupont: Histogram,
  balanceSheetHealth: Lock,
  operatingEfficiency: Refresh,
  growth: TrendCharts,
  cashFlowQuality: CircleCheck,
  // 建材營造（業務中台 0043，2026-12-06）：一個產業自己的一組，用站上產業的圖示（同 ScreenerIndicatorPickerBody 的 sector、首頁的產業）
  construction: OfficeBuilding,
  // ETF 與特別股篩選自己的欄位組合範本（useEtfSource、usePreferredSource 的 COLUMN_TEMPLATES；特別股的 valuation 跟普通股同鍵）。2026-11-23 補：
  // 原本沒有對應，開「新增欄位組合」時主控台跳警告、圖示退回獎盃
  performance: TrendCharts,
  size: DataAnalysis,
  cost: Wallet,
  rights: Key,
  'call-risk': Clock
}

// Keyword fallback kept for a template 業務中台 adds or renames later without this file being
// updated in lockstep — same pattern as ScreenerIndicatorPickerBody's iconForCategory.
const COLUMN_TEMPLATE_ICON_KEYWORDS: { pattern: RegExp; icon: Component }[] = [
  { pattern: /總覽/, icon: Odometer },
  { pattern: /估值|價值|估價|安全邊際/, icon: Money },
  { pattern: /領息|股息|殖利率|存股/, icon: Coin },
  { pattern: /獲利能力/, icon: PieChart },
  { pattern: /拆解|杜邦/, icon: Histogram },
  { pattern: /體質|排雷|風險/, icon: Lock },
  { pattern: /效率|周轉|循環/, icon: Refresh },
  { pattern: /成長/, icon: TrendCharts },
  { pattern: /現金流|品質/, icon: CircleCheck }
]

export function columnPresetTemplateIcon(template: ColumnPresetTemplate): Component {
  const byKey = COLUMN_TEMPLATE_ICONS_BY_KEY[template.key]
  if (byKey) return byKey
  const byKeyword = COLUMN_TEMPLATE_ICON_KEYWORDS.find(({ pattern }) => pattern.test(template.name))
  if (byKeyword) return byKeyword.icon
  if (import.meta.dev) {
    console.warn(`[column-preset-templates] no icon mapped for "${template.name}" (key: ${template.key}) — add one in screener-template-icons.ts`)
  }
  return Trophy
}
