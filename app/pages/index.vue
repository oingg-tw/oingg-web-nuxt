<script setup lang="ts">
// 首頁是公開的 SEO 落地頁：說服第一次來的人，所以沒有登入後的個人化。2026-12-26 照使用者給的《高質感網站首頁設計與配色》改版，他選甲
//（設計 https://claude.ai/artifact/6x3BSzvKavHYZCdGScT3gL #home-premium；前一版是 2026-11-02 的便當盒格）：
//   首屏：一條滿版的純色深色（.landing-band，顏色在 theme.css）＋H1（定案的 UVP，不動）＋搜尋（唯一的主要動作，頁首那一個在首頁不畫）＋
//     資料涵蓋的四個數字＋資料來源與全頁唯一一條免責聲明
//   接下來的除權息與發放（LandingUpcomingDividends）：伺服器輸出的真資料，每天不一樣
//   你想做什麼？：一題一列、細線分開，不用卡片包；連結與說明取自 SITE_MAP
//   常見問題（FAQPage 結構化資料）
// 刻意沒有的：精選股與排行清單（跟本站不給精選的規則衝突）；真的公司當範例（標題寫「值得長期持有的好公司」，旁邊放真公司會像在推薦）；
// 漸層、噪點、玻璃材質（使用者：「背景不要 再有 樣式 改成純色就好」）；定價、AggregateRating、編出來的數字（YMYL 誤導）
import type { HomePageData } from '#shared/types/hub'
import type { SiteMapGroup } from '~/utils/app-features'

// 沒有側欄的版面，見 layouts/landing.vue
definePageMeta({ layout: 'landing' })

useSeoMeta({
  title: '安盈選股 — 普通股篩選與財報分析工具',
  // Opts out of nuxt.config.ts's global `titleTemplate` (added 2026-09-19) — this title already
  // leads with the brand, so the template's own「｜安盈選股」suffix would double it.
  titleTemplate: '%s',
  description: '安盈選股整理公開財報與交易所資料，陪你篩選、比較、看懂每一檔上市櫃公司的財報指標與股價數據。'
})

// 每一塊讀不到就是 null，那一塊不畫（server/api/hub/home.get.ts）
const { data: home } = await useFetch<HomePageData>('/api/hub/home', { key: 'hub-home' })

const coverageItems = computed(() => {
  const coverage = home.value?.coverage
  if (!coverage) return []
  return [
    { label: '普通股', value: coverage.common, unit: '檔' },
    { label: 'ETF', value: coverage.etf, unit: '檔' },
    { label: '特別股', value: coverage.preferred, unit: '檔' },
    { label: '財報指標', value: coverage.metrics, unit: '項' }
  ]
})

// 連結與說明都取自網站導覽（/sitemap 和頁尾用的同一份），不另外寫一份。產業索引先隱藏（2026-12-06），網站導覽恢復它時這裡就跟著有
const linksOf = (key: SiteMapGroup['key']) => SITE_MAP.find(group => group.key === key)?.links ?? []
// 選股策略不放首頁（入口只有網站導覽與「新增篩選」，2026-11-26）
const findLinks = linksOf('find').filter(link => (link.to.startsWith('/screener') && link.to !== STRATEGIES_PATH) || ['/rank', '/industries'].includes(link.to))
const LINK_ROWS = [
  { title: '記下自己的股票', note: '需登入', links: linksOf('mine') },
  { title: '學會看這些數字', note: null, links: linksOf('learn') }
]

// 今年每個月的除權息：長條的長度＝那個月的檔數 ÷ 最多的那個月。還沒到的月份是去年同月試算（跟除權息月覽同一份）
const yearBars = computed(() => {
  const cells = home.value?.cells ?? []
  const max = Math.max(1, ...cells.map(cell => cell.counts.all))
  const current = home.value?.today.slice(0, 7)
  return cells.map(cell => ({
    month: Number(cell.month.slice(5)),
    count: cell.counts.all,
    share: cell.counts.all / max,
    estimated: cell.estimated,
    current: cell.month === current
  }))
})
const yearCaption = computed(() => {
  const bars = yearBars.value
  if (!bars.length) return ''
  const top = bars.reduce((best, bar) => (bar.count > best.count ? bar : best))
  const estimated = bars.filter(bar => bar.estimated).map(bar => bar.month)
  const topText = `${top.month} 月最多${top.estimated ? '（去年同月）' : ''}，${groupThousands(top.count)} 檔`
  return estimated.length ? `${topText}；${estimated.join('、')} 月還沒到，用去年同月試算。` : `${topText}。`
})

