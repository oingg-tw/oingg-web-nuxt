// 總經的子網域（shared/utils/macro-site.ts）在伺服器這一端，只管頁面，/api 與靜態檔兩個網址共用：
//   - 總經的網址：/inflation 當成 /macro/inflation 畫；帶著 /macro 的轉到沒有的那一個
//   - 安盈選股：/macro/… 301 到總經的網址
// 不寫成 server/middleware：h3 每一層都從最初的路徑重算，中途改的路徑到不了畫頁面的那一層
export default defineNitroPlugin((nitroApp) => {
  const { macroUrl } = useRuntimeConfig().public
  if (!macroUrl) return
  nitroApp.hooks.hook('render:before', (context) => {
    const { event } = context
    const onMacroHost = isMacroHost(getRequestHost(event), macroUrl)
    const show = (path: string) => { event._path = event.node.req.url = path }
    if (event.path.startsWith('/__nuxt')) {
      // 錯誤頁是伺服器自己發的 /__nuxt_error?url=讀者開的網址，要換的是那個 url：換了才畫成安盈總經的錯誤頁
      const { pathname, searchParams } = new URL(event.path, 'http://localhost')
      const url = searchParams.get('url')
      if (!onMacroHost || !url || isMacroPath(url)) return
      searchParams.set('url', fromMacroHostPath(url))
      show(`${pathname}?${searchParams}`)
    } else if (isMacroPath(event.path)) {
      context.response = { statusCode: 301, headers: { location: `${macroUrl}${macroHostPath(event.path)}` } }
    } else if (onMacroHost) {
      show(fromMacroHostPath(event.path))
    }
  })
})
