// 點到別的網站的頁面（shared/utils/sub-sites.ts）：整頁過去，不在這個網址上換頁
export default defineNuxtPlugin(() => {
  const { mainUrl } = useRuntimeConfig().public
  if (!mainUrl) return
  useRouter().beforeEach((to) => {
    const url = otherSiteUrl(to.fullPath, window.location.host, mainUrl)
    if (!url) return
    window.location.assign(url)
    return false
  })
})
