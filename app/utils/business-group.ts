// 集團股（2026-12-07，數據中台 12-06 的兩支端點，業務中台照轉成 GET /stocks/{symbol}/business-group 與 GET /stocks/business-groups）：
// 使用者 12-06 在數據中台說「照建議做，自動分群加人工對照表，做好以後告訴前端web，讓他設計UIUX給投資人」，12-07 在這裡選「兩塊都做」
//（基本資料頁一段＋全市場一頁），看了設計稿再要「樹狀圖元件…這樣就可以遞迴渲染」。設計 https://claude.ai/artifact/KyoyhPk8xGi8nHmtbdJh4H
// 集團是數據中台從財報附註串出來的，不是官方名單；group.key 會跟著集團頭換，網址不用它（錨點用公司代號 #c-代號）

export interface BusinessGroupMember {
  symbol: string
  name: string | null
  // head／controlled／family／curated；新值照轉（業務中台不寫死列舉），不認得的當一般成員
  relation: string
  parent: string | null
  evidence: string[]
}

export interface BusinessGroup {
  key: string
  name: string
  head: { symbol: string; name: string | null }
  source: string
  members: BusinessGroupMember[]
}

export interface BusinessGroupOfStock {
  symbol: string
  asOf: string | null
  group: BusinessGroup | null
}

export interface BusinessGroups {
  asOf: string | null
  groups: BusinessGroup[]
}

export interface BusinessGroupNode {
  key: string
  symbol: string
  name: string
  // 灰框的標籤（集團頭、人工對照）；這一家另外標，是實心的
  tags: string[]
  current: boolean
  evidence: string
  children: BusinessGroupNode[]
}

const RELATION_TAGS: Record<string, string> = { head: '集團頭', curated: '人工對照' }

const nameOf = (member: { symbol: string; name: string | null }) => member.name ?? member.symbol

// 成員照 parent 組成樹：上層也在集團裡的掛在它底下；其餘（集團頭、家族合併、人工對照進來的，或上層不在名單裡的）是第一層，
// 集團頭排最前，其餘照上游的順序（代號）。上游保證沒有環，保險起見走過的不再走
// current：這一頁講的那一家（基本資料頁），或全市場那一頁連過來、搜到的那幾家
export function businessGroupTree(group: BusinessGroup, current: string | ReadonlySet<string> | null = null): BusinessGroupNode[] {
  const isCurrent = (symbol: string) => (typeof current === 'string' ? symbol === current : !!current?.has(symbol))
  const inGroup = new Set(group.members.map(member => member.symbol))
  const childrenOf = new Map<string | null, BusinessGroupMember[]>()
  for (const member of group.members) {
    const parent = member.parent && inGroup.has(member.parent) && member.parent !== member.symbol ? member.parent : null
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), member])
  }
  const seen = new Set<string>()
  const build = (parent: string | null): BusinessGroupNode[] => (childrenOf.get(parent) ?? [])
    .filter((member) => {
      if (seen.has(member.symbol)) return false
      seen.add(member.symbol)
      return true
    })
    .sort((a, b) => Number(b.relation === 'head') - Number(a.relation === 'head'))
    .map(member => ({
      key: member.symbol,
      symbol: member.symbol,
      name: nameOf(member),
      tags: RELATION_TAGS[member.relation] ? [RELATION_TAGS[member.relation]!] : [],
      current: isCurrent(member.symbol),
      evidence: member.evidence.join('；'),
      children: build(member.symbol)
    }))
  return build(null)
}

// 答句（卡片前的一句，80 字內）：屬於哪個集團、集團頭、幾家；這一家底下還有誰。找不到就說找不到，不說「不屬於」（附註只看得到持股 20% 以上）
export function businessGroupAnswer(response: BusinessGroupOfStock | null | undefined, shortName: string): string | null {
  if (!response) return null
  const group = response.group
  if (!group) return `財報附註裡找不到跟${shortName}同集團的上市櫃公司。`
  const count = `集團裡有 ${group.members.length} 家上市櫃公司`
  if (group.head.symbol === response.symbol) return `${shortName}是${group.name}的集團頭，${count}。`
  const children = group.members.filter(member => member.parent === response.symbol).map(nameOf)
  const held = children.length > 3 ? `${children.slice(0, 3).join('、')}等 ${children.length} 家` : children.join('、')
  return `${shortName}屬於${group.name}（集團頭：${nameOf(group.head)}），${count}${held ? `；${shortName}持有其中的${held}` : ''}。`
}

// 全市場那一頁的答句
export function businessGroupsAnswer(response: BusinessGroups | null | undefined): string | null {
  const groups = response?.groups ?? []
  if (!groups.length) return null
  const companies = new Set(groups.flatMap(group => group.members.map(member => member.symbol))).size
  const largest = groups.reduce((best, group) => (group.members.length > best.members.length ? group : best))
  return `從財報附註串出 ${groups.length} 個集團、${companies} 家上市櫃公司，最多的是${largest.name} ${largest.members.length} 家。`
}

// 全市場那一頁每一群收起來時的第二行：集團頭與前幾家成員（找得到熟悉的名字就知道是哪一群）
export function businessGroupPreview(group: BusinessGroup, shown = 5): string {
  const others = group.members.filter(member => member.symbol !== group.head.symbol).map(nameOf)
  const rest = others.length > shown ? `${others.slice(0, shown).join('、')}…` : others.join('、')
  return `集團頭 ${nameOf(group.head)} ${group.head.symbol}${rest ? `・${rest}` : ''}`
}

// 「集團怎麼判斷的？」（基本資料頁的 guide 與全市場那一頁共用）：數據中台 openapi 的規則與限制，寫成讀者的話
export const BUSINESS_GROUP_GUIDE: string[] = [
  '這裡的集團是本站從公開資訊觀測站的財報附註串起來的，不是官方名單。',
  '每家公司只認一個上層：財報寫的母公司或最終控制者、合併它的公司、持股 20% 以上最多的那家，或財報寫的具重大影響的投資者；一路往上追到最上層，那家就是集團頭。',
  '兩群公司一起投資 2 家以上關聯企業，而且至少一方把對方列為關係人，就併成同一個集團。自動規則分開、但財報看得到關聯的（例如長榮、鴻海），本站用人工對照表補上，標「人工對照」。',
  '附註只列持股 20% 以上的子公司與關聯企業，小額交叉持股看不到；沒有用共同董事判斷；只列上市櫃公司，興櫃與未上市的子公司不列。'
]
