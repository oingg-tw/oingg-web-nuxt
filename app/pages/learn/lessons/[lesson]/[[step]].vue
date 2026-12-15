<script setup lang="ts">
// 新手專區一堂課的每一個畫面（2026-12-04，設計畫布 v3，使用者「開工吧」）：開場、第 1～N 步、小結共用這一頁，網址
// /learn/lessons/{課}、/learn/lessons/{課}/{第幾步}、/learn/lessons/{課}/recap。每一步一個網址：手機的上一頁鍵回到上一步，
// 每一步教的名詞（營收、毛利率…）也各是一頁。畫面與文字都在 shared/utils/learn-lessons.ts，這一頁只排版。
// 手機一步一個畫面、不捲動（畫布的規則）：標題、圖、一句說明、點開才出現的問題、名詞卡，按鈕貼在畫面底部；電腦版標題橫跨上方，
// 下面圖在左、字在右（2026-12-05 起標題在圖的上面，見 .learn-screen__head）。
definePageMeta({ layout: 'bare', key: route => route.fullPath })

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
// 同一堂其他步驟的標題：疊在這一步標題的同一格、看不見，那一格就有這堂最高的標題那麼高（見 .learn-screen__sizer）
const otherTitles = step ? steps.filter(item => item !== step).map(learnStepTitle) : []
// 上一步：第 1 步回開場，小結回最後一步（2026-12-07 補，使用者：「到了看小結以後 似乎沒有按鈕回去？ 這個UIUX合理嗎？」）
const prevPath = typeof current === 'number' ? (current === 1 ? learnLessonPath(lesson.slug) : learnLessonPath(lesson.slug, current - 1)) : current === 'recap' ? learnLessonPath(lesson.slug, steps.length) : null
const nextPath = typeof current === 'number' ? learnLessonPath(lesson.slug, current === steps.length ? 'recap' : current + 1) : null
// 小結之後：有下一堂就去下一堂，最後一堂回新手專區（七堂讀完的收尾在那裡）。另一個連結是換成真的公司看：第 1 堂是配息從哪來，
// 其他堂是對照頁（這堂的名詞，巷口咖啡和台積電並排，可以換一家）
const nextLesson = LEARN_LESSONS.slice(number).find(item => item.steps) ?? null
// 開場的「這堂課怎麼算」就是小結「這堂課走過的路」那幾站，還沒有數字：同一組圖示、同樣的名稱，開頭看路線，結尾看路線上的答案。
// 只有每一站都畫了圖示的課才有（第 1 堂）；其他堂開場只寫幾步、幾分鐘
const stops = recap.path.every(item => item.icon) ? recap.path : null
const realLink = learnRealPath(lesson.slug)

