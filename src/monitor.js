// 数据流（严格按官方规则）：
//   首页：/api/config 一次 → /api/servers 一次 → wss ?subscribe=all
//   详情：/api/server?id= → /api/history/all?id=&hours=0.167(切换范围才再请求) → wss ?subscribe=<id>
// 没有 REST 轮询；页面隐藏断开 WS；指数退避重连；渲染节流每秒一次。
import { ref, shallowRef, shallowReactive } from 'vue'
import { historyRows } from './fields'

// API Base：官方约定默认同源(Worker 反代主题时无需配置)；纯静态部署时读取运行时 <meta name="apiBase">，多个地址用英文逗号分隔
const META = typeof document !== 'undefined' ? document.querySelector('meta[name="apiBase"]')?.content || '' : ''
const PARSED = META.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean)
export const BASES = PARSED.length ? PARSED : ['']

const JWT = 'jwt_token'
const TSV = 'turnstile_verified'
const MAX_RETRY = 8
export const HOURS = [0.167, 0.5, 1, 6, 12, 24, 48, 96, 168]

export const config = ref({})
export const sysConf = ref({}) // /api/servers 返回的 sysConfig
export const servers = shallowRef([])
export const stats = ref(null)
export const phase = ref('loading') // loading | ready | error
export const errorMsg = ref('')
export const wsState = ref('idle') // idle | live | reconnecting | paused | timeout | failed
export const now = ref(Date.now())
export const turnstile = ref(null)
export const detail = shallowRef(null)
export const history = ref({ hours: 0.167, rows: [], loading: false, error: '', needLogin: false })

