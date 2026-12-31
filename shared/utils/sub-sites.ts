// 一個專案、好幾個網站，每一個都在自己的子網域（使用者 2026-12-26：「總經的部分希望放在子網域」「安盈總經 安盈選貸 都會放在子網域」；12-29：「安盈選股stock.oingg.com」；
// 12-31 安盈選家、安盈收租、安盈轉租、公司官網也搬進來，他選「甲，因為未來本來就會需要登入什麼的」）。
// 站內一律寫 /macro/…、/loan/…，只有畫成連結、寫進網址列時才換掉，所以頁面不用知道自己在哪個網址上。加一個網站＝在 SUB_SITES 加一列。
//
// 網址在 runtimeConfig.public.mainUrl（NUXT_PUBLIC_MAIN_URL，安盈選股的網址，正式的是 https://stock.oingg.com，一定要帶子網域）：
//   - 沒填（測試站、本機）：不分開，各站的頁面就在 /macro、/loan、/home、/estate、/lease、/company 底下
//   - 填了：安盈總經在 https://macro.oingg.com，只有它自己的頁面、路徑沒有 /macro；安盈選股的 /macro/… 301 過去；連到別的網站的連結是完整網址
// 純函式，scripts/check-sub-sites.mjs 直接載入
// disclaimer：頁尾的聲明；沒寫的用安盈選股那一段（SharedFooter）
// domain：網址的第一段，沒寫就跟 prefix 一樣；公司官網是空的，就是 oingg.com
// own：有自己的樣式、頁首和頁尾（assets/css/estate.css、company.css），深淺色照裝置（public/look.js），不用安盈選股的外框和外觀設定
export interface Site { prefix: string, name: string, home: string, disclaimer?: string, domain?: string, own?: boolean }

const MAIN_SITE: Site = { prefix: '', name: '安盈選股', home: '/' }
export const SUB_SITES: Site[] = [
  { prefix: '/macro', name: '安盈總經', home: '/macro' },
  {
    prefix: '/loan',
    name: '安盈選貸',
    home: '/loan',
    disclaimer: '本站提供公開資料與試算，不是銀行。試算照你填的數字估，實際的利率、費用與還款金額以你跟銀行的契約為準。'
  },
  { prefix: '/home', name: '安盈選家', home: '/home', own: true },
  { prefix: '/estate', name: '安盈收租', home: '/estate', own: true },
  { prefix: '/lease', name: '安盈轉租', home: '/lease', own: true },
  { prefix: '/company', name: '蔓馥金融科技', home: '/company', domain: '', own: true }
]

export const siteOf = (path: string): Site =>
  SUB_SITES.find(({ prefix }) => path.startsWith(prefix) && /^($|[/?#])/.test(path.slice(prefix.length))) ?? MAIN_SITE

// 換掉第一段：https://stock.oingg.com → https://macro.oingg.com、https://oingg.com
const siteUrl = ({ prefix, domain = prefix.slice(1) }: Site, mainUrl: string) => (prefix ? mainUrl.replace(/\/\/[^.]+\./, `//${domain && `${domain}.`}`) : mainUrl)

export const siteOfHost = (host: string, mainUrl: string): Site =>
  SUB_SITES.find(site => mainUrl && host === new URL(siteUrl(site, mainUrl)).host) ?? MAIN_SITE

// 站內的路徑 → 網址列上的：/macro/inflation → /inflation，/macro?a=1 → /?a=1
export const shownPath = (path: string, site: Site) => (site.prefix ? path.slice(site.prefix.length).replace(/^(?!\/)/, '/') : path)

// 反過來：/inflation → /macro/inflation，/ → /macro
export const insidePath = (path: string, site: Site) => (site.prefix ? `${site.prefix}${path.replace(/^\/(?=[?#]|$)/, '')}` : path)

// 各網站共用的 cookie 的網域：https://stock.oingg.com → oingg.com。沒有分開、或上一層只有一段（stock.localhost，瀏覽器不收）就不設
export function sharedCookieDomain(mainUrl: string): string | undefined {
  const domain = mainUrl && new URL(mainUrl).hostname.replace(/^[^.]+\./, '')
  return domain && domain.includes('.') ? domain : undefined
}

// 標準網址、網站地圖寫的完整網址
export const publicUrl = (path: string, origin: string, mainUrl: string) =>
  (mainUrl ? `${siteUrl(siteOf(path), mainUrl)}${shownPath(path, siteOf(path))}` : `${origin}${path}`)

// 這一頁在別的網站上時，它的完整網址；在同一個網站上是 null
export const otherSiteUrl = (path: string, site: Site, mainUrl: string): string | null =>
  (!mainUrl || siteOf(path) === site ? null : publicUrl(path, '', mainUrl))
