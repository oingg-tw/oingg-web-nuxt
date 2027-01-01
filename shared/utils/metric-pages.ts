// 個股 × 指標專頁的登記表（/stock/{code}/{slug}，2026-09-20；2026-10-08 從 hub-slugs.ts 拆出來）。萬用路由
// app/pages/stock/[code]/[slug].vue 只做分派：解析 slug、掛指標頁的模板。
// 每個專頁都列在這裡——sitemap 的列舉、結果表每一格的連結、導覽都讀這一份，所以不在這裡的頁沒有連結也沒有網址；刪一頁＝刪一行。
// 原本另有一份徽章頁的登記表（BADGE_PAGES）與它的模板、端點：主軸是徽章的門檻與逐家判定。2026-11-26 使用者在數據中台決定刪掉 27 個
// 回測沒有效果的徽章，當時剩下的七個徽章頁全在裡面，於是搬到 METRIC_PAGES、整套徽章頁拿掉（git 找得回來）。更早的：f-score、
// graham-number、peg 三頁 2026-09-28 刪（「徽章不要歷史，有歷史的只有指標」）；盈餘創新高比率 2026-09-22 隨徽章退役下架。
// **這個檔案刻意不 import 任何東西**：scripts/check-*.mjs 用 Node 直接載入它（只剝型別），而 useStockPinnedMetrics 在 app.vue
// 的初始化路徑上也讀它。

// 河流圖的三種比率與各自的期別（2026-11-01 從 StockValuationRiverChart 搬來：伺服器替答句抓圖的最後一點也要知道有哪幾種）。
// 淨值比 2026-10-23 起預設近四季平均、可選單季；第一個是預設
export type RiverKind = 'pe' | 'pb' | 'ps'
export type RiverTimeframe = 'TTM' | 'Q'
export const RIVER_TIMEFRAMES: Record<RiverKind, readonly RiverTimeframe[]> = { pe: ['TTM'], pb: ['TTM', 'Q'], ps: ['TTM'] }

// 指標專頁（2026-09-20「stock/2330/eps 這樣的，除了看到 2330 EPS 多少，也可以知道甚麼是 EPS」「月營收等等也比照這個模板」）：
// 數值、歷史、計算依據與定義。
// 一頁讀得了歷史的期別（同 shared/types/metrics-history.ts 的 MetricsHistoryTimeframe；這個檔案不 import）
export type MetricPageTimeframe = 'TTM' | 'Q' | 'FY' | `${number}Y_FY`

export interface MetricPageDefinition {
  // 手寫 slug，不能撞到具名的兄弟路由（dividend、balance-sheet…）：Nuxt 先解析靜態檔，撞到會被靜默遮蔽
  slug: string
  // GET /metrics 的 key，也是 GET /stocks/:symbol/metrics-history 吃的
  metricCode: string
  // 這一頁的資料讀哪個期別：歷史表、圖表預設、首句的近四季數字。**2026-10-08 起有 TTM 的一律預設 TTM**（使用者推翻 10-07 的
  // 「所有指標預設單季」）；文案與 <title> 仍單季優先（2026-09-21 決定），StockMetricDetailPage 另外抓 Q 的數字寫那一句。
  // 對 GET /metrics 的 fields 量（2026-10-08）：有 Q 也有 TTM 的 33 個指標頁與 5 個徽章頁由 Q 改成 TTM；仍是 Q 的 9 頁型錄只有 Q
  // 或 Q+FY（流動／速動比率、負債比、每股淨值、每股現金…季末存量，以及淨值成長年增率）。要是指標真的提供的期別：沒資料的
  // 期別回空序列不是錯誤（dividendPayoutRatio／dividendCoverageRatio／shareholderYield 當時沒有 Q，實測）。
  timeframe: MetricPageTimeframe
  // <h1> 第三段與麵包屑最後一層
  topic: string
  // <title> 的長尾片語：`{短名} {代碼} {titleKeywords}`＋品牌後綴要 ≤ 32 個 CJK 等效字（check-stock-pages 的 cjkLength），逐筆驗
  titleKeywords: string
  // 「本季比去年同季變多少」那一行字用的 metricCode，固定問 Q——因為這個欄位寫的就是那一句，不是因為其他期別的年增率沒意義
  // （2026-10-05 更正：TTM 對去年同期 TTM 是標準的成長衡量，上游也補了 TTM／FY）。只在型錄確認有這支年增率時才設。
  quarterlyGrowthMetricCode?: string
  // 改畫河流圖（2026-09-21「我希望 PER PBR 都改用河流圖而非長條圖」）：只有 /pe-ratio、/pb-ratio、/psr——河流圖要比率、它除的每股
  // 基數（EPS／每股淨值／每股營收）和股價。**這三頁沒有期別切換器是確認過的決定**（使用者 2026-10-02）：x 軸是日線股價、帶狀是
  // 每股基數 × 倍數，換期別只改帶狀解析度，不是讀者在問的事。
  riverKind?: RiverKind
  // 接著讀的其他頁（兩份登記表的 slug 都可）。2026-09-22 從「該不該把 EPS、淨利與淨利成長合成一頁」來的：散落是真的（EPS 在獲利能力、
  // 成長率在成長動能，讀完 EPS 沒路到成長率），但合併是錯的修法——/eps 是這個家族最高價值的長尾頁；合併頁得是關係頁，而關係頁靠
  // 真的成立的恆等式，(1+EPS成長)=(1+淨利成長)÷(1+股數成長) 只有 17/25 在 ±0.5pp 內（台泥就不成立）。所以用連結不用架構；
  // 只設讀者真的需要的那幾條，連到所有相鄰頁等於沒連。
  related?: string[]
  // 組成成分（2026-09-28「現在就把費用組成頁做起來，希望可以做成模板重用」）：畫在自己的組成頁（StockMetricCompositionPage，業外損益組成、
  // 淨收益組成），或 partsOnPage 時畫在這一頁（堆疊柱＋歷年表的成分欄）。原本的說明：有這一欄的頁多一段「由哪些項目組成」（堆疊柱＋表），
  // 名稱與單位從型錄讀。加一支組成頁＝多寫一行：metric.get.ts 把母項與成分在同一次 metrics-history 呼叫取回（上限 10 支）。
  // 前提是恆等式在上游成立：營業費用實測（2026-09-28 抽 8 檔 TTM）最大差 0.01（四捨五入進位差），金融業四項全 null 時整段不渲染。
  // **成分與母項必須來自同一支端點**（2026-09-30 業務中台 警告）：metrics-history 的每股值換算到今天的股數基準、財報欄位是申報
  // 原值，混用會在有股數變動的公司失效（3041 2025Q2：−0.67 vs −0.70，2025-05 增資 +19.77%）；閉合只證明同一基準下加得起來。
  // 銀行三支成分（2026-09-29 analysis-ts 上線，母項沿用 operatingExpensePerShare）跟一般業四支放同一個陣列不分業態：對方的
  // 成分是 null、compositionRow 只拿有值的成分驗恆等式、全期 0 的層會丟掉，所以兩邊各自閉合（彰銀 1.21+0.15+0.52=1.88）。
  // 接線陷阱：bankOtherOperatingExpensePerShare 是差額推算的殘差不是申報科目；zh「其他業務及管理費用」對應四個元素，要的是
  // ifrs-full:GeneralAndAdministrativeExpense；純銀行與金控的第三項來自不同的表要 coalesce。金控數字是全集團合併，頁面要寫。
  // 守衛驗的是自洽不是正確性（6776 母項與成分一起壞恆等式照樣過）。
  partMetricCodes?: string[]
  // 組成畫在這一頁（2026-12-08，使用者：「股東回饋組成 與 股東總回饋率 似乎功能有重疊了？」選「併成一頁」，營業費用「一起併」）：圖是成分
  // 疊起來的長條，加起來就是這一支，拆不開的期別畫成未拆解（StockMetricHistoryChartInteractive）；歷年表多成分欄；原本的組成頁 301 到這一頁。
  // 只給成分都同號的：業外損益、淨收益有負的成分，疊起來不等於總數，留在自己的組成頁
  partsOnPage?: boolean
  // 組成裡要變號的成分（2026-11-22 業外損益組成：每股財務成本是正數、是支出，畫成負的恆等式才成立）
  negatedPartMetricCodes?: string[]
  // 組成圖上小到看不見的成分併進哪一個「其他」（成分代碼對成分代碼，全站規則 foldSmallLayers；組成表照列每一項）
  partOthers?: Record<string, string>
  // 其餘那一項 → 那一組的合計（指標代碼）：財報只揭露合計的期別，圖把合計畫在其餘那一層（undetailedTotals，2026-12-15 業外損益組成）
  partTotals?: Record<string, string>
  // 「跟某個指標一起看」的策展預設（2026-09-29「希望模板頁都建立類似機制」）；讀者可在圖上自己換，這裡是打開時已選好的那一支。
  // 同單位同基準的候選實測 ROIC 有 33 支（% 67、元 34、倍 31），所以機制值得做、逐頁硬綁是錯的形狀。先有的三個：roic→roe（2026-12-19 拿掉，見 line）、
  // equity-growth→bvpsGrowthRate、net-income-growth→epsGrowthRate（總額與每股成長率的差就是股數稀釋，21.5% 的期別差超過 1pp，
  // 最大 117.5pp）。頁面只陳述算術差、不解釋：只是相關的配對會暗示一個關於公司的主張（解釋原本在 METRIC_COPY 的 compare，2026-12-13 刪掉）。
  compareMetricCode?: string
  // 畫在右軸的第二支（單位跟主指標不同）。rightMetricBar：它畫成柱子、主指標畫成折線，不需要
  // compareMetricCode（2026-11-19，使用者：「股本變化可以做成純量柱狀圖與年增折線圖合併嗎」：流通股數的柱子配股本變化年增率的線）
  rightMetricCode?: string
  rightMetricBar?: boolean
  // 只有這一支、畫成一條折線，樣子同杜邦圖的 ROE（粗線畫點），不畫長條（2026-12-19，使用者選甲：「Roe不要用長條圖呈現」，ROE、資產報酬率、
  // 投入資本報酬率頁只畫自己，權益乘數這些因子只在杜邦圖；設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #roe-family）
  line?: boolean
  // 定義段接在定義後面的一句：圖上容易讀錯的地方（2026-11-19，流通股數換算到今天的股數基準，舊的季度跟當年財報不同）
  chartNote?: string
  // 歷年表後面加「有沒有減資？」一段（2026-11-24，數據中台盤點三，StockCapitalReductionsSection）：只有股本變化年增率頁
  capitalReductions?: boolean
  // 歷年表後面加「有沒有賺到沒算進每股盈餘的錢？」一段（2026-12-25，StockDisposalGainSection）：這一支跟單季的母項一起讀，只有每股盈餘頁
  disposalGainMetricCode?: string
  // 拆不出來的時候寫這裡（2026-09-28）：有 partMetricCodes 就畫組成，只有這一欄就用一段話回答「為什麼只有一個數字」，同一個位置、
  // 同一個問句。存在的理由是營業成本：它比營業費用大一個量級（6505 是 53.8 倍），而站上只拆得出小的那一邊。措辭是「看不到，
  // 而且不是暫時的」：mops 掃 55 份 115Q2 文件 0/55 標記那些元素，而 TIFRS taxonomy 的一般業與保險業根本沒有「員工福利費用」
  // 「折舊攤銷」兩個科目——不是沒標，是欄位不存在，重爬無效。tifrs-notes:ShortTermEmployeeBenefits 看起來像員工福利，實際是
  // 主要管理階層薪酬（2330 115Q2 50.8 億）。之後真的拿到成分，就把這一欄換成 partMetricCodes。
  compositionNote?: string
  // 照型錄自動開的頁（findAutoMetric）
  auto?: boolean
  // 組成頁（StockMetricCompositionPage）定義段接在定義後面的一句：組成裡會出現、讀者容易看反的東西
  partsNote?: string
  // 同一支指標開第二頁時用（2026-10-09「總負債比率與負債組成拆開成兩個頁面」）。valueTopic：數值句裡的名字（「負債比率為 30.94%」），
  // topic 留給頁面本身（標題、「是什麼」）；有它時 <title> 固定用 titleKeywords，不跟原頁的「第 N 季 X 為…」標題撞。預設等於 topic。
  // （同一天還有 copyKey 讓兩頁讀不同文案；唯一的使用者負債組成 2026-10-12 改成金額的自訂頁之後拿掉了。）
  valueTopic?: string
  // 最新一季是 0 時，答句改說這一句、<title> 用 titleKeywords，不寫「為 0%」（2026-11-15，數據中台的建議）：資產負債表沒有單獨列示
  // 合約負債的公司算 0（2026 年第二季約四分之一的公司，2330 就是），金額若有是併在其他負債裡，所以 0 不一定是沒有。說「沒有單獨列出」，
  // 跟數據中台三支指標的限制段同一個說法（48fa7c5 上 DEV：「0 是資產負債表上沒有單獨列示」）
  zeroText?: string
  // 只有銀行（與旗下有銀行的金控）有數字的指標（2026-11-22 的資本適足率、逾期放款比率、備抵呆帳覆蓋率），值是「誰才有」那半句：沒有
  // 任何一期有值的公司，頁面說「X 沒有資本適足率：只有銀行申報資本適足率。」，不畫空圖、不寫「目前沒有資料」。一般公司沒有列，金控、證券、
  // 保險公司有列、值全是空的（同日實測 2881、6005、2832 的資本適足率），所以不寫「不是銀行或金控」。sitemap 也不列（試點的代號 1101～1599
  // 都不是金融股，列了就是 noindex 的網址）
  bankOnly?: string
  // 金控申報的另一支（2026-11-22，金控集團資本適足率；設計稿畫板 3「資本適足率頁改畫集團資本適足率」）：主指標沒有任何一期有值、這一支有的
  // 公司（金控的銀行資本適足率是不適用），整頁與指標速覽的卡片改畫這一支，名字讀型錄。跟主指標同一次取回（同成分），畫哪一支由 drawnMetricCode 決定
  holdingMetricCode?: string
}

