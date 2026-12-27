<script setup lang="ts">
import { Check, Plus, Search } from '@element-plus/icons-vue'
import type { StockNavNode } from '~/utils/stock-page-nav'
import type { ConstructionCard } from '~/utils/construction-profile'
import type { FinancialCard } from '~/utils/financial-profile'
// /stock/{code}/metrics — 這檔股票的指標目錄。
//
// 2026-09-27 改版（「先捨棄『這家公司賺不賺錢？』這種分類…以淨值為母項，底下再區分出 組成 成長率
// 每股 每股成長率 等等」「這版本手機版是壞掉的，所以新版本希望確實的 Mobile First 去設計」）。
//
// ## 手機壞在哪（量的，不是推的）
//
// 改版前 375px 下 `document.scrollHeight = 11,514px`，約 14 個螢幕。62 列、每列 **132px**。沒有
// 橫向捲動——壞的不是版面溢出，是長度。132px 的成因有二：
//   1. `@media (max-width: 600px)` 把 table/tr/td 全改成 display: block，三格垂直堆疊
//   2. **`.pin-cell` 在那個 media query 裡一條覆寫都沒有**，還留著 width: 1% / nowrap / 靠右，
//      於是 88×48 的按鈕獨占一整行
//
// 這一版：11 個母項預設收合，列改成兩欄 grid（名稱與說明各一行，釘選鈕 48×48 跨兩列擺右邊）。
//
// ## 手風琴為什麼是原生 <details>
//
// 收合狀態也完整在 SSR HTML 裡，爬蟲與 check-click-depth.mjs 的 regex 兩種狀態都讀得到。這是整個選型的唯一理由：**check-click-depth.mjs 用 regex 讀原始 HTML、不跑瀏覽器**，而這一頁是
// 那 60 幾頁唯一的集中入口。SharedExpandToggle 的內容是 v-if，收合時連結根本不在 HTML 裡，會直接
// 斷鏈；el-collapse 同樣的問題再加一組 role="button" 的 div。
//
// ## 問句 <h2> 為什麼還在
//
// 捨棄的是**用問句當分類名**，不是頁面上不能有問句。站台檢查要求每頁至少三個結尾為「？」的 <h2>
// （check-stock-pages.mjs:106,136），而下面這三段都是這一頁本來就欠讀者的答案：目錄本身、釘選會不會
// 跟著帳號、以及這些數字是哪一期的（最後一段是 60 幾頁共用的規則，現在散在每一頁的開頭句、沒有一處
// 總說）。母項標題降為 <h3> 放在 <summary> 裡，大綱是 h1 → h2×3 → h3×11。
//
// ## 2026-11-29：6 大類、只列用得到的（使用者：「metrics 頁面的分類好好整理下，這對新手來說夠直覺嗎?」）
//
// 量到的問題：375 寬 12,504px；13 組裡五個組名是會計用語；毛利率在本業損益 18 項裡排第 16（前面是每股推銷費用這類細項）；每一家都列
// 全部 100 項。改成：13 個母項收成 6 大類（收合的單位是類，跳轉列 6 個），母項名降為 h4、母項本身不拆；每一組先放最常查的那一支；
// 數據中台說不適用的不列（兆豐金 100 → 57 項）。大綱是 h1 → h2×2 → h3×6 → h4。
//
// **noindex, follow；不進 sitemap，只進 check-stock-pages.mjs 的 FIXED_ROUTES。** 這一頁每一檔
// 股票的 body 一字不差，唯一的差別是公司名——2339 個內容相同的 URL 進 sitemap 是典型的薄內容。
// 走站上既有的「可達但不宣傳」拆法。要改成收錄的話，把 '/metrics' 加進
// server/api/__sitemap__/stocks.get.ts 的 INDEXABLE_SUFFIXES 就好，一行。
const TOPIC = '指標總覽'

// 「這些指標的數字是哪一期的？」那張表（期別對著型錄：負債比率、股價淨值比只有單季；本益比是近四季 EPS）
const PERIOD_RULES = [
  { kind: '損益表上的比率', examples: '毛利率、營業利益率', period: '近四季', reason: '單季會被淡旺季帶著走' },
  { kind: '成長年增率', examples: '營收、淨利', period: '單季，跟去年同一季比', reason: '不跟上一季比：很多產業第四季本來就比第三季旺' },
  { kind: '資產負債表上的數字', examples: '每股淨值、負債比率', period: '每季底那一天', reason: '是結算那一天的快照，沒有「近四季」' },
  { kind: '股價倍數', examples: '本益比、股價淨值比', period: '頁首用最新收盤價，歷年表用財報公告那天的收盤價', reason: '歷年表每一列對的是那一季財報剛公布時的股價' }
]

const route = useRoute()
const code = computed(() => String(route.params.code))
const { stock, profile, stockShortName, stockPending } = useStockDetailSummary(code)

const { isPinned, isFull, toggle } = useStockPinnedMetrics()
const slugOf = navSlug

