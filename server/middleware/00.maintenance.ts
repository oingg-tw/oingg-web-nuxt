// 停站開關（2026-12-22，個資外洩應變流程要的「一條測過的指令」；流程在管理站 docs/個資外洩應變流程.md）：NUXT_MAINTENANCE 有值時，頁面與 /api 一律回這一頁
// 503，什麼資料都不讀。靜態檔（/_nuxt、/images）是 Cloudflare 直接給的，不經過這裡，裡面沒有任何人的資料。
// 開：echo 1 | pnpm dlx wrangler@4 secret put NUXT_MAINTENANCE --name oingg-web-nuxt-dev
// 關：pnpm dlx wrangler@4 secret delete NUXT_MAINTENANCE --name oingg-web-nuxt-dev
// 用 secret 不用重新建置、幾秒生效，而且停站期間有人推新版也不會自己打開。檔名的 00 讓它排在其他中介層前面。
const PAGE = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>網站暫停服務｜安盈選股</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:light-dark(#f4f1ea,#121212);color:light-dark(#303133,#e5eaf3);font:1rem/1.7 system-ui,'PingFang TC','Microsoft JhengHei',sans-serif}main{max-width:32rem;padding:2rem 1rem}h1{font-size:1.5rem;line-height:1.4;margin:0 0 .75rem}p{margin:0 0 .75rem}a{color:inherit}</style></head>
<body><main><h1>很抱歉，網站暫停服務</h1><p>我們正在處理一個問題，處理好就會恢復，請晚一點再來。</p><p>需要協助請來信 <a href="mailto:ian.chu@oingg.com">ian.chu@oingg.com</a>。</p></main></body></html>`

export default defineEventHandler((event) => {
  if (!useRuntimeConfig(event).maintenance) return
  // 自己關的，不寫 http_error（server/plugins/http-errors.ts），不然每個請求都進管理站的錯誤紀錄
  ;(event.context as { httpErrorLogged?: boolean }).httpErrorLogged = true
  setResponseStatus(event, 503)
  setResponseHeaders(event, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': 3600 })
  return PAGE
})
