// 收起每張圖的提示框（2026-10-22，使用者：「手機版本 sidebar 展開時…手指點開的圖表的tooltip關掉」）。手指點開的提示框沒有「移開」可以收，
// 會一直開著，而且 ECharts 提示框的 z-index（9999999）比任何遮罩、圖層都高。蓋住頁面的東西打開時呼叫；每張圖由 SharedChart 接收
export const HIDE_CHART_TIPS = 'app:hide-chart-tips'
export function hideChartTips(): void {
  window.dispatchEvent(new Event(HIDE_CHART_TIPS))
}

// ECharts tooltips default to a white box, which reads as invisible white-on-white
// against this app's light tooltip text — give them an explicit dark surface instead,
// UNCONDITIONALLY regardless of the site's own light/dark theme (a floating tooltip
// looks the same in both — this was a deliberate, independent design choice, not an
// oversight to theme-match later).
export const CHART_TOOLTIP = {
  backgroundColor: '#1a1a1a',
  borderColor: '#333333'
}

// Text/line colors for INSIDE the tooltip only, drawn on CHART_TOOLTIP's own fixed dark
// surface above — correct in both light and dark site themes because that surface itself
// never changes. NOT for anything drawn directly on the chart/card's own surface (axis
// labels, gridlines, data lines) — those need getChartInk() below instead, which DOES
// track the site theme. #888888 clears 4.70:1 against #1e1e1e (this box's own bg);
// #b3b3b3 clears 7.95:1; #f2f2f2 clears 14.89:1.
export const CHART_TOOLTIP_INK = {
  primary: '#f2f2f2',
  secondary: '#b3b3b3',
  muted: '#888888'
}

// 直接畫在圖表／卡片表面上的東西——軸標籤與軸線、格線，以及不綁漲跌方向或主色的資料線（例如杜邦分析的虛線淨利率、營收的年增率線）。
// 2026-09-19 前只有一組只對深色面（#1e1e1e）調過的值，淺色面（#faf9f6）上中灰幾乎看不見（「線條顏色 在light mode 是否符合AA
// 等級」——不符合）。淺色值沿用 theme.css 已通過 AA 稽核的文字色階：muted → --el-text-color-secondary（#66686d，對卡片 5.30:1）、
// secondary → #606266（5.80:1）、primary → #303133（12.37:1）。`muted` 最要緊：它是真正的 axisLabel 文字（fontSize 11，低於大字
// 門檻），要過 4.5:1 不是 3:1。深色 2026-10-14 從 #888888 改 #999999：原本 4.70:1 是對 #1e1e1e 算的，實際卡片是 #2a2a2a（見
// CARD_SURFACE），量到只有 4.05:1；#999999 對卡片 5.04:1、對頁面底 #121212 6.58:1。淺色對卡片 5.58:1。gridline／baseline 是裝飾
//（splitLine／axisLine／axisPointer），只照相對淡度選，不對對比目標；深色 gridline 同日從 #2a2a2a 改 #3a3a3a——跟卡片同色等於看不見。
export function getChartInk(mode: 'LIGHT' | 'DARK'): {
  primary: string
  secondary: string
  muted: string
  gridline: string
  baseline: string
} {
  return mode === 'DARK'
    ? { primary: '#f2f2f2', secondary: '#b3b3b3', muted: '#999999', gridline: '#3a3a3a', baseline: '#4a4a4a' }
    : { primary: '#303133', secondary: '#606266', muted: '#66686d', gridline: '#e8e4da', baseline: '#c9c4b8' }
}

// --- River chart (河流圖) valuation-band colors ---
//
// Dynamically matched to whichever price-up/down colors the user's own market convention
// resolves to (--price-up-color/--price-down-color in theme.css), instead of a fixed
// red-low/green-high pair independent of that setting — requested after the two were found
// to disagree under WESTERN convention (river chart still red-high/green-low while every
// other up/down color in the app had flipped). ECharts options are plain JS and can't
// consume CSS custom properties, so getPriceColors below is a manual mirror of theme.css's
// own --el-color-danger/--el-color-success (mode-dependent) and ACCESSIBLE resolution chain
// — keep these hex values in sync with theme.css whenever those change.
const DANGER_BASE = { light: '#c62828', dark: '#f16862' }
// 淺色的 #1e7e34 → #1d7832（2026-10-01 修）。theme.css 在 2026-09-02 就把 `--el-color-success`
// 從 #1e7e34 改成 #1d7832（對白底 5.14:1 → 5.55:1，那一段註解寫明它當時是淺色調色盤裡對比餘裕
// 最緊的文字色），但這裡的常數沒跟著改——而上面那段註解宣稱它「dynamically matched to
// --price-up-color/--price-down-color」，所以這是漂移不是刻意的差異。
//
// 四個值裡只有這一個漂了，另外三個（danger 淺/深、success 深）實測跟 CSS 完全相同：
//   淺色 danger #c62828 ✓   深色 danger #f16862 ✓   深色 success #67c23a ✓
// 量法是在瀏覽器裡讀 getComputedStyle 的 --el-color-danger/--el-color-success，淺深各一次
//（深色靠 html.dark，不是 prefers-color-scheme——這個 app 的深色是自己的 class）。
const SUCCESS_BASE = { light: '#1d7832', dark: '#67c23a' }
const ACCESSIBLE_UP = { light: '#1a53c4', dark: '#648fff' }
const ACCESSIBLE_DOWN = { light: '#a84500', dark: '#fe6100' }

