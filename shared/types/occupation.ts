// GET /api/hub/occupations — 職業頁（/macro/occupations、/macro/occupations/{slug}）。勞動部職類別薪資調查，只有領薪水的全時員工。
// 名稱裡的「|」是圖上放不下一行時折行的地方（server/utils/occupation-names.ts），寫成文字時拿掉
export interface OccupationEntry {
  slug: string
  name: string
  // 調查裡的原文與搜尋得到它的其他說法
  source: string
  words: string
  // 平均全年薪資（元）
  pay: number
  people: number
  // 跟兩年前比變動幾 %；沒有同一種口徑的數字是 null
  change: number | null
}

export interface OccupationIndustry {
  code: string
  name: string
  pay: number
  people: number
}

// 全年薪資是調查前一年的（2025 年調查寫的是 2024 年），所以只給薪資的年份，不給調查年
export interface OccupationPageData {
  // 選好的那一種；全部職業的那一頁是 null
  slug: string | null
  payYear: number
  comparedYear: number
  // 由薪水高到低
  occupations: OccupationEntry[]
  // 沒選職業：做的人最多的幾種，換一個行業最多差多少
  ranges: { slug: string; low: OccupationIndustry; high: OccupationIndustry }[]
  // 選了職業：它在各行業的薪水，由高到低
  industries: OccupationIndustry[]
}
