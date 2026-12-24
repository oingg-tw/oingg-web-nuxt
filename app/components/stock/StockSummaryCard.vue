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
const logoSymbol = computed(() => companyLogoSymbol(props.stock.code) ?? props.stock.issuer?.code ?? (isReit.value ? props.stock.code : null))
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
// 點標籤：電腦是標籤旁邊的小框，手機是從底部滑上來的面板（2026-12-24：小框在手機上貼到螢幕右緣、字小又擠）
const isDesktop = useIsDesktop()
const statusShown = ref<TradingStatusItem | null>(null)
const statusPanelOpen = ref(false)
function openStatus(item: TradingStatusItem) {
  if (isDesktop.value) return
  statusShown.value = item
  statusPanelOpen.value = true
}
const auditText = computed(() => auditorWarningText(props.stock.auditOpinions))

// 加入觀察清單（2026-10-19 多組觀察清單）：星號按下去跳出勾選選單（WatchlistPickerPanel），這張卡就是唯一的負責者——原本 25 個頁面
// 一路把 isFavorite／toggleFavorite 往下傳，現在卡片自己讀 useStocks。訪客按下去是登入。手機一列、桌機右上角各一顆，各自一個 popover
const { listsContaining } = useStocks()
const isFavorite = computed(() => listsContaining(props.stock.code).length > 0)
// 已經離開市場的公司不能加入（業務中台回 404），不顯示星號；已經在清單裡的照樣顯示，才拿得掉（2026-12-23）
const canFavorite = computed(() => isFavorite.value || props.stock.delisting?.status !== 'effective')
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
async function openShare() {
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
  <el-card class="summary-card" shadow="never">
    <div class="summary-card__corner-right">
      <!-- `warning`（琥珀色）是全站收藏／星號的既有顏色；`plain` 未收藏時是主題正確的描邊、收藏後整顆
           填色，不新增色票（2026-09-14，預設灰圓鈕在深色模式像沒樣式的灰點）。2026-09-19 起圖示＋可見文字，不需要 aria-label。
           桌機限定——手機用上面那一列。 -->
      <el-popover
        v-if="canFavorite"
        :visible="pickerOpen === 'desktop'"
        trigger="click"
        placement="bottom-end"
        :width="300"
        :teleported="false"
        :disabled="isGuest"
        @update:visible="(open: boolean) => { pickerOpen = open ? 'desktop' : null }"
      >
        <template #reference>
          <el-button ref="desktopStar" text type="warning" class="summary-card__favorite-btn" :aria-expanded="pickerOpen === 'desktop'" aria-haspopup="true" @click="onFavoriteClick">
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
        class="summary-card__logo app-keep-colors"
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
        --><el-popover v-for="item in statusItems" :key="item.label" trigger="click" placement="bottom-start" :width="280" :teleported="true" :disabled="!isDesktop">
          <template #reference>
            <button type="button" class="summary-card__flag" aria-haspopup="dialog" @click="openStatus(item)"><span class="summary-card__flag-label">{{ item.label }}</span></button>
          </template>
          <p class="summary-card__flag-text">{{ item.text }}</p>
          <!-- 處置的原因、措施與交易所公告（2026-12-09，使用者選「原因＋措施＋交易所連結」）：公告是兩所自己的網站，另開新視窗 -->
          <!-- 期間已經在上面那一句裡 -->
          <p v-for="row in item.details?.filter(row => row.label !== '期間')" :key="row.label" class="summary-card__flag-detail">{{ row.label }}：{{ row.value }}</p>
          <p v-if="item.link" class="summary-card__flag-detail">
            <a :href="item.link.href" target="_blank" rel="noopener noreferrer" class="hub-inline-link">{{ item.link.text }}<span aria-hidden="true">&nbsp;↗</span><span class="visually-hidden">（另開新視窗）</span></a>
          </p>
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
      <!-- 手機的兩顆圖示在右上角（2026-12-24 設計待選頁 #summary-phone，使用者「都照建議」選甲）：卡片從 163px 降到 119px。原本是卡片底部一排三顆
           （2026-10-22 的 2B），QR 碼併進「分享」。圖示沒有字，名字在 aria-label。電腦不顯示這兩顆，最愛是右上角的文字按鈕
           （.summary-card__corner-right），「電腦版不會有 share 與 QR Code」 -->
      <div class="summary-card__phone-actions">
        <el-button text class="summary-card__icon-btn" aria-label="分享" aria-haspopup="dialog" @click="openShare">
          <el-icon aria-hidden="true"><Share /></el-icon>
        </el-button>
        <el-popover
          v-if="canFavorite"
          :visible="pickerOpen === 'mobile'"
          trigger="click"
          placement="bottom-end"
          :width="300"
          :teleported="false"
          :disabled="isGuest"
          @update:visible="(open: boolean) => { pickerOpen = open ? 'mobile' : null }"
        >
          <template #reference>
            <el-button ref="mobileStar" text type="warning" class="summary-card__icon-btn" :aria-label="isFavorite ? '已加最愛' : '加入最愛'" :aria-expanded="pickerOpen === 'mobile'" aria-haspopup="true" @click="onFavoriteClick">
              <el-icon aria-hidden="true"><component :is="isFavorite ? StarFilled : Star" /></el-icon>
            </el-button>
          </template>
          <WatchlistPickerPanel :code="stock.code" :name="shortName" @close="closePicker" />
        </el-popover>
      </div>
    </div>

    <!-- 標籤的說明，手機版（.condition-panel：手機從底部滑上來，同篩選與股東月曆的面板） -->
    <el-dialog v-model="statusPanelOpen" class="condition-panel condition-panel--narrow" modal-class="condition-panel-overlay" :title="statusShown ? `${shortName}（${stock.code}）${statusShown.label}` : ''" :align-center="false" append-to-body>
      <template v-if="statusShown">
        <SharedFactList v-if="statusShown.details?.length" class="summary-card__facts" :label="`${shortName}${statusShown.label}`" :items="statusShown.details" />
        <p v-else class="summary-card__flag-text">{{ statusShown.text }}</p>
        <p v-if="statusShown.link" class="summary-card__flag-link">
          <a :href="statusShown.link.href" target="_blank" rel="noopener noreferrer" class="hub-inline-link">{{ statusShown.link.text }}<span aria-hidden="true">&nbsp;↗</span><span class="visually-hidden">（另開新視窗）</span></a>
        </p>
        <p class="summary-card__flag-source">資料來源：臺灣證券交易所、證券櫃檯買賣中心</p>
      </template>
    </el-dialog>

    <!-- Dimmed backdrop 2026-09-15 per direct follow-up ("QR Code打開時 要讓背景是灰色壟罩。避免
         視覺失焦") — replaces an earlier el-popover, which has no mask/backdrop at all (the rest
         of the page stayed fully visible and interactive behind it). el-dialog gives the same
         dimmed-mask behavior every other modal in this app already gets, no custom overlay
         needed. append-to-body for the same reason every other dialog in this app uses it — this button sits inside an absolutely-positioned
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
            class="summary-qr__logo app-keep-colors"
            :class="{ 'summary-qr__logo--needs-dark': logo.needsDarkBackdrop }"
          >
          <span class="summary-qr__name">{{ stock.code }} <strong>{{ shortName }}</strong></span>
          <span class="summary-qr__topic">{{ topic }}</span>
        </p>
        <p v-if="qrFailed" class="summary-qr__failed">QR 碼暫時產生不了，請按「傳送連結」。</p>
        <!-- 固定大小的白底：深色模式也是白底黑格，相機才掃得到；QR 碼還沒畫好時先佔住位置 -->
        <div v-else class="app-card summary-qr__tile app-keep-colors">
          <template v-if="qrSrc">
            <img :src="qrSrc" :alt="`開啟 ${shortName} ${topic}這一頁的 QR 碼`" class="summary-qr__code">
            <span class="summary-qr__mark" aria-hidden="true"><img src="/images/logo-white.png" alt=""></span>
          </template>
        </div>
      </div>
      <!-- Visible "關閉" button (2026-09-19, interface-complexity review) — see element-plus.css's own
           .dialog-close-button comment. -->
      <template #footer>
        <el-button class="dialog-close-button" @click="qrDialogVisible = false">關閉</el-button>
        <!-- 手機系統的分享選單（傳到 LINE 等）；沒有分享選單的瀏覽器是複製連結 -->
        <el-button type="primary" @click="shareStock">傳送連結</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<style scoped>
/* position:relative anchor for the two corner icon groups — el-card's own root is this
   component's outermost box, so absolute children measure top/left/right against the whole
   card's edge (including its own padding), landing them in the visual corners. */
/* 內距讀 el-card 的 --el-card-padding（2026-12-06）：預設 20，手機的資料頁卡片貼齊兩側時是 16（main.css），字跟頁面的 16px 對齊；
   原本寫死在 body-style 的 12px 20px，手機頁尾那排按鈕也寫死 -20px 伸到卡片兩邊 */
.summary-card :deep(.el-card__body) {
  padding: 12px var(--el-card-padding);
}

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

/* 手機的兩顆圖示：控制項的高度（觸控 44px）見方、圖示 22px。右邊抵掉 11px，圖示的右緣才跟卡片內容（16px）對齊；上面抵掉 4px，跟名稱、主題兩行的中間對齊 */
.summary-card__phone-actions {
  grid-column: 3;
  grid-row: 1;
  align-self: start;
  display: flex;
  margin: -4px -11px 0 0;
}

.summary-card__phone-actions .summary-card__icon-btn {
  width: var(--app-control-height);
  min-height: var(--app-control-height);
  margin: 0;
  padding: 0;
  font-size: 1.375rem;
}

/* Desktop-only absolutely-positioned 最愛 button (2026-09-19) — the mobile-width equivalent now
   lives in .summary-card__phone-actions above instead; kept as a separate element (not just a
   CSS-repositioned copy of the same one) so it can stay absolutely positioned in the corner at
   desktop without also having to solve the mobile-width overlap the in-flow row above exists to
   avoid. display:none is the mobile default; the ≥768px media query below turns it back on.
   固定在右上角（2026-11-14，使用者：「電腦版本的加入最愛請固定在右上角」；11-13 曾改成在卡片高度上置中）：上面離卡片邊 12px、右邊
   20px，同卡片的上、左右內距，右邊跟左邊內容一樣離卡片邊 20px（原本 top／right 都 12px，右邊比左邊少 8px） */
.summary-card__corner-right {
  display: none;
  position: absolute;
  top: 12px;
  /* 文字按鈕沒有框，看得到的是星星與字：按鈕內距 12px，所以離邊 8px，字的右緣才跟左邊內容一樣離卡片邊 20px */
  right: 8px;
  z-index: 1;
}

.summary-card__favorite-btn {
  min-height: var(--app-control-height);
  padding: 0 12px;
  font-size: 1rem;
}

/* 圖示跟字之間 6px，同 Element 用 icon 屬性時的間距：圖示寫在按鈕字裡，Element 不會自己留。只加在圖示框（.el-icon）上，不選到裡面的 svg
   （2026-11-14，使用者：「個股summary 按鈕icon視覺大小異常」） */
.summary-card__favorite-btn .el-icon {
  margin-right: 6px;
}

/* 桌機的加入最愛是文字按鈕，同手機頁尾那一顆（2026-12-06，使用者：「個股瀏覽 右上角的 加入最愛太搶顯眼了 那個外框我不愛」）：原本是有框、有底色的
 警告色按鈕，為它的框與填滿底色在淺色、深色各寫了一組對比修正（git 有），文字按鈕都用不到。金字在淺色卡片上約 5:1、深色的 #e6a23c 在卡片上約 6:1 */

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

/* 白色的圖案或字墊深底，跟白底一樣兩種主題都不換色（原本的變數在深色主題是淺灰，白字只剩 2.3:1，2026-12-15）。不加內距，同白底 */
.summary-card__logo--needs-dark {
  background: #303133;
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
  grid-template-columns: auto 1fr auto;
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

/* 名稱旁的狀態標籤（2026-12-24，使用者：「處置中 標籤 醜 希望連同再設計」，選淡橘底小方標）：跟站上其他標籤一樣 24px 高、小圓角，顏色讀 --app-alert-*。
   看得到的是裡面那個 span；觸控時按鈕是 44px（element-plus.css 給每個原生按鈕的下限，標籤原本被撐成一顆圓泡泡），多出來的高度用負的 margin
   收回，不把名稱那一列撐高。透明的框在 Windows 高對比會畫出來 */
.summary-card__flag {
  display: inline-flex;
  align-items: center;
  align-self: center;
  height: 1.5rem;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
}

@media (pointer: coarse) {
  .summary-card__flag {
    margin-block: calc((1.5rem - 44px) / 2);
  }
}

.summary-card__flag-label {
  display: inline-flex;
  align-items: center;
  box-sizing: border-box;
  height: 1.5rem;
  padding: 0 5px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: var(--app-alert-bg);
  color: var(--app-alert-ink);
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1;
}

.summary-card__flag:focus-visible {
  outline: none;
}

.summary-card__flag:focus-visible .summary-card__flag-label {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.summary-card__flag-text {
  margin: 0 0 8px;
}

/* 手機面板：名稱欄只有兩個字，不用 SharedFactList 的 7em */
.summary-card__facts :deep(.fact-list__label) {
  flex-basis: 3em;
}

.summary-card__flag-link {
  margin: 4px 0;
}

.summary-card__flag-link a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}

.summary-card__flag-detail {
  margin: 0 0 8px;
  font-size: 0.875rem;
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
  .summary-card__phone-actions {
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
     撐滿卡片高就放大到快三倍）。min-height 也要一起限，不然 100% 會蓋過 max-height。
     置中、不用 stretch（2026-12-09，使用者：「stock 個股 logo 請垂直置中」）：被 max-height 限住的 logo（1590 的 42px、2317 的 70px）
     stretch 會貼在上緣；置中的話撐得滿照樣撐滿（min-height 100%），撐不滿就在卡片高上置中 */
  .summary-card__logo {
    grid-column: 1;
    grid-row: 1 / -1;
    align-self: center;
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
  background: #303133;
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

/* 關閉與傳送連結各占一半 */
.el-dialog.summary-qr .el-dialog__footer {
  display: flex;
  padding: 16px;
}

.el-dialog.summary-qr .el-dialog__footer .el-button {
  flex: 1;
}
</style>
