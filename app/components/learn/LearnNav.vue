<script setup lang="ts">
import type { NavNode } from '~/components/shared/SharedNavList.vue'

// 新手專區的側欄（2026-10-12 重做；2026-12-06 七堂課都列出來，使用者：「我想的是不管切到哪一堂。左邊sidebar都要顯示第一到第七堂。
// 而且光是learn這一頁使用體驗就與其他頁面不同了」）。只有 /learn 一頁有：課程 2026-12-07 起是自己的圖層，換步驟用課程上面那一條，所以底部條
// 也沒有前後頁的鈕。每一堂點了在原地展開或收起它的開場、每一步與小結，同排行的側欄（使用者：「新手專區sidebar item 打開以後 無法收合回去呢
// 另外這邊的風格有做到全站一致嗎」）。列上只寫課名、不寫「第 N 堂」：加了箭頭，最長的「第 1 堂 賺多少、發多少？」一列放不下（側欄字寬
// 200px）。真的公司從小結的按鈕去（使用者：「真的公司從新手專區的sidebar移除」）
const nodes: NavNode[] = [
  { label: '新手專區', to: '/learn' },
  {
    label: '七堂課',
    items: LEARN_LESSONS.filter(lesson => lesson.steps?.length).map((lesson) => {
      const labels = ['開場', ...lesson.steps!.map(step => step.label), '小結']
      // 分兩段的課（第 1、4 堂）中間一條分隔線
      const groupStarts = new Set((lesson.groups ?? []).slice(0, -1).reduce<number[]>((starts, size) => [...starts, (starts.at(-1) ?? 0) + size], []))
      return {
        label: lesson.title,
        collapsible: true,
        items: learnLessonPaths(lesson).map((to, index) => ({ label: labels[index]!, to, divided: groupStarts.has(index - 1) }))
      }
    })
  }
]
</script>

<template>
  <AppBottomNav title="新手專區" current="新手專區">
    <nav aria-label="新手專區"><SharedNavList :nodes="nodes" /></nav>
  </AppBottomNav>

  <AppNavRail>
    <nav aria-label="新手專區"><SharedNavList :nodes="nodes" /></nav>
  </AppNavRail>
</template>
