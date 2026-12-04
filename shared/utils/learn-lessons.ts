// 新手專區的七堂課（2026-12-04，使用者「開工吧」：照設計畫布 v3 先做第 1 堂與新手專區首頁）。設計稿
// https://claude.ai/artifact/7D21oGtTBZbtUK2iU6wucQ 的 v3 頁：用一家假設的咖啡廳「巷口咖啡」，一步一個畫面，數字七堂前後對得起來。
// 畫面與字都照畫布：一步一張圖、一句標題、一句說明、點開才出現的問題、名詞卡；標題用上一步留下的數字開頭，圖上說過的字不再說一次。
// 第 2～7 堂只有分鏡，還沒有完整畫面，這裡只登記標題與一句話，首頁標「準備中」；畫好之後補上 intro、steps、recap 就會出現。

export interface LearnTerm {
  // 「剩下的比例，叫做」
  lead: string
  name: string
  value: string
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
  title: string
  sentence: string
  more?: { question: string, answer: string }
  terms: LearnTerm[]
}

export interface LearnQuizOption {
  text: string
  correct: boolean
  // 選了之後那一句：答錯要說為什麼
  feedback: string
}

export interface LearnLesson {
  slug: string
  title: string
  // 首頁卡片的一句
  summary: string
  // 首頁圓圈裡的圖示（learn/index.vue 對到 Element Plus 的圖示）
  icon: 'cup' | 'gift' | 'coin' | 'tag' | 'wallet' | 'umbrella' | 'trend'
  // 以下只有畫好完整畫面的課才有
  // picture、route：learnPicture 的鍵（開場的大圖、「這堂課怎麼算」的路線）
  intro?: { title: string, sentence: string, minutes: number, picture: string, route: string }
  steps?: LearnStep[]
  // 進度條分段：第 1 堂是整家店 5 步、每一股 2 步
  groups?: number[]
  recap?: {
    title: string
    path: { icon: 'cup' | 'coins' | 'share' | 'wallet', label: string, value: string, term: string }[]
    quiz: { question: string, options: LearnQuizOption[] }
  }
}

const PER_CUP = '巷口咖啡・每賣一杯 100 元'

export const LEARN_LESSONS: LearnLesson[] = [
  {
    slug: 'earnings',
    title: '賺多少、發多少？',
    summary: '從一杯 100 元，算到每股發多少',
    icon: 'cup',
    intro: { title: '一杯咖啡，最後發多少錢給你？', sentence: '買股票，就是出錢當老闆之一。我們用一家假設的咖啡廳，一步一步算。', minutes: 4, picture: 'intro', route: 'route' },
    groups: [5, 2],
    steps: [
      {
        label: '營收',
        caption: '巷口咖啡（假設的店）',
        picture: 'step1',
        title: '一杯咖啡賣 100 元',
        sentence: '這 100 元不是全部賺到，還要付好幾筆錢。',
        terms: [{ lead: '一年賣出的金額，叫做', name: '營收', value: '500 萬元' }]
      },
      {
        label: '毛利率',
        caption: PER_CUP,
        picture: 'step2',
        title: '100 元先付材料，還剩 70 元',
        sentence: '做一杯咖啡，材料就要 30 元。',
        more: { question: '還有哪些算在這裡？', answer: '巷口咖啡算在這裡的是咖啡豆、牛奶和杯子這些材料。工廠的話，做產品的工人薪水、機器的折舊也算在這裡。' },
        terms: [{ lead: '剩下的比例，叫做', name: '毛利率', value: '70%' }]
      },
      {
        label: '營業利益率',
        caption: PER_CUP,
        picture: 'step3',
        title: '70 元支付費用，還剩 20 元',
        sentence: '這些費用，平均到每一杯是 50 元。',
        more: { question: '為什麼叫「營業」利益？', answer: '賣咖啡是這家店的本行，也叫本業或營業。材料和費用都是為了賣咖啡花的，扣完剩下的，就是本業賺的錢。' },
        terms: [{ lead: '這時剩下的比例，叫做', name: '營業利益率', value: '20%' }]
      },
      {
        label: '稅後淨利率',
        caption: PER_CUP,
        picture: 'step4',
        title: '20 元再繳稅，最後留下 16 元',
        sentence: '每杯繳稅 4 元。這 16 元才是店真正賺到的。',
        more: { question: '除了賣咖啡，還有別的收入嗎？', answer: '可能有，例如存款利息、把多的空間租給別人。這些不是本行的收支，算在繳稅之前；巷口咖啡沒有，所以這裡省略。' },
        terms: [{ lead: '最後留下的比例，叫做', name: '稅後淨利率', value: '16%' }]
      },
      {
        label: '稅後淨利',
        caption: '巷口咖啡・一整年',
        picture: 'step5',
        title: '一杯留下 16 元，一年 80 萬元',
        sentence: '因為一年賣 5 萬杯。',
        more: { question: '稅後淨利跟稅後淨利率，差在哪？', answer: '稅後淨利是金額：一年留下 80 萬元。稅後淨利率是比例：每賣 100 元留下 16 元，也就是 16%。' },
        terms: [{ lead: '一年留下的錢，叫做', name: '稅後淨利', value: '80 萬元', note: '常簡稱淨利' }]
      },
      {
        label: '每股盈餘',
        caption: '巷口咖啡・每一股賺多少',
        picture: 'step6',
        title: '淨利 80 萬元，每一股賺多少？',
        sentence: '① 股東拿出 200 萬元，每 10 元一股，共 20 萬股。② 淨利 80 萬元攤下去，每股 4 元。',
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
        title: '每股賺 4 元，發 2.4 元給你',
        sentence: '另外 1.6 元留在店裡。',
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
          { text: '股本 200 萬元 ÷ 20 萬股', correct: false, feedback: '這樣算出 10 元，是一股的面額。要用淨利 80 萬元來除。' }
        ]
      }
    }
  },
  { slug: 'dividends', title: '配息穩不穩？', summary: '發的比例、留下的錢、年年有沒有發', icon: 'gift' },
  { slug: 'equity', title: '會不會用錢賺錢？', summary: '股東放的錢，一年賺回幾成', icon: 'coin' },
  { slug: 'valuation', title: '現在貴不貴？', summary: '一股 40 元，是每股賺的幾倍', icon: 'tag' },
  { slug: 'cash', title: '賺的是不是真錢？', summary: '帳上賺的，都收到現金了嗎', icon: 'wallet' },
  { slug: 'safety', title: '會不會倒？', summary: '欠了多少錢，還不還得起', icon: 'umbrella' },
  { slug: 'growth', title: '還會不會成長？', summary: '今年比去年賣得多嗎', icon: 'trend' }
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

// 這台瀏覽器讀完的課（cookie，伺服器第一個畫面就照它畫，首頁的「讀完了／接下來」不會跳）。只記課的代號，不帶身分
export const LEARN_PROGRESS_COOKIE = 'learn-finished'
