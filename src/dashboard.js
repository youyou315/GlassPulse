// ============================================================
// 首页展示逻辑（筛选 / 概况 / 告警规则 / 收藏 / 延迟趋势）。
// 只读取 monitor.js / fields.js 已有的数据，不发任何请求，不修改数据层。
// ============================================================
import { computed, ref } from 'vue'
import { servers, now, cfgGet } from './monitor'
import { num, statusOf, lastSeen, cpuPct, ramInfo, diskInfo, netUp, netDown } from './fields'
import { t } from './i18n'

/* ---------- 资源告警规则 ---------- */
export const WARN = 80 // 进度条 ≥80% 橙色
export const CRIT = 90 // 进度条 ≥90% 红色
export const HIGH = 85 // CPU / 内存 / 磁盘任一项 ≥85% → 高负载筛选
// 告警等级与界面显示的整数百分比保持一致：显示 90% 就是红色，不会出现"显示 90% 却是橙色"
const R = (p) => (p == null ? null : Math.round(p))
export const levelOf = (p) => { const v = R(p); return v == null ? 'ok' : v >= CRIT ? 'crit' : v >= WARN ? 'warn' : 'ok' }

// 在线口径：5 分钟内有更新(与文档一致)；离线服务器的指标是过期值，不参与告警
export function derive(m, n) {
  const st = statusOf(m, n)
  const cpu = cpuPct(m), ram = ramInfo(m), disk = diskInfo(m)
  const alive = st !== 'off'
  // 概念区分：CPU/内存 = 负载；磁盘 = 容量。两者都计入"高负载"筛选，但提示文字不同
  const loadHigh = alive && ((R(cpu) ?? 0) >= HIGH || (R(ram.pct) ?? 0) >= HIGH)
  const diskHigh = alive && (R(disk.pct) ?? 0) >= HIGH
  return { st, cpu, ram, disk, loadHigh, diskHigh, high: loadHigh || diskHigh, seen: lastSeen(m) }
}

export function agoText(ms) {
  if (!Number.isFinite(ms) || ms < 0) return ''
  const m = Math.floor(ms / 60000)
  if (m < 60) return t('ago_m').replace('{n}', Math.max(1, m))
  const h = Math.floor(m / 60)
  return h < 48 ? t('ago_h').replace('{n}', h) : t('ago_d').replace('{n}', Math.floor(h / 24))
}

export function badgesOf(d, n) {
  if (d.st === 'off') {
    const a = d.seen ? agoText(n - d.seen) : ''
    return [{ k: 'off', lv: 'crit', text: t('b_off') + (a ? ' · ' + a : '') }]
  }
  const out = []
  if (d.st === 'warn') out.push({ k: 'delay', lv: 'warn', text: t('b_delay') })
  if (d.loadHigh) out.push({ k: 'high', lv: levelOf(d.cpu) === 'crit' || levelOf(d.ram.pct) === 'crit' ? 'crit' : 'warn', text: t('b_high') })
  if (d.diskHigh) out.push({ k: 'disk', lv: levelOf(d.disk.pct) === 'crit' ? 'crit' : 'warn', text: t('b_disk') })
  return out
}

/* ---------- 收藏：仅存浏览器本地 ---------- */
const FAV = 'gp_favs'
function loadFavs() {
  try { const a = JSON.parse(localStorage.getItem(FAV) || '[]'); return Array.isArray(a) ? a : [] } catch { return [] }
}
export const favs = ref(loadFavs())
export const isFav = (key) => favs.value.includes(key)
export function toggleFav(key) {
  favs.value = isFav(key) ? favs.value.filter((k) => k !== key) : [...favs.value, key]
  try { localStorage.setItem(FAV, JSON.stringify(favs.value)) } catch { /* 存储不可用时仅本次有效 */ }
}

/* ---------- 统一口径：顶部统计、概况、筛选按钮都来自同一份 rows ---------- */
const rows = computed(() => servers.value.map((item) => {
  const m = { ...item.info, ...item.live }
  return { item, m, ...derive(m, now.value) }
}))

