import type { PublicPayGrade, PublicPayPage, PublicPayType } from '#shared/types/public-pay'

// 公務員、警察、老師、軍人的月薪頁（/macro/occupations/teacher）：叫法、橫條與「一直在同一階」那張圖的位置。只算位置；scripts/check-occupations.mjs 直接載入

export interface PublicPayKind {
  type: PublicPayType
  label: string
  // 一階叫什麼、每月會往上加的那一份、固定的那一份
  unit: string
  question: string
  base: string
  allowance: string
  // 怎麼升一級（條文由政府資料後台 2027-01-01 核對：考績法第 7 條、警察人員人事條例第 32 條、教師成績考核辦法第 4 條、教師待遇條例第 12 條、軍人待遇條例第 8 條）
  rule: string
  // 一打開先看的那一階；有人數的看人最多的那一階
  first?: string
  // 沒有算進去的
  missing: string
  // 沒有列出來的
  left?: string
  // 職業薪水頁的搜尋也找得到
  words: string
}
export const PUBLIC_PAY_KINDS: PublicPayKind[] = [
  { type: 'civil-servant', label: '公務員', unit: '職等', question: '每個職等領多少？', base: '本俸', allowance: '專業加給', rule: '考績乙等以上就升一級。每年都升的話，', missing: '', words: '公務人員 公職 高考 普考 初考 職等 公教' },
  { type: 'police-officer', label: '警察', unit: '官階', question: '每個官階領多少？', base: '本俸', allowance: '專業加給', rule: '考績乙等以上就升一級。每年都升的話，', missing: '警勤加給另外算，實際會更多。', words: '警員 員警 警官 刑警 巡佐 派出所' },
  { type: 'teacher', label: '老師', unit: '學歷或職稱', question: '什麼學歷、什麼職稱，領多少？', base: '本薪', allowance: '學術研究加給', rule: '評定通過就升一級。每年都升的話，', first: '大學畢業', missing: '', words: '教師 教授 講師 國小老師 國中老師 高中老師 大學老師' },
  { type: 'soldier', label: '軍人', unit: '軍階', question: '每個軍階領多少？', base: '俸額', allowance: '專業加給', rule: '每滿一年升一級，', first: '少尉', missing: '志願役加給另外算，實際會更多。', left: '上將的加給沒有資料，沒有列。', words: '志願役 士兵 士官 軍官 國軍 阿兵哥 少尉 中尉 上尉 少校' }
]
export const publicPayPath = (type: PublicPayType) => `/macro/occupations/${type}`
export function searchPublicPay(text: string): PublicPayKind[] {
  const query = searchKey(text)
  return query ? PUBLIC_PAY_KINDS.filter(kind => [kind.label, ...kind.words.split(' ')].some(word => searchKey(word).includes(query) || query.includes(searchKey(word)))) : []
}

// 句子裡的叫法：高中以下的老師是照學歷分的
export const gradeTitle = (grade: PublicPayGrade) => (grade.group === '國小到高中' ? `${grade.name}的老師` : grade.name)
export const monthlyPays = (grade: PublicPayGrade) => grade.steps.map(({ total }) => total)
const lowest = (grade: PublicPayGrade) => monthlyPays(grade)[0]!
const highest = (grade: PublicPayGrade) => monthlyPays(grade).at(-1)!
const yuan = (value: number) => groupThousands(String(value))
export const payRange = (grade: PublicPayGrade) => (grade.steps.length > 1 ? `${yuan(lowest(grade))}～${yuan(highest(grade))} 元` : `${yuan(lowest(grade))} 元`)
export const payRangeShort = (grade: PublicPayGrade) => (grade.steps.length > 1 ? `${(lowest(grade) / 1e4).toFixed(1)}～${(highest(grade) / 1e4).toFixed(1)}` : (highest(grade) / 1e4).toFixed(1))
export const firstGrade = (page: PublicPayPage, kind: PublicPayKind) => page.grades.find(grade => grade.name === kind.first) ?? page.grades.reduce((most, grade) => ((grade.people ?? 0) > (most.people ?? 0) ? grade : most))
export const isLargest = (page: PublicPayPage, grade: PublicPayGrade) => grade.people !== null && page.grades.every(other => other.people! <= grade.people!)

