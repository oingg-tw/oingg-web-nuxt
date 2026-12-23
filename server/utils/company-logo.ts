// 公司 logo — read straight from mops-ts's public GCS bucket, not through 業務中台（2026-09-23）.
//
// WHY WE READ THE MANIFEST OURSELVES rather than having 數據中台 forward it: the file is a
// symbol → {filename, size, luminance} map with no second-order computation in it, so a hop
// through 數據中台 and 業務中台 would be pure forwarding. Four hops (mops → 數據中台 → 業務中台 → our
// cache) also means four places a stale copy can sit, and this file changes often — mops re-runs
// `--weak-only`, adds overrides for wrong picks, and re-crawls sites that were down. A wrong
// FILENAME does not render a stale logo, it renders a broken image, because the extension is not
// fixed（png / ico / jpg / svg / gif / webp all appear）. analysis-ts（數據中台's predecessor）agreed and held no copy.
//
// No CORS is needed and none was asked for: this runs on the server, and the browser only ever
// sees the finished <img src>.
const BUCKET = 'https://storage.googleapis.com/public.mops.oingg.com'

// Revalidate hourly, serve up to a day stale if the bucket is unreachable.
//
// It was a flat 24h until 2026-09-23, when mops shipped a coverage jump（1,533 → 1,681 companies）
// and the reason for the shorter window became concrete: this file changes while the crawl is
// still being improved, and a stale FILENAME is a broken image rather than an old one. An hour
// bounds that; `staleMaxAge` keeps a day's worth as a cushion so an outage upstream costs nobody
// their logos. One 1.5MB fetch an hour is nothing.
//
// mops also caps the file's own HTTP caching at 300s（it was 3600, and they were themselves fooled
// by it — curl kept returning the previous manifest after an upload）. So the real lag is ours plus
// up to five minutes, not either alone.
const TTL_LOGO_MANIFEST = 60 * 60
const TTL_LOGO_STALE = 24 * 60 * 60

interface ManifestImage {
  name: string
  ext?: string
  width?: number | null
  height?: number | null
  // 畫在白底上會不見的像素占不透明像素的比例，0–1（公開觀測站 2026-12-15）：幾乎白、四周又幾乎都是透明的才算，白字包在色塊裡、
  // 整張白底的都不算
  lostOnWhiteRatio?: number | null
  // Content hash — appended to the URL so a replaced file gets a new one. See getCompanyLogo.
  sha256?: string | null
  // 有效高度（px，公開觀測站 2026-11-29，webp 才有）：照邊緣過渡的寬度折算，銳利的圖等於 height，小圖放大的（6753 標稱 160、實際 44）
  // 比 height 小。null 是量不出來，照 height
  effectiveHeight?: number | null
}

// 只列這裡讀到的欄位；manifest 本身（mops 產生）還有更多
interface ManifestEntry {
  origin: ManifestImage | null
  webp: ManifestImage | null
  // SVG 的留邊版（公開觀測站 2026-11-30，使用者在它那邊選「點陣圖與 SVG 都補」，起因 6944、7738 在摘要卡片的白底塊上貼邊）：只改根元素的
  // viewBox／width／height，內容四周補到內容長邊的 5%、太寬的裁掉；放在 webpBasePath 底下。只有需要裁或補的才有（58 家），沒有就用原檔
  svg?: ManifestImage | null
  // Licence metadata, present on the entries mops did not take from the company's own site（2026-09-24）.
  license?: string | null
  licensePage?: string | null
}

interface LogoManifest {
  basePath: string
  webpBasePath: string
  logos: Record<string, ManifestEntry>
  // ETF 發行投信（2026-11-24 公開觀測站加的）：鍵是 MOPS 投信代號（A＋5 碼），檔名已經帶 issuers/，接同一個 basePath
  issuerLogos?: Record<string, ManifestEntry>
  // REIT（2026-11-26 公開觀測站加的）：鍵是大寫代號（01001T），畫管理機構或所屬集團的 logo，檔名帶 reits/
  reitLogos?: Record<string, ManifestEntry>
}

