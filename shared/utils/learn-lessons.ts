// 新手專區的七堂課（2026-12-04，使用者「開工吧」：照設計畫布 v3 先做第 1 堂與新手專區首頁）。設計稿
// https://claude.ai/artifact/7D21oGtTBZbtUK2iU6wucQ 的 v3 頁：用一家假設的咖啡廳「巷口咖啡」，一步一個畫面，數字七堂前後對得起來。
// 畫面與字都照畫布：一步一張圖、一句標題、一句說明、點開才出現的問題、名詞卡；標題用上一步留下的數字開頭，圖上說過的字不再說一次。
// 第 2～7 堂照畫布的分鏡（使用者 12-04「新手專區請繼續做完」）。同一堂裡兩個不同意思不共用一個數字（「每 100 元」那把尺除外）。
// 課只登記標題與一句話、沒有 intro、steps、recap 時，首頁標「準備中」。

export interface LearnTerm {
  // 「剩下的比例，叫做」
  lead: string
  name: string
  // 沒有數字的名詞（除息）只寫名稱
  value?: string
  // 名詞底下那一行（「常簡稱淨利」）
  note?: string
}

export interface LearnStep {
  // 電腦版進度條上的名稱
  label: string
  // 圖上方那一行（「巷口咖啡・每賣一杯 100 元」）
  caption: string
  // learnPicture 的鍵（app/utils/learn-pictures.ts）
  picture: string
  // 大標題通常不另外存：照名詞卡組成「（名詞）是什麼？」（learnStepTitle）。原本的數字結論寫在 sentence 開頭。
  // 只有不是在定義名詞的那一步才寫 title（第 7 堂第 4 步比較第 1 堂教過的三種比例）
  title?: string
  sentence: string
  more?: { question: string, answer: string }
  terms: LearnTerm[]
}

// 每一步的大標題是讀者會搜的那一句（2026-12-06 第 1 堂第 1 步「營收是什麼？」，使用者：「某種程度上就是不放過任何一個SEO的機會」；
// 2026-12-07 其他步驟也改，使用者選「全部改」，推翻 12-05「標題就是這一步的結論」）。從名詞卡組出來，名詞跟標題不會對不上
// 「毛利率、營業利益率與稅後淨利率」
export const learnTermNames = (terms: LearnTerm[]) => {
  const names = terms.map(term => term.name)
  return names.length > 2 ? `${names.slice(0, -1).join('、')}與${names.at(-1)}` : names.join('與')
}
// 英文名詞後面空一格（「ROE 是什麼？」，全站中英文之間的空格）
export const learnStepTitle = (step: LearnStep) => {
  if (step.title) return step.title
  const names = learnTermNames(step.terms)
  return `${names}${/[A-Za-z0-9]$/.test(names) ? ' ' : ''}是什麼？`
}

export interface LearnQuizOption {
  text: string
  correct: boolean
  // 選了之後那一句：答錯要說為什麼
  feedback: string
}

// 小結之後「換成真的公司」那一頁的一列（2026-12-05）：課裡教的名詞、巷口咖啡的數字，以及真的公司那一格讀哪裡。
// source：metric 是業務中台 metrics-history 的指標與期別（跟個股指標頁預設的期別同一個）；river 是河流圖的最後一點（本益比、股價淨值比頁
// 開頭寫的那個數字）；yield 是現金殖利率最新的一天（配股配息頁開頭）。page 是個股頁的那一段網址，/stock/{代號}/{page}
export interface LearnRealRow {
  term: string
  shop: string
  source: { metric: string, timeframe: 'Q' | 'TTM' | 'FY' } | { river: 'pe' | 'pb', timeframe: 'TTM' | 'Q' } | { yield: true } | { monthlyRevenue: true }
  unit: '%' | '倍' | '天' | '年' | '元'
  page: string
}

// GET /api/learn/real/{課}/{代號} 的回應：跟 realRows 同一個順序，一列一格。period 是寫好的期間（「近四季」「2026 第 3 季」「12/4 收盤」）
export interface LearnRealCell {
  value: number | null
  nullReason: string | null
  period: string | null
}

export interface LearnLesson {
  slug: string
  title: string
  // 首頁卡片的一句
  summary: string
  // 首頁圓圈裡的圖示（learn/index.vue 對到 Element Plus 的圖示）
  icon: 'cup' | 'gift' | 'coin' | 'tag' | 'wallet' | 'umbrella' | 'trend'
  // 以下只有畫好完整畫面的課才有
  // picture：learnPicture 的鍵（開場的大圖）。開場「這堂課怎麼算」的路線不在這裡：它就是小結 recap.path 那幾站，每一站都有 icon 的課才畫（第 1 堂），其他堂寫幾步、幾分鐘
  intro?: { title: string, sentence: string, minutes: number, picture: string }
  steps?: LearnStep[]
  // 進度條分段：第 1 堂是整家店 5 步、每一股 2 步
  groups?: number[]
  recap?: {
    title: string
    // icon：learnPathIcon 的鍵，沒有就畫一個點
    path: { icon?: 'cup' | 'coins' | 'share' | 'wallet', label: string, value: string, term: string }[]
    // 正解不要都排第一個（2026-12-08）：選項標了 A、B 之後，七題都是 A 等於告訴讀者答案
    quiz: { question: string, options: LearnQuizOption[] }
    // 小結「用一家真的公司看這些數字」連去的對照頁（realRows：這堂的名詞，巷口咖啡與那家公司並排）。第 1 堂原本連配息從哪來
    //（/learn/dividend-source，整條損益表鏈），2026-12-06 淘汰後跟其他堂一樣是對照頁
    realRows?: LearnRealRow[]
  }
}

