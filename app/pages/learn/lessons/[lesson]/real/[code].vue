<script setup lang="ts">
// 新手專區：小結之後「換成真的公司」（2026-12-05，使用者照新手的眼光走過一遍之後定的；設計畫布 v5
// https://claude.ai/artifact/7D21oGtTBZbtUK2iU6wucQ）。網址 /learn/lessons/{課}/real/{代號}，預設台積電，可以換一家。
// 原本小結直接連到那家公司某一個指標的頁面：那一頁第一句是「單季…、近四季…」，課程沒教過；一堂教三、四個名詞，也只連到一個。
// 這一頁把這堂課的名詞跟巷口咖啡並排，一句話講清楚數字底下寫的期間，每一列再連到那個數字的歷年頁面。
// 數字跟個股頁同一個來源（/api/learn/real，伺服器一次讀好），這一頁只排版。不給搜尋引擎收錄：內容很薄，每家公司一頁
definePageMeta({ layout: 'bare', key: route => route.fullPath })

const route = useRoute()
const code = computed(() => String(route.params.code))
const found = findLearnLesson(String(route.params.lesson))
if (!found?.recap?.realRows || !/^\d{4}$/.test(code.value)) throw createError({ statusCode: 404, statusMessage: '找不到這一頁', fatal: true })
const lesson: LearnLesson = found
const rows = found.recap.realRows
const number = LEARN_LESSONS.indexOf(lesson) + 1
const nextLesson = LEARN_LESSONS.slice(number).find(item => item.steps) ?? null

// 公司名稱與數字一起等到了才換頁：這一頁沒有讀取中的樣子，資料晚到不會把版面往下推
const [{ data: profile }, { data, error, refresh }] = await Promise.all([
  useCompanyProfile(code),
  useFetch<{ cells: LearnRealCell[] }>(() => `/api/learn/real/${lesson.slug}/${code.value}`, { key: () => `learn-real-${lesson.slug}-${code.value}` })
])
if (!profile.value) throw createError({ statusCode: 404, statusMessage: '找不到這家公司', fatal: true })
const name = computed(() => profile.value?.shortName ?? profile.value?.name ?? code.value)
// 讀不到的時候不寫「沒有」，交給全站的讀取失敗提示（它會自動重讀）；那一欄先空著
watchLoadFailure(() => `learn-real:${lesson.slug}:${code.value}`, () => error.value, refresh)

// 數字的寫法跟個股頁一樣（四位有效數字）；單位前面空一格，同課裡的「25 倍」
const cells = computed(() => rows.map((row, index) => {
  const cell = data.value?.cells[index]
  if (!cell || cell.value === null) return { ...row, text: '－', note: cell ? nullReasonShortText(cell.nullReason) : '' }
  const text = formatSignificantDigits(cell.value, 4)
  return { ...row, text: row.unit === '%' ? `${text}%` : `${text} ${row.unit}`, note: cell.period ?? '' }
}))
// 「近四季」只在有這種數字的課才解釋
const hasTrailing = rows.some(row => 'metric' in row.source && row.source.timeframe === 'TTM')

const lessonLabel = `第 ${number} 堂`
// 麵包屑只給搜尋引擎（2026-12-07 回到課程自己的圖層，畫面上不放）
useHubPageSeo({
  title: computed(() => `${lessonLabel}換成${name.value}：${rows[0]!.term}等 ${rows.length} 個數字`),
  description: computed(() => `新手專區${lessonLabel}「${lesson.title}」教的${rows.map(row => row.term).join('、')}，巷口咖啡的數字和${name.value}（${code.value}）的並排。`),
  path: route.path,
  noindex: true,
  breadcrumbs: [
    { label: '首頁', to: '/' },
    { label: '新手專區', to: '/learn' },
    { label: `${lessonLabel}：${lesson.title}`, to: learnLessonPath(lesson.slug) },
    { label: '真的公司', to: route.path }
  ]
})
</script>