// 只列這家公司用得到的（2026-11-29，使用者：「metrics 頁面的分類好好整理下，這對新手來說夠直覺嗎?」）：原本每一家都列全部 100 項，
// 台積電看得到資本適足率、兆豐金看得到毛利率與存貨週轉天數，點進去只有一句「不適用」。不適用由數據中台判斷（not-applicable，
// 兆豐金 43 項、台積電 6 項），加上上市櫃別決定的幾頁。等它回來才畫（await），清單不會在載入後縮短；讀不到就全部列，等於改版前
// 建材營造業與金融保險業的專屬卡片一起讀（2026-11-29，使用者：「做，塞進metrics頁面」）：伺服器把不是那個產業（上游 404）回成 null，
// 其他公司這一段就不畫；讀不到也不畫，不擋整頁的目錄
const [{ data: notApplicable }, { data: moreMetrics }, { data: construction }, { data: financial }] = await Promise.all([

  useFetch(() => `/api/stock/${code.value}/not-applicable`, { default: () => [] as string[] }),
  // 每一類最後的「其他指標」（2026-12-25，使用者選乙）；讀不到就不列，不擋整頁
  useFetch<MoreMetricGroup[]>(() => `/api/stock/${code.value}/more-metrics`, { default: () => [] }),
  useFetch<ConstructionCard | null>(() => `/api/stock/${code.value}/construction-card`, { default: () => null }),
  useFetch<FinancialCard | null>(() => `/api/stock/${code.value}/financial-card`, { default: () => null })
])
const constructionText = computed(() => (construction.value ? constructionAnswer(construction.value.profile, construction.value.metrics) : null))
const financialText = computed(() => (financial.value && hasFinancialCard(financial.value.profile) ? financialAnswer(financial.value.profile) : null))
const hidden = computed(() => new Set([...notApplicable.value, ...marketHiddenSlugs(profile.value?.market, profile.value?.departed)]))
const index = computed(() => metricIndexFor(profile.value?.sectorCode))
const hiddenLinks = computed(() => index.value.flatMap(group => group.children ?? []).filter(link => hidden.value.has(slugOf(link))))

// 6 大類，每一類底下是原本的母項（metricIndexSections，utils/stock-page-nav.ts）
const sections = computed(() => metricIndexSections(index.value, hidden.value))
const groups = computed(() => sections.value.flatMap(section => section.groups))
// 目錄正文已經列了的（財報綜合分數那五支也是照型錄自動開的頁）不重複
const moreGroups = computed(() => moreMetrics.value
  .map(group => ({ ...group, links: group.links.filter(link => !METRIC_INDEX_BY_SLUG.has(link.slug)) }))
  .filter(group => group.links.length))
const moreIn = (section: string) => moreGroups.value.filter(group => group.section === section)
const countOf = (list: MoreMetricGroup[]) => list.reduce((sum, group) => sum + group.links.length, 0)

// 手機版一次只看一類（2026-12-23，使用者：「指標總覽在手機版的介面看起來髒髒的」，設計待選頁 #metrics-phone 選丙）：原本六類全部攤開，
// 米白底交錯二十幾次、要滑 16 個螢幕。六類照樣都在 HTML 裡，手機用 CSS 只露出這一類；電腦版不變
const currentSection = computed(() => sections.value.find(section => section.slug === route.query.section) ?? sections.value[0])
const router = useRouter()
function pickSection(slug: string) {
  router.replace({ query: { ...route.query, section: slug === sections.value[0]?.slug ? undefined : slug } })
}
// 手機的 ＋ 平常不出現，按「編輯速覽」才出來；電腦版一直都在
const editing = ref(false)

const totalLinks = computed(() => groups.value.reduce((sum, group) => sum + group.links.length, 0))
// 不列的舉兩個例子，先挑一看就懂為什麼沒有的（銀行沒有毛利率、一般公司沒有資本適足率），挑不到才照目錄順序。寫「沒有」不寫「不適用」：
// 上市公司的三大法人是網站沒有資料，不是不適用
const TELLING_EXAMPLES = ['gross-margin', 'inventory-days', 'current-ratio', 'capital-adequacy', 'npl-ratio']
const indexAnswer = computed(() => {
  const telling = TELLING_EXAMPLES.flatMap(slug => hiddenLinks.value.filter(link => slugOf(link) === slug))
  const examples = [...new Set([...telling, ...hiddenLinks.value])].slice(0, 2).map(link => link.label).join('、')
  const more = countOf(moreGroups.value)
  return `共 ${totalLinks.value} 項，分成 ${sections.value.length} 類${more ? `，另外 ${more} 項比較細的收在各類最後` : ''}。${hiddenLinks.value.length ? `${stockShortName.value}沒有的 ${hiddenLinks.value.length} 項（例如${examples}）不列。` : ''}`
})

// 搜尋（2026-09-28「希望加上一個 search 功能可以搜尋想要的指標」）。
//
// 2026-09-26 的側邊欄計畫寫過「不加搜尋框…知道指標名字的讀者最不需要幫助，等有人真的說找不到再加」。
// 條件到了，所以加。
//
// **有查詢字的時候不展開手風琴，改渲染平鋪清單。** 要在搜尋時展開對應的 <details> 得去寫 DOM 的
// `open`，而那是使用者自己的開合狀態；每打一個字就掃 DOM 去覆寫它，等於把讀者收起來的那幾組
// 硬推開。平鋪也是比較好的搜尋 UX——結果散在十一組裡要自己找。
//
// SSR 時 query 永遠是空字串，所以伺服器渲染出來的一定是手風琴版本、63 個 <a href> 全在原始 HTML
// 裡。check-click-depth.mjs 用 regex 讀原始 HTML、不跑瀏覽器，這一點不能破。
const query = ref('')
// 比對鍵見 utils/search-text.ts（「周轉」也找得到「週轉」，2026-10-23）
const normalizedQuery = computed(() => searchKey(query.value))
// 型錄的名稱與搜尋別名（流速動比、CR）在長文字那一份裡：開始打字才抓，到之前只比對頁面上的字
const { texts: metricTexts, load: loadMetricTexts } = useMetricTexts()
const catalogSlugs = computed(() => catalogPageSlugs(metricTexts.value, normalizedQuery.value))
watch(query, text => text && loadMetricTexts())

