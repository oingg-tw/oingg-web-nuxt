// 總經特區 的頁面註冊表（2026-09-22）— the macro counterpart of hub-slugs.ts's METRIC_PAGES.
//
// Every page in this zone answers the same question shape: one macro series（or two）read against
// 加權股價指數 over a shared time axis. That sameness is why they share one template and one
// registry rather than six near-identical route files — the same call METRIC_PAGES represents for
// the per-stock metric pages.
//
// 2026-10-11 精簡（使用者「macro 精簡項目 只保留對股市有顯著解釋力的」）：實測 1990～2026 年，景氣燈號、
// 貨幣供給、匯率、CPI、經濟成長率對加權指數的同期或次年解釋力都未達多重檢定校正後的門檻（t≈3.2），刪除；
// 10 年期公債殖利率的年變動對次年報酬 t=−3.0（n=30），也是股票風險溢酬的輸入，保留。舊網址直接 404。
// 有自己 route file 的總經頁：大事件年表、股票風險溢酬、景氣時鐘。
//
// 2026-11-23 加回來（使用者「那些總經相關的絕對算」、總經頁「不疊大盤」，2026-11-24 數據中台的端點上線）：政策利率、貨幣供給（含 M2 組成）、
// 匯率、CPI（含分項）、經濟成長率（含各需求項目）、失業率，當參考序列畫，不跟加權指數對照（10-11 刪掉的理由是對大盤沒有解釋力，這次不
// 宣稱有）。網址沿用刪掉前的。10 年期公債殖利率照舊對照大盤，另加長短天期利差
export interface MacroSeriesSpec {
  // Field on each entry of the upstream response.
  key: string
  name: string
  lineType: 'solid' | 'dashed' | 'dotted'
  symbol: 'circle' | 'triangle' | 'rect'
  // 上游的單位換成畫面的單位要除以多少（百萬美元 → 億美元是 100）
  divide?: number
  // 跟去年比的變動率：上游算好的欄位，接在答句的數字後面、逐期表多一欄
  change?: { key: string; name: string; more: string; less: string }
  // 只列在逐期表，不畫成線、不進答句
  tableOnly?: true
}

// 一段：問題、一支或兩支序列、單位。頁面的主序列與第二段（海關進出口、住宅建照）同一種形狀
export interface MacroSectionSpec {
  // 段落標題；主序列不給就是「最新一期的X是多少？」
  question?: string
  // 答句的主詞與逐期表的名稱
  topic: string
  endpoint: string
  series: MacroSeriesSpec[]
  unit: string
  // 小數位數，預設 2
  digits?: number
  // 數字是到那個月為止的 12 個月合計，這裡寫答句的動詞：「到 2026-10 為止的 12 個月，買賣移轉 260,693 棟」
  trailing12?: string
  // 水平的分界線（採購經理人指數的 50）；這時左軸照資料的範圍，不從 0 開始
  reference?: number
}

export interface MacroPageDefinition extends MacroSectionSpec {
  slug: string
  // 側欄與麵包屑的名字，跟 topic 不同時才寫（房市頁的 topic 是買賣移轉棟數）
  label?: string
  // <title> phrase. Budget is the same 32 CJK-equivalent characters check-hub-pages holds every
  // hub title to, minus「｜安盈選股」— verify per entry.
  titleKeywords: string
  // 第二段：另一支端點的序列，自己一張圖（2026-12-28 外銷訂單頁的海關進出口、房市頁的住宅建照）
  second?: MacroSectionSpec
  // 對照加權指數：只有10 年期公債殖利率（2026-10-11 留下的理由）。其他頁是參考序列
  overlay?: true
  // 一季一點（經濟成長率）；其他是一月一點
  quarterly?: true
  // 定義段的幾句：數字是什麼、哪裡容易讀錯（落後多久、有沒有季節調整、會不會修正），不寫解讀
  guide?: string[]
  // 頁尾的出處：提供機關（年份）data.gov.tw 登記的資料集名稱，由 SharedOpenDataSource 接上授權條款
  source: string
}

