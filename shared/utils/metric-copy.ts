// 指標說明文案 — owned by the frontend since 2026-09-22, by direct decision:「越接近數學 越專業的
// 我想放在後端，一方面統一全站計算方式，一方面開發時可以參照。但是這些體量較大的文案真的是給退休族
// 用的…所以這個部分的文案我想改為放在前端。」
//
// The split that decision draws:
//
//   後端（analysis-ts, GET /metrics）  formulaLatex、unit、期別、sources、referenceUrl、
//                                      academicSourceUrl
//   前端（this file）                  定義
//
// 2026-12-13 起只剩定義（使用者選刪掉）：「變大或變小代表什麼」「什麼時候不適用」「容易看錯的地方」與 seeAlso 個股頁 10-12 起不放
//（「把教學、說明與指標頁面分開」），讀它們的舊新手專區指標頁 12-06 淘汰，之後沒有地方顯示；git 找得回來。個股頁顯示定義的第一句，
// 整段給 meta description。沒有定義的條目與沒有專頁的條目同一天整筆拿掉（17 筆，那些頁用型錄的 description）
//
// WHY the prose moved, when everything else here reads from the backend on principle: it is the
// only part of a metric's record that is WRITING rather than DATA, and its audience is this app's
// audience, not a generic API consumer. The backend copy was written by an analyst for an analyst
// and reads that way. Measured examples from the version this file replaces, all user-facing:
//
//   「近三年一季都沒賺錢的公司分母沒有意義，記為 null」   ← a database word, in prose for retirees
//   「本站以百分比儲存（100% 代表…）」                    ← a storage detail
//   「股價用財報公告日（knowledge date）當天…」            ← an English implementation term
//   「研發費用只存在 XBRL 損益表寬表」                      ← a table shape
//   「要搭配利息保障倍數與淨負債對 EBITDA 看」              ← jargon explained with more jargon
//   deRatio's 限制: one sentence, four semicolons, ~150 characters, no break
//
// 「本站…」also appears throughout it, which analysis-ts's own compliance wording rule rejects —
// we collect and organise other people's definitions, we don't author thresholds（投顧法規考量）.
//
// WHAT DID NOT MOVE, and must not: every substantive fact and every citation. The backend copy is
// excellent material（「營建業預收工程款、便利商店應付帳款週轉都會把比率推高」,「15% 是巴菲特 1987
// 年致股東信裡的單年門檻」）and the「金融業不適用」warnings are correctness-grade, not style. This
// is a re-registering and a re-paragraphing of that material, never a rewrite of its substance.
//
// THE DRIFT GUARD is the whole reason this is safe. Prose in a different service from the formula
// it describes can silently rot: analysis-ts revised `sue` on 2026-09-22（formulaVersion 3, drift
// term removed, whole market recomputed）, and copy living here would have gone on describing a
// formula that no longer existed with nothing failing. So every entry pins a short hash of the
// maths contract it was written against; scripts/check-metric-copy-drift.mjs recomputes that hash
// from the live catalog and fails when it moves. A formula revision therefore FORCES a copy review
// instead of rotting. Regenerate a pin only after re-reading the affected copy — a pin refreshed
// blind silences the one thing that would have caught it.
//
// It has already earned that: ROE's denominator changed from period-end equity to an average the
// day after this file shipped, and the guard stopped the four copy lines describing the old
// behaviour from going stale.
//
// A metric with no entry here falls back to the catalog's own description, so this file holds only
// the definitions we actually rewrote.

export interface MetricCopy {
  // The metric's maths contract as it stood when this copy was written — formulaVersion,
  // formulaLatex, unit and periods, hashed. check-metric-copy-drift.mjs owns the exact recipe and
  // the reasoning for each input; regenerate a pin only from that script, never by hand.
  pin: string
  definition: string
}

