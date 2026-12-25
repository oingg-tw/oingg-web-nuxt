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
  // 公股事業（2026-12-07，數據中台 f4043963；使用者選「標公股、不併集團」，再選「頁面也標」）：跟篩選欄位 isGovernmentControlled.EOD 同一份名單。
  // 業務中台照轉之前沒有這個鍵，當成不是
  isGovernmentControlled?: boolean
}

export interface BusinessGroup {
  key: string
  name: string
  head: { symbol: string; name: string | null }
  source: string
  members: BusinessGroupMember[]
  // 合計市值（元）與它的收盤日（2026-12-07，數據中台 715181d0／b2f48ee0，使用者選「合計市值」排集團）：同集團互相持有的部分只算一次，
  // 成員都沒有市值時 null。業務中台照轉之前沒有這兩個鍵，畫成沒有
  marketCap?: number | null
  marketCapDate?: string | null
}

export interface BusinessGroupOfStock {
  symbol: string
  asOf: string | null
  group: BusinessGroup | null
  // 被問的這一家是公股事業時的依據（不屬於任何集團也有，例如兆豐金）；不是公股事業是 null
  governmentControl?: { evidence: string } | null
}

export interface BusinessGroups {
  asOf: string | null
  entries: BusinessGroup[]
}

export interface BusinessGroupNode {
  key: string
  symbol: string
  name: string
  // 灰框的標籤（集團頭、人工對照、公股）；這一家另外標，是實心的
  tags: string[]
  current: boolean
  evidence: string
  // 這一家的另一行灰字：基本資料頁的公股依據（只有被問的那一家有，端點只給它的）
  note: string
  children: BusinessGroupNode[]
}

const RELATION_TAGS: Record<string, string> = { head: '集團頭', curated: '人工對照' }

const nameOf = (member: { symbol: string; name: string | null }) => member.name ?? member.symbol

// 成員照 parent 組成樹：上層也在集團裡的掛在它底下（人工對照的也可以帶上層，2026-12-08 晶達掛研揚）；其餘（集團頭、家族合併進來的、
// 沒帶上層的人工對照，或上層不在名單裡的）是第一層，
// 集團頭排最前，其餘照上游的順序（代號）。上游保證沒有環，保險起見走過的不再走
// current：這一頁講的那一家（基本資料頁），或全市場那一頁連過來、搜到的那幾家
export function businessGroupTree(group: BusinessGroup, current: string | ReadonlySet<string> | null = null, currentNote = ''): BusinessGroupNode[] {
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
      tags: [...(RELATION_TAGS[member.relation] ? [RELATION_TAGS[member.relation]!] : []), ...(member.isGovernmentControlled ? ['公股'] : [])],
      current: isCurrent(member.symbol),
      evidence: member.evidence.join('；'),
      note: isCurrent(member.symbol) ? currentNote : '',
      children: build(member.symbol)
    }))
  return build(null)
}

// 答句（卡片前的一句，80 字內）：屬於哪個集團、集團頭、幾家；這一家底下還有誰。找不到就說找不到，不說「不屬於」（附註只看得到持股 20% 以上）。
// 公股事業先說（政府不當集團頭，答「屬於哪個集團」時它是最要緊的一件），依據在卡片裡
export function businessGroupAnswer(response: BusinessGroupOfStock | null | undefined, shortName: string): string | null {
  if (!response) return null
  const group = response.group
  const government = !!response.governmentControl
  if (!group) return government ? `${shortName}是公股事業；財報附註裡找不到跟它同集團的上市櫃公司。` : `財報附註裡找不到跟${shortName}同集團的上市櫃公司。`
  const count = `集團裡有 ${group.members.length} 家上市櫃公司`
  const lead = government ? `${shortName}是公股事業，` : shortName
  if (group.head.symbol === response.symbol) return `${lead}${government ? '也' : ''}是${group.name}的集團頭，${count}。`
  const children = group.members.filter(member => member.parent === response.symbol).map(nameOf)
  const held = children.length > 3 ? `${children.slice(0, 3).join('、')}等 ${children.length} 家` : children.join('、')
  return `${lead}屬於${group.name}（集團頭：${nameOf(group.head)}），${count}${held ? `；${shortName}持有其中的${held}` : ''}。`
}

