// 點到另一個網站的頁面（shared/utils/macro-site.ts）：整頁過去，不在這個網址上換頁
export default defineNuxtPlugin(() => {
  const { macroUrl } = useRuntimeConfig().public
  if (!macroUrl) return
  useRouter().beforeEach((to) => {
    const url = otherSiteUrl(to.fullPath, window.location.host, macroUrl)
    if (!url) return
    window.location.assign(url)
    return false
  })
})
