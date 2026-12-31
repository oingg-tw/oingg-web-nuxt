import { readFile } from 'node:fs/promises'

// 只有本機開發用：地圖讀的檔（scripts/estate/build.mjs 做的，安盈選家 200 MB、安盈收租 235 MB，不進 repo）。上線的時候在各站自己的根目錄，Cloudflare 直接送，不經過這裡
export default defineEventHandler(async (event) => {
  if (!import.meta.dev) return
  const [, file] = /^\/((?:home|rent)\/[\w/-]+\.(?:json|bin|webp))(?:\?|$)/.exec(event.path) ?? []
  if (!file) return
  setResponseHeader(event, 'content-type', { json: 'application/json', webp: 'image/webp' }[file.split('.').pop()!] ?? 'application/octet-stream')
  return readFile(`dist/${file}`).catch(() => {
    throw createError({ statusCode: 404, statusMessage: `no dist/${file}: run node scripts/estate/build.mjs` })
  })
})
