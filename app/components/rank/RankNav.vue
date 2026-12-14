<script setup lang="ts">
import { ArrowRight } from '@element-plus/icons-vue'

// 排行的側欄（2026-11-25，使用者在方案頁選 C：https://claude.ai/artifact/9JJaUodgKjP5kQhFG8G94L ，原因是「從menu點進來看不太出來使用流程」）：
// 側欄就是總覽的目錄。排行總覽在最上面，下面是普通股與 ETF 的分類，跟總覽的卡片同名同順序（RANK_CATEGORIES）；點分類在原地展開它的
// 排行，排行頁打開時那一類自己展開、目前那一個標起來。取代 10-21 的「類別」切換與 11-23 的熱門清單：普通股與 ETF 用組標題分開，
// 每一種排行都在兩下之內。手機的「目錄」面板是同一份，兩份 DOM 的理由在 SharedSectionNav.vue。收起來的排行用 v-show，連結照樣在
// 伺服器的 HTML 裡（check-click-depth 走連結證明每一頁都到得了）
const route = useRoute()
const GROUPS = [{ name: '普通股', etf: false }, { name: 'ETF', etf: true }].map(group => ({
  key: group.etf ? 'etf' : 'stock',
  name: group.name,
  categories: RANK_CATEGORIES
    .map(category => ({ ...category, pages: RANK_PAGES.filter(page => page.category === category.key && (page.universe === 'etf') === group.etf) }))
    .filter(category => category.pages.length)
}))
const currentPage = computed(() => RANK_PAGES.find(page => rankPath(page.slug) === route.path) ?? null)
const open = ref(new Set<string>(currentPage.value ? [currentPage.value.category] : []))
// 從一類換到另一類的排行（膠囊列、卡片）時，新的那一類也展開；使用者自己打開的照舊
watch(currentPage, (page) => {
  if (page && !open.value.has(page.category)) open.value = new Set([...open.value, page.category])
})
function toggle(key: string) {
  const next = new Set(open.value)
  if (!next.delete(key)) next.add(key)
  open.value = next
}
// 目前這一頁所在的那一類被收起來時，那一列標成目前位置（2026-12-06，對照使用者給的側欄設計文件，使用者選「排行分類顯示目前位置」）：
// 原本收起來就看不出自己在哪一類。展開時由排行那一列自己標（NuxtLink 的 aria-current="page"），不標兩個。樣子是 main.css 的 .rail-toggle[aria-current]
const currentWhenClosed = (key: string) => (currentPage.value?.category === key && !open.value.has(key) ? 'true' : undefined)
const categoryTitle = (key: string) => RANK_CATEGORIES.find(category => category.key === key)?.title ?? ''
// 手機底部條的頁名「獲利・五年平均 ROE」
const current = computed(() => (currentPage.value ? `${categoryTitle(currentPage.value.category)}・${currentPage.value.short ?? currentPage.value.label}` : '排行總覽'))
// 前一頁、後一頁照目錄的順序：排行總覽，再來是普通股、ETF 每一類的排行，跨類接著走
const PAGES = [{ label: '排行總覽', to: '/rank' }, ...GROUPS.flatMap(group => group.categories.flatMap(category => category.pages.map(page => ({ label: page.short ?? page.label, to: rankPath(page.slug) }))))]
const steps = computed(() => pageNeighbours(PAGES, PAGES.findIndex(page => page.to === route.path)))
</script>

<template>
  <!-- 窄螢幕：底部條打開的目錄。清單在下面再寫一次（理由同 SharedSectionNav：兩份都要在 DOM 裡），id 加前綴分開 -->
  <AppBottomNav title="排行" :current="current" :steps="steps">
    <nav aria-label="排行">
      <ul class="rail-list">
        <li><NuxtLink to="/rank" class="rail-item">排行總覽</NuxtLink></li>
        <li v-for="group in GROUPS" :key="group.key">
          <p :id="`rank-nav-sheet-group-${group.key}`" class="rail-heading">{{ group.name }}</p>
          <ul class="rail-sublist" :aria-labelledby="`rank-nav-sheet-group-${group.key}`">
            <li v-for="category in group.categories" :key="category.key">
              <button type="button" class="rail-item rail-toggle" :aria-expanded="open.has(category.key)" :aria-controls="`rank-nav-sheet-${category.key}`" :aria-current="currentWhenClosed(category.key)" @click="toggle(category.key)">
                <el-icon class="rail-chevron" aria-hidden="true"><ArrowRight /></el-icon><span class="rail-toggle__name">{{ category.title }}</span><span class="rail-count">{{ category.pages.length }}</span>
              </button>
              <ul v-show="open.has(category.key)" :id="`rank-nav-sheet-${category.key}`" class="rail-sublist">
                <li v-for="page in category.pages" :key="page.slug">
                  <NuxtLink :to="rankPath(page.slug)" class="rail-item rail-nested">{{ page.short ?? page.label }}</NuxtLink>
                </li>
              </ul>
            </li>
          </ul>
        </li>
      </ul>
    </nav>
  </AppBottomNav>

  <AppNavRail>
    <nav aria-label="排行">
      <ul class="rail-list">
        <li><NuxtLink to="/rank" class="rail-item">排行總覽</NuxtLink></li>
        <li v-for="group in GROUPS" :key="group.key">
          <p :id="`rank-nav-rail-group-${group.key}`" class="rail-heading">{{ group.name }}</p>
          <ul class="rail-sublist" :aria-labelledby="`rank-nav-rail-group-${group.key}`">
            <li v-for="category in group.categories" :key="category.key">
              <button type="button" class="rail-item rail-toggle" :aria-expanded="open.has(category.key)" :aria-controls="`rank-nav-rail-${category.key}`" :aria-current="currentWhenClosed(category.key)" @click="toggle(category.key)">
                <el-icon class="rail-chevron" aria-hidden="true"><ArrowRight /></el-icon><span class="rail-toggle__name">{{ category.title }}</span><span class="rail-count">{{ category.pages.length }}</span>
              </button>
              <ul v-show="open.has(category.key)" :id="`rank-nav-rail-${category.key}`" class="rail-sublist">
                <li v-for="page in category.pages" :key="page.slug">
                  <NuxtLink :to="rankPath(page.slug)" class="rail-item rail-nested">{{ page.short ?? page.label }}</NuxtLink>
                </li>
              </ul>
            </li>
          </ul>
        </li>
      </ul>
    </nav>
  </AppNavRail>
</template>
