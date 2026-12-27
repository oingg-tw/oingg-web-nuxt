// 使用者釘在個股側邊欄的指標（2026-09-26「指標要可以自選加入到左邊的 sidebar」）。
//
// 側邊欄同一天砍成固定幾列，其餘 57 個指標頁搬到 /stock/{code}/metrics 這個目錄頁。釘選就是把目錄頁上
// 的某一項拉回側邊欄——那幾列固定的是骨幹，釘選是各人自己的那幾列。
//
// **陣列順序就是側邊欄的順序**，所以新釘的排在最後而不是排回它在目錄裡的位置：使用者剛按下去，眼睛在
// 按鈕上，最後一列是唯一不用找就看得到的位置。業務中台 那一欄原樣保留順序、不排序不去重，就是為了這件事。
//
// 持久化在 /users/me/pinned-metrics（業務中台 e9c0786，2026-10-08；之前是 stock-detail-preferences 的 pinnedMetricSlugs，隨卡片
// 偏好鏈一起刪了，使用者決定開一支只放釘選的端點補回來）。同步寫在 useStockPinnedMetricsSync，從 app.vue
// 登記、不綁在元件上（useAppOnce）：綁在元件上的話卸載就被停掉，存檔會靜默失效（2026-09-09 真的發生過）。
//
// 未登入也能釘，只是留在記憶體裡、重新整理就沒了；登入後由 useStockPinnedMetricsSync 存進帳號。
//
// **這個檔案刻意不 import 任何東西。** 它被 useStockPinnedMetricsSync 用，而那支在 app.vue 的 setup 裡跑，是整個 app 最早的初始化
// 路徑之一。第一版把 slug → 節點的查表也放在這裡，於是 app.vue 得連帶載入 stock-page-nav（以及它 import 的 Element Plus 圖示套件），
// 整個 app 初始化直接失敗、全站 SSR 只剩空殼——連首頁都是。查表搬到 useStockPinnedMetricNodes()，只有真的要渲染那些列的元件才會載入它。
const STORAGE_KEY = 'stock-pinned-metric-slugs'

// 一次最多釘幾個：20（2026-12-10，使用者：「個股 加入指標 開放到 20 檔」）。業務中台那一欄的上限是 50。之前的 12 是為了側邊欄：
// 固定三列再加 12 列，手機當時的 <details> 抽屜（60dvh ≈ 10 列）就裝不下。現在桌機的側邊欄（AppNavRail）與手機的「目錄」面板
//（AppBottomNav，60dvh）都會自己捲動，釘選也主要畫成指標速覽的卡片
export const PINNED_METRIC_LIMIT = 20

