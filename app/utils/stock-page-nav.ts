import type { Component } from 'vue'
import { Grid, Odometer } from '@element-plus/icons-vue'

// 個股頁面與指標目錄的導覽資料（2026-09-20 從 StockPageNavList 抽出）。節點是葉（有 to）或群組（有 children、沒有 to）；群組只出現在
// STOCK_METRIC_INDEX（/stock/{code}/metrics），側邊欄的兩份清單都是平的。群組本身不是連結；母項自己有頁面時，那一頁是群組第一個
// 子項、用描述性標籤。視角詞彙是封閉的聯集型別，TypeScript 自己擋錯字。陣列順序就是渲染順序（metrics.vue 的分群刻意不排序）。
// **沒有「每股成長率」**（2026-09-27）：它跟成長率的差就是股數稀釋，拆成兩格會逼讀者靠記憶比對——實測 20 檔 79 期有 21.5% 的期別
// 差 > 1pp，7780 差到 117.5pp；兩條線畫在同一頁（metric-pages.ts 的 compareMetricCode）。
export type MetricPerspective =
  | '組成' | '每股' | '成長率' | '占比'
  | '倍數' | '天數' | '報酬率' | '相對股價' | '原始報表'

export interface StockNavNode {
  label: string
  to?: (code: string) => string
  children?: StockNavNode[]
  // STOCK_METRIC_INDEX 專用，側邊欄不讀。hook 是一句白話，回答「我什麼都不懂，為什麼要點這個」。
  //
  // `question` 在 2026-09-27 刪掉了。它存在的唯一理由是舊的問句分類（「這家公司賺不賺錢？」當
  // <h2>），而那正是這次改版捨棄的東西：問句分類把同一個財報科目拆散在不同問句底下——淨值相關的
  // 目的地曾經散在市場估值、獲利能力、成長動能三組，讀者想「把淨值看完」時沒有一個地方可以去。
  answer?: string
  hook?: string
  // 手機版指標總覽的說明，一行放得下（18 個字以內）：每一列才一樣高（2026-12-23）。hook 自己就夠短的不寫；電腦版與搜尋照 hook
  brief?: string
  // 視角：同一個財報科目的不同看法（2026-09-27「以淨值為母項，底下再區分出 組成 成長率 每股
  // 每股成長率 等等，這樣每個指標就可以收斂到類似結構」）。只有 STOCK_METRIC_INDEX 的 leaf 會設。
  //
  // 分類規則一句話：**比率歸到分子的那個科目，視角是「用什麼當分母／做了什麼變換」**。所以每股研發
  // 費用（每股）與研發費用率（占比）第一次進到同一個母項——這兩支原本分屬「損益表拆解」與「成長
  // 動能」，是舊分類最明顯的破口。
  perspective?: MetricPerspective
  // 排在「自選指標」那一段**後面**（2026-09-28「全部指標放到 我釘的指標 下面」）。用旗標而不是靠
  // 陣列位置，是因為位置的寫法會在有人新增第四個固定列時靜靜地把新的那一列變成墊底的那一個，
  // 而那個錯誤不會有任何訊號。側邊欄以外的消費者（activeLabelFor）整份走訪，不看順序。
  trailing?: true
  // 指標總覽的大類（2026-11-29，使用者：「metrics 頁面的分類好好整理下，這對新手來說夠直覺嗎?」）：只有 STOCK_METRIC_INDEX 的母項會設，
  // 相鄰、同一個 section 的母項排在同一類底下（metrics.vue）。母項本身不拆，09-27 的「以淨值為母項」照舊
  section?: string
  // 只有第一層有 icon（2026-09-21「Sidebar 最上層母項目希望可以加上 icon」），純裝飾、aria-hidden。2026-09-26 換掉四個（「有幾個
  // 識別度沒這麼高」），判準是 18px 下的輪廓不是語意：Connection→Filter（漏斗＝那一頁瀑布圖的形狀）、Checked→PieChart（獲利品質問的
  // 是占比）、Promotion 刪除（紙飛機＝傳送）、TrendCharts 移到成長動能、獲利能力改 Histogram；試過 Money／Wallet／Stamp 都退掉。
  // 現在十個輪廓互不重疊：燈泡／漏斗／日曆／三直柱／圓餅／折線／鎖／硬幣堆／標籤／文件——再加第一層項目時先確認不撞形。
  icon?: Component
  // 側欄列的狀態（2026-10-21 觀察清單也用 StockPageNavList）：current＝呼叫端決定這一列是不是目前位置（清單都是 /watchlist?list=…，
  // 路由只看路徑分不出是哪一組；不給就照路由）；skeleton＝名稱還沒讀到，畫同樣高的骨架
  current?: boolean
  skeleton?: boolean
  // 不是自己一頁的卡片（速覽的現金股利，2026-12-21）：釘選用的代號寫在這裡，`to` 是標題連去的頁（配股配息，現金殖利率那張也連那裡）。
  // 頁序（stockPageSequence）不走它，那一頁已經由自己的節點走過
  slug?: string
  // 只有打字搜尋才出現（個股輪廓，2026-12-23，使用者：「個股輪廓要藏起來喔，只有打字搜索才會出現」）：指標總覽的清單、速覽的「加入指標」
  // 與手機底部的前後頁都不列；頁面照舊，釘了的人照樣在側欄與速覽看到。篩選的挑選器是 PICKER_SEARCH_ONLY_METRICS
  searchOnly?: true
  // 只有這個類股的公司才列（全國房市只給建材營造業）：指標總覽與速覽的「加入指標」都讀 metricIndexFor；別的公司的速覽不畫那張卡片，釘選留著
  sector?: string
}

// 釘選用的代號：卡片寫了 slug 就用它，否則從 `to` 推（見 METRIC_INDEX_BY_SLUG）
export const navSlug = (node: StockNavNode): string => node.slug ?? node.to?.('_').split('/').pop() ?? ''

// 2026-09-26：側邊欄只留固定幾列，其餘目的地搬到 /stock/{code}/metrics 目錄頁（STOCK_METRIC_INDEX），使用者再從那裡釘回側邊欄
// （useStockPinnedMetrics）。第一層列數上限是硬的：手機抽屜 60dvh、48px 一列，約 10 列就滿——要新增第一層列之前先量那個高度。
export const STOCK_NAV_ITEMS: StockNavNode[] = [
  // 指標速覽：自選指標的最新數值一頁看完。2026-10-18 起是個股首頁（/stock/{code}），亮點與風險整頁拿掉（「亮點與風險 拿掉…讓 指標速覽 最作為個股 的 新的首頁」）。
  { label: '指標速覽', icon: Odometer, to: code => `/stock/${code}` },
  // 月營收 2026-09-28 從固定列移除（b1a093d 之後它在 STOCK_METRIC_INDEX 裡可以被釘選，固定給所有人不如讓想看的人自己釘）。
  // 2026-09-26 第二刀（「Sidebar 塞了這麼多面向還是太雜亂了…開一個頁面專門找尋這幾類指標」）：側邊欄和目錄是兩件事，側邊欄只回答
  // 「我現在在哪、旁邊還有什麼」，永遠三到四列；七組整批搬到 STOCK_METRIC_INDEX 由 /stock/{code}/metrics 渲染，分類與理由都保留。
  // 全部指標放在自選指標下面：它是出口不是入口。2026-10-07 改名「指標總覽」（使用者指示），跟那一頁的 TOPIC 同名。
  { label: '指標總覽', icon: Grid, to: code => `/stock/${code}/metrics`, trailing: true },
]

