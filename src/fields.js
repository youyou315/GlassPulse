// ============================================================
// 字段适配层 —— 只使用已被真实数据 / 官方 API.md 确认的字段名。
// 来源：真实 /api/servers、/api/server、/api/history/all、WS batchUpdate 样本，
//       以及官方 API.md / theme-develop.md。没有任何猜测候选名。
// ============================================================
export const num = (v) =>
  v === null || v === undefined || v === false || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)

const clamp = (p) => Math.max(0, Math.min(100, p))
const ms = (v) => { const n = num(v); return n == null ? 0 : n < 1e12 ? n * 1000 : n }

/* ---- 资源 ---- */
export const cpuPct = (m) => { const v = num(m.cpu); return v == null ? null : clamp(v) }
function usage(m, u, t) {
  const a = num(m[u]), b = num(m[t])
  return a != null && b > 0 ? { pct: clamp((a / b) * 100), used: a, total: b } : { pct: null } // 单位 MB
}
export const ramInfo = (m) => usage(m, 'ram_used', 'ram_total')
export const diskInfo = (m) => usage(m, 'disk_used', 'disk_total')
export const swapInfo = (m) => usage(m, 'swap_used', 'swap_total')
export const ramPct = (m) => ramInfo(m).pct
export const diskPct = (m) => diskInfo(m).pct

export const netUp = (m) => num(m.net_out_speed) // B/s
export const netDown = (m) => num(m.net_in_speed) // B/s

// load_avg 是形如 "0.00 0.01 0.00" 的字符串
export function loadAvg(m) {
  if (typeof m.load_avg !== 'string') return null
  const a = m.load_avg.trim().split(/\s+/).map(num)
  return a.length === 3 && a.some((x) => x != null) ? a : null
}

// 磁盘 IO：只读 disk 对象；缺失（或全 0 时后端不返回）则不渲染
export const diskIo = (m) => (m.disk && typeof m.disk === 'object' ? m.disk : null)

export function gpuList(m) {
  let g = m.gpu_info
  if (typeof g === 'string') { if (!g.trim()) return []; try { g = JSON.parse(g) } catch { return [] } }
  return Array.isArray(g) ? g : []
}

/* ---- 在线判定 ----
   seenAt 是"客户端本地时间"：REST 时 = 现在 - reportAgeMs，WS 到达时 = 现在，
   这样不受客户端与服务端时钟差影响。没有回放数据时才退回 last_updated(服务端时间)。 */
export const lastSeen = (m) => num(m.seenAt) ?? ms(m.last_updated)
// 在线口径：5 分钟内有更新；超过 3 分钟显示橙色"延迟"(橙色阈值是主题自己的展示约定)
export const statusOf = (m, n) => { const l = lastSeen(m); const a = l ? n - l : Infinity; return a >= 300000 ? 'off' : a >= 180000 ? 'warn' : 'on' }
export const bootTime = (m) => ms(m.boot_time) // boot_time 是毫秒字符串

/* ---- 延迟 / 丢包线路 ---- */
export const LINES = ['ct', 'cu', 'cm', 'bd', 'node_1', 'node_2', 'node_3', 'node_4']
// ct/cu/cm/bd 用 custom_*_name；自定义节点用 node_N_name，缺省 Node N
export function lineName(key, get) {
  if (key.startsWith('node_')) return get(key + '_name') || 'Node ' + key.slice(5)
  return get('custom_' + key + '_name') || (key === 'bd' ? 'BGP' : key.toUpperCase())
}
// 三态：false/未返回 = 不显示；null = 超时；0 = 有效数据
export function probe(m, kind, key) {
  const v = m[kind + '_' + key]
  if (v === undefined || v === false || v === 'false') return { state: 'hide' }
  if (v === null) return { state: 'timeout' }
  const n = num(v)
  return n == null ? { state: 'hide' } : { state: 'ok', val: n }
}

/* ---- 流量 ---- */
const UNITS = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4, PB: 1024 ** 5 }
// 官方文档把 traffic_limit 定义为"文本"，示例是 "1TB"，真实数据却是无单位的 "500.0"。
// 无单位数值的单位目前无法从数据确认 → 待用户确认前不计算进度，只展示原值。
export const TRAFFIC_LIMIT_DEFAULT_UNIT = null // 确认后填 'GB' 等
export function parseLimit(s) {
  if (s == null || String(s).trim() === '') return { state: 'none' }
  const raw = String(s).trim()
  const mt = raw.match(/^([\d.]+)\s*([a-zA-Z]*)$/)
  if (!mt || !Number.isFinite(+mt[1])) return { state: 'raw', raw }
  const n = +mt[1]
  if (n <= 0) return { state: 'none' }
  const u = mt[2].toUpperCase().replace(/IB$/, 'B')
  if (u) return UNITS[u] ? { state: 'ok', bytes: n * UNITS[u], raw } : { state: 'raw', raw }
  if (TRAFFIC_LIMIT_DEFAULT_UNIT) return { state: 'ok', bytes: n * UNITS[TRAFFIC_LIMIT_DEFAULT_UNIT], raw }
  return { state: 'nounit', raw }
}
// traffic_calc_type 目前真实数据里只见过 'total'；其他取值的含义文档未写明，不计算
export function monthUsed(m) {
  const rx = num(m.net_rx_monthly), tx = num(m.net_tx_monthly)
  if (m.traffic_calc_type === 'total' && rx != null && tx != null) return rx + tx
  return null
}

/* ---- 历史行 ---- */
export const historyRows = (d) => (Array.isArray(d) ? d : []) // 真实响应是裸数组
export const rowTime = (r) => ms(r.timestamp)

/* ---- 格式化 ---- */
export function fmtSpeed(b) {
  if (b == null) return '--'
  const u = ['B/s', 'KB/s', 'MB/s', 'GB/s']
  let i = 0, v = b
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++ }
  return (v >= 100 || i === 0 ? v.toFixed(0) : v.toFixed(1)) + ' ' + u[i]
}
export function fmtBytes(b) {
  if (b == null) return '--'
  const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let i = 0, v = b
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++ }
  return (v >= 100 || i === 0 ? v.toFixed(0) : v.toFixed(2)) + ' ' + u[i]
}
export const fmtMB = (mb) => (mb == null ? '--' : fmtBytes(mb * 1048576))
export function fmtUptime(sec, d, h, mi) {
  const n = num(sec); if (n == null || n < 0) return ''
  const days = Math.floor(n / 86400), hrs = Math.floor((n % 86400) / 3600), min = Math.floor((n % 3600) / 60)
  return (days ? days + d + ' ' : '') + hrs + h + ' ' + min + mi
}
const p2 = (n) => String(n).padStart(2, '0')
export function fmtTime(t, long) {
  const d = new Date(t)
  const hm = p2(d.getHours()) + ':' + p2(d.getMinutes())
  return long ? p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + hm : hm
}
