// GET /api/hub/public-pay?type=teacher — 公務員、警察、老師、軍人的月薪（/macro/occupations/teacher）。官方薪級表上的金額（元），不是實際領到的平均
export type PublicPayType = 'civil-servant' | 'police-officer' | 'teacher' | 'soldier'

export interface PublicPayGrade {
  name: string
  // 同一組的排在一起；groupTitle 只有名稱看不出是哪一組時才寫（老師的「國小到高中」「大學」）
  group: string
  groupTitle: string | null
  // 由低到高每一級：本俸與固定的加給（老師是學術研究加給，會跟著級數變）
  steps: { base: number; allowance: number; total: number }[]
  // 當主管才有的加給
  supervisor: number | null
  // 有幾人、平均年資（只有公務員與警察）
  people: number | null
  serviceYears: number | null
}

export interface PublicPayPage {
  type: PublicPayType
  effectiveFrom: string
  // 人數是哪一年底的；沒有人數是 null
  peopleYear: number | null
  // 由高到低
  grades: PublicPayGrade[]
  // 一直在同一階的圖拿來比的三條
  references: { label: string; pays: number[] }[]
}
