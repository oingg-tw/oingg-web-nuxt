// 舊網址轉到現在的站：rent.oingg.com（2026-12-28～31 的安盈收租，大房東、二房東在同一站）、house.oingg.com（12-28 以前只有一個站，放 Airbnb 的頁在 /airbnb 底下）。
// 當二房東的頁到安盈轉租，其他收租的頁到安盈收租，剩下的到安盈選家的同一頁。首頁以前就是地圖，存過的 /?at=某一區 到地圖那一頁。讓瀏覽器記一小時就好，免得哪天又要改
export default {
  fetch(request) {
    const { hostname, pathname, search } = new URL(request.url)
    const [, path] = hostname.startsWith('rent.') ? [0, pathname] : (/^\/airbnb(\/.*|$)/.exec(pathname) ?? [])
    const to =
      path === undefined
        ? `https://home.oingg.com${pathname}`
        : path.startsWith('/rent')
          ? `https://lease.oingg.com${path}`
          : `https://estate.oingg.com${path.length < 2 ? (/[?&](at|from)=/.test(search) ? '/buy' : '/') : path}`
    return new Response(null, { status: 301, headers: { location: to + search, 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' } })
  }
}
