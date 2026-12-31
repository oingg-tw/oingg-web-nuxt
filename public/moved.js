// 首頁以前就是地圖（2026-12-30 搬到 /buy；沒有自己的網址時是 /rent/buy）：存過的 /?at=某一區、/?from=哪一種旅客 照樣打得開
if (/[?&](at|from)=/.test(location.search)) location.replace(location.pathname.replace(/\/$/, '') + '/buy' + location.search)