// 比對六個欄位：label、hook、視角、母項名、母項說明句、英文字（matchesStockNavKeyword：網址代號、頁面標題的英文縮寫），
// 再加型錄的名稱與別名（catalogPageSlugs）。
//
// 英文字在裡面是為了讓「roe」「bvps」這種縮寫打得到——中文名叫「股東權益報酬率」，但讀者會打 ROE；本益比的網址是 pe-ratio，
// PER 只寫在標題裡（2026-11-16，使用者：「metrics 搜尋PER找不到本益比河流圖」）。
// 母項說明句在裡面是實測補的：「稀釋」這兩個字只出現在盈餘與淨值兩組的說明句裡，不在任何 label 或
// hook，而搜尋那兩個字的人要找的正是那兩組的成長率頁。
const matches = computed(() => {
  const q = normalizedQuery.value
  if (!q) return []
  // 兩級比對。直接命中（指標自己的名字、說明、視角、slug）排前面，母項層級命中（組名或組的說明句）
  // 排後面——後者會讓整組的成員都算命中，不分開排的話一個常見字就會把一整組推到最前面，把真正
  // 打中名字的那一項淹掉。實測：「現金」直接命中 4 項、整組命中 11 項；「稀釋」只有整組命中。
  const direct: { link: StockNavNode; group: string }[] = []
  const byGroup: { link: StockNavNode; group: string }[] = []
  for (const group of metricIndexSections(index.value, hidden.value, true).flatMap(section => section.groups)) {
    const groupHit = searchKey(group.label).includes(q) || searchKey(group.answer ?? '').includes(q)
    for (const link of group.links) {
      if (linkMatches(link, q)) direct.push({ link, group: group.label })
      else if (groupHit) byGroup.push({ link, group: group.label })
    }
  }
  // 名稱跟查詢字一樣的排最前面：搜「市值」先列市值，不是別名帶到的股價營收比
  const isExact = ({ link }: { link: StockNavNode }) => searchKey(link.label) === q
  return [...direct, ...byGroup, ...autoMatches.value].sort((a, b) => Number(isExact(b)) - Number(isExact(a)))
})
// 「其他指標」也搜得到（名稱、型錄的俗稱與英文縮寫），排在目錄的後面，不能釘。型錄的定義有好幾行，手機不寫（brief 空的），點進去就看得到
const autoMatches = computed(() => {
  const q = normalizedQuery.value
  const texts = new Map(Object.entries(metricTexts.value ?? {}).map(([metricCode, text]) => [autoMetricSlug(metricCode), text]))
  return moreGroups.value.flatMap(group => group.links.flatMap(({ slug, name }) => {
    const { searchAliases, description } = texts.get(slug) ?? {}
    return searchKey(name).includes(q) || aliasMatches(searchAliases ?? [], q)
      ? [{ link: { label: name, hook: (description && firstSentence(description)) || undefined, brief: '', to: (symbol: string) => `/stock/${symbol}/${slug}` }, group: group.label }]
      : []
  }))
})
function linkMatches(link: StockNavNode, q: string): boolean {
  return searchKey(link.label).includes(q)
    || searchKey(link.hook ?? '').includes(q)
    || searchKey(link.perspective ?? '').includes(q)
    || matchesStockNavKeyword(link, q)
    || catalogSlugs.value.has(navSlug(link))
}
// 搜到的是不列的那幾項（兆豐金搜「毛利率」）：說這家公司沒有，而不是「找不到」
const hiddenMatches = computed(() => (normalizedQuery.value ? hiddenLinks.value.filter(link => linkMatches(link, normalizedQuery.value)).map(link => link.label) : []))

// 全部母項**預設展開**（2026-09-28，依 docs/2_knowledge 的導航樹研究）。
//
// 上一版是預設收合、桌機在 onMounted 才打開。那份研究直接反對這個形狀，兩個理由：
//   1. **終端層應放寬而非收緊**——讀者到達清單時正處於「急需確認目標」狀態，此時摺疊等於在認知
//      最需要釋放的位置設路障。
//   2. **加寬比加深便宜**（Hick-Hyman 對數 vs 每加一層線性疊加一次完整決策）。實例：16 個經視覺
//      組織的項目放在單層約 4.09b，拆成兩層各 4 個約 4.64b。摺疊是比較貴的形狀。
//
// 那份研究對這個規模的案例給的處方是「**以視覺分組處理，而非另建第二層點擊**」，所以：內容全開、
// 靠分隔線與標題做視覺分組、頂部給一列跳轉索引把「選一次就到位」的 Hick 成本壓成一次對數。
// <details> 保留，摺疊變成讀者可選而不是預設——收起看完的那幾組仍然有用。
//
// SSR 就渲染 open，所以手機桌機一致，也不需要 onMounted 去改 DOM（那一版還得跟 StockPageNav 的
// 斷點保持一致，現在連那個耦合都沒了）。
const { breadcrumbs } = useStockPageSeo({
  code,
  shortName: stockShortName,
  topic: TOPIC,
  titleKeywords: '所有指標分成六類',
  pathSuffix: '/metrics',
  noindex: true,
  stock,
  description: computed(() =>
    clampDescription(
      `${stockShortName.value}（${code.value}）可以查的 ${totalLinks.value} 項指標，分成${sections.value.map(section => section.label).join('、')}${sections.value.length} 類。每一類再按財報科目分組，最常查的那一支排在前面。`
    )
  ),
  sectorCode: computed(() => profile.value?.sectorCode ?? null)
})
</script>

