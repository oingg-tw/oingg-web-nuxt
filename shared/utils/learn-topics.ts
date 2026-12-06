// 個股頁上幾個關係主題的名字與一句說明（杜邦分析、現金轉換循環、填息、月營收；StockMetricGuide 的定義段落）。這幾個主題不是型錄裡的單一指標，
// 所以登記在這裡。2026-10-12 起完整說明在舊版新手專區的 /learn/{主題}；那幾頁 2026-12-06 跟著舊版新手專區淘汰（使用者：「我認為舊版本的新手專區
// 可以全部刪掉了。即使要保留，也要確保新流程的圖文教學風格，按部就班」），完整說明、限制與研究段落一起拿掉，只留個股頁那一句。
// 頁尾「怎麼看（新手專區）」連到教這個名詞的那一課（learnStepForTerm），沒有一堂教的就不放。

export interface LearnTopic {
  slug: string
  topic: string
  // 個股頁上留的一句
  summary: string
}

export const LEARN_TOPICS: LearnTopic[] = [
  { slug: 'dupont', topic: '杜邦分析', summary: '把 ROE 拆成稅後淨利率 × 資產週轉率 × 權益乘數，看同樣的 ROE 從哪裡來。' },
  { slug: 'cash-cycle', topic: '現金轉換循環', summary: '公司從付錢進貨到把貨款收回來要幾天，扣掉供應商給的帳期，剩下的就是現金轉換循環。' },
  { slug: 'dividend-fill', topic: '填息', summary: '除息當天，股價會扣掉當次配發的現金；股價回到除息前的水準，配到的現金才成為真正的報酬，這叫填息。' },
  { slug: 'monthly-revenue', topic: '月營收', summary: '上市櫃公司每月 10 日前申報上個月的營業收入（有保險業務的公司是 15 日前），是一家公司當期營運最早出現的數字，比季報早兩到四個月。' }
]

export function findLearnTopic(slug: string): LearnTopic | null {
  return LEARN_TOPICS.find(topic => topic.slug === slug) ?? null
}
