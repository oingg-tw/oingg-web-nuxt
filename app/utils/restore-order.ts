// 刪除後按「復原」放回原位（觀察清單的一檔、一組清單、一個持股帳戶）：插在刪除當下排在它後面、現在還在的第一個前面，都不在就放最後。
// 原本照刪除當下的 index 放回去：兩個提示不照順序復原就放錯（先刪 A 再刪 B，先復原 A 再復原 B，B 跑到原本排在它前面的那一檔前面）。
// 帳號裡的順序沒動（復原的就沒送刪除），重新整理會對，但畫面上的順序要跟帳號一樣（2026-12-10，使用者：「重點是刪掉之後仍保留原始排序」）
export function restoreBefore<T>(list: readonly T[], item: T, followers: readonly T[], same: (a: T, b: T) => boolean): T[] {
  const anchor = followers.map(follower => list.findIndex(each => same(each, follower))).find(index => index >= 0)
  return anchor === undefined ? [...list, item] : [...list.slice(0, anchor), item, ...list.slice(anchor)]
}