// Kept honest on purpose — no invented update cadence, user counts, or accuracy claims this
// app can't actually back up. Mirrored into the FAQPage JSON-LD below verbatim, so the
// visible text and the structured data never drift apart.
interface FaqItem {
  question: string
  answer: string
}

const FAQS: FaqItem[] = [
  {
    question: '使用安盈選股需要付費嗎？',
    // 2026-10-06 改寫（「完善付費方案」）：原本寫「目前所有功能皆可免費使用」，跟額度上限矛盾。付費只差在能追蹤、
    // 儲存多少（投信投顧法：分析不能分付費），價格還沒定所以不寫金額。
    answer: `目前不收費。個股資料、篩選結果與資料來源都免費，不分方案，看到的內容完全一樣；方案只差能存多少，例如觀察清單的檔數。新註冊的帳號前 14 天是${PAID_PLAN_NAME}，到期自動轉為免費版，存好的資料都會留著。`
  },
  {
    question: '篩選結果算是投資建議嗎？',
    answer:
      '不是。安盈選股提供的篩選工具與財報指標說明僅供投資輔助與財務規劃參考，不構成任何有價證券之買賣建議或獲利保證，實際投資決策請自行判斷並審慎評估風險。'
  },
  {
    question: '股價與財報數據從哪裡來？',
    answer: '股市歷史行情、財務比率與除權息資訊來源包含台灣證券交易所（TWSE）、證券櫃檯買賣中心（TPEx）及公開資訊觀測站等公開資料。'
  },
  {
    question: '可以追蹤 ETF 嗎？',
    answer: '可以，安盈選股提供 ETF 專區協助比較追蹤標的。'
  }
]

const requestUrl = useRequestURL()
const companyInfo = useCompanyInfo()

// JSON-LD：SoftwareApplication（FinanceApplication）＋ Organization ＋ FAQPage，SEO 策略文件列的基線三種；offers／aggregateRating
// 刻意省略（見檔頭），logo 也省（沒有真的圖檔，指向不存在的網址比沒有更糟）。Organization.legalName 2026-09-07 依 Footer.md §4 加：
// name 是品牌 安盈選股，legalName 是頁尾版權列的登記實體（useCompanyInfo），爬蟲看到同一個實體的兩個正確型別的名字。
useHead({
  // Self canonical (2026-09-19, the SEO build) — the landing page had none; every other indexable
  // page declares one, and a tracking-parameter visit（?utm_…）must resolve to this URL.
  link: [{ rel: 'canonical', href: `${requestUrl.origin}/` }],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: '安盈選股',
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Web',
        url: requestUrl.origin
      })
    },
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: '安盈選股',
        legalName: companyInfo.legalName,
        url: requestUrl.origin,
        sameAs: ['https://github.com/oingg-tw']
      })
    },
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: FAQS.map(faq => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer }
        }))
      })
    }
  ]
})
</script>