export interface CompanyLogo {
  url: string
  // Intrinsic size, so the <img> can reserve exactly the right box and cause no layout shift.
  // null when mops could not measure it (28 files); the card then omits the attributes rather
  // than guessing a square.
  width: number | null
  height: number | null
  // 最高畫多高（px）：圖的有效高度，再高就是把細節不夠的圖放大、會糊（2026-11-29，6753）。桌機的摘要卡片把 logo 撐滿卡片高（約 118px），
  // 照這個值限高。向量圖沒有上限（null）
  maxHeight: number | null
  // 圖案或字是白的、去背，白底上會不見（給深色頁尾用的版本）。門檻 0.1 是公開觀測站把 ≤ 4:3 的逐張在白底、深底各看一遍定的；2026-12-15
  // 以前看平均亮度與不透明比例，白字配彩色圖案的 26 家（中信金、永豐金、華城…）抓不到，只剩圖案看得見
  needsDarkBackdrop: boolean
  // Set only when the file's licence obliges us to credit it — see attributionOf. null means the
  // card renders nothing extra, which is the case for a company's own site and for public domain.
  attribution: { license: string; licensePage: string } | null
}

export interface CompanyLogoTiles {
  base: string
  // 代號 → base 後面那一段（webp/2330.webp?v=…）；沒有能用的 logo 的公司不在裡面
  files: Record<string, string>
  // 要墊深底的（needsDarkBackdrop）
  dark: string[]
}

const getLogoManifest = defineCachedFunction(
  // 讀不到就丟，不回 null：快取函式會把 null 存起來，一次逾時就讓全站一小時沒有 logo（2026-12-19）。背景更新失敗時照舊回上一份
  (): Promise<LogoManifest> => $fetch<LogoManifest>(`${BUCKET}/manifest.json`, { timeout: 10_000, retry: 0 }),
  { name: 'company-logo-manifest', getKey: () => 'all', ...swrCache(TTL_LOGO_MANIFEST, TTL_LOGO_STALE) }
)

// Below this, the artwork renders blurry in the card's own 40px-tall box. Expressed as the RENDERED
// pixel density rather than a raw dimension, because the raw one is the wrong axis: a 400×80
// wordmark has a longest edge of 400 and is still only ~2x once scaled to fit, while a 48×48 favicon
// passes any "longest edge" bar and is unreadable. Seen at real size before the number was picked
// (2026-09-23): the 155 files below 1.5x split cleanly — the ≤32px favicons are genuinely
// unusable, but 4542 科嶠 at 195×54 and 8042 金山電 at 120×58, both ~1.4x, look completely fine.
// So the cut is at 1.0, not the 1.5 first proposed from the numbers alone.
const MIN_RENDERED_DENSITY = 1.0
const BOX_HEIGHT = 40
const BOX_MAX_WIDTH = 160

// SQUARE ENOUGH, at most 5:4（2026-09-24,「未來只採用足夠方的圖做為Logo圖使用」）.
//
// The card was specified with a square logo from the start（the first version was a literal
// 32×32 box）and this file widened it to a 40×160 slot on 2026-09-23 without asking — a wordmark
// four times wider than it is tall is a different object in the layout, not a bigger logo. That
// was my call to make and it was not mine to make.
//
// 4:3, from the manifest's own distribution（1,801 measurable as of 2026-09-24）:
//
//   ≤ 1.0    917 (51%)    ≤ 4:3  1078 (60%)
//   ≤ 1.25  1054 (59%)    ≤ 1.5  1101 (61%)
//
// Half the market is already exactly square and the band just above it is favicons off by a few
// pixels（32×30 and the like）. Between 5:4 and 4:3 the data says nothing — 24 companies, one
// percentage point — so the tie goes to 4:3, the conventional ratio a box can be and still read as
// square. It also stops the gate turning on a rounding error: this was 1.25 for an hour, and when
// mops replaced 台積電's 500×126 wordmark with a 100×79 square version（1.266）the new file missed
// by six thousandths.
//
// The cost is real and stated rather than buried: coverage drops from ~1,834 to ~1,078. A company
// that loses its logo renders no logo at all — this card never substitutes an initial or a
// placeholder mark, which would assert we hold something we do not.
//
// 現況（2026-12-06，公開觀測站告知）：門檻沒變，但公開觀測站把內容夠大的橫式字標補邊到 1.32（比 4:3 窄一點；在 40px 高的底塊裡
// 內容短邊 ≥ 8.9px 才補，同 3231 緯創；透明底補透明、白底補白），使用者在 mops-ts 看過 540 家的樣張後決定。所以約 346 家的字標
// 現在過得了這一關，覆蓋率比上面的數字多；仍超過 4:3 的約 195 家照舊不顯示（滿版色塊底，或字太小）。摘要卡的框放得下 1.32
const MAX_ASPECT_RATIO = 4 / 3

