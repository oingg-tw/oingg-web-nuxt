// 同名的幾支只留一支能挑（2026-10-21，使用者：「類似的欄位 比如股價淨值比 就有三個 本益比也是 哪個比較適合做為篩選指標 請保留一個就好」）：
// 左邊是被藏起來的指標，右邊是留下來的那一支（欄位 id）。型錄裡左邊還在（個股頁的季資料圖、河流圖要用），只是挑選器不列
// （ScreenerIndicatorPickerBody）。2026-10-20 收盤資料量的理由：
//   - 本益比留「交易所」：季資料版停在上次財報那天（3008 本益比 21.75，當天其實 31.78）；即時版虧損公司是負數
//     （1101 −22.76），「≤ 15」會把虧損公司篩進來，交易所對虧損公司不公布
//   - 股價淨值比 2026-11-01 改留「即時」（使用者核准）：交易所的分母是財報上原樣的每股淨值，股數變了就跟今天的股價對不上（5314 股數
//     變 4.16 倍，交易所 3.76、即時 15.66＝23.3 ÷ 換算後淨值 1.49）；DEV 10/30 收盤 1,984 檔兩邊都有值，258 檔差超過 2%。即時版
//     沒有 ≤ 0 的（淨值為負時上游給空值），本益比那個負數陷阱不成立；有值的也比較多（2,339 對 1,984）
//   - 市值、葛拉漢倍數、本益成長比留「即時」：季資料版同樣停在財報那天；季資料版葛拉漢倍數虧損公司是負數（1101 −15.21）會通過「< 22.5」
//   - 每股股利留「近12個月」：近四季版今年除息比去年晚就掉成 0（2364 是 0，近12個月 1.82）
//   - 現金股利殖利率、股東總回饋率也留「近12個月」（2026-10-23，analysis-ts 789ba5e1 新增，使用者核准「新增近一年版」、要預設顯示新的）：
//     近四季版用現金流量表實際付出的股利，發放日落在窗口外就是 0（2364 股東總回饋率近四季 0%，近12個月 3.02%）。年度版一起藏
//   - 股價留「即時」（2026-10-23，analysis-ts f01069b9、業務中台重抓；使用者：「screener 指標與欄位 沒有及時的股價嗎?」「現在只看到單季股價」）：
//     單季版是季底那天的收盤；即時版是最近一筆有成交的收盤（不還原，同 livePeRatio 的來源）。總覽欄位的「股價」（stock.price）是業務中台
//     補的、不能當條件，最新交易日沒成交時是空的
//   - 盈餘收益率兩支都留：一般版是 EPS ÷ 股價，Greenblatt 版是 EBIT ÷ 企業價值，公式不同
//   - 殖利率留「近12個月 現金股利殖利率」（2026-10-24，使用者選「全站改自算」）：交易所公布的殖利率照轉交易所的錯（5314 股數變 4.16 倍後
//     每股股利沒調，125.97% 排在殖利率排行第一）、把股票股利按面額算進去（3040 11.78%，只算現金 1.35%），興櫃也沒有；自算的只算近 12 個月
//     已除息的現金股利，興櫃 273／366 有值。代價：新年度股利要等除息才算進來，沒有股利紀錄的是空值不是 0。持股頁與大盤比、配息頁與
//     指標速覽配股配息卡的殖利率（同一張逐月歷史圖）仍是交易所的（大盤只有交易所公布值；自算的還沒有逐月歷史，已請上游）
// 存過的篩選條件與欄位組合裡還有左邊的，打開篩選時換成右邊並存回帳號（2026-10-22，使用者：「換成留下來的那一支」。起因是條件選了
// 「即時 本益成長比 < 1」、欄位卻是舊的「本益成長比」：朋億 0.85 通過，欄位寫 1.04）。每一對的單位相同（倍／元），條件的數字照搬。
// 官方欄位範本是業務中台的資料，這張表一改就可能過期（11-01 股價淨值比改留即時，範本還是交易所的），所以套用當下也換（applyTemplate）。
// 零 import：scripts/check-replaced-metrics.mjs 直接讀
export const REPLACED_METRICS: Record<string, string> = {
  peRatio: 'exchangePeRatio.EOD',
  livePeRatio: 'exchangePeRatio.EOD',
  pbRatio: 'livePbRatio.EOD',
  exchangePbRatio: 'livePbRatio.EOD',
  marketCap: 'liveMarketCap.EOD',
  pegRatio: 'livePegRatio.EOD',
  dividendPerShare: 'liveDividendPerShare.EOD',
  cashDividendYield: 'liveCashDividendYield.EOD',
  shareholderYield: 'liveShareholderYield.EOD',
  dividendYield: 'liveCashDividendYield.EOD',
  stockPrice: 'liveStockPrice.EOD'
}

