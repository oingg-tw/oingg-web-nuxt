<script setup lang="ts">
import { Check, Coin, CoffeeCup, Present, PriceTag, TrendCharts, Umbrella, Wallet } from '@element-plus/icons-vue'
// /learn — 新手專區首頁（2026-12-04 改版，使用者「開工吧」，設計畫布 v3 的 C-home-phone）：七堂課，用一家假設的咖啡廳「巷口咖啡」
// 一步一張圖看懂財報。一條路由上往下：讀完的打勾，下一堂框起來、放「開始」，還沒畫好完整畫面的課寫「準備中」、不能點。
// 讀到哪裡記在這台瀏覽器的 cookie（課程小結寫的），伺服器第一個畫面就照它畫，不會跳。
// 2026-12-06 起有新手專區的側欄（七堂課，LearnNav），同新手專區每一頁；舊版的頁面（配息從哪來、六組、每個指標的教學、指標辭典）同一天拿掉
//（使用者：「我認為舊版本的新手專區可以全部刪掉了」），舊網址 301 到教同一件事的那一堂（pages/learn/[slug].vue）。
const NuxtLink = resolveComponent('NuxtLink')
const ICONS = { cup: CoffeeCup, gift: Present, coin: Coin, tag: PriceTag, wallet: Wallet, umbrella: Umbrella, trend: TrendCharts }

const finished = useCookie<string[]>(LEARN_PROGRESS_COOKIE, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', default: () => [] })
const lessons = computed(() => {
  const nextSlug = LEARN_LESSONS.find(lesson => lesson.steps && !finished.value.includes(lesson.slug))?.slug
  return LEARN_LESSONS.map((lesson, index) => {
    const state = finished.value.includes(lesson.slug) ? 'done' : !lesson.steps ? 'soon' : lesson.slug === nextSlug ? 'next' : 'open'
    const stepCount = lesson.steps?.length ?? 0
    const status = { done: '讀完了', next: '接下來', open: `${stepCount} 步`, soon: '準備中' }[state]
    return { ...lesson, number: index + 1, state, stepCount, label: `第 ${index + 1} 堂・${status}`, icon: ICONS[lesson.icon] }
  })
})

// 七堂都讀完：最上面一張收尾的卡片，接到站上的搜尋（2026-12-05：原本走完只有七個打勾，沒有下一步）。課程在讀者自己挑的一家公司結束
const allDone = computed(() => LEARN_LESSONS.filter(lesson => lesson.steps).every(lesson => finished.value.includes(lesson.slug)))

const { breadcrumbs } = useHubPageSeo({
  title: '新手專區：七堂課，用一家咖啡廳看懂財報',
  description: '七堂課，用一家假設的咖啡廳「巷口咖啡」，一步一張圖看懂財報：從一杯 100 元算到每股發多少股利，再看配息穩不穩、貴不貴、會不會倒。',
  path: '/learn',
  breadcrumbs: [
    { label: '首頁', to: '/' },
    { label: '新手專區', to: '/learn' }
  ]
})
</script>

<template>
  <div class="app-page app-page--compact learn-home">
    <h1 class="app-page__title">新手專區</h1>
    <StockBreadcrumb :items="breadcrumbs" />
    <LearnNav />
    <p class="learn-home__lead">七堂課，用一家假設的咖啡廳「巷口咖啡」，一步一張圖看懂財報。</p>

    <div class="learn-home__body">
    <div class="app-card learn-home__shop">
      <span class="learn-home__shop-icon" aria-hidden="true"><el-icon size="1.375rem"><CoffeeCup /></el-icon></span>
      <span class="learn-home__shop-text">
        <strong>巷口咖啡（假設的店）</strong>
        <span>一杯 100 元。學完每一堂，可以換成真的公司看</span>
      </span>
    </div>

    <section v-if="allDone" class="app-card learn-home__done" aria-labelledby="learn-done-heading">
      <h2 id="learn-done-heading" class="learn-home__done-title">七堂都讀完了</h2>
      <p class="learn-home__done-text">這些數字，每一家上市櫃公司都查得到。輸入代號或名稱，看一家你想了解的公司。</p>
      <LandingStockSearch />
    </section>

    <ol class="learn-home__lessons">
      <li v-for="lesson in lessons" :key="lesson.slug" class="learn-home__lesson" :class="`learn-home__lesson--${lesson.state}`">
        <span class="learn-home__marker" aria-hidden="true">
          <el-icon size="1.375rem"><Check v-if="lesson.state === 'done'" /><component :is="lesson.icon" v-else /></el-icon>
        </span>
        <component :is="lesson.state === 'soon' ? 'div' : NuxtLink" :to="lesson.state === 'soon' ? undefined : learnLessonPath(lesson.slug)" class="app-card learn-home__card">
          <span class="learn-home__label">{{ lesson.label }}</span>
          <span class="learn-home__title">{{ lesson.title }}</span>
          <span class="learn-home__summary">{{ lesson.summary }}</span>
          <span v-if="lesson.state === 'next'" class="el-button el-button--primary learn-home__start">開始・{{ lesson.stepCount }} 步</span>
        </component>
      </li>
    </ol>

    </div>

    <p class="hub-disclaimer">巷口咖啡是為了說明而假設的店，數字都是虛構的。以上為指標與方法本身的說明，不代表本站對任何個股之評等或投資建議。</p>
  </div>
</template>

<style scoped>
.learn-home {
  container-type: inline-size;
}

/* 手機與窄的視窗一欄，最寬 640px（每一堂一張卡片，順著一條線往下） */
.learn-home__body {
  max-width: 640px;
}

/* 電腦上兩欄（2026-12-05，使用者：「learn 這邊的頁面 電腦上面看 仍是呈現手機版本」）：左邊是七堂課那條路，右邊是巷口咖啡與讀完的收尾。880px：課的那一欄要 540px（標題、一句話與開始按鈕不折成兩行）＋右邊 300px＋間距 32px */
@container (min-width: 880px) {
  .learn-home__body {
    display: grid;
    max-width: none;
    /* 2：1（2026-12-07）：拿掉 1040px 上限、用滿內容區之後，右欄固定 300px 時課那一欄在寬螢幕拉到 1000px 以上，卡片又扁又長 */
    grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr);
    grid-template-rows: auto 1fr;
    grid-template-areas: 'lessons shop' 'lessons done';
    align-items: start;
    column-gap: 32px;
    row-gap: 16px;
  }

  .learn-home__body > .learn-home__shop {
    grid-area: shop;
  }

  .learn-home__body > .learn-home__done {
    grid-area: done;
    margin: 0;
  }

  .learn-home__body > .learn-home__lessons {
    grid-area: lessons;
    margin: 0;
  }

}

