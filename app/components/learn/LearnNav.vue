<script setup lang="ts">
import { ArrowRight } from '@element-plus/icons-vue'

// 新手專區的側欄（2026-10-12 重做；2026-12-06 七堂課都列出來，使用者：「我想的是不管切到哪一堂。左邊sidebar都要顯示第一到第七堂。
// 而且光是learn這一頁使用體驗就與其他頁面不同了」）。新手專區每一頁都用這一份，首頁與課程頁。同一天改成排行側欄那一套（使用者：「新手專區
// sidebar item 打開以後 無法收合回去呢 另外這邊的風格有做到全站一致嗎」）：每一堂是一列按鈕，點了在原地展開或收起它的開場、每一步與小結，
// 正在上的那一堂自己展開；收起來的用 v-show，連結照樣在伺服器的 HTML 裡。列上只寫課名、不寫「第 N 堂」：加了箭頭，最長的「第 1 堂 賺多少、
// 發多少？」一列放不下（側欄字寬 200px），第幾堂寫在麵包屑與手機底部列。真的公司同一天從側欄拿掉（使用者：「真的公司從新手專區的sidebar移除」），
// 從小結的按鈕去。兩份 DOM（窄螢幕的「目錄」面板、寬螢幕的釘選側欄）的理由在 SharedSectionNav.vue；列、組標題、展開的樣子在 main.css 的 .rail-*
const route = useRoute()

const lessons = LEARN_LESSONS.filter(lesson => lesson.steps?.length)
const numberOf = (lesson: LearnLesson) => LEARN_LESSONS.indexOf(lesson) + 1
// 每一堂展開的畫面：開場、每一步（第 1 堂兩段中間一條分隔線，同原本進度條中間空的那一格）、小結
const rows = lessons.map((lesson) => {
  const groupStarts = new Set((lesson.groups ?? []).slice(0, -1).reduce<number[]>((starts, size) => [...starts, (starts.at(-1) ?? 0) + size], []))
  const labels = ['開場', ...lesson.steps!.map(step => step.label), '小結']
  return { lesson, screens: learnLessonPaths(lesson).map((to, index) => ({ label: labels[index]!, to, divided: groupStarts.has(index - 1) })) }
})
// 這一頁在哪一堂（開場、每一步、小結、真的公司都算）
const here = computed(() => {
  const slug = /^\/learn\/lessons\/([a-z-]+)/.exec(route.path)?.[1]
  return lessons.find(lesson => lesson.slug === slug) ?? null
})
const open = ref(new Set<string>(here.value ? [here.value.slug] : []))
// 走到下一堂（小結的「下一堂」）時那一堂也展開；使用者自己打開、收起的照舊
watch(here, (lesson) => {
  if (lesson && !open.value.has(lesson.slug)) open.value = new Set([...open.value, lesson.slug])
})
function toggle(slug: string) {
  const next = new Set(open.value)
  if (!next.delete(slug)) next.add(slug)
  open.value = next
}
// 這一頁所在的那一堂收起來了，或這一頁沒有自己那一列（真的公司）：那一堂標成目前位置，同排行收起來的分類
const currentOf = (row: (typeof rows)[number]) =>
  here.value === row.lesson && (!open.value.has(row.lesson.slug) || !row.screens.some(screen => screen.to === route.path)) ? 'true' : undefined

// 手機底部列「目前：毛利率・2/7」：手機沒有側欄與麵包屑，在哪一步寫在這裡（開場、小結、真的公司後面接第幾堂）
const current = computed(() => {
  const lesson = here.value
  if (!lesson) return route.path === '/learn' ? '新手專區' : null
  const steps = lesson.steps ?? []
  const step = steps.findIndex((_, index) => learnLessonPath(lesson.slug, index + 1) === route.path)
  if (step >= 0) return `${steps[step]!.label}・${step + 1}/${steps.length}`
  const screen = route.path === learnLessonPath(lesson.slug, 'recap') ? '小結' : route.path.startsWith(`${learnLessonPath(lesson.slug)}/real/`) ? '真的公司' : '開場'
  return `${screen}・第 ${numberOf(lesson)} 堂`
})
</script>

<template>
  <!-- 窄螢幕：底部條打開的目錄。清單在下面再寫一次（兩份都要在 DOM 裡），id 加前綴分開。沒有前後頁的鈕：網站版面裡只有 /learn 這一頁，
       課程是自己的圖層，換步驟用課程上面那一條 -->
  <AppBottomNav title="新手專區" :current="current">
    <nav aria-label="新手專區">
      <ul class="rail-list">
        <li><NuxtLink to="/learn" class="rail-item">新手專區</NuxtLink></li>
        <li>
          <p id="learn-nav-sheet-lessons" class="rail-heading">七堂課</p>
          <ul class="rail-sublist" aria-labelledby="learn-nav-sheet-lessons">
            <li v-for="row in rows" :key="row.lesson.slug">
              <button type="button" class="rail-item rail-toggle" :aria-expanded="open.has(row.lesson.slug)" :aria-controls="`learn-nav-sheet-${row.lesson.slug}`" :aria-current="currentOf(row)" @click="toggle(row.lesson.slug)">
                <el-icon class="rail-chevron" aria-hidden="true"><ArrowRight /></el-icon><span class="rail-toggle__name">{{ row.lesson.title }}</span>
              </button>
              <ul v-show="open.has(row.lesson.slug)" :id="`learn-nav-sheet-${row.lesson.slug}`" class="rail-sublist">
                <li v-for="screen in row.screens" :key="screen.to" :class="{ 'rail-divided': screen.divided }">
                  <NuxtLink :to="screen.to" class="rail-item rail-nested">{{ screen.label }}</NuxtLink>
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
            <li v-for="row in rows" :key="row.lesson.slug">
              <button type="button" class="rail-item rail-toggle" :aria-expanded="open.has(row.lesson.slug)" :aria-controls="`learn-nav-rail-${row.lesson.slug}`" :aria-current="currentOf(row)" @click="toggle(row.lesson.slug)">
                <el-icon class="rail-chevron" aria-hidden="true"><ArrowRight /></el-icon><span class="rail-toggle__name">{{ row.lesson.title }}</span>
              </button>
              <ul v-show="open.has(row.lesson.slug)" :id="`learn-nav-rail-${row.lesson.slug}`" class="rail-sublist">
                <li v-for="screen in row.screens" :key="screen.to" :class="{ 'rail-divided': screen.divided }">
                  <NuxtLink :to="screen.to" class="rail-item rail-nested">{{ screen.label }}</NuxtLink>
                </li>
              </ul>
            </li>
          </ul>
        </li>
      </ul>
    </nav>
  </AppNavRail>
</template>
