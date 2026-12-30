// 安盈選貸的每一頁，照側欄的順序；網站地圖與首頁最下面的連結也讀這一份
export const LOAN_NAV_ITEMS = [
  { label: '我的貸款', to: '/loan', description: '每一筆填進來，看一個月付多少利息、要還多少' },
  { label: '評估房貸利率', to: '/loan/rate-check', description: '填房子和自己的條件，看同一組的人平均借到幾 %' },
  { label: '先還哪一筆', to: '/loan/payoff-order', description: '每個月多還的錢放在哪一筆，利息付得最少' },
  { label: '兩個方案比一比', to: '/loan/compare', description: '利率、優惠期和手續費合在一起算，看哪個總共付得少' },
  { label: '提前還款違約金', to: '/loan/prepayment-penalty', description: '每家銀行的房貸、信貸、車貸，提前還要付多少' }
]