// 這家公司畫哪一支（holdingMetricCode）：伺服器（溯源）、指標頁與圖表都用這一支判斷，三處不會各自得出不同的答案
export function drawnMetricCode(metricCode: string, holdingMetricCode: string | undefined, entries: { values: Record<string, { value: number | null } | null | undefined> }[]): string {
  const valued = (code: string) => entries.some(entry => entry.values[code]?.value != null)
  return holdingMetricCode && !valued(metricCode) && valued(holdingMetricCode) ? holdingMetricCode : metricCode
}

// 2026-09-26：topic 改用中文全稱（EPS→每股盈餘、PER→本益比…），跟 GET /metrics 的 name 對齊——篩選器與指標歷史表直接讀即時型錄，
// 不跟的話同一個東西站內會有兩個名字。titleKeywords 不動：它同時寫了縮寫與中文，兩種搜尋字都涵蓋。
export const METRIC_PAGES: MetricPageDefinition[] = [
  // quarterlyGrowthMetricCode（2026-09-21「eps 要可以呈現單季與 YOY」）：型錄只有 epsGrowthRate（單季對去年同季）與多年 CAGR，沒有
  // 季增，所以照「YOY」這個字做。related 是這個欄位當初為它加的那一筆：EPS 在獲利能力、淨利成長在成長動能，讀完沒路到
  // 「公司到底有沒有賺更多」；杜邦是另一半（EPS 是每股利潤，杜邦講利潤怎麼來）。
  { slug: 'eps', metricCode: 'eps', timeframe: 'TTM', topic: '每股盈餘', titleKeywords: 'EPS 每股盈餘逐季數據', quarterlyGrowthMetricCode: 'epsGrowthRate', disposalGainMetricCode: 'fvociEquityDisposalGainPerShare', related: ['net-income-growth', 'roe', 'dupont'] },
  // 配股配息三頁 2026-09-21（「sidebar 配股配息底下要拆子項目」）：從資料完整度挑的。殖利率落選——只有 EOD（即時股價快照），
  // metrics-history 拒絕 TTM／Q／FY，當時向 analysis-ts 提了需求（已封存，之後歸數據中台），先留在配股配息頁的區塊。三支都有真的 TTM 歷史＋完整三段文案。
  // 股利這一組預設年度（FY），是「有 TTM 就預設 TTM」通則的例外。盈餘發放率最早（使用者 2026-09-28「這一頁應該用 FY 而不是近四季去計算」，
  // 2026-10-08 年度資料到齊後確認）：近四季的分子是過去四季付出去的現金、分母是過去四季淨利，不是同一段盈餘；年度口徑是
  // 「那一年盈餘配出的股利 ÷ 那一年 EPS」。2330 2023：近四季 34.79%、年度 40.2%。
  { slug: 'dividend-payout-ratio', metricCode: 'dividendPayoutRatio', timeframe: 'FY', topic: '盈餘發放率', titleKeywords: '盈餘發放率配息保守或激進' },
  // 保障倍數與股東總回饋率（含股東回饋組成）2026-10-17 跟進（使用者「dividend 這一頁的指標也預設請用年」）：analysis-ts f777ce5 補上 FY，
  // 宣告口徑——該年度宣告的股利；最新一年要到股東會決議配息後才有值（2330 的 2025 年度可知悉日 2026-05-27），沒公告是 null 不是 0。
  { slug: 'dividend-coverage-ratio', metricCode: 'dividendCoverageRatio', timeframe: 'FY', topic: '現金流量股利保障倍數', titleKeywords: '現金流量股利保障倍數與配息支撐' },
  // 近 3 年／近 5 年（2026-11-15，使用者的建材營造選股指南：「回溯至少 3 至 5 年的累積營業現金流是否能覆蓋累積現金股利」；數據中台 d56f541）：
  // 幾年的自由現金流加總 ÷ 同期宣告的現金股利加總。建商一年之內現金流擺盪太大，單一年度看不出配息靠什麼付。頁名是型錄的後綴＋名稱，同篩選器
  // shareholderYield 當時只有 8 期（2 年）TTM 歷史，低於本站約 10 年的門檻，使用者決定照放（跟月營收那種整個市場缺的不同）；深度沒長就重看
  // 堆疊組成（2026-10-08 使用者「股東總回饋率 能改成 stackedbar 嗎」）：只疊真的流向股東的現金。量到最新一期 10/10 檔
  // 現金股利＋買回＝總數（誤差 ≤0.01），更早的期別成分還在回填，未滿兩期成立時組成段不顯示。減資退還現金（capitalReductionYield）
  // 上游還沒出，到了加進來；上游把它併進總數之後、加進來之前，有減資的期別會因為加不起來被跳過，不會畫錯。
  { slug: 'shareholder-yield', metricCode: 'shareholderYield', timeframe: 'FY', topic: '股東總回饋率', titleKeywords: '股東總回饋率配息加買回庫藏股', partMetricCodes: ['cashDividendYield', 'buybackYield'], partsOnPage: true },
  // 股本變化年增率（2026-11-15，使用者：「增加 股本變化年增率」，起因是指標總覽搜「股本」找不到）：本季流通股數對去年同季，型錄只有
  // 單季、分類是股東政策。接著讀：股本那一塊本身（淨值組成）、買回庫藏股花了多少（股東總回饋率，原本是股東回饋組成）、股數變了每股盈餘跟不跟得上
  // 2026-11-19 加流通股數的柱子（數據中台的 outstandingCommonShares，就是這支年增率的分母，換算到今天的股數基準：柱子本季 ÷ 去年同季
  // 正好等於折線）。不用資產負債表的股本金額：它含庫藏股與特別股，買回時會變成柱子不動、折線往下
  { slug: 'share-count-growth', metricCode: 'shareCountChangeRate', timeframe: 'Q', topic: '股本變化年增率', titleKeywords: '股本變化年增率流通股數逐季變化', rightMetricCode: 'outstandingCommonShares', rightMetricBar: true, capitalReductions: true, chartNote: '柱子是每季的流通股數（已發行減特別股、庫藏股），歷年都換算成今天的股數基準：配股、分割與減資都先還原，所以舊的季度會跟當年財報上的股數不同，跟去年同季相比才會等於年增率。', related: ['equity-composition', 'shareholder-yield', 'eps'] },
  // ── 三個換分母的報酬率（2026-09-26）── 使用者問「ROIC 不見了？」，答案是從來沒開過：沒有文案就開不了頁。三支一起要（獲利能力
  // 原本只有 ROE 一個報酬率，看不到「換分母看到不同東西」）；croic 刻意不要（複合運算，見 stock-page-nav.ts 的「更忠於財報」）。
  // roic 的覆蓋率與深度比另外兩支低（抽 41 家：roa 41、roic 32，期數中位 19 vs 13），analysis-ts 查過是結構性的：有效稅率要
  // 「所得稅 ÷ 稅前淨利」，稅前虧損那一季算不出來、近四季一季虧整期就 null，已寫進它的 limitations。
  // roce 2026-09-30 整支刪除（analysis-ts 4c69d0ca）：跟 ROE 的全市場排名相關係數 0.971（2026Q2、1,847 家），幾乎沒有額外資訊。
  // ROE 原本是徽章頁（2026-11-26 搬來，見檔頭）。預設對照 ROA（2026-09-29「roe 這一頁要怎麼跟借錢多搭在一起看?」）：分子相同、
  // 分母一個是自有資本一個是全部資產，差就是「資產裡有多少不是股東出的」。抽 60 檔：負債比率最低 1/3 的 ROE−ROA 平均 1.9pp、最高 1/3
  // 平均 10.3pp，78% 的公司 ROE ≥ ROA。不選 debtRatio 本身：它只有單季，跟近四季共不了軸。右軸的權益乘數（2026-10-17）：ROE ≈ ROA × 權益乘數
  { slug: 'roe', metricCode: 'roe', line: true, timeframe: 'TTM', topic: 'ROE', titleKeywords: 'ROE 股東權益報酬率逐季數據', related: ['dupont', 'roa', 'eps'] },
  { slug: 'roa', metricCode: 'roa', line: true, timeframe: 'TTM', topic: '資產報酬率', titleKeywords: 'ROA 資產報酬率與資產運用效率', related: ['roe', 'dupont', 'roic'] },
  { slug: 'roic', metricCode: 'roic', line: true, timeframe: 'TTM', topic: '投入資本報酬率', titleKeywords: 'ROIC 投入資本報酬率與閒置現金', related: ['roe', 'roa', 'dupont'] },
  // 營業利益率 2026-09-21：三率中間那一支，沒有徽章所以在這裡。上線時型錄三段文案是 null（資料本來就齊：20 期 TTM＋Q），頁面
  // 自己 noindex；analysis-ts 同日補了文案（face95d8），sitemap 依即時型錄的 description 過濾，所以頁面自己回到 sitemap
  // （0 → 176 條），這裡不用翻任何旗標——下次頁面先於文案就緒時照這個模式。
  { slug: 'operating-margin', metricCode: 'operatingMargin', timeframe: 'TTM', topic: '營業利益率', titleKeywords: '營業利益率本業獲利占比' },
  // 三率的另外兩支原本是徽章頁（2026-11-26 搬來）。毛利率對照近 8 季中位數（2026-11-15，建材營造選股指南：看單季跳升是不是結案紅利，
  // 數據中台 d56f541）：型錄只有 Q，所以只在切到單季時一起畫，近四季照舊。例：2546 2026Q2 單季 18.49%、中位數 8.73%，下一季 9.54%
  { slug: 'gross-margin', metricCode: 'grossMargin', compareMetricCode: 'grossMarginMedian8q', timeframe: 'TTM', topic: '毛利率', titleKeywords: '毛利率逐季數據與歷年走勢' },
  { slug: 'net-profit-margin', metricCode: 'netProfitMargin', timeframe: 'TTM', topic: '稅後淨利率', titleKeywords: '稅後淨利率逐季數據與歷年走勢' },
  // 市場估值的兩支沒有徽章的。metricCode 很重要：型錄每個比率有兩支，exchangePeRatio／exchangePbRatio 是交易所公布值、只有 EOD、
  // 沒有溯源，metrics-history 回不了東西；這裡的是計算值，有序列與溯源。別因為名字看起來官方就改。
  // 本益比 2026-12-29 起照交易所的算法（使用者 12-28 經管理站台：「跟交易所同一種算法」「河流圖只要一組就可以」）：海悅的個股頁與篩選頁原本差一截。
  // 扣掉特別股股利的那支（peRatio）改名普通股本益比，只當篩選欄位
  { slug: 'pe-ratio', metricCode: 'peRatioExchangeBasis', timeframe: 'TTM', topic: '本益比', titleKeywords: 'PER 本益比與歷年區間', riverKind: 'pe', chartNote: '每股盈餘照公司所在交易所的算法，跟每股盈餘頁上公司申報的數字不同，差在哪裡寫在上面的計算依據。交易所公布的本益比如果還沒換到最新一季的財報，也會跟這裡不同。' },
  // 第一個只有 Q 的指標頁（pbRatio 的 fields 只有 Q）：latest 與單季數字是同一期，StockMetricDetailPage 的 hasTrailingFigure 守這個
  { slug: 'pb-ratio', metricCode: 'pbRatio', timeframe: 'Q', topic: '股價淨值比', titleKeywords: 'PBR 股價淨值比逐季數據', riverKind: 'pb' },
  // 股價營收比原本是徽章頁（2026-11-26 搬來）：河流圖。金融股（2891）讀到 0 期是對的——銀行沒有營業收入，那些頁自己 noindex
  { slug: 'psr', metricCode: 'psr', timeframe: 'TTM', topic: '股價營收比', titleKeywords: 'PSR 股價營收比與歷年區間', riverKind: 'ps' },
  { slug: 'bvps', metricCode: 'bvps', timeframe: 'Q', topic: '每股淨值', titleKeywords: '每股淨值逐季變化與帳面價值', related: ['pb-ratio', 'equity-source', 'equity-growth'] },
  // 安全韌性 2026-09-21：沒有徽章的三支，全部只有 Q。不在這裡的：長債比例（longTermDebtToNetCurrentAssets 當時 2330 8 期、其他
  // 1 期；totalDebtToCapital／equityRatio／debtToFcf 同樣只有 1 期，一列的歷史表是薄頁）→ 回填後加回（見下面那筆）；
  // altmanZScore／ohlsonOScore／zmijewskiScore 等多變數迴歸分數（「複合運算、徽章性質遠勝於指標性質」）；五支銀行比率
  //（約 95% 的公司讀 不適用）。
  // 流動比率、利息保障倍數原本是徽章頁（2026-11-26 搬來）：流動比率是季末存量只有單季，利息保障倍數看近四季
  { slug: 'current-ratio', metricCode: 'currentRatio', timeframe: 'Q', topic: '流動比率', titleKeywords: '流動比率短期償債能力' },
  { slug: 'quick-ratio', metricCode: 'quickRatio', timeframe: 'Q', topic: '速動比率', titleKeywords: '速動比率扣除存貨的償債力' },
  { slug: 'interest-coverage', metricCode: 'interestCoverage', timeframe: 'TTM', topic: '利息保障倍數', titleKeywords: '利息保障倍數與利息負擔' },
  // 堆疊組成（2026-10-09，使用者「負債比率可以拆成流動負債、非流動負債、負債總計就好」）：analysis-ts 1e7c7d0f 新增兩支，分母同為期末
  // 總資產、相加＝debtRatio（排除金融保險後 108Q3～115Q2 不相等 0 筆），金融業 not_applicable_industry。全市場回填中：一期都拆不開時
  // 圖退回單色長條、組成段不顯示，所以先接上不會畫錯。
  { slug: 'debt-ratio', metricCode: 'debtRatio', timeframe: 'Q', topic: '負債比率', titleKeywords: '負債比率總負債占總資產', related: ['debt-composition'] },
  // 有息負債權益比：上線前撤回、同一小時加回（analysis-ts 8f7b4ddd）——formulaLatex 乘了 100 而 unit 寫 倍，把 13.44% 印成
  // 「13.4 倍」（對照 debtRatio 30.94%、equityRatio 69.06% 抓到）；存值一直是百分比，只有單位標錯。slug 與 topic 跟著改名後的指標：
  // 分子只有有息負債，`debt-to-equity` 會承諾傳統的總負債÷權益；舊 slug 沒發布過，沒有網址要保留。
  { slug: 'interest-bearing-debt-to-equity', metricCode: 'deRatio', timeframe: 'Q', topic: '有息負債權益比', titleKeywords: '有息負債權益比槓桿水準' },
  // 長債比例（2026-09-21 analysis-ts 同日回填後加回）：重量 2330／1101／2454 都 10/10；1216 仍 1/10 是對的——食品公司多數季度
  // 沒有長期負債，頁面逐期顯示 尚無資料
  { slug: 'long-term-debt-to-net-current-assets', metricCode: 'longTermDebtToNetCurrentAssets', timeframe: 'Q', topic: '長期負債對淨流動資產比', titleKeywords: '長期負債對淨流動資產比' },
  // 成長動能 2026-09-21（「sidebar 加一個成長動能，放淨值成長、投資支出等等」）：五支都沒徽章。排除 ruleOf40／sue／sgr／
  // priceToResearchRatio／threeMarginsRising（「更忠於財報」），六支 CAGR 因長度不放。capexToRevenue 的型錄分類是營運效率不是
  // 成長動能，是這條「導覽群組＝型錄分類」規則的刻意例外（要求點名了投資支出）。營收成長與淨利成長互指：兩者的差是財報三率回答的。
  // revenue-growth 跟 /monthly-revenue 並存（2026-09-23 問過兩次「還有保留必要嗎」）：revenueGrowthRate.Q 是合併報表數字，
  // 月營收是母公司申報——抽 30 檔 22 檔兩者都有，14 檔不一致（5301 差 26.2pp、1101 每一季都差到 5.3pp），大型電子股剛好一致才
  // 看起來像重複。related 把月營收放第一：同一個問題早兩到四個月的答案。
  { slug: 'revenue-growth', metricCode: 'revenueGrowthRate', timeframe: 'TTM', topic: '營收成長年增率', titleKeywords: '營收成長年增率與逐季變化', related: ['monthly-revenue', 'net-income-growth', 'margins'] },
  { slug: 'net-income-growth', metricCode: 'netIncomeGrowthRate', compareMetricCode: 'epsGrowthRate', timeframe: 'TTM', topic: '淨利成長年增率', titleKeywords: '淨利成長年增率逐季變化', related: ['eps', 'revenue-growth', 'margins'] },
  { slug: 'equity-growth', metricCode: 'equityGrowthRate', compareMetricCode: 'bvpsGrowthRate', timeframe: 'Q', topic: '淨值成長年增率', titleKeywords: '淨值成長年增率逐季變化', related: ['equity-source', 'capex-to-revenue', 'net-income-growth', 'dividend-payout-ratio'] },
  { slug: 'capex-to-revenue', metricCode: 'capexToRevenue', timeframe: 'TTM', topic: '資本支出占營收比', titleKeywords: '資本支出占營收比投資強度' },
  { slug: 'rd-intensity', metricCode: 'rdIntensity', timeframe: 'TTM', topic: '研發費用率', titleKeywords: '研發費用率占營收比重' },
  // 獲利品質 2026-09-21（跟獲利能力分開：一個是賺多少、一個是賺的有沒有現金撐）：沒徽章的三支，深度齊、有溯源。排除 beneish 三支、
  // piotroskiFScore（有自己的頁）、abnormalCapexRatio（模型偏差不是申報比率）。fcfMargin 當時只有 1 期，2026-10-23 回填到 2020Q3／Q4
  // 起（抽 7 家 23～24 季）才開頁（使用者：「要」）；它＝營業現金流利潤率 − 資本支出占營收比（同日抽 10 家 231 季都在 0.01 內），
  // 所以對照畫營業現金流利潤率、接著讀這兩頁。
  // 連續獲利年數 2026-09-22 下架（「資料怪怪的」）：basis=FY 同一年回好幾列而且計數會動（2330 2024=5,5,5,6；1101 2025 年中歸零；
  // 2454 與 2891 序列相同），型錄 metadata 沒錯、是序列不按年；要加回得等數據中台確認一年一列且單調（當時問的是 analysis-ts，已封存）。
  // 應計項目比率原本是徽章頁（2026-11-26 搬來）
  { slug: 'accruals-ratio', metricCode: 'accrualsRatio', timeframe: 'TTM', topic: '應計項目比率', titleKeywords: '應計項目比率與盈餘品質' },
  { slug: 'ocf-to-net-income', metricCode: 'ocfToNetIncome', timeframe: 'TTM', topic: '營業現金流對淨利比', titleKeywords: '營業現金流對淨利比' },
  { slug: 'fcf-conversion-rate', metricCode: 'fcfConversionRate', timeframe: 'TTM', topic: '自由現金流轉換率', titleKeywords: 'FCF 轉換率現金含金量' },
  { slug: 'ocf-margin', metricCode: 'ocfMargin', timeframe: 'TTM', topic: '營業現金流利潤率', titleKeywords: 'OCF 利潤率營收轉現金比率' },
  { slug: 'fcf-margin', metricCode: 'fcfMargin', compareMetricCode: 'ocfMargin', timeframe: 'TTM', topic: '自由現金流利潤率', titleKeywords: 'FCF 利潤率自由現金流占營收比', related: ['ocf-margin', 'capex-to-revenue'] },

  // ── 個股輪廓的組成指標（2026-12-22，使用者：「組成指標頁照建議做」，設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #factor-pages）──
  // 有季度歷史的 7 支，加上「企業價值對營業現金流比在最高 1/5 連續 6 個月」看的那個數字。只寫數字與期間，百分位只在個股輪廓頁；
  // 頁尾連回個股輪廓（照這家公司自己的明細，useProfileAxisLink）。月營收算的兩支是月營收年增率頁的兩段、距 52 週高點是交易裡的一頁（factor-history.ts，
  // 不在這張表）；0／1 條件不做頁，連到它看的數字頁（METRIC_PAGE_ALIASES）。
  // 近 1 年、近 8 季是型錄的名稱後綴（期別是 Q，數字不是單季），模板讀後綴寫期間。型錄沒有說明的不開頁（b90dce33）
  { slug: 'ocf-per-share-growth', metricCode: 'ocfPerShareGrowthRate', timeframe: 'TTM', topic: '每股營業現金流成長年增率', titleKeywords: '每股營業現金流成長年增率', related: ['ocf-to-net-income'] },
  { slug: 'cash-reinvestment-ratio', metricCode: 'cashReinvestmentRatio', timeframe: 'TTM', topic: '現金再投資比率', titleKeywords: '現金再投資比率逐季數據', related: ['dividend-coverage-ratio', 'capex-to-revenue'] },
  { slug: 'sue', metricCode: 'sue', timeframe: 'Q', topic: '標準化未預期盈餘', titleKeywords: 'SUE 標準化未預期盈餘', related: ['net-income-growth', 'eps'] },
  { slug: 'operating-margin-volatility', metricCode: 'operatingMarginVolatility8q', timeframe: 'Q', topic: '營業利益率波動', titleKeywords: '營業利益率波動逐季數據', related: ['operating-margin'] },
  { slug: 'composite-share-issuance', metricCode: 'compositeShareIssuance1y', timeframe: 'Q', topic: '綜合股份發行', titleKeywords: '綜合股份發行逐季數據', related: ['shareholder-yield', 'share-count-growth'] },
  { slug: 'price-to-research', metricCode: 'priceToResearchRatio', timeframe: 'TTM', topic: '市值研發支出比', titleKeywords: '市值研發支出比逐季數據', related: ['rd-intensity'] },
  { slug: 'ev-to-sales', metricCode: 'evToSales', timeframe: 'TTM', topic: '企業價值營收比', titleKeywords: 'EV/Sales 企業價值營收比', related: ['psr', 'ev-to-ocf'] },
  { slug: 'ev-to-ocf', metricCode: 'evToOcf', timeframe: 'TTM', topic: '企業價值對營業現金流比', titleKeywords: '企業價值對營業現金流比', related: ['ev-to-sales', 'ocf-margin'] },

  // ── 損益表那一條鏈（2026-09-25）── 由下而上做的分組：量哪些申報值相加會閉合，長出來的就是損益表本身——營收 −營業成本 = 毛利
  // −營業費用 = 營業利益 ＋業外 = 稅前 −稅 −少數股權 = EPS；全是恆等式不是相關性（/dividend-source 在投信投顧法下說得出口的同一個理由）。
  // 營業費用＝推銷＋管理＋研發＋預期信用減損；業外＝利息收入＋其他收入＋其他利益損失＋權益法 −財務成本（財務成本以正數申報，該減）。
  // 閉合率 2026-09-25 實測 94.8%（母體 1883）／95.1%（1865）——同日稍早是 96.3%，差別是金融股進了母體，不是資料變壞。閉合 ≠ 可畫：
  // 預期信用減損 22.5% 為負、權益法 35.4%、其他利益損失 24.4% 為負，部分-整體的長條畫不出負塊。覆蓋率刻意不寫（回填中會變）。
  // 砍掉兩支：每股少數股東損益 49.5% 的公司值為 0、每股預期信用減損 30.2% 為 0——noindex 擋「沒有值」擋不了「值是 0」。
  { slug: 'revenue-per-share', metricCode: 'revenuePerShare', timeframe: 'TTM', topic: '每股營收', titleKeywords: '每股營收逐季數據', related: ['revenue-growth', 'gross-profit', 'psr'] },
  // 每股淨收益與淨收益組成（2026-11-20，使用者問 2881「那他有甚麼組成？」之後的「12都做」）：銀行與金控的損益表沒有營業收入，營收的位置是
  // 淨收益＝利息淨收益＋利息以外淨收益。數據中台 bankNetRevenuePerShare，兩個成分同日擴到金控；每股各自四捨五入，相加最多差 0.01，在
  // COMPOSITION_TOLERANCE 內。其他產業是 not_applicable_industry：頁面說只有銀行與金控有、noindex（StockMetricCompositionPage）
  { slug: 'net-revenue', metricCode: 'bankNetRevenuePerShare', timeframe: 'TTM', topic: '每股淨收益', titleKeywords: '每股淨收益利息淨收益與利息以外淨收益', partMetricCodes: ['bankNetInterestIncomePerShare', 'bankNetNonInterestIncomePerShare'], related: ['net-revenue-composition', 'margins', 'eps'] },
  // 銀行與金控的三個比率（2026-11-22，使用者：「已經在收，接上就有的請設計」→「按照建議執行」，設計 https://claude.ai/artifact/BffXAybhLkibJSNAcRTDkz）。
  // 型錄 2026-09-21 起就有，當時「約 95% 的代號不適用」沒開頁；金融股頁面做齊之後補上。資本適足率銀行只在半年報、年報揭露（undisclosedQuarter）；
  // 金控的銀行資本適足率是不適用，這一頁改畫金控集團資本適足率（holdingMetricCode，數據中台 d698fa6，同樣只有 Q2、Q4）
  // 頁名用型錄的名字（銀行…，2026-11-27）：詞彙表「指標名稱」那一列，頁面就是那支指標時一律用 name。11-22 開頁時手寫了沒有「銀行」的短名，
  // 跟篩選欄位上同一支的名字對不起來，check-metric-copy-drift.mjs 一直標它。資本適足率頁例外，頁名留「資本適足率」：同一頁在銀行畫銀行
  // 資本適足率、在金控畫金控集團資本適足率（holdingMetricCode），頁名寫「銀行…」時金控那一頁的標題跟內文講的不是同一支（同日改了又改回來）；
  // 內文的句子照舊講畫出來的那一支
  { slug: 'capital-adequacy', metricCode: 'bankCarRatio', holdingMetricCode: 'groupCapitalAdequacyRatio', timeframe: 'Q', topic: '資本適足率', titleKeywords: '銀行資本適足率', bankOnly: '只有銀行與金控申報資本適足率', related: ['npl-ratio', 'npl-coverage', 'net-revenue'] },
  { slug: 'npl-ratio', metricCode: 'bankNplRatio', timeframe: 'Q', topic: '銀行逾期放款比率', titleKeywords: '銀行逾期放款比率與放款品質', bankOnly: '只有銀行與旗下有銀行的金控有這個數字', related: ['npl-coverage', 'capital-adequacy', 'net-revenue'] },
  { slug: 'npl-coverage', metricCode: 'bankNplCoverageRatio', timeframe: 'Q', topic: '銀行備抵呆帳覆蓋率', titleKeywords: '銀行備抵呆帳覆蓋率', bankOnly: '只有銀行與旗下有銀行的金控有這個數字', related: ['npl-ratio', 'capital-adequacy', 'net-revenue'] },
  { slug: 'cost-of-goods-sold', metricCode: 'operatingCostsPerShare', timeframe: 'TTM', topic: '每股營業成本', titleKeywords: '每股營業成本與毛利的關係', compositionNote: '損益表只申報一個營業成本總額，材料、人工、製造費用的明細不在申報用的科目表裡，所以看不出營業成本的組成。一般產業與保險業連「員工福利費用」「折舊攤銷」兩個欄位都沒有，折舊與攤銷只有全公司一個總數，沒有拆成營業成本與營業費用各多少。想知道成本占營收多少，看毛利率；想知道這家公司的資產有多重，看每股折舊攤銷，但那是全公司的折舊加攤銷，含非營業的部分，不是營業成本裡的一項。', related: ['revenue-per-share', 'gross-profit', 'gross-margin'] },
  { slug: 'gross-profit', metricCode: 'grossProfitPerShare', timeframe: 'TTM', topic: '每股毛利', titleKeywords: '每股毛利逐季數據', related: ['gross-margin', 'cost-of-goods-sold', 'operating-income'] },
  { slug: 'operating-expense', metricCode: 'operatingExpensePerShare', timeframe: 'TTM', partsNote: '預期信用減損是正數時是損失，負數時是迴轉利益（例如收回先前提列的呆帳），會讓營業費用變少。', topic: '每股營業費用', titleKeywords: '每股營業費用與推銷管理研發', partMetricCodes: ['sellingExpensePerShare', 'administrativeExpensePerShare', 'researchAndDevelopmentExpensePerShare', 'impairmentLossGainIfrs9PerShare', 'bankEmployeeBenefitsExpensePerShare', 'bankDepreciationAmortisationExpensePerShare', 'bankGeneralAdministrativeExpensePerShare'], partsOnPage: true, related: ['selling-expense', 'administrative-expense', 'rd-expense'] },
  { slug: 'selling-expense', metricCode: 'sellingExpensePerShare', timeframe: 'TTM', topic: '每股推銷費用', titleKeywords: '每股推銷費用逐季數據', related: ['operating-expense', 'administrative-expense'] },
  { slug: 'administrative-expense', metricCode: 'administrativeExpensePerShare', timeframe: 'TTM', topic: '每股管理費用', titleKeywords: '每股管理費用逐季數據', related: ['operating-expense', 'selling-expense'] },
  // rd-intensity 是比率、這一支是它的每股金額，所以是不同的 slug 不是同主題的第二頁
  { slug: 'rd-expense', metricCode: 'researchAndDevelopmentExpensePerShare', timeframe: 'TTM', topic: '每股研發費用', titleKeywords: '每股研發費用逐季數據', related: ['rd-intensity', 'operating-expense'] },
  { slug: 'operating-income', metricCode: 'operatingIncomePerShare', timeframe: 'TTM', topic: '每股營業利益', titleKeywords: '每股營業利益逐季數據', related: ['operating-margin', 'gross-profit', 'pretax-income'] },
  // 組成（2026-11-22，數據中台 B 批第 2 項；使用者「按照建議執行」：匯兌與金融資產評價損益分開畫）：其他收入拆成股利、租金與其餘，其他利益及損失拆成
  // 處分投資、處分不動產、匯兌、金融資產評價與其餘；12 項加起來等於每股業外損益（財務成本變號）。小項併進同組的其餘
  { slug: 'non-operating-income', metricCode: 'nonOperatingIncomeExpensesPerShare', compareMetricCode: 'operatingIncomePerShare', timeframe: 'TTM', topic: '每股業外損益', titleKeywords: '每股業外損益的五個組成', related: ['non-operating-composition', 'non-operating-income-ratio', 'interest-income', 'finance-cost'],
    partMetricCodes: ['interestRevenuePerShare', 'dividendIncomePerShare', 'rentalIncomePerShare', 'otherIncomeRemainderPerShare', 'disposalOfInvestmentsGainsPerShare', 'disposalOfPpeGainsPerShare', 'foreignExchangeGainsPerShare', 'fvtplGainsPerShare', 'otherGainsLossesRemainderPerShare', 'shareOfProfitLossOfAssociatesPerShare', 'financeCostPerShare', 'nonOperatingRemainderPerShare'],
    negatedPartMetricCodes: ['financeCostPerShare'],
    partOthers: { dividendIncomePerShare: 'otherIncomeRemainderPerShare', rentalIncomePerShare: 'otherIncomeRemainderPerShare', disposalOfInvestmentsGainsPerShare: 'otherGainsLossesRemainderPerShare', disposalOfPpeGainsPerShare: 'otherGainsLossesRemainderPerShare', foreignExchangeGainsPerShare: 'otherGainsLossesRemainderPerShare', fvtplGainsPerShare: 'otherGainsLossesRemainderPerShare' },
    partTotals: { otherIncomeRemainderPerShare: 'otherRevenuePerShare', otherGainsLossesRemainderPerShare: 'otherGainsLossesPerShare' },
    partsNote: '財務成本是支出，組成裡畫成負的；業外損益差額是業外合計裡上面各項以外的部分，多數公司是 0。' },
  // 業外損益占稅前淨利比（2026-09-30 直接問「沒有呈現業外損益占稅前淨利比？」）：上一支是金額，這一支才回答「獲利多依賴非本業」。
  // 分母用稅前淨利不用營業利益是量出來的（抽 68 檔單季：業外÷營業利益最大 2787%、業外÷稅前淨利最大 97%，天然有界）。
  // 上游原本只有 Q，之後補 TTM（一次性項目要連續看好幾季，近四季正好平滑）；三段文案上游都齊（analysis-ts 22c20761），不另寫。
  { slug: 'non-operating-income-ratio', metricCode: 'nonOperatingIncomeRatio', timeframe: 'TTM', topic: '業外損益占稅前淨利比', titleKeywords: '業外損益占稅前淨利比與本業依賴', related: ['non-operating-income', 'operating-income', 'pretax-income'] },
  { slug: 'interest-income', metricCode: 'interestRevenuePerShare', timeframe: 'TTM', topic: '每股利息收入', titleKeywords: '每股利息收入逐季數據', related: ['cash-per-share', 'non-operating-income', 'finance-cost'] },
  { slug: 'finance-cost', metricCode: 'financeCostPerShare', timeframe: 'TTM', topic: '每股財務成本', titleKeywords: '每股財務成本與利息負擔', related: ['non-operating-income', 'interest-coverage', 'interest-bearing-debt-to-equity'] },
  { slug: 'other-income', metricCode: 'otherRevenuePerShare', timeframe: 'TTM', topic: '每股其他收入', titleKeywords: '每股其他收入逐季數據', related: ['non-operating-income', 'other-gains-losses'] },
  { slug: 'other-gains-losses', metricCode: 'otherGainsLossesPerShare', timeframe: 'TTM', topic: '每股其他利益及損失', titleKeywords: '每股其他利益及損失逐季數據', related: ['non-operating-income', 'other-income'] },
  { slug: 'equity-method-income', metricCode: 'shareOfProfitLossOfAssociatesPerShare', timeframe: 'TTM', topic: '每股權益法投資損益', titleKeywords: '每股權益法投資損益逐季數據', related: ['non-operating-income', 'roe'] },
  { slug: 'pretax-income', metricCode: 'pretaxIncomePerShare', timeframe: 'TTM', topic: '每股稅前淨利', titleKeywords: '每股稅前淨利逐季數據', related: ['operating-income', 'income-tax-expense', 'eps'] },
  { slug: 'income-tax-expense', metricCode: 'incomeTaxExpensePerShare', timeframe: 'TTM', topic: '每股所得稅費用', titleKeywords: '每股所得稅費用與所得稅利益', related: ['pretax-income', 'eps'] },

  // ── 營運周轉（2026-09-26）── 「庫存應該放在哪裡」引出來的一組：營業成本＝期初存貨＋本期進貨−期末存貨，存貨是損益表第二刀上唯一的
  // 閥門；應收掛第一刀（營收認列了、錢收到沒），應付是反向。六支全是 TTM。深度：2330 24 期回到 2020Q3，其餘典型 19 期、開頭四季
  // insufficient_history——只有第一期是移動平均暖機，另外三期是近四季窗口壓到 2020Q4 全市場缺單季損益表，mops 補完就有值
  //（2026-09-26 更正）。24 < 40 期所以「近 10 年」視窗一律停用。恆等鏈（2330 TTM，閉合到分）：存貨 72.56＋收現 26.49＝營運週期 99.05，
  // −付現 21.03＝現金轉換循環 78.02。文案全來自 GET /metrics（analysis-ts 1b7bcc8e），topic 跟它的 name（DSO→應收帳款收現天數）。
  // 其餘 10 支週轉率沒有 description，沒有文案就不開頁。
  { slug: 'inventory-days', metricCode: 'inventoryDays', timeframe: 'TTM', topic: '存貨週轉天數', titleKeywords: '存貨週轉天數與庫存去化速度', related: ['cash-cycle', 'cost-of-goods-sold', 'inventory-to-revenue', 'operating-cycle'] },
  { slug: 'inventory-to-revenue', metricCode: 'inventoryToRevenueRatio', timeframe: 'TTM', topic: '存貨占營收比', titleKeywords: '存貨占營收比與庫存水位', related: ['inventory-days', 'cost-of-goods-sold'] },
  { slug: 'receivables-days', metricCode: 'receivablesDays', timeframe: 'TTM', topic: '應收帳款收現天數', titleKeywords: '應收帳款收現天數 DSO 與收款速度', related: ['cash-cycle', 'revenue-per-share', 'operating-cycle', 'accruals-ratio'] },
  { slug: 'payables-days', metricCode: 'payablesDays', timeframe: 'TTM', topic: '應付帳款付現天數', titleKeywords: '應付帳款付現天數 DPO 與付款節奏', related: ['cash-cycle', 'cost-of-goods-sold', 'cash-conversion-cycle'] },
  { slug: 'operating-cycle', metricCode: 'operatingCycle', timeframe: 'TTM', topic: '營運週期', titleKeywords: '營運週期從進貨到收款的天數', related: ['cash-cycle', 'inventory-days', 'receivables-days', 'cash-conversion-cycle'] },
  // 每股現金及約當現金（2026-09-30，從「是什麼產生每股利息收入？」來的，analysis-ts 6fba7cc5 補上）。不設成 interest-income 的
  // compareMetricCode：2330 每股現金 120.86 元對利息收入 1.16 元差 100 倍，共用線性軸會貼在零軸上；兩頁互為 related。
  // Q：現金是季末存量，近四季加總沒意義（同 bvps），上游也只給 Q。文案上游三段齊全，不另寫。
  { slug: 'cash-per-share', metricCode: 'cashPerShare', timeframe: 'Q', topic: '每股現金及約當現金', titleKeywords: '每股現金及約當現金逐季變化', related: ['interest-income', 'cash-conversion-cycle', 'ocf-to-net-income'] },
  // 合約負債占股本比（2026-11-15，使用者的建材營造選股指南，數據中台 d56f541）：客戶先付、還沒認列成營收的預收款有幾個股本大，看建商與
  // 工程公司未來一兩年的營收能見度。面額不是 10 元的公司股本以每股 10 元換算，型錄的限制段寫了。跟營運周轉放一起：誰先墊錢的同一個問題
  { slug: 'contract-liabilities-to-share-capital', metricCode: 'contractLiabilitiesToShareCapital', timeframe: 'Q', topic: '合約負債占股本比', titleKeywords: '合約負債占股本比預收款與營收能見度', zeroText: '資產負債表上沒有單獨列出合約負債', related: ['contract-liabilities-to-assets', 'contract-assets-to-assets', 'monthly-revenue'] },
  // 合約資產與合約負債占總資產比（2026-11-15，同一份指南，數據中台的 contractAssetsToAssets 與早就有的 contractLiabilitiesToAssets）：
  // 兩頁互相當 compareMetricCode，型錄的定義自己就說兩個放在一起看才分得出是業主先付錢、還是公司先墊錢。同單位、都只有單季，畫在同一條軸上
  { slug: 'contract-assets-to-assets', metricCode: 'contractAssetsToAssets', compareMetricCode: 'contractLiabilitiesToAssets', timeframe: 'Q', topic: '合約資產占總資產比', titleKeywords: '合約資產占總資產比未請款工程款', zeroText: '資產負債表上沒有單獨列出合約資產', related: ['contract-liabilities-to-assets', 'current-asset-composition', 'receivables-days'] },
  { slug: 'contract-liabilities-to-assets', metricCode: 'contractLiabilitiesToAssets', compareMetricCode: 'contractAssetsToAssets', timeframe: 'Q', topic: '合約負債占總資產比', titleKeywords: '合約負債占總資產比預收款項', zeroText: '資產負債表上沒有單獨列出合約負債', related: ['contract-assets-to-assets', 'contract-liabilities-to-share-capital', 'debt-composition'] },
  { slug: 'cash-conversion-cycle', metricCode: 'cashConversionCycle', timeframe: 'TTM', topic: '現金轉換循環', titleKeywords: '現金轉換循環與資金被綁住的天數', related: ['cash-cycle', 'operating-cycle', 'payables-days', 'ocf-to-net-income'] }
]

