// 深淺色：照裝置的設定；右上角按過就照按的那一種，兩站記同一個，選回跟裝置一樣的就恢復照裝置。cookie 的名字和值跟安盈選股的外觀設定一樣（useAppTheme.ts），那邊上線後選一次就都套用
// 安盈選家、安盈收租、安盈轉租（layouts/estate.vue）放在 <head>，不等網頁讀完就跑，畫面一出來就是對的顏色，不會先閃一下。瀏覽器上面那一條的顏色（theme-color）也在這裡，跟 theme.css 的 --el-bg-color 一樣
{
  const root = document.documentElement, night = matchMedia('(prefers-color-scheme: dark)'), bar = document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color' }))
  const wanted = () => { const [, picked] = document.cookie.match(/(?:^|; )theme-mode=(?:%22)?(LIGHT|DARK)\b/) ?? []; return picked ? picked === 'DARK' : night.matches }
  const paint = (on = wanted()) => {
    bar.content = on ? '#1e1e1e' : '#faf9f6'; if (on === root.classList.contains('dark')) return
    root.classList.toggle('dark', on); dispatchEvent(new Event('look')) // 地圖是畫上去的，要重畫（app/utils/estate/map/map.js）
  }
  paint(); night.addEventListener('change', () => paint()); addEventListener('pageshow', () => paint()) // 上一頁回來的那一頁，可能是換顏色以前的
  addEventListener('click', (e) => {
    if (!e.target.closest?.('.look')) return
    const on = !root.classList.contains('dark')
    document.cookie = `theme-mode=${on === night.matches ? 'SYSTEM' : on ? 'DARK' : 'LIGHT'}; path=/; max-age=31536000; samesite=lax${location.hostname.endsWith('.oingg.com') ? '; domain=oingg.com' : ''}`; paint(on)
  })
}