export const MACRO_PAGES: MacroPageDefinition[] = [
  // gov-ts's own ranking by explanatory power against the index, kept as the order here.
  {
    slug: 'bond-yield',
    topic: '10 年期公債殖利率',
    titleKeywords: '10 年期公債殖利率與大盤',
    endpoint: '/macro/gov-bond-yield-10y-history',
    series: [{ key: 'yieldPct', name: '10 年期公債殖利率', lineType: 'solid', symbol: 'circle' }],
    unit: '%',
    overlay: true,
    source: '加權股價指數取自臺灣證券交易所；中央銀行（2026）資本市場利率、貨幣市場利率'
  },
  // 重貼現率是央行公告調整的日期（伺服器換成每月月底那天適用的利率），隔夜拆款利率是每月平均（數據中台 /macro/money-market-rates）
  {
    slug: 'policy-rate',
    topic: '政策利率',
    titleKeywords: '央行重貼現率與隔夜拆款利率',
    endpoint: '/macro/cbc-policy-rate',
    series: [
      { key: 'discountRate', name: '重貼現率', lineType: 'solid', symbol: 'circle' },
      { key: 'callLoanRate', name: '隔夜拆款利率', lineType: 'dashed', symbol: 'triangle' }
    ],
    unit: '%',
    guide: [
      '重貼現率是中央銀行對銀行融通資金的利率，央行理監事會決定調整，是台灣的政策利率；圖上每個月取月底那天適用的利率。',
      '金融業隔夜拆款利率是銀行之間互相借一天的利率，每月平均。央行調整政策利率之後，拆款利率通常跟著動，但兩者不會相等。'
    ],
    source: '中央銀行（2026）中央銀行利率、貨幣市場利率'
  },
  {
    slug: 'money-supply',
    topic: '貨幣供給',
    titleKeywords: 'M1B 與 M2 年增率、M2 組成',
    endpoint: '/macro/monetary-aggregate',
    series: [
      { key: 'm1bYoyPct', name: 'M1B 年增率', lineType: 'solid', symbol: 'circle' },
      { key: 'm2YoyPct', name: 'M2 年增率', lineType: 'dashed', symbol: 'triangle' }
    ],
    unit: '%',
    guide: [
      'M1B 是通貨淨額加上支票存款、活期存款與活期儲蓄存款；M2 是 M1B 再加上準貨幣（定期存款、外匯存款、郵政儲金等）。年增率是跟去年同月相比，由中央銀行以日平均餘額計算。',
      '1987 年的前 12 個月沒有去年同月可比，沒有年增率。'
    ],
    source: '中央銀行（2026）貨幣總計數'
  },
  // interval=monthly：每日匯率最多 2000 筆只到 2018 年左右，月資料 2000 筆涵蓋全部
  {
    slug: 'exchange-rate',
    topic: '新台幣兌美元匯率',
    titleKeywords: '新台幣兌美元匯率',
    endpoint: '/macro/usd-twd-rate?interval=monthly&limit=2000',
    series: [{ key: 'interbankClosingRate', name: '新台幣兌美元（收盤）', lineType: 'solid', symbol: 'circle' }],
    unit: '元',
    guide: [
      '數字是 1 美元可以換多少新台幣，所以數字越小代表新台幣越強。每月取最後一個營業日的銀行間收盤匯率；這個月還沒結束，取最近一個營業日的。',
      '中央銀行每個營業日公布當天的收盤匯率，不是盤中的即時匯率，也不是銀行牌告的買賣價。'
    ],
    source: '中央銀行（2026）美元即期匯率及遠期信用狀美金利率'
  },
  {
    slug: 'inflation',
    topic: '消費者物價年增率',
    titleKeywords: '消費者物價指數（CPI）年增率與分項',
    endpoint: '/macro/cpi?category=total',
    series: [{ key: 'yoyChangePct', name: 'CPI 年增率', lineType: 'solid', symbol: 'circle' }],
    unit: '%',
    guide: [
      '消費者物價指數（CPI）衡量一般家庭買的商品與服務的價格，年增率是跟去年同月相比。總指數下分食物、衣著、居住、交通及通訊、醫藥保健、教養娛樂、雜項七大類，各類再往下分項。',
      '主計總處每月上旬公布上個月的數字；這裡是未經季節調整的年增率。十年來的漲跌是跟十年前同一個月相比，是累計的變動，不是每年平均。'
    ],
    source: '行政院主計總處（2026）消費者物價基本分類指數'
  },
  // 一季一點：GDP 那一類的實質年增率（數據中台 /macro/gdp-expenditures 的 realYoyChangePct）
  {
    slug: 'gdp-growth',
    topic: '經濟成長率',
    titleKeywords: '經濟成長率與各需求項目年增率',
    endpoint: '/macro/gdp-expenditures',
    series: [{ key: 'realYoyChangePct', name: '經濟成長率', lineType: 'solid', symbol: 'circle' }],
    unit: '%',
    quarterly: true,
    guide: [
      '經濟成長率是實質國內生產毛額（GDP）跟去年同季相比的成長率，已經扣掉物價變動。各需求項目（民間消費、政府消費、資本形成、輸出、輸入）的實質年增率也是跟去年同季相比。',
      '主計總處每一季先發布概估，之後會修正，所以最近幾季的數字可能還會變。'
    ],
    source: '行政院主計總處（2026）國民所得統計-國內生產毛額及平減指數依支出分-季(1981以後)'
  },
  {
    slug: 'unemployment',
    topic: '失業率',
    titleKeywords: '失業率（未經季節調整）',
    endpoint: '/macro/unemployment-rate',
    series: [{ key: 'ratePct', name: '失業率', lineType: 'solid', symbol: 'circle' }],
    unit: '%',
    guide: [
      '失業率是失業人口占勞動力（15 歲以上、有工作或正在找工作的人）的比率，每月一點。',
      '這裡是未經季節調整的數字：每年畢業季（6 到 8 月）通常會升高，跟前後月份比之前先看去年同月。'
    ],
    source: '行政院主計總處（2026）人力資源調查失業率'
  },
  // 以下三頁 2026-12-28（子網站設計文件；端點是數據中台的 /macro/export-orders 等五支）
  {
    slug: 'purchasing-managers-index',
    topic: '採購經理人指數',
    titleKeywords: '採購經理人指數：製造業與非製造業',
    endpoint: '/macro/purchasing-managers-index',
    series: [
      { key: 'manufacturingPmi', name: '製造業', lineType: 'solid', symbol: 'circle' },
      { key: 'nonManufacturingNmi', name: '非製造業', lineType: 'dashed', symbol: 'triangle' }
    ],
    unit: '',
    digits: 1,
    reference: 50,
    guide: [
      '每個月問企業的採購主管，生產（營業）、新增訂單、人力僱用等項目跟上個月比是增加、持平還是減少，再合成一個 0 到 100 的數字。50 是分界，圖上那條橫線就是 50：高於 50 代表比上個月擴張的比較多，低於 50 代表緊縮的比較多。',
      '它說的是「跟上個月比」，不是水準高低：58 不代表景氣比 55 的時候好，只代表說變好的公司比較多。國家發展委員會每月初公布上個月的數字；製造業從 2012 年 7 月、非製造業從 2014 年 8 月開始。'
    ],
    source: '國家發展委員會（2026）臺灣採購經理人指數'
  },
  {
    slug: 'export-orders',
    topic: '外銷訂單',
    titleKeywords: '外銷訂單金額、貨品別與進出口',
    question: '台灣廠商這個月接了多少外國訂單？',
    endpoint: '/macro/export-orders',
    series: [{ key: 'amountMillionUsd', name: '外銷訂單', lineType: 'solid', symbol: 'circle', divide: 100, change: { key: 'yoyChangePct', name: '年增', more: '年增', less: '年減' } }],
    unit: '億美元',
    digits: 0,
    second: {
      question: '實際出口和進口了多少？',
      topic: '海關進出口',
      endpoint: '/macro/merchandise-trade',
      series: [
        { key: 'exportsMillionUsd', name: '出口', lineType: 'solid', symbol: 'circle', divide: 100, change: { key: 'exportsYoyChangePct', name: '年增', more: '年增', less: '年減' } },
        { key: 'importsMillionUsd', name: '進口', lineType: 'dashed', symbol: 'triangle', divide: 100, change: { key: 'importsYoyChangePct', name: '年增', more: '年增', less: '年減' } }
      ],
      unit: '億美元',
      digits: 0
    },
    guide: [
      '外銷訂單是台灣廠商接到國外客戶訂單的金額，經濟部每月 20 日後公布上個月的。接單不等於出口：貨可能在海外的工廠做好，直接從那邊出貨，不經過台灣海關。',
      '海關進出口是真的通關的貨，財政部每月上旬先公布初步的數字，之後會修正。兩份統計問的不是同一件事，所以分開畫。'
    ],
    source: '經濟部（2026）外銷訂單、統計處外銷訂單_電子產品等 11 份；財政部統計處（2026）進出口貿易值_按國際商品統一分類制度(HS)分'
  },
  {
    slug: 'housing',
    topic: '買賣移轉棟數',
    label: '房市',
    titleKeywords: '房市：買賣移轉棟數與住宅建照',
    question: '全國一年賣了多少房子？',
    endpoint: '/macro/building-sale-registrations',
    series: [
      { key: 'buildingCount12m', name: '近一年合計', lineType: 'solid', symbol: 'circle', change: { key: 'buildingCount12mYoyChangePct', name: '年增', more: '比前一年同期多', less: '比前一年同期少' } },
      { key: 'buildingCount', name: '當月', lineType: 'solid', symbol: 'circle', tableOnly: true }
    ],
    unit: '棟',
    digits: 0,
    trailing12: '買賣移轉',
    second: {
      question: '全國一年核准蓋多少住宅？',
      topic: '住宅建造執照',
      endpoint: '/macro/residential-building-permits',
      series: [{ key: 'floorAreaSqm12m', name: '近一年的樓地板面積', lineType: 'solid', symbol: 'circle', divide: 10_000, change: { key: 'floorArea12mYoyChangePct', name: '年增', more: '比前一年同期多', less: '比前一年同期少' } }],
      unit: '萬平方公尺',
      digits: 0,
      trailing12: '核准住宅'
    },
    guide: [
      '買賣移轉棟數是到地政事務所完成過戶登記的房屋，公寓一戶算一棟，22 縣市加總。登記通常比簽約晚一個月左右，內政部每月下旬公布上個月的數字。單月會因為過年、工作天數跳動，所以圖上畫的是到那個月為止 12 個月的合計。',
      '建造執照是蓋房子之前要拿到的許可，這裡只算住宅用途的總樓地板面積。拿到執照不一定馬上開工，蓋好通常是幾年後的事。'
    ],
    source: '內政部統計處（2026）建物所有權登記─按區域別登記項目別分、核發建築物建造執照統計─按區域別及用途別分'
  }
]

export function findMacroPage(slug: string): MacroPageDefinition | null {
  return MACRO_PAGES.find(page => page.slug === slug) ?? null
}

export function macroPagePath(slug: string): string {
  return `/macro/${slug}`
}