// 走到小結就算讀完這一堂（首頁的「讀完了／接下來」）。cookie 在伺服器那一刻就寫，首頁第一個畫面就照它畫
const finished = useCookie<string[]>(LEARN_PROGRESS_COOKIE, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', default: () => [] })
if (current === 'recap' && !finished.value.includes(lesson.slug)) finished.value = [...finished.value, lesson.slug]

// 數字跟單位不拆到兩行（「看每 100／元一年賺回多少」）：畫面上的空格都換成不換行的空格
const keep = (text: string) => text.replaceAll(' ', '\u00A0')
// 說明句、點開的回答、名詞與小測驗的文字：「萬元」這種兩個字的單位，中間也不斷（U+2060；第 5 堂的「56 萬／元」在 390 寬斷開過，2026-12-09）。
// 標題有 keep-all 本來就不會斷，不加，看不見的字也就不會跑進 h1；按鈕與點開的問題也不加，語音操控照名稱比對，只用 keep
const keepUnit = (text: string) => keep(text).replace(/萬(?=[元股杯])/g, '萬\u2060')

// 考考你：沒有分數，選了就說對不對、錯在哪（畫布的規則）
const picked = ref<number | null>(null)
const quiz = recap.quiz
const feedback = computed(() => (picked.value === null ? '' : quiz.options[picked.value]!.feedback))

const lessonLabel = `第 ${number} 堂`
// 標題連品牌（｜安盈選股，5 字）最多 32 字（check-hub-pages）：大標題就是這個問句，後面接第幾堂；名詞長到放不下就只寫問句
const stepSeoTitle = (item: LearnStep) => {
  const full = `${learnStepTitle(item)}新手專區${lessonLabel}`
  return cjkWidth(full) <= 27 ? full : learnStepTitle(item)
}
const seo = current === 'intro'
  ? { title: `新手專區${lessonLabel}：${intro.title}`, description: `${intro.sentence}這堂課 ${steps.length} 步、約 ${intro.minutes} 分鐘，看${steps.map(item => item.label).join('、')}，每一步一張圖。`, crumb: null }
  : current === 'recap'
    ? { title: `${lessonLabel}小結：${recap.title}`, description: `${recap.title}。這堂課走過的路：${recap.path.map(item => `${item.label} ${item.value}（${item.term}）`).join('、')}，最後用一題考考你。`, crumb: '小結' }
    : {
        title: stepSeoTitle(step!),
        description: `${learnStepTitle(step!)}${step!.sentence.replaceAll('\n', '')}${step!.terms.map(term => `${term.lead}${term.name}${term.value ? `：${term.value}` : ''}`).join('；')}。新手專區${lessonLabel}，用一家假設的咖啡廳看懂財報。`,
        crumb: `第 ${current} 步`
      }
// 描述 60～90 字（check-hub-pages）：兩個名詞的那一步會超過，從句子的邊界截
// 麵包屑只給搜尋引擎（結構化資料）：2026-12-07 回到課程自己的圖層，畫面上不放（12-06 用網站版面時電腦在標題下面有一行），在哪一步看課程列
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
    <div v-if="current === 'intro'" class="learn-screen learn-screen--intro">
      <div class="learn-screen__head">
        <h1 class="learn-screen__title">{{ keep(intro.title) }}</h1>
      </div>
      <div class="learn-plate app-keep-colors">
        <div class="learn-plate__picture" v-html="learnPicture(intro.picture)" />
      </div>
      <div class="learn-screen__text">
        <p class="learn-screen__sentence">{{ keepUnit(intro.sentence) }}</p>
        <section v-if="stops" class="app-card learn-card" aria-labelledby="learn-route-heading">
          <div class="learn-card__head">
            <h2 id="learn-route-heading" class="learn-card__title">這堂課怎麼算</h2>
            <p class="learn-card__meta">{{ steps.length }} 步，約 {{ intro.minutes }} 分鐘</p>
          </div>
          <ol class="learn-route">
            <li v-for="stop in stops" :key="stop.label" class="learn-route__stop">
              <span class="learn-tile app-keep-colors" v-html="learnPathIcon(stop.icon!)" />
              {{ stop.label }}
            </li>
          </ol>
        </section>
        <p v-else class="learn-screen__meta">{{ steps.length }} 步，約 {{ intro.minutes }} 分鐘</p>
        <div class="learn-nav">
          <NuxtLink :to="learnLessonPath(lesson.slug, 1)" class="el-button el-button--primary learn-nav__next">開始</NuxtLink>
        </div>
      </div>
    </div>

    <div v-else-if="step" class="learn-screen">
      <div class="learn-screen__head">
        <div class="learn-screen__titles">
          <h1 class="learn-screen__title">{{ keep(learnStepTitle(step)) }}</h1>
          <span v-for="other in otherTitles" :key="other" class="learn-screen__title learn-screen__sizer" aria-hidden="true" :data-title="keep(other)" />
        </div>
      </div>
      <figure class="learn-plate app-keep-colors">
        <figcaption class="learn-plate__caption">{{ step.caption }}</figcaption>
        <div class="learn-plate__picture" v-html="learnPicture(step.picture)" />
      </figure>
      <div class="learn-screen__text">
        <p class="learn-screen__sentence">{{ keepUnit(step.sentence) }}</p>
        <details v-if="step.more" class="app-disclosure learn-screen__more">
          <summary>{{ keep(step.more.question) }}</summary>
          <p>{{ keepUnit(step.more.answer) }}</p>
        </details>
        <div class="app-card learn-terms">
          <div v-for="term in step.terms" :key="term.name" class="learn-term">
            <span class="learn-term__lead">{{ term.lead }}</span>
            <span class="learn-term__name">{{ keepUnit(term.value ? `${term.name} ${term.value}` : term.name) }}</span>
            <span v-if="term.note" class="learn-term__note">{{ keepUnit(term.note) }}</span>
          </div>
        </div>
        <div class="learn-nav">
          <NuxtLink :to="prevPath!" class="el-button learn-nav__prev">上一步</NuxtLink>
          <NuxtLink :to="nextPath!" class="el-button el-button--primary learn-nav__next">{{ current === steps.length ? '看小結' : '下一步' }}</NuxtLink>
        </div>
      </div>
    </div>

    <div v-else class="learn-screen learn-screen--recap">
      <div class="learn-screen__head">
        <h1 class="learn-screen__title">{{ keep(recap.title) }}</h1>
      </div>
      <section class="app-card learn-card learn-recap__path" aria-labelledby="learn-path-heading">
        <h2 id="learn-path-heading" class="learn-card__title">這堂課走過的路</h2>
        <ol class="learn-path" :class="{ 'learn-path--tiles': stops }">
          <li v-for="item in recap.path" :key="item.term" class="learn-path__item">
            <span v-if="stops" class="learn-tile app-keep-colors" v-html="learnPathIcon(item.icon!)" />
            <span v-else class="learn-path__dot" />
            <span class="learn-path__label">{{ item.label }}</span>
            <span class="learn-path__value"><span class="learn-path__term">{{ item.term }}</span><strong>{{ item.value }}</strong></span>
          </li>
        </ol>
      </section>
      <section class="app-card learn-card learn-recap__quiz" aria-labelledby="learn-quiz-heading">
        <h2 id="learn-quiz-heading" class="learn-card__title">考考你</h2>
        <p class="learn-quiz__question">{{ keepUnit(quiz.question) }}</p>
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
            <span class="learn-tile learn-quiz__mark app-keep-colors" aria-hidden="true">{{ String.fromCharCode(65 + index) }}</span>
            <span>{{ keep(option.text) }}</span>
          </button>
        </div>
        <p class="learn-quiz__feedback" aria-live="polite">{{ keepUnit(feedback) }}</p>
      </section>
      <div class="learn-nav learn-nav--wrap learn-recap__nav">
        <NuxtLink :to="prevPath!" class="el-button learn-nav__prev">上一步</NuxtLink>
        <NuxtLink v-if="nextLesson" :to="learnLessonPath(nextLesson.slug)" class="el-button el-button--primary learn-nav__next">下一堂：<wbr>{{ nextLesson.title }}</NuxtLink>
        <NuxtLink v-if="!nextLesson" to="/learn" class="el-button el-button--primary learn-nav__next">回新手專區</NuxtLink>
        <NuxtLink v-if="realLink" :to="realLink" class="learn-nav__link">用一家真的公司看這些數字</NuxtLink>
      </div>
    </div>
  </LearnLessonShell>
</template>

<style scoped>
/* 手機 12px：2026-12-06 用網站版面時（加了頁首與底部列）為了一個畫面省下來的，回到圖層後照留 */
.learn-screen {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
}

.learn-screen__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
}

