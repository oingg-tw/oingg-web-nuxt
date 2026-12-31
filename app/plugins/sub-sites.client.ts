// 點到別的網站的頁面（shared/utils/sub-sites.ts）：整頁過去，不在這個網址上換頁。
// 安盈選家、安盈收租、安盈轉租是靜態檔（scripts/sites/export.mjs），資料寫在每一頁的 HTML 裡，自己站裡換到另一頁也整頁過去；地圖換一區、換做法是同一頁，不算
export default defineNuxtPlugin(() => {
  const { mainUrl } = useRuntimeConfig().public
  if (!mainUrl) return
  const site = useHostSite()
  useRouter().beforeEach((to, from) => {
    const url = otherSiteUrl(to.fullPath, site, mainUrl) ?? (site.own && from.matched.length && to.matched[0] !== from.matched[0] ? shownPath(to.fullPath, site) : null)
    if (!url) return
    window.location.assign(url)
    return false
  })
})