// 個股指標目錄，/stock/{code}/metrics 專用。節點多兩個欄位：group.question（那一段的 <h2>，用讀者的問題不用行話）、leaf.hook
//（一句白話，高中生聽得懂為準）。葛拉漢倍數／PEG 刻意不在（「更忠於財報，避免複合運算」）；五支綜合分數 2026-12-23 起自成一組。
// 11 個母項 × 視角（2026-09-27 重排，取代 09-26 的 9 組問句分類——那套好讀但把同一個財報科目拆散在不同問句下，淨值散在三組）。
// 規則：**母項是這個指標在問哪一個主體，視角是「用什麼當分母／做了什麼變換」**。「主體」是逐支的判斷不是機械規則——第一版寫成
// 「歸到分子的科目」，對 22 支比率有 7 支不成立（roe／roa 分子是淨利、流動比率分子是流動資產、保障倍數分子是 FCF），改成分母也
// 不成立；比率的主體有時是分子有時是分母，問的是「讀者拿這個數字在問什麼」。
// 退休的舊規則：組名不再跟 GET /metrics 的 category 對齊——型錄按問題領域分、母項按財報科目分，本來就不同構；代價是多一份人工對照。
// 排序（2026-09-28）：股價倍數 → 股利 → 資本報酬 → 本業損益 → 業外損益 → 盈餘 → 現金流 → 營運資金 → 淨值 → 償債能力 → 原始財報
// ——先給答案再給推導（退休族最先問的是「分我多少」「用得好不好」，原本排第九第十要捲到底）；股價倍數第一（2026-09-26 使用者指定）。
// 命名一律 2–4 字名詞不帶標點；關係頁（dupont／margins／solvency／cash-cycle／equity-source）固定拿視角「組成」排母項第一列。
// 2026-11-29 兩處改動（使用者：「metrics 頁面的分類好好整理下，這對新手來說夠直覺嗎?」，量過：375 寬 12,504px、毛利率在本業損益 18 項裡排第 16）：
//   1. 13 個母項收成 6 大類（section）：公司與交易、股價與股利、獲利、現金與週轉、資產與負債、原始財報，跳轉列從 13 個變 6 個，五個會計用語
//      的組名（資本報酬、本業損益、業外損益、營運資金、償債能力）排在新手認得的類名底下
//   2. 每一組先放新手最常查的那一支（現金殖利率、ROE、毛利率、每股盈餘、每股淨值、負債比率），再放把它拆開看的頁，每股金額的細項最後；
//      損益表那條每股的鏈（營收 → 營業成本 → 毛利 → 營業費用 → 營業利益）內部仍照報表由上往下。關係頁照舊排第一的只剩財報三率、
//      現金循環：它們本身就是那一組的總覽；杜邦排在 ROE 後面、償債能力比率排在負債比率後面
const CONSTRUCTION_SECTOR = '14'
export const STOCK_METRIC_INDEX: StockNavNode[] = [
  // 公司（2026-11-08，使用者：「這個卡片要跟指標一樣 可以自選」）：基本資料不是指標，但在指標速覽是一張可以自選的表格卡片，所以進目錄、
  // 能釘，側邊欄也就從自選指標進得去。排第一組：先知道這是什麼公司（設計頁 https://claude.ai/artifact/56HsmA1SowvPxnZ4vJzha4）
  {
    label: '公司',
    section: '公司與交易',
    answer: '這家公司是什麼、在上市櫃公司裡排在哪裡、誰在經營、誰在持有、內部人有沒有申報轉讓、轉投資了哪些公司、股本多大、誰簽證財報、怎麼聯絡，最近又有哪些新聞。',
    children: [
      // 說明寫「股本」：讀者搜的是股本，頁上的問句也是「股本多大」；括號留著「實收資本額」，搜資本額也找得到（2026-11-15，使用者：「指標總覽
      // 搜尋 股本 找不到任何東西?」）
      { label: '基本資料', to: code => `/stock/${code}/profile`, hook: '屬於哪個產業類股、上市多久、董事長是誰、股本（實收資本額）多大', brief: '產業類股、上市多久、董事長、股本多大' },
      // 查核與資金（2026-12-22）：每家公司都有；說明只寫列了什麼
      { label: '查核與資金', to: code => `/stock/${code}/audit-and-funds`, hook: '會計師對每一期財報的意見、有沒有換人，現金與借款各占多少，賺的錢收進多少、發出多少股利', brief: '會計師的意見、現金與借款、股利' },
      // 六面向（2026-11-27）：各面向百分位的雷達圖與每個面向的組成指標；指標速覽可以釘選，2026-12-05 起不在預設裡（2026-12-04 拿掉價值比率剩五個面向，12-10 加估值倍數回到六個）
      // 2026-11-29 改叫「個股輪廓」（使用者選的），說明開頭留著「六個面向」：搜舊名字「面向」也找得到
      { label: '個股輪廓', searchOnly: true, to: code => `/stock/${code}/six-dimensions`, hook: '六個面向：營收變化、股價位置、三率變化、獲利與波動、股東回饋、估值倍數，各排在上市櫃公司的哪個位置', brief: '六個面向在上市櫃公司裡排在哪' },
      // 景氣循環度（2026-11-28）：財務特徵有多像景氣循環股，寫成在上市櫃公司裡的百分位；跟六面向一樣是「排在哪裡」，所以放這一組
      { label: '景氣循環度', to: code => `/stock/${code}/cyclicality`, hook: '獲利起伏、高點回落、同業連動、重資產，財務特徵有多像景氣循環股', brief: '財務特徵有多像景氣循環股' },
      // 持有人結構（2026-11-12，使用者選的盤點第 1 項）：集保股權分散，跟 ETF 的持有人結構同一份資料
      { label: '持有人結構', to: code => `/stock/${code}/holders`, hook: '持有幾張的人各有多少，哪一類股東持有最多', brief: '持有幾張的人各有多少，誰持有最多' },
      // 內部人申報轉讓（2026-11-22，數據中台 B 批第 12 項）：只寫身分與人數，不寫姓名
      { label: '內部人申報轉讓', to: code => `/stock/${code}/insider-transfers`, hook: '董監、經理人與大股東申報要轉讓多少持股', brief: '董監、經理人、大股東要轉讓多少' },
      // 轉投資（2026-11-23，數據中台第 5 項）：大陸投資與被投資公司的財報附註
      { label: '轉投資', to: code => `/stock/${code}/investments`, hook: '投資了哪些子公司與關聯企業，在大陸投資多少', brief: '投資了哪些公司，在大陸投資多少' },
      // 近期新聞（2026-11-12）：2026-11-16 起能釘成指標速覽的卡片（StockNewsCard），不在預設裡。說明不寫期間：11-15 拉長到一年，
      // 新聞從 2026-11 才開始收，同新聞頁的答句
      { label: '近期新聞', to: code => `/stock/${code}/news`, hook: '最近的新聞標題與來源，點了到原網站看全文', brief: '最近的新聞標題與來源' },
      // 重大訊息（2026-11-21）：上市與上櫃公司的每日重大訊息，原文照錄
      { label: '重大訊息', to: code => `/stock/${code}/announcements`, hook: '公司自己發布的重大公告，點開看全文' },
      // 全國房市（2026-12-28）：沒有自己的頁，連到安盈總經的房市頁；88 家建材營造公司都有（使用者 12-26 選的）
      { label: '全國房市', slug: 'housing-market', sector: CONSTRUCTION_SECTOR, to: () => macroPagePath('housing'), hook: '全國一年賣了幾棟房子、核准蓋多少住宅，不是這家公司的數字', brief: '全國賣了幾棟、核准蓋多少' }
    ]
  },
  // 交易（2026-11-24，使用者 11-23 選的信用交易與三大法人買賣超）：看的是誰在買賣這檔股票，不是公司自己的數字，所以自成一組、排在公司後面
  {
    label: '交易',
    section: '公司與交易',
    answer: '每天成交幾張、融資融券用了多少、法人每天買賣多少：看的是誰在買賣這檔股票，不是公司自己的數字。',
    children: [
      { label: '成交量', to: code => `/stock/${code}/volume`, hook: '每天成交幾張、是平常的幾倍，5 日與 20 日均量線、週轉率', brief: '每天成交幾張、是平常的幾倍' },
      { label: '信用交易', to: code => `/stock/${code}/margin-trading`, hook: '融資、融券餘額與使用率、券資比，借券賣出餘額', brief: '融資、融券用了多少，券資比' },
      { label: '三大法人', to: code => `/stock/${code}/institutional-trades`, hook: '外資、投信、自營商每天買賣超多少（上櫃公司）', brief: '外資、投信、自營商買賣超多少' }
    ]
  },
  // 技術面（2026-12-25 從「交易」分出來）：只用股價與成交量算的。KD 到 OBV 是技術指標那一頁的五段，各自能釘成一張速覽卡片（slug）
  {
    label: '技術面',
    section: '公司與交易',
    answer: '均線、KD、RSI、MACD 現在是多少，股價離 52 週高點多遠、從高點回落多深：都是過去的股價與成交量算出來的。',
    children: [
      { label: '均線', to: code => `/stock/${code}/moving-averages`, hook: '收盤價在月線、季線、半年線之上還是之下，三條均線怎麼排', brief: '收盤價在三條均線之上還是之下' },
      { label: '技術指標', to: code => `/stock/${code}/technical-indicators`, hook: 'KD、RSI、MACD、MFI、OBV 現在是多少，跟股價畫在一起看近十年', brief: 'KD、RSI、MACD、MFI、OBV' },
      { label: 'KD', slug: 'kd', to: code => `/stock/${code}/technical-indicators#stock-kd`, hook: '收盤價落在最近 9 天最高與最低價之間的哪個位置，日 KD 與週 KD', brief: '收盤價在最近 9 天高低之間的位置' },
      { label: 'RSI', slug: 'rsi', to: code => `/stock/${code}/technical-indicators#stock-rsi`, hook: '最近 14 天的漲幅占漲跌合計的比例', brief: '14 天的漲幅占漲跌合計多少' },
      { label: 'MACD', slug: 'macd', to: code => `/stock/${code}/technical-indicators#stock-macd`, hook: '12 日與 26 日平均股價的差距，與它自己的 9 日平均', brief: '12 日與 26 日平均的差距' },
      { label: 'MFI', slug: 'mfi', to: code => `/stock/${code}/technical-indicators#stock-mfi`, hook: '最近 14 天上漲日的成交金額占多少，把成交量算進去的 RSI', brief: '把成交量算進去的 RSI' },
      { label: 'OBV', slug: 'obv', to: code => `/stock/${code}/technical-indicators#stock-obv`, hook: '上漲日加、下跌日減的累計成交量', brief: '上漲日加、下跌日減的成交量' },
      { label: '距 52 週高點', to: code => `/stock/${code}/52-week-high`, hook: '最新收盤比過去 52 週的最高收盤低多少，跟一年前比漲跌多少', brief: '比過去 52 週的最高收盤低多少' },
      { label: '潰瘍指數', to: code => `/stock/${code}/ulcer-index`, hook: '股價從高點回落多深、多久，每承受一單位回落換到多少報酬（潰瘍表現指數）', brief: '股價從高點回落多深、多久' }
    ]
  },
  // 分子是**股價**不是財報科目，所以自成一組（它們共用型錄的 EOD-only 資料牆，見 METRIC_PAGES 為何指向 peRatio／pbRatio）。
  // 葛拉漢倍數與 PEG 2026-09-21 移出導覽（「更忠於財報，避免複合運算、徽章性質遠勝於指標性質的」）：PER×PBR 比 22.5、PER÷成長率
  // 比 1 都是「比率的比率、為了跟一條規則比而存在」；PER／PBR／PSR 是股價÷一個申報數字，離報表一步，留下。那兩頁連同 /f-score
  // 2026-09-28 連路由一起刪（「徽章不要歷史，有歷史的只有指標」），徽章表那三列改開對話框。
  {
    label: '股價倍數',
    section: '股價與股利',
    answer: '同樣一個股價，除以獲利、帳面家底、營業額或研發支出，會得到不一樣的倍數；連負債一起算的企業價值也能這樣除。虧錢的公司算不出本益比，那時候其他的還在。',
    children: [
      { label: '本益比', perspective: '相對股價', to: code => `/stock/${code}/pe-ratio`, hook: '股價是一年獲利的幾倍' },
      { label: '股價淨值比', perspective: '相對股價', to: code => `/stock/${code}/pb-ratio`, hook: '現在的股價，是公司帳面家底的幾倍' },
      { label: '股價營收比', perspective: '相對股價', to: code => `/stock/${code}/psr`, hook: '現在的市值，是一年營業額的幾倍' },
      // 個股輪廓的組成指標（2026-12-22，#factor-pages）
      { label: '企業價值營收比', perspective: '相對股價', to: code => `/stock/${code}/ev-to-sales`, hook: '公司整體的價值（連負債一起算），是一年營業額的幾倍', brief: '連負債一起算，是一年營業額的幾倍' },
      { label: '企業價值對營業現金流比', perspective: '相對股價', to: code => `/stock/${code}/ev-to-ocf`, hook: '公司整體的價值（連負債一起算），是一年本業現金流的幾倍', brief: '連負債一起算，是一年本業現金的幾倍' },
      { label: '市值研發支出比', perspective: '相對股價', to: code => `/stock/${code}/price-to-research`, hook: '現在的市值，是一年研發支出的幾倍' }
    ]
  },
  // 股利：分子是發出去的錢，殖利率（÷股價）、發放率（÷盈餘）、保障倍數（÷現金流）分母各異都歸這裡。填權填息不是股利的變換而是
  // 除息後的股價，視角是相對股價。殖利率（dividendYield）的頁就是 /dividend：2026-10-15 起第一段畫它自己的月底殖利率走勢（業務中台
  // dividend-yield-history），不另開指標頁。
  {
    label: '股利',
    section: '股價與股利',
    answer: '公司把賺到的錢分多少出來，那些錢相對股價、相對盈餘、相對現金流各是多少，以及增資、買回讓股數怎麼變。',
    children: [
      { label: '現金殖利率', perspective: '相對股價', to: code => `/stock/${code}/dividend`, hook: '一年的現金股利占股價幾 %' },
      // 現金股利（2026-12-21）：速覽的數字清單卡片，七個數字一張看完，沒有自己的頁；排在現金殖利率後面，配股配息頁的名稱照舊找到現金殖利率
      { label: '現金股利', slug: 'cash-dividend', to: code => `/stock/${code}/dividend`, hook: '領多少、配了多久、發了幾成獲利、多久填息，七個數字一張卡片', brief: '領多少、配了多久、多久填息' },
      // 填權填息 2026-09-24（「配股配息底下 新增一個填權填息，把現在現金殖利率的部分資訊搬過去」）
      { label: '填權填息', perspective: '相對股價', to: code => `/stock/${code}/dividend-fill`, hook: '除息之後，股價花了幾天漲回除息前的價錢', brief: '除息之後，花了幾天漲回原來的價錢' },
      { label: '盈餘發放率', perspective: '占比', to: code => `/stock/${code}/dividend-payout-ratio`, hook: '這一年賺的錢，發了幾成出去' },
      // 股東回饋組成 2026-12-08 併進這一頁（圖是現金股利與買回疊起來的長條），hook 兩件事一起講
      { label: '股東總回饋率', perspective: '相對股價', to: code => `/stock/${code}/shareholder-yield`, hook: '除了現金股利，公司買回自己的股票也算還錢給股東；各占多少也在這一頁', brief: '現金股利加上公司買回自己的股票' },
      // 個股輪廓的組成指標（2026-12-22，#factor-pages）
      { label: '綜合股份發行', perspective: '占比', to: code => `/stock/${code}/composite-share-issuance`, hook: '近一年發新股與發股利、買回相抵：正的是股權被稀釋，負的是把錢還給股東', brief: '近一年稀釋股權，還是還錢給股東' },
      { label: '現金流量股利保障倍數', perspective: '倍數', to: code => `/stock/${code}/dividend-coverage-ratio`, hook: '賺到的現金夠不夠支撐配息；拉長到 3、5、10 年，景氣好的年和差的年一起算', brief: '賺到的現金夠不夠支撐配息' },
      // 2026-11-15：型錄分類是股東政策，放這一組；接在股東回饋組成後面，買回的庫藏股有沒有註銷、增資稀釋多少，看的是同一件事
      { label: '股本變化年增率', perspective: '成長率', to: code => `/stock/${code}/share-count-growth`, hook: '股數比一年前多還是少：增資、配股變多，註銷庫藏股、減資變少', brief: '股數比一年前多還是少' }
    ]
  },
  // 資本報酬率。四支是同一個問題的四個版本——**用什麼當分母**——放在一起讀者才看得出那是一組刻度，
  // 不是四個獨立指標（2026-09-26 建立這條理由時就是這樣寫的，這次原樣保留）。
  //
  // 杜邦分析放這裡而不是盈餘：它拆的是 ROE。五個因子橫跨型錄三個類別（淨利率在獲利能力、資產週轉
  // 在營運效率、權益乘數在安全韌性），那個橫跨正是這一頁的主題而不是歸檔問題。
  {
    label: '資本報酬',
    section: '獲利',
    answer: '同樣一筆獲利，除以股東的錢、除以全部資產、除以真正投入營運的資本，會得到不一樣的報酬率。差別在分母。',
    children: [
      { label: 'ROE', perspective: '報酬率', to: code => `/stock/${code}/roe`, hook: '股東的錢，一年賺了幾 %' },
      { label: '杜邦分析', perspective: '組成', to: code => `/stock/${code}/dupont`, hook: '把 ROE 拆成三塊，看賺錢靠的是本業、週轉，還是借錢', brief: '把 ROE 拆成三塊，看錢是怎麼賺的' },
      { label: '資產報酬率', perspective: '報酬率', to: code => `/stock/${code}/roa`, hook: '每動用一元資產賺回幾 %，不管那筆錢是股東出的還是借的', brief: '每動用一元資產賺回幾 %' },
      { label: '投入資本報酬率', perspective: '報酬率', to: code => `/stock/${code}/roic`, hook: '扣掉沒在營運的閒置現金之後，真正投入的錢賺回幾 %', brief: '真正投入營運的錢賺回幾 %' }
    ]
  },
  // 損益表：營收到營業利益，順序是損益表自己的由上往下——遞減本身就是概念。舊版 16 個每股科目一整組，2026-09-27 拆成這一組（13 支、
  // 連續的刀口）與業外損益（6 支雜項），稅前／所得稅移進盈餘。財報三率（2026-10-24 從「三率的關係」正名）拿「組成」：唯一同時顯示三個比率並講它們之間間隙的頁。
  // 每股研發費用與研發費用率第一次同組（舊版分屬損益表拆解與成長動能）。配息從哪來那條鏈（DIVIDEND_CHAIN_INDEX）的 label 與 hook 也從這裡查。
  {
    label: '本業損益',
    section: '獲利',
    answer: '從營收開始，一刀一刀往下扣。想看它們串起來的樣子，配息從哪來那一頁有整張圖。',
    children: [
      { label: '財報三率', perspective: '組成', to: code => `/stock/${code}/margins`, hook: '三個比率一起看，錢是在哪一關被吃掉的' },
      { label: '毛利率', perspective: '占比', to: code => `/stock/${code}/gross-margin`, hook: '同樣賣一百元，扣掉成本後留下幾元' },
      { label: '營業利益率', perspective: '占比', to: code => `/stock/${code}/operating-margin`, hook: '本業每一百元營業額，最後留下幾元' },
      // 個股輪廓的組成指標（2026-12-22，#factor-pages）
      { label: '營業利益率波動', to: code => `/stock/${code}/operating-margin-volatility`, hook: '近 8 季的單季營業利益率上下差多少' },
      // 月營收（2026-09-28「月營收 也要從 metrics 可以被釘選」）。同一天它從側邊欄的固定列拿掉了
      // （「月營收從 sidebar 固定的部分移除」），所以這裡是它唯一的入口——想看的人自己釘，不再有
      // 固定區與我釘的指標各出現一次的重複。
      //
      // 沒有 perspective：它是月頻的營收金額，不是每股／成長率／占比任何一種。欄位是選填的，而視角
      // 2026-09-28 起也不顯示在畫面上，所以留空不會造成版面缺口。
      { label: '月營收', to: code => `/stock/${code}/monthly-revenue`, hook: '每月 10 日前公告（有保險業務的公司 15 日），是一家公司當期營運最早出現的數字', brief: '每月公告，當期營運最早出現的數字' },
      // 月營收年增率（2026-10-23 從月營收拆出來，使用者：「monthly-revenue 現在比較像是 月營收年增率 而不是月營收 希望可以拆分為兩個頁面」）
      { label: '月營收年增率', perspective: '成長率', to: code => `/stock/${code}/monthly-revenue-growth`, hook: '這個月的營收，比去年同一個月多了幾 %', brief: '這個月的營收比去年同月多了幾 %' },
      { label: '單季營收成長年增率', perspective: '成長率', to: code => `/stock/${code}/revenue-growth`, hook: '這一季的營收，比去年同一季多了幾 %' },
      { label: '研發費用率', perspective: '占比', to: code => `/stock/${code}/rd-intensity`, hook: '研發占營業額的比率。要跨公司比較投入程度，用比率', brief: '研發占營業額的比率' },
      { label: '淨收益組成', perspective: '組成', to: code => `/stock/${code}/net-revenue-composition`, hook: '銀行與金控的淨收益，放款賺的利息和其他收入各占多少', brief: '放款利息和其他收入各占多少' },
      // 銀行與金控的營收（2026-11-20）：其他公司點進去是不適用的說明，hook 先講清楚
      { label: '每股淨收益', perspective: '每股', to: code => `/stock/${code}/net-revenue`, hook: '銀行與金控的營收：利息淨收益加利息以外的淨收益，每一股分到多少', brief: '銀行與金控的營收，每一股分到多少' },
      { label: '每股營收', perspective: '每股', to: code => `/stock/${code}/revenue-per-share`, hook: '這一年每一股對應到多少營業額' },
      { label: '每股營業成本', perspective: '每股', to: code => `/stock/${code}/cost-of-goods-sold`, hook: '做出產品本身花了多少，原料漲價會先反映在這裡', brief: '做出產品本身花的錢，每一股分到多少' },
      { label: '每股毛利', perspective: '每股', to: code => `/stock/${code}/gross-profit`, hook: '賣掉之後扣掉成本，還剩下多少' },
      // hook 講出那一頁有拆解（2026-09-28「metrics 哪裡有費用組成」）。原本寫「賣東西和管理公司花的錢，
      // 跟做出產品本身無關」——正確但沒有指出那一頁比下面三列多了什麼，於是讀者會一列一列點進去看三個
      // 數字，而它們在母項那一頁是同一張圖。不用「組成」這個詞（2026-09-27 已從這一頁的視角標籤移除）。
      // 營業費用組成 2026-12-08 併進這一頁（圖是推銷、管理、研發疊起來的長條）
      { label: '每股營業費用', perspective: '每股', to: code => `/stock/${code}/operating-expense`, hook: '賣東西和管理公司花的錢，每一股分到多少；推銷、管理、研發各占多少', brief: '推銷、管理、研發，每一股分到多少' },
      { label: '每股推銷費用', perspective: '每股', to: code => `/stock/${code}/selling-expense`, hook: '廣告、通路、業務團隊的錢' },
      { label: '每股管理費用', perspective: '每股', to: code => `/stock/${code}/administrative-expense`, hook: '總部、人事、法務這些後勤的錢' },
      { label: '每股研發費用', perspective: '每股', to: code => `/stock/${code}/rd-expense`, hook: '投入新產品的錢。想知道公司為以後準備了多少，看這個', brief: '投入新產品的錢，每一股分到多少' },
      { label: '每股營業利益', perspective: '每股', to: code => `/stock/${code}/operating-income`, hook: '本業做完一輪之後真正賺到的' }
    ]
  },
  // 業外損益。原本六支全是「每股」；2026-11-22 加了業外損益組成（組成），metrics.vue 起照兩種視角分列。
  //
  // 每股利息收入與每股財務成本的主體看起來像現金與負債，但它們是**損益表的每股科目**，分子在損益表
  // 上，所以留在這裡而不是搬去現金流或負債。
  {
    label: '業外損益',
    section: '獲利',
    answer: '不是本業賺的那一塊。想知道獲利有多少不靠本業，看這一組。',
    children: [
      { label: '業外損益占稅前淨利比', perspective: '占比', to: code => `/stock/${code}/non-operating-income-ratio`, hook: '這一季的稅前獲利裡，有多少比例不是本業賺的', brief: '稅前獲利有多少不是本業賺的' },
      // 業外損益組成（2026-11-22，數據中台 B 批第 2 項）：利息、股利、租金、處分投資、匯兌、金融資產評價、權益法與財務成本各多少
      { label: '業外損益組成', perspective: '組成', to: code => `/stock/${code}/non-operating-composition`, hook: '業外損益由利息、匯兌、處分投資、權益法與財務成本各貢獻多少', brief: '利息、匯兌、投資各貢獻多少' },
      { label: '每股業外損益', perspective: '每股', to: code => `/stock/${code}/non-operating-income`, hook: '不是本業賺的那一塊。想知道獲利有多少不靠本業，看這個', brief: '不是本業賺的錢，每一股分到多少' },
      { label: '每股利息收入', perspective: '每股', to: code => `/stock/${code}/interest-income`, hook: '帳上現金存著、借出去，收到的利息' },
      { label: '每股財務成本', perspective: '每股', to: code => `/stock/${code}/finance-cost`, hook: '借錢要付的利息。想知道負債壓力多大，從這裡看', brief: '借錢要付的利息，每一股分到多少' },
      { label: '每股其他收入', perspective: '每股', to: code => `/stock/${code}/other-income`, hook: '零星的其他進帳' },
      { label: '每股其他利益及損失', perspective: '每股', to: code => `/stock/${code}/other-gains-losses`, hook: '匯兌、資產評價、處分這些一次性的損益' },
      { label: '每股權益法投資損益', perspective: '每股', to: code => `/stock/${code}/equity-method-income`, hook: '轉投資的公司分回來的損益' }
    ]
  },
  // 盈餘。每股稅前淨利與每股所得稅費用從舊的「損益表拆解」搬過來：它們的分子就是盈餘的上下游，
  // 而損益表那條鏈在本業損益／業外損益只留到營業利益與業外，稅前與稅後屬於這裡。
  //
  // 淨利成長年增率同時承載每股盈餘成長年增率（hub-slugs.ts 的 compareMetricCode），兩條線畫在
  // 同一頁，差額就是股數稀釋。所以這個母項沒有「每股成長率」那一格。
  {
    label: '盈餘',
    section: '獲利',
    answer: '公司賺了多少，以及那些錢分到每一股是多少。成長率那一頁同時畫總額與每股兩條線，差額就是股數稀釋。',
    children: [
      { label: '每股盈餘', perspective: '每股', to: code => `/stock/${code}/eps`, hook: '每一股賺多少，新聞上最常講的那個數字' },
      { label: '淨利成長年增率', perspective: '成長率', to: code => `/stock/${code}/net-income-growth`, hook: '營收成長不一定等於獲利成長，這一項看的是後者', brief: '獲利比去年同一季多還是少' },
      // 個股輪廓的組成指標（2026-12-22，#factor-pages）
      { label: '標準化未預期盈餘', to: code => `/stock/${code}/sue`, hook: '這一季淨利比去年同季的變化，是過去八季這類變化的幾個標準差', brief: '淨利的年增減，是平常起伏的幾倍' },
      { label: '稅後淨利率', perspective: '占比', to: code => `/stock/${code}/net-profit-margin`, hook: '營業額最後有幾成變成獲利' },
      { label: '每股稅前淨利', perspective: '每股', to: code => `/stock/${code}/pretax-income`, hook: '繳稅之前的獲利' },
      { label: '每股所得稅費用', perspective: '每股', to: code => `/stock/${code}/income-tax-expense`, hook: '這一年繳了多少稅。有時候是負的，那是所得稅利益', brief: '繳的稅，每一股分到多少' }
    ]
  },
  // 現金流：組成以外全是占比，分母各不相同，寫在 label 與 hook 裡。資本支出占營收比的分子是現金流量表科目，掛在這裡（METRIC_PAGES 記錄
  // 的唯一分類例外）。「組成」頁 2026-09-27 擋過：當時 investing 在 40 檔裡 30 檔 null、114Q4 單季推導有 bug。2026-10-17 重驗（使用者
  // 要「現金流量的組成 就知道支出與收入占比」）：40 檔 × 8 季，有現金流量表的 248 份三個小計都是原生欄位、相加等於現金增減，才開這一頁
  // ——仍然不用恆等式推第三段（見 shared/utils/cash-flow-composition.ts）。
  {
    label: '現金流',
    section: '現金與週轉',
    answer: '帳上的獲利有多少變成真的現金，收到的現金有沒有變多、發完股利還剩多少。利潤是算出來的，現金是收到的。',
    children: [
      { label: '營業現金流對淨利比', perspective: '占比', to: code => `/stock/${code}/ocf-to-net-income`, hook: '帳面賺一元，實際收到幾元現金' },
      { label: '現金流量的組成', perspective: '組成', to: code => `/stock/${code}/cash-flow-composition`, hook: '現金從哪裡來、花到哪裡去：營業、借錢、買設備、發股利各占多少', brief: '現金從哪裡來、花到哪裡去' },
      { label: '自由現金流轉換率', perspective: '占比', to: code => `/stock/${code}/fcf-conversion-rate`, hook: '扣掉買設備的錢之後，還剩多少可以自由運用', brief: '賺到的錢，有多少能自由運用' },
      { label: '營業現金流利潤率', perspective: '占比', to: code => `/stock/${code}/ocf-margin`, hook: '每一百元營業額，變成本業現金的有幾元' },
      { label: '自由現金流利潤率', perspective: '占比', to: code => `/stock/${code}/fcf-margin`, hook: '每一百元營業額，扣掉買設備的錢還剩幾元現金', brief: '每百元營業額，扣掉設備剩幾元現金' },
      { label: '應計項目比率', perspective: '占比', to: code => `/stock/${code}/accruals-ratio`, hook: '獲利裡有多少還只是帳上的數字，錢沒真的收到', brief: '獲利有多少只在帳上，錢還沒收到' },
      { label: '資本支出占營收比', perspective: '占比', to: code => `/stock/${code}/capex-to-revenue`, hook: '把多少錢拿去買設備蓋廠房。那些錢就不會變成股利', brief: '營業額有多少拿去買設備蓋廠房' },
      // 個股輪廓的組成指標（2026-12-22，#factor-pages）
      { label: '每股營業現金流成長年增率', perspective: '成長率', to: code => `/stock/${code}/ocf-per-share-growth`, hook: '近四季每一股收到的本業現金，比一年前多了幾 %', brief: '每股本業現金比一年前多了幾 %' },
      { label: '現金再投資比率', perspective: '占比', to: code => `/stock/${code}/cash-reinvestment-ratio`, hook: '一年的本業現金發完股利還剩多少，占長期資本幾 %', brief: '發完股利剩的現金，占長期資本幾 %' }
    ]
  },
  // 營運資金。六支是一條恆等鏈，可以自己驗算（2330 TTM 實測閉合到分）：
  //   存貨天數 ＋ 收現天數 ＝ 營運週期
  //   營運週期 − 付現天數 ＝ 現金轉換循環
  // 這跟損益表那條鏈是同一種東西，也是它在本站說得出口的原因——本站不做評等，能講的是「這些數字
  // 之間的關係是什麼」，而關係要真的成立才講得下去。
  //
  // 同分類另外 10 支沒有納入：GET /metrics 上沒有 description，沒有文案就不開頁。
  {
    label: '營運資金',
    section: '現金與週轉',
    answer: '貨進來、賣掉、收到錢，這一趟叫營運週期。扣掉可以晚點再付給供應商的那幾天，剩下的才是公司自己要墊的。',
    children: [
      { label: '現金循環的組成', perspective: '組成', to: code => `/stock/${code}/cash-cycle`, hook: '三個天數怎麼加減出營運週期和現金轉換循環', brief: '三個天數怎麼算出現金轉換循環' },
      { label: '存貨週轉天數', perspective: '天數', to: code => `/stock/${code}/inventory-days`, hook: '貨平均要在倉庫放幾天才賣出去' },
      { label: '應收帳款收現天數', perspective: '天數', to: code => `/stock/${code}/receivables-days`, hook: '東西賣出去之後，平均等幾天才收到錢' },
      { label: '應付帳款付現天數', perspective: '天數', to: code => `/stock/${code}/payables-days`, hook: '跟供應商買了東西，平均過幾天才付錢' },
      { label: '營運週期', perspective: '天數', to: code => `/stock/${code}/operating-cycle`, hook: '從進貨、賣出去到收回貨款，整趟要幾天' },
      { label: '現金轉換循環', perspective: '天數', to: code => `/stock/${code}/cash-conversion-cycle`, hook: '錢被卡住幾天。營運週期減掉可以晚一點付的那幾天', brief: '錢被卡住幾天，扣掉可以晚付的天數' },
      { label: '存貨占營收比', perspective: '占比', to: code => `/stock/${code}/inventory-to-revenue`, hook: '倉庫裡的貨，大約等於一年營收的幾成' },
      // 2026-11-22（數據中台 B 批第 7 項）：財報附註的應收帳款帳齡
      { label: '應收帳款帳齡', perspective: '組成', to: code => `/stock/${code}/receivables-aging`, hook: '應收帳款有多少還沒逾期，逾期的拖了多久', brief: '應收帳款有多少逾期、拖了多久' },
      // 2026-11-15（建材營造選股指南）：合約資產是公司先墊、合約負債是客戶先付，是同一個「誰先墊錢」的問題
      { label: '合約資產占總資產比', perspective: '占比', to: code => `/stock/${code}/contract-assets-to-assets`, hook: '工程做了、營收認了，卻還不能請款的錢，占總資產多少', brief: '做了還不能請款的錢，占總資產多少' },
      { label: '合約負債占總資產比', perspective: '占比', to: code => `/stock/${code}/contract-liabilities-to-assets`, hook: '客戶先付、還沒交貨的預收款，占總資產多少', brief: '客戶先付的預收款，占總資產多少' },
      { label: '合約負債占股本比', perspective: '占比', to: code => `/stock/${code}/contract-liabilities-to-share-capital`, hook: '客戶先付、還沒認列成營收的預收款，有幾個股本大', brief: '客戶先付的預收款，有幾個股本大' },
      { label: '每股現金及約當現金', perspective: '每股', to: code => `/stock/${code}/cash-per-share`, hook: '季末那一天，每一股背後公司手上有多少現金', brief: '每一股背後，公司手上有多少現金' }
    ]
  },
  // 淨值。這一組剛好就是 2026-09-27 那句話舉的例子（「以淨值為母項，底下再區分出 組成 成長率 每股
  // 每股成長率 等等」），一個不多一個不少——每股成長率併進成長率（見 MetricPerspective 的註解）。
  //
  // 股價淨值比與 ROE 刻意**不**放這裡：前者問的是價格（股價倍數），後者問的是「這些錢用得好不好」（資本報酬）。
  // 歸類看的是讀者在問什麼，不是名字裡有沒有「淨值」。
  {
    label: '淨值',
    section: '資產與負債',
    answer: '股東在這家公司帳面上的家底。它是股東投進來的，還是公司自己賺回來累積的，組成那一頁拆給你看。',
    children: [
      { label: '每股淨值', perspective: '每股', to: code => `/stock/${code}/bvps`, hook: '每一股背後有多少帳面家底' },
      // 股本是這一頁五塊裡的一塊、逐期畫出來，說明寫出名字才搜得到（同上）
      { label: '淨值組成', perspective: '組成', to: code => `/stock/${code}/equity-composition`, hook: '淨值裡多少是股東投的（股本、資本公積）、多少是公司賺來留下的', brief: '股東投的和公司賺來的各占多少' },
      { label: '淨值從哪來', perspective: '組成', to: code => `/stock/${code}/equity-source`, hook: '每股淨值一年變多變少，是賺的、配掉的，還是股數變了', brief: '每股淨值一年變多變少的原因' },
      { label: '淨值成長年增率', perspective: '成長率', to: code => `/stock/${code}/equity-growth`, hook: '賺來的錢留在公司多少，會累積在這裡' }
    ]
  },
  // 負債與償債。成員沿用 2026-09-21 對型錄 25 支做過的「更忠於財報」篩選：四支迴歸分數（Altman Z /
  // Z″ / Ohlson O / Zmijewski）是複合徽章構造，五支銀行專用資本適足率在約 95% 的代號上不適用，
  // 數列只有一期深的也不收。剩下的是一步之遙的報表比率。
  {
    label: '償債能力',
    section: '資產與負債',
    answer: '手上能變現的資產是一年內要還的錢的幾倍，看流動比率和速動比率；一共借了多少、獲利是利息的幾倍，看負債比率和利息保障倍數。',
    children: [
      { label: '負債比率', perspective: '占比', to: code => `/stock/${code}/debt-ratio`, hook: '公司的資產裡，有幾成是借來的' },
      // 2026-11-23 從「安全韌性的組成」改名（使用者選的）：這一組 9/28 已改叫償債能力，這頁也沒有把哪個總數拆成幾塊，不是組成
      { label: '償債能力比率', perspective: '組成', to: code => `/stock/${code}/solvency`, hook: '這幾個比率一起看，公司的還債能力長什麼樣', brief: '幾個比率一起看公司的還債能力' },
      { label: '流動比率', perspective: '倍數', to: code => `/stock/${code}/current-ratio`, hook: '一年內要還的錢，手上一年內能變現的資產夠不夠', brief: '一年內能變現的，夠不夠還一年內的債' },
      { label: '速動比率', perspective: '倍數', to: code => `/stock/${code}/quick-ratio`, hook: '同上，但不把還沒賣掉的存貨算進去' },
      { label: '利息保障倍數', perspective: '倍數', to: code => `/stock/${code}/interest-coverage`, hook: '一年賺的錢，夠付幾次利息' },
      { label: '有息負債權益比', perspective: '倍數', to: code => `/stock/${code}/interest-bearing-debt-to-equity`, hook: '要付利息的債，相當於股東資本的幾倍' },
      { label: '長期負債對淨流動資產比', perspective: '倍數', to: code => `/stock/${code}/long-term-debt-to-net-current-assets`, hook: '長期的債，是短期資產扣掉短期負債的幾倍', brief: '長期的債，是淨流動資產的幾倍' },
      { label: '負債組成', perspective: '組成', to: code => `/stock/${code}/debt-composition`, hook: '借來的錢裡，一年內要還的占多少；銀行與金控是存款、債券與負債準備各占多少', brief: '借來的錢，一年內要還的占多少' },
      { label: '流動資產組成', perspective: '組成', to: code => `/stock/${code}/current-asset-composition`, hook: '一年內能變現的資產，是現金、應收帳款還是存貨', brief: '現金、應收帳款、存貨各占多少' },
      { label: '非流動資產組成', perspective: '組成', to: code => `/stock/${code}/non-current-asset-composition`, hook: '長期資產是廠房設備、轉投資還是無形資產', brief: '廠房設備、轉投資、無形資產各多少' },
      // 銀行與金控的資產（2026-11-21）：其他公司點進去是不適用的說明，hook 先講清楚
      { label: '資產組成', perspective: '組成', to: code => `/stock/${code}/asset-composition`, hook: '銀行與金控的資產：放款、各種金融資產、現金各占多少', brief: '放款、各種金融資產、現金各占多少' },
      // 沒有 perspective：它是資產負債表上一科的金額（同月營收的理由），占總資產比寫在表格與答句裡
      { label: '無形資產', to: code => `/stock/${code}/intangible-assets`, hook: '專利、商標、軟體，以及併購時多付的商譽，帳上記了多少', brief: '專利、商標、軟體、併購商譽有多少' },
      // 背書保證與資金貸與（2026-11-23，數據中台第 4 項）：財報附註的或有負債與借出去的錢，比率只算集團外
      { label: '背書保證與資金貸與', perspective: '占比', to: code => `/stock/${code}/guarantees`, hook: '替集團外的人擔保、借錢給別人多少，跟關係人買賣有多大', brief: '替別人擔保、借錢給別人多少' },
      // 銀行與金控的三個比率（2026-11-22）：其他公司點進去是「不是銀行或金控」，hook 先講清楚。後兩列用型錄的名字（頁名，2026-11-27）；
      // 第一列留「資本適足率」：同一列在銀行是銀行資本適足率、在金控是金控集團資本適足率
      { label: '資本適足率', perspective: '占比', to: code => `/stock/${code}/capital-adequacy`, hook: '銀行與金控的自有資本，夠不夠吸收放款與投資可能的損失', brief: '自有資本夠不夠吸收可能的損失' },
      { label: '銀行逾期放款比率', perspective: '占比', to: code => `/stock/${code}/npl-ratio`, hook: '銀行放出去的款，有多少已經逾期沒還' },
      { label: '銀行備抵呆帳覆蓋率', perspective: '占比', to: code => `/stock/${code}/npl-coverage`, hook: '銀行準備的呆帳，是逾期放款的幾倍' }
    ]
  },
  // 五支綜合分數（2026-12-23，徽章整套拿掉之後使用者選的位置：「資產與負債」底下新增一組）。頁面是照型錄自動開的（findAutoMetric），
  // 不收錄、不能釘；不適用的公司照 APPLICABILITY_PROBES 不列。說明只寫它看什麼、原本拿來估計什麼，不寫幾分算好
  {
    label: '財報綜合分數',
    section: '資產與負債',
    answer: '把好幾個財報數字合成一個分數，每一個都是學者提出來的算法。分數怎麼加出來的，點進去看計算依據。',
    children: [
      { label: 'Piotroski F-Score', to: code => `/stock/${code}/piotroski-fscore`, hook: '獲利、現金流、負債、周轉等九個條件，這一期通過幾個', brief: '九個獲利與財務的條件，通過幾個' },
      { label: 'Altman Z-Score', to: code => `/stock/${code}/altman-zscore`, hook: '五個財報比率合成一個分數，原本用來分辨製造業公司兩年內會不會破產', brief: '原本用來分辨公司會不會破產' },
      { label: 'Beneish M-Score', to: code => `/stock/${code}/beneish-mscore`, hook: '八個會計比率的年度變化合成一個分數，原本用來找財報數字被調整過的跡象', brief: '原本用來找財報被調整過的跡象' },
      { label: 'Zmijewski Score', to: code => `/stock/${code}/zmijewski-score`, hook: '資產報酬率、負債比率、流動比率合成一個分數，原本用來估計公司陷入財務困難的可能', brief: '三個比率估計陷入財務困難的可能' },
      { label: 'Ohlson O-Score', to: code => `/stock/${code}/ohlson-oscore`, hook: '規模、負債、獲利、現金流等九個數字合成一個分數，原本用來估計公司陷入財務困難的可能', brief: '九個數字估計陷入財務困難的可能' }
    ]
  },
  // 原始財報墊底：上面每一個比率都是從這三張表算出來的，要自己核對從這裡進去。這四頁不是指標，
  // 所以視角是「原始報表」——封閉集合裡只有這一個母項用得到那個字。
  //
  // 指標歷史（/metrics-history）2026-10-14 整頁刪除（使用者：「metrics-history 先刪掉」）：它是全站唯一一個有近N年卻沒有自訂區間的地方。
  {
    label: '原始財報',
    section: '原始財報',
    answer: '上面那些比率都是從這三張表算出來的。要自己核對，從這裡進去。',
    children: [
      { label: '三大財務報表', perspective: '原始報表', to: code => `/stock/${code}/financial-statements`, hook: '自己挑年度和季別，三張表一起核對' },
      { label: '資產負債表', perspective: '原始報表', to: code => `/stock/${code}/balance-sheet`, hook: '公司當下有什麼、欠什麼，剩下多少是股東的', brief: '公司有什麼、欠什麼，股東剩多少' },
      { label: '損益表', perspective: '原始報表', to: code => `/stock/${code}/income-statement`, hook: '這一期賣了多少、花了多少，最後賺多少' },
      { label: '現金流量表', perspective: '原始報表', to: code => `/stock/${code}/cash-flow-statement`, hook: '錢實際從哪裡進來、往哪裡出去' }
    ]
  }

]

