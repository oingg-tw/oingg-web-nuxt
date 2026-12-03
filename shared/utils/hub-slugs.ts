// URL vocabulary of the hub pages (2026-09-19, the SEO build) — the ONE place the app pages, the
// Nitro data layer and the sitemap handler all read, so a slug can't drift between the three
// (same reason f-score-pilot.ts lives here). Rules (from the vault's URL guidance, adopted):
// lowercase hyphenated English slugs, no query state, depth ≤ 3.
// 個股 × 指標專頁的登記表（METRIC_PAGES）在 metric-pages.ts（2026-10-08 拆出）。

// 證交所類股 — 業務中台's GET /industries/securities-sectors codes are the exchange's own stable
// two-digit codes and the names are the exchange's official labels, so both are written down
// here: the stock pages' breadcrumb (首頁 › 個股總表 › {類股} › …) then costs zero extra requests
// (a profile already carries the code). `07`/`91`/`98`/`XX` are not industries and are absent on
// purpose; codes 13 and 19 exist but have no screener rows (13 = the legacy electronics bucket,
// 19 = 綜合) — the industry page 404s on an empty sector rather than rendering a thin 200.
export const SECTORS: Record<string, { slug: string; name: string }> = {
  '01': { slug: 'cement', name: '水泥工業' },
  '02': { slug: 'food', name: '食品工業' },
  '03': { slug: 'plastics', name: '塑膠工業' },
  '04': { slug: 'textiles', name: '紡織纖維' },
  '05': { slug: 'electrical-machinery', name: '電機機械' },
  '06': { slug: 'appliances-cables', name: '電器電纜' },
  '08': { slug: 'glass-ceramics', name: '玻璃陶瓷' },
  '09': { slug: 'paper', name: '造紙工業' },
  '10': { slug: 'steel', name: '鋼鐵工業' },
  '11': { slug: 'rubber', name: '橡膠工業' },
  '12': { slug: 'automotive', name: '汽車工業' },
  '13': { slug: 'electronics-legacy', name: '電子工業（舊分類）' },
  '14': { slug: 'construction', name: '建材營造業' },
  '15': { slug: 'shipping', name: '航運業' },
  '16': { slug: 'tourism', name: '觀光事業' },
  '17': { slug: 'financial', name: '金融保險業' },
  '18': { slug: 'trading-retail', name: '貿易百貨' },
  '19': { slug: 'conglomerate', name: '綜合' },
  '20': { slug: 'others', name: '其他業' },
  '21': { slug: 'chemicals', name: '化學工業' },
  '22': { slug: 'biotech-medical', name: '生技醫療業' },
  '23': { slug: 'oil-gas-electricity', name: '油電燃氣業' },
  '24': { slug: 'semiconductor', name: '半導體業' },
  '25': { slug: 'computers-peripherals', name: '電腦及週邊設備業' },
  '26': { slug: 'optoelectronics', name: '光電業' },
  '27': { slug: 'communications-networking', name: '通信網路業' },
  '28': { slug: 'electronic-components', name: '電子零組件業' },
  '29': { slug: 'electronics-distribution', name: '電子通路業' },
  '30': { slug: 'it-services', name: '資訊服務業' },
  '31': { slug: 'other-electronics', name: '其他電子業' },
  '32': { slug: 'cultural-creative', name: '文化創意業' },
  '33': { slug: 'agritech', name: '農業科技業' },
  '35': { slug: 'green-energy', name: '綠能環保' },
  '36': { slug: 'digital-cloud', name: '數位雲端' },
  '37': { slug: 'sports-leisure', name: '運動休閒' },
  '38': { slug: 'home-living', name: '居家生活' }
}

// 13 與 19 在 SECTORS 裡是為了讓代號對照完整，但產業頁打不開（19 綜合、13 電子工業（舊分類））。守衛放在 sectorPath()
// 而不是 10 個呼叫端（首頁、/screener、/industries、/stock、產業頁的其他類股、個股麵包屑、sitemap）：實測症狀是 /screener 的
// 膠囊「電子工業（舊分類）（33）」點進去 404，check-click-depth 抓到的。上游 2026-10-02 已把型錄縮成 34 個類股、與目錄合計
// 相等（2,339 = 2,339），這個集合目前擋不到東西，但 SECTORS 仍帶 13／19，守衛留著。靜態清單不打 /api/hub/directory：類股增減
// 是交易所幾年一次的事，漏了 check-hub-pages 會在那一頁抓到 404。
const EMPTY_SECTOR_CODES = new Set(['13', '19'])

export function sectorPath(code: string): string | null {
  const sector = SECTORS[code]
  if (!sector || EMPTY_SECTOR_CODES.has(code)) return null
  return `/industry/${code}-${sector.slug}`
}

// `/industry/24-semiconductor` → { code: '24', slug: 'semiconductor' }; the page compares `slug`
// with SECTORS[code].slug and 301s to the canonical path when a valid code carries a wrong slug.
export function parseSectorParam(param: string): { code: string; slug: string } | null {
  const match = /^(\d{2})-([a-z0-9-]+)$/.exec(param)
  if (!match) return null
  return { code: match[1]!, slug: match[2]! }
}