export const METRIC_COPY: Record<string, MetricCopy> = {
  roe: {
    pin: '6f3b13da726f',
    definition:
      '股東每投入 1 元自有資本，公司一年幫你賺回多少。算法是一段期間的淨利，除以這段期間的平均股東權益。右上角切「近四季」或「單季」時，分子分母都只算母公司股東應得的部分；切「年度」時兩者都含非控制權益，跟公開資訊觀測站公布的年度 ROE 同一個算法。'
  },

  quickRatio: {
    pin: '82196bc8de82',
    definition:
      '公司一年內可以變現的資產（扣掉存貨），蓋不蓋得過一年內要還的債。100% 代表剛好蓋得過，而且是在完全不賣存貨的前提下。這比流動比率嚴格，因為存貨不一定賣得掉。'
  },

  // 2026-09-28 上游把有息負債從三個科目改成五個（加上「一年內到期的長期負債」與「應付短期票券」，
  // analysis-ts ab00772a，1301 的負債 +38%、2330 +19%，同批影響 13 支指標）。這裡三處寫著「只算三種」
  // 的句子當場變成錯的，是 check-metric-copy-drift.mjs 抓出來的——公式沒變、期別沒變，變的是
  // 後端敘述，而那正是 pin 的第四個輸入存在的理由。
  deRatio: {
    pin: '3ae280859f69',
    definition:
      '公司要付利息的借款，相當於股東自有資本的多少比例。借款算五種：短期借款、應付短期票券、一年內到期的長期負債、應付公司債、長期借款。簡單說，股東每投入 1 元，公司額外借了多少要付利息的錢來做生意。'
  },

  currentRatio: {
    pin: '4aeb8e3f57bf',
    definition:
      '公司一年內可以變現的資產，蓋不蓋得過一年內要還的債。200% 代表變現的資產是要還的債的兩倍。跟速動比率的差別是，這裡把存貨也算進來。'
  },

  debtRatio: {
    pin: '22d1985b2910',
    definition:
      '公司的資產裡，有多少是靠欠別人的錢撐起來的。這裡的「負債」包含全部——應付帳款、預收貨款、借款都算。它跟股東權益比率相加剛好是 100%。'
  },

  grossMargin: {
    pin: 'e2f2e17ec23c',
    definition:
      '每賣 100 元的東西，扣掉原料、人工、製造這些直接成本之後，還剩下多少。剩得多，通常代表產品賣得起價錢，或成本壓得住。'
  },

  operatingMargin: {
    pin: '511bf9085a0b',
    definition:
      '每賣 100 元的東西，扣掉直接成本，再扣掉推銷、管理、研發這些營運費用之後，本業還剩下多少。它不含匯兌、賣資產這類跟本業無關的損益。'
  },

  netProfitMargin: {
    pin: '156ca39cbb9b',
    definition:
      '每賣 100 元的東西，把所有成本、費用、利息和稅都扣完之後，最後真正留下多少。淨利用整間公司的總額，包含子公司裡其他股東應得的那一份，跟券商看盤軟體和證交所的算法一樣；少數財報缺總額的期別，改用母公司股東應得的數字。'
  },

  eps: {
    pin: 'cbdd2b9a7d9d',
    definition:
      // 2026-11-27 重讀：頁面的期別照型錄給（單季、近四季、年度），原本只寫兩種。年度是年報公告的基本每股盈餘、上游直接讀不重算；
      // 分割類事件的還原年度也有（實測 6415 2021 年度 15.38，公告時是面額變更前的數字）。
      // 2026-12-19 重讀（第 5 版，數據中台 53ae2315）：單季與近四季也改用公司申報的數字，第四季是年報減前三季（2330 2026 Q3 近四季
      // 98.26＝四季相加）；原本的淨利 ÷ 季末股數換成 epsOnOutstandingShares，本益比讀那一支（peRatio 的定義跟著寫）。
      // 2026-12-30 重讀（第 6 版，數據中台 223e516f、99e3d62f）：配股、減資、分割讓股數變過的期別改用淨利 ÷ 平均股數，補上最後半句
      // 2027-01-01 重讀（第 7 版，數據中台 c1dba469）：只改平均股數怎麼取（登記的跟財報推出的對不起來時照財報的），句子不用改
      '公司這段期間賺的錢，平均分到每一股是多少。淨利以母公司股東應得的部分為準。這裡提供單季、近四季加總和年度三種，以公司財報申報的基本每股盈餘為準，第四季是年報減前三季；期間內股數變過、申報的數字不能直接加減時，改用淨利除以平均股數。'
  },

  peRatioExchangeBasis: {
    pin: '7435b4d3848f',
    definition:
      '市場願意為公司每賺 1 元付出多少倍的價格。算法是股價除以近四季每股盈餘，每股盈餘照公司所在交易所的算法：近四季淨利除以季底的股數，取兩位小數。'
  },

  pbRatio: {
    pin: '6c9d5353f4fe',
    definition:
      // 2026-12-28 重讀：每股淨值改成交易所的算法，股數是普通股加特別股（原本扣掉特別股、只除普通股）
      '市場願意為公司帳上每 1 元的淨值付出多少倍的價格。淨值就是把資產減掉負債之後、屬於股東的部分，除以普通股加特別股的股數。'
  },

  psr: {
    pin: 'a5ca3ad9cc84',
    definition:
      '市場願意為公司每 1 元的營收付出多少倍的價格。算法是市值除以近四季營收。它常用在虧損或獲利極不穩定、本益比算不出來的公司。'
  },

  interestCoverage: {
    pin: 'a1c6607ce7d0',
    definition:
      // 2026-11-27 重讀：型錄有單季（Q＝本季的稅前淨利加利息費用 ÷ 本季利息費用），頁面右上角切得到（實測 2330 有單季值），
      // 原本寫「只有近四季一種算法，沒有單季版本」
      '公司賺的錢，夠付幾倍的利息。算法是稅前淨利加回利息費用，再除以利息費用；預設用近四季，單季版本是同一季的兩個數字相除。'
  },

  longTermDebtToNetCurrentAssets: {
    pin: 'd3ad62378d77',
    definition:
      '公司光靠「一年內可變現的資產減掉一年內要還的債」這個淨額，夠不夠還清所有長期債務。分子只算長期借款和非流動的應付公司債。'
  },

  accrualsRatio: {
    pin: '1d0d5f8b5927',
    definition:
      '帳上的獲利，有多少比例不是真的現金流進來，而是會計估計（應收帳款、存貨、折舊假設等）撐出來的。數字越高，代表獲利的「現金含量」越低。'
  },

  ocfToNetIncome: {
    pin: '78ec2ca72d81',
    definition:
      '帳上賺的錢，有沒有真的變成現金流進來。算法是營業現金流除以淨利；預設用近四季，單季版本是同一季的兩個數字相除。1 倍代表賺多少就收到多少現金。'
  },

  ocfMargin: {
    pin: '59d4a7613118',
    definition:
      '每收到 100 元營收，實際變成多少營業現金流入。它跟損益表上的淨利率互為對照：一個看帳面獲利，一個看實際收到的現金。'
  },

  // 2026-10-23 開頁。上游的敘述是空的：定義的事實取自 analysis-ts 的計算（computeFcfMargin：營業現金流加上現金流量表原本就是負數的
  // 資本支出，近四季加總後相除；只有近四季）、同一個資本支出科目的 capexToRevenue 文案，以及實測的恆等式（metric-pages.ts）
  fcfMargin: {
    pin: 'b8eccc2dc89e',
    definition:
      '每收到 100 元營收，扣掉買設備、蓋廠房的錢之後，還剩多少現金可以自由運用。算法是近四季的自由現金流（營業現金流減掉購置不動產、廠房及設備的支出）除以近四季營收。'
  },

  fcfConversionRate: {
    pin: '5dc0ca9aaed8',
    definition:
      '帳上賺的錢，有多少比例真的變成可以自由運用的現金。自由現金流（營業現金流減掉買設備的錢）除以淨利；預設用近四季，單季版本是同一季的兩個數字相除。'
  },

  dividendPayoutRatio: {
    pin: 'a5992099b4a1',
    definition:
      '公司把賺到的錢，拿多少比例出來發現金股利給股東。有兩種算法：年度口徑是某一年的盈餘配出去的股利除以該年的每股盈餘，分子分母落在同一年，個股頁預設看這一種；近四季口徑是近四季實際發出去的股利現金除以近四季淨利。'
  },

  dividendCoverageRatio: {
    pin: '6d916dc98764',
    // 2026-12-13 重讀（數據中台 dbff04cd，2026-12-09 年數合成一支）：近 3／5／10 年併進這一支、頁面切得到，原本寫「有兩種算法」。
    // v5（2026-12-02）查得到配現金的決議卻缺分派列是缺資料、不當作不配，文案原本就沒寫成不配，不用改
    definition:
      '公司發出去的股利，背後有幾倍的自由現金流在撐。年度口徑是某一年的自由現金流，除以那一年盈餘配發的現金股利，個股頁預設看這一種；近四季口徑是近四季的自由現金流，除以近四季發出去的股利現金；近 3、5、10 年口徑把那幾年的自由現金流加起來，除以同期配發的現金股利加起來，先加總再相除，不是把每一年的倍數平均。'
  },

  shareholderYield: {
    pin: '20596106a1c5',
    definition:
      '公司一年回饋給股東的總金額，相當於市值的多少比例。它把兩種回饋方式加在一起：發現金股利，以及買回自家股票。'
  },

  revenueGrowthRate: {
    pin: '6ca7445ee9fb',
    definition:
      '營收比一年前同一段期間多了或少了多少：單季對去年同季、近四季對前一年的近四季、年度對前一年度。跟去年同期比而不是跟上一期比，是為了不受淡旺季造成的落差影響。'
  },

  netIncomeGrowthRate: {
    pin: 'c3057b5b46c0',
    definition:
      '賺的錢比一年前同一段期間多了或少了多少（單季對去年同季、近四季對前一年的近四季、年度對前一年度）。學術上研究「盈餘動能」時，最常用的就是單季對去年同季這個定義。'
  },

  equityGrowthRate: {
    pin: '0b59a251da0c',
    definition:
      '股東帳面上的權益，這一年來增加或減少了多少。拿結算那一天的股東權益跟一年前比：單季版本是本季末對去年同季末，年度版本是年底對前一年底。'
  },

  capexToRevenue: {
    pin: 'de099e3f0be7',
    definition:
      '每收到 100 元營收，公司拿多少去買設備、蓋廠房。金額取自現金流量表裡購置不動產、廠房及設備的支出。'
  },

  rdIntensity: {
    pin: '5761bbf30f15',
    definition:
      '每收到 100 元營收，公司拿多少去做研發。'
  },

  // 每股淨收益（2026-11-27 補）：銀行與金控淨收益組成頁的母項（數據中台 88486df）。型錄的敘述是空的，個股頁因此沒有「是什麼」那一段，
  // check-metric-copy-drift.mjs 一直標它。事實取自型錄的 formulaNote：淨收益＝利息淨收益＋利息以外淨收益（兩張損益明細申報的合計欄，
  // 量過每期都等於兩者相加）；每股用流通在外普通股（已發行 − 特別股 − 庫藏股）；其他產業是 not_applicable_industry
  bankNetRevenuePerShare: {
    pin: '004b98fe1726',
    definition:
      '銀行與金控這段期間的淨收益，平均分到每一股是多少。它們的損益表沒有營業收入，淨收益就在那個位置：利息淨收益（收到的利息減掉付出去的利息）加上利息以外淨收益（手續費、投資與其他業務的淨額）。這裡提供單季和近四季加總兩種。'
  }
}

export function findMetricCopy(metricCode: string): MetricCopy | null {
  return METRIC_COPY[metricCode] ?? null
}

// 指標頁與組成頁的定義：前端改寫過的優先，沒有就用型錄的 description。entry 用結構型別：shared/utils 不 import 任何東西（見 import 風格規則）
export const metricDefinition = (copy: MetricCopy | null, entry: { description?: string | null } | null) => copy?.definition ?? entry?.description ?? null

// 個股頁只留一句定義（2026-10-12「把教學、說明與指標頁面分開」）：取到第一個句號為止，整段只給 meta description
export function firstSentence(text: string | null | undefined): string | null {
  if (!text) return null
  const end = text.indexOf('。')
  return end === -1 ? text : text.slice(0, end + 1)
}