export function findMetricPage(slug: string): MetricPageDefinition | null {
  return METRIC_PAGES.find(page => page.slug === slug) ?? null
}

// 照型錄自動開的指標頁（2026-12-22，使用者：「甚至如果不知道溯源去哪裡，新開發頁面都要把溯源機制做給用戶」）：型錄 318 支裡 248 支有計算依據，
// 登記表的頁只放得下 68 支。沒有登記、但有計算依據也有歷史的，用同一個版型（是多少＋圖 → 歷年表 → 怎麼算出來的 → 定義），網址是指標代碼
// 換成連字號；型錄多一支就多一頁。指標總覽列在每一類最後的「其他指標」（moreMetricGroups）；也從篩選結果的格子、指標總覽的搜尋、相關頁的頁尾進來。
// 要排進目錄正文、要能釘的，照舊寫進登記表。伺服器（metric.get.ts）與畫面用同一支判斷
export interface CatalogMetricSupport { key: string, timeframes: string[], provenance: boolean }
const HISTORY_TIMEFRAME = /^(TTM|Q|FY|\d+Y_FY)$/
export const autoMetricSlug = (metricCode: string) => metricCode.replace(/([a-z\d])([A-Z])/g, '$1-$2').toLowerCase()
export function autoMetricTimeframe({ key, timeframes, provenance }: CatalogMetricSupport): MetricPageTimeframe | null {
  // 網址已經是登記表的頁的也不開（2026-12-29：peRatio 換算出來就是 /pe-ratio，那一頁改畫交易所算法的那支）
  if (!provenance || METRIC_PAGES.some(page => page.metricCode === key || page.holdingMetricCode === key || page.slug === autoMetricSlug(key))) return null
  return (['TTM', 'Q', 'FY'].find(timeframe => timeframes.includes(timeframe)) ?? timeframes.find(timeframe => HISTORY_TIMEFRAME.test(timeframe)) ?? null) as MetricPageTimeframe | null
}
// period：網址的 ?period=。從篩選結果「5 年」那一欄點進來，是多少、圖與計算依據都要是 5 年的；不認得的、沒有歷史的照預設
export function findAutoMetric(slug: string, metrics: CatalogMetricSupport[], period?: unknown): { metricCode: string, timeframe: MetricPageTimeframe } | null {
  const metric = metrics.find(item => autoMetricSlug(item.key) === slug)
  const timeframe = metric && autoMetricTimeframe(metric)
  if (!timeframe) return null
  const picked = metric.timeframes.find(item => item === period && HISTORY_TIMEFRAME.test(item))
  return { metricCode: metric.key, timeframe: (picked ?? timeframe) as MetricPageTimeframe }
}
export function autoMetricPath(symbol: string, metric: CatalogMetricSupport, period: string): string | null {
  const timeframe = autoMetricTimeframe(metric)
  return timeframe && `/stock/${symbol}/${autoMetricSlug(metric.key)}${period !== timeframe && HISTORY_TIMEFRAME.test(period) ? `?period=${period}` : ''}`
}