<template>
  <div class="landing-page">
    <section class="landing-band" aria-labelledby="landing-title">
      <div class="landing-band__text">
        <h1 id="landing-title" class="landing-band__title">用工具協助解讀財報<br>找出值得長期<wbr>持有的好公司</h1>
        <p class="landing-band__lead">安盈選股整理公開的財報與交易所資料，陪你看懂每一檔上市櫃公司的數字。</p>
        <LandingStockSearch class="landing-band__search" />
      </div>
      <!-- 涵蓋的檔數是資料算出來的（GET /securities 與指標目錄），不是寫死的數字 -->
      <ul v-if="coverageItems.length" class="landing-band__numbers" aria-label="資料涵蓋">
        <li v-for="item in coverageItems" :key="item.label"><b>{{ groupThousands(item.value) }}</b> <span><span class="visually-hidden">{{ item.unit }}</span>{{ item.label }}</span></li>
      </ul>
      <!-- 資料來源寫在頁面上、不只在頁尾（2026-09-23）：對提防金融詐騙的讀者，「你的數字哪裡來」就是信任問題本身。
           免責聲明維持全頁唯一一條——逐句加警語會反效果 -->
      <p class="landing-band__source">資料來自臺灣證券交易所、證券櫃檯買賣中心與公開資訊觀測站。本站篩選結果與財報說明僅供投資輔助參考，不構成買賣建議或獲利保證。</p>
    </section>

    <LandingUpcomingDividends v-if="home?.upcoming" :ex="home.upcoming.ex" :pay="home.upcoming.pay" :today="home.today" />

    <section class="landing-page__section" aria-labelledby="landing-tasks-heading">
      <h2 id="landing-tasks-heading" class="landing-page__section-title">你想做什麼？</h2>
      <div class="landing-tasks">
        <div class="landing-task">
          <h3 class="landing-task__title">知道什麼時候配息</h3>
          <div>
            <template v-if="yearBars.length">
              <p class="landing-task__text">今年每個月的除權息檔數。{{ yearCaption }}</p>
              <ol class="landing-year" aria-label="今年每個月的除權息檔數">
                <li
                  v-for="bar in yearBars"
                  :key="bar.month"
                  class="landing-year__bar"
                  :class="{ 'landing-year__bar--estimated': bar.estimated, 'landing-year__bar--current': bar.current }"
                  :style="{ '--share': bar.share }"
                >
                  <span class="landing-year__label">{{ bar.month }}<span class="visually-hidden"> 月</span></span>
                  <span class="landing-year__fill app-data-mark" aria-hidden="true" />
                  <span class="landing-year__count">{{ groupThousands(bar.count) }}<span class="visually-hidden"> 檔{{ bar.estimated ? '，去年同月試算' : '' }}{{ bar.current ? '，本月' : '' }}</span></span>
                </li>
              </ol>
            </template>
            <p class="landing-task__links">
              <NuxtLink v-for="link in linksOf('dividends')" :key="link.to" :to="link.to">{{ link.label }} ›</NuxtLink>
            </p>
          </div>
        </div>

        <div class="landing-task">
          <h3 class="landing-task__title">找符合條件的股票</h3>
          <div>
            <p class="landing-task__text">挑幾個指標、填上你要的數字，全部上市櫃公司一次篩完；也可以只看單一指標的排行。</p>
            <!-- 範本只給指標（2026-12-22）：點進去自己填數字，這裡不寫符合幾檔 -->
            <ul v-if="home?.templates?.length" class="landing-task__templates">
              <li v-for="template in home.templates" :key="template.slug"><NuxtLink :to="commonScreenerPath({ template: template.slug })">{{ template.name }}</NuxtLink></li>
            </ul>
            <p class="landing-task__links">
              <NuxtLink v-for="link in findLinks" :key="link.to" :to="link.to">{{ link.label }} ›</NuxtLink>
            </p>
          </div>
        </div>

        <div v-for="row in LINK_ROWS" :key="row.title" class="landing-task">
          <h3 class="landing-task__title">{{ row.title }}<small v-if="row.note">{{ row.note }}</small></h3>
          <ul class="landing-task__list">
            <li v-for="link in row.links" :key="link.to">
              <NuxtLink :to="link.to"><b>{{ link.label }}</b><span>{{ link.description }}</span></NuxtLink>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="landing-page__section">
      <h2 class="landing-page__section-title">常見問題</h2>
      <div class="landing-page__faqs">
        <div v-for="faq in FAQS" :key="faq.question" class="landing-page__faq">
          <h3 class="landing-page__faq-question">{{ faq.question }}</h3>
          <p class="landing-page__faq-answer">{{ faq.answer }}</p>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
/* 間距與中文排版照《網站首頁高質感設計架構論》（2026-11-02）：區塊之間 88px（手機 56px），內文行高 1.7。
   首頁本身是容器：首屏看頁面寬（視窗減左右邊距 32，最寬 1048），不看視窗 */
