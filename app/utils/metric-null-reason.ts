import type { MetricsHistoryEntry, MetricsHistoryPoint, PeriodNote } from '#shared/types/metrics-history'
import { formatMoney, minusSign } from '../../shared/utils/number-format.ts'
// 指標為什麼是 null，用讀者的話說。nullReason 的完整列舉由 analysis-ts 確認（2026-09-13，metricNullReasonSchema 當時 4 個值；
// 2026-10-20 加 low_base）：只有 not_applicable_industry 是「這個指標在觀念上不適用於這家公司」（五個危機預警模型排除金融保險股、
// 營收年增率的兩支衍生指標排除營建業、2026-11-25 起合約負債占股本比排除金融業），其餘都是「真的有數字，只是這一期算不出來或不採用」。
// 2026-09-19 從 StockHistoricalStatisticsTable 搬出來，SSR 的數列表格說同樣的話。
export const NULL_REASON_LABELS: Record<string, string> = {
  missing_input: '計算所需的原始申報欄位缺值',
  zero_or_negative_denominator: '分母為零或負值，比率無意義',
  // 不只模型：合約負債占股本比這種比率也用它（2026-11-25），原本的「模型前提」放在比率上不對
  // 「或財報格式」（2026-12-23，詞彙表的寫法）：和泰車、新纖、中纖、三商用異業合併的格式申報，不是產業的關係；原本的毛利率頁寫「和泰車的毛利率不適用於此產業」
  not_applicable_industry: '依產業或財報格式，這個指標不適用於本公司',
  insufficient_history: '可比較的歷史資料深度不足',
  // 月營收年增率的衍生指標（2026-10-20）是去年同期異常低；2026-12-23 起也有淨營業資產比（總資產一年變成 100 倍以上：7918 剛成立）與
  // 融資餘額一個月變化（一個月前只有 1～9 張），使用者定的規則。寫法要三種都通，所以不寫「去年同期」
  low_base: '用來比較的基準太小，算出來的數字沒有參考意義，不採用',
  // 年度每股拆解（analysis-ts 6bf86286，2026-10-22；同日規則變更 #36）：|EPS| 不到 0.3 元先試股本推算全年加權股數，推回的 EPS 要對得上年報；
  // 沒採用時 0.1 元以上退回淨利反推（有值）。這個原因只在 |EPS| 不到 0.1 元又沒採用時出現：前一年底到本年四個季底有缺期（多半是只交
  // 半年報的興櫃、年中掛牌），或推回的 EPS 對不上年報（analysis-ts 同日回覆，2020～2025 年 70 個：61 個缺期、9 個對不上）。資料是有的，不是尚無資料
  eps_too_small_to_derive_shares: 'EPS 絕對值不到 0.1 元，用淨利反推股數誤差太大；改用股本推算時，前一年底到本年四個季底的財報有缺期，或推回的 EPS 跟年報對不上，所以不提供年度每股拆解',
  // 用到資本支出的 13 支現金流指標（analysis-ts 30819c0e，業務中台 2026-10-24 轉來）：mops 把這一期的資本支出標成疑似列錯（購置與處分
  // 的科目疑似放錯）。資料是有的，不是尚無資料（業務中台：「文案請不要寫成資料不足」）；哪幾期、隔年更正後會不會恢復寫在溯源的 methodologyNote
  // 2026-12-23 起股利類也用（現金殖利率、盈餘發放率、連續配息年數等，60 家 350 格；1219 的 109 年第四季把支付的股利填成正數），不只資本支出，
  // 近四季的窗口裡有一季被標就算，所以不指明是哪個科目、也不寫「這一期」
  suspected_mislabel: '這段期間的現金流量表有項目疑似申報錯誤，所以不計算',
  // 興櫃（analysis-ts 2026-10-24 定案）：交易所不替興櫃公布殖利率、本益比、股價淨值比；興櫃第一、三季不申報，單季指標算不出來。
  // 兩個都是結構性的、不會恢復，儲存格跟 not_applicable_industry 一樣寫「不適用」（NOT_APPLICABLE_REASONS）
  not_published_by_exchange: '證交所、櫃買中心不公布興櫃股票的這項數字',
  semiannual_only: '興櫃公司只申報半年報，沒有第一、三季的單季財報',
  // 近四季（數據中台 2026-11-12 起）：第一、三季的近四季跨到前一年只申報半年報的那半年，缺單季數字。這一期算不出來，不是不適用；
  // 用近四季 EPS 的即時指標（即時本益比等）也會有
  semiannual_window: '近四季跨到只申報半年報的期間，缺那幾季的單季數字，所以算不出來',
  // 上市櫃年數（數據中台 2026-11-16 起）：興櫃公司還沒上市、上櫃。數據中台先等這裡認得這個代碼才上（讀者先行），使用者選了這個新代碼
  //（2026-11-14「照建議」），沒用現有的：not_applicable_industry 是產業不適用、not_published_by_exchange 是交易所不公布
  not_listed: '還沒有上市或上櫃（興櫃公司）',
  // 不在掛牌期間（數據中台 2026-12-03，讀者先行；使用者在它那邊選的「新開原因碼」，同日在這裡確認：「我確實選擇新開原因代碼」）：那一期（那一天、那個年度）公司還沒掛牌
  //（上市、上櫃、興櫃都還沒有），或下市後還沒重新掛牌。用在價格類（本益比、市值…）、年度股利類（發放率、殖利率那組；那年的配息決議都在
  // 掛牌前定案也算）、持有版（N 年前那天）。多年期窗口只有前幾年碰到掛牌前的照舊是 insufficient_history。原本這些格子也是
  // insufficient_history，「可比較的歷史資料深度不足」放在單一年度的發放率、空檔那幾季的本益比上不對題（3644、8227）。
  // 寫「當時」不寫「這一期」：好幾期併成一列時也是這一句，持有版指的是 N 年前那天。
  // 2026-12-14 起也包含年度股利那組裡、隔年 6/30 以前就永久下市而沒發下來的年度（數據中台 44972d65、fca54e11，使用者在它那邊選的
  //「標不在掛牌期間」；5102 的 110 年度），原本寫「還沒掛牌（或下市後還沒重新掛牌）」沒涵蓋。「已經下市」也包含下市後還沒重新掛牌的那段
  unlisted_period: '當時公司還沒掛牌或已經下市，沒有股價或股利資料可以算',
  // 沒有申報的期別（數據中台 A 批 absentPeriods，2026-11-22，withPeriodFacts 補成帶這兩個原因的空格）：no_filing 格子寫「未申報」，
  // unsupported_format 照舊「無法計算」。兩句也是那一期底下的說明（periodNotesText），手機沒有滑鼠移上去的 title
  no_filing: '沒有申報 XBRL 財報，所以沒有數字',
  unsupported_format: '財報格式還讀不到，所以算不出來',
  // 原件沒有揭露（數據中台 2026-12-12 預告、12-14～16 寫值，使用者在它那邊核准，讀者先行）：那一期有申報財報，但沒有寫這一項。用在應收帳款
  // 逾期占比（第一、三季季報常不揭露帳齡）、主要管理階層薪酬三支（金融業 XBRL 沒標），12-15 起還有業外損益的明細（2013～2017 年的財報多半
  // 只有合計，原本寫成 0）與利息收入，所以寫「這一項」，不寫「這張附註」（數據中台建議）
  not_disclosed: '財報沒有揭露這一項',
  // 報表口徑轉換（數據中台 2026-12-01）與營業費用未依功能別分拆（2026-12-09）：當時只請管理站、業務中台先收，網站 2026-12-12 才補，
  // 之前格子照樣寫無法計算，滑過去卻是「這一期沒有數值」、答句也寫不出原因。前者是年中從個體財報換成合併財報（或反過來）那一季，
  // 單季與窗口碰到那一季的近四季都算不出來（2528、7753 的 2026 Q3）；後者是運輸、觀光、營建等約 20 家只申報營業費用合計，
  // 用到分項的指標（每股推銷／管理／研發費用、研發費用率、Beneish M…）算不出來，哪一期為什麼另有 notes 的句子（periodNoteText）
  // 2026-12-21 起也包含年報與第三季年初至今對停業單位列法不同的那一季（一份有停業單位損益、一份沒有，數據中台 00444-clt；4912、6414 的
  // 2025 Q4 與窗口碰到它的近四季，2013 年起 23 家 24 個公司季），句子改成兩種都說得通的寫法
  reporting_basis_changed: '前後財報的編法不一致（例如從個體改成合併，或同一個項目換了分類），數字接不起來',
  expenses_not_split_by_function: '財報的營業費用沒有拆成推銷、管理與研發，所以算不出來',
  // 逾期占比算不出來的原因（數據中台 B 批第 7 項，2026-11-22；應收帳款帳齡頁與篩選的 receivablesOverdueRatio）
  invoice_age_basis: '這家公司照發票日（立帳日）算帳齡，不分有沒有逾期',
  unparsed_rows: '帳齡附註裡有讀不懂的分段，例如只寫「逾期 365 天」，分不出是以內還是以上',
  no_not_overdue_row: '帳齡附註沒有列出未逾期的金額',
  // 數據中台 2026-11-24（公式第 2 版，讀者先行）：附註照 IFRS 9 信用風險階段分，不是帳齡。原本是 unparsed_rows
  credit_stage_basis: '這家公司照信用風險階段（12 個月預期信用損失、信用風險已顯著增加等）揭露，不分有沒有逾期',
  // 上市的三大法人、借券賣出（數據中台 2026-11-24，讀者先行）：證交所只放在舊網站、開放資料沒有，要不要用是使用者的決定。
  // 不是不適用（之後可能有來源），格子寫尚無資料
  not_in_open_data: '交易所有公布這項數字，但不在開放資料裡，本站目前還不能使用',
  // 2026-11-24 數據中台：最新交易日那檔沒有成交（livePriceChange／livePriceChangeRate），原本標 missing_input。交易所對沒成交的也不給漲跌，
  // 所以不改用最近一次收盤算；篩選照舊排除。管理站的標籤是同一句（a3282d8）
  no_trade: '當天沒有成交',
  // 會計準則還沒生效（數據中台 2026-12-06，讀者先行；使用者在它那邊核准）：IFRS 15 的合約負債、合約資產 2018 年起才有科目，IFRS 16 的
  // 使用權資產 2019 年起，之前那幾期原本是 0、看起來像真的沒有，改成空值帶這個原因。結構性、不會恢復，格子寫「不適用」（NOT_APPLICABLE_REASONS）
  standard_not_effective: '當時的會計準則還沒有這個科目',
  // 申報格式沒有這項（數據中台 2026-12-13，讀者先行；使用者在它那邊核准，12-14～16 跟 not_disclosed 同一批寫值）：那一期的申報格式（例如 XBRL
  // 分類）本身就沒有這個項目，每家公司都一樣，之後也補不到。先用在應收帳款逾期占比 2013、2018 兩整年（那兩年的分類沒有帳齡表，原本是
  // missing_input），之後員工薪資中位數在 MOPS 原件還沒有那一欄的年度也會用，所以寫「申報格式」不寫「財報」。跟會計準則還沒生效同一類，
  // 格子寫「不適用」（NOT_APPLICABLE_REASONS）。帳齡頁只列有附註的季（2018 整年不在帳齡端點裡），篩選格子照舊「－」。
  // 2026-12-20 起證券、期貨商 13 家的每股營業費用每一期都是它（數據中台：他們的申報格式沒有營業費用），所以句子不再寫「當時」「每家公司都一樣」
  not_in_filing_format: '申報格式沒有這一項，所以沒有數字',
  // 照交易所算法的本益比（數據選股中台 2026-12-28，讀者先行）：每股盈餘跟交易所一樣先取兩位小數，近四季有賺但每股不到 0.01 元的變成 0，除不下去
  eps_rounds_to_zero: '近四季每股盈餘不到 0.01 元，取到小數第二位是 0',
  // REIT 的近一年分配率（數據中台 2026-11-24，GET /reits/{代號}/distribution-yield-spread，讀者先行）：往前 13 個月查不到任何分配紀錄
  //（多一個月給年配的除息日誤差）。使用者要「讓用戶知道這段不在 MOPS 範圍」，但同一個代碼也包含掛牌後還沒開始分配的月份，分不出是哪一種，
  // 所以兩種都寫。目前是 01001T 2006-03～2008-04、01004T 2007-04～2007-09 與 2008-11～2009-09、01007T 2007-10。格子寫尚無資料
  no_distribution_records: '這段期間查不到分配紀錄（可能還沒開始分配，或公開資訊觀測站沒有收錄）',
  // Not a real 數據中台 value — a period with literally no computation record for this
  // metric (the whole chunk came back empty), distinct from a real null-with-reason.
  __no_record__: '這一期沒有數值'
}

