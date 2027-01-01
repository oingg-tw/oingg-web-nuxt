import type { PublicPayPage } from '#shared/types/public-pay'

// GET /api/hub/public-pay?type=teacher — 公務員、警察、老師、軍人的月薪；沒有這一種是 404
export default defineEventHandler(async (event): Promise<PublicPayPage> => {
  const page = publicPayPageOf(await getPublicPay(), String(getQuery(event).type ?? ''))
  if (!page) throw createError({ statusCode: 404, statusMessage: '找不到這一種人' })
  return page
})
