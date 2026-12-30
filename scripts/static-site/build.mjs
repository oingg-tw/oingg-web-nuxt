// 靜態網站（company/、estate/）共用的建置：畫面是 Vue 元件，建置時畫成 HTML，伺服器上只有檔案
import vue from '@vitejs/plugin-vue'
import { createServer } from 'vite'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

// load(檔)：讀一個 .vue 或 .js 進來；close()：讀完要關，不然 node 不會結束
export async function components() {
  const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'warn', plugins: [vue({ template: { transformAssetUrls: false } })], server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } })
  return { load: url => vite.ssrLoadModule(url.pathname.replace(/^\/(?=\w:)/, '')), close: () => vite.close() }
}

// interactive：瀏覽器還會接手的，Vue 認位置用的註解要留著；不接手的拿掉
export async function draw(component, props = {}, { interactive = false } = {}) {
  const app = createSSRApp(component, props)
  app.config.warnHandler = (message, _, trace) => { throw new Error(message + trace) } // 少傳、傳錯就停，不要做出缺一塊的頁面
  const html = await renderToString(app)
  return interactive ? html : html.replace(/<!--(?:\[|\]|v-if)?-->/g, '')
}