// 複合成長率要頭尾兩年都是正的（2026-12-29）：台泥今年虧損、鑽石投資今年營收為負，負的是最近那一年，不是分母
const COMPOUND_GROWTH_METRICS = new Set(['epsCagr', 'revenueCagr'])
const reasonOf = (nullReason: string, metricCode?: string): string | undefined =>
  nullReason === 'zero_or_negative_denominator' && COMPOUND_GROWTH_METRICS.has(metricCode ?? '') ? '最近一年或起算那一年是零或負的' : NULL_REASON_LABELS[nullReason]

// 指標頁、組成頁與河流圖的一句話裡用的短寫法
export const NOT_APPLICABLE_TEXT = '依產業或財報格式不適用'

export interface NullablePoint {
  value: number | null
  nullReason: string | null
}

// 近四季算不出來，是因為窗口跨到前一年只申報半年報的期間（2026-11-11，使用者對 3158 杜邦缺 2024Q1 選了 B：空白照留，滑過去寫原因）。
// 原因是數據中台的 semiannual_window（11-12 起；11/21 全歷史重算後每一期都是它，網站原本從 insufficient_history 加單季序列推的那條
// 2026-11-25 拿掉，3158、6498 在 DEV 都改成新原因碼）。哪半年從單季序列讀：前一年第二季標 semiannual_only 是上半年、第四季是下半年；
// 第三季的近四季只用到前一年下半年。只有用到損益表或現金流量表的單季指標會標（數據中台 11-11：權益乘數這種只看資產負債表的照樣有值），
// 所以 codes 裡有一支標了就算。只有兩種序列一起到的圖（杜邦、財報三率）寫得出年份，其他照原因碼的那一句
export function semiannualWindowNote(entry: MetricsHistoryEntry, quarterly: readonly MetricsHistoryEntry[], codes: readonly string[]): string | undefined {
  const { fiscalYear, fiscalQuarter } = entry
  if (fiscalQuarter !== 1 && fiscalQuarter !== 3) return undefined
  const points = codes.map(code => entry.values[code])
  if (points.some(point => point?.value != null)) return undefined
  // 有一支是這個原因碼就算（其他幾支可能是別的原因）
  if (!points.some(point => point?.nullReason === 'semiannual_window')) return undefined
  const halves = [2, 4].filter(quarter => quarterly.some(other => other.fiscalYear === fiscalYear - 1 && other.fiscalQuarter === quarter && codes.some(code => other.values[code]?.nullReason === 'semiannual_only')))
  if (fiscalQuarter === 1 ? !halves.length : !halves.includes(4)) return NULL_REASON_LABELS.semiannual_window
  const period = `${fiscalYear - 1} 年${halves.length === 2 ? '' : halves[0] === 2 ? '上半年' : '下半年'}`
  const single = quarterly.find(other => other.fiscalYear === fiscalYear && other.fiscalQuarter === fiscalQuarter)
  return `${period}只申報半年報，這一季的近四季算不出來${codes.some(code => single?.values[code]?.value != null) ? '（單季看得到）' : ''}`
}

