// 這一頁屬於哪一個網站（shared/utils/sub-sites.ts）：頁首、頁尾的標誌與站名讀這裡。標題與標準網址在 useHubPageSeo
export function useCurrentSite() {
  const route = useRoute()
  return computed(() => siteOf(route.path))
}

// 網址列上的這個網址是哪一個網站的。伺服器看網址決定，瀏覽器照伺服器說的，不自己再看一次：靜態檔（安盈選家、安盈收租、安盈轉租、公司官網）放在哪個網址打開都對
export function useHostSite(): Site {
  const { mainUrl } = useRuntimeConfig().public
  const prefix = useState('host-site', () => siteOfHost(useRequestURL().host, mainUrl).prefix)
  return siteOf(prefix.value || '/')
}
