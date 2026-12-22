// 「傳給朋友」的文字（2026-12-22，投顧法檢查；使用者：「初衷是茶餘飯後喝茶聊天吃飯閒聊分享用」，取代分享連結）：只有日期、代號與名稱，
// 跟自己打字傳給朋友一樣。不放占比、股數、成本、報酬率，也不放網址；一律照代號排，照占比或報酬率排等於公布配置。
// scripts/check-friend-list.mjs 直接讀這個檔案，所以不寫 import
export function friendListText(title: string, items: readonly { code: string, name: string }[], date: string): string {
  const lines = [...items].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)).map(item => `${item.code} ${item.name}`)
  return [`${title}（${date.replaceAll('-', '/')}）`, ...lines].join('\n')
}
