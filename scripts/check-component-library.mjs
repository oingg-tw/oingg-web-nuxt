// 元件庫的規則（2026-11-06，使用者：「整理元件庫」「元件庫的元件風格統一，比如卡片，讓網站每個卡片的邊框樣式一樣」）。靜態掃描 app/：
//   1. 元件都放在資料夾裡，檔名以資料夾名開頭：Nuxt 的標籤就是檔名（app/AppLogo.vue 是 <AppLogo>），看標籤就知道檔案在哪
//   2. 卡片只有一種畫法（.app-card 或 <el-card>）：有實線框又有卡片圓角的規則，不是讀 --el-card-* 就要寫在 CONTROLS 並說明理由
//   3. 分隔線不用控制項的 3:1 深灰：那是輸入框、下拉這些要填的東西的外框（按鈕 2026-12-15 起是淡底、沒有框），分隔線是 --app-divider（theme.css）
//   4. --el-bg-color 當底色只給外殼（SHELL）：卡片是 --app-card-bg，控制項是 --el-fill-color-blank（2026-11-06，使用者：「每個元件的背景顏色怎麼決定的?」）
//   5. 深色模式的表頭、分組列與長條的底（--app-table-head-bg、--app-table-group-bg、--app-track-bg）比卡片亮：分組列比卡片暗就像表格破了洞（2026-11-30，個股輪廓）
//   6. 控制項只有一個高度（2026-12-13，使用者：「input元件高度不一致，請盤點全站設計…抽出共用樣式統一管理更好」）：輸入框、下拉、數字框、
//      日期框、按鈕（文字與連結按鈕除外）、分段鈕的高度只有 element-plus.css 開頭的 --app-control-height。頁面與元件不寫它們的 height／min-height（要寫就
//      讀這個變數），不改 Element 的尺寸變數，輸入元件不帶 size（Element 的 large 輸入框字寫死 14px）。例外寫在 CONTROL_HEIGHT_EXCEPTIONS
//   7. 先用現成的，再新增（2026-12-22，使用者：「希望建立元件庫復用機制，避免元件數量無限膨脹」；當時 156 個元件有 59 個只有一處在用）：
//      - 沒有人用的元件要刪
//      - 新的元件要有兩處以上在用；只有一處用的寫在那一頁裡，真的要拆出來就在 SINGLE_USE 寫理由
//      - 當時那 59 個在 SINGLE_USE_BASELINE，用到第二處或刪掉就要從名單拿掉，名單只會變短
//      - 公司官網、安盈選家、安盈收租、安盈轉租的元件也在這裡（2026-12-31，使用者：「非得創造一個新的資料夾?」）。整個網站只有一兩頁，一段一個檔，只看有沒有人用，不看幾處
//      動手前先找：pnpm components 表格（列出名稱或說明裡有「表格」的元件、幾處在用、是什麼）。說明是元件檔開頭註解的第一句
// 不開瀏覽器，跑在 pnpm selfcheck。
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'

const ROOT = new URL('../app/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const COMPONENTS = join(ROOT, 'components')
// 圓角在這個範圍是卡片；再大是晶片或膠囊
const CARD_RADIUS = { min: 8, max: 20 }
// 有框、有圓角，但不是卡片
const CONTROLS = {
  '.header-nav__panel': '頁首的下拉選單，是浮層（讀 --el-border-color-light，同 Element 的彈出層）'
}

// 控制項高度的例外：「檔案  選擇器」→ 理由
const CONTROL_HEIGHT_EXCEPTIONS = {
  'assets/css/element-plus.css  html:root': '全站控制項高度本身（觸控時不低於 44px）',
  'components/app/AppHeaderMenu.vue  html .app-header-menu__input': '頁首整列固定 60px，裡面的控制項固定 44px，不跟字級變高'
}
// 控制項的 class：Element 的，加上本站原生控制項的
const CONTROL_CLASSES = ['el-input', 'el-input__wrapper', 'el-input__inner', 'el-select', 'el-select__wrapper', 'el-input-number', 'el-date-editor', 'el-autocomplete', 'el-button', 'el-radio-button__inner', 'el-checkbox-button__inner', 'app-select', 'app-input', 'select-placeholder']
const CONTROL_TAG = /<el-(input|select|input-number|date-picker|autocomplete|time-picker|time-select|select-v2|cascader|tree-select|input-tag|mention|button|radio-group|checkbox-group)\b([^>]*)>/g
// 原生的輸入框與下拉也是控制項（勾選、單選、檔案、滑桿不是）：放在它們上的 class 一樣不寫高度
const NATIVE_CONTROL_TAG = /<(input|select)\b(?![^>]*\stype="(?:checkbox|radio|hidden|file|range|color)")([^>]*)>/g
// 只有按鈕與分段鈕可以帶 size：它們的高度一樣，size 只換內距
const SIZED_TAGS = new Set(['button', 'radio-group', 'checkbox-group'])
// 改 Element 控制項高度的變數
const SIZE_VARIABLES = /^--(el-input-height|el-input-inner-height|el-component-size(-large|-small)?|el-button-size|app-control-height)$/
// 讀全站的控制項高度、或交給內容（auto）的值可以
const readsToken = value => value.includes('var(--app-control-height)') || /^auto\b/.test(value)
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// 選擇器（逗號分開的任一段）最後一層是不是控制項；:not(...) 裡的不算（觸控規則的 button:not(.el-button)）
function targetsControl(selector, classes) {
  return selector.split(',').some((part) => {
    const last = part.replace(/:not\([^)]*\)/g, '').trim().split(/\s+|>|\+|~/).filter(Boolean).at(-1) ?? ''
    return classes.some(name => new RegExp(`\\.${escape(name)}(?![\\w-])`).test(last))
  })
}