// slug → 指標目錄裡的那個節點，給釘選用（useStockPinnedMetrics.ts）。
//
// 搜尋指標時比對的英文縮寫（2026-11-16，使用者：「metrics 搜尋PER找不到本益比河流圖」）：一個字的網址代號（roe、eps、bvps 本身就是
// 縮寫），加上那一頁 <title> 長尾片語裡的英文縮寫（titleKeywords 的 PER、PBR、ROE…；本益比的網址是 pe-ratio，打 PER 對不到）。
// 多個字的代號是描述（revenue-per-share）不比：打 per 會對到一串每股的頁。比字的開頭。指標總覽與速覽「加入指標」的搜尋共用；
// query 是 searchKey 過的。
export function matchesStockNavKeyword(node: StockNavNode, query: string): boolean {
  // 不是自己一頁的卡片（slug）：打它所在那一頁的名字也找得到，「技術指標」列出 KD、RSI、MACD…
  const page = node.slug ? METRIC_INDEX_BY_SLUG.get(node.to!('_').split('#')[0]!.split('/').pop()!) : undefined
  if (page && searchKey(page.label).includes(query)) return true
  const slug = navSlug(node)
  const words = [
    ...(slug.includes('-') ? [] : [slug]),
    ...(findMetricPage(slug)?.titleKeywords.match(/[A-Za-z][A-Za-z0-9]*/g) ?? [])
  ]
  return words.some(word => word.toLowerCase().startsWith(query))
}

