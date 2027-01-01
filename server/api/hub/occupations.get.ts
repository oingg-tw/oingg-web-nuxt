import type { OccupationPageData } from '#shared/types/occupation'

// GET /api/hub/occupations?slug=nurse — 職業頁。沒有 slug 是全部職業；slug 沒有對到是 404
export default defineEventHandler(async (event): Promise<OccupationPageData> => {
  const { slug } = getQuery(event)
  const page = occupationPageOf(await getOccupationSalaries(), typeof slug === 'string' && slug ? slug : null)
  if (!page) throw createError({ statusCode: 404, statusMessage: '找不到這個職業' })
  return page
})