// 未登入（以及登入但從沒存過）的預設釘選（2026-09-28「要設計 預設已經選好的幾個指標給 未登入用戶，
// 這樣比較合理 也降低學習成本」）。第一版是空陣列，於是新訪客看到的側邊欄只有那幾列固定的，而釘選這個
// 功能要先讀懂目錄頁才會被發現。
//
// 五支排成一條提問鏈，不是五個獨立的好指標：
//
//   殖利率    我能領多少        ← 退休族的入場券
//   股東權益報酬率  公司幫我把錢用得好不好
//   每股盈餘      公司到底有沒有賺
//   負債比率      會不會倒
//   本益比        買貴了沒
//
// **挑選的硬條件是資料覆蓋率**，不是「哪五個最重要」——預設釘選的指標如果常態缺值，那就是新訪客的
// 第一印象。2026-09-28 均勻抽 124 檔、實得 92 檔量到：
//
//   負債比率 100%／本益比 97.8%／每股盈餘 97.8%／盈餘發放率 75.0%
//
// 盈餘發放率那 25% 缺的是虧損公司（nullReason: zero_or_negative_denominator），不是資料缺口，
// 而且那一頁會照實說「盈餘發放率無法計算」與原因（2026-12-03 前是「為 無法計算」）——實測 1101 台泥，五個問句 h2 與表格都在。相對地
// ROIC 有 41% 是 null 且 nullReason 自相矛盾，所以不論它多有名都不會進這個清單。
//
// **2026-09-29 盈餘發放率換成股東權益報酬率**（使用者指示）。用同一套抽法重量，換過去在覆蓋率上
// 也是改善，不只是換一個指標：
//
//   股東權益報酬率 98.5%（缺 2 檔，insufficient_history）
//   盈餘發放率     77.3%（缺 30 檔，其中 29 檔是 zero_or_negative_denominator ＝ 虧損公司）
//
// 提問鏈也更順：原本第二問「這樣發得出來嗎」是接在殖利率後面的追問，跟後面三問不同層級；
// 換成 ROE 之後五問各自問一件事——領多少、用得好不好、有沒有賺、會不會倒、買貴了沒。
// 盈餘發放率沒有消失，它仍在指標目錄的「股利」母項裡，只是不再是預設。
//
// 只佔上限的一小部分（現在是 20 個裡的 7 個）：預設是起點不是成品，要留位置給使用者自己加。
//
// 改這裡要同時確認 slug 真的存在——不存在的 slug 會被 useStockPinnedMetricNodes 靜靜濾掉（那是刻意
// 的，讓下架一個頁面不需要去改每個人存的資料），所以打錯字的症狀是「那一列就是不出現」，不會報錯。
// 那一支有一個 dev-only 的檢查會叫出來。
// 2026-10-06 本益比移到第一個（使用者指示，同時決定 summary 卡不放 PER/PBR/殖利率）：「買貴了沒」是
// 最常被先問的那一個，其餘四問的順序不變。指標歷史 2026-10-06 加進來、2026-10-07 拿掉（「指標歷史
// 請從自選指標移除」）：它是整頁表格不是一支指標，放進「指標速覽」只會是一列沒有數值的連結。
// 它在全部指標頁的「原始財報」底下仍然找得到。
// 2026-11-08 重排（使用者：「重新安排預設的卡片」）：基本資料卡排第一，桌機兩欄時每一列回答一組問題——基本資料／本益比（什麼公司、
// 貴不貴）、ROE／每股盈餘（會不會賺錢）、殖利率／負債比率（配多少、安不安全）。ROE 與每股盈餘在 1280 寬是 494px（期別切換換行），
// 排在同一列就不會把別的卡片框拉高。已經存過自選的帳號不動
// 2026-11-27 六面向的雷達圖排第二（使用者：「指標速覽 會是雷達圖」「雷達圖放進預設」，再問「預設第二張如何?」），跟基本資料同一列
//（什麼公司、在上市櫃公司裡排在哪裡）。多了一張之後配股配息往前跟本益比同一列（貴不貴、配多少），ROE 與每股盈餘照舊同一列
//（它們比別的卡片高），負債比率最後
// 2026-11-29 景氣循環度放進預設（使用者：「卡片放進預設」）：排最後，跟負債比率同一列（安不安全、是不是景氣循環股）。興櫃不畫
//（LISTED_ONLY_KINDS），金融保險業與建材營造業的卡片寫不適用的原因
// 2026-12-05 個股輪廓拿出預設（使用者：「還是把個股輪廓的加權總分放回來。但是不要讓它是任何情況的預設值就好」「只要讓輪廓卡片不要成為
// 預設速覽就好了」）：卡片標題寫整體百分位（使用者 12-21：「不回預設」）。其餘回到 11-08 的排法：基本資料／本益比、
// ROE／每股盈餘（兩張都高，同一列才不把別張撐高）、配股配息／負債比率，景氣循環度一張在最後。已經存過自選的帳號不動
// 2026-12-21 現金殖利率換成現金股利（使用者：「個股的預設卡片 未來要把 個股輪廓中的股利拆出。另外設計卡片專門分析現金股利」，選「取代」）：
// 七個數字的清單卡片（cash-dividend-card.ts），同一個位置；現金殖利率的圖照舊可以自己釘。個股輪廓不回預設（使用者選「不回預設」）。
// 已經存過自選的帳號不動
export const DEFAULT_PINNED_METRIC_SLUGS = [
  'profile',
  'pe-ratio',
  'roe',
  'eps',
  'cash-dividend',
  'debt-ratio',
  'cyclicality'
] as const