// 公股依據那一行（基本資料頁）：在集團裡就掛在樹上這一家底下，不在集團裡就自己一張卡片
export const businessGroupGovernmentNote = (response: BusinessGroupOfStock | null | undefined): string => (response?.governmentControl ? `公股：${response.governmentControl.evidence}` : '')

// 合計市值最大的那一群（上游已照合計市值排，這裡不靠順序）；都沒有合計市值時 null
export function largestBusinessGroup(groups: BusinessGroup[]): (BusinessGroup & { marketCap: number }) | null {
  const withCap = groups.filter((group): group is BusinessGroup & { marketCap: number } => typeof group.marketCap === 'number')
  return withCap.length ? withCap.reduce((best, group) => (group.marketCap > best.marketCap ? group : best)) : null
}

// 全市場那一頁的答句：照合計市值排，收盤日寫在這裡一次（每一列共用）。業務中台還沒轉合計市值時，講家數最多的那一群
export function businessGroupsAnswer(response: BusinessGroups | null | undefined): string | null {
  const groups = response?.entries ?? []
  if (!groups.length) return null
  const companies = new Set(groups.flatMap(group => group.members.map(member => member.symbol))).size
  const lead = `從財報附註串出 ${groups.length} 個集團、${companies} 家上市櫃公司`
  const top = largestBusinessGroup(groups)
  if (top) return `${lead}，照合計市值排，最大的是${top.name} ${formatMoney(top.marketCap)}${top.marketCapDate ? `（${top.marketCapDate} 收盤）` : ''}。`
  const largest = groups.reduce((best, group) => (group.members.length > best.members.length ? group : best))
  return `${lead}，最多的是${largest.name} ${largest.members.length} 家。`
}

// 全市場那一頁每一群收起來時，名稱後面的灰字：幾家、合計市值。收盤日跟答句的不同才寫（全站「每列共用的日期寫一次」）
export function businessGroupSize(group: BusinessGroup, sharedDate: string | null): string {
  if (typeof group.marketCap !== 'number') return `${group.members.length} 家`
  const date = group.marketCapDate && group.marketCapDate !== sharedDate ? `（${group.marketCapDate}）` : ''
  return `${group.members.length} 家・合計市值 ${formatMoney(group.marketCap)}${date}`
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
  '兩群公司一起投資 2 家以上關聯企業，而且至少一方把對方列為關係人，就併成同一個集團。自動規則分開、但財報看得到關聯的，本站用人工對照表補上，標「人工對照」：集團合計持股 10% 以上、而且一方的財報把對方列為關聯企業或具重大影響的，或公認同一家族、雙方財報互列為關係人的。歸屬有爭議的，參考新聞報導等外界的分法。',
  '附註只列持股 20% 以上的子公司與關聯企業，小額交叉持股看不到；沒有用共同董事判斷；只列上市櫃公司，興櫃與未上市的子公司不列。',
  '標「公股」的是政府實際控制的公司：政府機關、國營事業、公股行庫合計是最大股東，股權分散表或財報看得到，本站一家一家判斷、附上依據。政府不當集團頭，公股事業的子公司照上面的規則歸到它的集團。'
]

// 全市場那一頁另加的一段（數據中台 12-07 給的算法；例子用假設的公司，真的持股比例會變）
export const BUSINESS_GROUP_MARKET_CAP_NOTE = '合計市值：每家公司的收盤市值，只算沒被同集團其他公司持有的那一部分，再加總（例如甲公司持有乙公司 30%，乙只算 70%），母公司市值裡已經含的子公司不會算兩次。持股比例看財報附表（子公司與權益法投資）；剛掛牌還沒有市值的公司不計，停止買賣的公司用最後一次成交的市值。'