// 類股個別頁的面向（2026-10-21，使用者：「個別產業 比照 個股瀏覽 他的sidebar也是 最上面是速覽 中間是好多個指標 這樣用戶體驗 UIUX
// 比較一致 也不會有好多圖表擠在同一個內容的問題」）。原本一頁四張圖三張表；現在同 ETF 個別頁：側欄最上面是指標速覽（類股首頁），其餘
// 面向各一頁、可以拖曳排序。放在這裡而不是 app/utils：sitemap（伺服器端）也要列這些網址
export const INDUSTRY_FACETS = [
  { key: 'overview', label: '指標速覽', suffix: '' },
  { key: 'companies', label: '公司名單', suffix: '/companies' },
  { key: 'revenue', label: '月營收', suffix: '/revenue' },
  { key: 'margins', label: '獲利能力', suffix: '/margins' },
  { key: 'distribution', label: '指標分布', suffix: '/distribution' },
  { key: 'dividend', label: '殖利率與股利成長', suffix: '/dividend' }
] as const

export type IndustryFacetKey = typeof INDUSTRY_FACETS[number]['key']

export function industryFacetPath(code: string, key: IndustryFacetKey): string {
  return `${sectorPath(code) ?? '/industries'}${INDUSTRY_FACETS.find(facet => facet.key === key)!.suffix}`
}

// /rank/{slug} — one objective screener field each, ranked by GET /screener/ranking. The
// wording is deliberately statistical（由高到低／由低到高）; the pages carry the compliance
// disclaimer directly above the table. No sector-scoped variants: a ranking is one URL per field.
// (業務中台 refused sectorCodes on the EOD valuation fields until 93df746, 2026-11-02; it accepts them now.)
export interface RankPageDefinition {
  slug: string
  field: string
  direction: 'asc' | 'desc'
  // 「殖利率」— the metric noun used in title/h1（「台股殖利率排行：由高到低前 50 檔」）.
  label: string
  // 排行首頁的分類卡片（RANK_CATEGORIES）與卡片裡分段鈕的短名（沒給就用 label）
  category: RankCategory
  short?: string
  // The catalog metricCode behind the field (for the「{指標}是什麼？」link when a /metrics page exists).
  // ETF 的排行沒有：ETF 篩選的欄位不在 /metrics 型錄裡
  metricCode?: string
  // 'etf'：ETF 的排行（2026-10-21，使用者：「rank 希望 sidebar 區分 普通股與 etf」）。資料是 ETF 篩選同一支 POST /etf-screener
  //（業務中台），field 是 ETF 篩選的欄位；側欄分「普通股」「ETF」兩組。不給就是普通股
  universe?: 'etf'
  // 顯示單位與換算（2026-10-21 由頁面寫死的「市值換成億元」一般化）：value / valueScale，單位寫 unit
  unit?: string
  valueScale?: number
  // 換算後留幾位小數（沒給就取整數）：淨申購、定期定額小到 0.3 億元，取整數會變成 0
  valueDigits?: number
  // ETF 的排行：值是投信投顧公會基金月報的月底數字，資料日期用列上的月報月份
  monthlyReport?: boolean
  // ETF 的排行：值是最近一個完整年度的全年數字（上游另有 {field}2025 這種各年一欄），表頭標出是哪一年（2026-10-21，使用者問
  //「總費用率 只有 0.3% 嗎? 這是過去12個月 或是 年化過了的結果嗎」）
  fullYear?: boolean
  // ETF 的排行：逐列的資料日期讀這一欄（折溢價率是每天的數字，讀 tradeDate）；沒給就沒有逐列日期
  dateField?: string
  // 日期叫什麼，蓋過 rankDateLabel 依欄位推的（集保的週資料是「集保資料日」，不是交易日）
  dateLabel?: string
  // 上游排好的清單（2026-11-24）：不是型錄欄位，名次照上游的。path 與 query 是業務中台的端點，列在 rowsKey、值在 valueKey、名稱在 nameKey、
  // 資料日在頂層的 dateKey。定期定額戶數是證交所每月公布的前 20 名；券資比、成交量是數據中台每天排的。population 是答句裡的母體，
  // listNote 是「要注意什麼」那段的第一句（取代「名次只反映…當天的數值排序」）
  marketList?: { path: string; query?: Record<string, string>; rowsKey: 'entries' | 'rankings'; valueKey: string; nameKey: 'name' | 'companyName'; dateKey: 'yearMonth' | 'tradeDate' }
  population?: string
  listNote?: string
  // ETF 的排行先篩母體（POST /etf-screener 的 filters），答句的母體也改寫（例：只排成立滿半年的，剛掛牌的月增率基期太小）
  etfFilters?: { field: string; min?: number | null; max?: number | null }[]
  etfPopulation?: string
  // 這個欄位的說明（「是什麼？怎麼算？」與「要注意什麼」）。普通股的排行讀 /metrics 型錄自己的說明，ETF 的型錄沒有，寫在這裡
  note?: string
  // 年增率排行的基期門檻（2026-10-01，使用者選加門檻而不是撤頁）：/rank/revenue-growth 前 50 名全部 ≥100%、榜首 24852%，
  // 基期每股營收 0.0016 元——排的是「去年幾乎沒營收」不是成長。靠 `基期 = 現值 ÷ (1 + g/100)` 反推，而上游分母是 |基期|，
  // 所以反推有兩個符號自洽的解（6116 由虧轉盈與 2303 真成長各落在不同分支）：對營收安全（基期為負只有退貨／會計調整，
  // 實測前 50 列全為正），對 EPS 不安全——EPS 那兩頁改走 screener。minBase 用誤差預算推：revenuePerShare 只報到小數兩位，
  // 四捨五入誤差 ±0.005，相對誤差要壓到 1% 基期必須 ≥ 0.5。實測 50 列留 29 列，榜首 7740 1938%（基期 3.86 元，真的二十倍）。
  growthBaseFloor?: { valueField: string; minBase: number }
  // 改走 POST /screener 而不是 GET /screener/ranking（2026-10-01）：ranking 沒有 filter，而 EPS 那兩頁要先把族群篩出來
  //（上游年增率的分母是 |去年同季|，真成長／由虧轉盈／虧損縮小三種的年增率都是正的）。derivedMinus 給「排序值是兩欄相減」
  // 的頁（由虧轉盈幅度＝本季 − 去年同季）：上游沒做 epsChange 欄位，所以要把符合的頁數全抓回來自己排。
  screener?: {
    filters: { field: string; min?: number; max?: number }[]
    columns: string[]
    // 伺服器端排序。欄位必須同時出現在 `columns` 裡，否則上游回 400（它的錯誤訊息講得很清楚）。
    sortField?: string
    // 排序值 = 第一欄 − 第二欄。給了這個就不用 sortField，而且會把所有頁都抓回來。
    derivedMinus?: [string, string]
    // 畫面上的單位。derivedMinus 的頁面在型錄裡沒有對應的指標，所以要自己給。
    unit?: string
    // 母體說明。**screener 頁面一定要給**：這一頁的答句原本寫「全市場有 X 資料的公司依數值排序」，
    // 而那句話對篩過族群的頁面是錯的——由虧轉盈那頁只收「去年同季虧損、本季獲利」的公司，
    // 讀者不知道的話會把它讀成全市場的每股盈餘排行。寫在答句，要短；為什麼這樣收、怎麼讀寫在 populationNote（頁尾的注意事項）
    population: string
    populationNote: string
  }
}

