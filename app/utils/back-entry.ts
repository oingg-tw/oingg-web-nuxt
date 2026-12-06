// 手機上的返回鍵或返回手勢先收起打開的圖層、面板，不離開這一頁：功能選單與搜尋（2026-09-23，原本在 useSlideLayer）、「其他頁面」面板
// （2026-12-06，對照使用者給的側欄設計文件：「返回鍵關掉面板」）。打開時推一筆同網址的 history entry，返回退掉它就收起。
// 不用路由或查詢字串：/menu、/search 會是空洞的頁，這個站也不把畫面狀態放進網址（check-hub-pages 的 no query links）。
// 全站同時只有一筆：兩個圖層互斥，面板的遮罩蓋住頁首。狀態放模組層級：useSlideLayer 每個呼叫各有一份閉包，原本開的那份推、關的那份
// （× 在版面、連結在選單、換頁 watcher 在頁首）不知道有推，那一筆就一直留著：關掉後第一次返回、從圖層換頁後第二次返回，都按了沒反應
// （2026-12-06 量到）。只在瀏覽器裡改，伺服器上永遠是 null
let onBack: (() => void) | null = null

function popped() {
  const close = onBack
  onBack = null
  close?.()
}

export function pushBackEntry(close: () => void) {
  if (!onBack) {
    history.pushState(null, '', location.href)
    window.addEventListener('popstate', popped, { once: true })
  }
  onBack = close
}

// 交出那一筆但不退：換頁時由 plugins/back-entry.client.ts 的 beforeEach 把新的頁換成 replace，取代它
export function releaseBackEntry() {
  onBack = null
  window.removeEventListener('popstate', popped)
}

// 自己收起（×、遮罩、Esc）：退掉那一筆，下一次返回照常離開這一頁
export function consumeBackEntry() {
  if (!onBack) return
  releaseBackEntry()
  history.back()
}

// 圖層、面板裡點了往別頁的站內連結：在捕獲階段先交出那一筆。功能選單的連結自己還會呼叫 close，那時已經交出去，不會把它退掉
// （退掉再換頁，兩件事在瀏覽器裡誰先誰後說不準）。同一頁的連結不換頁，照常由 close 退掉
export function releaseBackEntryOnLink(event: MouseEvent) {
  if (!onBack || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element | null)?.closest('a[href]') as HTMLAnchorElement | null
  if (!link || link.target === '_blank' || link.origin !== location.origin) return
  if (link.pathname + link.search + link.hash === location.pathname + location.search + location.hash) return
  releaseBackEntry()
}