// 篩選結果的格子（篩選、觀察清單、持股的指標）：幾年期的指標歷史不夠長時寫「未滿 N 年」，不只是「－」（2026-11-14，使用者：「五年加權平均ROE
// 等指標 如果上市未滿五年 比起 - 取代 希望可以簡短說明原因 比如 未滿五年」）。年數從欄位代碼讀：期別開頭的 5Y（beta.5Y_1M、河流圖 5Y_1D、epsCagr.5Y_FY），
// 或指標代碼結尾的 5y（roeWeighted5y）。寫「未滿」不寫「上市未滿」：缺的是歷史資料的年數。興櫃的上市櫃年數寫「未上市櫃」。
// 其他原因照舊「－」
export function screenerNullText(field: string, nullReason: string | null | undefined): string | null {
  if (nullReason === 'not_listed') return '未上市櫃'
  // 觀察清單、篩選的漲跌（2026-11-24）：不寫「今日」，週末打開時那一天不是今天
  if (nullReason === 'no_trade') return '無成交'
  // 填權息天數（數據中台 2026-12-11，讀者先行）：最近一次除權息還沒填回來，原因碼 ex_dividend_not_filled，格子照它建議的寫
  if (nullReason === 'ex_dividend_not_filled') return '尚未填權息'
  // unlisted_period（2026-12-03）：持有版指標 N 年前那天公司還沒掛牌，原本也是 insufficient_history，格子照舊寫「未滿 N 年」
  if (nullReason !== 'insufficient_history' && nullReason !== 'unlisted_period') return null
  const [metric = '', period = ''] = field.split('.')
  const years = /^(\d+)Y_/.exec(period)?.[1] ?? /(\d+)y$/.exec(metric)?.[1] ?? HISTORY_YEARS[metric]
  return years ? `未滿 ${years} 年` : null
}
// 期別與代號看不出年數、要的歷史卻固定的欄位：景氣循環度的四支（2026-11-29）要年報 8 年、財報 32 季、月營收 96 個月，期別只寫 EOD
const HISTORY_YEARS: Record<string, string> = { cyclicalityPercentile: '8', operatingMarginTrendDeviation: '8', revenueMaxDrawdown: '8', revenueMarketCorrelation: '8' }