// 指標總覽每一類最後那一列「其他指標」（2026-12-25，使用者選乙；設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #more-metrics）：照型錄自動開的頁，
// 型錄的分類對到指標總覽的六類。格子連到別頁的不列（那一頁有同一個數字）。項目多的分類再照型錄的小標分組
const MORE_SECTIONS: Record<string, string> = { valuation: 'price', dividend: 'price', profitability: 'profit', growth: 'profit', quality: 'cash', efficiency: 'cash', resilience: 'balance' }
const MORE_GROUP_MAX = 20
export interface MoreMetric { slug: string, name: string, field: string, section: string, group: string }
export interface MoreCatalogCategory { key: string, name: string, metrics: { key: string, name: string, nameSuffix?: string | null, hasProvenance?: boolean, section?: { displayName: string } | null, fields: { period: string }[] }[] }
export const moreMetricsOf = (categories: MoreCatalogCategory[]): MoreMetric[] => categories.flatMap((category) => {
  const metrics = category.metrics.flatMap((metric) => {
    const slug = autoMetricSlug(metric.key)
    const timeframe = autoMetricTimeframe({ key: metric.key, timeframes: metric.fields.map(field => field.period), provenance: metric.hasProvenance !== false })
    return timeframe && (METRIC_PAGE_ALIASES[metric.key] ?? slug) === slug ? [{ slug, name: [metric.nameSuffix, metric.name].filter(Boolean).join(' '), field: `${metric.key}.${timeframe}`, group: metric.section?.displayName }] : []
  })
  return metrics.map(({ group, ...metric }) => ({ ...metric, section: MORE_SECTIONS[category.key] ?? 'company', group: metrics.length > MORE_GROUP_MAX && group ? group : category.name }))
})
// 這家公司有的才列：不適用、財報格式沒有、從來沒算過（值與原因都是空的：一般公司的銀行科目、製造業的非製造業版 Z 分數）的不列；只是這一期算不出來的照列
export function moreMetricGroups(metrics: MoreMetric[], values: Record<string, { value: unknown, nullReason?: string | null } | null | undefined>): MoreMetricGroup[] {
  const has = ({ field }: MoreMetric) => { const cell = values[field]; return cell?.value != null || !!cell?.nullReason && cell.nullReason !== 'not_applicable_industry' && cell.nullReason !== 'not_in_filing_format' }
  return [...Map.groupBy(metrics.filter(has), metric => `${metric.section}|${metric.group}`).values()].map(links => ({ section: links[0]!.section, label: links[0]!.group, links: links.map(({ slug, name }) => ({ slug, name })) }))
}
export interface MoreMetricGroup { section: string, label: string, links: { slug: string, name: string }[] }

