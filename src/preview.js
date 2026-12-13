// ============================================================
// 仅用于视觉预览：在页面里拦截 /api/* 请求和 WebSocket，返回虚构数据。
// - 只在 `npm run dev` 或 `vite build --mode preview` 时被打包，正式构建不包含本文件。
// - 数据层(monitor.js / fields.js)原样运行，只是它请求到的是下面这些模拟响应。
// - 全部是虚构数据：不含真实服务器、IP、ID 或任何凭证。
// ============================================================
let seed = 11
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
const walk = (v, step, lo, hi) => Math.max(lo, Math.min(hi, v + (rnd() - 0.5) * step))
const T0 = Date.now()

// age = 距离上次上报多少毫秒(<180s 在线，<300s 延迟，否则离线)
const SPECS = [
  { id: 'demo-0001', name: 'Demo Tokyo 01', region: 'JP', cpu: 22, ram: [4096, 1900], disk: [81920, 31000], lines: { ct: 74, cu: 68, cm: 81, bd: 59 }, io: true, gpu: true, age: 900 },
  { id: 'demo-0002', name: 'Demo Los Angeles 02', region: 'US', cpu: 37, ram: [2048, 1250], disk: [40960, 22500], lines: { ct: 156, cu: 149, cm: 168, node_1: 92 }, io: true, age: 1100 },
  { id: 'demo-0003', name: 'Demo Frankfurt 03', region: 'DE', cpu: 9, ram: [1024, 380], disk: [20480, 6100], lines: { ct: null, cu: 214, cm: 233 }, io: true, age: 700 },
  { id: 'demo-0004', name: 'Demo Singapore 04', region: 'SG', cpu: 83, ram: [2048, 1860], disk: [40960, 36800], lines: { ct: 71, cu: 66, cm: 78 }, io: true, age: 1300 },
  { id: 'demo-0005', name: 'Demo Hong Kong 05', region: 'HK', cpu: 14, ram: [8192, 2300], disk: [102400, 18400], lines: { ct: 28, cu: 31, cm: 25, bd: 22, node_1: 19, node_2: 44 }, io: true, age: 600 },
  { id: 'demo-0006', name: 'Demo London 06', region: 'GB', cpu: 31, ram: [2048, 900], disk: [40960, 14200], lines: { ct: 188, cu: 181, cm: 197 }, io: true, age: 200000 },
  { id: 'demo-0007', name: 'Demo Toronto 07', region: 'CA', cpu: 0, ram: [1024, 120], disk: [20480, 3300], lines: { ct: 201, cu: 195, cm: 210 }, io: true, age: 900000 },
  { id: 'demo-0008', name: 'Demo Sydney 08', region: 'AU', cpu: 5, ram: [1024, 310], disk: [20480, 4100], lines: {}, io: false, age: 800 }
]
const LINE_KEYS = ['ct', 'cu', 'cm', 'bd', 'node_1', 'node_2', 'node_3', 'node_4']

const SYS = {
  show_price: true, show_expire: true, show_tf: true, show_three_net_details: true,
  custom_ct_name: '电信', custom_cu_name: '联通', custom_cm_name: '移动', custom_bd_name: 'BGP',
  node_1_name: 'IX-Tokyo', node_2_name: 'Node 2', node_3_name: 'Node 3', node_4_name: 'Node 4',
  display_mode: 'ring', latency_window: { points: 20, hours: 2 }
}

