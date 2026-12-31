import type { Leases } from '~/utils/estate/letting'
import { nearby } from '~/utils/estate/letting'
import type { Kind, Site } from '~/utils/estate/types'
import { ROOMS, TYPES } from '~/utils/estate/ways'

// 兩張試算（/estate/compare、/lease/payback）算的是哪一間：縣市鄉鎮、哪一種房子、幾房、分租成什麼，記在網址上。
// 從地圖點過來的還帶著位置（x、z，地圖的座標），附近就是那裡的 500 公尺；自己選的只知道哪一區。填過的數字換一間也留著
const COUNTS = [1, 2, 3, 4]
export function useNearby(site: Site) {
  const place = reactive({ at: 'new-taipei/yonghe', k: 'p' as Kind, n: 3, as: 'r' as 'r' | 'g', x: '', z: '' })
  const leases = shallowRef<Leases | null>(null)
  const state = ref<'wait' | 'ready' | 'lost'>('wait')
  const typed = reactive<Record<string, string>>({})
  const { mainUrl } = useRuntimeConfig().public

  async function load(at: string) {
    leases.value = null
    state.value = 'wait'
    try {
      const got = await $fetch<Leases>(`${mainUrl ? '' : `/${site}`}/rents/${at.replace('/', '-')}.json`)
      if (place.at !== at) return
      leases.value = got
      state.value = 'ready'
    } catch {
      if (place.at === at) state.value = 'lost'
    }
  }
  // 伺服器先畫預設的那一間，瀏覽器接手了再照網址換
  onMounted(() => {
    const q = new URLSearchParams(location.search)
    const pick = <T>(name: string, ok: (v: string) => T | false | undefined, was: T) => (q.get(name) && ok(q.get(name)!)) || was
    const number = (v: string) => /^-?\d+(\.\d+)?$/.test(v) && v
    place.at = pick('at', (v) => /^[a-z-]+\/[a-z-]+$/.test(v) && v, place.at)
    place.k = pick('k', (v) => v in TYPES && (v as Kind), place.k)
    place.n = pick('n', (v) => COUNTS.find((c) => String(c) === v), place.n)
    place.as = pick('as', (v) => v in ROOMS && (v as 'r' | 'g'), place.as)
    if (q.get('x') && q.get('z')) Object.assign(place, { x: pick('x', number, ''), z: pick('z', number, '') })
    load(place.at)
    watch(
      () => place.at,
      (at) => {
        place.x = place.z = ''
        load(at)
      },
      { flush: 'sync' }
    )
    watch(place, ({ at, k, n, as, x, z }) => {
      const to = new URLSearchParams({ at, k, n: String(n), ...(site === 'lease' && { as }), ...(x && z && { x, z }) })
      history.replaceState(history.state, '', `${location.pathname}?${to}`)
    })
  })

  const at = () => (place.x && place.z ? ([+place.x, +place.z] as [number, number]) : undefined)
  // 整層：同一種房子、同樣幾房（4 是 4 房以上）；分租的一間不分哪一種房子
  const whole = computed(() => leases.value && nearby(leases.value, (k, what, beds) => what === 0 && k === place.k && (place.n === 4 ? beds >= 4 : beds === place.n), at()))
  const room = computed(() => leases.value && nearby(leases.value, (_, what) => what === (place.as === 'r' ? 3 : 2), at()))
  return { place, typed, whole, room, state }
}