export function nullReasonTitle(point: NullablePoint | null | undefined, metricCode?: string): string | undefined {
  if (!point || point.value !== null || !point.nullReason) return undefined
  return reasonOf(point.nullReason, metricCode) ?? '這一期沒有數值'
}

// 多欄的歷史表（杜邦、財報三率、償債能力比率）的一格：有值用那一頁自己的格式，空值照原因寫，同 StockMetricHistorySection。原本空值一律
// 印「尚無資料」——6498 久禾光電 2024Q1 的近四季其實是興櫃時只交半年報、推不出來（2026-10-24，使用者：「stock/6498 杜邦分析 2024Q1」）
export function reasonedCellText(point: NullablePoint | null | undefined, format: (value: number) => string): string {
  return point && point.value !== null ? format(point.value) : nullReasonShortText(point?.nullReason)
}

// 儲存格裡的短措辭（title 放上面的長說明）。三種結果、中間那種才是重點（2026-09-22）：不適用（模型不適用於這家公司）、無法計算
//（資料在，這個指標算不出來——本身就是關於公司的事實）、尚無資料（我們沒有這家公司這一期的紀錄）。原本全部塌成不適用或尚無資料，
// 10 檔樣本 108 個 null 徽章有 96 個被說成「我們沒有數字」，含 35 個 insufficient_history。業務中台 之後把同一個區分寫進契約（3a59133）。
// 不適用＝結構性、不會恢復：模型不適用於這個產業，或興櫃本來就沒有這項數字（交易所不公布、只申報半年報）
const NOT_APPLICABLE_REASONS = new Set(['not_applicable_industry', 'not_published_by_exchange', 'semiannual_only', 'not_listed', 'standard_not_effective', 'not_in_filing_format'])
// 我們手上沒有這筆紀錄（不是算不出來）：開放資料沒有、來源沒收錄，格子跟沒有原因一樣寫尚無資料
const NO_RECORD_REASONS = new Set(['not_in_open_data', 'no_distribution_records'])
export function nullReasonShortText(nullReason: string | null | undefined): string {
  if (nullReason === 'no_filing') return '未申報'
  if (nullReason && NOT_APPLICABLE_REASONS.has(nullReason)) return '不適用'
  return nullReason && !NO_RECORD_REASONS.has(nullReason) ? '無法計算' : '尚無資料'
}