const state = new Map()
function build(s, i) {
  const o = {
    id: s.id, name: s.name, server_group: 'Preview', tags: '', price: '', billing_cycle: 'month', auto_renewal: '0', currency: '$',
    expire_date: '2027-06-01', traffic_limit: '1000.0', traffic_calc_type: 'total', interface: '', reset_day: 1,
    report_interval: 60, wss_report_interval: 2, is_hidden: '0', sort_order: i, region: s.region,
    ip_v4: '1', ip_v6: i % 2 ? '1' : '0', timestamp: T0,
    cpu: s.cpu, load_avg: `${(s.cpu / 40).toFixed(2)} ${(s.cpu / 45).toFixed(2)} ${(s.cpu / 50).toFixed(2)}`,
    net_in_speed: 40000 + rnd() * 900000, net_out_speed: 30000 + rnd() * 600000,
    net_rx: 8e10 + rnd() * 3e11, net_tx: 6e10 + rnd() * 2e11,
    net_rx_monthly: 1e10 + rnd() * 9e10, net_tx_monthly: 8e9 + rnd() * 6e10,
    processes: 80 + Math.floor(rnd() * 90), tcp_conn: 20 + Math.floor(rnd() * 200), udp_conn: 2 + Math.floor(rnd() * 8),
    ram_total: s.ram[0], ram_used: s.ram[1], swap_total: 1023, swap_used: Math.floor(rnd() * 200),
    disk_total: s.disk[0], disk_used: s.disk[1],
    cpu_cores: 1 + Math.floor(rnd() * 7), cpu_info: 'Preview Virtual CPU @ 2.40GHz',
    gpu_info: s.gpu ? JSON.stringify([{ id: '0', name: 'Preview GPU 8GB', info: 23.5 }]) : '',
    arch: 'amd64', os: 'Ubuntu 24.04 LTS', kernel_version: '6.8.0-preview', agent_version: 'v1.1.4',
    boot_time: String(T0 - (3 + i * 9) * 86400000), last_updated: T0 - s.age
  }
  for (const k of LINE_KEYS) {
    const v = s.lines[k]
    o['ping_' + k] = v === undefined ? false : v
    o['loss_' + k] = v === undefined ? false : v === null ? null : (i === 1 && k === 'cu' ? 4 : 0)
  }
  // servers[].ping / loss：20 个点的窗口，元素结构与真实 /api/servers 一致 { ts, ct, cu, cm, bd, node_1..node_4 }
  const win = (kind) => Array.from({ length: 20 }, (_, k) => {
    const pt = { ts: T0 - (19 - k) * 6 * 60000 }
    for (const key of LINE_KEYS) {
      const base = s.lines[key]
      if (base === undefined) pt[key] = false
      else if (base === null) pt[key] = k % 6 === 0 ? (kind === 'ping' ? 190 : 0) : null
      else pt[key] = kind === 'ping' ? Math.round(base + (rnd() - 0.4) * 14 + (rnd() > 0.93 ? 50 : 0)) : (rnd() > 0.9 ? Math.round(rnd() * 12) : 0)
    }
    return pt
  })
  if (Object.keys(s.lines).length) { o.ping = win('ping'); o.loss = win('loss') } else { o.ping = []; o.loss = [] }
  if (s.io) o.disk = { read_bps: 20000 + rnd() * 90000, write_bps: 30000 + rnd() * 120000, read_iops: +(rnd() * 8).toFixed(2), write_iops: +(rnd() * 14).toFixed(2), await_ms: +(0.4 + rnd()).toFixed(2), util: +(rnd() * 3).toFixed(2) }
  return o
}
SPECS.forEach((s, i) => state.set(s.id, { spec: s, d: build(s, i) }))

const clone = (o) => JSON.parse(JSON.stringify(o))
const reportOf = (st) => ({ serverId: st.spec.id, reportTs: Date.now() - st.spec.age, reportAgeMs: st.spec.age, samples: [] })

function history(st, hours, i) {
  const n = hours <= 0.5 ? 24 : 120
  const span = hours * 3600000
  const rows = []
  const ph = i * 1.7
  for (let k = 0; k < n; k++) {
    const t = Date.now() - span + (span / (n - 1)) * k
    const x = k / n
    const d = st.d
    const row = {
      timestamp: Math.round(t),
      cpu: Math.max(1, d.cpu + 9 * Math.sin(x * 9 + ph) + (rnd() - 0.5) * 6),
      ram_total: d.ram_total, ram_used: d.ram_used * (0.9 + 0.1 * Math.sin(x * 3 + ph) + rnd() * 0.02),
      disk_total: d.disk_total, disk_used: d.disk_used,
      net_in_speed: Math.max(0, 250000 * (1 + Math.sin(x * 11 + ph)) + (rnd() > 0.93 ? 900000 : 0) + rnd() * 60000),
      net_out_speed: Math.max(0, 180000 * (1 + Math.sin(x * 8 + ph + 1)) + rnd() * 50000),
      load_avg: '0.20 0.18 0.15'
    }
    for (const key of LINE_KEYS) {
      const base = st.spec.lines[key]
      if (base === undefined) { row['ping_' + key] = false; row['loss_' + key] = false; continue }
      if (base === null) { row['ping_' + key] = k % 7 === 0 ? 180 : null; row['loss_' + key] = k % 7 === 0 ? 0 : 100; continue }
      row['ping_' + key] = Math.round(base + (rnd() - 0.4) * 10 + (rnd() > 0.95 ? 60 : 0))
      row['loss_' + key] = rnd() > 0.93 ? Math.round(rnd() * 16) : 0
    }
    if (st.spec.io) row.disk = { read_bps: Math.round(rnd() * 90000), write_bps: Math.round(40000 + 50000 * Math.sin(x * 7 + ph) ** 2 + rnd() * 20000), read_iops: +(rnd() * 8).toFixed(2), write_iops: +(2 + rnd() * 10).toFixed(2), await_ms: +(0.4 + rnd() * 0.8).toFixed(2), util: +(rnd() * 3).toFixed(2) }
    rows.push(row)
  }
  return rows
}

