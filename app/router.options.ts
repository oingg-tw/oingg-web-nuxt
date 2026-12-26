import type { RouterConfig } from '@nuxt/schema'
import { createMemoryHistory, createWebHistory } from 'vue-router'

// 子網域的網站（shared/utils/sub-sites.ts）：路由器裡一律是 /macro/…，寫進網址列與連結時才拿掉 /macro，讀網址時加回來；
// 連到別的網站的頁面畫成完整網址。沒有分開就用 Nuxt 預設的
export default {
  history: (base) => {
    const { mainUrl } = useRuntimeConfig().public
    if (!mainUrl) return null
    const { host } = useRequestURL()
    const site = siteOfHost(host, mainUrl)
    const history = import.meta.client ? createWebHistory(base) : createMemoryHistory(base)
    return {
      base: history.base,
      get location() { return insidePath(history.location, site) },
      get state() { return history.state },
      push: (to, data) => history.push(shownPath(to, site), data),
      replace: (to, data) => history.replace(shownPath(to, site), data),
      go: history.go,
      listen: callback => history.listen((to, from, info) => callback(insidePath(to, site), insidePath(from, site), info)),
      createHref: path => otherSiteUrl(path, host, mainUrl) ?? history.createHref(shownPath(path, site)),
      destroy: history.destroy
    }
  }
} satisfies RouterConfig