// 只藏、不換的指標（2026-11-08，使用者：「篩選指標藏起來」，跟產業頁拿掉 3 年成長與成本殖利率同一個理由：「不夠直觀」，成長率本身就是用
// 買進價算的）：挑選器不列，存過的條件與欄位照舊能用（型錄裡還在）。不放進上面那張表：那張表會把存過的換成右邊，3 年換 5 年意思就變了
// 單位是「分」的分數同樣只藏（2026-11-10，使用者：「普查類似這種分數決定的 都從篩選指標中移除」，起因是三率三升：「如果用範圍也看不出來
// 是篩選哪一個數字 畢竟他有三組」）：型錄裡 10 支全藏，用到它們的官方範本請業務中台拿掉（安全韌性、獲利品質、轉機股、成長動能，欄位範本
// 存股與股利的 Chowder Number）
// 2026-11-24 官方篩選範本可以用分數了（使用者在業務中台：「開放分數型指標給新範本用」，新範本照數據中台回測第三輪）：套用後的條件照樣能看、
// 能改範圍、能刪。挑選器：使用者同日改成「挑選器也可以，但是要請數據中臺研究是否有範圍選項可以選」，型錄裡帶 rangePresets 的那一支就放回挑選器
//（下面的 pickerHides），設定範圍那一步可以點選（ScreenerRangeEditor）。欄位範本照舊不能用（scripts/check-replaced-metrics.mjs）
export const SCORE_METRICS = ['threeMarginsRising', 'piotroskiFScore', 'altmanZScore', 'altmanZDoublePrimeScore', 'ohlsonOScore', 'zmijewskiScore', 'beneishMScore', 'sue', 'sus']
// 2026-11-25 窗口全站統一成 1／3／5／10 年（數據中台加 1、10 年版），使用者選「成長率四個都列、成本殖利率不列」：持股股利 3 年成長率
// 放回挑選器（1、10 年版加進型錄就會出現），成本殖利率每個窗口都藏（1、10 年版的代號數據中台 11-25 給了，上 DEV 前先列，一出現就藏住）
// 個股輪廓的各個面向（原六面向；2026-11-27 使用者：「不要列進篩選器」，只給個股的雷達圖用）。2026-12-07 使用者問「輪廓面向我可以分開篩選嗎，
// 比如成長80 價格80」，選「五個都開（建議）」：放回挑選器，條件與欄位都能用；官方範本與任何預設照舊不用（scripts/check-replaced-metrics.mjs，
// 跟總分 profileTotalPercentile 同一條）。代號照詞彙表與數據中台 8dd7598；2026-12-04 起五支（價值比率 valuePercentile 拿掉，同日離開型錄），2026-12-10 加估值倍數 valuationPercentile 成六支
export const SIX_DIMENSION_METRICS = ['growthMomentumPercentile', 'priceTrendPercentile', 'fundamentalImprovementPercentile', 'financialSafetyPercentile', 'shareholderReturnPercentile', 'valuationPercentile']
// 只在打字搜尋時出現、瀏覽分類時不列（2026-12-22，使用者：「個股輪廓自成一類以外，從型錄中隱藏，讓它只有打字搜尋時會顯示」）：
// 個股輪廓的六個面向與整體。條件與欄位照樣能用，存過的照畫
export const PICKER_SEARCH_ONLY_METRICS = ['profileTotalPercentile', ...SIX_DIMENSION_METRICS]
// 外資持股三個月變化（2026-11-27 跟著徽章進型錄）：只有上櫃公司有值（證交所的匯出資料沒有外資持股比率），當條件會把上市整批篩掉、
// 畫面上看不出來——同 11-24 數據中台先不放外資／投信四個篩選欄位的理由。/learn 照舊看得到。使用者 2026-11-27 確認先不列（「其他比照建議」）；上市有資料時拿掉這一項
// 所屬集團（2026-12-07，數據中台 businessGroup.EOD 已上 DEV、PRD）：使用者要「篩選要可以選擇用集團選股」，抽查漏掉熟知的成員後選「修漏網＋大集團人工核對
//（建議）」：數據中台修名稱比對與金控、前 30 大集團逐一人工核對，兩件做完才開放。核完、數據中台 PRD 上線（00175-69c）後拿掉，2026-12-07 晚上：
// 選擇項目的搜尋框（200 個選項）與結果欄連到 /business-groups#c-代號 先前已做好
// 成本殖利率 2026-12-09 四個年數合成 yieldOnCost 一支（數據中台 dbff04cd），舊的四支 2026-12-10 離開型錄（f03771fd）
// 還沒進型錄、先藏好的（2026-12-28）：普通股每股淨值只有發過特別股的公司有值，跟外資持股三個月變化同一個理由
export const COMING_METRICS = ['bookValuePerCommonShare']
export const PICKER_UNLISTED_METRICS = ['yieldOnCost', ...SCORE_METRICS, 'foreignHoldingChange3m', ...COMING_METRICS]

