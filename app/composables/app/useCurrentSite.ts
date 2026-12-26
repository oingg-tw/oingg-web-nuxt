// 這一頁屬於哪一個網站（shared/utils/macro-site.ts）：頁首、頁尾的標誌與站名讀這裡。標題與標準網址在 useHubPageSeo
export function useCurrentSite() {
  const route = useRoute()
  return computed(() => siteOf(route.path))
}
