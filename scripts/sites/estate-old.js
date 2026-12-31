// 2026-12-28 以前只有一個站，在 estate.oingg.com、house.oingg.com：放 Airbnb 的頁轉到安盈收租，其他的轉到安盈選家的同一頁。讓瀏覽器記一小時就好，免得哪天又要改
export default {
  fetch(request) {
    const { pathname, search } = new URL(request.url)
    const rent = pathname.match(/^\/airbnb(\/.*|$)/)
    const to = rent ? `https://rent.oingg.com${rent[1] || '/'}` : `https://home.oingg.com${pathname}`
    return new Response(null, { status: 301, headers: { location: to + search, 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' } })
  }
}