// 只有一處用、但有理由自己一個檔的元件：名稱 → 理由
const SINGLE_USE = {
  MacroOccupationFloors: '職業薪水頁的樓層圖：自己量寬度、切房間、走進一層，寫進那一頁會跟另外三張圖混在一起',
  MacroOccupationQuadrant: '職業薪水頁的薪水×加薪圖：自己量寬度的一張 SVG，理由同上',
  MacroSeriesSection: '總經參考序列頁的一段（問題、答句、走勢圖）：同一頁畫兩次（外銷訂單與海關進出口、買賣移轉與住宅建照），各有自己的期間選單',
  AppSubSiteHeader: '子網站（安盈總經、安盈選貸）的頁首，全站外殼 AppShell 的一段：跟 AppHeaderMenu、AppMobileHeader 一樣自己量高度，寫進外殼會跟另外兩條混在一起',
  ScreenerRangeEditor: '設定範圍那一步的內容：期別、常用範圍、上下限的換算、選項與它的搜尋；寫進 ScreenerConditionPanel 會跟條件清單、選指標那兩步混在一起',
  StockHousingCard: '速覽的「全國房市」卡片（建材營造公司）：自己的期間選單與一格一種單位的圖，跟其他圖表卡片一樣一張一個檔',
  StockDisposalGainSection: '每股盈餘頁的一段，自己的期間與疊柱圖；寫進六十幾頁共用的 StockMetricDetailPage，每一頁都要帶著它',
  StockCalculations: '個股頁外殼 StockPageShell 的一段（這一頁的數字怎麼算出來的）：自己讀資料、展開才讀計算過程，寫進外殼會蓋過骨架的順序',
  HoldingsTraits: '持股分析頁的第二段：兩張九宮格、加權指標表與標籤自己一整塊，寫進那一頁會跟產業分布混在一起（2026-12-22 前分享頁也用）'
}
// 有自己一套外觀的網站（shared/utils/sub-sites.ts 的 own）：元件在 components/<名字>/，樣式只有 assets/css/<名字>.css 一個檔
const OWN_SITES = ['company', 'estate']
// 2026-12-22 盤點時只有一處用的。不加新的，只會變短
const SINGLE_USE_BASELINE = new Set(`
AccountNav AccountNewsletterSample AppLoadFailureDialog AppMobileHeader AppNavMenu AppQuotaDialog AppSystemHealthBanner BlogChart
DashboardDividendCalendarCard HoldingsAllocationChart HoldingsDividendCalendar HoldingsDuplicates HoldingsImportDialog
HoldingsNav IndustryPayoutChart LandingUpcomingDividends LearnCompanyPicker LearnNav MacroCompositionSection MacroCpiItemsSection
MacroGdpComponentsSection MacroReferencePage PreferredDividendChart ScreenerConditionPill ScreenerGuestStrategyPicker ScreenerNewPresetDialog
ScreenerPresetManageDialog SharedEventList SharedIconHexagon SharedScopeSwitch SharedStockNotFound
SharedTree StockAnnouncementsCard StockCapitalReductionsSection StockConstructionCard StockCyclicalityCard StockDividendHistoryTable
StockFinancialCard StockInstitutionalChart StockMarginChart StockMetricCompositionSection StockMetricDetailPage StockMetricHistorySection
StockNewsCard StockPageNav StockPeriodSelector StockQuickViewChartHead StockSummaryCard StockUlcerDrawdownChart TodayNav
UserEmailVerificationGate UserLoginDialog WatchlistImportDialog WatchlistPickerPanel
`.trim().split(/\s+/))