// 排行首頁的分類（2026-11-03，使用者選了方案 B「預覽卡片」）：一類一張卡，卡內用分段鈕切換同類的排行，先列前 5 名。這裡的順序就是
// 首頁卡片的順序；卡片裡的排行照 RANK_PAGES 的順序
export const RANK_CATEGORIES = [
  { key: 'valuation', title: '估值與股利' },
  { key: 'profit', title: '獲利' },
  { key: 'growth', title: '成長' },
  { key: 'size', title: '規模與股價' },
  { key: 'holders', title: '持有人結構' },
  { key: 'etf-size', title: '規模與資金' },
  { key: 'etf-return', title: '報酬與成本' }
] as const
export type RankCategory = (typeof RANK_CATEGORIES)[number]['key']

export const RANK_PAGES: RankPageDefinition[] = [
  // 殖利率讀自算的近 12 個月現金股利殖利率（2026-10-24，使用者選「全站改自算」，理由見 app/utils/replaced-metrics.ts）
  { slug: 'dividend-yield', category: 'valuation', field: 'liveCashDividendYield.EOD', direction: 'desc', label: '現金殖利率', metricCode: 'liveCashDividendYield' },
  { slug: 'pe-ratio-low', category: 'valuation', field: 'exchangePeRatio.EOD', direction: 'asc', label: '本益比', metricCode: 'exchangePeRatio' },
  // 股價淨值比讀即時版（2026-11-01，使用者核准，理由見 app/utils/replaced-metrics.ts）：即時版沒有 ≤ 0 的值，由小排到大不會先排到淨值為負的
  { slug: 'pb-ratio-low', category: 'valuation', field: 'livePbRatio.EOD', direction: 'asc', label: '股價淨值比', metricCode: 'livePbRatio' },
  { slug: 'roe', category: 'profit', field: 'roe.TTM', direction: 'desc', label: 'ROE', metricCode: 'roe' },
  // 以下七份（五年加權平均 ROE、52 週股價漲幅／跌幅、ETF 淨申購、定期定額金額、今年以來報酬率、折溢價率）是 2026-11-03 排行首頁
  // 改版時加的（使用者：「新增的 7 份品項 都做」），資料都是業務中台已經有的欄位
  { slug: 'roe-5y', category: 'profit', field: 'roeWeighted5y.FY', direction: 'desc', label: '五年加權平均 ROE', short: '五年平均 ROE', metricCode: 'roeWeighted5y' },
  // /rank/eps 撤掉（2026-10-01 使用者：「eps 由高到低前 50 檔沒有意義，EPS 成長排行才有意義」）：EPS 高低幾乎只反映股本大小與
  // 面額。換成成長率之後成了下面的 eps-growth／eps-turnaround 兩頁。
  // /rank/consecutive-dividend-years 撤掉（2026-09-22）：欄位目前排不出東西——>=5 有 890 家、>=6 只有 1 家，889 家並列 5（2330 是 7），
  // 前 50 會是台積電加 49 個代號最小的公司。原因是結構性的（analysis-ts）：指標讀現金流量表判斷有沒有配息，mops 的 XBRL 從
  // 109Q3 才有，所以「5」是「至少 5」。FY115 結算（約 2027 Q1）後上限變 6 才會開始拆開——還原前先重量分布，前 50 跨過一個以上
  // 的值才放回來；指標本身在個股頁與篩選器照常。
  // 成交量（2026-11-24，使用者「做成排行頁」）：數據中台每天排的前 20 名，上市、上櫃都有，含 ETF；成交量是股數，換成張
  { slug: 'volume', category: 'size', field: 'volume', marketList: { path: '/market/volume-top20', rowsKey: 'rankings', valueKey: 'volume', nameKey: 'companyName', dateKey: 'tradeDate' }, direction: 'desc', label: '成交量', unit: '張', valueScale: 1000, population: '上市櫃股票與 ETF ', listNote: '名次只反映交易日當天的成交量，不含任何評等；只列前 20 名。', note: '成交量是當天成交的張數（1 張是 1,000 股），上市、上櫃的股票與 ETF 一起排。股價低的股票同樣的金額能買比較多張，所以成交量大不一定代表成交金額大。' },
  { slug: 'market-cap', category: 'size', field: 'liveMarketCap.EOD', direction: 'desc', label: '市值', metricCode: 'liveMarketCap', unit: '億元', valueScale: 1e8 },
  // 52 週股價漲幅、跌幅 2026-11-25 拿掉（使用者：「上網競品分析…把沒人要的排行拿掉」：比對的 13 家網站沒有一家做，又是短線動能清單，
  // 不合存股的讀者；跌幅前 50 還容易被讀成撿便宜的名單）。兩個網址在 nuxt.config 的 routeRules 301 到 /rank
  // 持股超過千張的比例（2026-11-23，使用者從排行指南選的「千張大戶持股比例」，數據中台 custodyRatioOver1000Lots，集保每週）：名稱照中性寫法，
  // 不用「大戶」；會受融資融券、借券與保管專戶影響，寫在型錄的說明裡。剛好 1,000 張的帳戶在第 14 級、不算在內
  { slug: 'dca-accounts', category: 'holders', field: 'accountCount', marketList: { path: '/market/dca-ranking', query: { kind: 'stock' }, rowsKey: 'entries', valueKey: 'accountCount', nameKey: 'name', dateKey: 'yearMonth' }, direction: 'desc', label: '定期定額戶數', short: '定期定額', unit: '戶', monthlyReport: true, population: '證交所每月統計定期定額交易戶數的個股', listNote: '名次照證交所公布的排序，不含任何評等；證交所只公布前 20 名，第 21 名以後查不到。', note: '定期定額戶數是當月用定期定額買進這檔股票的投資人戶數，證交所每月公布一次，個股與 ETF 各列前 20 名，這裡是個股的那一份。' },
  // 券資比（2026-11-24，使用者 11-23 選的信用交易排行；門檻是使用者選的「融資至少 100 張」）：上市、上櫃公司各自最新一天的融資融券餘額，
  // ETF、特別股不在內，停止融資的照算（數據中台的回覆）
  { slug: 'short-margin-ratio', category: 'holders', field: 'shortToMarginRatioPct', marketList: { path: '/market/margin-short-ratio-ranking', query: { limit: '50', minMarginBalanceLots: '100' }, rowsKey: 'rankings', valueKey: 'shortToMarginRatioPct', nameKey: 'companyName', dateKey: 'tradeDate' }, direction: 'desc', label: '券資比', unit: '%', valueDigits: 2, population: '融資餘額至少 100 張的上市櫃公司', listNote: '名次只反映交易日當天的券資比，不含任何評等；融資不到 100 張的不排，免得幾張的融資就排到最前面。上市的融資融券隔天早上才更新，常比上櫃晚一天。', note: '券資比是融券餘額除以融資餘額。融資是借錢買股票、融券是借股票來賣，券資比高代表融券賣出的部位相對多；停止融資或融券的股票照餘額計算。' },
  { slug: 'custody-over-1000-lots', category: 'holders', field: 'custodyRatioOver1000Lots.EOD', direction: 'desc', label: '持股超過千張的比例', short: '超過千張持股', metricCode: 'custodyRatioOver1000Lots', dateLabel: '集保資料日' },
  { slug: 'revenue-growth', category: 'growth', short: '營收年增率', field: 'revenueGrowthRate.Q', direction: 'desc', label: '單季營收成長年增率', metricCode: 'revenueGrowthRate', growthBaseFloor: { valueField: 'revenuePerShare.Q', minBase: 0.5 } },
  // EPS 的兩頁（2026-10-01）。使用者：「eps 可以分成兩個版本阿 一個說明成長 一個說明由虧轉盈的
  // 幅度就好了」——而那個拆法解掉的正是 /rank/eps 被撤掉之後剩下的那個數學問題。
  //
  // 上游的年增率分母是 **|去年同季|**（型錄的 formulaLatex），所以單一個 epsGrowthRate 排行混著
  // 三個族群，而且後兩個的年增率都是**正的**：
  //     去年>0、今年>0  真成長
  //     去年<0、今年>0  由虧轉盈      ← 年增率正且很大
  //     去年<0、今年<0  虧損縮小      ← 年增率也是正的，公司還在虧錢
  // 上游自己的 limitations 就寫著「去年同季虧損、本季轉盈時數字為正但意義跟『獲利成長』不同」。
  //
  // 先前做不出來是因為基期的**符號不可還原**（|分母| 讓兩個反推分支都符號自洽，見 growthBaseFloor
  // 的註解）。analysis-ts 2026-10-01 補了 `epsPriorYear.Q`——就是那個分母但不取絕對值——族群才分得開。
  { slug: 'eps-growth', category: 'growth', short: 'EPS 年增率', field: 'epsGrowthRate.Q', direction: 'desc', label: '單季每股盈餘成長年增率', metricCode: 'epsGrowthRate', screener: {
    // 去年同季 ≥ 0.5 元：門檻用誤差預算推的，不是挑觀測值。EPS 只報到分（小數兩位），所以基期的
    // 四捨五入誤差是 ±0.005，而年增率對基期的相對誤差就是 0.005/基期；要壓到 1% 以內，基期要 ≥ 0.5。
    // 這一道同時把「由虧轉盈」與「虧損縮小」擋在外面（基期必須是正的），所以這一頁只有真成長。
    //
    // `eps.Q` 的 min 是**排除 null**，不是篩數值。下限取 −10000 元，遠低於任何真實的每股虧損，
    // 所以它只排除 null 不排除虧損公司（基期 ≥ 0.5 而本季轉虧的公司年增率是負的，本來就排不到
    // 前面，但它們該留在母體裡）。
    //
    // 加這一道的原因是上游的 `sortField` 原本把 **null 排在最前面**——由大到小時等於把「沒有資料」
    // 當成最大值，實測 3036 文曄、6911 群運（本季沒申報、年增率 null）以「0%」佔住榜首前兩名。
    // 回報後上游同日就改成 nulls last（commit 46f17fd1），我也驗過了：拿掉這道 filter 前三名仍然是
    // 宜鼎／吉祥全／群聯。
    //
    // **即使如此這一道仍然留著**，而且不是因為不信那個修正：(1) 它現在的語意「排除 null」本身就是
    // 這一頁真正要表達的意圖，寫出來比靠排序的副作用更清楚；(2) 那個修正在上游的 DEV，正式環境
    // 還沒上，而我們不該讓一個已經做對的頁面依賴一個尚未全環境生效的行為。
    filters: [{ field: 'epsPriorYear.Q', min: 0.5 }, { field: 'eps.Q', min: -10000 }],
    columns: ['epsGrowthRate.Q', 'eps.Q', 'epsPriorYear.Q'],
    sortField: 'epsGrowthRate.Q',
    population: '只收去年同季每股盈餘達 0.5 元以上的公司。',
    populationNote: '基期接近零時，年增率會被放大成不具意義的數字；去年同季虧損的公司也不在這裡，它們的「成長」另有一頁。'
  } },
  // 由虧轉盈：去年同季虧損、本季獲利。**排的是幅度（元）不是年增率**——年增率在這個族群裡是
  // (今年 + |去年|) / |去年|，基期越接近零就越大，排出來會是「去年剛好差不多打平」而不是「轉得最多」。
  // 幅度是相減不是相除，所以沒有除以近零的問題。
  //
  // 上游沒有做 epsChange 欄位（他們的判斷：符合的公司只有幾百家，前端相減就好），所以這一頁靠
  // derivedMinus，而那表示要把符合的頁數全抓回來再排序。實測 442 家、9 頁、每頁約 0.9 秒。
  { slug: 'eps-turnaround', category: 'growth', short: '由虧轉盈', field: 'eps.Q', direction: 'desc', label: '單季每股盈餘由虧轉盈幅度', metricCode: 'eps', screener: {
    // −0.0001／0.0001 而不是 0：上游的 filter 是閉區間，用 0 會把剛好 0.00 的公司兩邊都算進去。
    filters: [{ field: 'epsPriorYear.Q', max: -0.0001 }, { field: 'eps.Q', min: 0.0001 }],
    columns: ['eps.Q', 'epsPriorYear.Q'],
    derivedMinus: ['eps.Q', 'epsPriorYear.Q'],
    unit: '元',
    population: '只收去年同季虧損、本季獲利的公司，排的是兩者相差幾元。',
    populationNote: '這不是獲利高低的排行：轉盈幅度大不代表現在賺得多。'
  } },
  // ETF 的排行（2026-10-21）。一樣只依一個欄位排序取前 50；說明的事實照 ETF 個別頁已有的寫法（基金月報、估算與完整年度）。
  { slug: 'etf-aum', universe: 'etf', category: 'etf-size', field: 'aum', direction: 'desc', label: '規模', unit: '億元', valueScale: 1e8, monthlyReport: true, note: '規模是投信投顧公會基金月報公布的月底淨資產，每月更新一次；規模跌破法定門檻、而且一段時間沒有回升的 ETF 可能依規定下市清算（以發行投信的公告為準）。' },
  // 集保戶數月增率（2026-11-23，排行指南的「受益人數與月增率」；公會的受益人數月增率是獨有資料、先藏，改用集保結算所的戶數，數據中台 custodyAccountCountMonthlyChangeRate）。
  // 只排成立滿半年的：新 ETF 第二個月常常 +200% 以上（00985A +241.52%），會佔滿前面
  { slug: 'etf-custody-growth', universe: 'etf', category: 'etf-size', field: 'custodyAccountCountMonthlyChangeRate', direction: 'desc', label: '集保戶數月增率', short: '集保戶數月增', unit: '%', monthlyReport: true, etfFilters: [{ field: 'yearsSinceEstablished', min: 0.5 }], etfPopulation: '成立滿半年、有集保戶數月增率資料的', note: '集保戶數月增率是臺灣集中保管結算所每月公布的 ETF 集保戶數，這個月比上個月增減幾 %；集保戶數跟受益人數的算法不同，通常略少。只排成立滿半年的 ETF：剛掛牌的頭幾個月戶數基期小，月增率會被放大。' },
  { slug: 'etf-holders', universe: 'etf', category: 'etf-size', field: 'holders', direction: 'desc', label: '受益人數', unit: '人', monthlyReport: true, note: '受益人數是投信投顧公會基金月報公布的月底人數，每月更新一次。' },
  { slug: 'etf-net-flow', universe: 'etf', category: 'etf-size', field: 'netFlow', direction: 'desc', label: '淨申購', unit: '億元', valueScale: 1e8, valueDigits: 2, monthlyReport: true, note: '淨申購是投信投顧公會基金月報公布的當月申購金額減去贖回金額，每月更新一次；贖回多於申購時是負數。' },
  // 近 5 日平均成交量（2026-11-23，排行指南的「五日均量」，數據中台 averageVolume5dLots，兩所日行情）：張取整數，日期是最後一個交易日
  { slug: 'etf-volume-5d', universe: 'etf', category: 'etf-size', field: 'averageVolume5dLots', direction: 'desc', label: '近5日平均成交量', short: '五日均量', unit: '張', valueDigits: 0, dateField: 'tradeDate', note: '近 5 日平均成交量是最近 5 個交易日成交股數的平均，換算成張（1 張是 1,000 個受益權單位），每個交易日更新；成交少的 ETF，想買賣的張數不一定能在當天、用想要的價格成交完。' },
  // 定期定額 11-23 藏起來；11-24 使用者「金額與戶數都恢復」（FundClear 也有公布，數據中台 3309622）。側欄放戶數那一頁：常見的定期定額排行
  // 是照扣款人數排（證交所前 20 名也是），金額那一頁照舊從排行總覽的卡片進去
  { slug: 'etf-dca-accounts', universe: 'etf', category: 'etf-size', field: 'dcaAccountCount', direction: 'desc', label: '定期定額戶數', short: '定期定額戶數', unit: '戶', monthlyReport: true, note: '定期定額戶數是投信投顧公會基金月報公布的當月定期定額扣款人數，每月更新一次。' },
  { slug: 'etf-dca', universe: 'etf', category: 'etf-size', field: 'dcaAmount', direction: 'desc', label: '定期定額金額', short: '定期定額金額', unit: '億元', valueScale: 1e8, valueDigits: 2, monthlyReport: true, note: '定期定額金額是投信投顧公會基金月報公布的當月數字，每月更新一次。' },
  { slug: 'etf-distribution-yield', universe: 'etf', category: 'etf-return', short: '配息率', field: 'trailing12MonthDistributionYieldPct', direction: 'desc', label: '近12個月配息率', unit: '%', note: '近 12 個月配息率以過去 12 個月實際配出的每單位配息計算，跟每檔 ETF「配息」頁的配息率是同一個數字；配息裡可能含收益平準金或資本利得，組成看各檔的「配息組成」頁。' },
  { slug: 'etf-return-1y', universe: 'etf', category: 'etf-return', short: '近1年報酬', field: 'return1y', direction: 'desc', label: '近1年報酬率', unit: '%', monthlyReport: true, note: '近 1 年報酬率是投信投顧公會基金月報公布的數字。槓桿型與反向型 ETF 追蹤的是指數報酬的倍數或反向，跟一般 ETF 的報酬不能直接比較。' },
  { slug: 'etf-return-ytd', universe: 'etf', category: 'etf-return', field: 'returnYtd', direction: 'desc', label: '今年以來報酬率', short: '今年以來', unit: '%', monthlyReport: true, note: '今年以來報酬率是投信投顧公會基金月報公布的數字。槓桿型與反向型 ETF 追蹤的是指數報酬的倍數或反向，跟一般 ETF 的報酬不能直接比較。' },
  { slug: 'etf-expense-ratio-low', universe: 'etf', category: 'etf-return', field: 'expenseRatio', direction: 'asc', label: '總費用率', unit: '%', fullYear: true, note: '總費用率是投信投顧公會公布的最近完整年度全年數字，從淨值裡扣、不另外收；它含交易成本、並扣掉 ETF 申購買回交易費，所以可能比經理費加保管費還低。今年才成立的 ETF 還沒有完整年度，不在列（近 12 個月的估算看各檔的「費用」頁）。' },
  // 由低到高（2026-11-07，使用者：「應該是哪個對用戶有利要放前面吧」）：同總費用率，對買進的人有利的排前面。原本由高到低，前 50 名全是溢價，折價的看不到
  { slug: 'etf-premium', universe: 'etf', category: 'etf-return', field: 'premiumDiscountPct', direction: 'asc', label: '折溢價率', short: '折溢價', unit: '%', dateField: 'tradeDate', note: '折溢價率是收盤價相對每單位淨值高或低多少：負數是折價（買進比淨值便宜），正數是溢價（買進比淨值貴）；以各檔最近一個交易日為準，每個交易日更新。' }
]

