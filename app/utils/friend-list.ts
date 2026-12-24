// 「傳給朋友」的文字（2026-12-22，投顧法檢查；使用者：「初衷是茶餘飯後喝茶聊天吃飯閒聊分享用」，取代分享連結）：只有日期、代號與名稱，
// 跟自己打字傳給朋友一樣。不放占比、股數、成本、報酬率；一律照代號排，照占比或報酬率排等於公布配置。
// 最後一行是網站的首頁（2026-12-24，使用者：「分享持股當然要加上我們自己的網址嘍」），不是這份名單的連結：打開看不到誰的持股，也不會跟著更新。
// 同日跟管理站核對過投顧法：寫「整理工具」，名單是會員自己的，不寫「由本站提供」「推薦」；網址不帶推薦碼、會員編號、追蹤參數，後面不接標語，
// 也沒有推薦獎勵；每種身分按出來的都一樣。
// scripts/check-friend-list.mjs 直接讀這個檔案，所以不寫 import
export function friendListText(title: string, items: readonly { code: string, name: string }[], date: string, siteUrl: string): string {
  const lines = [...items].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)).map(item => `${item.code} ${item.name}`)
  return [`${title}（${date.replaceAll('-', '/')}）`, ...lines, '', `整理工具：安盈選股 ${siteUrl}`].join('\n')
}
