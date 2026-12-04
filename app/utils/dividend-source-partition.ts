// 配息從哪來的分割：每股營收切成五塊，以及每一塊的白話說明與去處。
//
// Extracted from StockDividendSegmentLine.vue 2026-09-25 because the page and the component were
// each deciding「畫不畫得出來」on their own, and they disagreed. The component's `usable` requires
// EVERY part to be positive — including 留在公司 ＝ 稅後淨利 − 每股股利 — while the page's
// limitAnswer only tested EPS, 營業利益率 and 業外. So any company paying more than it earned that
// year rendered NO chart while the page printed「這一檔的每一塊都是正數，所以畫得出來」.
//
// Not an edge case: four of ten symbols sampled were over 100% payout — 2603 長榮 128.87%,
// 1402 遠東新 170.80%, 2201 裕隆 330.23%, 9910 豐泰 103.72%. Paying out of retained earnings in a
// thin year is ordinary here. One function, both callers, one answer.
//
// Auto-imported (app/utils convention, same as lookback-window.ts) — no explicit import needed.

export interface DividendSourcePart {
  label: string
  amount: number
  // What is left AFTER this part is taken out — the level a deduction column floats at, so the
  // staircase down to 每股股利 is the picture itself. The result column always sits at 0.
  after: number
}

export interface DividendSourceStep {
  // 白話在前，術語在後 — the plain sentence heads the step, the filed name labels the result.
  title: string
  term: string
  to: number
  explain: string
}

export interface DividendSourcePartition {
  revenue: number
  parts: DividendSourcePart[]
  // Exactly five, and the track is built from them — a sixth entry here would give the chart two
  // more bars, so anything that is not a division of the money does not belong in this array.
  steps: DividendSourceStep[]
  // A part-whole picture cannot draw a negative part, and the market produces them in four
  // different ways: 業外 a net gain（1303 南亞）, an operating loss（1301 台塑）, a negative EPS
  // （6916 華凌）, and a payout above 100%（2603 長榮）. All four end up here.
  usable: boolean
}

// 全部改讀申報金額（2026-09-25「整頁改成年度」）。先前是拿三率去推導——`毛利 = 營收 × 毛利率`——
// 因為那時只有近四季有三率而金額沒有年度值。15 支每股金額的 FY 在同一天全部上線之後，推導就沒有理由
// 存在了：申報值不必經過一個四捨五入到兩位的百分比，而且鏈的最後一格直接等於年報公告的 EPS。
//
// 三率本身沒有 FY，所以這個改動不是「換一個口徑」而是「換一組欄位」。
export interface DividendSourceInput {
  revenuePerShare: number | null
  grossProfit: number | null
  operatingIncome: number | null
  eps: number | null
  dividendPerShare: number | null
  // 毛利→營業利益 那一塊的申報明細，用來決定標籤與說明，不參與分割本身。
  operatingExpense?: number | null
  otherOperatingIncome?: number | null
  researchExpense?: number | null
}

// This block is 毛利 − 營業利益, which the partition requires — but that is NOT the filed 營業費用
// whenever 其他營業收益費損淨額 exists, because 營業利益 ＝ 毛利 − 營業費用 ＋ 其他營業收益費損淨額.
// 2330 2026Q2: filed 營業費用 14.23, 其他營業收益 0.31, block 13.92. It shipped for a few hours as
//「營業費用 13.92」, a label naming the wrong line item; the ~5% coverage of the 其他 line is why
// 2317/1101/1216 all reconciled to the cent and hid it.
function opexLabelOf(input: DividendSourceInput): string {
  return (input.otherOperatingIncome ?? 0) !== 0 ? '營業費用淨額' : '營業費用'
}

// 「研發呢」— R&D is not a step of its own; it lives inside this block and for some companies it
// dominates it（2330: 10.39 of 13.92）. Naming the figure answers the question without adding a
// sixth division and the cognitive load that comes with it. Withheld when it exceeds the block it
// sits inside, which a large enough 其他營業收益 can cause — a part may not read as bigger than its
// whole.
function opexExplainOf(input: DividendSourceInput, block: number): string {
  const base = '房租、店員和店長的薪水、水電、招牌和廣告、研發新口味，都在這一塊——不是做咖啡本身，但少了它店開不下去。切完剩下的，才是公司靠本來的生意賺到的錢。'
  const rd = input.researchExpense
  if (rd === null || rd === undefined || rd > block) return base
  const filed = input.operatingExpense
  const other = input.otherOperatingIncome ?? 0
  if (other === 0 || filed === null || filed === undefined) return `${base}其中研發 ${rd.toFixed(2)} 元。`
  // 方向要跟著正負號走。這一欄是「收益減費損」的淨額：為正時營業利益比「毛利減營業費用」高，所以從
  // 費用的角度看是被抵掉；為負時相反，是加上去。先前寫死「扣掉」在負值的公司身上會講反。
  // 金額與科目名都講出來（2026-09-25 使用者要求），而且照這一頁的慣例用咖啡廳解釋（2026-12-05 從餐廳改的，見下面起點那一步）。
  //
  // 例子刻意避開「把店面租出去」與「賣掉舊設備」——那兩個是下一步（業外與稅）用的，而它們在損益表上
  // 真的屬於業外（處分不動產廠房設備損益、租金收入列在營業外收入及支出）。同一個比喻出現在兩個不同
  // 的科目，比不解釋更糟。這一步留給「營業活動附帶」的：補助、咖啡渣回收、平台補貼。
  return `${base}其中研發 ${rd.toFixed(2)} 元。財報上的營業費用是 ${filed.toFixed(2)} 元，這裡的 ${block.toFixed(2)} 元是${other > 0 ? '抵掉' : '加上'} ${Math.abs(other).toFixed(2)} 元的「其他營業收益及費損淨額」之後的數字——收到政府的設備補助、把咖啡渣賣給做肥料的農場、外送平台給的活動補貼，這些不是賣咖啡直接賺的，但還是算在開店這本帳裡。`
}