// 排行的數值怎麼寫（排行頁與排行首頁共用，2026-10-21）：有 valueScale 就換算後取整數加千分位（市值、ETF 規模的億元），整數加千分位
//（受益人數），其他兩位小數。單位另外由呼叫端接（表頭寫單位、句子裡接在數字後面）。千分位的寫法同 number-format.ts 的 groupThousands
//（這個檔案要保持零 import：腳本用 Node 直接載入）
export function rankValueText(definition: RankPageDefinition, value: number | null): string {
  if (value === null) return '－'
  if (definition.valueDigits !== undefined) {
    const [whole, fraction] = Math.abs(value / (definition.valueScale ?? 1)).toFixed(definition.valueDigits).split('.')
    return `${value < 0 ? '−' : ''}${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${fraction ? `.${fraction}` : ''}`
  }
  const scaled = definition.valueScale ? Math.round(value / definition.valueScale) : value
  const text = Number.isInteger(scaled) ? String(Math.abs(scaled)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') : Math.abs(scaled).toFixed(2)
  return scaled < 0 ? `−${text}` : text
}

// 排行上的日期叫什麼（2026-11-16 使用者定）：財報類（單季、近四季、年度）寫財報公告日，每日的寫交易日（ETF 只有折溢價率帶逐列日期，
// 也是交易日）；基金月報的排行只有月份
export function rankDateLabel(definition: RankPageDefinition): string {
  if (definition.dateLabel) return definition.dateLabel
  if (definition.monthlyReport) return '月份'
  return /\.(Q|TTM|FY)$/.test(definition.field) ? '財報公告日' : '交易日'
}

export function findRankPage(slug: string): RankPageDefinition | null {
  return RANK_PAGES.find(page => page.slug === slug) ?? null
}

export function rankPath(slug: string): string {
  return `/rank/${slug}`
}

// 篩選區（2026-10-15 三組篩選重新設計，使用者選的網址「common, etf, preferred」）：/screener 首頁 2026-10-16 拿掉，301 到普通股
// （nuxt.config 的 routeRules）。個別頁的代號一律小寫（路徑規則：小寫），頁面收大小寫都認、canonical 寫小寫。呼叫端一律用這裡的函式，
// 不自己拼字串。
export const SCREENER_PATHS = {
  common: '/screener/common',
  preferred: '/screener/preferred',
  etf: '/screener/etf',
  // 不是篩選（掛牌的只有約 6 檔，條件篩不掉什麼），是可排序的總覽表；放在篩選區的側欄（2026-10-29 使用者）
  reits: '/screener/reits'
} as const

// 普通股篩選的進入點：?template={範本 slug}、?sector={類股代碼}（只有普通股有）
export function commonScreenerPath(query: { template?: string, sector?: string } = {}): string {
  const params = new URLSearchParams(Object.entries(query).filter((entry): entry is [string, string] => !!entry[1]))
  const search = params.toString()
  return search ? `${SCREENER_PATHS.common}?${search}` : SCREENER_PATHS.common
}

// 除權息月覽的「到篩選器打開」（2026-10-22）：篩選頁的網址就是篩選本身（?f=…，格式在 app/utils/screener-url.ts），帶一個
//「除權息月份：包含 N 月」的條件。普通股的欄位有期別（.EOD），特別股、ETF 的沒有
export function exDividendMonthScreenerPath(universe: Exclude<keyof typeof SCREENER_PATHS, 'reits'>, month: number): string {
  return `${SCREENER_PATHS[universe]}?f=${universe === 'common' ? 'exDividendMonths.EOD' : 'exDividendMonths'}:${month}`
}

// 特別股個別頁 2026-10-18 搬到 /preferred/{代號}（底下四個面向）；舊的 /screener/preferred/{代號} 由 server/middleware/legacy-redirects.ts 301 過來
export function preferredStockPath(code: string): string {
  return `/preferred/${code.toLowerCase()}`
}

// ETF 個別頁 2026-10-18 從 /screener/etf/{代號} 搬到 /etf/{代號}（底下六個面向）；舊網址由 server/middleware/legacy-redirects.ts 301 過來
export function etfPath(code: string): string {
  return `/etf/${code.toLowerCase()}`
}

// REITs 個別頁（2026-10-30，使用者「REITs 沒有像是 個股瀏覽那樣的頁面嗎?」→「要」）：/reit/01001t
export function reitPath(code: string): string {
  return `/reit/${code.toLowerCase()}`
}

// 一個證券代號該去哪一頁（2026-10-21，使用者：「從配息月曆 點選 00931B 會跑出 找不到這檔股票」——行事曆一律連 /stock/{代號}，ETF 與
// 特別股都落到個股頁的「找不到」）。只看代號：2026-10-21 全部 2,725 檔證券量過，ETF（353 檔）都以 00 開頭、普通股沒有一檔是；特別股
//（28 檔）都是四碼加字母、普通股沒有一檔帶字母。連結用這個，/stock/{代號} 也用它把走錯的轉過去（server/middleware/legacy-redirects.ts）。
// REITs（010xxT）2026-12-03 起有自己的頁：在那之前帶字母就當特別股，連到 /preferred/01001t，那裡沒有這一檔。
// ponytail: 靠證交所的代號規則；哪天出現 00 開頭的普通股或帶字母的普通股，改讀 /securities 目錄的 type（useCompanyIndex 已經有）。
// scripts/check-security-path.mjs
function securityKind(code: string): 'etf' | 'reit' | 'preferred' | 'stock' {
  if (code.startsWith('00')) return 'etf'
  if (/^01\d{3}T$/i.test(code)) return 'reit'
  if (/[a-z]/i.test(code)) return 'preferred'
  return 'stock'
}
export function securityPath(code: string): string {
  return { etf: etfPath, reit: reitPath, preferred: preferredStockPath, stock: (c: string) => `/stock/${c}` }[securityKind(code)](code)
}
// 那一檔歷年配息的頁（2026-12-03，使用者：「股東月曆 點不同地方希望可以去不同頁」→「這邊按照建議實作」：名稱到那一檔的頁、金額到這一頁）
export function dividendPath(code: string): string {
  const kind = securityKind(code)
  return `${securityPath(code)}${{ etf: '/distributions', reit: '/distributions', preferred: '/dividends', stock: '/dividend' }[kind]}`
}

// /screener/common/{slug} 條件說明頁（2026-10-15 前是 /screener/{slug}） — keyed by the template's NAME because GET /screener/templates ids
// are seeded UUIDs (not URL material). A template whose name isn't listed here has no page.
export const SCREENER_TEMPLATE_SLUGS: Record<string, string> = {
  // 鍵是範本的名稱，上游改名會靜默少一個連結（股利穩健→股利連續性 2026-09-20、財務韌性→安全韌性 2026-09-21 都是
  // check-hub-pages 抓到 /screener 少一個範本連結才發現的）；slug 刻意不跟著改——那是已上線、在 sitemap 裡的網址，頁面主題沒變。
  // 價值型、低波動、股利連續性 2026-11-24 拿掉（使用者：「上次景氣循環沒賺錢的篩選策略preset請幫我拿掉」，數據中台第三輪回測對母體等權
  // 的年化超額 +0.9%、−0.2%、−0.1%，都不顯著）：說明頁的網址在 nuxt.config 的 routeRules 301 到 /screener/common
  // 2026-11-24 新範本（使用者在業務中台「採用新範本組，並開放分數型指標給新範本用」，照數據中台回測第三輪；名稱與 slug 業務中台給，「＋」是全形）。
  // 先放進來：範本上架前這幾個網址是 404，上架後頁面與 sitemap 自己出現。第一批 11-25 晚上，第二批約 11-27 後、看定版結果
  成長突破: 'growth-breakout',
  '低淨值比＋財務體質': 'low-pb-financial-strength',
  // 預設範本（2026-11-25，使用者：「請數據中台研究出現金股利/現金殖利率為核心的選股策略，選擇含息報酬率賺最多的或是虧損最少的作為預設」；
  // 數據中台回測第四輪）。第六輪（2026-11-26 21:13 上）多一條股價淨值比 0～1.5、從「高殖利率＋財務體質」改名，使用者選「換新的」網址代稱，
  // 舊代稱 high-yield-financial-strength 在 nuxt.config 301 過來。同批新增後面三組（數據中台第六、九、十輪）
  '高殖利率＋財務體質＋低淨值比': 'high-yield-financial-strength-low-pb',
  '財務體質＋接近高點': 'financial-strength-near-high',
  '低企業價值營收比＋近一年上漲': 'low-ev-sales-uptrend',
  // 上架當晚改名（原本叫「合理本益比＋獲利成長＋接近高點」、reasonable-pe-growth-near-high：「合理」是 compliance-words 的禁用詞，使用者在業務中台
  // 選了改名並換代稱，業務中台 0037）。舊代稱只在 DEV 存在過幾個小時，不留轉址
  '本益成長比＋接近高點': 'peg-near-high',
  // 投資風格的代表範本（數據中台第十一輪，2026-11-26 21:13 上，業務中台 0035）：價值、成長、股利、品質、趨勢、防禦各一組。「規模」那一類
  //（大型權值股、小型股）同日拿掉，使用者：「希望規模拿掉 他呈現效果比我想像中更不明所以 是我的一個錯誤決策」
  '低本益比＋低淨值比': 'low-pe-low-pb',
  營收與獲利雙成長: 'revenue-eps-growth',
  '高殖利率＋連續配息＋配得起': 'high-yield-consistent-dividend',
  '財務體質好＋賺錢': 'financial-strength-profitable',
  '接近 52 週高點': 'close-to-52w-high',
  '低波動＋有配息': 'low-beta-dividend',
  // 第二批（約 11-27 後）
  '營收意外＋成長': 'revenue-surprise-growth',
  強勢創高: 'near-52w-high',
  營收加速: 'revenue-acceleration'
  // 安全韌性、獲利品質、轉機股、成長動能 2026-11-10 拿掉（使用者：「普查類似這種分數決定的 都從篩選指標中移除」，四個範本都是用分數篩的，
  // 請業務中台拿掉範本）：說明頁的網址在 nuxt.config 的 routeRules 301 到 /screener/common
}

export function screenerTemplateSlug(name: string): string | null {
  return SCREENER_TEMPLATE_SLUGS[name] ?? null
}

export function screenerTemplateNameBySlug(slug: string): string | null {
  return Object.entries(SCREENER_TEMPLATE_SLUGS).find(([, candidate]) => candidate === slug)?.[0] ?? null
}

// 選股策略（2026-11-26）：官方範本的介紹一頁看完。原本每組一頁的條件說明 /screener/common/{代稱} 收進這一頁（使用者「蓋成方案C」），
// 舊網址 301 到 #代稱（pages/screener/common/[preset].vue）
export const STRATEGIES_PATH = '/screener/strategies'

// /metrics/{kebab-code} — GET /metrics codes are camelCase; the URL form is kebab-case. Two
// split points: lower/digit → upper（ocfToNetIncome → ocf-to-net-income）and upper → upper+lower
//（piotroskiFScore → piotroski-f-score, altmanZDoublePrimeScore → altman-z-double-prime-score;
// without the second rule "FScore" stayed one word and the allow-listed slug 404'd, found live
// 2026-09-19）. Round-trips losslessly for every current code (144 unique slugs, digits never
// split a word) — metricCodeFromSlug re-capitalises after each hyphen.
export function metricSlug(code: string): string {
  return code
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase()
}

export function metricCodeFromSlug(slug: string): string {
  return slug.replace(/-([a-z0-9])/g, (_, char: string) => char.toUpperCase())
}

// 新手專區的指標教學頁（2026-10-12 從 /metrics/{slug} 搬到 /learn/{slug}；沒有對外發布，舊網址直接拿掉）
export function metricPath(code: string): string {
  return `/learn/${metricSlug(code)}`
}

// 可索引的 /metrics/{code} 頁：從 Piotroski F-Score 一頁（2026-09-19「先來 f score 徽章作為示範就足夠」）長到三頁（09-20），每一頁
// 都驗過三段文案齊全、meta description 經 clampDescription(text, 90) 後仍過 60 個 CJK 字的下限。liveGrahamNumber 文案齊但不在：
// 原始描述混了太多 ASCII，90 字元的裁切只剩 56 個 CJK 等效字——那是共用模板的缺口，不在這裡繞過。其餘指標同一個模板、
// noindex follow、不進 sitemap。跟個股頁 METRIC_PAGES 的 slug 是不同詞彙表，'roe'／'gross-margin' 同字是巧合不是互通。
export const METRIC_PAGE_SLUGS: string[] = ['piotroski-f-score', 'roe', 'gross-margin']

export function isIndexableMetricSlug(slug: string): boolean {
  return METRIC_PAGE_SLUGS.includes(slug)
}
