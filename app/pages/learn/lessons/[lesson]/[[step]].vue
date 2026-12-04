<script setup lang="ts">
// 新手專區一堂課的每一個畫面（2026-12-04，設計畫布 v3，使用者「開工吧」）：開場、第 1～N 步、小結共用這一頁，網址
// /learn/lessons/{課}、/learn/lessons/{課}/{第幾步}、/learn/lessons/{課}/recap。每一步一個網址：手機的上一頁鍵回到上一步，
// 每一步教的名詞（營收、毛利率…）也各是一頁。畫面與文字都在 shared/utils/learn-lessons.ts，這一頁只排版。
// 手機一步一個畫面、不捲動（畫布的規則）：圖、標題、一句說明、點開才出現的問題、名詞卡，按鈕貼在畫面底部；電腦版圖在左、字在右。
definePageMeta({ layout: false, key: route => route.fullPath })

const route = useRoute()
const found = findLearnLesson(String(route.params.lesson))
const steps = found?.steps ?? []
const stepParam = String(route.params.step ?? '')
// 只認寫法唯一的網址：/1 是第 1 步，/01、/1.0 不是
const at = stepParam === '' ? 'intro' : stepParam === 'recap' ? 'recap' : String(Number(stepParam)) === stepParam && Number(stepParam) >= 1 && Number(stepParam) <= steps.length ? Number(stepParam) : null
if (!found?.intro || !found.recap || !steps.length || at === null) throw createError({ statusCode: 404, statusMessage: '找不到這一堂課', fatal: true })
const lesson: LearnLesson = found
const intro = found.intro
const recap = found.recap
const current: number | 'intro' | 'recap' = at

const number = LEARN_LESSONS.indexOf(lesson) + 1
const step = typeof current === 'number' ? steps[current - 1]! : null
const prevPath = typeof current === 'number' ? (current === 1 ? learnLessonPath(lesson.slug) : learnLessonPath(lesson.slug, current - 1)) : null
const nextPath = typeof current === 'number' ? learnLessonPath(lesson.slug, current === steps.length ? 'recap' : current + 1) : null
// 小結之後：下一堂畫好了就去下一堂，還沒畫好就換成真的公司看（預設台積電，那一頁可以換一家）
const nextLesson = LEARN_LESSONS.slice(number).find(item => item.steps) ?? null
const REAL_COMPANY = '/learn/dividend-source/2330'