// 指標頁的答句，最新一期沒有數字時直接說原因（2026-12-03）。原本是「…為 無法計算、期別 年度、資料期間 2025 年、財報公告日 …」，原因只在
// 表格儲存格的 title，手機看不到（3644 的盈餘發放率）。period 是寫好的期別，例如「2025 年（年度）」。不認得原因、沒有原因，或句子超過答句的
// 80 字（check-lead-text，目前只有 eps_too_small_to_derive_shares）回 null，呼叫端照舊寫
// 河流圖三頁（本益比、股價淨值比、股價營收比）的基準是零或負的（數據中台 zero_or_negative_denominator）：說是哪個基準，不寫「無法計算：分母為零或負值」。
// 虧損時的本益比是負的，虧得越多越接近 0、看起來越便宜，比較與排序都沒有意義（使用者 2026-12-20「變成本損比就完全沒意義」）；交易所公布的本益比也留空。
// key 是 METRIC_PAGES 的 riverKind，period 是寫好的期別（2026 Q3）
const NON_POSITIVE_BASE: Record<string, (period: string) => string> = {
  pe: period => `截至 ${period} 的近四季沒有獲利`,
  pb: period => ` ${period} 的淨值是零或負的`,
  ps: period => `截至 ${period} 的近四季沒有營收`
}

export function nonPositiveBaseAnswer(subject: string, period: string, topic: string, riverKind: string | undefined, nullReason: string | null | undefined): string | null {
  // 有賺、只是每股不到 0.01 元：不能說沒有獲利
  if (nullReason === 'eps_rounds_to_zero') return `${subject}截至 ${period} 的近四季每股盈餘不到 0.01 元，所以沒有${topic}。`
  const base = nullReason === 'zero_or_negative_denominator' && riverKind ? NON_POSITIVE_BASE[riverKind] : undefined
  return base ? `${subject}${base(period)}，所以沒有${topic}。` : null
}