<template>
  <LearnLessonShell :lesson="lesson" :number="number" current="real">
    <div class="learn-real">
      <div class="learn-screen__head">
        <h1 class="learn-screen__title">把巷口咖啡換成{{ name }}</h1>
      </div>
      <p class="learn-screen__sentence">
        真的公司每三個月公布一次財報，數字底下寫的是它算到哪一段時間。<template v-if="hasTrailing">「近四季」就是最近一年，跟課裡的「一年」同一個意思。</template>
      </p>
      <div class="learn-real__compare">
      <SharedTable :label="`${lessonLabel}的數字：巷口咖啡與${name}`" table-class="learn-real__table" :scrollable="false">
        <thead>
          <tr>
            <th scope="col">{{ lessonLabel }}的數字</th>
            <th scope="col" class="seo-table__num">巷口咖啡</th>
            <th scope="col" class="seo-table__num">{{ name }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="cell in cells" :key="cell.term">
            <th scope="row"><NuxtLink :to="`/stock/${code}/${cell.page}`">{{ cell.term }}</NuxtLink></th>
            <td class="seo-table__num">{{ cell.shop }}</td>
            <td class="seo-table__num learn-real__value">
              <strong>{{ cell.text }}</strong>
              <span v-if="cell.note" class="learn-real__period">{{ cell.note }}</span>
            </td>
          </tr>
        </tbody>
      </SharedTable>
      </div>
      <p class="learn-real__hint">點名詞，看{{ name }}這個數字歷年的變化。</p>
      <LearnCompanyPicker class="learn-real__picker" :current="`${name} ${code}`" :to="picked => learnRealPath(lesson.slug, picked)" />
      <!-- 回去的按鈕跟每一步的上一步同一個位置（2026-12-07，原本是下一堂底下的一行字） -->
      <div class="learn-nav learn-real__nav">
        <NuxtLink :to="learnLessonPath(lesson.slug, 'recap')" class="el-button learn-nav__prev">回小結</NuxtLink>
        <NuxtLink v-if="nextLesson" :to="learnLessonPath(nextLesson.slug)" class="el-button el-button--primary learn-nav__next">下一堂：<wbr>{{ nextLesson.title }}</NuxtLink>
        <NuxtLink v-else to="/learn" class="el-button el-button--primary learn-nav__next">回新手專區</NuxtLink>
      </div>
    </div>
  </LearnLessonShell>
</template>

<style scoped>
/* 手機 12px：第 1 堂的對照頁有五列（2026-12-06 起，原本連配息從哪來），當時加上網站頁首與底部列要省這幾 px 才是一個畫面 */
.learn-real {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
}

/* 名詞那一欄吃掉剩下的寬度，兩欄數字照內容寬；長的名詞（營業現金流對淨利比）可以折行 */
.learn-real :deep(.learn-real__table) {
  width: 100%;
}

.learn-real :deep(.learn-real__table th[scope='row']) {
  font-weight: 400;
  white-space: normal;
}

/* 真的公司的數字比巷口咖啡的醒目；期間寫在數字底下，小一號 */
.learn-real__value strong {
  display: block;
  color: var(--el-color-primary-dark-2);
  font-size: 1.0625rem;
}

.learn-real__period {
  display: block;
  color: var(--el-text-color-secondary);
  font-size: 0.8125rem;
}

.learn-real__hint {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 0.875rem;
}

/* 電腦上排成每一步的樣子（2026-12-05，使用者：「learn 這邊的頁面 電腦上面看 仍是呈現手機版本」，原本是置中的一欄 560px）：
   標題橫跨上方，左邊是對照表（每一步放圖的位置），右邊是說明、換一家公司和按鈕 */
@media (min-width: 768px) {
  /* 方案 A（2026-12-06，同每一步的畫面）：兩欄一樣寬、靠上。左邊的對照表照自己的高度：表格卡片拉長只會在列底下多一塊空白 */
  .learn-real {
    display: grid;
    flex: none;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto auto auto auto auto;
    grid-template-areas: 'head head' 'compare sentence' 'compare hint' 'compare picker' 'compare nav';
    align-content: start;
    column-gap: 48px;
    row-gap: 16px;
  }

  .learn-real > .learn-screen__head {
    grid-area: head;
  }

  .learn-real > .learn-screen__sentence {
    grid-area: sentence;
  }

  .learn-real__compare {
    grid-area: compare;
    align-self: start;
  }

  .learn-real__hint {
    grid-area: hint;
  }

  .learn-real__picker {
    grid-area: picker;
  }

  .learn-real__nav {
    grid-area: nav;
    align-self: start;
  }
}
</style>
