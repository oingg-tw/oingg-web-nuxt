import data from '~~/shared/data/estate/towns.json'
import places from '~~/shared/data/estate/places.json'

const { towns } = data as unknown as { towns: { c: string; t: string }[] }

// 安盈選家的一區一頁（/home/縣市/鄉鎮）要寫在標題上的：叫什麼、有幾個社區。沒有社區可以看的鄉鎮沒有這一頁
export default defineEventHandler((event) => {
  const { at } = getQuery(event)
  const i = (places as [string, number, number][]).findIndex(([slug]) => slug === at)
  const n = places[i]?.[1] as number | undefined
  if (!n) throw createError({ statusCode: 404, statusMessage: '找不到這一區' })
  return { county: towns[i]!.c, town: towns[i]!.t, communities: n }
})