// 型錄的名稱或搜尋別名比中的頁（2026-12-24，使用者：「近 1 年 綜合股份發行 台積電 沒有相關頁面？」：目錄寫「綜合股份發行」，照篩選與個股輪廓
// 上的名稱打就找不到）：那一格連到哪一頁（metricPageSlug），搜它的名稱就找得到哪一頁，畫在別頁裡的指標也算（員工薪資 → 基本資料）。
// 每次查詢算一次，不是每個節點各掃一遍型錄
export function catalogPageSlugs(texts: Record<string, { name?: string, searchAliases?: string[] }> | null | undefined, query: string): Set<string> {
  return new Set(Object.entries(texts ?? {})
    .filter(([, { name, searchAliases }]) => searchKey(name ?? '').includes(query) || aliasMatches(searchAliases ?? [], query))
    .flatMap(([metricCode]) => metricPageSlug(metricCode) ?? []))
}
// 數據中台的 searchAliases，篩選挑指標也讀它（2026-11-19，使用者：「加入指標 輸入 流速動比 沒東西跑出來」）：中文俗稱比對整串，英文只比對
// 全大寫的縮寫（CR、QR）的開頭，同上：英文寫法（Working Capital Ratio）的一般單字會讓打 per 撈出一串頁
export const aliasMatches = (aliases: string[], query: string) =>
  aliases.some(alias => (/^[A-Z][A-Z0-9]+$/.test(alias) ? alias.toLowerCase().startsWith(query) : /\p{Script=Han}/u.test(alias) && searchKey(alias).includes(query)))