// 上次登入時帳號裡的那一份記在 cookie（2026-10-23，使用者：「stock/1795 重新整理的時候 sidebar 會彈跳展開 因為我塞了不少選項」）：
// 釘選存在帳號裡，要等 Firebase 在瀏覽器恢復登入、GET 回來才知道——伺服器先畫預設的 5 列，載下來變 12 列，置中的側邊欄整條往上跳、
// 指標速覽的圖卡也從 5 張變 12 張。伺服器照 cookie 畫，載下來的通常一模一樣就不會動。只記登入的人的（同步那支在 GET、PUT 成功時寫），
// 登出時清掉、換回預設。cookie 是使用者改得到的值：只收字串、最多 PINNED_METRIC_LIMIT 個；不認得的 slug 由 useStockPinnedMetricNodes 濾掉
const REMEMBERED_KEY = 'stock-pinned-metrics'
const rememberedPins = (value: unknown): string[] | null =>
  Array.isArray(value) && value.length ? currentPinSlugs(value.filter((slug): slug is string => typeof slug === 'string')).slice(0, PINNED_METRIC_LIMIT) : null

// 併進母頁的頁（MERGED_METRIC_SLUGS，metric-pages.ts）：釘過的換成母頁、重複的只留一張，卡片不會因為下架而不見（其他下架的頁照舊由
// useStockPinnedMetricNodes 靜靜濾掉）。只換讀出來的，不主動改寫帳號裡存的那一份
export const currentPinSlugs = (slugs: string[]): string[] => [...new Set(slugs.map(slug => MERGED_METRIC_SLUGS[slug] ?? slug))]

export function useStockPinnedMetrics() {
  const remembered = useCookie<string[] | null>(REMEMBERED_KEY, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', default: () => null })
  // 展開成新陣列：useState 的初始值會被 toggle 直接 mutate，共用同一個參考會把常數本身改掉。
  const pinnedSlugs = useState<string[]>(STORAGE_KEY, () => rememberedPins(remembered.value) ?? [...DEFAULT_PINNED_METRIC_SLUGS])

  const isPinned = (slug: string) => pinnedSlugs.value.includes(slug)
  const isFull = computed(() => pinnedSlugs.value.length >= PINNED_METRIC_LIMIT)

  function toggle(slug: string) {
    if (isPinned(slug)) {
      pinnedSlugs.value = pinnedSlugs.value.filter(existing => existing !== slug)
      return
    }
    if (isFull.value) return
    pinnedSlugs.value = [...pinnedSlugs.value, slug]
  }

  // 排序（2026-10-06「請設計機制可以排 sidebar 項目的順序」；2026-10-07 起操作介面在指標速覽的表格裡）。
  // 換一個新陣列而不是原地 splice：同步的 watcher 看的是 ref 本身換掉，原地改不會觸發存檔。
  // 跟畫面上的前一個或後一個（shown）對調：釘選裡可能有這家公司看不到的（全國房市），照原始清單的隔壁換，按一下會看不出變化
  function move(slug: string, offset: -1 | 1, shown: string[]) {
    const from = pinnedSlugs.value.indexOf(slug)
    const to = pinnedSlugs.value.indexOf(shown[shown.indexOf(slug) + offset] ?? '')
    if (from < 0 || to < 0) return
    const next = [...pinnedSlugs.value]
    ;[next[from], next[to]] = [next[to]!, next[from]!]
    pinnedSlugs.value = next
  }

  // 同步那支用：記住帳號裡的這一份（null＝清掉，下次伺服器畫預設）、現在的清單是不是從 cookie 來的
  const remember = (slugs: string[] | null) => { remembered.value = slugs?.length ? [...slugs] : null }
  const hasRemembered = () => rememberedPins(remembered.value) !== null

  return { pinnedSlugs, isPinned, isFull, toggle, move, remember, hasRemembered }
}
