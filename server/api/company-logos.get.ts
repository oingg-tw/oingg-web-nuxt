import { getCompanyLogoTiles } from '~~/server/utils/company-logo'

// GET /api/company-logos：全部公司的小 logo（結果表用）。瀏覽器留一小時，跟 manifest 的快取一樣久。讀不到回 502，表格照樣畫、名稱旁留白
export default defineEventHandler(async (event) => {
  const tiles = await getCompanyLogoTiles().catch((error) => {
    logPartialFailure(error)
    throw createError({ statusCode: 502, statusMessage: 'Bad Gateway' })
  })
  setResponseHeader(event, 'cache-control', 'public, max-age=3600')
  return tiles
})
