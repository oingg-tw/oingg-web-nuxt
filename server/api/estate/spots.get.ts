import data from '~~/shared/data/estate/towns.json'
import places from '~~/shared/data/estate/places.json'

const { towns } = data as unknown as { towns: { c: string; t: string }[] }

// 兩張試算的「換一間」選哪裡：[縣市, [[鄉鎮, 網址]…]]，照地圖的順序
export default defineEventHandler(() => {
  const by = new Map<string, [name: string, slug: string][]>()
  towns.forEach(({ c, t }, i) => {
    if (!by.has(c)) by.set(c, [])
    by.get(c)!.push([t, places[i]![0] as string])
  })
  return [...by]
})
