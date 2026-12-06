// 舊版新手專區淘汰之後的兩個查表（2026-12-06，shared/utils/learn-lessons.ts）：
//   - learnStepForTerm：名詞是哪一堂哪一步教的（名詞卡上的名字一樣），個股頁頁尾、排行與選股策略的「怎麼看」連過去；沒有一堂教的是 null
//   - retiredLearnTarget：舊網址 /learn/{組、主題或指標}、/learn/glossary 301 到哪
// Run: node scripts/check-learn-routes.mjs（pnpm selfcheck 會跑）
import assert from 'node:assert/strict'
import { learnStepForTerm, retiredLearnTarget, LEARN_LESSONS } from '../shared/utils/learn-lessons.ts'

assert.equal(learnStepForTerm('毛利率'), '/learn/lessons/earnings/2')
assert.equal(learnStepForTerm('每股盈餘'), '/learn/lessons/earnings/6')
assert.equal(learnStepForTerm('三率三升'), null)
assert.equal(learnStepForTerm(''), null)

// 六組 → 問同一題的那一堂
assert.equal(retiredLearnTarget('earnings'), '/learn/lessons/earnings')
assert.equal(retiredLearnTarget('cash-quality'), '/learn/lessons/cash')
assert.equal(retiredLearnTarget('safety'), '/learn/lessons/safety')
// 指標 → 教它的那一步（對照頁登記的個股頁 slug）；課程沒教的、指標辭典、亂打的回新手專區
assert.equal(retiredLearnTarget('gross-margin'), '/learn/lessons/earnings/2')
assert.equal(retiredLearnTarget('piotroski-f-score'), '/learn')
assert.equal(retiredLearnTarget('glossary'), '/learn')
assert.equal(retiredLearnTarget('nope'), '/learn')

// 每一堂都有真的公司對照頁（第 1 堂 2026-12-06 起；原本連 /learn/dividend-source），登記的名詞都有一步在教
for (const lesson of LEARN_LESSONS.filter(item => item.steps?.length)) {
  assert.ok(lesson.recap?.realRows?.length, `${lesson.slug} 有對照頁的名詞`)
  for (const row of lesson.recap.realRows) assert.ok(learnStepForTerm(row.term), `${lesson.slug} 的「${row.term}」有一步在教`)
}

console.log('check-learn-routes: ok')