// 頁面外殼：讀 --el-bg-color 的只有這幾個
// 新手專區課程列（2026-12-07）：課程自己一層，沒有網站頁首，那一列就是它的頁首
// .app-frosted：兩個頁首的毛玻璃（2026-12-22），不支援模糊或減少透明度時是純色的外殼底
const SHELL = new Set(['.app-frosted', '.app-header-menu', '.mobile-header', '.app-nav-rail', '.slide-layer', '.learn-lesson__bar', 'kbd'])

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

// 每個區塊自己的宣告；巢狀的 &:hover、@media 各算一塊
function blocksOf(css) {
  const blocks = []
  const stack = []
  let buffer = ''
  const declare = (text) => {
    const at = text.indexOf(':')
    if (at > 0 && stack.length) stack.at(-1).declarations[text.slice(0, at).trim()] = text.slice(at + 1).trim()
  }
  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (char === '{') {
      const block = { selector: buffer.trim().replace(/\s+/g, ' '), declarations: {} }
      stack.push(block)
      blocks.push(block)
      buffer = ''
    } else if (char === '}') {
      declare(buffer)
      stack.pop()
      buffer = ''
    } else if (char === ';') {
      declare(buffer)
      buffer = ''
    } else {
      buffer += char
    }
  }
  return blocks
}

// 元件被哪些檔案用到：標籤（<X>、<LazyX>）、程式裡的名字（:is="X"、resolveComponent('X')）或換個名字匯入（import Y from '…/X.vue'）
const sources = walk(ROOT).filter(path => /\.(vue|ts)$/.test(path)).map(path => ({ path, code: readFileSync(path, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '') }))
const components = walk(COMPONENTS).filter(path => path.endsWith('.vue')).map((path) => {
  const name = basename(path, '.vue')
  const mention = new RegExp(`(?:<|\\b)(?:Lazy)?${name}\\b`)
  const lead = readFileSync(path, 'utf8').match(/^(?:\/\/|<!--)\s*(.+)$/m)?.[1] ?? '（檔案開頭沒有說明）'
  return { name, site: OWN_SITES.includes(basename(dirname(path))), uses: sources.filter(source => source.path !== path && mention.test(source.code)).length, lead: lead.replace(/（\d{4}-[^）]*）?/, '').slice(0, 70) }
})
const keyword = process.argv[2]
if (keyword) {
  const found = components.filter(({ name, lead }) => `${name} ${lead}`.toLowerCase().includes(keyword.toLowerCase())).sort((a, b) => b.uses - a.uses)
  console.log(found.map(({ name, uses, lead }) => `${name}（${uses} 處）${lead}`).join('\n') || `沒有名稱或說明含「${keyword}」的元件`)
  process.exit(0)
}

const problems = []
for (const { name, site, uses } of components) {
  const listed = SINGLE_USE_BASELINE.has(name) || SINGLE_USE[name]
  if (!uses) problems.push(`${name}：沒有人用，刪掉`)
  else if (uses === 1 && !listed && !site) problems.push(`${name}：只有一處用。先用 pnpm components <關鍵字> 找現成的；沒有就寫在那一頁裡，真的要拆才在 SINGLE_USE 寫理由`)
  else if (uses > 1 && listed) problems.push(`${name}：已經有 ${uses} 處在用，從 SINGLE_USE／SINGLE_USE_BASELINE 拿掉`)
}
for (const name of [...SINGLE_USE_BASELINE, ...Object.keys(SINGLE_USE)]) if (!components.some(component => component.name === name)) problems.push(`${name}：已經沒有這個元件，從 SINGLE_USE／SINGLE_USE_BASELINE 拿掉`)
const pascal = name => name[0].toUpperCase() + name.slice(1)

for (const file of walk(COMPONENTS).filter(path => path.endsWith('.vue'))) {
  const rel = relative(COMPONENTS, file).replaceAll('\\', '/')
  const folder = basename(dirname(file))
  if (dirname(file) === COMPONENTS) problems.push(`${rel}：元件要放在資料夾裡`)
  else if (!basename(file).startsWith(pascal(folder))) problems.push(`${rel}：檔名要以 ${pascal(folder)} 開頭`)
}