// 挑選器藏哪幾支（ScreenerIndicatorPickerBody）：被換掉的、只藏不換的，以及單位是「分」、型錄還沒帶常用範圍的。分數照單位判斷，不照上面那張表
//（2026-12-21：個股輪廓新組成的週 DIF 為正、營收年增連四季 20% 以上是 0／1、單位「分」，進型錄時沒有常用範圍，照表判斷就漏進了挑選器）。
// 有常用範圍的分數就列（11-24）：三支雙升各有一個
// 一律不列，有常用範圍也一樣（2026-12-22，使用者：「希望三率三升從篩選型錄中移除 怎麼看怎麼怪」）。存檔裡的條件與欄位照舊畫；
// /stock/{code}/margins 的三率三升那一段直接讀這支指標，不受影響。官方篩選範本也不能用（check-replaced-metrics）
export const PICKER_REMOVED_METRICS = ['threeMarginsRising']
export const pickerHides = (metric: { key: string; unit?: string | null; rangePresets?: readonly unknown[] | null; isFilterable?: boolean; kind?: string }): boolean =>
  // 上游說不能篩選的（2026-12-28，數據選股中台）：照交易所算法的本益比與它的每股盈餘只給個股頁用，篩選照舊用交易所公布的，不多出第二個「本益比」。
  // 日期欄位也標不能篩選，但照舊能選成欄位；選條件時由 isColumnOnly 擋
  (metric.isFilterable === false && metric.kind !== 'date' || PICKER_REMOVED_METRICS.includes(metric.key)) ? true : metric.unit === '分' || SCORE_METRICS.includes(metric.key) ? !metric.rangePresets?.length : metric.key in REPLACED_METRICS || PICKER_UNLISTED_METRICS.includes(metric.key)

// 改名的欄位 id，整個 id 對（上面那張表是用指標對）：類股欄位 2026-11-16 從 sector.code 改叫 sector.name（詞彙檢核 X17 第 1 步，業務中台兩個都收，
// 之後才用 migration 改寫存檔、再把 sector.code 改成真的代碼）。不放進上面那張表：它對的是型錄裡的指標，類股是網站自己加的。
// 2 年窗口 2026-11-26 換成 3 年（全站窗口統一成 1／3／5／10 年；業務中台 0033 改寫存檔，數據中台也拿掉了 2 年，2026-12-06 型錄已經沒有）：網址與舊快取裡的 2 年照這裡換
export const RENAMED_FIELD_IDS: Record<string, string> = {
  'sector.code': 'sector.name',
  'beta.2Y_1W': 'beta.3Y_1W',
  'peRatioRiverBand.2Y_1D': 'peRatioRiverBand.3Y_1D',
  'pbRatioRiverBand.2Y_1D': 'pbRatioRiverBand.3Y_1D',
  'psrRiverBand.2Y_1D': 'psrRiverBand.3Y_1D',
  // 只差年數的 21 支合成 6 支（2026-12-09，使用者選「代碼合成一支」；數據中台 dbff04cd 新舊並存，業務中台遷移帳號裡的，最後拿掉舊的）
  'revenueCagr3y.FY': 'revenueCagr.3Y_FY',
  'revenueCagr5y.FY': 'revenueCagr.5Y_FY',
  'revenueCagr10y.FY': 'revenueCagr.10Y_FY',
  'epsCagr3y.FY': 'epsCagr.3Y_FY',
  'epsCagr5y.FY': 'epsCagr.5Y_FY',
  'epsCagr10y.FY': 'epsCagr.10Y_FY',
  'dividendGrowthRate1y.FY': 'dividendGrowthRate.1Y_FY',
  'dividendGrowthRate3y.FY': 'dividendGrowthRate.3Y_FY',
  'dividendGrowthRate5y.FY': 'dividendGrowthRate.5Y_FY',
  'dividendGrowthRate10y.FY': 'dividendGrowthRate.10Y_FY',
  'holdingDividendGrowthRate1y.EOD': 'holdingDividendGrowthRate.1Y_EOD',
  'holdingDividendGrowthRate3y.EOD': 'holdingDividendGrowthRate.3Y_EOD',
  'holdingDividendGrowthRate5y.EOD': 'holdingDividendGrowthRate.5Y_EOD',
  'holdingDividendGrowthRate10y.EOD': 'holdingDividendGrowthRate.10Y_EOD',
  'dividendCoverageRatio3y.FY': 'dividendCoverageRatio.3Y_FY',
  'dividendCoverageRatio5y.FY': 'dividendCoverageRatio.5Y_FY',
  'dividendCoverageRatio10y.FY': 'dividendCoverageRatio.10Y_FY',
  'yieldOnCost1y.EOD': 'yieldOnCost.1Y_EOD',
  'yieldOnCost3y.EOD': 'yieldOnCost.3Y_EOD',
  'yieldOnCost5y.EOD': 'yieldOnCost.5Y_EOD',
  'yieldOnCost10y.EOD': 'yieldOnCost.10Y_EOD'
}
export const replacedField = (fieldId: string): string => RENAMED_FIELD_IDS[fieldId] ?? REPLACED_METRICS[fieldId.split('.')[0] ?? ''] ?? fieldId

// 欄位清單換完去掉重複：舊的跟留下來的那支都在時，只留前面那一個位置
export const replacedFields = (fields: string[]): string[] => [...new Set(fields.map(replacedField))]