// 指標速覽畫哪張圖。river／metric 由指標頁的欄位推出來；其餘是有自己路由檔的頁，各自在 RELATIONSHIP_PAGES 宣告
export type TechnicalIndicator = 'kd' | 'rsi' | 'macd' | 'mfi' | 'obv'
export type QuickViewChart =
  | { kind: 'river'; river: 'pe' | 'pb' | 'ps' }
  | { kind: 'metric'; metricCode: string; holdingMetricCode?: string; bankOnly?: string; topic: string; timeframe: MetricPageTimeframe; partCodes?: string[]; negatedPartCodes?: string[]; partOthers?: Record<string, string>; partTotals?: Record<string, string>; compareMetricCode?: string; rightMetricCode?: string; rightMetricBar?: boolean; line?: boolean }
  | { kind: 'balance'; part: 'current' | 'noncurrent' | 'debt' | 'bankAssets' | 'equity' | 'intangible' }
  | { kind: 'dividend' | 'monthly-revenue' | 'monthly-revenue-growth' | 'dupont' | 'book-value-flow' | 'margins' | 'solvency' | 'cash-cycle' | 'cash-flow' | 'profile' | 'holders' | 'news' | 'announcements' | 'six-dimensions' | 'cyclicality' | 'ulcer-index' | 'cash-dividend' | 'audit-and-funds' | 'volume' | 'moving-averages' | 'housing' }
  | { kind: 'technical'; indicator: TechnicalIndicator }