const PER_CUP = '巷口咖啡・每賣一杯 100 元'

export const LEARN_LESSONS: LearnLesson[] = [
  {
    slug: 'earnings',
    title: '賺多少、發多少？',
    summary: '從一杯 100 元，算到每股發多少',
    icon: 'cup',
    intro: { title: '一杯咖啡，最後發多少錢給你？', sentence: '買股票，就是出錢當老闆之一。我們用一家假設的咖啡廳，一步一步算。', minutes: 4, picture: 'intro' },
    groups: [5, 2],
    steps: [
      {
        label: '營收',
        caption: '巷口咖啡（假設的店）',
        picture: 'step1',
        // 標題是讀者會搜的那一句（2026-12-06，使用者：「lessons/earnings/1 我認為頁面標題應該是"營收是什麼？"，一杯咖啡賣 100 元 這個說明另外放」
        //「某種程度上就是不放過任何一個SEO的機會」）：原本標題是一杯的價錢，名詞卡卻是一年的 500 萬元，對不上。價錢移到說明句開頭
        sentence: '一杯咖啡賣 100 元，但這 100 元不是全部賺到，還要付好幾筆錢。',
        terms: [{ lead: '一年賣出的金額，叫做', name: '營收', value: '500 萬元' }]
      },
      {
        label: '毛利率',
        caption: PER_CUP,
        picture: 'step2',
        sentence: '做一杯咖啡，材料就要 30 元。100 元先付材料，還剩 70 元。',
        more: { question: '還有哪些算在這裡？', answer: '巷口咖啡算在這裡的是咖啡豆、牛奶和杯子這些材料。工廠的話，做產品的工人薪水也算在這裡。' },
        terms: [{ lead: '剩下的比例，叫做', name: '毛利率', value: '70%' }]
      },
      {
        label: '營業利益率',
        caption: PER_CUP,
        picture: 'step3',
        sentence: '70 元再付這些費用，平均到每一杯是 50 元，還剩 20 元。',
        more: { question: '為什麼叫「營業」利益？', answer: '賣咖啡是這家店的本行，也叫本業或營業。材料和費用都是為了賣咖啡花的，扣完剩下的，就是本業賺的錢。' },
        terms: [{ lead: '這時剩下的比例，叫做', name: '營業利益率', value: '20%' }]
      },
      {
        label: '稅後淨利率',
        caption: PER_CUP,
        picture: 'step4',
        sentence: '20 元再繳稅，每杯 4 元，最後留下 16 元。這 16 元才是店真正賺到的。',
        // 第 6 堂有一年 4 萬元的銀行利息，所以這裡不能說「沒有」
        more: { question: '除了賣咖啡，還有別的收入嗎？', answer: '可能有，例如存款利息、把多的空間租給別人。這些不是本行的收支，跟借錢的利息一樣算在繳稅之前；巷口咖啡的都很少，這裡先省略。' },
        terms: [{ lead: '最後留下的比例，叫做', name: '稅後淨利率', value: '16%' }]
      },
      {
        label: '稅後淨利',
        caption: '巷口咖啡・一整年',
        picture: 'step5',
        sentence: '一杯留下 16 元，一年賣 5 萬杯，一年就是 80 萬元。',
        more: { question: '稅後淨利跟稅後淨利率，差在哪？', answer: '稅後淨利是金額：一年留下 80 萬元。稅後淨利率是比例：每賣 100 元留下 16 元，也就是 16%。' },
        terms: [{ lead: '一年留下的錢，叫做', name: '稅後淨利', value: '80 萬元', note: '常簡稱淨利' }]
      },
      {
        label: '每股盈餘',
        caption: '巷口咖啡・每一股賺多少',
        picture: 'step6',
        // ② 另起一行（2026-12-07，使用者：「這邊希望能加上換行」）：句子裡的 \n 在畫面上換行，給搜尋引擎的描述拿掉
        sentence: '① 假設股東拿出 200 萬元，每 10 元一股，共 20 萬股。\n② 淨利 80 萬元攤給 20 萬股，每股 4 元。',
        more: { question: '10 元，就是股票的價錢嗎？', answer: '不是。這 10 元叫面額，只用來算股數；股票在市場上買賣的價錢叫股價，跟面額無關。' },
        terms: [
          { lead: '股東開店拿出的錢，叫做', name: '股本', value: '200 萬元', note: '每 10 元一股，共 20 萬股' },
          { lead: '每一股賺的錢，叫做', name: '每股盈餘', value: '4 元', note: '英文縮寫 EPS' }
        ]
      },
      {
        label: '現金股利',
        caption: '巷口咖啡・發給股東',
        picture: 'step7',
        sentence: '每股賺 4 元，發 2.4 元給你，另外 1.6 元留在店裡。發多少，是店自己決定的。',
        more: { question: '我有 1 張股票，領多少？', answer: '1 張是 1,000 股：2.4 元 × 1,000＝2,400 元。' },
        terms: [{ lead: '每一股發的現金，叫做', name: '現金股利', value: '2.4 元', note: '也常說配息' }]
      }
    ],
    recap: {
      title: '一杯 100 元，算到每股發 2.4 元',
      path: [
        { icon: 'cup', label: '一杯', value: '留下 16 元', term: '稅後淨利率' },
        { icon: 'coins', label: '一年', value: '80 萬元', term: '稅後淨利' },
        { icon: 'share', label: '每一股', value: '4 元', term: '每股盈餘' },
        { icon: 'wallet', label: '發給你', value: '2.4 元', term: '現金股利' }
      ],
      quiz: {
        question: '每股盈餘 4 元，是怎麼算出來的？',
        options: [
          { text: '淨利 80 萬元 ÷ 20 萬股', correct: true, feedback: '答對了。淨利攤到每一股，就是每股盈餘。' },
          { text: '股本 200 萬元 ÷ 20 萬股', correct: false, feedback: '這樣算出的 10 元，是開店時每一股的錢。要用淨利 80 萬元來除。' }
        ]
      },
      // 比率與每股數字：巷口咖啡一年 500 萬元的營收、80 萬元的淨利跟一家上市公司的金額並排沒有意思，其他堂也只放比率與每股數字
      realRows: [
        { term: '毛利率', shop: '70%', source: { metric: 'grossMargin', timeframe: 'TTM' }, unit: '%', page: 'gross-margin' },
        { term: '營業利益率', shop: '20%', source: { metric: 'operatingMargin', timeframe: 'TTM' }, unit: '%', page: 'operating-margin' },
        { term: '稅後淨利率', shop: '16%', source: { metric: 'netProfitMargin', timeframe: 'TTM' }, unit: '%', page: 'net-profit-margin' },
        { term: '每股盈餘', shop: '4 元', source: { metric: 'eps', timeframe: 'TTM' }, unit: '元', page: 'eps' },
        { term: '現金股利', shop: '2.4 元', source: { metric: 'dividendPerShare', timeframe: 'TTM' }, unit: '元', page: 'dividend' }
      ]
    }
  },
  {
    slug: 'dividends',
    title: '配息穩不穩？',
    summary: '發的比例、留下的錢、年年有沒有發',
    icon: 'gift',
    intro: { title: '每股發 2.4 元，發得穩不穩？', sentence: '第 1 堂算到每股賺 4 元、發 2.4 元。這一堂看發的比例、留下的錢去哪、年年有沒有發。', minutes: 2, picture: 'dividends-intro' },
    steps: [
      {
        label: '盈餘發放率',
        caption: '巷口咖啡・賺的錢怎麼分',
        picture: 'dividends-1',
        sentence: '每賺 100 元，發給股東 60 元。分法跟第 1 堂一樣，只是換成每 100 元來說。',
        more: { question: '發放率會超過 100% 嗎？', answer: '會。發的錢比那一年賺的還多，就超過 100%，多發的部分是以前留下的錢。' },
        terms: [{ lead: '發出去的比例，叫做', name: '盈餘發放率', value: '60%' }]
      },
      {
        label: '保留盈餘',
        caption: '巷口咖啡・留在店裡的錢',
        picture: 'dividends-2',
        sentence: '沒發的錢留在店裡，讓店繼續變好：每股留下的 1.6 元，拿去換新咖啡機，或存起來開分店。',
        more: { question: '留下的錢，還是股東的嗎？', answer: '是。錢留在店裡，一樣算股東的。' },
        terms: [{ lead: '留在店裡的錢，叫做', name: '保留盈餘', value: '每股 1.6 元', note: '這是今年的，每年留下的會累積起來' }]
      },
      {
        label: '連續配息年數',
        caption: '巷口咖啡・開店以來',
        picture: 'dividends-3',
        sentence: '有沒有年年發？巷口咖啡開店 5 年，每一年都有發錢給股東。',
        more: { question: '發得少也算嗎？', answer: '算。只看那一年有沒有發，不看發多少。' },
        terms: [{ lead: '連續有發的年數，叫做', name: '連續配息年數', value: '5 年' }]
      }
    ],
    recap: {
      title: '每賺 100 元發 60 元，連續發了 5 年',
      path: [
        { label: '發的比例', value: '60%', term: '盈餘發放率' },
        { label: '留下的', value: '每股 1.6 元', term: '保留盈餘' },
        { label: '年年發', value: '5 年', term: '連續配息年數' }
      ],
      quiz: {
        question: '發放率 60% 是什麼意思？',
        options: [
          { text: '股價的 60%', correct: false, feedback: '發放率跟股價無關，是拿發的錢跟賺的錢比：每股賺 4 元，發 2.4 元。' },
          { text: '每賺 100 元，發 60 元給股東', correct: true, feedback: '答對了。拿發的錢跟賺的錢比，就是盈餘發放率。' }
        ]
      },
      realRows: [
        // 連續配息年數不放：數據中台那一支被資料深度截住（2026-12-05 量台積電、中華電、統一、台泥、國泰金都剛好 13 年），當成那家公司的事實會誤導。
        // 改放第 1 堂教的現金股利，這堂開場就是從它講起
        { term: '現金股利', shop: '2.4 元', source: { metric: 'dividendPerShare', timeframe: 'TTM' }, unit: '元', page: 'dividend' },
        { term: '盈餘發放率', shop: '60%', source: { metric: 'dividendPayoutRatio', timeframe: 'FY' }, unit: '%', page: 'dividend-payout-ratio' }
      ]
    }
  },
  {
    slug: 'equity',
    title: '會不會用錢賺錢？',
    summary: '股東的錢，一年賺幾成',
    icon: 'coin',
    intro: { title: '放在店裡的錢，一年賺多少？', sentence: '第 1 堂算出一年賺 80 萬元，第 2 堂看到有些錢留在店裡。這一堂把股東的錢加起來，看每 100 元一年賺多少。', minutes: 2, picture: 'equity-intro' },
    steps: [
      {
        label: '股東權益',
        caption: '巷口咖啡・開店到現在',
        picture: 'equity-1',
        sentence: '股東的錢一共 320 萬元：開店拿出的股本 200 萬元，加上這些年留在店裡的保留盈餘，假設累積到 120 萬元。',
        more: { question: '店裡的錢，都是股東的嗎？', answer: '不一定。跟銀行借的錢也在店裡，但那要還，不算股東的錢。' },
        terms: [{ lead: '這些都算股東的錢，叫做', name: '股東權益', value: '320 萬元', note: '也叫淨值' }]
      },
      {
        label: 'ROE',
        caption: '巷口咖啡・一整年',
        picture: 'equity-2',
        // 「賺」不寫「賺回」（2026-12-27，使用者：「learn/lessons/equity/2 圖文要再順過」）：賺回會讀成拿回本錢；四分之一在圖上數得出來
        sentence: '股東的錢 320 萬元，一年賺了多少？第 1 堂算過，是 80 萬元。剛好是四分之一，也就是每 100 元賺 25 元。',
        more: { question: 'ROE 跟第 1 堂的稅後淨利率，差在哪？', answer: '比的對象不同。一樣是賺 80 萬元，跟一年賣的 500 萬元比，是稅後淨利率 16%；跟股東的錢 320 萬元比，是 ROE 25%。' },
        terms: [{ lead: '這個比例，叫做', name: 'ROE', value: '25%', note: '中文是股東權益報酬率' }]
      },
      {
        label: '每股淨值',
        caption: '巷口咖啡・每一股',
        picture: 'equity-3',
        sentence: '每一股攤到多少股東的錢？320 萬元攤給 20 萬股，每一股 16 元。',
        more: { question: '每股淨值會變嗎？', answer: '會。店每年留下的錢會加進來；虧錢的話，就會變少。' },
        terms: [{ lead: '每股攤到的股東的錢，叫做', name: '每股淨值', value: '16 元' }]
      }
    ],
    recap: {
      title: '股東的錢 320 萬元，一年賺 25%',
      path: [
        { label: '股東的錢', value: '320 萬元', term: '股東權益' },
        { label: '一年賺', value: '25%', term: 'ROE' },
        { label: '每一股', value: '16 元', term: '每股淨值' }
      ],
      quiz: {
        question: 'ROE 是一年賺的錢，除以哪一個？',
        options: [
          { text: '股東的錢 320 萬元', correct: true, feedback: '答對了。80 萬元 ÷ 320 萬元＝25%。' },
          { text: '股本 200 萬元', correct: false, feedback: '股本只是開店拿出的錢，還要加上這些年留下的 120 萬元，一起算 320 萬元。' }
        ]
      },
      realRows: [
        { term: 'ROE', shop: '25%', source: { metric: 'roe', timeframe: 'TTM' }, unit: '%', page: 'roe' },
        { term: '每股淨值', shop: '16 元', source: { metric: 'bvps', timeframe: 'Q' }, unit: '元', page: 'bvps' }
      ]
    }
  },
  {
    slug: 'valuation',
    title: '現在貴不貴？',
    summary: '一股 40 元，跟賺的錢、淨值、配的錢比',
    icon: 'tag',
    intro: { title: '一股 40 元，貴不貴要跟什麼比？', sentence: '假設巷口咖啡上市了，一股賣 40 元。貴不貴，先拿 40 元跟每股賺的錢、每股淨值比，看倍數高不高；再看配的錢，和股價在配錢前後怎麼變。', minutes: 4, picture: 'valuation-intro' },
    // 兩段（2026-12-08 提案，使用者：「第 4 堂 整串邏輯都不太順」）：倍數三步（本益比、股價淨值比、河流圖），配的錢兩步（殖利率、除息與填息）
    groups: [3, 2],
    steps: [
      {
        label: '本益比',
        caption: '巷口咖啡・一股 40 元',
        picture: 'valuation-1',
        // 用年數講（2026-12-08，使用者：「教學說明 要改成過了"幾年"，公司可以賺夠股東的投資成本」）；倍數寫在名詞卡的引言
        sentence: '要過幾年，公司才賺夠股東的投資成本？一股 40 元，每股一年賺 4 元（第 1 堂算過），要賺 10 年。',
        more: { question: '一定是 10 年嗎？', answer: '要每年都賺一樣多才是。賺得變多，不用 10 年；賺得變少，就要更久。' },
        terms: [{ lead: '股價是每股盈餘的幾倍，叫做', name: '本益比', value: '10 倍', note: '英文縮寫 PER' }]
      },
      {
        label: '股價淨值比',
        caption: '巷口咖啡・一股 40 元',
        picture: 'valuation-2',
        sentence: '付 40 元，買到多少股東的錢？每一股攤到 16 元（第 3 堂算過），40 元是它的 2.5 倍。',
        more: { question: '股價淨值比小於 1，是什麼意思？', answer: '股價比每股淨值低。拿巷口咖啡來說，就是一股不到 16 元。' },
        terms: [{ lead: '這個倍數，叫做', name: '股價淨值比', value: '2.5 倍', note: '英文縮寫 PBR' }]
      },
      {
        // 河流圖排在兩個倍數之後（2026-12-08 提案）：兩個倍數都畫得出河流圖，所以名詞是「河流圖」（使用者：「本益比河流圖 本淨比河流圖 都是同理」）
        label: '河流圖',
        caption: '巷口咖啡・過去幾年',
        picture: 'valuation-3',
        sentence: '10 倍、2.5 倍算不算高，要跟自己的過去比：把過去幾年的倍數畫成一條河，看現在落在上面還是下面。',
        more: { question: '落在河的下面，代表什麼？', answer: '代表現在的倍數，比過去多數時候低。倍數低的原因很多，要搭配賺的錢怎麼變一起看，也可以跟別家咖啡廳比。' },
        terms: [{ lead: '這張圖，叫做', name: '河流圖' }]
      },
      {
        label: '現金殖利率',
        caption: '巷口咖啡・一股 40 元',
        picture: 'valuation-4',
        sentence: '花 100 元買股票，一年能配到幾元？一股 40 元，一年配 2.4 元（第 1 堂算過），等於每 100 元配到 6 元。',
        more: { question: '殖利率跟本益比，哪裡不一樣？', answer: '方向相反：本益比是股價除以賺的錢，殖利率是配的錢除以股價。' },
        terms: [{ lead: '這個比例，叫做', name: '現金殖利率', value: '6%' }]
      },
      {
        // 從第 2 堂搬來（2026-12-05 新手視角走一遍）：那裡沒有股價的數字，上市、股價、除息、填息四個新東西擠在一步。分鏡寫「發錢那天」，
        // 但股價是在除息那天扣掉，現金過幾週才發，所以照實際的順序寫
        label: '除息與填息',
        caption: '巷口咖啡・一股 40 元',
        picture: 'valuation-5',
        sentence: '配到 2.4 元，股價卻先少 2.4 元。配錢前會先訂一天，從那天起才買的人領不到這次的錢，所以股價在那天從 40 元變成 37.6 元。',
        more: { question: '股價一定會漲回去嗎？', answer: '不一定。可能幾天就漲回 40 元，也可能好幾年都沒有；漲回原來的股價，才叫填息。' },
        terms: [
          { lead: '股價扣掉要配的錢，叫做', name: '除息' },
          { lead: '之後漲回原來的股價，叫做', name: '填息' }
        ]
      }
    ],
    recap: {
      title: '一股 40 元，跟每股盈餘、淨值、配息比',
      path: [
        { label: '比賺的錢', value: '10 倍', term: '本益比' },
        { label: '比淨值', value: '2.5 倍', term: '股價淨值比' },
        { label: '比配的錢', value: '6%', term: '現金殖利率' }
      ],
      quiz: {
        question: '本益比 10 倍是什麼意思？',
        options: [
          { text: '要賺 10 年，才賺回一股的價錢', correct: true, feedback: '答對了。每股一年賺 4 元，賺 10 年才夠 40 元，所以是 10 倍。' },
          { text: '股價一年會漲 10%', correct: false, feedback: '本益比是拿現在的股價跟賺的錢比，不能拿來推算股價會怎麼走。' }
        ]
      },
      realRows: [
        { term: '本益比', shop: '10 倍', source: { river: 'pe', timeframe: 'TTM' }, unit: '倍', page: 'pe-ratio' },
        { term: '股價淨值比', shop: '2.5 倍', source: { river: 'pb', timeframe: 'Q' }, unit: '倍', page: 'pb-ratio' },
        { term: '現金殖利率', shop: '6%', source: { yield: true }, unit: '%', page: 'dividend' }
      ]
    }
  },
  {
    slug: 'cash',
    title: '賺的是不是真錢？',
    summary: '帳上賺的，都收到現金了嗎',
    icon: 'wallet',
    // 2026-12-09 重新排（使用者：「learn/lessons/cash 希望邏輯是順的 跟 從營收到配息那樣」，看了第二版：「從一年賣的 500 萬元，扣到能自由運用的
    // 56 萬元 我認為這個邏輯就非常流暢了」）：同第 1 堂，從一年賣的錢一筆一筆扣掉今年付出去的，用第 1 堂的字和數字（材料 150、費用 250、稅 20、帳上 80）。
    // 第一版從帳上 80 萬元「加回」折舊，使用者「光這一句我就看不懂了」；第三版開場說紙上富貴，比例用金額講（不再「每賺 100 元收進 120 元」）。
    // 同一天拿掉三個要解釋很多才講得通的概念：應收帳款（「應收賬款概念拿掉 先不要在這個流程介紹」）、折舊（「折舊 概念能否也先從第五堂移除，另外設計」）、
    // 生意變大多備的豆子（使用者問「存貨週轉天數 為什麼要放多備的4萬?」：它只讓現金跟帳上分開，跟 20 天對不起來）。所以收進的現金剛好是帳上的 80 萬元（1 倍），
    // 錢會卡在哪裡由第 1 步點開的問題與小測驗講；新咖啡機 24 萬元，能自由運用的還是 56 萬元（70%），第 1 堂的股利 48 萬元從這裡出。
    // 第 1 步只講材料（使用者：「如果要介紹存貨週轉天數，你為什麼要提到除了咖啡豆的費用？這樣子圖示說明就跟文字對不上了」「教學可以細沒關係，只怕不清不楚」），
    // 費用跟稅放到第 2 步：營業現金流本來就是扣完做生意的開銷剩下的
    intro: { title: '帳上賺的錢，都收到現金了嗎？', sentence: '第 1 堂算出帳上一年賺 80 萬元，但收銀機裡不一定真的多了 80 萬元。帳上賺了，收銀機裡卻沒有這些錢，就叫紙上富貴。', minutes: 2, picture: 'cash-intro' },
    steps: [
      {
        label: '存貨週轉天數',
        caption: '巷口咖啡・一整年',
        picture: 'cash-beans',
        sentence: '一年賣 500 萬元，先付咖啡豆、牛奶和杯子這些材料 150 萬元，剩 350 萬元。材料要先買來放著，平均放 20 天才用完；放著的時候，錢已經付出去，還沒賣成咖啡收回來。',
        more: { question: '材料越放越久，會怎樣？', answer: '錢卡在材料裡越久。要是豆子、杯子越堆越多，錢都變成架上的東西，收銀機裡的錢就會比帳上賺的少，這就是紙上富貴。' },
        terms: [{ lead: '材料平均放幾天用完，叫做', name: '存貨週轉天數', value: '20 天' }]
      },
      {
        label: '營業現金流對淨利比',
        caption: '巷口咖啡・一整年',
        picture: 'cash-tax',
        sentence: '再付房租、薪水和水電這些費用 250 萬元，繳稅 20 萬元，剩 80 萬元，這是做生意一年真正收進的現金。帳上賺 80 萬元，收進的也是 80 萬元，所以賺的都是真錢。',
        more: { question: '這 80 萬元，可以全部拿來用嗎？', answer: '不能全部花掉。咖啡機用久了會壞，到時候要花錢換一台新的，這筆錢得先留著；扣掉這筆，剩下的才是想怎麼用都行的錢。' },
        terms: [{ lead: '這個倍數，叫做', name: '營業現金流對淨利比', value: '1 倍', note: '收進的現金叫營業現金流，帳上賺的叫淨利' }]
      },
      {
        label: '自由現金流轉換率',
        caption: '巷口咖啡・一整年',
        picture: 'cash-free',
        sentence: '收進的 80 萬元，再買一台新咖啡機 24 萬元，剩下 56 萬元可以自由運用，是帳上賺的 80 萬元的 70%。',
        more: { question: '剩下的錢可以做什麼？', answer: '發給股東、還錢，或存起來。第 1 堂算過每股發 2.4 元，20 萬股一共 48 萬元，就是從這 56 萬元裡出。' },
        terms: [{ lead: '這個比例，叫做', name: '自由現金流轉換率', value: '70%', note: '能自由運用的錢叫自由現金流' }]
      }
    ],
    recap: {
      title: '一年賣 500 萬元，算到能自由運用 56 萬元',
      path: [
        { label: '材料放', value: '20 天', term: '存貨週轉天數' },
        { label: '收進現金', value: '1 倍', term: '營業現金流對淨利比' },
        { label: '自由運用', value: '70%', term: '自由現金流轉換率' }
      ],
      quiz: {
        question: '營業現金流對淨利比小於 1，代表什麼？',
        options: [
          { text: '店這一年虧錢', correct: false, feedback: '不是虧錢。帳上還是賺的，只是收進的現金比帳上賺的少，就是紙上富貴。' },
          { text: '收到的現金比帳上賺的少', correct: true, feedback: '答對了。像材料越堆越多，錢卡在材料裡，收進的現金就比帳上少。巷口咖啡收進 80 萬元，跟帳上一樣，剛好 1 倍。' }
        ]
      },
      realRows: [
        { term: '營業現金流對淨利比', shop: '1 倍', source: { metric: 'ocfToNetIncome', timeframe: 'TTM' }, unit: '倍', page: 'ocf-to-net-income' },
        { term: '自由現金流轉換率', shop: '70%', source: { metric: 'fcfConversionRate', timeframe: 'TTM' }, unit: '%', page: 'fcf-conversion-rate' },
        { term: '存貨週轉天數', shop: '20 天', source: { metric: 'inventoryDays', timeframe: 'TTM' }, unit: '天', page: 'inventory-days' }
      ]
    }
  },
  {
    slug: 'safety',
    title: '會不會倒？',
    summary: '欠了多少錢，還不還得起',
    icon: 'umbrella',
    intro: { title: '巷口咖啡欠了多少錢？還得起嗎？', sentence: '看三件事：欠了多少、一年內還不還得起、利息付不付得起。', minutes: 2, picture: 'safety-intro' },
    steps: [
      {
        label: '負債比率',
        caption: '巷口咖啡・全部的家當',
        picture: 'safety-1',
        sentence: '店裡的現金、咖啡豆、咖啡機和裝潢，都是家當。股東的錢 320 萬元，加上跟銀行借的 80 萬元，家當一共 400 萬元，每 100 元有 20 元是欠的。',
        more: { question: '為什麼要看欠了多少？', answer: '借的錢要還，還要付利息。欠得越多，生意不好的時候越容易還不出來。' },
        terms: [{ lead: '欠別人的比例，叫做', name: '負債比率', value: '20%', note: '財報上，家當叫資產，欠的錢叫負債' }]
      },
      {
        label: '流動比率',
        caption: '巷口咖啡・一年內',
        picture: 'safety-2',
        sentence: '一年內要還的錢，手上夠不夠還？借的 80 萬元裡，45 萬元一年內就要還；手上的現金和咖啡豆有 90 萬元，是要還的 2 倍。',
        more: { question: '為什麼咖啡豆也算？', answer: '豆子一年內就會做成咖啡賣掉，換回現金，所以算在手上能用的錢裡。' },
        terms: [{ lead: '這個比例，叫做', name: '流動比率', value: '200%', note: '2 倍寫成 200%' }]
      },
      {
        label: '利息保障倍數',
        caption: '巷口咖啡・一整年',
        picture: 'safety-3',
        sentence: '賺的錢夠不夠付利息？一年的銀行利息是 4 萬元；本業一年賺 100 萬元，夠付 25 次。',
        more: { question: '為什麼不用繳完稅的淨利？', answer: '利息要先付，剩下的才繳稅，所以拿繳稅前的錢來比。100 萬元就是第 1 堂每杯繳稅前的 20 元，乘上一年賣的 5 萬杯。' },
        terms: [{ lead: '這個倍數，叫做', name: '利息保障倍數', value: '25 倍', note: '小於 1 倍，就是賺的錢不夠付利息' }]
      }
    ],
    recap: {
      title: '欠 80 萬元，要付的錢都付得起',
      path: [
        { label: '欠的', value: '20%', term: '負債比率' },
        { label: '一年內', value: '200%', term: '流動比率' },
        { label: '付利息', value: '25 倍', term: '利息保障倍數' }
      ],
      quiz: {
        question: '負債比率 20% 是什麼意思？',
        options: [
          { text: '今年要還 20 元', correct: false, feedback: '負債比率是欠的錢占全部家當的比例；一年內要還多少，是流動比率看的。' },
          { text: '每 100 元家當，20 元是欠的', correct: true, feedback: '答對了。欠的 80 萬元 ÷ 家當 400 萬元＝20%。' }
        ]
      },
      realRows: [
        { term: '負債比率', shop: '20%', source: { metric: 'debtRatio', timeframe: 'Q' }, unit: '%', page: 'debt-ratio' },
        { term: '流動比率', shop: '200%', source: { metric: 'currentRatio', timeframe: 'Q' }, unit: '%', page: 'current-ratio' },
        { term: '利息保障倍數', shop: '25 倍', source: { metric: 'interestCoverage', timeframe: 'TTM' }, unit: '倍', page: 'interest-coverage' }
      ]
    }
  },
  {
    slug: 'growth',
    title: '還會不會成長？',
    summary: '今年比去年賣得多嗎',
    icon: 'trend',
    intro: { title: '巷口咖啡的生意，有沒有越做越大？', sentence: '今年有沒有賣得比去年好？賺的錢有沒有跟著變多？', minutes: 3, picture: 'growth-intro' },
    steps: [
      {
        label: '營收成長年增率',
        caption: '巷口咖啡・今年和去年',
        picture: 'growth-1',
        sentence: '有沒有賣得比去年好？好多少？假設去年賣 400 萬元，今年賣 500 萬元，多賣了 100 萬元，比去年多出四分之一。',
        more: { question: '年增率會是負的嗎？', answer: '會。今年賣得比去年少，年增率就是負的，也常說年減。' },
        terms: [{ lead: '多賣的占去年的比例，叫做', name: '營收成長年增率', value: '25%', note: '四分之一就是 25%' }]
      },
      {
        label: '月營收年增率',
        caption: '巷口咖啡・每個月',
        picture: 'growth-2',
        sentence: '12 月有聖誕節，本來就比其他月份賣得多，所以不跟 11 月比，要跟去年 12 月比。去年 12 月賣 40 萬元，今年 12 月賣 52 萬元，多賣了 12 萬元，比去年多出 30%。',
        more: { question: '月營收什麼時候看得到？', answer: '上市櫃公司每個月 10 日前會公布上個月的營收。' },
        terms: [{ lead: '跟去年同一個月比，叫做', name: '月營收年增率', value: '30%' }]
      },
      {
        label: '淨利成長年增率',
        caption: '巷口咖啡・今年和去年',
        picture: 'growth-3',
        sentence: '賺的錢有沒有跟著變多？多了多少？去年賺 60 萬元，今年賺 80 萬元，多賺了 20 萬元，比去年多出三分之一。',
        more: { question: '多賣了四分之一，為什麼多賺了三分之一？', answer: '因為不只賣得多，每一杯留下的錢也變多了，從 15 元變成 16 元。' },
        terms: [{ lead: '多賺的占去年的比例，叫做', name: '淨利成長年增率', value: '33.33%', note: '三分之一約是 33.33%' }]
      },
      {
        // 回顧第 1 堂的三種比例：今年的數字就是第 1 堂的，去年寫在名詞底下。這一步不是在定義名詞，標題問這一步真正問的事
        //（2026-12-14 使用者「好改，但是文案要再通順」）。三個名詞都用頓號、主詞後面一個逗號：390 和 360 寬都在第二個頓號後換成兩行（寫「與」時沒地方換，「毛利率、」單獨一行）
        label: '三種比例',
        caption: PER_CUP,
        picture: 'growth-4',
        title: '毛利率、營業利益率、稅後淨利率，有沒有變高？',
        sentence: '三種比例今年都比去年高一點，所以每杯最後留下的錢，從 15 元變成 16 元。去年賣 4 萬杯，一共留下 60 萬元；今年賣 5 萬杯，一共留下 80 萬元。',
        terms: [
          { lead: '今年', name: '毛利率', value: '70%', note: '去年 68%' },
          { lead: '今年', name: '營業利益率', value: '20%', note: '去年 18%' },
          { lead: '今年', name: '稅後淨利率', value: '16%', note: '去年 15%' }
        ]
      }
    ],
    recap: {
      title: '今年比去年多賣四分之一，多賺三分之一',
      path: [
        { label: '賣的', value: '多 25%', term: '營收成長年增率' },
        { label: '12 月', value: '多 30%', term: '月營收年增率' },
        { label: '賺的', value: '多 33.33%', term: '淨利成長年增率' }
      ],
      quiz: {
        question: '營收成長年增率 25% 是什麼意思？',
        options: [
          { text: '比去年多賣了 25%', correct: true, feedback: '答對了。去年賣 400 萬元，今年賣 500 萬元，比去年多出 25%。' },
          { text: '賺的錢是營收的 25%', correct: false, feedback: '那是拿賺的錢跟營收比，像第 1 堂的稅後淨利率。年增率是今年跟去年比。' }
        ]
      },
      realRows: [
        { term: '營收成長年增率', shop: '25%', source: { metric: 'revenueGrowthRate', timeframe: 'TTM' }, unit: '%', page: 'revenue-growth' },
        { term: '月營收年增率', shop: '30%', source: { monthlyRevenue: true }, unit: '%', page: 'monthly-revenue-growth' },
        { term: '淨利成長年增率', shop: '33.33%', source: { metric: 'netIncomeGrowthRate', timeframe: 'TTM' }, unit: '%', page: 'net-income-growth' }
      ]
    }
  }
]

