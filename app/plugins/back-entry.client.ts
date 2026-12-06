// 從圖層、面板裡換頁（連結，或搜尋框按 Enter 的程式換頁）時，新的頁取代圖層推的那一筆、不疊在它上面（app/utils/back-entry.ts）。
// 疊上去的話，返回一次回到同網址的那一筆，看起來是上一頁，再按一次網址沒變、像是沒反應（2026-12-06 量到：功能選單、搜尋都這樣）
export default defineNuxtPlugin(() => {
  useRouter().beforeEach((to, from) => {
    // 目前這一筆是圖層推的（Vue Router 自己的每一筆都有 state）；自己轉向的那一次（同一個網址）放行
    if (history.state !== null || to.fullPath === from.fullPath || to.redirectedFrom?.fullPath === to.fullPath) return
    releaseBackEntry()
    return { path: to.path, query: to.query, hash: to.hash, replace: true }
  })
})