/* 標題在圖的上面（2026-12-05，使用者走過一遍之後定的：標題就是這一步的結論，先讀到它才知道圖裡要看哪裡；螢幕閱讀器也先讀到標題）。
   標題貼著圖。同一堂每一步的圖要停在同一個位置（杯子一層層倒掉的連續感）：這一堂其他步驟的標題疊在同一格、看不見，
   那一格就有最高的那個標題那麼高。手機 390 寬每個標題都是一行，就只佔一行；更窄的手機有標題折成兩行，才佔兩行。
   佔位的字寫在 data-title、用 ::before 畫：不是頁面的文字，搜尋引擎與螢幕閱讀器都不會讀到 */
.learn-screen__titles {
  display: grid;
  align-items: end;
}

.learn-screen__titles > * {
  grid-area: 1 / 1;
}

.learn-screen__sizer {
  visibility: hidden;
}

.learn-screen__sizer::before {
  content: attr(data-title);
}

/* 插畫的底板：固定的淺色，不跟深色模式換。插畫用自己的一組顏色畫在淺底上（app/utils/learn-pictures.ts），同公司 logo 的白底、
   QR 碼的白色方塊；底板上的字也就固定深色 */
.learn-plate {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 12px 16px 10px;
  border-radius: 16px;
  background: #efe8da;
  color-scheme: light;
}

.learn-plate__caption {
  color: #66686d;
  font-size: 0.8125rem;
}

/* 手機最寬 300px（2026-12-06 用網站版面時，第 1 堂第 6 步點開問題要省回這 20px 才是一個畫面；原本 326px。回到圖層後照留） */
.learn-plate__picture {
  width: 100%;
  max-width: 300px;
}

.learn-plate__picture :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
}

/* 路線（第 1 堂開場的「這堂課怎麼算」，2026-12-05 重畫；使用者：「圖例說明有點醜」）：原本是一張 SVG，四個圖示大小、粗細、高低都不一樣，
   字也畫在圖裡，深色模式還要在深色卡片裡再墊一塊淺色。現在每一站是一塊一樣大的小底板（.learn-tile）放圖示，名稱是網頁的字：
   四站平分卡片的寬度，站與站之間一個箭頭，對齊小底板的中線 */
.learn-route {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  max-width: 24rem;
  margin: 0 auto;
  padding: 0;
  list-style: none;
}