export function findLearnLesson(slug: string): LearnLesson | null {
  return LEARN_LESSONS.find(lesson => lesson.slug === slug) ?? null
}

// step：省略是開場，數字是第幾步（從 1 起），'recap' 是小結
export function learnLessonPath(slug: string, step?: number | 'recap'): string {
  return step === undefined ? `/learn/lessons/${slug}` : `/learn/lessons/${slug}/${step}`
}

// 每一堂所有畫面的網址（開場、每一步、小結）：sitemap 與檢查腳本共用
export function learnLessonPaths(lesson: LearnLesson): string[] {
  if (!lesson.steps) return []
  return [learnLessonPath(lesson.slug), ...lesson.steps.map((_, index) => learnLessonPath(lesson.slug, index + 1)), learnLessonPath(lesson.slug, 'recap')]
}

// 「換成真的公司」那一頁的網址。預設台積電；這一頁可以換一家
export const LEARN_REAL_DEFAULT_CODE = '2330'
export function learnRealPath(slug: string, code: string = LEARN_REAL_DEFAULT_CODE): string {
  return `/learn/lessons/${slug}/real/${code}`
}

// 這台瀏覽器讀完的課（cookie，伺服器第一個畫面就照它畫，首頁的「讀完了／接下來」不會跳）。只記課的代號，不帶身分
export const LEARN_PROGRESS_COOKIE = 'learn-finished'