export function getPriceColors(
  mode: 'LIGHT' | 'DARK',
  market: 'ASIA' | 'WESTERN' | 'ACCESSIBLE'
): { up: string; down: string } {
  const modeKey = mode === 'DARK' ? 'dark' : 'light'
  if (market === 'ACCESSIBLE') return { up: ACCESSIBLE_UP[modeKey], down: ACCESSIBLE_DOWN[modeKey] }
  const danger = DANGER_BASE[modeKey]
  const success = SUCCESS_BASE[modeKey]
  return market === 'WESTERN' ? { up: success, down: danger } : { up: danger, down: success }
}

// hexToRgb/rgbToHsl/hexToHsl/hslToHex/lerpHsl and riverColors() were deleted here on 2026-09-20
// with StockValuationRiverChart.vue (their only caller) and RESTORED verbatim from that commit's
// parent on 2026-09-21, when the river chart came back for the PER/PBR pages（「我希望 PER PBR 都
// 改用河流圖 而非長條圖」／「以前做好的卡片 裡面河流圖怎麼畫的就可以拿出來用」）. Restored rather
// than rewritten, exactly as that deletion note said to — the band colour ramp is tuned
// colour-space maths, not something to re-derive from memory.

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)]
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  let h = 0
  let s = 0
  const l = (max + min) / 2
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h /= 6
  }
  return [h * 360, s * 100, l * 100]
}

function hexToHsl(hex: string): [number, number, number] {
  return rgbToHsl(...hexToRgb(hex))
}

function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360
  s /= 100
  l /= 100
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let [r, g, b] = [0, 0, 0]
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

