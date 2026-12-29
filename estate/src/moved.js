// 首頁以前就是地圖（2026-12-30 搬到 /buy）：存過的 /?at=某一區、/?from=哪一種旅客 照樣打得開
if (/[?&](at|from)=/.test(location.search)) location.replace('/buy' + location.search)
