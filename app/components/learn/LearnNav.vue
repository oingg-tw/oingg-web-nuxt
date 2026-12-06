<script setup lang="ts">
// 新手專區的側欄（2026-10-12 重做；2026-12-06 七堂課都列出來，使用者：「我想的是不管切到哪一堂。左邊sidebar都要顯示第一到第七堂。
// 而且光是learn這一頁使用體驗就與其他頁面不同了」）：新手專區、七堂課（正在上的那一堂展開它的每一步、小結與真的公司；開場就是那一堂
// 本身那一列）。新手專區每一頁都用這一份，首頁與課程頁，跟排行的側欄同一個樣子（RankNav）。指標辭典與六組同一天跟著舊版新手專區拿掉
//（使用者：「我認為舊版本的新手專區可以全部刪掉了」）。兩份 DOM（窄螢幕的「其他頁面」、寬螢幕的釘選側欄）的理由在 SharedSectionNav.vue；
// 列、組標題、分隔線的樣子在 main.css 的 .rail-*
const route = useRoute()

const lessons = LEARN_LESSONS.filter(lesson => lesson.steps?.length)
const numberOf = (lesson: LearnLesson) => LEARN_LESSONS.indexOf(lesson) + 1
const open = computed(() => {
  const slug = /^\/learn\/lessons\/([a-z-]+)/.exec(route.path)?.[1]
  return lessons.find(lesson => lesson.slug === slug) ?? null
})
// 正在上的那一堂展開的畫面：每一步（第 1 堂兩段中間一條分隔線，同原本進度條中間空的那一格）、小結、真的公司
const screens = computed(() => {
  const lesson = open.value
  if (!lesson) return []
  const steps = lesson.steps ?? []
  const groupStarts = new Set((lesson.groups ?? []).slice(0, -1).reduce<number[]>((starts, size) => [...starts, (starts.at(-1) ?? 0) + size], []))
  return [
    ...steps.map((step, index) => ({ label: step.label, to: learnLessonPath(lesson.slug, index + 1), divided: groupStarts.has(index) })),
    { label: '小結', to: learnLessonPath(lesson.slug, 'recap'), divided: false },
    ...(lesson.recap?.realRows ? [{ label: '真的公司', to: learnRealPath(lesson.slug), divided: false }] : [])
  ]
})
// 對照頁換了公司（/real/2412），網址不是清單上那一個（/real/2330），照樣把「真的公司」標成目前位置。物件綁定：undefined 也會蓋掉
// 路由在完全符合那一列設的 aria-current="page"（見 SharedSectionNav）
const parentTo = computed(() => (open.value && route.path.startsWith(`/learn/lessons/${open.value.slug}/real/`) ? learnRealPath(open.value.slug) : undefined))
const mark = (to: string) => (to === parentTo.value && to !== route.path ? { 'aria-current': 'true' as const } : {})

// 手機底部列「目前：毛利率・2/7」：手機沒有側欄與麵包屑，在哪一步寫在這裡（開場「第 1 堂」，小結、真的公司後面接第幾堂）
const current = computed(() => {
  const lesson = open.value
  if (lesson) {
    const screen = screens.value.find(item => item.to === route.path || item.to === parentTo.value)
    const step = lesson.steps!.findIndex((_, index) => learnLessonPath(lesson.slug, index + 1) === route.path)
    if (step >= 0) return `${screen!.label}・${step + 1}/${lesson.steps!.length}`
    return screen ? `${screen.label}・第 ${numberOf(lesson)} 堂` : `第 ${numberOf(lesson)} 堂`
  }
  return route.path === '/learn' ? '新手專區' : null
})
</script>

<template>
  <!-- 窄螢幕：底部條打開的「其他頁面」。清單在下面再寫一次（兩份都要在 DOM 裡），id 加前綴分開 -->
  <AppBottomNav :current="current">
    <nav aria-label="新手專區">
      <ul class="rail-list">
        <li><NuxtLink to="/learn" class="rail-item">新手專區</NuxtLink></li>
        <li>
          <p id="learn-nav-sheet-lessons" class="rail-heading">七堂課</p>
          <ul class="rail-sublist" aria-labelledby="learn-nav-sheet-lessons">
            <li v-for="lesson in lessons" :key="lesson.slug">
              <NuxtLink :to="learnLessonPath(lesson.slug)" class="rail-item learn-nav__lesson"><span class="learn-nav__number">第 {{ numberOf(lesson) }} 堂</span>{{ lesson.title }}</NuxtLink>
              <ul v-if="lesson === open" class="rail-sublist">
                <li v-for="screen in screens" :key="screen.to" :class="{ 'rail-divided': screen.divided }">
                  <NuxtLink :to="screen.to" class="rail-item learn-nav__screen" v-bind="mark(screen.to)">{{ screen.label }}</NuxtLink>
                </li>
              </ul>
            </li>
          </ul>
        </li>
      </ul>
    </nav>
  </AppBottomNav>

  <AppNavRail>
    <nav aria-label="新手專區">
      <ul class="rail-list">
        <li><NuxtLink to="/learn" class="rail-item">新手專區</NuxtLink></li>
        <li>
          <p id="learn-nav-rail-lessons" class="rail-heading">七堂課</p>
          <ul class="rail-sublist" aria-labelledby="learn-nav-rail-lessons">
            <li v-for="lesson in lessons" :key="lesson.slug">
              <NuxtLink :to="learnLessonPath(lesson.slug)" class="rail-item learn-nav__lesson"><span class="learn-nav__number">第 {{ numberOf(lesson) }} 堂</span>{{ lesson.title }}</NuxtLink>
              <ul v-if="lesson === open" class="rail-sublist">
                <li v-for="screen in screens" :key="screen.to" :class="{ 'rail-divided': screen.divided }">
                  <NuxtLink :to="screen.to" class="rail-item learn-nav__screen" v-bind="mark(screen.to)">{{ screen.label }}</NuxtLink>
                </li>
              </ul>
            </li>
          </ul>
        </li>
      </ul>
    </nav>
  </AppNavRail>
</template>

<style scoped>
/* 第幾堂用次要字色、跟課名之間 8px（rail-item 的 gap），一列放得下：最長的「第 1 堂 賺多少、發多少？」約 190px，側欄字寬 200px */
.learn-nav__number {
  flex: none;
  color: var(--el-text-color-secondary);
}

.learn-nav__lesson[aria-current] .learn-nav__number {
  color: inherit;
}

/* 展開的每一步跟課名的字對齊（「第 1 堂」約 50px＋間距 8px＋列的左邊 20px） */
.learn-nav__screen {
  padding-left: 78px;
}
</style>