// Shortest-path hue interpolation — e.g. red 0° -> green 120° goes through 60° gold, not the
// long way around through 300° magenta/purple. Same effect the original hand-picked river
// palette's own comment described ("mid-point lands on a clean gold, not a muddy RGB-lerp
// brown"), just computed from whichever two colors are actually in play now instead of a
// fixed red/green pair.
function lerpHsl(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  let diff = b[0] - a[0]
  if (diff > 180) diff -= 360
  if (diff < -180) diff += 360
  return [a[0] + diff * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

// Highest valuation multiple (most "expensive") gets the up color, lowest (most "cheap")
// gets the down color — under the app's default ASIA convention that reproduces the
// original red-high/green-low look exactly; under WESTERN it flips, same as every other
// up/down color in the app switches together.
//
// bandCount is the number of VISIBLE filled bands (StockValuationRiverChart.vue: 5, per direct
// request "河道請幫我分五條") — there are bandCount+1 boundary lines (the outermost two are the
// river's own top/bottom edge, drawn but not filled past) and bandCount fills between them.
// Originally hardcoded to exactly 5 lines/4 fills; generalized rather than hand-extending a
// 6th line/5th fill pair when the band count changed.
export function riverColors(upHex: string, downHex: string, bandCount = 4): { lines: string[]; fills: string[] } {
  const downHsl = hexToHsl(downHex)
  const upHsl = hexToHsl(upHex)
  const lineCount = bandCount + 1
  const lines = Array.from({ length: lineCount }, (_, i) => hslToHex(...lerpHsl(downHsl, upHsl, i / (lineCount - 1))))
  // Fill colors sit slightly past each line's own position toward the next one — matching the
  // original hand-picked fills' relationship to their line colors (e.g. line #67c23a's paired
  // fill was #84c737, biased toward the next line up). Same idea generalized: each fill sits at
  // its band's own midpoint plus a small bias toward the upper (up-colored) end.
  const fills = Array.from({ length: bandCount }, (_, i) => {
    const bandStart = i / bandCount
    const bandEnd = (i + 1) / bandCount
    const bias = (bandEnd - bandStart) * 0.15
    return hslToHex(...lerpHsl(downHsl, upHsl, (bandStart + bandEnd) / 2 + bias))
  })
  return { lines, fills }
}

// Brand gold, matching --el-color-primary under the DEFAULT (GOLD) accent — for plain-
// magnitude bars/lines (e.g. revenue) that don't need a diverging/semantic color and don't
// need to track the user's own accent-color choice either, since ECharts options can't read
// CSS vars. Prefer getAccentColor() below for anything that SHOULD follow the user's chosen
// accent color (theme.css's --el-color-primary changes with it) — kept as a fallback constant
// where a fixed brand color is genuinely the intent.
export const CHART_ACCENT_GOLD = '#d4a72c'

// CHART_ACCENT_GOLD 只在深色面過 WCAG 1.4.11 的 3:1（7.43:1 @ #1e1e1e），淺色面只有 2.13:1（「希望卡片圖表的線條 在 light mode 也
// 符合 accessbility 標準」）。沿同色相／飽和度加深到對 #faf9f6 3.31:1——同杜邦分析兩張圖的淺色線色處理。
export function getChartAccentGold(mode: 'LIGHT' | 'DARK'): string {
  return mode === 'DARK' ? CHART_ACCENT_GOLD : '#aa841f'
}

// Manual mirror of theme.css's own html[data-theme-color='...'] --el-color-primary values (one
// per ThemeColor × light/dark) — same "ECharts options are plain JS, can't consume CSS custom
// properties" constraint getPriceColors above already works around. Keep these hex values in
// sync with theme.css whenever those change. Used for chart series that should track the
// user's own accent-color choice (e.g. the PE/PB ratio history line — per direct request
// "本益比河流圖的線 那條顏色要跟著網站主題色變動") rather than a fixed brand color.
const ACCENT_HEX: Record<'LIGHT' | 'DARK', Record<string, string>> = {
  DARK: {
    GOLD: '#d6b351',
    BLUE: '#7eb6e8',
    GREEN: '#6bc99a',
    PURPLE: '#bfaae8',
    ORANGE: '#eb9d6b',
    RED: '#ee9baa',
    TEAL: '#5ac8c8'
  },
  // Light values retuned 2026-09-19 to ≥4.5:1 against the page background (see theme.css's own
  // light-mode accent comment) — BLUE/RED unchanged, the other five slightly darker.
  LIGHT: {
    GOLD: '#8a6823',
    BLUE: '#2f6bb3',
    GREEN: '#227d4d',
    PURPLE: '#775bc9',
    ORANGE: '#a75a23',
    RED: '#c23a5e',
    TEAL: '#1f7a7a'
  }
}

export function getAccentColor(mode: 'LIGHT' | 'DARK', color: string): string {
  return ACCENT_HEX[mode][color] ?? CHART_ACCENT_GOLD
}

// --- 堆疊圖的分層色 ---
//
// 堆疊柱狀圖每一層要一個顏色，而**六層彼此都達 3:1 在數學上不可能**：六級各差 3 倍需要 729:1 的
// 亮度範圍，而黑白之間只有 21:1。所以這裡設的是做得到的那條線：
//
//   1. 每一層對兩種卡片背景（light #faf9f6、dark #1e1e1e）都 ≥ 3:1 —— 沒有任何一層是看不見的
//   2. 相鄰層交錯色相（灰 → 有色 → 灰 → 有色），亮度接近的時候靠色相分開
//   3. 身分不靠顏色：圖正上方就是同樣列數的 SSR 表格，tooltip 也逐層列名字與數值
//
// 2026-09-27 建立，起因是第一版用 getChartInk 的 baseline（light 1.65）與 gridline（1.21）當第
// 4、5 層——兩個都遠低於 3:1，而 axe 不檢查 SVG fill 的對比度所以整輪掃描是綠的。量到才知道。
//
// 第 0 層不在這裡：getStackColors 用使用者選的強調色，呼叫端把「回答問題的那一層」排第一。
// 順序就是分配順序，所以兩個相近的中灰（#606266 / #66686d，亮度 5.80 vs 5.30）不能都排進前六個
// ——六層的圖上它們會變成兩個看起來一樣的色塊。把紫色提到第 5，中灰墊底。
// 2026-10-09 補到九個有色層（負債組成九項，1101 九項都有值）：琥珀、青、梅三色接在原本五色之後、中灰仍墊底，避開代表漲跌的
// 紅綠。對比（量過）light 對 #faf9f6：4.77／5.09／7.49；dark 對 #1e1e1e：9.89／11.50／9.19。少於七層的圖顏色不變。
// 2026-12-15 淺色的最後一個灰從 #66686d 改成 #8b8d92（對卡片 3.32:1）：原本跟第三個 #606266 幾乎同色（OKLab ΔE 2.2，現在 14.8），
// 九層的負債組成、第三層配「未拆解」都分不出來。深色的兩個灰本來就差 14
const STACK_LAYERS = {
  light: ['#303133', '#3f51b5', '#606266', '#00695c', '#6a1b9a', '#b45309', '#0e7490', '#9d174d', '#8b8d92'],
  dark: ['#f2f2f2', '#9fa8da', '#b3b3b3', '#4db6ac', '#ce93d8', '#fdba74', '#67e8f9', '#f9a8d4', '#888888']
}

function getStackLayerColors(mode: 'LIGHT' | 'DARK'): string[] {
  return mode === 'DARK' ? STACK_LAYERS.dark : STACK_LAYERS.light
}

const hueGap = (a: string, b: string) => {
  const gap = Math.abs(hexToHsl(a)[0] - hexToHsl(b)[0])
  return Math.min(gap, 360 - gap)
}

// 組成的每一塊各一色（堆疊長條、比例條、持股圓餅）：主題色領頭，其餘照 STACK_LAYERS 的順序。第一個墨色留給「合計」線；跟主題色色相差不到 5° 的
// 有色層跳過（橘色主題 #a75a23 配琥珀 #b45309 幾乎同色）。有幾個顏色就最多畫幾層，多的由 foldSmallLayers 併進同組的「其他」
export function getStackColors(mode: 'LIGHT' | 'DARK', accentName: string): string[] {
  const accent = getAccentColor(mode, accentName)
  return [accent, ...getStackLayerColors(mode).slice(1).filter(hex => hexToHsl(hex)[1] <= 20 || hueGap(hex, accent) >= 5)]
}

// --- 多條線的分類色（2026-10-17）---
//
// 使用者選「主題色＋分類色」，原本綠→紅漸層的線圖一起改：杜邦、三率、償債比率、類股三率。漸層有兩個問題：
// - 綠紅是漲跌色，這些線本身卻沒有漲跌的意思。
// - 中段的黃色夾到 3:1 之後成了土黃，跟旁邊的綠分不太開。
// 第一條用主題色；其餘依序取組成圖（STACK_LAYERS）裡的有色層，去掉墨色與中灰（飽和度近 0）。跟主題色色相差不到 40° 的跳過，
// 否則會有兩條線看起來同色——例如主題是 BLUE（213°）時，靛藍（231°）與青（194°）都要讓開。30° 試過不夠：暗色的主題紫 #bfaae8
// 與 #ce93d8 只差 31°，畫出來分不太開。
// 最後逐色再過一次 ensureContrast：STACK_LAYERS 量的是頁面底，這裡量的是卡片底。
// ponytail: 每一種主題色至少剩三個可用（暗色 BLUE 最少），夠畫四條線——目前最多的是杜邦的四條。第五條起會繞回重複的顏色，
// 只靠線型與符號區分；真的要畫五條以上時，再往 STACK_LAYERS 加有色層。
export function getSeriesColors(mode: 'LIGHT' | 'DARK', accentName: string, count: number): string[] {
  const accent = getAccentColor(mode, accentName)
  const others = getStackLayerColors(mode).filter(hex => hexToHsl(hex)[1] > 20 && hueGap(hex, accent) >= 40)
  return Array.from({ length: count }, (_, i) => ensureContrast(i === 0 ? accent : others[(i - 1) % others.length]!, mode))
}

// --- 對背景的非文字對比夾制（WCAG 1.4.11）---
//
// 綠→紅的漸層中段會經過黃色，而黃色天生就亮：三條線的中間色 #93a223 對白色卡片只有 2.83:1
// （2026-09-27 從瀏覽器實際渲染的 stroke 量到的，不是推算）。兩個端點各自都過，只有中間不過，
// 所以不能靠換端點解決。
//
// 這裡逐步調明度直到過 3:1——淺色背景上壓暗、深色背景上提亮，色相與飽和度不動，所以漸層的走向
// 不變，只有那幾個原本太淡的中段會被拉回來。
//
// 卡片底色是量到的：light #ffffff（--el-fill-color-blank），dark **#2a2a2a**——2026-10-14 在瀏覽器量 el-card 的 computed
// background 才發現深色卡片是 --el-bg-color-overlay，不是原本寫的 --el-bg-color #1e1e1e（杜邦圖 a11y 稽核時抓到，深色模式的對比
// 一直是照錯的底色算的）。不是 --el-bg-color-page，那是頁面底不是卡片底。
export const CARD_SURFACE = { LIGHT: '#ffffff', DARK: '#2a2a2a' }

function relativeLuminance(hex: string): number {
  return hexToRgb(hex)
    .map(channel => channel / 255)
    .map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0)
}

// 不匯出：只有 ensureContrast 用得到。
function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (lighter! + 0.05) / (darker! + 0.05)
}

