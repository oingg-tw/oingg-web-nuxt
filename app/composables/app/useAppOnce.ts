// 整個網站只登記一次、一直活到分頁關掉的事：登入後的同步（觀察清單、方案、自選指標、佈景）與系統深淺色。register 跑在自己的範圍裡，不綁在呼叫它的
// 元件上：Vue 會在元件卸載時停掉它的 watcher，而 app.vue 也會卸載——站內碰到錯誤頁時，前後是兩個 app.vue。2026-12-15 以前各支自己在
// onMounted 裡守一次，碰過一次錯誤頁之後同步就全停了，改自選指標存不進帳號（scripts/check-error-page.mjs）。
// 要用的 ref 都在 register 裡面拿：useCookie 在元件裡拿到的那一個，元件卸載後就不再寫 cookie
export function useAppOnce(key: string, register: () => void) {
  const started = useState(`${key}-started`, () => false)
  onMounted(() => {
    if (started.value) return
    started.value = true
    effectScope(true).run(register)
  })
}
