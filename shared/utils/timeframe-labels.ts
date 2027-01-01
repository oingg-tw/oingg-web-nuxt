// 期別（timeframe）的中文標籤，全站唯一一份。2026-10-11 依生態系詞彙表收斂：原本有五份副本（篩選器、指標頁、
// 個股摘要、杜邦、quick-view），各自缺 M／YTD，EOD 一份叫「最新」一份叫「每日」。四個主要期別的中文照詞彙表：
// 單季／累計／近四季／年度。新期別出現時加在這裡，篩選器的 formatPeriodLabel 會在開發模式警告漏對應的期別。
// 回看窗口（Beta、河道位置、52 週）只寫長度，不寫取樣間隔。原本每天的寫「（日）」，欄名變成「淨值比河道位置（5年（日））」兩層括號
//（2026-10-24，使用者：「淨值比河道位置（5年（日））這邊名改 淨值比河道位置（5年）就好」）；週、月 2026-11-15 也拿掉（使用者：「貝他係數
// 希望名稱改為貝他 (5年) 後面不用附上甚麼 月 日」）。同一個指標同一個年數只有一種取樣，不寫也分得開
export const TIMEFRAME_LABELS = {
  Q: '單季',
  YTD: '累計',
  TTM: '近四季',
  FY: '年度',
  M: '月',
  EOD: '每日',
  Q_ANN: '單季年化',
  '1Y_1D': '1年',
  // 河流圖河道位置的回看（2026-10-21，analysis-ts *RiverBand）：每天收盤，1／2／3／5 年；2026-11-25 起 1／3／5／10 年（數據中台先加
  // 10 年、網站與業務中台換完才拿 2 年，所以 2 年的名字先留著）
  '2Y_1D': '2年',
  '3Y_1D': '3年',
  '5Y_1D': '5年',
  '10Y_1D': '10年',
  '2Y_1W': '2年',
  '3Y_1W': '3年',
  '5Y_1M': '5年',
  '10Y_1M': '10年',
  // 只差年數的指標合成一支之後的期別（2026-12-09，數據中台 dbff04cd）：同河道位置只寫年數
  '1Y_FY': '1年',
  '3Y_FY': '3年',
  '5Y_FY': '5年',
  '10Y_FY': '10年',
  '1Y_EOD': '1年',
  '3Y_EOD': '3年',
  '5Y_EOD': '5年',
  '10Y_EOD': '10年',
  // ETF 報酬率的期間（2026-12-09，ETF 篩選把累積、年化報酬率各合成一列）：月數寫「個月」，「3月」會讀成三月；YTD 是今年以來，不是普通股的累計
  ETF_3M: '3個月',
  ETF_6M: '6個月',
  ETF_YTD: '今年以來',
  ETF_1Y: '1年',
  ETF_3Y: '3年',
  ETF_5Y: '5年',
  ETF_10Y: '10年',
  // ETF 費用率（2027-01-01）：沒有指定年份的那一格是各檔最新的完整年度，指定年份的是 ETF_Y2025（timeframeLabel）
  ETF_LATEST: '最新年度'
} as const satisfies Record<string, string>

// 期別代碼查名稱（2026-12-09：指標歷史的期別多了 3Y_FY 這種 N 年期，型別是樣板字串，不能直接拿來查上面那張表）；沒對到就回代碼本身
export function timeframeLabel(timeframe: string): string {
  return (TIMEFRAME_LABELS as Record<string, string | undefined>)[timeframe] ?? (yearOfPeriod(timeframe) === null ? timeframe : `${yearOfPeriod(timeframe)}年`)
}

// 年份當期別的代碼（ETF_Y2025 → 2025）；年份一年多一個，不寫進上面那張表
export function yearOfPeriod(period: string): number | null {
  const year = /^ETF_Y(\d{4})$/.exec(period)?.[1]
  return year ? Number(year) : null
}