// 組成頁的圖＝母項的互動卡片加上成分，StockMetricCompositionPage 畫的就是這張
function compositionChart(parentSlug: string): QuickViewChart {
  const parent = findMetricPage(parentSlug)!
  return { kind: 'metric', metricCode: parent.metricCode, topic: parent.valueTopic ?? parent.topic, timeframe: parent.timeframe, partCodes: parent.partMetricCodes, negatedPartCodes: parent.negatedPartMetricCodes, partOthers: parent.partOthers, partTotals: parent.partTotals }
}

// 有自己路由檔、沒有登記表的頁。topic：related 的目的地標籤由擁有那一頁的登記表給，呼叫端不寫字——改名不會在別人的頁上留下舊標籤
// （它們正因為不是單一指標才最常被當成 related 目的地）。chart：指標速覽畫哪張圖，沒寫的是純表格頁，不能釘。
const RELATIONSHIP_PAGES: Record<string, { topic: string; chart?: QuickViewChart }> = {
  // 基本資料（2026-11-08，使用者：「這個卡片要跟指標一樣 可以自選」）：不是圖，是一張表格卡片，但跟指標一樣能釘
  profile: { topic: '基本資料', chart: { kind: 'profile' } },
  // 查核與資金（2026-12-22）：卡片是那一頁的第一張圖（現金與有息負債），標題後面接最近一期的會計師意見；能釘，不在預設裡
  'audit-and-funds': { topic: '查核與資金', chart: { kind: 'audit-and-funds' } },
  // 六面向（2026-11-27，使用者：「指標速覽 會是雷達圖」「雷達圖放進預設」）：卡片就是那一頁的雷達圖（StockSixDimensionsRadar）
  'six-dimensions': { topic: '個股輪廓', chart: { kind: 'six-dimensions' } },
  // 景氣循環度（2026-11-28）：位置條、四項特徵的百分位、年度營業利益率與趨勢線（StockCyclicalityCard）；能釘，不在預設裡
  cyclicality: { topic: '景氣循環度', chart: { kind: 'cyclicality' } },
  // 潰瘍指數（2026-12-05，使用者選「可以釘選、不放預設」）：近 1 年的回落曲線，標題後面接潰瘍指數（pages/stock/[code]/index.vue）
  'ulcer-index': { topic: '潰瘍指數', chart: { kind: 'ulcer-index' } },
  // 距 52 週高點（2026-12-22，#factor-pages 甲）：不能釘（沒有速覽卡片，設計沒有要）
  '52-week-high': { topic: '距 52 週高點' },
  // 技術面的卡片（2026-12-25，使用者：「加入指標有技術指標了沒」）：能釘，不在預設裡。技術指標那一頁有五張圖，一支一張卡片，各連到那一頁自己的一段
  // （stock-page-nav 那五個節點的 slug），所以頁本身不能釘
  'volume': { topic: '成交量', chart: { kind: 'volume' } },
  'moving-averages': { topic: '均線', chart: { kind: 'moving-averages' } },
  'technical-indicators': { topic: '技術指標' },
  'kd': { topic: 'KD', chart: { kind: 'technical', indicator: 'kd' } },
  'rsi': { topic: 'RSI', chart: { kind: 'technical', indicator: 'rsi' } },
  'macd': { topic: 'MACD', chart: { kind: 'technical', indicator: 'macd' } },
  'mfi': { topic: 'MFI', chart: { kind: 'technical', indicator: 'mfi' } },
  'obv': { topic: 'OBV', chart: { kind: 'technical', indicator: 'obv' } },
  // 持有人結構（2026-11-12）：集保股權分散的堆疊柱，跟那一頁同一張圖
  holders: { topic: '持有人結構', chart: { kind: 'holders' } },
  // 近期新聞（2026-11-16，使用者選「先不放預設，只做成可以釘」）：不是圖，是最新 5 則標題的卡片（StockNewsCard），跟基本資料一樣能釘
  news: { topic: '近期新聞', chart: { kind: 'news' } },
  // 重大訊息（2026-11-30，使用者：「重大訊息 也可以讓他釘選在速覽 用scroll控制高度就好」）：那一頁的清單，在卡片裡捲（StockAnnouncementsCard）；能釘，不在預設
  announcements: { topic: '重大訊息', chart: { kind: 'announcements' } },
  dividend: { topic: '配股配息', chart: { kind: 'dividend' } },
  // 現金股利（2026-12-21，使用者選甲一）：七個數字的清單卡片（cash-dividend-card.ts），沒有自己的頁，標題連到配股配息（stock-page-nav 那個節點的 slug）。
  // 不要列進別頁的 related：related 連到 /stock/{code}/{slug}，這一支沒有那個網址
  'cash-dividend': { topic: '現金股利', chart: { kind: 'cash-dividend' } },
  // 全國房市（2026-12-28，使用者選甲）：建材營造公司才有（stock-page-nav 那個節點的 sector），沒有自己的頁，標題連到安盈總經的房市頁
  'housing-market': { topic: '全國房市', chart: { kind: 'housing' } },
  margins: { topic: '財報三率', chart: { kind: 'margins' } },
  solvency: { topic: '償債能力比率', chart: { kind: 'solvency' } },
  dupont: { topic: '杜邦分析', chart: { kind: 'dupont' } },
  'monthly-revenue': { topic: '月營收', chart: { kind: 'monthly-revenue' } },
  // 2026-10-23 從月營收拆出來：同一支端點，圖是年增率（StockMonthlyRevenueChart measure yoy）
  'monthly-revenue-growth': { topic: '月營收年增率', chart: { kind: 'monthly-revenue-growth' } },
  'dividend-fill': { topic: '填權填息' },
  'cash-cycle': { topic: '現金循環的組成', chart: { kind: 'cash-cycle' } },
  'equity-source': { topic: '淨值從哪來', chart: { kind: 'book-value-flow' } },
  'equity-composition': { topic: '淨值組成', chart: { kind: 'balance', part: 'equity' } },
  // 現金流量的組成（2026-10-17）：同一套組成頁，資料是現金流量表（cash-flow-composition）
  'cash-flow-composition': { topic: '現金流量的組成', chart: { kind: 'cash-flow' } },
  // 指標的組成頁（2026-10-14 從指標頁拆出，StockMetricCompositionPage）
  // 營業費用組成、股東回饋組成 2026-12-08 併進每股營業費用、股東總回饋率（partsOnPage），網址 301 過去
  'non-operating-composition': { topic: '業外損益組成', chart: compositionChart('non-operating-income') },
  // 銀行與金控（2026-11-20）
  'net-revenue-composition': { topic: '淨收益組成', chart: compositionChart('net-revenue') },
  // 資產與負債組成三頁（2026-10-12）：原本是指標頁模板（百分比），同日改成金額的自訂頁（StockBalanceCompositionPage），所以從 METRIC_PAGES 搬到這裡
  'debt-composition': { topic: '負債組成', chart: { kind: 'balance', part: 'debt' } },
  'current-asset-composition': { topic: '流動資產組成', chart: { kind: 'balance', part: 'current' } },
  'non-current-asset-composition': { topic: '非流動資產組成', chart: { kind: 'balance', part: 'noncurrent' } },
  // 銀行與金控（2026-11-21）
  'asset-composition': { topic: '資產組成', chart: { kind: 'balance', part: 'bankAssets' } },
  // 無形資產（2026-10-23）：同一套頁面與圖，只有合計一組柱子
  'intangible-assets': { topic: '無形資產', chart: { kind: 'balance', part: 'intangible' } }
  // 三大報表四頁（financial-statements…）不在這裡：只有表格，也不是 related 的目的地
}

export function resolveRelatedPages(slugs: string[] | undefined): { slug: string; topic: string }[] {
  return (slugs ?? [])
    .map(slug => {
      const relationship = RELATIONSHIP_PAGES[slug]
      if (relationship) return { slug, topic: relationship.topic }
      const page = findMetricPage(slug)
      return page ? { slug, topic: page.topic } : null
    })
    .filter((entry): entry is { slug: string; topic: string } => entry !== null)
}

