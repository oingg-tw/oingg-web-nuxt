<script setup lang="ts">
import { Star, StarFilled, Share, Close } from '@element-plus/icons-vue'
import type { Stock } from '~/composables/stock/useStocks'

// 摘要卡不放說明文字（2026-11-08，使用者：「Summary不該放說明文字」）：代號、名稱、全名、股價與漲跌，加上帶日期的狀態（停止買賣、下市；
// 2026-11-22 加會計師示警）。
// 面額那句（「名稱後的 *：每股面額 2.5 元，不是一般的 10 元」，2026-10-22 起）與興櫃那句（「興櫃股票以議價方式交易，這是最後一筆成交價…」）同日拿掉
const props = defineProps<{
  stock: Stock
  // Added 2026-09-15 per direct request ("Summary占太多空間了，名稱可以用短名嗎？比如台積電") —
  // stock.name is the full legal registered name (e.g. "台灣積體電路製造股份有限公司"), which on
  // a phone-width card routinely wraps to 2 lines and eats a lot of the card's own vertical
  // space. Reuses the exact same NormalizedCompanyProfile.shortName field/fallback chain
  // useStockDetailSummary.ts's own stockShortName already established — not derived
  // independently here, so both places stay in sync automatically. Falls back to the full name
  // itself at the call site, same "graceful degrade" convention as stockShortName's own definition.
  shortName: string
  // The page's own subject (公司健檢／配股配息／…), rendered INTO this card's single <h1> — see
  // the heading comment in the template. Every /stock/:code sub-page passes its own.
  topic: string
}>()

// 公司 logo（2026-09-23）— fetched here rather than passed down, because every one of the twelve
// pages that render this card would otherwise have to thread the same prop through.
//
// THE CARD RESERVES NO SPACE FOR IT. Roughly a quarter of the market has no logo（1,533 of 1,985；
// 2330 台積電 among them, its site answers crawlers with 403）, so an empty slot would be the
// common case, not the exception. Nothing stands in for a missing one either — no initial, no
// generated mark — because a placeholder asserts we hold something we do not, the same line this
// app holds against filling a chart's gaps.
//
// 特別股與 ETF 的個別頁也用這張卡（2026-10-15）：特別股畫發行公司的 logo（2881A → 2881）；ETF 畫發行投信的（2026-11-24，A＋5 碼的
// 投信代號，公開觀測站 manifest 的 issuerLogos），沒有投信代號就不畫。REIT 畫管理機構或所屬集團的（2026-11-26，manifest 的 reitLogos，
// 鍵是大寫代號 01001T）
const isReit = computed(() => /^\d{5}T$/.test(props.stock.code))
const logoSymbol = computed(() => /^[1-9]\d{3}/.exec(props.stock.code)?.[0] ?? props.stock.issuer?.code ?? (isReit.value ? props.stock.code : null))
// logo 不會變（2026-10-23）：換頁時沿用已經抓過的那一份，不重抓；第一次抓也不擋換頁（lazy，伺服器照樣等）。原本每次換頁都重抓並等它
const { data: logoData } = await useAsyncData(
  () => `stock-logo-${logoSymbol.value ?? 'none'}`,
  () => (!logoSymbol.value ? Promise.resolve(null) : logoSymbol.value.startsWith('A') ? $fetch(`/api/issuer/${logoSymbol.value}/logo`) : isReit.value ? $fetch(`/api/reit/${logoSymbol.value}/logo`) : $fetch(`/api/stock/${logoSymbol.value}/logo`)),
  { watch: [logoSymbol], default: () => null, lazy: true, getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key] }
)
const logo = computed(() => logoData.value?.logo ?? null)

const haltText = computed(() => tradingHaltText(props.stock.tradingHalt))
const delistText = computed(() => delistingText(props.stock.delisting))
const statusItems = computed(() => tradingStatusItems(props.stock.tradingStatuses))
const auditText = computed(() => auditorWarningText(props.stock.auditOpinions))

// 加入觀察清單（2026-10-19 多組觀察清單）：星號按下去跳出勾選選單（WatchlistPickerPanel），這張卡就是唯一的負責者——原本 25 個頁面
// 一路把 isFavorite／toggleFavorite 往下傳，現在卡片自己讀 useStocks。訪客按下去是登入。手機一列、桌機右上角各一顆，各自一個 popover
const { listsContaining } = useStocks()
const isFavorite = computed(() => listsContaining(props.stock.code).length > 0)
const currentUser = useCurrentUser()
const authResolved = useAuthResolved()
const { open: openLogin } = useLoginDialog()
const isGuest = computed(() => authResolved.value && !currentUser.value)
const pickerOpen = ref<'mobile' | 'desktop' | null>(null)
function onFavoriteClick() {
  if (isGuest.value) openLogin()
}
// Esc 關掉選單時把焦點還給星號按鈕（鍵盤使用者不會掉回頁首）
const starButtons = { mobile: ref<{ ref?: HTMLElement } | null>(null), desktop: ref<{ ref?: HTMLElement } | null>(null) }
const mobileStar = starButtons.mobile
const desktopStar = starButtons.desktop
function closePicker() {
  const which = pickerOpen.value
  pickerOpen.value = null
  if (which) nextTick(() => starButtons[which].value?.ref?.focus())
}

// Share button added 2026-09-15 per direct request ("加上 share button"): the native OS share sheet
// first, clipboard-copy as the fallback — that logic lives in app/utils/share-link.ts since
// 2026-10-19, shared with the share-link dialog.
function shareStock(): void {
  void shareLink(`${props.shortName} ${props.stock.code} ${props.topic}`, window.location.href)
}