// slug 從節點自己的 `to` 推出來而不是在資料裡再寫一次：`to` 已經是那一頁位址的唯一來源，多存一份 slug
// 就是多一個會跟它對不上的地方。用一個不可能出現在真實路徑裡的代號當參數，取最後一段。
export const METRIC_INDEX_BY_SLUG: ReadonlyMap<string, StockNavNode> = (() => {
  const map = new Map<string, StockNavNode>()
  const walk = (nodes: StockNavNode[]) => {
    for (const node of nodes) {
      if (node.children) { walk(node.children); continue }
      const slug = navSlug(node)
      if (slug) map.set(slug, node)
    }
  }
  walk(STOCK_METRIC_INDEX)
  return map
})()

// The label of the leaf the reader is currently on — what the phone nav's collapsed bar shows so
// the bar says where you ARE, not just that a menu exists（2026-09-23）. Returns null on a path
// this nav doesn't list（/f-score while it's a pilot, or an unknown sub-page）, and the bar then
// shows only its「目錄」button rather than inventing a location.
export function activeLabelFor(nodes: StockNavNode[], code: string, path: string): string | null {
  for (const node of nodes) {
    if (node.children) {
      const hit = activeLabelFor(node.children, code, path)
      if (hit) return hit
    } else if (node.to?.(code) === path) {
      return node.label
    }
  }
  return null
}