// 這個名詞是哪一堂哪一步教的（名詞卡上的名字一樣就是）：個股頁頁尾、排行與選股策略的「怎麼看」連到這裡。2026-12-06 舊版新手專區
//（每個指標一頁的教學、六組、指標辭典）淘汰之後，教一個名詞的只剩課程的那一步；沒有一堂教的回 null，呼叫端就不放連結
export function learnStepForTerm(name: string): string | null {
  for (const lesson of LEARN_LESSONS) {
    const index = (lesson.steps ?? []).findIndex(step => step.terms.some(term => term.name === name))
    if (index >= 0) return learnLessonPath(lesson.slug, index + 1)
  }
  return null
}

// 舊版新手專區的網址（/learn/{組、主題或指標}、/learn/glossary）301 到哪（2026-12-06，使用者：「我認為舊版本的新手專區可以全部刪掉了」）：
// 六組 → 問同一題的那一堂；指標 → 教它的那一步（對照頁的 realRows 寫著每一堂教的名詞與它在個股頁的網址，舊的指標教學頁跟個股頁同一個 slug）；
// 其餘回新手專區
const RETIRED_GROUP_LESSONS: Record<string, string> = { earnings: 'earnings', dividends: 'dividends', valuation: 'valuation', 'cash-quality': 'cash', safety: 'safety', growth: 'growth' }
export function retiredLearnTarget(slug: string): string {
  const lesson = RETIRED_GROUP_LESSONS[slug]
  if (lesson) return learnLessonPath(lesson)
  const row = LEARN_LESSONS.flatMap(item => item.recap?.realRows ?? []).find(item => item.page === slug)
  return (row && learnStepForTerm(row.term)) || '/learn'
}