function isSquareEnough(image: ManifestImage): boolean {
  // No dimensions means mops could not measure the file; the density gate already lets those
  // through, and guessing a shape would be worse than showing one slightly-off mark.
  if (!image.width || !image.height) return true
  return Math.max(image.width, image.height) / Math.min(image.width, image.height) <= MAX_ASPECT_RATIO
}

// 有效的尺寸（2026-11-29，使用者說 6753 的 logo 糊）：標稱 192×192 的圖可能是網站後台把 66px 的原圖放大的，只看標稱像素抓不到。
// 公開觀測站量了每張 webp 的邊緣有多銳利，折成 effectiveHeight；寬照同一個比例縮
function effectiveSize(image: ManifestImage): { width: number, height: number } | null {
  if (!image.width || !image.height) return null
  const height = image.effectiveHeight ?? image.height
  return { width: image.width * (height / image.height), height }
}

function isSharpEnough(image: ManifestImage): boolean {
  // Vector art is sharp at any size, and mops reports no dimensions for it.
  if (image.ext === 'svg') return true
  const size = effectiveSize(image)
  if (!size) return true
  const scale = Math.min(BOX_HEIGHT / size.height, BOX_MAX_WIDTH / size.width)
  return 1 / scale >= MIN_RENDERED_DENSITY
}

// Credit is required for a fair-use file and for the CC-BY family; it is not for public domain,
// and not for a logo taken from the company's own site（which carries no licence fields at all）.
// Keyed off the licence string rather than `nonFree` alone so the one CC BY-SA entry in the
// manifest is covered too — mops's own note:「不要寫死假設全部都是 PD」.
function attributionOf(entry: ManifestEntry): { license: string; licensePage: string } | null {
  const license = entry.license
  const page = entry.licensePage
  if (!license || !page) return null
  if (/^public domain$/i.test(license.trim())) return null
  return { license, licensePage: page }
}

// 每次都從快取的 manifest 現查，不另外按代號再快取一層（2026-10-24 拿掉）：兩層各自「過期先回舊值、背景更新」疊起來，代號那層
// 到期重算時拿到的常是還沒更新的 manifest，於是舊答案又存一小時——mops 換了圖要兩小時才出現（9911 櫻花換成方形版，DEV 80 分鐘
// 後還是舊的）。查一筆只是在 manifest 的物件裡找一個鍵
export async function getCompanyLogo(symbol: string, section: 'logos' | 'issuerLogos' | 'reitLogos' = 'logos'): Promise<CompanyLogo | null> {
  // A logo is decoration; the page it decorates must not fail with it.
  const manifest = await getLogoManifest().catch((error) => {
    logPartialFailure(error)
    return null
  })
  return manifest && logoFrom(manifest, manifest[section]?.[symbol])
}