// 手機底部條的前一頁、後一頁（AppBottomNav 的 steps，2026-12-14 使用者選乙）：目前那一頁在一區頁序裡的前後各一頁，走到頭是 null；
// 不在頁序裡（index -1）兩個都是 null
export interface NavPage { label: string, to: string }
export function pageNeighbours(pages: NavPage[], index: number): { prev: NavPage | null, next: NavPage | null } {
  return index < 0 ? { prev: null, next: null } : { prev: pages[index - 1] ?? null, next: pages[index + 1] ?? null }
}

const SEARCH_ONLY_SLUGS = STOCK_METRIC_INDEX.flatMap(group => group.children ?? []).filter(link => link.searchOnly).map(navSlug)

// 個股頁的頁序：指標速覽、指標總覽裡的每一頁（照它的順序，毛利率的前後是財報三率與營業利益率）、指標總覽，頭尾同側欄。這家公司用不到的頁
// 不走（hidden，同指標總覽不列的），目前這一頁就算用不到也留著，前後從它算起。section：目前這頁在指標總覽的哪一類（底部清單最上面寫
// 「指標總覽・獲利」）；指標速覽與指標總覽沒有
export function stockPageSequence(code: string, path: string, hidden: ReadonlySet<string>) {
  const entry = (node: StockNavNode, section: string | null) => ({ label: node.label, to: node.to!(code), section })
  const skipped = new Set([...hidden, ...SEARCH_ONLY_SLUGS])
  const pages = [
    ...STOCK_NAV_ITEMS.filter(item => !item.trailing).map(item => entry(item, null)),
    ...STOCK_METRIC_INDEX.flatMap(group => (group.children ?? []).filter(link => !link.slug).map(link => entry(link, group.section ?? group.label))),
    ...STOCK_NAV_ITEMS.filter(item => item.trailing).map(item => entry(item, null))
  ].filter(page => page.to === path || !skipped.has(page.to.split('/').pop()!))
  const index = pages.findIndex(page => page.to === path)
  return { current: pages[index] ?? null, ...pageNeighbours(pages, index) }
}