// 指標速覽的圖與「能不能釘」讀同一份（2026-10-16「指標速覽沒有顯示所有的指標圖，為什麼？這邊不是統一模板了嗎」）：統一模板管的是
// 骨架與圖卡，每一頁畫哪張圖原本是速覽自己手接——它只認得指標頁、徽章頁與手接的五頁，另外 8 頁有圖卻不能釘。現在 slug → 圖只在這裡，
// 指標速覽（pages/stock/[code]/index.vue）照它畫、hasPinnableChart 照它放行；新頁宣告既有的 kind 就自動能釘也畫得出來。新增一種 kind 要接資料與畫法：
// 那一頁的 PAGE_DATA 以 kind 為鍵，漏接 typecheck 會報。
// 能釘＝畫得出圖（2026-10-07「加入指標的這些內容，每個都有圖表嗎? 沒有的請移出」）。放在這裡而不是 useStockPinnedMetrics：那一支在
// app.vue 的初始化路徑上。
export function quickViewChartOf(slug: string): QuickViewChart | null {
  const relationship = RELATIONSHIP_PAGES[slug]
  if (relationship) return relationship.chart ?? null
  const page = findMetricPage(slug)
  // 組成畫在指標頁上的（partsOnPage）：卡片跟那一頁的第一張圖一樣是疊起來的長條
  const parts = page?.partsOnPage ? { partCodes: page.partMetricCodes, negatedPartCodes: page.negatedPartMetricCodes, partOthers: page.partOthers } : {}
  if (page) return page.riverKind ? { kind: 'river', river: page.riverKind } : { kind: 'metric', metricCode: page.metricCode, holdingMetricCode: page.holdingMetricCode, bankOnly: page.bankOnly, topic: page.topic, timeframe: page.timeframe, compareMetricCode: page.compareMetricCode, rightMetricCode: page.rightMetricCode, rightMetricBar: page.rightMetricBar, line: page.line, ...parts }
  return null
}

export function hasPinnableChart(slug: string): boolean {
  return quickViewChartOf(slug) !== null
}

// 篩選結果表的一格連到那家公司這支指標的頁（2026-10-30，使用者「點選篩選結果eps，就導向該公司的eps頁面」）：專頁的 metricCode 直接對；
// 同一支指標的即時、交易所、河道位置版本，與畫在固定頁上的（殖利率在 /dividend、三率三升在 /margins）列在下面。沒有頁的回 null
// （那一格點了照舊進個股首頁）。scripts/check-metric-page-links.mjs 檢查這裡的每個目的地都存在
export const METRIC_PAGE_ALIASES: Record<string, string> = {
  peRatio: 'pe-ratio', livePeRatio: 'pe-ratio', exchangePeRatio: 'pe-ratio', peRatioRiverBand: 'pe-ratio',
  livePbRatio: 'pb-ratio', exchangePbRatio: 'pb-ratio', pbRatioRiverBand: 'pb-ratio',
  psrRiverBand: 'psr', liveShareholderYield: 'shareholder-yield',
  dividendYield: 'dividend', cashDividendYield: 'dividend', liveCashDividendYield: 'dividend', dividendPerShare: 'dividend', liveDividendPerShare: 'dividend',
  // 下一次股利三欄（2026-12-15）：年度股利那張表寫著除息日與發放日
  nextDividendEventDate: 'dividend', nextDividendEventKind: 'dividend', nextDividendCashPerShare: 'dividend',
  // 連續配息年數（2026-12-21）：配股配息頁的答句寫著它；現金股利卡片本來就連過去，個股輪廓的股東回饋表與篩選格子漏了
  consecutiveDividendYears: 'dividend',
  threeMarginsRising: 'margins',
  // 三率三升拆成的三支雙升（2026-12-09，數據中台 29ee517：個股輪廓的體質改善改由這三支組成）：財報三率頁畫的就是這三個比率的單季數字與三率三升
  grossMarginRising: 'margins', operatingMarginRising: 'margins', netProfitMarginRising: 'margins',
  // 會計師示警（2026-11-22）：基本資料頁有「會計師對X的財報有沒有示警？」那一段，摘要卡也寫著
  auditorWarning: 'profile',
  // 主要管理階層薪酬（同日，B 批第 6 項）：基本資料頁「經營團隊一年領多少？」那一段
  keyManagementCompensation: 'profile', keyManagementShareBasedPayment: 'profile', keyManagementCompensationToNetIncome: 'profile',
  // 非主管全時員工薪資（2026-12-13）：同一頁的「員工一年領多少？」那一段
  nonManagerialEmployeeCount: 'profile', nonManagerialEmployeeSalaryTotal: 'profile', nonManagerialEmployeeSalaryMean: 'profile', nonManagerialEmployeeSalaryMedian: 'profile',
  // 男女的平均數與中位數（12-15）：同一段表格底下那一句
  nonManagerialMaleEmployeeSalaryMean: 'profile', nonManagerialMaleEmployeeSalaryMedian: 'profile', nonManagerialFemaleEmployeeSalaryMean: 'profile', nonManagerialFemaleEmployeeSalaryMedian: 'profile',
  // 逾期占比（同日，B 批第 7 項）：應收帳款帳齡頁
  receivablesOverdueRatio: 'receivables-aging',
  // 金控集團資本適足率（同日）：金控的資本適足率頁畫的就是它（METRIC_PAGES 的 holdingMetricCode）
  groupCapitalAdequacyRatio: 'capital-adequacy',
  // 第 4、5 項（2026-11-23）：背書保證與資金貸與頁（含關係人交易那一段）、轉投資頁
  endorsementGuaranteeToEquity: 'guarantees', loansToOthersToEquity: 'guarantees', relatedPartySalesToRevenue: 'guarantees', relatedPartyPurchasesToCostOfRevenue: 'guarantees',
  mainlandChinaInvestmentToEquity: 'investments',
  // 景氣循環度的四支篩選欄位（2026-11-29，使用者選「兩個都做」：合成與三支單一數字）：景氣循環度頁的表格與圖寫的就是它們
  cyclicalityPercentile: 'cyclicality', operatingMarginTrendDeviation: 'cyclicality', revenueMaxDrawdown: 'cyclicality', revenueMarketCorrelation: 'cyclicality',
  // 潰瘍指數與潰瘍表現指數（2026-12-05）：潰瘍指數頁畫的就是它們，連過去帶著期別（stockMetricPath 的 ?years=）
  ulcerIndex: 'ulcer-index', ulcerPerformanceIndex: 'ulcer-index',
  // 個股輪廓總分（2026-12-01 使用者要它進篩選；12-05 拿掉又放回）：個股輪廓頁的答句與表格最後一列寫的就是它
  profileTotalPercentile: 'six-dimensions',
  // 各個面向（2026-12-07 放回篩選；估值倍數 2026-12-10 加進來）：同一頁的雷達圖與表格
  growthMomentumPercentile: 'six-dimensions', priceTrendPercentile: 'six-dimensions', fundamentalImprovementPercentile: 'six-dimensions', financialSafetyPercentile: 'six-dimensions', shareholderReturnPercentile: 'six-dimensions',
  valuationPercentile: 'six-dimensions',
  // 政府機構持股比例（2026-12-07，數據中台 b0ed4caa）：股東結構頁「哪一類股東持有X最多？」的表格列著政府機構那一類，就是這個比例
  governmentHoldingRatio: 'holders',
  // 外資持股三個月變化（2026-12-23）：同一頁「外資這三個月增加還是減少X的持股？」那一段
  foreignHoldingChange3m: 'holders',
  // 數據中台 2026-12-11 的新指標：填權息天數連填權填息頁（逐次的除息與填息天數）；營收創新高比率、營收連續年增月數連月營收、月營收年增率頁，
  // 算它們的那幾個月畫在那裡。現金再投資比率、現金流量比率、長期資金適合率、盈再率沒有對應的頁，點了是整列
  exDividendFillDays: 'dividend-fill', revenueToRecordHigh: 'monthly-revenue', consecutiveRevenueGrowthMonths: 'monthly-revenue-growth',
  // 最近一次除權息日（2026-12-21，數據中台：填權息天數從這一天算起）：填權填息頁逐次列著除權息日
  latestExDividendDate: 'dividend-fill',
  // 個股輪廓的 0／1 條件（2026-12-22，#factor-pages 甲）：不做頁，連到它看的那個數字。營收年增連四季看的是單季營收年增率，那四季就在營收成長年增率頁的表上
  revenueHighGrowth4q: 'revenue-growth',
  // 企業價值對營業現金流比在最高 1/5 連續 6 個月看的是企業價值對營業現金流比
  evToOcfTopFifth6m: 'ev-to-ocf',
  // Beneish 正常連續季數（2026-12-22，使用者：「組成輪廓的有些還沒有自己的指標頁面」）：數的是 M-Score 連續幾季在界線以下，連到照型錄自動開的
  // Beneish M-Score 頁，歷年分數與計算依據都在那裡
  beneishNormalStreak: 'beneish-mscore',
  // 個股輪廓的月營收三支（同日）：月營收年增率頁的三段（METRIC_SECTIONS 帶到那一段）；股價的兩支在距 52 週高點那一頁（交易）
  sus: 'monthly-revenue-growth', revenueYoy3m: 'monthly-revenue-growth', revenueYoy3mChange3m: 'monthly-revenue-growth',
  distanceFrom52wHigh: '52-week-high', priceReturn52w: '52-week-high',
  // 三支技術指標（2026-12-23）：均線頁
  maAlignment: 'moving-averages', closeAboveMa60Months: 'moving-averages', weeklyMacdDifPositive: 'moving-averages',
  // 數字本來就畫在那一頁、一直沒接上的（2026-12-24 照型錄逐支對出來）：信用交易、股東結構的張數級距、基本資料的上市年數與公股
  shortToMarginRatio: 'margin-trading', marginUtilizationRate: 'margin-trading', marginBalanceChange1m: 'margin-trading',
  custodyRatioOver400Lots: 'holders', custodyRatioOver1000Lots: 'holders',
  yearsSinceListing: 'profile', isGovernmentControlled: 'profile',
  // 河流圖本益比是本益比頁答句那個數字；流通股數在股本變化頁的計算依據；乖離率三支是均線頁「收盤價高低」那一欄
  riverPeRatio: 'pe-ratio', outstandingCommonShares: 'share-count-growth', bias5d: 'moving-averages', bias20d: 'moving-averages', bias60d: 'moving-averages',
  // 日、週技術指標八支（2026-12-25）
  dailyKdK: 'technical-indicators', dailyKdD: 'technical-indicators', weeklyKdK: 'technical-indicators', weeklyKdD: 'technical-indicators', rsi14: 'technical-indicators', macdDif: 'technical-indicators', macdDifEma9: 'technical-indicators', macdHistogram: 'technical-indicators',
  // 成交量的四支（2027-01-01，只有上市、上櫃公司有值）
  turnoverRate: 'volume', volumeMa20: 'volume', turnoverRateMa20: 'volume', mfi14: 'technical-indicators',
  exDividendMonths: 'dividend-fill',
  // 沒有自己的頁、只在那一頁「數字怎麼算出來的」列出來的（2026-12-25，使用者：「溯源通知 web 補上介面」，pageCalculations）：格子點過去就展開那一列。
  // 股價波動頁做好後，volatility1y、idiosyncraticVolatility1m、beta 換過去
  livePegRatio: 'pe-ratio',
  // 照交易所算法的每股盈餘、普通股每股淨值（2026-12-28，數據選股中台；後者還沒進型錄）：不自動開頁，歸到本來那一頁
  epsExchangeBasis: 'pe-ratio', bookValuePerCommonShare: 'bvps',
  livePriceChange: '52-week-high', livePriceChangeRate: '52-week-high', totalReturn1m: '52-week-high', totalReturn12m1m: '52-week-high', maxDailyReturn1m: '52-week-high', distanceFrom52wLow: '52-week-high',
  volatility1y: 'ulcer-index', idiosyncraticVolatility1m: 'ulcer-index', beta: 'ulcer-index',
  holdingDividendGrowthRate: 'dividend',
  revenueYoy3mVolatility5y: 'monthly-revenue-growth'
}