// 對卡片底色至少 3:1（WCAG 1.4.11 非文字對比）
export function ensureContrast(hex: string, mode: 'LIGHT' | 'DARK'): string {
  const surface = CARD_SURFACE[mode]
  const [hue, saturation, lightness] = hexToHsl(hex)
  // hexToHsl 的 s／l 是 **0–100 不是 0–1**（見它自己的實作）。第一版用 0.01 的步長又夾到 [0, 1]，
  // 明度 38 的黃綠一步就被 Math.min(1, …) 壓成 1%＝近乎全黑，漸層中段整個不見。
  const step = mode === 'DARK' ? 2 : -2
  let current = lightness
  // 50 步 × 2 ＝ 走完整個明度範圍。走不到就回最後一步，不無限迴圈。
  for (let i = 0; i < 50; i += 1) {
    const candidate = hslToHex(hue, saturation, current)
    if (contrastRatio(candidate, surface) >= 3) return candidate
    current = Math.min(100, Math.max(0, current + step))
  }
  return hslToHex(hue, saturation, current)
}

// SharedChart 登記用的主題（2026-10-08）：原本每個圖表檔各抄一份的預設——字型、tooltip 的深色底、軸線／刻度文字／格線的墨色、
// legend 文字。字型大小先乘好比例（SharedChart 的 scaleFontSizes 只走 option，不走主題）。選主題不選「option 工廠」：軸的預設
// 原生就逐軸套用（categoryAxis／valueAxis／logAxis／timeAxis），不用寫陣列的深合併。類別軸才關 axisTick——數值軸的刻度原本就沒有人關。
export function chartTheme(mode: 'LIGHT' | 'DARK', ratio: number) {
  const ink = getChartInk(mode)
  const fontSize = 16 * ratio
  const valueLike = {
    axisLine: { lineStyle: { color: ink.baseline } },
    axisLabel: { color: ink.muted, fontSize },
    nameTextStyle: { color: ink.muted, fontSize },
    splitLine: { lineStyle: { color: ink.gridline } }
  }
  // 數值軸的刻度放不下就略過（2026-11-02 手機掃描：瀑布圖的 0 10 20…60、散佈圖的 −90%…60% 擠成一串）
  const numericAxis = { ...valueLike, axisLabel: { ...valueLike.axisLabel, hideOverlap: true } }
  return {
    textStyle: { fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
    // confine：提示框留在圖的範圍裡。右邊放不下時 ECharts 會翻到游標左邊、不管畫面邊緣，手機上整個跑出左邊（2026-11-11 量到 320 寬 left −165）；
    // 站上的圖都跟卡片一樣寬，留在圖裡就在畫面裡。
    // 最寬是畫面減左右各 16px（電腦最多 32em），長的那一行換行（2026-12-06，使用者：「手機版本當圖表tooltip過長，就有整個網站跑板問題，
    // 讓我可以把右邊的搜尋頁圖層滑出來」）：ECharts 的提示框不換行，非流動資產組成那一行有 540px 寬（375 的手機），比圖寬時 confine 也留不住，
    // 超出畫面右緣的部分把整頁撐寬
    tooltip: { appendTo: 'body', confine: true, extraCssText: 'max-width:min(32em,calc(100vw - 32px));white-space:normal;box-sizing:border-box', backgroundColor: CHART_TOOLTIP.backgroundColor, borderColor: CHART_TOOLTIP.borderColor, textStyle: { color: CHART_TOOLTIP_INK.primary } },
    legend: { textStyle: { color: ink.muted, fontSize } },
    // 剛上市、只有兩三年資料的年度圖，一根會寬到三百多 px（2026-12-15，7711）；五期以上本來就比這個窄
    bar: { barMaxWidth: 160 },
    categoryAxis: { ...valueLike, axisTick: { show: false } },
    valueAxis: numericAxis,
    logAxis: numericAxis,
    timeAxis: numericAxis
  }
}