.learn-route__stop {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-regular);
  font-size: 0.9375rem;
  text-align: center;
}

.learn-route__stop + .learn-route__stop::before {
  content: '';
  position: absolute;
  top: 24px;
  left: 0;
  width: 7px;
  height: 7px;
  border-top: 2px solid #b5a88c;
  border-right: 2px solid #b5a88c;
  transform: translate(-70%, -50%) rotate(45deg);
}

/* 圖示的小底板：跟插畫的大底板同一個固定淺色（圖示的顏色是給淺底畫的），深淺色主題都一樣。開場的路線與小結「這堂課走過的路」共用 */
.learn-tile {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: #efe8da;
}

.learn-tile :deep(svg) {
  width: 30px;
  height: 30px;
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

/* 標題、說明句與上一步／下一步的樣式在 LearnLessonShell（「換成真的公司」那一頁也用） */

/* 第 2 堂起的開場沒有路線圖，只寫幾步、幾分鐘 */
.learn-screen__meta {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

/* 名詞卡：左邊那一句、右邊名詞與數字；有補充的一行寫在名詞底下。同一步兩個名詞是同一張卡的兩列，中間一條分隔線。
   一列放不下時（「這個倍數，叫做」＋「營業現金流對淨利比 1.2 倍」在 390 寬），名詞整個換到下一列靠右，左邊那一句不被擠成兩行 */
.learn-terms {
  padding: 0 16px;
}

.learn-term {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 12px;
  padding: 10px 0;
}

.learn-term + .learn-term {
  border-top: 1px solid var(--app-divider);
}

.learn-term__lead {
  color: var(--el-text-color-regular);
  font-size: 0.875rem;
}

.learn-term__name {
  margin-left: auto;
  color: var(--el-color-primary-dark-2);
  font-size: 1.125rem;
  font-weight: 700;
  text-align: right;
}

/* 補充那一行自己一列、靠右：跟名詞放在一起的話，它比名詞寬，左邊那一句被擠成兩行（第 1 堂第 6 步「股東開店拿出的錢，叫／做」） */
.learn-term__note {
  flex-basis: 100%;
  color: var(--el-text-color-secondary);
  font-size: 0.8125rem;
  text-align: right;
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

/* 標題右邊再寫一件事（路線卡片的「7 步，約 4 分鐘」）：放不下就折到下一行 */
.learn-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0 12px;
  margin-bottom: 12px;
}

.learn-card__head .learn-card__title {
  margin: 0;
}

.learn-card__meta {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 0.8125rem;
}

.learn-path {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 每一列前面那一格：第 1 堂是圖示的小底板（40px，跟開場的路線同一組），第 2 堂起是一個點（32px）。
   一站一行（2026-12-08，使用者說小結「看起來就像歪掉，留白很莫名」，看過三案選甲）：圖示、名稱、右邊「名詞 數字」對在同一條線上，
   跟每一步的名詞卡同一種讀法；原本名稱對在右邊兩行字的中間，數字靠左擠在一起。窄到放不下時數字折到名詞底下、靠右 */
.learn-path__item {
  position: relative;
  display: grid;
  grid-template-columns: var(--learn-path-mark, 32px) auto 1fr;
  align-items: center;
  gap: 12px;
}

.learn-path--tiles {
  --learn-path-mark: 40px;
}

/* 串起每一列的線：從這一格的中心畫到下一列（列距 14px），被下一列的小底板或點蓋住 */
.learn-path__item:not(:last-child)::before {
  content: '';
  position: absolute;
  top: 50%;
  bottom: calc(-50% - 14px);
  left: calc(var(--learn-path-mark, 32px) / 2 - 1px);
  width: 2px;
  background: var(--app-track-bg);
  /* 線和底下的點都是用底色畫的，Windows 高對比會整個拿掉 */
  forced-color-adjust: none;
}

.learn-path .learn-tile {
  width: 40px;
  height: 40px;
  border-radius: 10px;
}

.learn-path .learn-tile :deep(svg) {
  width: 26px;
  height: 26px;
}

/* 第 2 堂起的小結沒有小圖，一個點串起每一列 */
.learn-path__dot {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--el-card-bg-color);
}

.learn-path__dot::after {
  content: '';
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--el-color-primary);
  forced-color-adjust: none;
}

.learn-path__label {
  color: var(--el-text-color-regular);
}

.learn-path__value {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: baseline;
  column-gap: 8px;
  color: var(--el-text-color-secondary);
  font-size: 0.8125rem;
  text-align: right;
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

/* 選項是一列：A、B 放在小方塊裡，沒有外框（2026-12-08，使用者看了九種選了辛：原本是白底細框的長方形，電腦版兩欄拉得很寬，
   「沒有標選項號碼的狀況下，電腦版看起來哪裡怪怪的，很不像選項」）。方塊沿用「走過的路」的 .learn-tile，同一頁同一種方塊、同一個底色 */
.learn-quiz__option {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 44px;
  padding: 2px 0;
  border: 0;
  border-radius: var(--el-border-radius-base);
  background: none;
  color: var(--el-text-color-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

/* .learn-tile 的底色淺色、深色主題都一樣淺，字跟插圖的線同一個深色 */
.learn-quiz__mark {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  color: #4d3b26;
  font-weight: 700;
}

@media (hover: hover) {
  .learn-quiz__option:hover .learn-quiz__mark {
    box-shadow: inset 0 0 0 2px var(--el-color-primary);
  }
}

.learn-quiz__option:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

/* 選了方塊填滿，選對綠、選錯紅；字用卡片的底色，淺色主題是白字、深色主題是深字，兩邊的對比都夠 */
.learn-quiz__option.is-correct .learn-quiz__mark {
  background: var(--el-color-success);
  color: var(--el-fill-color-blank);
}

.learn-quiz__option.is-wrong .learn-quiz__mark {
  background: var(--el-color-danger);
  color: var(--el-fill-color-blank);
}

/* 留一行的高度：選了才出現的那一句不推動下面的按鈕 */
.learn-quiz__feedback {
  min-height: 1.7em;
  margin: 12px 0 0;
  line-height: 1.7;
}

@media (min-width: 768px) {
  /* 圖與字等寬等高（2026-12-06 方案 A）：原本圖佔 1.15 份、字那欄跟著字量垂直置中，左邊一大塊、右邊一小欄，每一步按鈕的位置都不同。
     兩欄一樣寬，字那欄拉到跟圖一樣高，按鈕貼在底下、對齊圖的下緣 */
  .learn-screen:not(.learn-screen--recap) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-areas: 'head head' 'plate text';
    align-content: start;
    align-items: stretch;
    column-gap: 48px;
    row-gap: 20px;
  }

  .learn-screen__head {
    grid-area: head;
  }

  .learn-screen:not(.learn-screen--recap) > .learn-plate {
    grid-area: plate;
  }

  .learn-screen:not(.learn-screen--recap) > .learn-screen__text {
    grid-area: text;
  }

  .learn-screen__text > .learn-nav {
    margin-top: auto;
  }

  /* 開場的圖框被拉到跟右欄一樣高時，插圖在框裡垂直置中；每一步的圖不這樣做：同一堂每一步的圖要停在同一個位置 */
  .learn-screen--intro > .learn-plate {
    justify-content: center;
  }

  /* 小結在電腦上一欄、每一塊用滿寬度（2026-12-08 甲；原本兩欄，左邊那張卡被拉到跟右欄一樣高，四站縮在左上角，使用者：「留白很莫名」）。
     別人的做法是同一排步驟窄的時候直排、寬的時候橫排（Material Design 的 stepper、Ant Design 的 Steps）：這堂課走過的路四站橫排，
     跟開場「這堂課怎麼算」同一排；考考你兩個選項並排；按鈕在右下，換成真的公司那一行在左邊。1280×720 放得下 */
  .learn-screen--recap {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .learn-path {
    flex-direction: row;
    gap: 0;
  }

  .learn-path__item {
    flex: 1 1 0;
    grid-template-columns: 1fr;
    justify-items: center;
    row-gap: 6px;
    text-align: center;
  }

  .learn-path__value {
    justify-content: center;
  }

  /* 串起每一站的線改成橫的：從這一格的中心畫到下一站的中心，被下一站的小底板或點蓋住 */
  .learn-path__item:not(:last-child)::before {
    top: calc(var(--learn-path-mark, 32px) / 2 - 1px);
    bottom: auto;
    left: 50%;
    width: 100%;
    height: 2px;
  }

  .learn-quiz__options {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .learn-recap__nav {
    flex-wrap: nowrap;
    align-items: center;
  }

  .learn-recap__nav .learn-nav__link {
    flex-basis: auto;
    order: -1;
    margin-right: auto;
  }

  .learn-recap__nav .learn-nav__next {
    flex: 0 0 auto;
    min-width: 18rem;
  }

  .learn-plate {
    padding: 28px 24px 24px;
  }

  /* 480px（2026-12-07 方案 C）：網站頁首與麵包屑拿掉以後高度夠，1280×720 一步也放得下（原本 440px） */
  .learn-plate__picture {
    max-width: 480px;
  }

}
</style>