export const counts = computed(() => {
  const r = rows.value
  const off = r.filter((x) => x.st === 'off').length
  return { all: r.length, online: r.length - off, offline: off, high: r.filter((x) => x.high).length, fav: r.filter((x) => isFav(x.item.key)).length }
})

export const filter = ref('all')
const PRED = {
  all: () => true,
  online: (x) => x.st !== 'off',
  offline: (x) => x.st === 'off',
  high: (x) => x.high,
  fav: (x) => isFav(x.item.key)
}
// 返回的是同一批 item 对象：卡片 props 不变就不会重渲染
export const visible = computed(() => rows.value.filter(PRED[filter.value] || PRED.all).map((x) => x.item))

export const overview = computed(() => {
  const all = rows.value
  const on = all.filter((x) => x.st !== 'off') // 实时类指标只统计在线服务器
  const sum = (list, f) => list.reduce((a, x) => a + (f(x) ?? 0), 0)
  const has = (list, f) => list.some((x) => f(x) != null)
  const cpus = on.map((x) => x.cpu).filter((v) => v != null)
  const ramT = sum(on, (x) => x.ram.total), diskT = sum(on, (x) => x.disk.total)
  return {
    cpu: cpus.length ? cpus.reduce((a, b) => a + b, 0) / cpus.length : null, // CPU：平均
    ram: ramT > 0 ? (sum(on, (x) => x.ram.used) / ramT) * 100 : null, // 内存/磁盘：按容量汇总
    disk: diskT > 0 ? (sum(on, (x) => x.disk.used) / diskT) * 100 : null,
    up: has(on, (x) => netUp(x.m)) ? sum(on, (x) => netUp(x.m)) : null,
    down: has(on, (x) => netDown(x.m)) ? sum(on, (x) => netDown(x.m)) : null,
    // 累计流量与 stats.globalNetRx/Tx 同口径(已核对=各服务器 net_rx/net_tx 之和)，含离线服务器
    cumRx: has(all, (x) => num(x.m.net_rx)) ? sum(all, (x) => num(x.m.net_rx)) : null,
    cumTx: has(all, (x) => num(x.m.net_tx)) ? sum(all, (x) => num(x.m.net_tx)) : null,
    monRx: has(all, (x) => num(x.m.net_rx_monthly)) ? sum(all, (x) => num(x.m.net_rx_monthly)) : null,
    monTx: has(all, (x) => num(x.m.net_tx_monthly)) ? sum(all, (x) => num(x.m.net_tx_monthly)) : null
  }
})

// 地区分布：来自各服务器的 region 国家代码(与 regionStats 同源)
export const regions = computed(() => {
  const map = new Map()
  for (const x of rows.value) {
    const c = String(x.m.region || '').toUpperCase()
    if (/^[A-Z]{2}$/.test(c)) map.set(c, (map.get(c) || 0) + 1)
  }
  return [...map].map(([code, n]) => ({ code, n })).sort((a, b) => b.n - a.n || a.code.localeCompare(b.code))
})

/* ---------- 延迟趋势：只用 /api/servers 里的 servers[].ping 窗口，不额外请求 ---------- */
export const trendHours = computed(() => num(cfgGet('latency_window')?.hours))
export function trendOf(item) {
  const arr = item.info.ping
  if (!Array.isArray(arr) || arr.length < 2) return null
  const series = ['ct', 'cu', 'cm']
    .map((k) => ({ k, color: `var(--${k})`, values: arr.map((p) => { const v = p ? p[k] : undefined; return v === null || v === undefined || v === false ? null : num(v) }) }))
    .filter((s) => s.values.filter((v) => v != null).length >= 2)
  return series.length ? series : null
}

/* ---------- 桌面端判断(趋势小图默认只在桌面端显示) ---------- */
const mq = typeof matchMedia === 'function' ? matchMedia('(min-width: 900px)') : null
export const isDesktop = ref(mq ? mq.matches : true)
if (mq) mq.addEventListener('change', (e) => { isDesktop.value = e.matches })