/* 七堂讀完的收尾 */
.learn-home__done {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 0 20px;
  padding: 16px;
  border: 2px solid var(--el-color-primary);
}

.learn-home__done-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
}

.learn-home__done-text {
  margin: 0 0 4px;
  color: var(--el-text-color-regular);
  line-height: 1.7;
}

.learn-home__lead {
  margin: 0 0 16px;
  line-height: 1.7;
}

.learn-home__shop {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
}

.learn-home__shop-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--el-fill-color);
  color: var(--el-color-primary-dark-2);
}

.learn-home__shop-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.learn-home__shop-text > span {
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
  text-wrap: pretty;
}

/* 一條路由上往下：左邊一排圓圈用一條線串起來，右邊是每一堂的卡片 */
.learn-home__lessons {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 20px 0;
  padding: 0;
  list-style: none;
}

.learn-home__lesson {
  position: relative;
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  align-items: start;
  gap: 14px;
}

/* 連到下一個圓圈的線：讀完的那一段是主色。圓圈都在卡片上緣往下 18px（三行字的卡片看起來置中），所以線從這個圓心（46px）
   畫到下一個圓心（再往下 12px 間距＋46px），卡片高矮不一也接得上 */
.learn-home__lesson:not(:last-child)::before {
  content: '';
  position: absolute;
  top: 46px;
  bottom: -58px;
  left: 27px;
  width: 3px;
  background: var(--app-track-bg);
}

.learn-home__lesson--done:not(:last-child)::before {
  background: var(--el-color-primary);
}

.learn-home__marker {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  margin-top: 18px;
  box-sizing: border-box;
  border: 2px solid var(--el-border-color);
  border-radius: 50%;
  background: var(--el-bg-color-page);
  color: var(--el-text-color-regular);
}

.learn-home__lesson--done .learn-home__marker {
  border-color: var(--el-color-primary);
  background: var(--el-color-primary);
  color: var(--el-color-white);
}

.learn-home__lesson--next .learn-home__marker {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary-dark-2);
}

.learn-home__card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  color: var(--el-text-color-primary);
  text-decoration: none;
}

a.learn-home__card:hover {
  border-color: var(--el-color-primary);
}

a.learn-home__card:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.learn-home__lesson--next .learn-home__card {
  border: 2px solid var(--el-color-primary);
}

.learn-home__label {
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.learn-home__lesson--next .learn-home__label {
  color: var(--el-color-primary-dark-2);
  font-weight: 700;
}

.learn-home__title {
  font-size: 1.125rem;
  font-weight: 700;
}

.learn-home__summary {
  color: var(--el-text-color-regular);
  font-size: 0.9375rem;
  text-wrap: pretty;
}

.learn-home__lesson--soon .learn-home__title,
.learn-home__lesson--soon .learn-home__summary {
  color: var(--el-text-color-secondary);
}

.learn-home__start {
  min-height: 44px;
  margin: 8px 0 0;
  font-size: 1rem;
}

</style>
