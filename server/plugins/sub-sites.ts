// 子網域的網站（shared/utils/sub-sites.ts）在伺服器這一端，只管頁面，/api 與靜態檔各網址共用：
//   - 總經的網址：/inflation 當成 /macro/inflation 畫；帶著 /macro 的轉到沒有的那一個
//   - 安盈選股：/macro/… 301 到總經的網址
// 不寫成 server/middleware：h3 每一層都從最初的路徑重算，中途改的路徑到不了畫頁面的那一層
export default defineNitroPlugin((nitroApp) => {
  const { mainUrl } = useRuntimeConfig().public
  if (!mainUrl) return
  nitroApp.hooks.hook('render:before', (context) => {
    const { event } = context
    const site = siteOfHost(getRequestHost(event), mainUrl)
    // 這一頁的 routeRules（noScripts）照換過的路徑重找
    const show = (path: string) => { event._path = event.node.req.url = path; delete event.context._nitro?.routeRules }
    if (event.path.startsWith('/__nuxt')) {
      // 錯誤頁是伺服器自己發的 /__nuxt_error?url=讀者開的網址，要換的是那個 url：換了才畫成那個網站的錯誤頁
      const { pathname, searchParams } = new URL(event.path, 'http://localhost')
      const url = searchParams.get('url')
      if (!site.prefix || !url || siteOf(url) === site) return
      searchParams.set('url', insidePath(url, site))
      show(`${pathname}?${searchParams}`)
    } else if (siteOf(event.path).prefix && !site.own) { // 安盈收租自己有一頁叫 /rent（當二房東），不能當成多寫了站名
      context.response = { statusCode: 301, headers: { location: publicUrl(event.path, '', mainUrl) } }
    } else if (site.prefix) {
      show(insidePath(event.path, site))
    }
  })
})
