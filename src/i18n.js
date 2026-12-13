import { ref } from 'vue'

const dict = {
  zh: {
    f_all: '全部', f_online: '在线', f_offline: '离线', f_high: '高负载', f_fav: '收藏',
    ov_servers: '服务器', ov_res: '资源使用', ov_speed: '实时网速', ov_traffic: '流量', ov_cum: '累计', ov_month: '本月',
    b_off: '离线', b_delay: '更新延迟', b_high: '高负载', b_disk: '磁盘紧张', ago_m: '{n} 分钟前', ago_h: '{n} 小时前', ago_d: '{n} 天前',
    emptyFilter: '没有符合条件的服务器', emptyFav: '还没有收藏，点击卡片右上角的星标即可收藏',
    fav: '收藏', unfav: '取消收藏', lossShort: '丢包', trend: '近 {h} 小时延迟', trendNoH: '近期延迟',
    g_res: '资源与网络', g_net: '网络质量', g_io: '磁盘 IO', rangeNote: '当前范围',
    preview: '预览 · 模拟数据',
    needLogin: '该时间范围需要登录后查看', io: '磁盘 IO', read: '读', write: '写', iops: 'IOPS', await: '等待', util: '利用率',
    c_io_thr: '磁盘吞吐', c_io_iops: '磁盘 IOPS', c_io_await: '磁盘等待时间', c_io_util: '磁盘利用率',
    tfCum: '累计流量', tfMonthly: '本月流量', tfQuota: '流量额度', unitUnknown: '单位未确认，暂不计算进度', calcUnknown: '计算方式未确认，暂不计算进度',
    reset: '每月重置日', noReset: '不重置', kernel: '内核', agent: '探针', group: '分组', swap: '交换分区', cores: '核',
    back: '返回', info: '基本信息', resources: '资源概览', netSpeed: '实时网速', load: '负载均值', loadHint: '1 / 5 / 15 分钟',
    traffic: '流量', tfTotal: '总流量', tfMonth: '本月流量', tfLimit: '本月额度', quality: '网络质量', latency: '延迟', lossRate: '丢包',
    history: '历史监控', noData: '暂无数据', os: '系统', arch: '架构', cpuModel: '处理器', uptime: '运行时间', loadingHist: '正在加载历史数据…',
    c_usage: 'CPU / 内存', c_net: '网速', c_lat: '延迟', c_loss: '丢包率', ud: '天', uh: '时', um: '分', gpu: '显卡',
    'h_0.167': '10分钟', 'h_0.5': '30分钟', h_1: '1小时', h_6: '6小时', h_12: '12小时', h_24: '24小时', h_48: '2天', h_96: '4天', h_168: '7天',
    sub: '服务器实时状态', total: '总数', online: '在线', offline: '离线',
    cpu: 'CPU', ram: '内存', disk: '磁盘', up: '上行', down: '下行', ms: 'ms',
    timeout: '超时', st_on: '在线', st_warn: '延迟', st_off: '离线',
    admin: '管理', light: '浅色', dark: '深色', loading: '正在加载…', empty: '暂无服务器',
    retry: '重试', wsPaused: '页面已隐藏，实时更新已暂停', wsReconnecting: '连接中断，正在重连…',
    wsFailed: '实时连接失败，已停止自动重连', wsTimeout: '实时更新已达设定时长，是否继续？',
    cont: '继续', stop: '暂不', verify: '请完成人机验证以继续访问', verifyFail: '验证组件加载失败',
    lastSeen: '最后更新', net: '实时网速', footer: 'Powered by CF-Server-Monitor'
  },
  en: {
    f_all: 'All', f_online: 'Online', f_offline: 'Offline', f_high: 'High load', f_fav: 'Favorites',
    ov_servers: 'Servers', ov_res: 'Resources', ov_speed: 'Live speed', ov_traffic: 'Traffic', ov_cum: 'Total', ov_month: 'This month',
    b_off: 'Offline', b_delay: 'Delayed', b_high: 'High load', b_disk: 'Disk nearly full', ago_m: '{n} min ago', ago_h: '{n} h ago', ago_d: '{n} d ago',
    emptyFilter: 'No servers match this filter', emptyFav: 'No favorites yet. Tap the star on a card to add one',
    fav: 'Favorite', unfav: 'Remove favorite', lossShort: 'Loss', trend: 'Latency, last {h} h', trendNoH: 'Recent latency',
    g_res: 'Resources & network', g_net: 'Network quality', g_io: 'Disk I/O', rangeNote: 'Selected range',
    preview: 'Preview · mock data',
    needLogin: 'Login required for this time range', io: 'Disk I/O', read: 'Read', write: 'Write', iops: 'IOPS', await: 'Await', util: 'Util',
    c_io_thr: 'Disk throughput', c_io_iops: 'Disk IOPS', c_io_await: 'Disk await', c_io_util: 'Disk utilization',
    tfCum: 'Cumulative', tfMonthly: 'This month', tfQuota: 'Quota', unitUnknown: 'Unit not confirmed, progress not calculated', calcUnknown: 'Calc type not confirmed, progress not calculated',
    reset: 'Monthly reset day', noReset: 'No reset', kernel: 'Kernel', agent: 'Agent', group: 'Group', swap: 'Swap', cores: 'cores',
    back: 'Back', info: 'Overview', resources: 'Resources', netSpeed: 'Network speed', load: 'Load average', loadHint: '1 / 5 / 15 min',
    traffic: 'Traffic', tfTotal: 'Total traffic', tfMonth: 'This month', tfLimit: 'Monthly quota', quality: 'Network quality', latency: 'Latency', lossRate: 'Packet loss',
    history: 'History', noData: 'No data', os: 'OS', arch: 'Arch', cpuModel: 'CPU', uptime: 'Uptime', loadingHist: 'Loading history…',
    c_usage: 'CPU / RAM', c_net: 'Network speed', c_lat: 'Latency', c_loss: 'Packet loss', ud: 'd', uh: 'h', um: 'm', gpu: 'GPU',
    'h_0.167': '10 min', 'h_0.5': '30 min', h_1: '1 h', h_6: '6 h', h_12: '12 h', h_24: '24 h', h_48: '2 d', h_96: '4 d', h_168: '7 d',
    sub: 'Live server status', total: 'Total', online: 'Online', offline: 'Offline',
    cpu: 'CPU', ram: 'RAM', disk: 'Disk', up: 'Up', down: 'Down', ms: 'ms',
    timeout: 'Timeout', st_on: 'Online', st_warn: 'Delayed', st_off: 'Offline',
    admin: 'Admin', light: 'Light', dark: 'Dark', loading: 'Loading…', empty: 'No servers yet',
    retry: 'Retry', wsPaused: 'Page hidden, live updates paused', wsReconnecting: 'Connection lost, reconnecting…',
    wsFailed: 'Live connection failed, auto-reconnect stopped', wsTimeout: 'Live updates reached the time limit. Continue?',
    cont: 'Continue', stop: 'Not now', verify: 'Please complete the verification to continue', verifyFail: 'Failed to load the verification widget',
    lastSeen: 'Last update', net: 'Network speed', footer: 'Powered by CF-Server-Monitor'
  }
}

export const lang = ref('zh')
export const t = (k) => dict[lang.value][k] ?? k

function norm(v) { return String(v || '').toLowerCase().startsWith('zh') ? 'zh' : 'en' }

// 优先级：访客手动选择 > 后台 default_language > 浏览器语言
export function initLang(def) {
  lang.value = norm(localStorage.getItem('gp_lang') || def || navigator.language)
  document.documentElement.lang = lang.value
}
export function toggleLang() {
  lang.value = lang.value === 'zh' ? 'en' : 'zh'
  localStorage.setItem('gp_lang', lang.value)
  document.documentElement.lang = lang.value
}