.landing-page {
  container-type: inline-size;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 88px;
  padding-bottom: 32px;
  line-height: 1.7;
  letter-spacing: 0.02em;

  @media not all and (min-width: 768px) {
    gap: 56px;
    letter-spacing: 0.01em;
  }
}

/* 滿版的深色條：手機置中（2026-12-26，使用者選丙，設計待選 #home-phone；第一版靠左、標題三行、按鈕自己一列，「首頁的手機版有點醜」），
   768px 起靠左。底色用外陰影往兩邊鋪滿、上下不外溢，內容照舊在置中的那一欄裡，不會撐出橫向捲動 */
.landing-band {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  padding-block: 44px 28px;
  background: var(--app-band-bg);
  box-shadow: 0 0 0 100vmax var(--app-band-bg);
  clip-path: inset(0 -100vmax);
  color: var(--app-band-text);
  text-align: center;

  @media (min-width: 768px) {
    padding-block: 88px 80px;
    text-align: start;
  }

  /* 標題一行 12 個字要 640px，數字兩欄要 260px */
  @container (min-width: 964px) {
    grid-template-columns: minmax(0, 1fr) 260px;
    column-gap: 64px;
  }
}

/* 手機跟著寬度縮，第二行 12 個字剛好一行（390 寬是 29px）；700px 起 52px */
.landing-band__title {
  margin: 0;
  font-size: 1.875rem;
  /* 上一行給沒有 cqi 的瀏覽器 */
  font-size: min(2.0625rem, 8.1cqi);
  font-weight: 700;
  line-height: 1.35;
  letter-spacing: 0.01em;
  word-break: keep-all;
  /* 字放大（外觀設定）連一段都放不下時，照樣斷行，不撐出橫向捲動 */
  overflow-wrap: anywhere;
  color: var(--app-band-title);

  @container (min-width: 700px) {
    font-size: 3.25rem;
    line-height: 1.28;
    letter-spacing: inherit;
  }
}

/* 768px 起 18px，比全站 16px 地板高一階：首頁是最面向退休族的頁面 */
.landing-band__lead {
  margin: 14px 0 0;
  text-wrap: balance;

  @media (min-width: 768px) {
    max-width: 32em;
    margin-top: 20px;
    font-size: 1.125rem;
    line-height: 1.8;
  }
}

.landing-band__search {
  max-width: 560px;
  margin: 24px auto 0;

  @media (min-width: 768px) {
    margin: 32px 0 0;
  }
}

/* 主要按鈕在深色條上用亮的那一階主色、深字，聚焦框也是它；輸入框照全站的樣子 */
.landing-band__search :deep(.el-button) {
  --el-color-primary: var(--app-band-accent);
  --el-button-bg-color: var(--app-band-accent);
  --el-button-border-color: var(--app-band-accent);
  --el-button-text-color: var(--app-band-on-accent);
  --el-button-hover-bg-color: var(--app-band-accent);
  --el-button-hover-border-color: var(--app-band-accent);
  --el-button-hover-text-color: var(--app-band-on-accent);
  --el-button-active-bg-color: var(--app-band-accent);
  --el-button-active-border-color: var(--app-band-accent);
  --el-button-active-text-color: var(--app-band-on-accent);

  &:hover {
    filter: brightness(1.08);
  }
}

.landing-band__source {
  margin: 16px 0 0;
  font-size: 0.875rem;
  text-wrap: balance;
  color: var(--app-band-muted);

  @media (min-width: 768px) {
    max-width: 40em;
    margin-top: 20px;
    font-size: 0.9375rem;
    text-wrap: pretty;
  }
}

