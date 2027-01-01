// 安盈總經的側欄（2026-12-26，設計待選 #macro-site：照主題分組，同首頁那張表的順序）。每一頁列在它那一組，MACRO_PAGES 多一頁、這裡沒排到的話
// scripts/check-sub-sites.mjs 會擋。10-21～12-26 景氣時鐘是首頁、排第一（使用者那時：「總經特區拿 景氣時鐘 當首頁」）
export interface MacroNavNode {
  label: string
  to: string
  heading?: string
}

const page = (slug: string, heading?: string): MacroNavNode => ({ label: findMacroPage(slug)!.label ?? findMacroPage(slug)!.topic, to: macroPagePath(slug), heading })

export const MACRO_NAV_ITEMS: MacroNavNode[] = [
  { label: '最新數字', to: '/macro' },
  { label: '景氣時鐘', to: '/macro/business-cycle-clock', heading: '景氣' },
  page('gdp-growth'),
  page('purchasing-managers-index'),
  page('export-orders'),
  page('inflation', '物價與就業'),
  page('unemployment'),
  { label: '職業薪水', to: '/macro/occupations' },
  page('policy-rate', '利率與資金'),
  page('bond-yield'),
  page('money-supply'),
  page('exchange-rate', '匯率與房市'),
  page('housing'),
  { label: '大事件年表', to: '/macro/market-events', heading: '台股' }
]
