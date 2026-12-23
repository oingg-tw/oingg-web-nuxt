// 結果表名稱旁的公司 logo（2026-12-23，使用者：「篩選結果可以在個股名稱旁邊上公司logo嗎」，設計待選頁 #result-logo 選甲）。
// 全部公司的對照表一次拿回來、只在瀏覽器讀：logo 是裝飾，不擋表格也不佔伺服器畫的時間；讀不到就留白，不跳提示。

// 畫哪一家公司的：普通股是自己，特別股是發行公司（2881A → 2881）；ETF、REIT（0 開頭）沒有
export const companyLogoSymbol = (code: string): string | null => /^[1-9]\d{3}/.exec(code)?.[0] ?? null

export function useCompanyLogos() {
  const { data } = useLazyFetch('/api/company-logos', { key: 'company-logos', server: false, dedupe: 'defer', default: () => null })
  const dark = computed(() => new Set(data.value?.dark))
  return (code: string): { src: string; dark: boolean } | null => {
    const symbol = companyLogoSymbol(code)
    const file = symbol ? data.value?.files[symbol] : undefined
    return file ? { src: data.value!.base + file, dark: dark.value.has(symbol!) } : null
  }
}