const pct = (value: number) => Number((value * 100).toFixed(2))

// 橫條：最低到最高，位置是百分比
export function payScale(grades: PublicPayGrade[]) {
  const from = Math.floor(Math.min(...grades.map(lowest)) / 1e4 - 0.3), to = Math.ceil(Math.max(...grades.map(highest)) / 1e4 + 0.2)
  const at = (value: number) => pct((value / 1e4 - from) / (to - from))
  return {
    ticks: Array.from({ length: to }, (_, index) => index + 1).filter(tick => tick % 2 === 0 && tick > from && tick < to).map(tick => ({ tick, at: at(tick * 1e4) })),
    bar: (grade: PublicPayGrade) => ({ left: at(lowest(grade)), right: pct(1) - at(highest(grade)) })
  }
}

// 同一階最多服役幾年（從任官算；服役條例第 6 條、志願士兵服役條例第 4 條），到頂以後的平線只畫到那裡
export const SERVICE_LIMITS: Record<string, number> = { 上等兵: 10, 少尉: 12, 中尉: 12, 上尉: 17, 少校: 22, 中校: 26, 上校: 30 }
const YEARS = 26
// 圖高約 260px：一行字大約是它的 7%
const LINE = 7
export interface PayPath { label: string; mine: boolean; points: string; end: { x: number; y: number }; flatTo: number | null; labelTop: number }
// 一直在同一階：一年升一級，每年的月薪。座標是百分比
export function payPaths(grade: PublicPayGrade, references: PublicPayPage['references']) {
  const mine = monthlyPays(grade)
  const lines = [...references.filter(({ pays }) => pays.join() !== mine.join()).map(line => ({ ...line, mine: false })), { label: grade.name, pays: mine, mine: true }]
  const from = Math.floor(Math.min(...lines.map(({ pays }) => pays[0]!)) / 1e4 - 0.3), to = Math.ceil(Math.max(...lines.map(({ pays }) => pays.at(-1)!)) / 1e4 + 0.6)
  const x = (year: number) => pct((year - 1) / (YEARS - 1)), y = (value: number) => pct(1 - (value / 1e4 - from) / (to - from))
  const taken: number[] = []
  const paths = lines.map(({ label, pays, mine: isMine }): PayPath => {
    const end = { x: x(pays.length), y: y(pays.at(-1)!) }, last = Math.min(YEARS, (isMine && SERVICE_LIMITS[grade.name]) || YEARS)
    // 名字寫在右端那條平線的上面；壓到別條線或別的名字就換到下面
    const labelTop = isMine ? 0 : [end.y - LINE - 1, end.y + 1, end.y + LINE + 1].find(top => !taken.some(other => Math.abs(other - top) < LINE)
      && !lines.some(other => other.pays !== pays && y(other.pays.at(-1)!) > top && y(other.pays.at(-1)!) < top + LINE)) ?? end.y - LINE - 1
    if (!isMine) taken.push(labelTop)
    return { label, mine: isMine, points: pays.map((pay, index) => `${x(index + 1)},${y(pay)}`).join(' '), end, flatTo: last > pays.length ? x(last) : null, labelTop }
  })
  const every = to - from > 6 ? 2 : 1
  return {
    paths,
    payTicks: Array.from({ length: to - from - 1 }, (_, index) => from + 1 + index).filter(tick => (tick - from - 1) % every === 0).map(tick => ({ tick, at: y(tick * 1e4) })),
    yearTicks: [1, 5, 10, 15, 20, 25].map(year => ({ year, at: x(year) }))
  }
}