// QR code share added 2026-09-15 per direct request ("要有QR Code分享功能一樣放在左上角 一樣是個
// icon") alongside the existing navigator.share button — covers the "someone standing next to me
// wants this exact page, no chat app in common" case navigator.share can't (that always requires
// a target app to hand the link to).
// 2026-11-19 改版（使用者看過設計稿 https://claude.ai/artifact/C9WZqV4Ym25k3aKg6F1niL 選 B3）：上緣一條主色的品牌條（網站標誌＋名稱），
// 公司 logo、代號與簡稱、這一頁的主題，大的 QR 碼，不放數字（「我擔心B的資訊太多」）。QR 碼網站自己畫（同日「我贊同自己產生」）：
// 原本每次打開都把這一頁的網址送給 api.qrserver.com 換一張圖，它一掛就破圖。uqr 打開時才載入，不進每個個股頁的 bundle。
// 容錯 H：正中間蓋著網站標誌（約 5% 面積，H 補得回 30%）
const qrSrc = ref<string | null>(null)
const qrFailed = ref(false)
async function openQr() {
  qrDialogVisible.value = true
  qrFailed.value = false
  try {
    const { renderSVG } = await import('uqr')
    qrSrc.value = `data:image/svg+xml,${encodeURIComponent(renderSVG(window.location.href, { ecc: 'H', border: 0, pixelSize: 1 }))}`
  } catch {
    // 部署後還開著的舊頁面：舊版的程式片段已經不在，載不到
    qrFailed.value = true
  }
}

// Switched from el-popover to el-dialog 2026-09-15 per direct follow-up ("QR Code打開時 要讓背景
// 是灰色壟罩。避免視覺失焦") — a popover has no backdrop/mask at all, the rest of the page stayed
// fully visible and interactive behind it, which is exactly the "視覺失焦" (visual focus not
// pulled anywhere) the request is about. el-dialog gives the standing dimmed-mask behavior every
// other modal in this app already gets for free, no custom overlay needed.
const qrDialogVisible = ref(false)

</script>

