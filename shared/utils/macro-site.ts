// 安盈總經（2026-12-26，使用者：「總經的部分希望放在子網域」，看過設計後「按照建議」；設計待選 #macro-site）：總經的頁面自成一個小網站，
// 跟安盈選股同一個專案、兩個網址。站內一律寫 /macro/…，只有畫成連結、寫進網址列時才換掉，所以頁面不用知道自己在哪個網址上。
//
// 網址在 runtimeConfig.public.macroUrl（NUXT_PUBLIC_MACRO_URL，正式的是 https://macro.oingg.com）：
//   - 沒填（測試站、本機）：不分開，總經的頁面就在 /macro 底下
//   - 填了：那個網址只有總經的頁面、路徑沒有 /macro；安盈選股的 /macro/… 301 過去；連到另一個網站的連結是完整網址
// 純函式，scripts/check-macro-site.mjs 直接載入

export const isMacroPath = (path: string) => /^\/macro(?![^/?#])/.test(path)

export const siteOf = (path: string) => (isMacroPath(path) ? { name: '安盈總經', home: '/macro' } : { name: '安盈選股', home: '/' })

// /macro/inflation → /inflation，/macro?a=1 → /?a=1
export const macroHostPath = (path: string) => path.slice('/macro'.length).replace(/^(?!\/)/, '/')

// 反過來：/inflation → /macro/inflation，/ → /macro
export const fromMacroHostPath = (path: string) => `/macro${path.replace(/^\/(?=[?#]|$)/, '')}`

// 安盈選股的網址：總經的網址拿掉 macro.
export const mainSiteUrl = (macroUrl: string) => macroUrl.replace('//macro.', '//')

// 兩個網站共用的 cookie 的網域：https://macro.oingg.com → oingg.com。沒有分開、或網域只有一段（localhost，瀏覽器不收）就不設
export function sharedCookieDomain(macroUrl: string): string | undefined {
  const domain = macroUrl && new URL(mainSiteUrl(macroUrl)).hostname
  return domain && domain.includes('.') ? domain : undefined
}

export const isMacroHost = (host: string, macroUrl: string) => macroUrl !== '' && host === new URL(macroUrl).host

// 這一頁在另一個網站上時，它的完整網址；在同一個網站上是 null
export function otherSiteUrl(path: string, host: string, macroUrl: string): string | null {
  if (!macroUrl) return null
  const onMacroHost = isMacroHost(host, macroUrl)
  if (isMacroPath(path) === onMacroHost) return null
  return onMacroHost ? `${mainSiteUrl(macroUrl)}${path}` : `${macroUrl}${macroHostPath(path)}`
}

// 標準網址、網站地圖寫的完整網址
export const publicUrl = (path: string, origin: string, macroUrl: string) =>
  (macroUrl && isMacroPath(path) ? `${macroUrl}${macroHostPath(path)}` : `${origin}${path}`)