/* 四個一列，手機中間隔細線；兩欄時在右邊排成兩列。手機的字跟著寬度縮：320 寬、字放大到 120% 時四個還是放得下 */
.landing-band__numbers {
  list-style: none;
  margin: 28px 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));

  @media (min-width: 768px) {
    margin-top: 40px;
    column-gap: 24px;
  }

  @container (min-width: 964px) {
    grid-area: 1 / 2 / 3;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-content: center;
    row-gap: 32px;
    margin-top: 0;
  }

  li {
    display: flex;
    flex-direction: column;
    font-size: min(0.875rem, 4.6cqi);

    @media (min-width: 768px) {
      font-size: 1rem;
    }
  }

  li + li {
    border-left: 1px solid color-mix(in srgb, var(--app-band-title) 16%, transparent);

    @media (min-width: 768px) {
      border-left: 0;
    }
  }

  b {
    font-size: min(1.5rem, 7.6cqi);
    font-weight: 600;
    line-height: 1.15;
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
    color: var(--app-band-accent);

    @media (min-width: 768px) {
      font-size: 2.75rem;
    }
  }
}

.landing-page__section {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.landing-page__section-title {
  font-size: 1.75rem;
  font-weight: 700;
  line-height: 1.35;
  margin: 0;
}

/* 一題一列，細線分開；頁面寬 700px 起題目在左、內容在右 */
.landing-task {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px 48px;
  padding-block: 28px;
  border-top: 1px solid var(--app-surface-border);

  &:last-child {
    border-bottom: 1px solid var(--app-surface-border);
  }

  @container (min-width: 700px) {
    grid-template-columns: 15rem minmax(0, 1fr);
    padding-block: 36px;
  }
}

.landing-task__title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.5;

  small {
    margin-left: 8px;
    font-size: 0.9375rem;
    font-weight: 400;
    color: var(--el-text-color-secondary);
  }
}

.landing-task__text {
  margin: 0;
  color: var(--el-text-color-regular);
}

.landing-task__links,
.landing-task__templates {
  display: flex;
  flex-wrap: wrap;
  gap: 0 24px;
  margin: 8px 0 0;

  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    font-weight: 700;
    color: var(--el-color-primary-dark-2);
    text-underline-offset: 4px;
  }
}

.landing-task__templates {
  list-style: none;
  flex-direction: column;
  padding: 0;
}

.landing-task__list {
  list-style: none;
  margin: 0;
  padding: 0;

  a {
    display: grid;
    gap: 0 16px;
    align-content: center;
    min-height: 44px;
    padding-block: 8px;
    color: var(--el-text-color-regular);
    text-decoration: none;

    @container (min-width: 700px) {
      grid-template-columns: 8rem minmax(0, 1fr);
    }
  }

  b {
    color: var(--el-color-primary-dark-2);
    text-decoration: underline;
    text-underline-offset: 4px;
  }
}

/* 今年每個月的除權息：檔數在上、長條、月份在下，長條最高 132px。這個月是實心，其他月份淡一階；去年同月試算的月份是虛線框，
   跟除權息月覽的「估」同一個意思 */
.landing-year {
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 2px;

  @media (min-width: 768px) {
    gap: 8px;
  }
}

.landing-year__bar {
  display: flex;
  flex-direction: column-reverse;
  justify-content: flex-start;
  align-items: center;
  gap: 4px;
  color: var(--el-text-color-secondary);
}

.landing-year__fill {
  width: 100%;
  max-width: 40px;
  height: calc(var(--share) * 132px + 3px);
  border-radius: 4px 4px 0 0;
  background: var(--el-color-primary-light-5);
}

.landing-year__bar--current {
  font-weight: 700;
  color: var(--el-text-color-primary);

  .landing-year__fill {
    background: var(--el-color-primary);
  }
}

.landing-year__bar--estimated .landing-year__fill {
  background: var(--el-color-primary-light-9);
  outline: 1.5px dashed var(--el-color-primary);
  outline-offset: -1.5px;
}

/* 手機一欄約 22px，三位數 13px 剛好放得下 */
.landing-year__count {
  font-size: 0.8125rem;
  letter-spacing: 0;
  font-variant-numeric: tabular-nums;

  @media (min-width: 768px) {
    font-size: 1rem;
  }
}

/* 兩欄：每行約 28 字，在文件建議的 30–40 字以內 */
.landing-page__faqs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px 48px;

  @media not all and (min-width: 768px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }
}

.landing-page__faq-question {
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.5;
  margin: 0 0 8px;
}

.landing-page__faq-answer {
  margin: 0;
  font-size: 1.125rem;
  line-height: 1.8;
  color: var(--el-text-color-secondary);
}
</style>