// 同一句話裡單季有數字、近四季沒有：接在後面的短寫法，「無法計算（前後財報的編法不一致）」，原因只取第一段（2026-12-25，10 家金控 2026 年的近四季）
export function nullReasonBrief(nullReason: string | null | undefined): string {
  const reason = nullReason ? NULL_REASON_LABELS[nullReason]?.split(/[（，]/)[0] : undefined
  return `${nullReasonShortText(nullReason)}${reason ? `（${reason}）` : ''}`
}

export function nullValueAnswer(subject: string, period: string, topic: string, nullReason: string | null | undefined, metricCode?: string): string | null {
  const reason = nullReason ? reasonOf(nullReason, metricCode) : undefined
  if (!reason) return null
  const answer = `${subject} ${period}的${topic}${nullReasonShortText(nullReason)}：${reason}。`
  return answer.length <= 80 ? answer : null
}

// 每一期的說明（2026-11-21，使用者 11-12 說「好」）：數據中台給代碼與參數，句子在這裡寫，放在歷年表那一期底下與提示框。金額是千元。
// 不認得的代碼不寫（數據中台以後可能加新的），讀不到金額就不寫金額
// 主詞是哪幾期由呼叫端給：一期是「這一期」，好幾期併成一列是「這 13 期」「其中 10 期」（mergedPeriodNotesText）
const EXPENSE_NOT_ITEMIZED: Record<string, (periods: string, amount: string) => string> = {
  total_only: periods => `${periods}的營業費用只申報合計，拆不出推銷、管理與研發。`,
  // 單季的第四季（數據中台 2026-11-28，讀者先行）：那一季是全年減前三季累計，年報有拆、第三季的報表（前三季累計）只申報合計，所以各項推不出來。
  // 2615 2021～2024 的第四季原本寫「只申報合計」（不準，年報有管理費用），更早是「加起來不等於合計，差 21.06 億元」（那是整筆營業費用）。
  // 寫「第三季的報表」不寫「前三季」：1467、5516、2617 第一、二季有拆、只有第三季的報表沒拆，寫前三季會跟旁邊有數字的列對不上（數據中台同日）
  earlier_quarters_total_only: periods => `${periods}是第四季單季（全年減前三季累計）：第三季的報表只申報營業費用合計，推不出推銷、管理與研發。`,
  other_expense_items: (periods, amount) => `${periods}的營業費用有推銷、管理、研發以外的其他費用科目${amount ? `（${amount}）` : ''}，拆不完。`,
  components_do_not_add_up: (periods, amount) => `${periods}推銷、管理、研發與減損加起來不等於營業費用合計${amount ? `，差 ${amount}` : ''}。`,
  financial_industry_format: () => '銀行、金控、保險與證券的營業費用用另一套科目申報，拆不出推銷、管理與研發。'
}
const thousands = (value: number | null | undefined): string => (typeof value === 'number' ? minusSign(formatMoney(value * 1000)) : '')
// 財報、月營收的更正與重編（數據中台 A 批，2026-11-22）：數字已經是更正後的，說哪一天改的。寫「這一期」：季、近四季、年度的表都用得上
const CORRECTED: Record<string, (at: string) => string> = {
  financial_report_corrected: at => `這一期的財報${at}更正過，數字是更正後的。`,
  financial_report_restated: at => `這一期的財報${at}重編，數字是重編後的。`,
  monthly_revenue_corrected: at => `這個月的營收${at}更正過，數字是更正後的。`
}
// 近四季混到重編前後兩種口徑（數據中台 2026-12-16，讀者先行）：公司從 restatedFrom 那一期起重編，quarters 那幾季只有重編前的數字、
// 也沒有可以換算的，近四季照樣加起來
const MIXED_RESTATEMENT = 'trailing_quarters_before_restatement'
// 換了會計準則、比較的那一季沒有重編（數據中台 2026-12-27，讀者先行；使用者在它那邊說「我認為可以照寫並備註，重點是照寫才不破壞溯源」）：
// 前後算法不同的數字照申報的寫，差在哪裡寫在底下。不說變好變壞
const STANDARD_CHANGED = 'accounting_standard_changed'
const NEW_STANDARDS: Record<string, string> = { ifrs_17: '2026 年起保險合約改用新的會計準則（IFRS\u00A017）' }
const PRIOR_AS_FILED = 'prior_year_quarter_not_restated'
const PRIOR_YEAR_WINDOW = '拿來比的前一年近四季'
const RESTATED_FOR: Record<string, string> = {
  reclassification: '科目改分類',
  discontinued_operation: '部分業務改列停業單位',
  common_control_reorganization: '集團內重組',
  investment_property_fair_value: '投資性不動產改用公允價值',
  purchase_price_allocation: '併購的收購價格分攤完成',
  error_correction: '更正錯誤',
  equity_method_resumed: '改回權益法',
  amended_accounting_standard: '採用修訂後的會計準則'
}
// 說的是「這個數字怎麼來的」，沒有數字就不寫
const NEEDS_VALUE = new Set([...Object.keys(CORRECTED), MIXED_RESTATEMENT, STANDARD_CHANGED, PRIOR_AS_FILED])
const quarterText = (period: { fiscalYear: number; fiscalQuarter: number }) => `${period.fiscalYear} Q${period.fiscalQuarter}`