const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } })
const notFound = () => new Response(JSON.stringify({ error: 'Server not found', code: 404 }), { status: 404, headers: { 'Content-Type': 'application/json' } })

function handle(url) {
  const p = url.pathname
  if (p === '/api/config') {
    return json({
      version: 'preview', is_public: true, authorization: false, turnstile_enabled: false, turnstile_login_enabled: false,
      turnstile_site_key: '', custom_ct_name: '电信', custom_cu_name: '联通', custom_cm_name: '移动', custom_bd_name: 'BGP',
      site_title: 'GlassPulse', preferred_theme: 'light', default_language: 'zh', theme_options: {}, verified: false,
      turnstile_verified: null, frontend_ws_timeout_minutes: 0, long_history_points: 120, latency_window: { points: 20, hours: 2 }
    })
  }
  if (p === '/api/servers') {
    const list = [...state.values()]
    const online = list.filter((s) => s.spec.age < 300000).length
    return json({
      servers: list.map((s) => clone(s.d)), latestReportUpdates: list.map(reportOf),
      stats: { total: list.length, online, offline: list.length - online, globalSpeedIn: 0, globalSpeedOut: 0, globalNetTx: 0, globalNetRx: 0 },
      regionStats: {}, sysConfig: SYS
    })
  }
  if (p === '/api/server') {
    const st = state.get(url.searchParams.get('id'))
    if (!st) return notFound()
    return json({ ...clone(st.d), latestReportUpdates: [reportOf(st)], sysConfig: { long_history_points: 120 } })
  }
  if (p === '/api/history/all') {
    const st = state.get(url.searchParams.get('id'))
    if (!st) return notFound()
    const idx = [...state.keys()].indexOf(st.spec.id)
    return json(history(st, Number(url.searchParams.get('hours')) || 0.167, idx))
  }
  return notFound()
}

class MockWebSocket {
  constructor(u) {
    this.url = u
    this.sub = new URL(u).searchParams.get('subscribe') || 'all'
    this.ids = this.sub === 'all' ? [] : [this.sub]
    this.readyState = 0
    setTimeout(() => {
      if (this.readyState === 3) return
      this.readyState = 1
      this.onopen && this.onopen({})
      this._emit({ type: 'hello', ts: Date.now(), subscribed: this.sub })
      this.timer = setInterval(() => this._tick(), 2000)
    }, 60)
  }
  send(raw) {
    try { const m = JSON.parse(raw); if (m.type === 'subscribe' && this.sub === 'all') this.ids = m.ids || [] } catch { /* ignore */ }
  }
  close() { this.readyState = 3; clearInterval(this.timer) }
  _emit(o) { this.onmessage && this.onmessage({ data: JSON.stringify(o) }) }
  _tick() {
    const updates = []
    for (const id of this.ids) {
      const st = state.get(id)
      if (!st || st.spec.age >= 180000) continue // 延迟/离线的不再推送
      const d = st.d
      d.cpu = walk(d.cpu, 7, 1, 97)
      d.net_in_speed = walk(d.net_in_speed, 400000, 800, 2.5e6)
      d.net_out_speed = walk(d.net_out_speed, 300000, 300, 1.8e6)
      d.ram_used = walk(d.ram_used, d.ram_total * 0.02, d.ram_total * 0.1, d.ram_total * 0.95)
      const payload = { cpu: +d.cpu.toFixed(2), net_in_speed: Math.round(d.net_in_speed), net_out_speed: Math.round(d.net_out_speed), ram_total: d.ram_total, ram_used: Math.round(d.ram_used), swap_total: 1023, swap_used: d.swap_used }
      if (Math.random() > 0.5) { // 偶尔带上报告级字段
        for (const k of LINE_KEYS) {
          const base = st.spec.lines[k]
          if (base === undefined) continue
          payload['ping_' + k] = base === null ? null : Math.round(base + (rnd() - 0.4) * 10)
        }
        if (d.disk) payload.disk = { ...d.disk, write_bps: Math.round(walk(d.disk.write_bps, 60000, 2000, 220000)), write_iops: +walk(d.disk.write_iops, 4, 0.1, 24).toFixed(2) }
        payload.load_avg = `${(d.cpu / 40).toFixed(2)} ${(d.cpu / 45).toFixed(2)} ${(d.cpu / 50).toFixed(2)}`
      }
      updates.push({ serverId: id, samples: [{ ts: Date.now(), payload }] })
    }
    if (updates.length) this._emit({ type: 'batchUpdate', ts: Date.now(), updates })
  }
}

export function installPreview() {
  const realFetch = window.fetch.bind(window)
  window.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.origin)
    if (url.pathname.startsWith('/api/')) return new Promise((r) => setTimeout(() => r(handle(url)), 120))
    return realFetch(input, init)
  }
  window.WebSocket = MockWebSocket
}