<template>
  <!-- ONE DOM tree for every width (2026-09-19, the stock-detail a11y/SEO redesign) — replaces the
       2026-09-16 pair of parallel `.summary-card__desktop`/`.summary-card__mobile` trees that both
       shipped in the SSR HTML and were swapped by a media query. That pair meant every stock page
       carried TWO <h1>s (both copies of the same "give jump-by-heading somewhere to land" idea,
       written on different days for the two responsive variants — never a deliberate double), and
       the desktop copy even had the 加入最愛 button INSIDE the heading, so its accessible name
       read「台灣積體電路製造股份有限公司 2330 加入最愛」. Now: exactly one <h1>, no controls inside
       it, and the mobile-vs-desktop arrangement (centered vs. left-aligned title/name/price
       stack) is purely a CSS swap on `.summary-card__body` — same "no JS width check, no
       post-hydration DOM swap"
       convention the old two-tree version was itself trying to honor, without the duplicate
       markup. Mobile-only share/QR corner buttons are CSS-hidden at desktop width (per the
       earlier decision "電腦版不會有 share 與 QR Code"), not a second template.

       The <h1> is「{短名} {代碼} {頁面主題}」— the page's own subject is part of it, so each
       /stock/:code sub-page has one distinct, complete heading (台積電 2330 公司健檢 vs 台積電
       2330 配股配息) instead of a shared identity heading plus a second page-level <h1> below it.
       shortName (not the full legal name) is the search vocabulary people actually type; the full
       name is demoted to the <p> right after, shown at desktop width only. -->
  <!-- body-style padding trimmed 20px→12px top/bottom 2026-09-21（「公司卡片先打薄」, found via a
       first-screen-answer measurement: /stock/2330/eps's real numeric answer landed at 538px on a
       900px viewport, 60% down the fold, well past the "answer in the first 20% of the viewport"
       bar a pSEO research doc names — this card was the single largest contributor at 240px, ahead
       of the breadcrumb's 48px). Horizontal padding (20px) untouched — this only removes the
       card's own top/bottom whitespace. -->
  <el-card class="summary-card" shadow="never" :body-style="{ padding: '12px 20px' }">
    <div class="summary-card__corner-right">
      <!-- `warning`（琥珀色）是全站收藏／星號的既有顏色（StockExDividendCard 也用）；`plain` 未收藏時是主題正確的描邊、收藏後整顆
           填色，不新增色票（2026-09-14，預設灰圓鈕在深色模式像沒樣式的灰點）。2026-09-19 起圖示＋可見文字，不需要 aria-label。
           桌機限定——手機用上面那一列。 -->
      <el-popover
        :visible="pickerOpen === 'desktop'"
        trigger="click"
        placement="bottom-end"
        :width="300"
        :teleported="false"
        :disabled="isGuest"
        @update:visible="(open: boolean) => { pickerOpen = open ? 'desktop' : null }"
      >
        <template #reference>
          <el-button ref="desktopStar" type="warning" :plain="!isFavorite" class="summary-card__favorite-btn" :aria-expanded="pickerOpen === 'desktop'" aria-haspopup="true" @click="onFavoriteClick">
            <el-icon aria-hidden="true"><component :is="isFavorite ? StarFilled : Star" /></el-icon>{{ isFavorite ? '已加最愛' : '加入最愛' }}
          </el-button>
        </template>
        <WatchlistPickerPanel :code="stock.code" :name="shortName" @close="closePicker" />
      </el-popover>
    </div>

    <div class="summary-card__body">
      <!-- A FIXED HEIGHT and a flexible width, not the 48/64px square this card carried until the
           Brandfetch era ended. 443 of the 1,319 measurable logos（34%）are wordmarks wider than
           1.5:1 — mops now takes them from a company's own site, where JSON-LD/og:image/header
           artwork is routinely a horizontal lockup rather than an icon. A 400×80 wordmark inside a
           64×64 `contain` box renders 64×13 and cannot be read.
           Every logo sits on a white chip（2026-11-13: dark artwork on transparency vanished on the dark
           theme's card）, so it reads the same in both themes.
           `needs-dark` flips the chip behind the ~108 logos that are near-white on transparency:
           they are correct artwork, just drawn for a dark site footer, and on this app's light card
           they would be invisible. Measured per file by mops（mean luminance over opaque pixels
           plus the opaque ratio）— luminance alone would also flag the 211 bright logos that carry
           their own light background and look fine as they are. -->
      <img
        v-if="logo"
        :src="logo.url"
        :alt="stock.issuer ? `發行投信 ${stock.issuer.name} 的識別標誌` : isReit ? `${shortName} 管理機構的識別標誌` : `${shortName} 公司識別標誌`"
        :width="logo.width ?? undefined"
        :height="logo.height ?? undefined"
        class="summary-card__logo"
        :class="{ 'summary-card__logo--needs-dark': logo.needsDarkBackdrop }"
        :style="logo.maxHeight ? { '--logo-max-height': `${logo.maxHeight}px` } : undefined"
        loading="lazy"
        decoding="async"
      >
      <!-- Explicit spaces between the three spans: Vue's whitespace condensing drops the
           newline-only text between sibling elements, so without these the heading's own text
           (what a screen reader's heading list announces and what innerText returns) ran
           together as「2330台積電Piotroski F-Score」(measured 2026-09-19). The flex layout
           ignores whitespace text nodes, so nothing visual changes.
           Code BEFORE name since 2026-09-21（「summary-card__title 順序上 公司代碼要放前面」）—
           this heading only. The <title>, the meta description and the breadcrumb crumb all still
           lead with the name (useStockPageSeo.ts / stock-digest.ts build those); they were left
           alone deliberately rather than swept along, since those three are the SEO-facing
           strings and this was a request about the on-screen heading.
           The topic span was briefly pulled out of this heading 2026-09-20 and put back the same
           day once the reason for it came up: it is what makes each of a symbol's 7 sub-pages
           carry a DISTINCT <h1> (台積電 2330 配股配息 vs 台積電 2330 財務報表 …). Without it all
           seven headings read「台積電 2330」, which is the duplicate-heading shape this whole page
           set was built to avoid. The breadcrumb names the current page too now — that's
           deliberate overlap between a navigational trail and a page heading, not duplication to
           clean up (see useStockPageSeo.ts's own comment). -->
      <h1 class="summary-card__title">
        <span class="summary-card__code">{{ stock.code }}</span>{{ ' ' }}<span class="summary-card__name">{{ shortName }}</span>{{ ' ' }}<!--
          全額交割、處置、可能達處置、注意股（2026-11-24，使用者選「名稱旁加小標籤」：「因為底下多出一兩行文字實在破壞排版」）：簡稱後面的短標籤，
          同一列、不多一行（手機的主題本來就自己一行）。顏色只是加強（琥珀色框，跟漲跌色無關；只靠顏色色盲與朗讀器看不出、紅色在台股是漲），
          字才是內容，所以標籤在 h1 裡、朗讀時跟名稱一起念。點開是帶日期的那一句與證交所要求的資料來源，頁尾的資料來源也有一行（StockPageShell）
        --><el-popover v-for="item in statusItems" :key="item.label" trigger="click" placement="bottom-start" :width="280" :teleported="true">
          <template #reference>
            <button type="button" class="summary-card__flag">{{ item.label }}</button>
          </template>
          <p class="summary-card__flag-text">{{ item.text }}</p>
          <p class="summary-card__flag-source">資料來源：臺灣證券交易所、證券櫃檯買賣中心</p>
        </el-popover>{{ ' ' }}<span class="summary-card__topic">{{ topic }}</span>
      </h1>
      <p v-if="stock.name !== shortName" class="summary-card__legal-name">{{ stock.name }}</p>
      <!-- Price stacked above change/percent at mobile width (2026-09-16, "股價變動放在股價下面"),
           side by side on one baseline at desktop width — same two elements, CSS only. -->
      <!-- 沒有股價就整塊不渲染，而不是印「－」與「－ (－%)」（2026-10-01）。三個破折號看起來像壞掉，
           而且會讓讀者以為我們有這個數字只是沒載到。 -->
      <div v-if="stock.price !== null" class="summary-card__price">
        <span class="summary-card__price-value">{{ formatStockValue(stock, 'price') }}</span>
        <span class="summary-card__price-change" :class="priceDirectionClass(stock.change)">
          {{ formatStockValue(stock, 'change') }} ({{ formatStockValue(stock, 'changePercent') }}%)
        </span>
      </div>
      <!-- 停止買賣、下市（2026-10-22，使用者：「做吧」「好」）：期間股價與逐日指標都停住，不說的話讀者會以為資料壞了。是帶日期的狀態，不是說明 -->
      <p v-if="haltText" class="summary-card__status">{{ haltText }}</p>
      <p v-if="delistText" class="summary-card__status">{{ delistText }}</p>
      <!-- 會計師示警（2026-11-22，使用者「按照建議執行」）：最近一期是繼續經營疑慮、無法表示意見或年報保留意見，帶期別的狀態 -->
      <p v-if="auditText" class="summary-card__status">{{ auditText }}</p>
    </div>

    <!-- 手機的三顆按鈕是卡片的頁尾（2026-10-22，使用者：「summary-card 也一起設計吧」，方案頁選 2B）：沒有框、整排平分、上面一條線，
         同持股卡片的「明細」。原本是卡片最上面一整列有框的按鈕（加入最愛還是黃框黃底），手機上整張卡片 242px 高。
         2026-09-19 起圖示＋可見文字（介面複雜度檢討：單一圖示圓鈕不合「圖示＋文字」的規則）。桌機不顯示這一列，最愛是右上角那一顆
         （.summary-card__corner-right），「電腦版不會有 share 與 QR Code」 -->
    <div class="summary-card__mobile-actions">
      <el-button text class="summary-card__action-btn" @click="shareStock">
        <el-icon aria-hidden="true"><Share /></el-icon>分享
      </el-button>
      <!-- 真正的 QR 圖示（2026-09-15，「請找真正的qr code icon」）：@element-plus/icons-vue 沒有 QR 字形（Grid 看起來只是格子），
           用一個內嵌 SVG（三個定位角＋散點，QR 閱讀器圖示的通用語法），不打網路、不加套件。 -->
      <el-button text class="summary-card__action-btn" @click="openQr">
        <svg class="summary-card__qr-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true">
          <path d="M3 3h7v7H3V3zm2 2v3h3V5H5zM3 14h7v7H3v-7zm2 2v3h3v-3H5zM14 3h7v7h-7V3zm2 2v3h3V5h-3zM14 14h3v3h-3v-3zM19 14h2v2h-2v-2zM14 19h2v2h-2v-2zM19 19h2v2h-2v-2zM17 17h2v2h-2v-2z" />
        </svg>QR 碼
      </el-button>
      <el-popover
        :visible="pickerOpen === 'mobile'"
        trigger="click"
        placement="bottom-end"
        :width="300"
        :teleported="false"
        :disabled="isGuest"
        @update:visible="(open: boolean) => { pickerOpen = open ? 'mobile' : null }"
      >
        <template #reference>
          <el-button ref="mobileStar" text type="warning" class="summary-card__action-btn" :aria-expanded="pickerOpen === 'mobile'" aria-haspopup="true" @click="onFavoriteClick">
            <el-icon aria-hidden="true"><component :is="isFavorite ? StarFilled : Star" /></el-icon>{{ isFavorite ? '已加最愛' : '加入最愛' }}
          </el-button>
        </template>
        <WatchlistPickerPanel :code="stock.code" :name="shortName" @close="closePicker" />
      </el-popover>
    </div>

    <!-- Dimmed backdrop 2026-09-15 per direct follow-up ("QR Code打開時 要讓背景是灰色壟罩。避免
         視覺失焦") — replaces an earlier el-popover, which has no mask/backdrop at all (the rest
         of the page stayed fully visible and interactive behind it). el-dialog gives the same
         dimmed-mask behavior every other modal in this app already gets, no custom overlay
         needed. append-to-body for the same reason every other dialog in this app uses it (see
         GuruBadgeCard.vue's own comment) — this button sits inside an absolutely-positioned
         corner group, an ancestor's own overflow/stacking context could otherwise clip it. -->
    <!-- 2026-11-19 B3：品牌條是彈窗的標頭（標題「掃描開啟此頁面」只給報讀器，el-dialog 的 aria-labelledby 指向它），× 是站上自己的 44px 鈕 -->
    <el-dialog v-model="qrDialogVisible" class="summary-qr" width="min(343px, calc(100vw - 32px))" :show-close="false" append-to-body>
      <template #header="{ titleId }">
        <div class="summary-qr__band">
          <span class="summary-qr__brand"><span class="summary-qr__glyph" aria-hidden="true" />安盈選股</span>
          <h2 :id="titleId" class="visually-hidden">掃描開啟此頁面</h2>
          <button type="button" class="summary-qr__close" aria-label="關閉" @click="qrDialogVisible = false">
            <el-icon aria-hidden="true"><Close /></el-icon>
          </button>
        </div>
      </template>
      <div class="summary-qr__body">
        <!-- 沒有 logo 的公司（約三分之一）不留位置、不放替代圖，同上面的卡片 -->
        <p class="summary-qr__identity">
          <img
            v-if="logo"
            :src="logo.url"
            alt=""
            :width="logo.width ?? undefined"
            :height="logo.height ?? undefined"
            class="summary-qr__logo"
            :class="{ 'summary-qr__logo--needs-dark': logo.needsDarkBackdrop }"
          >
          <span class="summary-qr__name">{{ stock.code }} <strong>{{ shortName }}</strong></span>
          <span class="summary-qr__topic">{{ topic }}</span>
        </p>
        <p v-if="qrFailed" class="summary-qr__failed">QR 碼暫時產生不了，請改用「分享」傳連結。</p>
        <!-- 固定大小的白底：深色模式也是白底黑格，相機才掃得到；QR 碼還沒畫好時先佔住位置 -->
        <div v-else class="app-card summary-qr__tile">
          <template v-if="qrSrc">
            <img :src="qrSrc" :alt="`開啟 ${shortName} ${topic}這一頁的 QR 碼`" class="summary-qr__code">
            <span class="summary-qr__mark" aria-hidden="true"><img src="/images/logo-white.png" alt=""></span>
          </template>
        </div>
      </div>
      <!-- Visible "關閉" button (2026-09-19, interface-complexity review) — see element-plus.css's own
           .dialog-close-button comment. -->
      <template #footer>
        <el-button class="dialog-close-button summary-qr__done" @click="qrDialogVisible = false">關閉</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<style scoped>
/* position:relative anchor for the two corner icon groups — el-card's own root is this
   component's outermost box, so absolute children measure top/left/right against the whole
   card's edge (including its own padding), landing them in the visual corners. */
.summary-card {
  position: relative;
  border-radius: 12px;
  /* el-card 預設 overflow: hidden，會把星號的清單選單裁掉（選單不搬到 body：搬過去 Tab 順序就斷了） */
  overflow: visible;
}

/* The condensed pinned bar that lived here from 2026-09-10 until 2026-09-21 is GONE — template,
   its IntersectionObserver, all its .summary-card__sticky-* rules, and the two @media blocks
   (max-width: 600px and print) that existed only to hide it. Removed per「summary-card__sticky-bar
   可以拿掉了，在最初始的卡片設定拿掉以後它的意義就不大了」, and the reasoning holds: it was
   introduced to keep logo/name/price/最愛 reachable after scrolling past a card that was then tall
   enough to be worth escaping (a logo row, a 40px price and a whole 6-field stat grid). That card
   has since been thinned twice — the PER/PBR/殖利率 stat row came out site-wide on 2026-09-21 —
   so the thing the bar was a shortcut PAST is now barely taller than the bar itself was.
   Restore from git if a taller card ever comes back; nothing else in the app referenced it. */

/* 手機的卡片頁尾（2026-10-22 方案頁 2B）：貼齊卡片左右與底邊（抵掉 body 的 12px 20px 內距），三顆平分、沒有框，上面一條線。線用內陰影畫：
   文字按鈕的框被 main.css 的高對比模式規則蓋掉。不設 overflow: hidden——最愛的清單選單（不搬到 body）會被裁掉，圓角改由兩端的按鈕自己帶 */
.summary-card__mobile-actions {
  display: flex;
  margin: 12px -20px -12px;
  box-shadow: inset 0 1px 0 var(--el-border-color-lighter);
}

/* margin 歸零：Element Plus 的 `.el-button + .el-button { margin-left: 12px }` */
.summary-card__mobile-actions .summary-card__action-btn {
  flex: 1;
  min-height: 44px;
  margin: 0;
  padding: 0 8px;
  border-radius: 0;
  font-size: 1rem;
}

.summary-card__mobile-actions .summary-card__action-btn + .summary-card__action-btn {
  box-shadow: inset 1px 0 0 var(--el-border-color-lighter);
}

.summary-card__mobile-actions .summary-card__action-btn:first-child {
  border-bottom-left-radius: 12px;
}

.summary-card__mobile-actions .summary-card__action-btn:last-of-type {
  border-bottom-right-radius: 12px;
}

/* Desktop-only absolutely-positioned 最愛 button (2026-09-19) — the mobile-width equivalent now
   lives in .summary-card__mobile-actions above instead; kept as a separate element (not just a
   CSS-repositioned copy of the same one) so it can stay absolutely positioned in the corner at
   desktop without also having to solve the mobile-width overlap the in-flow row above exists to
   avoid. display:none is the mobile default; the ≥768px media query below turns it back on.
   固定在右上角（2026-11-14，使用者：「電腦版本的加入最愛請固定在右上角」；11-13 曾改成在卡片高度上置中）：上面離卡片邊 12px、右邊
   20px，同卡片的上、左右內距，右邊跟左邊內容一樣離卡片邊 20px（原本 top／right 都 12px，右邊比左邊少 8px） */
.summary-card__corner-right {
  display: none;
  position: absolute;
  top: 12px;
  right: 20px;
  z-index: 1;
}

.summary-card__favorite-btn {
  min-height: 44px;
  padding: 0 12px;
  font-size: 1rem;
}

/* 圖示跟字之間 6px，同 Element 用 icon 屬性時的間距：這幾顆的圖示寫在按鈕字裡，Element 不會自己留，原本貼在一起。
   只加在圖示框（.el-icon）與自己畫的 QR 碼上：原本寫 `.summary-card__action-btn svg` 也選到 .el-icon 裡面的 svg，6px 塞進 16px 的框，
   分享與星星被擠成 10px（2026-11-14，使用者：「個股summary 按鈕icon視覺大小異常」） */
.summary-card__favorite-btn .el-icon,
.summary-card__action-btn .el-icon,
.summary-card__qr-icon {
  margin-right: 6px;
}

/* Real WCAG failure found live via axe 2026-09-19, once these three favorite-toggle buttons
   gained visible "加入最愛"/"已加最愛" text: Element Plus's own default filled `type="warning"`
   button is white text on #e6a23c, 2.18:1 — an icon-only circle never tripped this (icons only
   need the 3:1 non-text floor), but 16px TEXT needs 4.5:1. Near-black clears ~9.6:1 against the
   same #e6a23c. Scoped to just these three toggle buttons, not a blanket .el-button--warning fix
   — other warning buttons elsewhere in the app haven't been individually re-checked for the same
   gap. `.el-button--warning` qualifier on the shared `.summary-card__action-btn` class keeps this
   from touching its sibling share/QR buttons, which aren't type="warning". */
/* 2026-10-08 起只在深色模式：C3 把淺色的 --el-color-warning 改成 #8a6823 之後，近黑字在它上面只剩 3.39:1（hover 的 dark-2
   上 2.42:1），淺色改回 Element Plus 預設的白字（5.14:1，hover 7.20:1）。深色的警告色仍是 #e6a23c，近黑字照舊。 */
html.dark .summary-card__favorite-btn:not(.is-plain) {
  --el-button-text-color: #1a1a1a;
  --el-button-hover-text-color: #1a1a1a;
}

/* The PLAIN half of the same bug, found 2026-09-20 — the 2026-09-19 fix above scoped itself
   `:not(.is-plain)` and so only ever covered the filled 已加最愛 state. `:plain` is bound to
   `!isFavorite`, i.e. the not-yet-favourited state every first-time visitor sees, and Element
   Plus renders that as #e6a23c on #fdf6ec: 2.04:1 text (needs 4.5) AND a #e6a23c border at
   2.19:1 against the white card (SC 1.4.11 non-text needs 3:1). Both fail.
   #8a6823 is this app's own darkened GOLD accent (the 2026-09-19 pass that took the five light
   accents to 4.5:1 text contrast) rather than a new hex: 4.79:1 on the button's tinted fill and
   ~5:1 as a border on white, so one value clears both criteria.
   Why check-stock-pages.mjs never caught it: that script only loads 2330, where axe doesn't flag
   this node; it reproduces on 1101 and was confirmed pre-existing by re-running against a stash
   of unrelated work. */
/* **只在淺色模式**（2026-09-30）。#8a6823 是為了印在淺底上挑的，深色模式下按鈕的底色變成
   Element Plus 的 #292218，同一個金色掉到 3.06:1——低於 4.5:1，實測 axe 在深色模式會報
   color-contrast on .summary-card__favorite-btn > span。這是 2026-09-20 那次修正沒有涵蓋的另一半：
   當時只量了淺色。
   深色模式用 Element Plus 自己的 #e6a23c，不為深色另外發明一個色：文字在 #292218 上是 7.18:1。
   邊框要另外指定——EP 深色的 plain 邊框預設實測只有 3.03:1（非文字門檻剛好是 3:1，等於沒有餘裕），
   改用同一個 #e6a23c 之後是 8.56:1。 */
html:not(.dark) .summary-card__favorite-btn.is-plain {
  --el-button-text-color: #8a6823;
  --el-button-border-color: #8a6823;
  --el-button-hover-border-color: #8a6823;
}

html.dark .summary-card__favorite-btn.is-plain {
  --el-button-border-color: #e6a23c;
  --el-button-hover-border-color: #e6a23c;
}

/* 同上，只在深色：淺色 plain 的 hover 底是 #8a6823，用 Element Plus 預設的白字 */
html.dark .summary-card__favorite-btn.is-plain {
  /* hover 的字色跟 :not(.is-plain) 那條一樣用近黑，不是 #8a6823（2026-09-28）。plain warning 一
     hover，Element Plus 就把底填成實心的 #e6a23c，而上一版把 hover 字色留在 #8a6823——金字印在
     橘底上，實測 2.35:1，穩定不變（三個個股頁都有）。#1a1a1a 在同一個 #e6a23c 上是 ~9.6:1，那正是
     上面那條為已加入最愛的填滿狀態算過的值，所以 hover 與按下去之後看起來是同一種處理。 */
  --el-button-hover-text-color: #1a1a1a;
}

/* Height fixed, width free — the shape a mixed set of icons and wordmarks needs. `width`/`height`
   attributes on the element give the browser the intrinsic ratio so the row is the right size
   before the image arrives; without them a lazily-loaded logo would shift the whole card. */
/* 手機（2B）：標題左邊一個小的；桌機在下面的 min-width 區塊改成跨列、撐滿卡片高 */
/* 每個 logo 都墊白底（2026-11-13，使用者：「5902 德記 Logo 在黑色主題時不明顯。能否給每個LOGO預設白色背景。這樣就不受主題色影響」）：
   362 個 logo 是深色圖案、透明底（5902 亮度 38.7、不透明 37%），在深色卡片上看不見。白底不跟主題換色。
   底色就畫在圖框上、不加內距（同日，使用者：「個股summary感覺有點歪掉」）：內距 4px 讓淺色卡片上看不出白底的圖往內縮，
   手機上 logo 左緣跟下面價格差 4px、桌機上下緣跟標題頂、價格底各差 4px；不加內距，淺色時跟原本一樣，深色時白底的邊就是圖框、跟字對齊 */
.summary-card__logo {
  grid-column: 1;
  grid-row: 1;
  height: 32px;
  width: auto;
  max-width: 96px;
  margin-right: 10px;
  border-radius: 4px;
  background: #ffffff;
  object-fit: contain;
  object-position: left center;
}

/* The backdrop for near-white artwork, which the white one above would hide: the app's own
   inverse surface, not a new hex. Unpadded like the white one, so both line up with the text. */
.summary-card__logo--needs-dark {
  background: var(--el-color-info-dark-2, #303133);
}

/* `grid-column: 1 / -1` below spans the one column it now has — kept rather than deleted because
   it is what makes the title a full-width row independently of how many columns the body has.
   The two `grid-area` declarations that used to sit on the legal name and the price are GONE:
   they named areas from the logo-era template, and a grid-area naming an area that no longer
   exists does not no-op — it falls back to auto placement, which is what put 2330's price 683px
   to the right of its own heading after the logo came out（measured 2026-09-22）. */

/* 手機（2026-10-22 方案頁 2B，取代 2026-09-16 的置中排法）：靠左，標題一列（logo 在左邊、代碼與簡稱一行、這一頁的主題小一號在下一行），
   股價與漲跌同一行，按鈕是頁尾。卡片從 242px 降到一百多 px。一個 grid（不是巢狀 flex）：桌機的規則重排同一批子元素，不另寫一份模板。
   沒有 logo 的公司（約三分之一）第一欄量起來是 0、標題貼齊左邊——logo 自己帶右邊距，不用 column-gap */
.summary-card__body {
  display: grid;
  grid-template-columns: auto 1fr;
  justify-items: start;
  align-items: center;
  row-gap: 8px;
}

/* UA-default h1 margin zeroed — the grid's own row-gap handles spacing. */
.summary-card__title {
  grid-column: 2;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start;
  align-items: baseline;
  gap: 0 8px;
  text-align: left;
  font-size: 1.125rem;
}

/* 手機：這一頁的主題自己一行、小一號（h1 的一部分，見模板的註解） */
.summary-card__topic {
  flex-basis: 100%;
  font-size: 1rem;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}

.summary-card__name {
  font-weight: 700;
}

/* Weight-only de-emphasis, no colour step. The secondary colour this used to carry made sense
   while the code TRAILED the name; now that it leads the heading (2026-09-21), the first token a
   reader lands on would have been the faintest one on the line. The name keeps the 700 anchor. */
.summary-card__code {
  font-weight: 400;
}

/* Desktop-only (see the min-width rule below) — at phone width the short name is the whole
   point of the 2026-09-15 "名稱可以用短名嗎" request, so the full legal name stays out of the way. */
.summary-card__status {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 1rem;
  color: var(--el-text-color-secondary);
}

/* 名稱旁的狀態標籤：字是一般文字色（對比照文字標準），琥珀色框與淡底只是加強；高度不撐高標題那一列 */
.summary-card__flag {
  display: inline-flex;
  align-items: center;
  min-height: 1.75rem;
  padding: 0 8px;
  border: 1px solid var(--el-color-warning);
  border-radius: 999px;
  background: var(--el-color-warning-light-9);
  color: var(--el-text-color-primary);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 400;
  line-height: 1.2;
  cursor: pointer;
  align-self: center;
}

.summary-card__flag:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.summary-card__flag-text {
  margin: 0 0 8px;
}

.summary-card__flag-source {
  margin: 0;
  font-size: 0.875rem;
  color: var(--el-text-color-secondary);
}

.summary-card__legal-name {
  display: none;
  margin: 0;
  font-size: 1rem;
  color: var(--el-text-color-secondary);
}

/* 股價與漲跌同一行（2B）；放不下才折 */
.summary-card__price {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
}

.summary-card__price-value {
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 1.2;
}

.summary-card__price-change {
  font-size: 1rem;
}

/* Desktop arrangement — the pre-2026-09-16 left-aligned layout the user asked to keep for the
   computer ("電腦版請維持舊版靠左"): a left-aligned title / legal-name / price stack. A logo used
   to anchor its left, which is what the named grid areas were for; with the logo gone（2026-09-22）
   one column in source order says the same thing, and the areas would now name an element that
   does not exist. Same children, re-placed; the mobile-only action row is hidden here
   (per "電腦版不會有 share 與 QR Code" — the desktop-only 最愛 button below takes over), which
   stays top-right. Phone and desktop split at the site's 768px, like the rest of the page around it. */
@media (min-width: 768px) {
  .summary-card__mobile-actions {
    display: none;
  }

  .summary-card__corner-right {
    display: flex;
    align-items: center;
  }

  /* Two columns again（2026-09-24,「請現在就還原成Logo在前面的原版排版」）: the logo leads and the
     text stacks beside it, which is what this card looked like before the logo was pulled out on
     2026-09-22 and the grid collapsed to one column.
     `auto 1fr` rather than a fixed first column, and the logo carries its own right margin instead
     of a column-gap — a company with no logo（still roughly a third of the market, and more once
     the squareness gate below takes effect）renders no element at all, so the auto column measures
     zero and the text starts flush left with no hole to clean up. No `:has()` needed. */
  .summary-card__body {
    grid-template-columns: auto 1fr;
    /* 三列必須是 EXPLICIT 的，否則下面 logo 的 `grid-row: 1 / -1` 是個 no-op：沒有宣告任何
       grid-template-rows 的時候所有列都是隱式的，`-1` 指回第 1 條線，logo 只佔第 1 列並且把那一
       列撐高——量到的是 body 高永遠等於「78px 文字 ＋ logo 高」，加法而不是填滿（2026-09-27）。
       三列是量出來的：7 檔在桌機都是 `112px 24px 42px`、body 固定四個子元素。 */
    grid-template-rows: auto auto auto;
    justify-content: start;
    justify-items: start;
    row-gap: 6px;
    /* Keeps the title's right edge clear of the absolutely-positioned favorite button — widened
       from 48px to 140px 2026-09-19 once that button gained visible text (was a 32px icon
       circle); "加入最愛"/"已加最愛" at min-height:44px with 12px side padding measures well past
       the old 48px reservation. */
    padding-right: 140px;
  }

  /* Nothing places this by name any more — one column, source order. The rule it replaces had
     `grid-area: title` followed by `grid-column: auto`, a leftover reset of the mobile
     `grid-column: 1 / -1` that silently undid the column half of the grid-area and left the title
     auto-placed; with a logo present it happened to land in column 2 and looked right, which is
     why /stock/1101 was the page that exposed it（2026-09-22「他的summary 看起來跑版了」）. */
  /* Column 1, spanning every row the text produces — the legal name appears only here at desktop
     and the price row is always present, so `1 / -1` beats counting them. */
  /* 佔滿 body 的高度（2026-09-27 直接指示「summary-card__logo 高度請佔滿 summary 的高度」）。
     `grid-row: 1 / -1` 本來就跨滿所有列，缺的只是 stretch——align-self: center 讓它縮回 40px 的
     固有高度。量到的是 40px → 118px，接近三倍。
     `object-fit: contain` 保證不會變形：寬版商標（1,319 個裡有 443 個是寬高比 > 1.5 的字標）會被
     max-width 卡住、在變高的框裡垂直置中，不會被拉長。
     只在桌機做。手機版是單欄置中版面，logo 自己一列而不是跨列，stretch 會讓它吃掉整個 body。 */
  /* 最高只畫到圖的有效高度（--logo-max-height，伺服器的 maxHeight；2026-11-29，使用者說 6753 的 logo 糊：標稱 160px、實際只有 44px 的細節，
     撐滿卡片高就放大到快三倍）。min-height 也要一起限，不然 100% 會蓋過 max-height */
  .summary-card__logo {
    grid-column: 1;
    grid-row: 1 / -1;
    align-self: stretch;
    height: 0;
    min-height: min(100%, var(--logo-max-height, 100%));
    max-height: var(--logo-max-height, none);
    max-width: 160px;
    margin-right: 16px;
  }

  /* Named by column, not by grid-area. The areas this card used to declare are what broke it when
     the logo left: a `grid-area` naming an area that no longer exists does not no-op, it falls
     back to auto placement — that is how 2330's price ended up 683px right of its own heading
     （measured 2026-09-22）. Columns cannot dangle that way. */
  .summary-card__title {
    grid-column: 2;
    padding: 0;
    justify-content: flex-start;
    gap: 4px 8px;
    text-align: left;
    font-size: 1.125rem;
  }

  /* 桌機的主題接在簡稱後面、同一個樣子（手機才自己一行、小一號） */
  .summary-card__topic {
    flex-basis: auto;
    font-size: inherit;
    font-weight: inherit;
    color: inherit;
  }

  .summary-card__legal-name {
    grid-column: 2;
    display: block;
  }

  .summary-card__status {
    grid-column: 2;
  }

  .summary-card__price {
    grid-column: 2;
  }

  .summary-card__price {
    flex-wrap: nowrap;
    gap: 10px;
  }

  .summary-card__price-value {
    font-size: 2.5rem;
    line-height: 1;
  }
}

/* QR 碼彈窗（2026-11-19 B3）。品牌條：主色底、字與標誌是壓在主色上的字色（--app-on-primary：淺色白、深色近黑）。標誌是白色的 PNG，
   拿來當遮罩、塗上字色，深色模式才不會是白字壓淺金 */
.summary-qr__band {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 56px;
  padding: 0 6px 0 16px;
  background: var(--el-color-primary);
  color: var(--app-on-primary);
}

.summary-qr__brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1;
}

.summary-qr__glyph {
  width: 28px;
  height: 28px;
  background: currentColor;
  -webkit-mask: url('/images/logo-white.png') center / contain no-repeat;
  mask: url('/images/logo-white.png') center / contain no-repeat;
}

.summary-qr__close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--el-border-radius-base);
  background: transparent;
  color: inherit;
  font-size: 1.25rem;
  cursor: pointer;
}

.summary-qr__close:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: -4px;
}