// 結果表名稱旁的小 logo（2026-12-23，使用者：「篩選結果可以在個股名稱旁邊上公司logo嗎」）：一次給全部公司，捲下去載入更多時不用再問。
// 跟摘要卡片同一份 manifest、同一套挑法，也同樣不另外快取。檔案在同一個網址底下，只寫後半段。讀不到就丟，由端點決定
export async function getCompanyLogoTiles(): Promise<CompanyLogoTiles> {
  const manifest = await getLogoManifest()
  const tiles: CompanyLogoTiles = { base: `${BUCKET}/`, files: {}, dark: [] }
  for (const [symbol, entry] of Object.entries(manifest.logos)) {
    const logo = logoFrom(manifest, entry)
    if (!logo) continue
    tiles.files[symbol] = logo.url.slice(tiles.base.length)
    if (logo.needsDarkBackdrop) tiles.dark.push(symbol)
  }
  return tiles
}

function logoFrom(manifest: LogoManifest, entry: ManifestEntry | undefined): CompanyLogo | null {
  if (!entry?.origin) return null

  // Prefer the WebP, except never over an SVG original — a raster copy of vector art is a
  // downgrade whatever its dimensions say. The `webp ?? origin` half is the fallback rule mops
  // asked for:「照 manifest 的 webp 是不是 null 決定要不要回退到 /logoOrigins/，不要自己拼檔名」.
  //
  // THE SVG CLAUSE CURRENTLY NEVER FIRES, and that is worth stating rather than leaving the next
  // reader to wonder. It was added 2026-09-23 against a real regression: 210 companies had an SVG
  // original, 208 of those had also been converted to WebP, so a blanket preference downgraded
  // vector art to a raster copy — and then measured that copy against a sharpness gate the vector
  // itself could never fail, dropping 17 companies on that basis alone（2332's SVG had become a
  // 32×32 WebP）. mops then removed the cause at the source the same day: SVG originals no longer
  // get a WebP at all（verified — 210 SVG entries, 0 with a `webp`）, so the general rule is
  // correct on its own now.
  //
  // Kept anyway, because it is not a workaround for that bug — it is a true statement about which
  // file is better, and it happens to cost one ternary. If the upstream pipeline ever produces
  // those copies again, nothing here changes.
  // SVG 的原檔有留邊版（entry.svg）時用留邊版：同樣是向量，長寬比不變，只是四周多了邊
  const image = entry.origin.ext === 'svg' ? (entry.svg ?? entry.origin) : (entry.webp ?? entry.origin)
  // Shape first: an SVG skips the sharpness gate by definition, but a vector wordmark is still
  // a wordmark — 2330's is 500×126.
  if (!isSquareEnough(image) || !isSharpEnough(image)) return null

  // 加工過的（webp、SVG 留邊版）都在 webpBasePath，原檔在 basePath
  const base = image === entry.webp || image === entry.svg ? manifest.webpBasePath : manifest.basePath
  // Content-addressed cache buster（2026-09-24）. The bucket serves logo files with
  // `max-age=3600` and mops REUSES the filename when a company's mark changes — so when 台積電's
  // 500×126 wordmark was replaced by a 100×79 square one, Google's edge kept serving the old
  // bytes under the same URL for an hour. Proved it rather than guessing: the plain URL returned
  // `width="500"` while the same URL with a throwaway query returned `viewBox="0 0 100 78.737"`.
  // The consequence was not a stale picture but a broken LAYOUT — the card sizes its grid column
  // from the rendered image, so it reserved 159px for a mark that is 51px wide.
  // sha256 is what mops told us to key off（「以 manifest 的 contentHash / 各項 sha256 為準重抓」）,
  // and it makes the long cache safe rather than dangerous: same bytes, same URL, still cached.
  // The filename comes from the manifest, never assembled from the symbol: extensions vary, and
  // a guessed one is a broken image rather than a missing one.
  return {
    url: `${BUCKET}/${base}${image.name}${image.sha256 ? `?v=${image.sha256.slice(0, 12)}` : ''}`,
    width: image.width ?? null,
    height: image.height ?? null,
    maxHeight: image.ext === 'svg' ? null : (effectiveSize(image)?.height ?? null),
    needsDarkBackdrop: (entry.origin.lostOnWhiteRatio ?? 0) >= 0.1,
    attribution: attributionOf(entry)
  }
}