// 走到小結就算讀完這一堂（首頁的「讀完了／接下來」）。cookie 在伺服器那一刻就寫，首頁第一個畫面就照它畫
const finished = useCookie<string[]>(LEARN_PROGRESS_COOKIE, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', default: () => [] })
if (current === 'recap' && !finished.value.includes(lesson.slug)) finished.value = [...finished.value, lesson.slug]

// 考考你：沒有分數，選了就說對不對、錯在哪（畫布的規則）
const picked = ref<number | null>(null)
const quiz = recap.quiz
const feedback = computed(() => (picked.value === null ? '' : quiz.options[picked.value]!.feedback))

const lessonLabel = `第 ${number} 堂`
const seo = current === 'intro'
  ? { title: `新手專區${lessonLabel}：${intro.title}`, description: `${intro.sentence}這堂課 ${steps.length} 步、約 ${intro.minutes} 分鐘，${lesson.summary}，每一步一張圖。`, crumb: null }
  : current === 'recap'
    ? { title: `${lessonLabel}小結：${recap.title}`, description: `${recap.title}。這堂課走過的路：${recap.path.map(item => `${item.label} ${item.value}（${item.term}）`).join('、')}，最後用一題考考你。`, crumb: '小結' }
    : {
        title: `${step!.terms.map(term => term.name).join('與')}是什麼？${step!.title}`,
        description: `${step!.title}。${step!.sentence}${step!.terms.map(term => `${term.lead}${term.name}：${term.value}`).join('；')}。新手專區${lessonLabel}，用一家假設的咖啡廳看懂財報。`,
        crumb: `第 ${current} 步`
      }
// 描述 60～90 字（check-hub-pages）：兩個名詞的那一步會超過，從句子的邊界截
useHubPageSeo({
  title: seo.title,
  description: clampDescription(seo.description),
  path: route.path,
  breadcrumbs: [
    { label: '首頁', to: '/' },
    { label: '新手專區', to: '/learn' },
    { label: `${lessonLabel}：${lesson.title}`, to: learnLessonPath(lesson.slug) },
    ...(seo.crumb ? [{ label: seo.crumb, to: route.path }] : [])
  ]
})
</script>

<template>
  <LearnLessonShell :lesson="lesson" :number="number" :current="current">
    <div v-if="current === 'intro'" class="learn-screen">
      <div class="learn-plate">
        <div class="learn-plate__picture" v-html="learnPicture(intro.picture)" />
      </div>
      <div class="learn-screen__text">
        <h1 class="learn-screen__title">{{ intro.title }}</h1>
        <p class="learn-screen__sentence">{{ intro.sentence }}</p>
        <section class="app-card learn-card" aria-labelledby="learn-route-heading">
          <h2 id="learn-route-heading" class="learn-card__title">這堂課怎麼算・{{ steps.length }} 步，約 {{ intro.minutes }} 分鐘</h2>
          <div class="learn-screen__route" v-html="learnPicture(intro.route)" />
        </section>
        <div class="learn-nav">
          <NuxtLink :to="learnLessonPath(lesson.slug, 1)" class="el-button el-button--primary learn-nav__next">開始</NuxtLink>
        </div>
      </div>
    </div>

    <div v-else-if="step" class="learn-screen">
      <figure class="learn-plate">
        <figcaption class="learn-plate__caption">{{ step.caption }}</figcaption>
        <div class="learn-plate__picture" v-html="learnPicture(step.picture)" />
      </figure>
      <div class="learn-screen__text">
        <p class="learn-screen__count">第 {{ current }} 步，共 {{ steps.length }} 步</p>
        <h1 class="learn-screen__title">{{ step.title }}</h1>
        <p class="learn-screen__sentence">{{ step.sentence }}</p>
        <details v-if="step.more" class="app-disclosure learn-screen__more">
          <summary>{{ step.more.question }}</summary>
          <p>{{ step.more.answer }}</p>
        </details>
        <div class="app-card learn-terms">
          <div v-for="term in step.terms" :key="term.name" class="learn-term">
            <span class="learn-term__lead">{{ term.lead }}</span>
            <span class="learn-term__name">{{ term.name }} {{ term.value }}</span>
            <span v-if="term.note" class="learn-term__note">{{ term.note }}</span>
          </div>
        </div>
        <div class="learn-nav">
          <NuxtLink :to="prevPath!" class="el-button learn-nav__prev">上一步</NuxtLink>
          <NuxtLink :to="nextPath!" class="el-button el-button--primary learn-nav__next">{{ current === steps.length ? '看小結' : '下一步' }}</NuxtLink>
        </div>
      </div>
    </div>

    <div v-else class="learn-screen learn-screen--recap">
      <h1 class="learn-screen__title">{{ recap.title }}</h1>
      <section class="app-card learn-card" aria-labelledby="learn-path-heading">
        <h2 id="learn-path-heading" class="learn-card__title">這堂課走過的路</h2>
        <ol class="learn-path">
          <li v-for="item in recap.path" :key="item.term" class="learn-path__item">
            <span class="learn-path__icon" v-html="learnPathIcon(item.icon)" />
            <span class="learn-path__label">{{ item.label }}</span>
            <span class="learn-path__value"><strong>{{ item.value }}</strong>{{ item.term }}</span>
          </li>
        </ol>
      </section>
      <section class="app-card learn-card" aria-labelledby="learn-quiz-heading">
        <h2 id="learn-quiz-heading" class="learn-card__title">考考你</h2>
        <p class="learn-quiz__question">{{ quiz.question }}</p>
        <div class="learn-quiz__options">
          <button
            v-for="(option, index) in quiz.options"
            :key="option.text"
            type="button"
            class="learn-quiz__option"
            :class="{ 'is-correct': picked === index && option.correct, 'is-wrong': picked === index && !option.correct }"
            :aria-pressed="picked === index"
            @click="picked = index"
          >
            {{ option.text }}
          </button>
        </div>
        <p class="learn-quiz__feedback" aria-live="polite">{{ feedback }}</p>
      </section>
      <div class="learn-nav learn-nav--stack">
        <NuxtLink v-if="nextLesson" :to="learnLessonPath(nextLesson.slug)" class="el-button el-button--primary learn-nav__next">下一堂：{{ nextLesson.title }}</NuxtLink>
        <NuxtLink :to="REAL_COMPANY" :class="nextLesson ? 'learn-nav__link' : 'el-button el-button--primary learn-nav__next'">用一家真的公司看這些數字</NuxtLink>
        <NuxtLink v-if="!nextLesson" to="/learn" class="learn-nav__link">回新手專區</NuxtLink>
      </div>
    </div>
  </LearnLessonShell>
</template>

<style scoped>
.learn-screen {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 16px;
}

.learn-screen__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
}