export function dividendSourcePartition(input: DividendSourceInput): DividendSourcePartition | null {
  const revenue = input.revenuePerShare
  const eps = input.eps
  const dividend = input.dividendPerShare
  const grossProfit = input.grossProfit
  const operatingIncome = input.operatingIncome
  if (revenue === null || eps === null || dividend === null) return null
  if (grossProfit === null || operatingIncome === null) return null

  // EPS 就是這一段的終點，不再從稅後淨利率推回來。年度口徑下它等於年報公告的每股盈餘。
  const netIncome = eps
  const opexLabel = opexLabelOf(input)

  // The deductions telescope, so these five always sum to 每股營收 whatever the margins are:
  //   (營收−毛利)＋(毛利−營業利益)＋(營業利益−EPS)＋(EPS−股利)＋股利 ＝ 營收
  const parts: DividendSourcePart[] = [
    { label: '營業成本', amount: revenue - grossProfit, after: grossProfit },
    { label: opexLabel, amount: grossProfit - operatingIncome, after: operatingIncome },
    { label: '本業以外與稅', amount: operatingIncome - netIncome, after: netIncome },
    { label: '留在公司', amount: netIncome - dividend, after: dividend },
    // Never rendered as a cut（the last step's remainder IS this amount）, but `usable` reads it.
    { label: '發給你', amount: dividend, after: 0 }
  ]

  const steps: DividendSourceStep[] = [
    {
      title: '公司這一年賣了多少',
      term: '每股營收',
      to: revenue,
      // 「收到的貨款」was WRONG, not merely clumsy（2026-09-25「用字是不是怪怪」）. 營收 is recognised
      // on an accrual basis — the sale is booked when the goods go out, not when the money comes in,
      // and the difference sits in 應收帳款. This site's own copy elsewhere depends on that
      // distinction（應計項目比率 and 營業現金流對淨利比 both exist to warn that 帳面獲利 can outrun
      // cash）, so the starting sentence of the teaching page was contradicting them.
      //
      // 「一整年」was wrong too: the figure is 近四季, and a TTM window ending in Q2 spans two fiscal
      // years. The page already says 近四季 three times elsewhere（the chain table's own 起點 row
      // among them）, so this was internally inconsistent as well as imprecise.
      // 整條鏈用一家店當類比（2026-09-25「不是每個人都會半導體，但是每個人都會吃飯」，那時是餐廳）。2026-12-05 改成咖啡廳
      //（使用者：「之前拿餐廳類比的全部改成咖啡廳」）：新手專區的七堂課用巷口咖啡，第 1 堂小結連到這一頁，同一條損益表換了一家店會出戲。
      // 每一塊算在哪裡照第 1 堂：做出這一杯的材料（咖啡豆、牛奶、杯子）是營業成本；房租、店員薪水、水電是營業費用；
      // 把多的空間租出去、借錢的利息、賣掉舊咖啡機是業外。類比在這一步當明喻帶出來，第 2～5 步直接沿用；
      // 每一步的 term 仍是財報上的名稱，只有說明借用咖啡廳。
      explain: '這是起點：公司這一年總共賣了多少錢，除以公司發行的股數。像咖啡廳賣出去的每一杯，賣了就算進來，不等於錢已經收到——刷卡、公司訂單月結、外送平台過幾天才匯的那些，帳先算進去，現金還在路上。接下來每一步，都從這裡分出一塊。',
    },
    {
      title: '先切掉做出產品本身的成本',
      term: '毛利',
      to: grossProfit,
      explain: '把公司想成一家咖啡廳：這一塊是做出這一杯本身的花費——咖啡豆、牛奶、杯子。換成別的行業，就是原料、請別人代工、生產線的開銷。這一刀切得多不多，決定這門生意本身有沒有賺頭。'
    },
    {
      title: '再切掉賣東西和管理公司的開銷',
      term: '營業利益',
      to: operatingIncome,
      explain: opexExplainOf(input, grossProfit - operatingIncome),
    },
    {
      title: '再切掉本業以外的收支和要繳的稅',
      term: 'EPS（每股稅後淨利）',
      to: netIncome,
      explain: '把多的空間租出去收的租金、開分店跟銀行借錢要付的利息、賣掉一台舊咖啡機賺的或賠的，加上要繳的所得稅——這些都不是賣咖啡賺來的。這一刀之後剩下的，就是新聞上講的 EPS。',
    },
    {
      title: '最後一刀：公司決定發多少給你',
      term: '每股股利',
      to: dividend,
      // 「投資支出在哪一步驟？」— it is in NO step, and saying so is the point. Capex never touches
      // the income statement this walks; buying a machine is not an expense in the year it is
      // bought. What DOES appear is its shadow, 折舊攤銷, spread across later years inside 營業成本
      // and 營業費用. The money that funds it is this step's 留在公司.
      explain: '賺到的錢不會全部發出來——公司法規定要先留一筆在公司裡不能動，另一部分留著換咖啡機、開分店，也就是財報上說的資本支出。最後剩下的那一塊，才是配到你手上的現金。',
    }
  ]

  return { revenue, parts, steps, usable: revenue > 0 && parts.every(part => part.amount > 0) }
}