// periods：好幾期共用這一句時的主詞（「這幾期」）。那時不寫各期的金額與日期，沒有金額、日期就不成句的（更正、大額其他收益）不寫
export function periodNoteText(note: PeriodNote, periods?: string): string | null {
  if (CORRECTED[note.code]) return periods ? null : CORRECTED[note.code]!(note.announcementDate ? `在 ${note.announcementDate} ` : '')
  // 差額寫正數（「差 123.4萬元」），哪一邊多不是讀者要的
  if (note.code === 'operating_expense_not_itemized') return EXPENSE_NOT_ITEMIZED[note.reason ?? '']?.(periods ?? '這一期', periods ? '' : thousands(typeof note.unitemizedAmount === 'number' ? Math.abs(note.unitemizedAmount) : null)) ?? null
  if (note.code === 'large_net_other_income_expenses') {
    const amount = thousands(note.amount)
    if (!amount || periods) return null
    const ratio = typeof note.ratioToRevenue === 'number' ? `（占營收 ${minusSign(note.ratioToRevenue.toFixed(2))}%）` : ''
    return `營業利益含其他收益及費損 ${amount}${ratio}${note.operatingMarginAboveGrossMargin ? '，營業利益率因此高過毛利率' : ''}。`
  }
  if (note.code === MIXED_RESTATEMENT) {
    const quarters = note.quarters?.map(quarterText).join('、')
    if (!quarters || !note.restatedFrom || periods) return null
    return `近四季裡的 ${quarters} 還是重編前的數字；公司從 ${quarterText(note.restatedFrom)} 起重編，沒有公布重編後的 ${quarters}。`
  }
  if (note.code === STANDARD_CHANGED) {
    const change = NEW_STANDARDS[note.standard ?? '']
    return change && !periods ? `${change}。這個數字用到改制前後的財報，兩邊算法不同，跟以前的差距不全是經營造成的。` : null
  }
  if (note.code === PRIOR_AS_FILED) {
    const quarters = note.quarters?.map(quarterText).join('、')
    if (!quarters || periods) return null
    const reason = RESTATED_FOR[note.reason ?? ''] ? `（${RESTATED_FOR[note.reason ?? '']}）` : ''
    // 近四季（2026-12-30）：quarters 不是拿來比的季，是算前一年近四季時從重編後的全年扣掉的第一～三季（2465 的 2026 Q2 是 2024 Q1、Q2），
    // 列出來會讀成拿那幾季來比，所以不列；三列因此同一句，歷年表併成一則。單季拿來比的只會是第四季
    if (note.quarters!.some(quarter => quarter.fiscalQuarter !== 4)) return `${PRIOR_YEAR_WINDOW}，有一部分還是原本申報的數字：公司後來重編了 ${note.quarters![0]!.fiscalYear} 年全年${reason}，沒有公布各季重編後的數字。`
    return `拿來比的 ${quarters} 是原本申報的數字；公司後來重編過${reason}，沒有公布重編後的 ${quarters}。`
  }
  return null
}

// 指標頁答句「年增 …%」後面的那一句：完整的說明在歷年表，答句只有 80 個字
export function yearAgoNoteText(notes: PeriodNote[] | undefined): string {
  if (notes?.some(note => note.code === STANDARD_CHANGED)) return '（去年用舊會計準則）'
  return notes?.some(note => note.code === PRIOR_AS_FILED) ? '（去年是重編前的數字）' : ''
}

