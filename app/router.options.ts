import type { RouterConfig } from '@nuxt/schema'
import { createMemoryHistory, createWebHistory } from 'vue-router'

// 總經的子網域（shared/utils/macro-site.ts）：路由器裡一律是 /macro/…，寫進網址列與連結時才拿掉 /macro，讀網址時加回來；
// 連到另一個網站的頁面畫成完整網址。沒設子網域就用 Nuxt 預設的
export default {
  history: (base) => {
    const { macroUrl } = useRuntimeConfig().public
    if (!macroUrl) return null
    const { host } = useRequestURL()
    const onMacroHost = isMacroHost(host, macroUrl)
    const history = import.meta.client ? createWebHistory(base) : createMemoryHistory(base)
    const shown = (path: string) => (onMacroHost ? macroHostPath(path) : path)
    const inside = (path: string) => (onMacroHost ? fromMacroHostPath(path) : path)
    return {
      base: history.base,
      get location() { return inside(history.location) },
      get state() { return history.state },
      push: (to, data) => history.push(shown(to), data),
      replace: (to, data) => history.replace(shown(to), data),
      go: history.go,
      listen: callback => history.listen((to, from, info) => callback(inside(to), inside(from), info)),
      createHref: path => otherSiteUrl(path, host, macroUrl) ?? history.createHref(shown(path)),
      destroy: history.destroy
    }
  }
} satisfies RouterConfig