// 這家公司看得到的目錄：別的類股專用的那幾項拿掉。它們不是「這家公司沒有的指標」，所以不進指標總覽「沒有的 N 項」
export const metricIndexFor = (sectorCode: string | null | undefined): StockNavNode[] =>
  STOCK_METRIC_INDEX.map(group => (group.children?.some(link => link.sector) ? { ...group, children: group.children.filter(link => !link.sector || link.sector === sectorCode) } : group))

// 指標總覽的版面（2026-11-29）：藏掉這家公司用不到的（hidden），空掉的組與類整個不畫；相鄰、section 相同的母項併成一類。
// id 用母項原本的位置，藏掉一組也不會讓後面的錨點換號
export interface MetricIndexGroup { id: string; label: string; answer: string | null; links: StockNavNode[] }
export interface MetricIndexSection { id: string; slug: string; label: string; groups: MetricIndexGroup[] }
// 手機版一次看一類（2026-12-23），看的是哪一類寫在網址 ?section=：從指標頁按返回，還在同一類
const METRIC_SECTION_SLUGS: Record<string, string> = { 公司與交易: 'company', 股價與股利: 'price', 獲利: 'profit', 現金與週轉: 'cash', 資產與負債: 'balance', 原始財報: 'statements' }
// searching：連只有搜尋才出現的也算進來（searchOnly）
export function metricIndexSections(index: StockNavNode[], hidden: ReadonlySet<string>, searching = false): MetricIndexSection[] {
  const sections: MetricIndexSection[] = []
  index.forEach((group, position) => {
    const links = (group.children ?? []).filter(link => !hidden.has(navSlug(link)) && (searching || !link.searchOnly))
    if (!links.length) return
    const label = group.section ?? group.label
    const entry = { id: `stock-metric-group-${position}`, label: group.label, answer: group.answer ?? null, links }
    const last = sections.at(-1)
    if (last?.label === label) last.groups.push(entry)
    else sections.push({ id: `stock-metric-section-${position}`, slug: METRIC_SECTION_SLUGS[label] ?? String(position), label, groups: [entry] })
  })
  return sections
}

// 上市櫃別決定、不讀資料就知道的（2026-11-29）：興櫃不在個股輪廓的比較範圍（雷達圖明細 404），也不能信用交易；
// 三大法人只有上櫃有公開資料（上市要等公司成立後去信，見 CLAUDE.md 的 Waiting on data）。數據中台判斷的在 /api/stock/{code}/not-applicable
// 已經離開市場、只剩歷史的公司（2026-12-23）：這幾頁都只有現在的公司才有資料
export function marketHiddenSlugs(market: string | null | undefined, departed = false): string[] {
  if (departed) return ['profile', 'six-dimensions', 'cyclicality', 'news', 'announcements', 'margin-trading', 'institutional-trades']
  if (market === 'rotc') return ['six-dimensions', 'margin-trading', 'institutional-trades']
  return market === 'sii' ? ['institutional-trades'] : []
}
