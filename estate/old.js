// 安盈選房原本的網址 estate.oingg.com：同一頁轉到 house.oingg.com。讓瀏覽器記一小時就好，免得哪天又要改
export default { fetch(request) { const u = new URL(request.url); return new Response(null, { status: 301, headers: { location: `https://house.oingg.com${u.pathname}${u.search}`, 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' } }) } }