<template>
  <StockPageShell
    class="stock-metric-index-page"
    :class="{ 'is-editing': editing }"
    :code="code"
    :stock="stock"
    :pending="stockPending"
    :short-name="stockShortName"
    :topic="TOPIC"
    :breadcrumbs="breadcrumbs"
    :footer="{ sources: [] }"
  >
    <!-- 建材營造業：目錄之前先一張專屬卡片（設計圖 https://claude.ai/artifact/X139So953faKx6cQZr8MY7 的「放在哪」） -->
    <StockQuestionSection
      v-if="construction && constructionText"
      id="stock-construction-card"
      :question="`${stockShortName}（${code}）這類${constructionKindText(construction.profile)}，先看哪幾個數字？`"
      :answer="constructionText"
    >
      <StockConstructionCard :card="construction" :short-name="stockShortName" />
    </StockQuestionSection>
    <StockQuestionSection
      v-if="financial && financialText"
      id="stock-financial-card"
      :question="`${stockShortName}（${code}）這類${financialKindText(financial.profile)}，先看哪幾個數字？`"
      :answer="financialText"
    >
      <StockFinancialCard :card="financial" :short-name="stockShortName" />
    </StockQuestionSection>

    <StockQuestionSection
      id="stock-metric-index"
      :question="`${stockShortName}（${code}）有哪些數字可以看？`"
      :answer="normalizedQuery ? `搜尋「${query.trim()}」，${matches.length} 項符合。` : indexAnswer"
    >
      <!-- aria-label 是必要的，不是保險：el-input 的 placeholder 不構成可及名稱。 -->
      <div class="stock-metric-index-page__tools">
        <el-input
          v-model="query"
          class="stock-metric-index-page__search"
          clearable
          placeholder="搜尋指標，例如 ROE"
          aria-label="搜尋指標名稱或說明"
        >
          <template #prefix>
            <el-icon aria-hidden="true"><Search /></el-icon>
          </template>
        </el-input>
        <el-button class="app-narrow-only" @click="editing = !editing">{{ editing ? '完成' : '編輯速覽' }}</el-button>
      </div>
      <!-- 搜尋結果數唸出來（4.1.3）；答句裡的同一句話不是 live region -->
      <p v-if="normalizedQuery" class="visually-hidden" role="status">{{ matches.length }} 項符合</p>

      <!-- 跳轉索引：一次選擇就到位，Hick 成本是一次對數而不是「捲到找到」。真的 <a href="#…">，
           不靠 JS，爬蟲也讀得到。搜尋中不顯示——那時候結果已經是平鋪的。 -->
      <nav v-if="!normalizedQuery" class="stock-metric-index-page__jump app-wide-only" aria-label="跳到指標分類">
        <a v-for="section in sections" :key="section.id" :href="`#${section.id}`" class="hub-chip stock-metric-index-page__jump-link">
          {{ section.label }}
        </a>
      </nav>

      <!-- 手機：同樣的六類，按了換成那一類 -->
      <div v-if="!normalizedQuery" class="hub-chip-list app-narrow-only" role="group" aria-label="指標分類">
        <button v-for="section in sections" :key="section.id" type="button" class="hub-chip" :aria-pressed="section.id === currentSection?.id" @click="pickSection(section.slug)">
          {{ section.label }}
        </button>
      </div>

      <!-- 有查詢字：平鋪的結果表，母項當第一欄。不動手風琴的 open 狀態（見 script 的註解）。 -->
      <template v-if="normalizedQuery">
        <SharedTable v-if="matches.length" :label="`${stockShortName} ${code} 符合「${query.trim()}」的指標`" table-class="stock-metric-index-page__links" :ssr="false" :scrollable="false">
          <thead class="visually-hidden">
            <tr>
              <th scope="col">指標</th>
              <th scope="col">它回答什麼</th>
              <th scope="col">釘選到側邊欄</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="match in matches" :key="match.link.label">
              <th scope="row">
                <NuxtLink :to="match.link.to!(code)" class="seo-table__link">{{ match.link.label }}</NuxtLink>
                <span class="stock-metric-index-page__match-group">{{ match.group }}</span>
              </th>
              <td class="stock-metric-index-page__hook"><template v-if="match.link.brief !== undefined"><span class="app-wide-only">{{ match.link.hook }}</span><span class="app-narrow-only">{{ match.link.brief }}</span></template><template v-else>{{ match.link.hook }}</template></td>
              <td class="stock-metric-index-page__pin-cell">
                <button
                  v-if="hasPinnableChart(slugOf(match.link))"
                  type="button"
                  class="stock-metric-index-page__pin"
                  :class="{ 'is-pinned': isPinned(slugOf(match.link)) }"
                  :aria-pressed="isPinned(slugOf(match.link))"
                  :aria-label="`${isPinned(slugOf(match.link)) ? '已釘選' : '釘選'}：${match.link.label}`"
                  :disabled="!isPinned(slugOf(match.link)) && isFull"
                  @click="toggle(slugOf(match.link))"
                >
                  <el-icon class="stock-metric-index-page__pin-icon" aria-hidden="true">
                    <component :is="isPinned(slugOf(match.link)) ? Check : Plus" />
                  </el-icon><span class="stock-metric-index-page__pin-text">{{ isPinned(slugOf(match.link)) ? '已釘選' : '釘選' }}</span>
                </button>
              </td>
            </tr>
          </tbody>
        </SharedTable>
        <p v-else-if="hiddenMatches.length" class="stock-answer">
          {{ stockShortName }}沒有{{ hiddenMatches.slice(0, 3).join('、') }}{{ hiddenMatches.length > 3 ? ` 等 ${hiddenMatches.length} 項` : '' }}，所以不列。
        </p>
        <p v-else class="stock-answer">
          找不到「{{ query.trim() }}」。指標名、說明、視角（組成、每股、成長率…）和英文縮寫都可以搜，例如輸入 ROE 或 天數。
        </p>
      </template>

      <!-- 各組一個接一個（中間只有分隔線），包一層才不會吃到段落的間距 -->
      <div class="stock-metric-index-page__groups">
      <details
        v-for="section in sections"
        v-show="!normalizedQuery"
        :id="section.id"
        open
        :key="section.id"
        class="stock-metric-index-page__group app-disclosure"
        :class="{ 'is-current': section.id === currentSection?.id }"
      >
        <summary>
          <h3 class="stock-metric-index-page__group-title">{{ section.label }}</h3>
        </summary>
        <!-- 一類底下的母項（2026-11-29）：母項名是 h4、不再收合（收合的單位是類）；只有一個同名母項的類（原始財報）不另寫母項名 -->
        <div class="stock-metric-index-page__section-body">
        <h3 class="visually-hidden app-narrow-only">{{ section.label }}</h3>
        <div v-for="group in section.groups" :id="group.id" :key="group.id" class="stock-metric-index-page__group-body">
          <h4 v-if="group.label !== section.label" class="stock-metric-index-page__subgroup-title">{{ group.label }}</h4>
          <!-- 母項的說明句必須在展開後的 panel 裡，不能塞進 <summary>：11 個 summary × 48px
               ＝ 528px，加上上面的 h2 與答句剛好落在 375×812 扣掉瀏覽器 chrome 與底部導覽列之後的
               預算內。說明句塞進 summary 每列會變 72px，11 列就爆掉。 -->
          <p v-if="group.answer" class="stock-answer app-wide-only">{{ group.answer }}</p>
          <!-- 表頭視覺隱藏：11 段各印一次「指標｜它回答什麼」是純噪音。欄名對輔助技術仍然
               存在，caption 也還在。 -->
          <SharedTable :label="`${stockShortName} ${code} 的${group.label}指標`" table-class="stock-metric-index-page__links" class="app-card--no-bleed" :scrollable="false">
            <thead class="visually-hidden">
              <tr>
                <th scope="col">指標</th>
                <th scope="col">它回答什麼</th>
                <th scope="col">釘選到側邊欄</th>
              </tr>
            </thead>
            <!-- 視角（組成／每股／占比…）**不顯示**（2026-09-28「組成 占比 甚麼字眼從 metrics
                 移除」）。欄位本身留在資料裡：它決定同一組裡的撰寫順序，也是搜尋的比對欄位之一，
                 只是不占畫面。 -->
            <tbody>
              <tr v-for="link in group.links" :key="link.label">
                <th scope="row">
                  <NuxtLink :to="link.to!(code)" class="seo-table__link">{{ link.label }}</NuxtLink>
                </th>
                <td class="stock-metric-index-page__hook"><template v-if="link.brief"><span class="app-wide-only">{{ link.hook }}</span><span class="app-narrow-only">{{ link.brief }}</span></template><template v-else>{{ link.hook }}</template></td>
                <!-- 真的 <button>、aria-pressed 表達開關狀態、可及名稱帶上指標名——一整欄
                     60 幾個都叫「釘選」的話，用螢幕閱讀器逐項瀏覽時分不出在釘哪一支。
                     手機上文字被 CSS 藏起來，可及名稱仍然完整（來自 aria-label 不是文字節點）。

                     不用 Star：StockSummaryCard 右上角的「已加最愛」已經用星號代表自選股，
                     同一頁兩種星號兩種意思會混淆。加號是「加到側邊欄」，打勾是「已經在那裡了」。 -->
                <td class="stock-metric-index-page__pin-cell">
                  <button
                    v-if="hasPinnableChart(slugOf(link))"
                    type="button"
                    class="stock-metric-index-page__pin"
                    :class="{ 'is-pinned': isPinned(slugOf(link)) }"
                    :aria-pressed="isPinned(slugOf(link))"
                    :aria-label="`${isPinned(slugOf(link)) ? '已釘選' : '釘選'}：${link.label}`"
                    :disabled="!isPinned(slugOf(link)) && isFull"
                    @click="toggle(slugOf(link))"
                  >
                    <el-icon class="stock-metric-index-page__pin-icon" aria-hidden="true">
                      <component :is="isPinned(slugOf(link)) ? Check : Plus" />
                    </el-icon><span class="stock-metric-index-page__pin-text">{{ isPinned(slugOf(link)) ? '已釘選' : '釘選' }}</span>
                  </button>
                </td>
              </tr>
            </tbody>
          </SharedTable>
        </div>
        <details v-if="moreIn(section.slug).length" class="app-disclosure stock-metric-index-page__more">
          <summary><h4 class="stock-metric-index-page__subgroup-title">{{ section.label }}的其他指標（{{ countOf(moreIn(section.slug)) }} 項）</h4></summary>
          <div class="app-card app-card--no-bleed stock-metric-index-page__more-card">
            <div v-for="group in moreIn(section.slug)" :key="group.label">
              <h5 class="stock-metric-index-page__more-title">{{ group.label }}</h5>
              <ul class="stock-metric-index-page__more-list">
                <li v-for="link in group.links" :key="link.slug"><NuxtLink :to="`/stock/${code}/${link.slug}`">{{ link.name }}</NuxtLink></li>
              </ul>
            </div>
          </div>
        </details>
        </div>
      </details>
      </div>
    </StockQuestionSection>

    <!-- 「釘選的指標會跟著我的帳號嗎？」一段（含上移／下移排序清單）2026-10-07 依直接指示拿掉。 -->
    <!-- 2026-10-23 從四條條列改成一張表（使用者：「stock-metric-timeframe 這邊也再設計下，現在看起來亂，沒整理過」）：種類｜看哪一期｜為什麼
         三欄對齊，一眼比得出差別。同時改正「比率類（負債比率）預設近四季」：負債比率是資產負債表的時點數字，型錄只有單季 -->
    <StockQuestionSection
      id="stock-metric-timeframe"
      question="這些指標的數字是哪一期的？"
      answer="多數看近四季；資產負債表的數字看每季底那一天，成長率用單季跟去年同一季比。"
    >
      <SharedTable label="各種指標的數字是哪一期的" table-class="stock-metric-index-page__periods" :ssr="false">
        <thead>
          <tr>
            <th scope="col">指標的種類</th>
            <th scope="col">看哪一期</th>
            <th scope="col">為什麼</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="rule in PERIOD_RULES" :key="rule.kind">
            <th scope="row">{{ rule.kind }}<span class="stock-metric-index-page__period-examples">{{ rule.examples }}</span></th>
            <td>{{ rule.period }}</td>
            <td>{{ rule.reason }}</td>
          </tr>
        </tbody>
      </SharedTable>
    </StockQuestionSection>
  </StockPageShell>
