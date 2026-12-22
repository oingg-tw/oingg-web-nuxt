// 勾選清單的第二層（類股的金融保險業分五類，2026-12-23，使用者在公開觀測站選五類、「銀行、票券」這個名稱）。選項是一份平的清單，
// 下一層的帶 parent（上一層的值）。勾上一層＝整組，只存上一層的值；下一層全勾也收成上一層，所以舊的條件與網址（17）照舊。
// scripts/check-option-groups.mjs 直接 import 這個檔案，所以不寫 import
type Value = string | number
interface GroupedOption { value: Value, parent?: Value }

const childrenOf = (options: readonly GroupedOption[], parent: Value): Value[] => options.filter(option => option.parent === parent).map(option => option.value)

// 存的值 → 畫面上打勾的：勾了上一層，下一層也都是勾的
export const expandOptionValues = (options: readonly GroupedOption[], values: readonly Value[]): Value[] =>
  [...new Set(values.flatMap(value => [value, ...childrenOf(options, value)]))]

// 畫面上按完之後的 → 要存的。before 是按之前畫面上打勾的（expandOptionValues 的結果）
export function collapseOptionValues(options: readonly GroupedOption[], next: readonly Value[], before: readonly Value[]): Value[] {
  let result = [...next]
  for (const parent of new Set(options.flatMap(option => (option.parent === undefined ? [] : [option.parent])))) {
    const children = childrenOf(options, parent)
    const whole = next.includes(parent) && !before.includes(parent)
    const cleared = !next.includes(parent) && before.includes(parent)
    const all = children.every(child => next.includes(child))
    result = result.filter(value => value !== parent && (!children.includes(value) || !(whole || cleared || all)))
    if (whole || (all && !cleared)) result.push(parent)
  }
  return result
}