// 個股頁「數字怎麼算出來的」列哪幾支（StockCalculations，由 StockPageShell 畫在每一頁）：連到那一頁、又不是那一頁主要指標的（主要指標有自己的
// 計算依據），型錄說有溯源就自己出現，不必逐頁登記。一起算出來的合成一列（溯源的內容一樣）；N 年前買進的那支每個年期各自有溯源，其他的多個
// 年期在同一份溯源裡，只列上游預設的那一個
const CALCULATED_TOGETHER: Record<string, { label: string; codes: string[] }> = {
  dailyKdD: { label: '日 KD（K 值、D 值）', codes: ['dailyKdK', 'dailyKdD'] },
  weeklyKdD: { label: '週 KD（K 值、D 值）', codes: ['weeklyKdK', 'weeklyKdD'] },
  macdHistogram: { label: 'MACD（DIF、9 日平均、柱狀體）', codes: ['macdDif', 'macdDifEma9', 'macdHistogram'] }
}
// 不列的：公司申報、交易所公布的數字（有出處，但不是算出來的）；財報公告日的普通股本益比（peRatio，同一頁已經列了最新收盤價的那支）；個股輪廓與景氣循環度的百分位（那兩頁的表就是它們的計算過程，逐項的數字與百分位都在）
const NOT_LISTED = /^(?:exchangePeRatio|peRatio|exchangePbRatio|dividendYield|keyManagementCompensation|keyManagementShareBasedPayment|nonManagerial\w+|\w+Percentile)$/
const TOGETHER_MEMBERS = new Set(Object.entries(CALCULATED_TOGETHER).flatMap(([lead, { codes }]) => codes.filter(code => code !== lead)))
const PROVENANCE_WINDOW: Record<string, string> = { beta: '5Y_1M', peRatioRiverBand: '5Y_1D', pbRatioRiverBand: '5Y_1D', psrRiverBand: '5Y_1D' }
export interface PageCalculation { code: string; timeframe: string; codes: string[]; label?: string }
export function pageCalculations(slug: string, support: Record<string, { timeframes: string[]; provenance: boolean; filterable?: boolean } | undefined>): PageCalculation[] {
  return Object.entries(METRIC_PAGE_ALIASES).flatMap(([code, page]) => {
    const metric = support[code]
    // 不能篩選的也不列：值從篩選的端點讀（calculations.get.ts），問到一支不收的，整段都沒有
    if (page !== slug || !metric?.provenance || metric.filterable === false || TOGETHER_MEMBERS.has(code) || NOT_LISTED.test(code)) return []
    const together = CALCULATED_TOGETHER[code]
    const timeframes = metric.timeframes.every(timeframe => timeframe.endsWith('Y_EOD')) ? metric.timeframes : [PROVENANCE_WINDOW[code] ?? metric.timeframes[0]!]
    return timeframes.map(timeframe => ({ code, timeframe, codes: together?.codes ?? [code], ...(together ? { label: together.label } : {}) }))
  })
}
// 有這一段的頁（伺服器路由收的 page，不認得的不查、不寫快取）
export const hasPageCalculations = (slug: string) => Object.values(METRIC_PAGE_ALIASES).includes(slug)
// 逐日的指標不能帶期別（上游回 400，不帶就是最新一天）；季、近四季、年度、N 年前買進的要帶
export const provenanceTimeframe = (timeframe: string): string | undefined => (/^(?:Q|TTM|FY|\d+Y_(?:FY|EOD))$/.test(timeframe) ? timeframe : undefined)
// 沒有自己的段落、只在那份清單裡的：格子連到那一列（StockCalculations 的 id）
const LISTED_ONLY = new Set(['livePegRatio', 'livePriceChange', 'livePriceChangeRate', 'totalReturn1m', 'totalReturn12m1m', 'maxDailyReturn1m', 'distanceFrom52wLow', 'volatility1y', 'idiosyncraticVolatility1m', 'beta', 'holdingDividendGrowthRate', 'revenueYoy3mVolatility5y', 'revenueToRecordHigh', 'consecutiveRevenueGrowthMonths'])
export const calculationId = (code: string, timeframe: string) => `calc-${code}${timeframe.endsWith('Y_EOD') ? `-${timeframe}` : ''}`

// 畫在一頁其中一段的指標：格子點過去直接到那一段（2026-12-22，同 ETF 集保戶數的 #etf-custody），不用從頁首往下找
const METRIC_SECTIONS: Record<string, string> = {
  revenueYoy3m: 'stock-revenue-3m',
  revenueYoy3mChange3m: 'stock-revenue-acceleration',
  sus: 'stock-revenue-surprise',
  priceReturn52w: 'stock-52-week-return',
  foreignHoldingChange3m: 'stock-foreign-holding',
  maAlignment: 'stock-ma-alignment',
  closeAboveMa60Months: 'stock-above-ma60',
  weeklyMacdDifPositive: 'stock-weekly-dif',
  rsi14: 'stock-rsi',
  mfi14: 'stock-mfi',
  macdDif: 'stock-macd', macdDifEma9: 'stock-macd', macdHistogram: 'stock-macd'
}

// 併進母頁的頁：舊網址 301 到母頁（[slug].vue），釘在速覽的卡片換成母頁（useStockPinnedMetrics）。股東回饋組成、營業費用組成 2026-12-08
// 併進股東總回饋率、每股營業費用（使用者選「併成一頁」）；保障倍數的近 3 年、近 5 年 2026-12-09 併進保障倍數（使用者：「併進保障倍數那一頁」，
// 三個代碼合成 dividendCoverageRatio 一支，那一頁的期別多了 3年、5年、10年）
export const MERGED_METRIC_SLUGS: Record<string, string> = {
  'shareholder-yield-composition': 'shareholder-yield',
  'operating-expense-composition': 'operating-expense',
  'dividend-coverage-ratio-3y': 'dividend-coverage-ratio',
  'dividend-coverage-ratio-5y': 'dividend-coverage-ratio'
}

export function metricPageSlug(metricCode: string): string | null {
  return METRIC_PAGE_ALIASES[metricCode] ?? METRIC_PAGES.find(page => page.metricCode === metricCode)?.slug ?? null
}

// 普通股結果表的一格連到那家公司這支指標的頁（篩選與觀察清單共用）；這支指標沒有頁回 null，點了是整列
export function stockMetricPath(symbol: string, field: string): string | null {
  // 所屬集團（2026-12-07）：連到集團股那一頁，打開這一家所在的那一群、捲到它（格子的值是集團頭代號，連的是這一列的公司）
  if (field.startsWith('businessGroup.')) return `/business-groups#c-${symbol}`
  const slug = metricPageSlug(field.split('.')[0] ?? '')
  if (!slug) return null
  // 潰瘍指數頁的計算期間是網址的 ?years=（1／3／5／10，同欄位的 1Y／3Y／5Y／10Y_1D）：篩選結果的「潰瘍指數 3 年」點過去就是近 3 年；近 1 年是預設，不帶
  const years = slug === 'ulcer-index' ? field.match(/\.(3|5|10)Y_1D$/)?.[1] : undefined
  const [code = '', timeframe = ''] = field.split('.')
  const section = METRIC_SECTIONS[code] ?? (LISTED_ONLY.has(code) ? calculationId(code, timeframe) : undefined)
  return `/stock/${symbol}/${slug}${years ? `?years=${years}` : ''}${section ? `#${section}` : ''}`
}

// 指標總覽不列的頁（2026-11-29，使用者：「metrics 頁面的分類好好整理下，這對新手來說夠直覺嗎?」）：這家公司用不到的。用不到是數據中台說的——
// 最近一期的 nullReason 是 not_applicable_industry；網站不按產業自己猜，金融業三種各不相同（DEV 量過：兆豐金 35 支、旺旺保 29 支、
// 群益證 15 支，台積電與建商華固 0 支）。銀行專屬的（bankOnly 或代碼 bank 開頭）對別的公司一期都沒有、也不帶原因，最近幾期都沒有也算。
// 關係頁沒有自己的指標，借最核心的那一支（指標頁的 slug；它們對兆豐金都是 noindex 的一句話）；背書保證沒有指標頁，直接給代碼。
// 讀的是 server/utils/stock-data.ts 的 cachedNotApplicable
export interface ApplicabilityProbe { slug: string; codes: string[]; timeframe: MetricPageTimeframe; bankOnly: boolean }

const APPLICABILITY_PROXIES: Record<string, string> = {
  'cash-cycle': 'operating-cycle',
  'receivables-aging': 'receivables-days',
  'solvency': 'current-ratio',
  'current-asset-composition': 'current-ratio',
  'non-current-asset-composition': 'current-ratio',
  'non-operating-composition': 'non-operating-income',
  'net-revenue-composition': 'net-revenue',
  'asset-composition': 'net-revenue'
}

const probeOf = (slug: string, page: MetricPageDefinition): ApplicabilityProbe => ({
  slug,
  codes: page.holdingMetricCode ? [page.metricCode, page.holdingMetricCode] : [page.metricCode],
  timeframe: page.timeframe,
  bankOnly: Boolean(page.bankOnly) || page.metricCode.startsWith('bank')
})

export const APPLICABILITY_PROBES: ApplicabilityProbe[] = [
  ...METRIC_PAGES.map(page => probeOf(page.slug, page)),
  ...Object.entries(APPLICABILITY_PROXIES).map(([slug, proxy]) => probeOf(slug, findMetricPage(proxy)!)),
  { slug: 'guarantees', codes: ['endorsementGuaranteeToEquity'], timeframe: 'Q', bankOnly: false },
  // 財報綜合分數那一組（2026-12-23）：照型錄自動開的頁，不在 METRIC_PAGES，但排進了指標總覽
  ...([['piotroskiFScore', 'Q'], ['altmanZScore', 'TTM'], ['beneishMScore', 'Q'], ['zmijewskiScore', 'TTM'], ['ohlsonOScore', 'TTM']] as const).map(([code, timeframe]) => ({ slug: autoMetricSlug(code), codes: [code], timeframe, bankOnly: false }))
]

// entriesOf：那個期別最近幾期的 metrics-history（舊到新）
export function notApplicableSlugs(
  probes: ApplicabilityProbe[],
  entriesOf: (timeframe: ApplicabilityProbe['timeframe']) => { values: Record<string, { value: number | null; nullReason?: string | null } | null | undefined> }[]
): string[] {
  return probes.filter(probe => probe.codes.every((code) => {
    const cell = entriesOf(probe.timeframe).map(entry => entry.values[code]).filter(Boolean).at(-1)
    // 最新一期的申報格式沒有這一項也算（2026-12-20，證券、期貨商的每股營業費用：數據中台 not_in_filing_format）
    return cell ? cell.value === null && (cell.nullReason === 'not_applicable_industry' || cell.nullReason === 'not_in_filing_format') : probe.bankOnly
  })).map(probe => probe.slug)
}
