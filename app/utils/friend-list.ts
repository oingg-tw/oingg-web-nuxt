// 「傳給朋友」的文字（2026-12-22，投顧法檢查；使用者：「初衷是茶餘飯後喝茶聊天吃飯閒聊分享用」，取代分享連結）：只有日期、代號與名稱，
// 跟自己打字傳給朋友一樣。不放占比、股數、成本、報酬率；一律照代號排，照占比或報酬率排等於公布配置。
// 最後一行是網站的首頁（2026-12-24，使用者：「分享持股當然要加上我們自己的網址嘍」），不是這份名單的連結：打開看不到誰的持股，也不會跟著更新。
// 同日跟管理站核對過投顧法：寫「整理工具」，名單是會員自己的，不寫「由本站提供」「推薦」；網址不帶推薦碼、會員編號、追蹤參數，後面不接標語，
// 也沒有推薦獎勵；每種身分按出來的都一樣。
// scripts/check-friend-list.mjs 直接讀這個檔案，所以不寫 import
const message = (title: string, lines: string[], date: string, siteUrl: string) => [`${title}（${date.replaceAll('-', '/')}）`, ...lines, '', `整理工具：安盈選股 ${siteUrl}`].join('\n')

export function friendListText(title: string, items: readonly { code: string, name: string }[], date: string, siteUrl: string): string {
  const lines = [...items].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)).map(item => `${item.code} ${item.name}`)
  return message(title, lines, date, siteUrl)
}

// 規模與風格九宮格（2026-12-24，使用者：「那把九宮格功能找回」，12-22 前跟著分享連結一起給人看）：同日跟管理站核對過，跟股票名單分開傳
//（持股少的時候一格只有一檔，配上名單就推得出占比），只寫九格的占比，「價值型為主」這類標籤不放，並寫明哪些沒算進去
export function styleBoxText(rows: readonly { label: string, cells: readonly { label: string, text: string }[] }[], date: string, siteUrl: string): string {
  return message('我的持股分布', [...rows.map(row => `${row.label}：${row.cells.map(cell => `${cell.label} ${cell.text}`).join('、')}`), '不含 ETF、特別股和上市不久的股票'], date, siteUrl)
}