type NotedPoint = Pick<MetricsHistoryPoint, 'notes'> & Partial<Pick<MetricsHistoryPoint, 'value' | 'nullReason'>> | null | undefined
// 哪一格寫哪一則（2026-11-28，使用者看 2615：「不少營業費用未拆解？」）：
// ・拆不開的說明只寫在沒有值的那一格，那是那一格「無法計算」的原因（每股管理費用）。有值的格子數字是完整的：每股營業費用的歷年表原本每一列
//   底下都是同一句（2884 20 列、2615 16 列），而那張表沒有列成分。組成圖畫成「未拆解」的那一根照寫（unsplit）。
// ・更正、重編（與近四季混到重編前後的）只寫在有值的格子：沒有數字就沒有「更正後的數字」。月營收的列沒有 value 欄，照寫
// 原因在那一期本身、整段連著的：句子寫在那一列底下（手機沒有 title）。不在掛牌期間（unlisted_period，2026-12-03）跟沒有申報是同一種
const ABSENT_REASONS = new Set(['no_filing', 'unsupported_format', 'unlisted_period'])
function noteTexts(point: NotedPoint, unsplit: boolean, periods?: string): string[] {
  if (!point) return []
  const written = (note: PeriodNote) => (note.code === 'operating_expense_not_itemized' ? unsplit || point.value == null : !(NEEDS_VALUE.has(note.code) && point.value === null))
  return [
    ...(point.notes ?? []).filter(written).map(note => periodNoteText(note, periods)),
    point.value == null && point.nullReason && ABSENT_REASONS.has(point.nullReason) ? `${NULL_REASON_LABELS[point.nullReason]}。` : null
  ].filter((text): text is string => !!text)
}

// 同一期好幾支指標帶同一則說明（三率都帶 large_net_other_income_expenses、更正帶在每一格）：同一句只寫一次。沒有申報的期別也寫原因
//（月營收的列也傳進來，它只有 notes）
export function periodNoteList(points: NotedPoint[], unsplit = false): string[] {
  return [...new Set(points.flatMap(point => noteTexts(point, unsplit)))]
}
export function periodNotesText(points: NotedPoint[], unsplit = false): string {
  return periodNoteList(points, unsplit).join('')
}

// 歷年表（由新到舊）每一列底下的說明。跨過換會計準則、近四季（或前一年的近四季）混到重編前後的那一句，連著好幾期一字不差（2881 本益比三列，手機上各四、五行，
// 2026-12-28）：只寫在最新的那一列，主詞換成「2026 Q1～2026 Q3」。其他的句子說的是那一期自己的事，照舊一列一句
const spanText = (text: string, span: string) => {
  const period = `${span}${/\d$/.test(span) ? ' ' : ''}`
  if (text.startsWith(PRIOR_YEAR_WINDOW)) return `${period}${text}`
  if (text.includes('這個數字用到')) return text.replace('這個數字用到', `${period}的數字用到`)
  return text.startsWith('近四季裡的 ') ? text.replace('近四季裡的 ', `${period}的近四季裡，`) : null
}
export function tableRemarks(rows: { label: string; texts: string[] }[]): string[] {
  return rows.map(({ label, texts }, index) => texts.map((text) => {
    if (!spanText(text, label)) return text
    if (rows[index - 1]?.texts.includes(text)) return ''
    const next = rows.findIndex((row, i) => i > index && !row.texts.includes(text))
    const oldest = rows.at(next < 0 ? -1 : next - 1)!.label
    return oldest === label ? text : spanText(text, `${oldest}～${label}`)
  }).join(''))
}

// 好幾期併成一列（歷年表把連續幾期同一個原因算不出來的寫成「2021 Q4～2024 Q4（13 期）」）或一句（組成頁說哪幾期拆不開），一格是一期：
// 同一種說明寫一次，主詞是「這 13 期」，不是每一期都有的寫「其中 10 期」，不寫各期的金額。原本把每一期的句子接在一起，2615 每股管理費用那一列
// 底下是七句「這一期…」，各帶各的金額與更正日（2026-11-28）。只有一期就是那一期自己的句子
const MERGED_PERIODS = '這幾期'
export function mergedPeriodNotesText(points: NotedPoint[], unsplit = false): string {
  if (points.length < 2) return periodNotesText(points, unsplit)
  const counts = new Map<string, number>()
  for (const point of points) for (const text of new Set(noteTexts(point, unsplit, MERGED_PERIODS))) counts.set(text, (counts.get(text) ?? 0) + 1)
  return [...counts].map(([text, count]) => text.replace(MERGED_PERIODS, count === points.length ? `這 ${count} 期` : `其中 ${count} 期`)).join('')
}
