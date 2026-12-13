import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

// 仅开发/预览用：本地没有后端的 /flags/*.svg，这里生成简易占位旗帜。不会进入正式构建。
const previewFlags = {
  name: 'preview-flags',
  configureServer(server) {
    server.middlewares.use('/flags', (req, res) => {
      const code = (req.url || '').replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() || '??'
      const h = (code.charCodeAt(0) * 37 + code.charCodeAt(1) * 11) % 360
      res.setHeader('Content-Type', 'image/svg+xml')
      res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 15"><rect width="22" height="15" fill="hsl(${h} 55% 72%)"/><rect y="5" width="22" height="5" fill="hsl(${h} 50% 92%)"/></svg>`)
    })
  }
}

// 官方运行时配置：设置了 API_BASE 时才写入 <meta name="apiBase">(纯静态部署 / 本地联调用)。
// 提交给主题商店的构建不要设置 API_BASE：商店主题由 Worker 同源反代，默认就是同源地址。
const apiBaseMeta = (apiBase) => ({
  name: 'cfsm-api-base-meta',
  transformIndexHtml: () => (apiBase ? [{ tag: 'meta', attrs: { name: 'apiBase', content: apiBase }, injectTo: 'head-prepend' }] : [])
})

// 产物只有 index.html + assets/，全部相对路径
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    base: './',
    plugins: [vue(), previewFlags, apiBaseMeta((env.API_BASE || '').trim())],
    build: { outDir: 'dist', assetsDir: 'assets' }
  }
})