for (const file of walk(ROOT).filter(path => /\.(vue|css)$/.test(path))) {
  const rel = relative(ROOT, file).replaceAll('\\', '/')
  if (OWN_SITES.some(site => rel === `assets/css/${site}.css`)) continue // 沒有 Element、沒有 .app-card，外觀自己一套
  const source = readFileSync(file, 'utf8')
  const css = file.endsWith('.css') ? source : [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(match => match[1]).join('\n')
  // 這個檔案裡放在控制項上的 class（<el-button class="x">）：選擇器寫 .x 也是在改控制項
  const template = file.endsWith('.vue') ? source.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '') : ''
  const classes = [...CONTROL_CLASSES]
  for (const [tag, kind, attributes] of template.matchAll(CONTROL_TAG)) {
    classes.push(...(attributes.match(/\sclass="([^"]*)"/)?.[1].split(/\s+/).filter(Boolean) ?? []))
    if (/\s:?size="/.test(attributes) && !SIZED_TAGS.has(kind)) problems.push(`${rel}  ${tag.slice(0, 50)}…：輸入元件不帶 size，高度是全站的控制項高度`)
  }
  for (const [, , attributes] of template.matchAll(NATIVE_CONTROL_TAG)) classes.push(...(attributes.match(/\sclass="([^"]*)"/)?.[1].split(/\s+/).filter(Boolean) ?? []))
  if (/<el-config-provider\b[^>]*\s:?size=/.test(template)) problems.push(`${rel}  <el-config-provider>：不設全站的 Element 尺寸，控制項高度在 element-plus.css`)
  for (const { selector, declarations } of blocksOf(css)) {
    if (!CONTROL_HEIGHT_EXCEPTIONS[`${rel}  ${selector}`]) {
      for (const [name, value] of Object.entries(declarations)) {
        const sized = SIZE_VARIABLES.test(name) || (['height', 'min-height'].includes(name) && targetsControl(selector, classes))
        if (sized && !readsToken(value)) problems.push(`${rel}  ${selector}：${name}: ${value}，控制項的高度只讀 var(--app-control-height)`)
      }
    }
    const border = declarations.border ?? ''
    const radius = declarations['border-radius'] ?? ''
    const solid = /^[\d.]+px solid /.test(border) && !/transparent|--el-card-border-color/.test(border)
    const rounded = parseFloat(radius) >= CARD_RADIUS.min && parseFloat(radius) < CARD_RADIUS.max
    if (solid && rounded && !CONTROLS[selector]) problems.push(`${rel}  ${selector}：手畫的卡片，換成 .app-card（控制項才寫進 CONTROLS）`)
    const background = declarations.background ?? declarations['background-color'] ?? ''
    if (background.startsWith('var(--el-bg-color)') && !SHELL.has(selector)) problems.push(`${rel}  ${selector}：--el-bg-color 只給外殼，卡片用 .app-card，控制項用 --el-fill-color-blank`)
    for (const side of ['top', 'bottom', 'left', 'right']) {
      if (/^1px solid var\(--el-border-color(-lighter)?\)/.test(declarations[`border-${side}`] ?? '')) problems.push(`${rel}  ${selector}：分隔線用 --app-divider`)
    }
  }
}

// 相對亮度（WCAG）：深色的表頭、分組列、長條的底要比卡片亮，卡片色改了要跟著重挑
const luminance = hex => [0, 2, 4].map(at => parseInt(hex.slice(at, at + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, index) => sum + c * [0.2126, 0.7152, 0.0722][index], 0)
const darkBlock = readFileSync(join(ROOT, 'assets/css/theme.css'), 'utf8').match(/^html\.dark \{([\s\S]*?)^\}/m)?.[1] ?? ''
const darkHex = name => darkBlock.match(new RegExp(`${name}:\\s*#([0-9a-fA-F]{6});`))?.[1]
const card = darkHex('--app-card-bg')
for (const name of ['--app-table-head-bg', '--app-table-group-bg', '--app-track-bg']) {
  const band = darkHex(name)
  if (!band || !card || luminance(band) <= luminance(card)) problems.push(`assets/css/theme.css  html.dark：${name}（${band ?? '沒有'}）要比 --app-card-bg（${card ?? '沒有'}）亮`)
}

if (problems.length) {
  console.log(`元件庫有 ${problems.length} 處不合規則：\n  ${problems.join('\n  ')}`)
  process.exit(1)
}
console.log(`PASS: component library（${components.length} 個元件，只有一處用的 ${components.filter(({ uses }) => uses === 1).length} 個）`)
