// 地圖要讀的資料檔有 400 多 MB，不在 repo 裡，測試站沒有：在那裡打開地圖，就到正式的安盈選家、安盈收租去看
export default defineNuxtRouteMiddleware((to) => {
  if (!import.meta.dev && !useRuntimeConfig().public.mainUrl) return navigateTo(publicUrl(to.fullPath, '', 'https://stock.oingg.com'), { external: true })
})
