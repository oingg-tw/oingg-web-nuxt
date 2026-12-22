// 資料來源與授權頁（/data-sources）的分組。每一筆是數據中台 GET /data-sources 的一個資料集；license 是 null＝沒有開放授權可以寫，
// 頁面只列名稱、不寫授權字樣（2026-12-23，管理站）。看不懂的授權代碼也當成 null，不替它說話。scripts/check-data-sources.mjs
export interface DataSource {
  provider: string
  attribution: string
  datasetName: string
  datasetUrl: string | null
  license: string | null
}

export interface DataSourceGroup {
  provider: string
  // 開放資料照提供機關的寫法（attribution）分，條款要求顯名
  open: { attribution: string; items: DataSource[] }[]
  others: DataSource[]
}

export function dataSourceGroups(sources: readonly DataSource[]): DataSourceGroup[] {
  const groups = new Map<string, DataSourceGroup>()
  for (const source of sources) {
    const group = groups.get(source.provider) ?? { provider: source.provider, open: [], others: [] }
    groups.set(source.provider, group)
    if (source.license !== 'gov_open_data_v1') {
      group.others.push(source)
      continue
    }
    const open = group.open.find(entry => entry.attribution === source.attribution)
    if (open) open.items.push(source)
    else group.open.push({ attribution: source.attribution, items: [source] })
  }
  return [...groups.values()]
}
