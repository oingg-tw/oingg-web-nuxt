// 本機預覽，三支檢查也用這一個：網址對應與標頭跟 Cloudflare 的靜態檔一樣（/rent 是 rent.html，找不到給 404.html），每次都讀 dist 裡最新的檔。
// 用法：node estate/check/serve.mjs → 安盈收租 http://localhost:3192、安盈選家 http://localhost:3193
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
const at = f => new URL('../dist/' + f, import.meta.url), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain; charset=utf-8', ico: 'image/x-icon', bin: 'text/plain; charset=utf-8', webp: 'image/webp' }
export async function serve(site, port = 0) {
  const server = createServer((q, r) => {
    try {
      const path = q.url.split('?')[0], f = path.includes('..') ? '' : ['', '.html'].map(x => `${site}${path === '/' ? '/index' : path}${x}`).find(x => /\.\w+$/.test(x) && existsSync(at(x))), found = f || `${site}/404.html`
      for (const l of readFileSync(at(`${site}/_headers`), 'utf8').split('\n').filter(l => /^ {2}\S/.test(l)).slice(0, 4)) { const [k, v] = l.trim().split(/:\s*(.*)/s); r.setHeader(k, v) } // 前四個是每個檔都帶的
      r.setHeader('cache-control', 'no-store'); r.setHeader('content-type', TYPE[found.split('.').at(-1)] ?? 'application/octet-stream'); r.statusCode = f ? 200 : 404; r.end(readFileSync(at(found)))
    } catch { r.statusCode = 503; r.end('正在出檔，等一分鐘再重新整理') }
  }); await new Promise((ok, no) => server.once('error', no).listen(port, port ? 'localhost' : '127.0.0.1', ok))
  if (!port) server.unref(); return `http://${port ? 'localhost' : '127.0.0.1'}:${server.address().port}`
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) for (const [site, port] of [['rent', 3192], ['home', 3193]]) console.log(site, await serve(site, port))