.summary-qr__body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding: 20px 16px 0;
}

/* logo、代號與簡稱、主題一行，放不下就折，整組置中 */
.summary-qr__identity {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 4px 10px;
  margin: 0;
  color: var(--el-text-color-primary);
}

/* 同卡片上的 logo：白底不加內距，近白的圖案墊深底 */
.summary-qr__logo {
  height: 40px;
  width: auto;
  max-width: 120px;
  border-radius: 4px;
  background: #ffffff;
  object-fit: contain;
}

.summary-qr__logo--needs-dark {
  background: var(--el-color-info-dark-2, #303133);
}

.summary-qr__name {
  font-size: 1.375rem;
  line-height: 1.4;
}

.summary-qr__topic {
  color: var(--el-text-color-secondary);
}

/* 卡片的框與圓角（.app-card），底色固定白：QR 碼要白底黑格 */
.summary-qr__tile {
  position: relative;
  box-sizing: border-box;
  width: 248px;
  height: 248px;
  padding: 12px;
  background: #ffffff;
}

.summary-qr__code {
  display: block;
  width: 100%;
  height: 100%;
}

/* 正中間的網站標誌，同頁首的標誌（主色方塊＋白色字形），外圍一圈白邊跟 QR 碼隔開 */
.summary-qr__mark {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  box-sizing: border-box;
  width: 44px;
  height: 44px;
  padding: 3px;
  border-radius: 10px;
  background: var(--el-color-primary);
  box-shadow: 0 0 0 4px #ffffff;
  transform: translate(-50%, -50%);
}

.summary-qr__mark img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.summary-qr__failed {
  margin: 0;
  text-align: center;
}

.summary-qr__done {
  width: 100%;
}
</style>

<style>
/* QR 碼彈窗的外框（掛在 body，只能不加 scoped，同 ScreenerConditionPanel 的 .condition-panel）：彈窗本身不留內距，品牌條貼齊上緣、
   圓角裁掉它的兩個角；內距由品牌條、內容、頁尾各自帶 */
.el-dialog.summary-qr {
  padding: 0;
  overflow: hidden;
}

.el-dialog.summary-qr .el-dialog__header {
  padding: 0;
}

.el-dialog.summary-qr .el-dialog__footer {
  padding: 16px;
}
</style>
