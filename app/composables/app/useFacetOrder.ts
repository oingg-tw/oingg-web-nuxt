// 個別頁側欄的面向順序（拖曳排序）：ETF 個別頁（2026-10-18，使用者：「這邊的 sidebar 要跟個股瀏覽那邊的 sidebar 一樣可以拖曳排序」）
// 與類股個別頁（2026-10-21）共用。側欄（拖曳）與速覽首頁的卡片照同一份順序；「指標速覽」本身固定在最上面，不傳進來、不參與排序。
// 存在這個瀏覽器的 cookie，不進帳號（個股的自選指標有 /users/me/pinned-metrics，這兩區還沒有對應的端點）。cookie 而不是 localStorage
// （2026-12-06，對照使用者給的側欄設計文件盤點出來的）：伺服器讀得到，第一次畫面就是讀者排的順序；原本掛載後才讀 localStorage，
// 排過的人每次打開，側欄與速覽的卡片都會在畫出來之後換一次位置。側欄與頁面兩處各呼叫一次，靠 useState 共用同一份，拖曳時兩邊一起變
// ponytail: 只存在這個瀏覽器；要跨裝置時請業務中台開一支像 pinned-metrics 的端點，再照 useStockPinnedMetricsSync 接
export function useFacetOrder<F extends { key: string }>(storageKey: string, all: readonly F[]) {
  type Key = F['key']
  const defaults: Key[] = all.map(facet => facet.key)
  const saved = useCookie<unknown>(storageKey, { default: () => null, maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
  // 存的順序裡下架的面向濾掉，新加的面向接在最後；不是陣列（沒存過、被改壞）就照預設
  const known = (value: unknown): Key[] => {
    if (!Array.isArray(value)) return [...defaults]
    const kept = value.filter((key): key is Key => defaults.includes(key))
    return [...kept, ...defaults.filter(key => !kept.includes(key))]
  }
  const order = useState<Key[]>(storageKey, () => known(saved.value))

  function move(oldIndex: number, newIndex: number) {
    const next = [...order.value]
    const [moved] = next.splice(oldIndex, 1)
    next.splice(newIndex, 0, moved!)
    order.value = next
    saved.value = next
  }

  const facets = computed(() => order.value.map(key => all.find(facet => facet.key === key)!))
  return { order, facets, move }
}