</template>

<style scoped>
/* 搜尋結果列裡的母項名。放在指標名後面而不是另開一欄：手機那個兩欄 grid 只有名稱與說明兩列，
   多一欄就得重排；而讀者要的是「它在哪一組」這個脈絡，不是一個可以排序的欄位。 */
.stock-metric-index-page__match-group {
  margin-left: 8px;
  font-size: 1rem;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.stock-metric-index-page__tools {
  display: flex;
  gap: 8px;
}

/* 跳轉索引。chip 高度 ≥44px（站上的觸控底線），換行排列，手機一樣用。
   不顯示項目數（2026-09-28「這個數字對用戶沒意義可以隱藏」）。它原本的用途是「收合狀態下判斷這一組
   值不值得展開」，而同一天改成預設全開之後那個用途就消失了——內容就在下面，數字只是重複一次。 */
.stock-metric-index-page__jump {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* 每一類不放進卡片（2026-09-28「如果要用類似表格的形式呈現，那就不需要放在卡片中，這樣版面更乾淨」）：
   這裡只留「一條分隔線 + 可點的標題列」，內容齊左貼齊表格。 */
/* 分隔線是全站表格那一條淡的（--app-divider，2026-10-23；原本是元件外框那個 3:1 的深灰）；第一組上面也一條，整串上下對稱 */
.stock-metric-index-page__group {
  border-bottom: 1px solid var(--app-divider);
  /* 跟 StockQuestionSection 同一條：跳轉過來時標題不要被固定頁首蓋住 */
  scroll-margin-top: calc(var(--app-header-height) + var(--app-banner-height) + 16px);
}

.stock-metric-index-page__groups {
  border-top: 1px solid var(--app-divider);
}

/* 標題列（箭頭、44px、hover／focus）是 .app-disclosure（main.css）——2026-10-22 方案頁 1B 起加上箭頭，看得出可以收起來。
   展開的內容：說明句與表格之間 12px，下面留 16px 再接分隔線 */
.stock-metric-index-page__group-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* 每一類最後的「其他指標」（2026-12-25，乙）：平常只有一列，打開是一張卡片，只列名稱、三欄；手機一列一個，同目錄的列 */
.stock-metric-index-page__more-card {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 16px;
}

.stock-metric-index-page__more-title {
  margin: 0 0 4px;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--el-text-color-secondary);
}

.stock-metric-index-page__more-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  column-gap: 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.stock-metric-index-page__more-list a {
  display: flex;
  align-items: center;
  min-height: var(--app-control-height);
  color: var(--el-color-primary);
  text-underline-offset: 3px;
}

/* 一類底下的母項（2026-11-29）：母項之間 24px，比母項裡面（說明句與表格 12px）寬，看得出是下一組；最後一組下面 16px 再接分隔線 */
.stock-metric-index-page__section-body {
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 0 0 16px;
}

/* 類名（summary 裡的 h3）大一階，母項名（h4）照原本的 1rem */
.stock-metric-index-page__group-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.stock-metric-index-page__subgroup-title {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
}

/* 一條左緣（2026-11-29，同一句「歪歪的」）：箭頭跟卡片的左緣切齊，類名、母項名、說明句都跟表格裡的字對齊，17px＝卡片框線 1px＋內距 16px。
   .app-disclosure 的箭頭佔 13px、跟字隔 10px，類名原本在 23px，底下的母項名卻在 0，像反過來的階梯 */
.stock-metric-index-page__group > summary,
.stock-metric-index-page__more > summary {
  gap: 4px;
}

.stock-metric-index-page__more .stock-metric-index-page__subgroup-title {
  padding-left: 0;
}

.stock-metric-index-page__subgroup-title,
.stock-metric-index-page__group-body > .stock-answer {
  padding-left: 17px;
}

/* 期別表：說明要折行（.seo-table 預設不折），手機才不會整張左右捲；例子在種類下面一行、灰一階 */
.stock-metric-index-page__periods th,
.stock-metric-index-page__periods td {
  white-space: normal;
}

.stock-metric-index-page__period-examples {
  display: block;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

/* 手機：三欄擠在 343px 裡每格折好幾行，改成每一種兩行——種類（例子接在後面），下一行是看哪一期（粗）與為什麼。表頭只是看不見，
   報讀照舊有欄名 */
@media not all and (min-width: 768px) {
  .stock-metric-index-page__periods thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* <table> 是 SharedTable 畫的，對表格本身要用 :deep（從帶著這一頁屬性的卡片往下找）；tbody／tr 是這一頁的插槽內容，直接寫就好 */
  :deep(.stock-metric-index-page__periods),
  .stock-metric-index-page__periods tbody {
    display: block;
  }

  .stock-metric-index-page__periods tr {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 4px 12px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--app-divider);
  }

  .stock-metric-index-page__periods tr:last-child {
    border-bottom: 0;
  }

  .stock-metric-index-page__periods th,
  .stock-metric-index-page__periods td {
    padding: 0;
    border: 0;
  }

  .stock-metric-index-page__periods th[scope='row'] {
    grid-column: 1 / -1;
    position: static;
    background: transparent;
  }

  .stock-metric-index-page__period-examples {
    display: inline;
    margin-left: 8px;
  }

  .stock-metric-index-page__periods td:first-of-type {
    font-weight: 600;
  }

  .stock-metric-index-page__periods td:last-of-type {
    color: var(--el-text-color-regular);
  }
}

/* height：沒有釘選鈕的列（填權填息、轉投資…）也留按鈕的高度，原本 43px 夾在 67px 之間，一張表高高低低。content-box：高度是按鈕本身，
   內距另外加，跟有按鈕的列一樣高 */
.stock-metric-index-page__pin-cell {
  width: 1%;
  box-sizing: content-box;
  height: var(--app-control-height);
  white-space: nowrap;
  text-align: right;
}

.stock-metric-index-page__pin {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  /* 擋換行要寫在按鈕上，不能只靠 .pin-cell。這一頁為了讓說明文字換行加了
     `:deep(.seo-table td) { white-space: normal }`，特異性 0,2,0 高過 .pin-cell 的 0,1,0，而釘選格
     本身就是一個 td——結果「已釘選」在 88px 的按鈕裡折成兩行，那一列跟著變高（實測 65px vs 48px）。
     min-width 是地板不是天花板，所以 nowrap 之後按鈕會自己長到裝得下。 */
  white-space: nowrap;
  /* 不坐在文字基線上：基線下面那一截會讓有按鈕的列比沒按鈕的高 1px */
  vertical-align: middle;
  gap: 6px;
  /* 全站按鈕的高度與淡底（2026-12-15 的丙；原本 48px 白底加 3:1 框）。手機是下面的純圖示 44×44 */
  min-height: var(--app-control-height);
  /* 104px 是「✓ 已釘選」量到的寬度（比「＋ 釘選」多一個字）。兩個狀態都用它，否則按下去按鈕會從
     88 長到 104、整欄跟著跳一下。手機是純圖示 48×48，下面的 media query 會蓋掉這個值。 */
  min-width: 104px;
  padding: 0 16px;
  border: 1px solid transparent;
  border-radius: var(--el-border-radius-base);
  background: var(--app-tonal);
  color: var(--el-text-color-primary);
  font-size: 1rem;
  cursor: pointer;
}

/* hover 要排除已釘選的狀態：已釘選的底色是主色，hover 改的是底色，寫在一起會蓋掉它（第一版把字改成主色，金字印在金底上，對比 1.00）。
   已釘選的 hover 改成加深底色，字維持白的。 */
.stock-metric-index-page__pin:hover:not(:disabled):not(.is-pinned) {
  background: var(--app-tonal-hover);
}

.stock-metric-index-page__pin.is-pinned:hover:not(:disabled) {
  background: var(--el-color-primary-dark-2);
  border-color: var(--el-color-primary-dark-2);
}

.stock-metric-index-page__pin.is-pinned {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  color: var(--app-on-primary);
}

.stock-metric-index-page__pin-icon {
  font-size: 1rem;
}

.stock-metric-index-page__pin:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 指標清單（搜尋結果與各組的表，.stock-metric-index-page__links）自己的版面。只寫這個 class，不寫 .seo-table：原本寫的是整個
   .seo-table，2026-10-23 加的期別表也被改成兩欄格子、手機上整張散掉。
   全域的 .seo-table 把每一格設成 white-space: nowrap（數字欄要的就是那個），在這一頁會把說明文字切掉，只在這裡覆寫。 */
.stock-metric-index-page__links td,
.stock-metric-index-page__links th[scope='row'] {
  white-space: normal;
}

/* 指標名一欄固定寬（2026-11-29，使用者：「metrics 這個畫面看下去是不是有些地方歪歪的?」）：原本每張表照自己最長的名字（width: 1%），
   說明欄的起點一張一個（377～539px），同一類疊好幾張表就成了鋸齒。13.5rem 裝得下最長的「近 3 年 現金流量股利保障倍數」（13.4rem，
   2330、2886、2882、2548、1293 量的，五家合起來是全部 100 項），48px 是左右內距（儲存格的寬含內距）；搜尋結果的名字後面還有母項名，
   nowrap 讓那張表自己撐寬 */
.stock-metric-index-page__links th[scope='row'] {
  width: calc(13.5rem + 48px);
  white-space: nowrap;
  padding-right: 32px;
}

/* 段落裡的間距（標題、答句、搜尋框、跳轉、表格）是全站問句段落的節奏（main.css 的 .stock-page-section），2026-10-23 拿掉這一頁
   自己的覆寫（gap 8px、答句下 12px）：同一頁上下兩段距離不一樣，使用者：「間距甚麼的似是隨意」 */

/* 手機：整列改成兩欄 grid，釘選鈕跨兩列擺右邊。
   改版前這裡只把 table/tr/td 設成 display: block，而 .pin-cell 一條覆寫都沒有，於是那顆
   88×48 的按鈕變成獨立的一整橫列——量到的列高 132px，六成是它造成的。 */
@media not all and (min-width: 768px) {
  :deep(.stock-metric-index-page__links),
  .stock-metric-index-page__links tbody {
    display: block;
    width: 100%;
  }

  /* 只露出選到的那一類（2026-12-23，丙）：類名就是上面按著的那顆按鈕，標題列不再畫；一類一張貼齊兩側的白卡片，小類是卡片裡的一行灰字 */
  .stock-metric-index-page__groups {
    border-top: 0;
  }

  .stock-metric-index-page__group {
    border-bottom: 0;
  }

  .stock-metric-index-page__group:not(.is-current),
  .stock-metric-index-page__group > summary {
    display: none;
  }

  .stock-metric-index-page__section-body {
    gap: 0;
    margin-inline: -16px;
    padding: 0;
    border-block: 1px solid var(--el-card-border-color);
    background: var(--el-card-bg-color);
  }

  .stock-metric-index-page__group-body {
    gap: 0;
  }

  .stock-metric-index-page__group-body + .stock-metric-index-page__group-body {
    border-top: 1px solid var(--app-divider);
  }

  .stock-metric-index-page__subgroup-title {
    padding: 14px 16px 4px;
    font-size: 0.875rem;
    color: var(--el-text-color-secondary);
  }

  .stock-metric-index-page__group-body :deep(.shared-table) {
    border: 0;
    border-radius: 0;
  }

  .stock-metric-index-page__more {
    border-top: 1px solid var(--app-divider);
  }

  .stock-metric-index-page__more > summary {
    padding-inline: 16px;
  }

  .stock-metric-index-page__more .stock-metric-index-page__subgroup-title {
    padding: 0;
    font-size: 1rem;
    color: var(--el-text-color-primary);
  }

  .stock-metric-index-page__more-card {
    gap: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
  }

  .stock-metric-index-page__more-title {
    margin: 0;
    padding: 14px 16px 4px;
  }

  .stock-metric-index-page__more-list {
    display: block;
    margin-left: 16px;
  }

  .stock-metric-index-page__more-list li {
    border-bottom: 1px solid var(--app-divider);
  }

  .stock-metric-index-page__more-card > :last-child li:last-child {
    border-bottom: 0;
  }

  .stock-metric-index-page__more-list a {
    justify-content: space-between;
    min-height: 44px;
    padding-right: 16px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    text-decoration: none;
  }

  .stock-metric-index-page__more-list a::after {
    content: '';
    flex: none;
    width: 7px;
    height: 7px;
    margin: 0 4px 0 12px;
    border-top: 1.5px solid var(--el-text-color-secondary);
    border-right: 1.5px solid var(--el-text-color-secondary);
    transform: rotate(45deg);
  }

  /* 整列點得到（名稱連結的 ::after 蓋滿這一列），右邊一個小箭頭；名稱與說明各一行，每一列一樣高。線從字的左緣畫到底，不切斷左緣 */
  .stock-metric-index-page__links tr {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 16px;
    grid-template-areas: 'name go' 'hook go';
    align-items: center;
    align-content: center;
    min-height: 44px;
    column-gap: 8px;
    margin-left: 16px;
    padding: 9px 12px 9px 0;
    border-bottom: 1px solid var(--app-divider);
  }

  .stock-metric-index-page__links tr::after {
    content: '';
    grid-area: go;
    justify-self: center;
    width: 7px;
    height: 7px;
    border-top: 1.5px solid var(--el-text-color-secondary);
    border-right: 1.5px solid var(--el-text-color-secondary);
    transform: rotate(45deg);
  }

  .stock-metric-index-page__links .seo-table__link::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  /* 編輯速覽：箭頭換成 ＋／✓。沒有卡片可放的那幾項右邊空著 */
  .is-editing .stock-metric-index-page__links tr {
    grid-template-columns: minmax(0, 1fr) 44px;
    grid-template-areas: 'name pin' 'hook pin';
  }

  .is-editing .stock-metric-index-page__links tr::after {
    content: none;
  }

  .stock-metric-index-page__links tr:last-child {
    border-bottom: 0;
  }

  .stock-metric-index-page__links th[scope='row'] {
    grid-area: name;
    display: block;
    width: auto;
    white-space: normal;
    padding: 0;
    border-bottom: 0;
  }

  .stock-metric-index-page__links .stock-metric-index-page__hook {
    grid-area: hook;
    display: block;
    padding: 0;
    font-size: 0.9375rem;
    color: var(--el-text-color-secondary);
  }

  .stock-metric-index-page__links .stock-metric-index-page__pin-cell {
    display: none;
  }

  /* 壓在整列的連結上面，＋ 才按得到 */
  .is-editing .stock-metric-index-page__links .stock-metric-index-page__pin-cell {
    position: relative;
    z-index: 1;
    grid-area: pin;
    display: block;
    width: auto;
    height: auto;
    text-align: center;
    white-space: normal;
    padding: 0;
  }

  /* 圖示按鈕：觸控面積 44×44，文字進 aria-label。文字節點留著只是被藏起來，不是移除。
     沒有框（2026-10-22，使用者：「手機版本 個股 指標總覽 看起來髒髒的 有不必要的裝飾」，方案頁選 1B）：只剩 ＋，已釘選是實心圓裡的 ✓ */
  .stock-metric-index-page__pin,
  .stock-metric-index-page__pin.is-pinned,
  .stock-metric-index-page__pin.is-pinned:hover:not(:disabled) {
    min-width: 44px;
    width: 44px;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--el-color-primary);
  }

  .stock-metric-index-page__pin .stock-metric-index-page__pin-icon {
    width: 26px;
    height: 26px;
    border-radius: 999px;
  }

  .stock-metric-index-page__pin.is-pinned .stock-metric-index-page__pin-icon {
    background: var(--el-color-primary);
    color: var(--app-on-primary);
  }

  /* 拿掉框線、底線與底色（1B）：表格不另塗底色、一列只留 tr 那一條線（原本 td 自己的線跟它錯開成兩條，沒有釘選鈕的那一列剩一小段），
     名稱是深色粗體、不加底線：整頁是一份連結清單，可以點靠右邊的箭頭（2026-12-23，原本每一個名稱都是金色） */
  :deep(.stock-metric-index-page__links),
  .stock-metric-index-page__links th[scope='row'] {
    background: transparent;
  }

  .stock-metric-index-page__links td {
    border-bottom: 0;
  }

  .stock-metric-index-page__links .seo-table__link {
    font-weight: 600;
    color: var(--el-text-color-primary);
    text-decoration: none;
  }

  .stock-metric-index-page__pin-text {
    display: none;
  }

  /* 全域讓 .seo-table 的第一個 th 黏在左邊（寬資料表要的），目錄頁不需要，而且 th 在這裡已經是
     display: block，黏著本來就失效。明寫出來免得以後有人以為它還在作用。 */
  .stock-metric-index-page__links tbody th:first-child {
    position: static;
  }
}
</style>
