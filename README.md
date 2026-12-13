# GlassPulse

[CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 第三方主题：浅色 Liquid Glass 风格。

## 安装（主题商店）
1. 把本仓库推到 GitHub，在 Actions 里运行 **Build dist branch**（Settings → Actions → General → Workflow permissions 需开启 Read and write）。它会把构建产物（只有 `index.html` + `assets/`）追加提交到 `dist` 分支。
2. 按 [CFSM-Theme-Store](https://github.com/huilang-me/CFSM-Theme-Store) 的说明，把 `docs/store-entry.json` 里的占位符替换成你的仓库信息，作为一条记录追加到商店的 `themes.json` 并提交 PR。
3. 合并后，在面板后台「主题商店」里预览、应用 GlassPulse；随时可以在同一页面切回 Mikus、Emerald、Pulse 等其他主题。主题切换只改变前端页面，不影响服务器数据、API、WebSocket、认证和配置。

商店主题由 Worker 同源反代，**不需要、也不应该**配置后端地址。

## 本地联调 / 纯静态部署（可选）
    cp .env.example .env      # 填写 API_BASE=https://你的-worker 域名（.env 已被 .gitignore 忽略）
    npm ci
    npm run dev               # 或 npm run build:static  → dist-static/（不要提交、不要发布到 dist 分支）
`API_BASE` 会在构建时写入 `<meta name="apiBase">`，并且需要在每个 Worker 的 `CORS_ALLOWED_ORIGINS` 中加入主题的 origin（只填 origin，不带路径和结尾 `/`）。

## 无后端预览（模拟数据）
    npm run dev   →   http://localhost:5173/?preview        首页
                      http://localhost:5173/?preview#/server/demo-0001   详情页
预览在浏览器内拦截 `/api/*` 与 WebSocket，数据全部为虚构；预览代码不会进入正式构建。

## 目录
- 视觉层：`src/style.css`、`src/components/*`
- 展示逻辑：`src/dashboard.js`（筛选、概况、告警阈值、收藏、延迟趋势）
- 数据层：`src/monitor.js`、`src/fields.js`、`src/components/Turnstile.vue`
- 预览：`src/preview.js`

## 隐私与安全说明
- 主题不含任何遥测、统计或第三方请求。唯一的第三方资源是启用 Turnstile 时由 Cloudflare 提供的验证脚本（需要站点 CSP 放行 `challenges.cloudflare.com`）。
- 多后端模式下，已登录的 JWT 会发送给你配置的每一个后端，请只填写你信任的地址；跨域 WebSocket 按官方约定把 JWT 放在 `token=` 查询参数里，请只通过 HTTPS 使用。
- 浏览器本地只保存界面偏好：语言 `gp_lang`、主题色 `gp_theme`、收藏 `gp_favs`（仅服务器内部编号）；另会按官方流程缓存 `turnstile_verified`，并读取（不写入）`jwt_token`。
- 不要发布 `dist-preview/`（带模拟数据）与 `dist-static/`（可能含你的后端地址）。