/* 插畫的底板：固定的淺色，不跟深色模式換。插畫用自己的一組顏色畫在淺底上（app/utils/learn-pictures.ts），同公司 logo 的白底、
   QR 碼的白色方塊；底板上的字也就固定深色 */
.learn-plate {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 16px 16px 12px;
  border-radius: 16px;
  background: #efe8da;
  color-scheme: light;
}

.learn-plate__caption {
  color: #66686d;
  font-size: 0.8125rem;
}

.learn-plate__picture {
  width: 100%;
  max-width: 326px;
}

.learn-plate__picture :deep(svg),
.learn-screen__route :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
}

.learn-screen__count {
  display: none;
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

.learn-screen__title {
  margin: 0;
  font-size: 1.375rem;
  line-height: 1.4;
  font-weight: 700;
  text-wrap: balance;
}

.learn-screen__sentence {
  margin: 0;
  font-size: 1rem;
  line-height: 1.7;
}

/* 路線圖在卡片裡（畫布 C1-0）。插畫的顏色是給淺底畫的（深咖啡外框、深灰字），深色模式的卡片是深色，所以那時給它一塊同底板的淺色 */
.learn-screen__route {
  max-width: 326px;
  margin: 0 auto;
  border-radius: 12px;
}

html.dark .learn-screen__route {
  padding: 8px 0 4px;
  background: #efe8da;
}

.learn-screen__more {
  margin: -4px 0;
}

.learn-screen__more > summary {
  color: var(--el-color-primary-dark-2);
}

.learn-screen__more > p {
  margin: 0 0 8px;
  line-height: 1.7;
}

/* 名詞卡：左邊那一句、右邊名詞與數字；有補充的一行寫在名詞底下。同一步兩個名詞是同一張卡的兩列，中間一條分隔線 */
.learn-terms {
  padding: 0 16px;
}

.learn-term {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  column-gap: 12px;
  padding: 12px 0;
}

.learn-term + .learn-term {
  border-top: 1px solid var(--app-divider);
}

.learn-term__lead {
  color: var(--el-text-color-regular);
  font-size: 0.875rem;
}

.learn-term__name {
  color: var(--el-color-primary-dark-2);
  font-size: 1.125rem;
  font-weight: 700;
  text-align: right;
}

/* 補充那一行跨兩欄、靠右：只放在右欄的話，它比名詞寬，會把右欄撐大，左邊那一句被擠成兩行（第 6 步「股東開店拿出的錢，叫／做」） */
.learn-term__note {
  grid-column: 1 / -1;
  color: var(--el-text-color-secondary);
  font-size: 0.8125rem;
  text-align: right;
}

/* 上一步／下一步：手機貼在畫面底部（內容短時靠 margin-top: auto 推到底，長時 sticky 跟著畫面），底下留給 home indicator 與鍵盤；
   Cookie 說明在的時候停在它上面（同全站貼底的元件，--app-consent-height），不然按鈕被蓋住 */
.learn-nav {
  position: sticky;
  bottom: var(--app-consent-height, 0px);
  display: flex;
  gap: 8px;
  margin: auto -16px 0;
  padding: 12px 16px calc(16px + var(--app-bottom-inset));
  background: var(--el-bg-color-page);
}

.learn-nav .el-button {
  min-height: 48px;
  margin: 0;
  font-size: 1rem;
}

.learn-nav__prev {
  flex: none;
  width: 6.5rem;
}

.learn-nav__next {
  flex: 1;
}

.learn-nav--stack {
  flex-direction: column;
  align-items: stretch;
}

.learn-nav__link {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  color: var(--el-color-primary-dark-2);
  text-decoration: underline;
  text-underline-offset: 3px;
}

/* 小結 */
.learn-card {
  padding: 16px;
}

.learn-card__title {
  margin: 0 0 12px;
  color: var(--el-text-color-regular);
  font-size: 0.9375rem;
  font-weight: 700;
}

.learn-path {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.learn-path__item {
  position: relative;
  display: grid;
  grid-template-columns: 32px 5rem 1fr;
  align-items: center;
  gap: 12px;
}

/* 串起圖示的線：從這個圖示的中心畫到下一列（列距 14px） */
.learn-path__item:not(:last-child)::before {
  content: '';
  position: absolute;
  top: 50%;
  bottom: calc(-50% - 14px);
  left: 15px;
  width: 2px;
  background: var(--app-track-bg);
}

.learn-path__icon {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--el-card-bg-color);
}

html.dark .learn-path__icon {
  background: #efe8da;
}

.learn-path__label {
  color: var(--el-text-color-regular);
}

.learn-path__value {
  display: flex;
  flex-direction: column;
  color: var(--el-text-color-secondary);
  font-size: 0.8125rem;
}

.learn-path__value strong {
  color: var(--el-text-color-primary);
  font-size: 1rem;
}

.learn-quiz__question {
  margin: 0 0 12px;
  font-weight: 700;
}

.learn-quiz__options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.learn-quiz__option {
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: var(--el-border-radius-base);
  background: var(--el-fill-color-blank);
  color: var(--el-text-color-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.learn-quiz__option:hover {
  border-color: var(--el-color-primary);
}

.learn-quiz__option:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.learn-quiz__option.is-correct {
  border-color: var(--el-color-success);
  border-width: 2px;
}

.learn-quiz__option.is-wrong {
  border-color: var(--el-color-danger);
  border-width: 2px;
}

/* 留一行的高度：選了才出現的那一句不推動下面的按鈕 */
.learn-quiz__feedback {
  min-height: 1.7em;
  margin: 12px 0 0;
  line-height: 1.7;
}

@media (min-width: 768px) {
  .learn-screen:not(.learn-screen--recap) {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    align-items: center;
    gap: 48px;
  }

  .learn-screen--recap {
    width: 100%;
    max-width: 560px;
    margin: 0 auto;
  }

  .learn-plate {
    padding: 28px 24px 24px;
  }

  .learn-plate__picture {
    max-width: 440px;
  }

  .learn-screen__count {
    display: block;
  }

  .learn-screen__title {
    font-size: 2rem;
  }

  .learn-screen__sentence {
    font-size: 1.0625rem;
  }

  .learn-nav {
    position: static;
    margin: 12px 0 0;
    padding: 0;
    background: none;
  }
}
</style>