const parseHash = () => {
  const m = location.hash.match(/^#\/server\/([^/?]+)/)
  return m ? { name: 'detail', id: decodeURIComponent(m[1]) } : { name: 'home' }
}
export const route = ref(parseHash())

export const cfgGet = (k) => config.value?.sysConfig?.[k] ?? sysConf.value?.[k] ?? config.value?.[k]
const goAdmin = () => { location.href = '/admin#/admin' }

/* ---------- Turnstile ---------- */
let tsPending = null
function askTurnstile() {
  if (!tsPending) {
    tsPending = new Promise((resolve) => {
      turnstile.value = {
        siteKey: config.value.turnstile_site_key,
        resolve: (tok) => { turnstile.value = null; tsPending = null; resolve(tok) }
      }
    })
  }
  return tsPending
}

/* ---------- REST ---------- */
// 每个后端各自签发 turnstile_verified，所以按 base 分开缓存
const tsKey = (base) => (base ? TSV + ':' + base : TSV)

// 官方流程：用一次性 token 请求 /api/config，从响应体取得 turnstile_verified(有效期约 1 小时)并缓存，之后统一用 X-Turnstile-Verified
async function verifyTurnstile(base) {
  const headers = { Accept: 'application/json', 'X-Turnstile-Token': await askTurnstile() }
  const jwt = localStorage.getItem(JWT)
  if (jwt) headers.Authorization = 'Bearer ' + jwt
  const res = await fetch(base + '/api/config', { headers })
  if (!res.ok) throw new Error(`/api/config → HTTP ${res.status}`)
  const data = await res.json()
  if (!data || !data.turnstile_verified) throw new Error('Turnstile verification failed')
  localStorage.setItem(tsKey(base), String(data.turnstile_verified))
  return String(data.turnstile_verified)
}

async function request(base, path, retry = true, soft401 = false) {
  const headers = { Accept: 'application/json' }
  const jwt = localStorage.getItem(JWT)
  if (jwt) headers.Authorization = 'Bearer ' + jwt
  if (config.value.turnstile_enabled === true) {
    headers['X-Turnstile-Verified'] = localStorage.getItem(tsKey(base)) || (await verifyTurnstile(base))
  }
  const res = await fetch(base + path, { headers })
  if (res.status === 401) {
    localStorage.removeItem(JWT)
    if (!soft401) goAdmin()
    throw new Error('401')
  }
  if (res.status === 403 && retry && config.value.turnstile_enabled === true) {
    localStorage.removeItem(tsKey(base))
    return request(base, path, false, soft401)
  }
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}`)
  const data = await res.json()
  if (data && data.turnstile_verified) localStorage.setItem(tsKey(base), String(data.turnstile_verified))
  return data
}

/* ---------- 首页：/api/servers ---------- */
let byKey = new Map()
let serversLoaded = false
async function loadServers() {
  const items = []
  const st = {}
  for (let i = 0; i < BASES.length; i++) { // 串行：避免多个请求抢同一个一次性 Turnstile token
    const d = await request(BASES[i], '/api/servers')
    if (d.sysConfig) sysConf.value = d.sysConfig
    const age = new Map((d.latestReportUpdates || []).map((r) => [r.serverId, r.reportAgeMs]))
    for (const s of d.servers || []) {
      if (String(s.is_hidden) === '1') continue
      const key = i + ':' + s.id
      const live = Number.isFinite(age.get(s.id)) ? { seenAt: Date.now() - age.get(s.id) } : {}
      let it = byKey.get(key)
      if (it) { it.info = s; it.live = live }
      else it = shallowReactive({ key, base: i, id: s.id, info: s, live })
      items.push(it)
    }
    for (const [k, v] of Object.entries(d.stats || {})) if (typeof v === 'number') st[k] = (st[k] || 0) + v
  }
  byKey = new Map(items.map((i) => [i.key, i]))
  servers.value = items
  stats.value = Object.keys(st).length ? st : null
  serversLoaded = true
}

/* ---------- 详情页：/api/server + /api/history/all ---------- */
let detailBase = 0
async function loadDetailInfo(id) {
  const home = [...byKey.values()].find((x) => String(x.id) === String(id))
  detailBase = home ? home.base : 0
  const d = await request(BASES[detailBase], '/api/server?id=' + encodeURIComponent(id))
  const { latestReportUpdates, sysConfig, ...s } = d // /api/server 返回的是平铺对象
  const rep = (latestReportUpdates || []).find((r) => r.serverId === id)
  const key = detailBase + ':' + id
  let it = byKey.get(key)
  if (!it) { it = shallowReactive({ key, base: detailBase, id, info: {}, live: {} }); byKey.set(key, it) }
  it.info = { ...it.info, ...s }
  it.live = rep && Number.isFinite(rep.reportAgeMs) ? { seenAt: Date.now() - rep.reportAgeMs } : {}
  detail.value = it
}

let histSeq = 0
// 只在进入详情页(默认 10 分钟)和用户主动切换时间范围时调用
export async function loadHistory(h) {
  if (!HOURS.includes(h) || !detail.value) return
  const seq = ++histSeq
  const prev = history.value
  history.value = { ...prev, hours: h, loading: true, error: '', needLogin: false }
  try {
    const d = await request(BASES[detailBase], `/api/history/all?id=${encodeURIComponent(detail.value.id)}&hours=${h}`, true, true)
    if (seq === histSeq) history.value = { hours: h, rows: historyRows(d), loading: false, error: '', needLogin: false }
  } catch (e) {
    if (seq !== histSeq) return
    // 401：官方文档说明未登录查看较长历史会返回 401。这里不整页跳转，只提示并回到上一个可用范围。
    if (e.message === '401') history.value = { ...prev, loading: false, error: '', needLogin: true }
    else history.value = { ...prev, loading: false, error: e.message, needLogin: false }
  }
}

/* ---------- 渲染节流：样本先攒内存，每秒最多合并一次 ---------- */
const pending = new Map()
let flushTimer = 0
function scheduleFlush() {
  if (flushTimer) return
  flushTimer = setTimeout(() => {
    flushTimer = 0
    for (const [key, patch] of pending) {
      const it = byKey.get(key)
      if (it) it.live = { ...it.live, ...patch } // 覆盖式 merge，缺失字段保留旧值
    }
    pending.clear()
    now.value = Date.now()
  }, 1000)
}

function onMessage(i, raw) {
  let msg
  try { msg = JSON.parse(raw) } catch { return }
  if (msg.type !== 'batchUpdate' || !Array.isArray(msg.updates)) return // hello / subscribed 等直接忽略
  for (const u of msg.updates) {
    const key = i + ':' + u.serverId
    if (!byKey.has(key)) continue
    for (const sample of u.samples || []) {
      const data = sample.data || sample.payload || sample.metrics // 真实推送使用 payload
      if (!data) continue
      pending.set(key, { ...(pending.get(key) || {}), ...data, seenAt: Date.now() })
    }
  }
  scheduleFlush()
}

// 仅用于让"在线/离线"随时间变化，不发任何请求
function tick() { now.value = Date.now(); setTimeout(tick, 10000) }

/* ---------- WebSocket ---------- */
const conns = new Map()
let manualClose = false
let sessionTimer = 0

function wsUrl(i, sub) {
  const u = new URL((BASES[i] || location.origin) + '/api/ws')
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'
  u.searchParams.set('subscribe', sub)
  const jwt = localStorage.getItem(JWT)
  if (BASES[i] && new URL(BASES[i]).origin !== location.origin && jwt) u.searchParams.set('token', jwt)
  return u.toString()
}

function connect(i) {
  const c = conns.get(i) || { tries: 0 }
  conns.set(i, c)
  const isDetail = route.value.name === 'detail'
  const sub = isDetail ? route.value.id : 'all' // 详情页必须 subscribe=<id>，不用 all 再过滤
  const ids = isDetail ? null : servers.value.filter((s) => s.base === i).map((s) => s.id) // 首页只订阅本后端的 ID
  if (ids && !ids.length) return
  const ws = new WebSocket(wsUrl(i, sub))
  c.ws = ws
  ws.onopen = () => {
    // 与官方前端抓包一致：首页 scope=all + ids；详情页 scope=<id> + 空 ids
    ws.send(JSON.stringify(ids ? { type: 'subscribe', scope: 'all', ids } : { type: 'subscribe', scope: sub, ids: [] }))
  }
  ws.onmessage = (e) => { c.tries = 0; wsState.value = 'live'; onMessage(i, e.data) }
  ws.onclose = () => { if (!manualClose && c.ws === ws) retry(i) }
}

function retry(i) {
  const c = conns.get(i)
  if (c.tries >= MAX_RETRY) { wsState.value = 'failed'; return }
  wsState.value = 'reconnecting'
  const delay = Math.min(1000 * 2 ** c.tries, 30000) + Math.random() * 500
  c.tries++
  c.timer = setTimeout(() => connect(i), delay)
}

export function connectWs() {
  manualClose = false
  const min = Number(cfgGet('frontend_ws_timeout_minutes')) || 0
  clearTimeout(sessionTimer)
  if (min > 0) sessionTimer = setTimeout(() => { closeAll(); wsState.value = 'timeout' }, min * 60000)
  const targets = route.value.name === 'detail' ? [detailBase] : BASES.map((_, i) => i)
  targets.forEach((i) => { const c = conns.get(i); if (c) c.tries = 0; connect(i) })
}
export const continueWs = connectWs // 超时询问后继续 / 连接失败后手动重试

function closeAll() {
  manualClose = true
  clearTimeout(sessionTimer)
  for (const c of conns.values()) { clearTimeout(c.timer); const w = c.ws; c.ws = null; w && w.close() }
}

/* ---------- 路由 / 可见性 ---------- */
let nav = 0
async function enter() {
  const my = ++nav
  closeAll()
  wsState.value = 'idle'
  errorMsg.value = ''
  try {
    if (route.value.name === 'home') {
      if (!serversLoaded) { phase.value = 'loading'; await loadServers(); if (my !== nav) return }
      phase.value = 'ready'
    } else {
      phase.value = 'loading'
      detail.value = null
      await loadDetailInfo(route.value.id); if (my !== nav) return
      phase.value = 'ready'
      await loadHistory(0.167); if (my !== nav) return
    }
    connectWs()
  } catch (e) {
    if (e.message === '401' || my !== nav) return
    phase.value = 'error'
    errorMsg.value = e.message
  }
}

let hiddenPause = false
async function onVisibility() {
  if (document.hidden) {
    if (wsState.value === 'timeout') return
    hiddenPause = true
    closeAll() // 保留最后一次数据静态展示
    wsState.value = 'paused'
    return
  }
  if (!hiddenPause) return
  hiddenPause = false
  try { // 按当前页面类型补一次 REST，再重连
    if (route.value.name === 'home') await loadServers()
    else await loadDetailInfo(route.value.id)
    errorMsg.value = ''
    connectWs()
  } catch (e) { if (e.message !== '401') errorMsg.value = e.message }
}

export async function init() {
  try {
    config.value = (await request(BASES[0], '/api/config')) || {}
    if (config.value.is_public !== true && !localStorage.getItem(JWT)) return goAdmin()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('hashchange', () => { route.value = parseHash(); enter() })
    tick()
    await enter()
  } catch (e) {
    if (e.message === '401') return
    phase.value = 'error'
    errorMsg.value = e.message
  }
}
