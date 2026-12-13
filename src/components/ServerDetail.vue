<script setup>
import { computed } from 'vue'
import Ring from './Ring.vue'
import LineChart from './LineChart.vue'
import Sparkline from './Sparkline.vue'
import { t } from '../i18n'
import { detail, history, loadHistory, now, cfgGet, HOURS } from '../monitor'
import {
  num, cpuPct, ramInfo, swapInfo, netUp, netDown, loadAvg, diskIo, gpuList, bootTime,
  LINES, lineName, probe, parseLimit, monthUsed, rowTime,
  fmtSpeed, fmtBytes, fmtMB, fmtUptime, fmtTime
} from '../fields'
import { derive, levelOf, badgesOf } from '../dashboard'

const item = computed(() => detail.value)
const m = computed(() => (item.value ? { ...item.value.info, ...item.value.live } : {}))
const d = computed(() => derive(m.value, now.value))
const st = computed(() => d.value.st)
const badges = computed(() => badgesOf(d.value, now.value))
const code = computed(() => { const c = String(m.value.region || '').toLowerCase(); return /^[a-z]{2}$/.test(c) ? c : '' })

const ram = computed(() => d.value.ram)
const disk = computed(() => d.value.disk)
const swap = computed(() => swapInfo(m.value))
const cpu = computed(() => d.value.cpu)
const sub = (u) => (u.used != null ? `${fmtMB(u.used)} / ${fmtMB(u.total)}` : '')
// 进度颜色：≥80% 橙，≥90% 红，否则保持各自固定色
const ringColor = (v, base) => { const l = levelOf(v); return l === 'crit' ? 'var(--lv-crit)' : l === 'warn' ? 'var(--lv-warn)' : base }
const load = computed(() => loadAvg(m.value))
const io = computed(() => diskIo(m.value))
const gpus = computed(() => gpuList(m.value))

const showTf = computed(() => cfgGet('show_tf') !== false)
const showNet = computed(() => cfgGet('show_three_net_details') !== false)

const meta = computed(() => {
  const x = m.value, out = []
  const add = (k, v) => { if (v !== undefined && v !== null && v !== '') out.push([k, v]) }
  add(t('os'), x.os)
  add(t('arch'), x.arch)
  add(t('kernel'), x.kernel_version)
  add(t('cpuModel'), [x.cpu_info, x.cpu_cores ? `${x.cpu_cores} ${t('cores')}` : ''].filter(Boolean).join(' · '))
  const boot = bootTime(x)
  if (boot && st.value !== 'off') add(t('uptime'), fmtUptime((now.value - boot) / 1000, t('ud'), t('uh'), t('um')))
  add(t('agent'), x.agent_version)
  add(t('group'), x.server_group)
  add('IP', [String(x.ip_v4) === '1' && 'IPv4', String(x.ip_v6) === '1' && 'IPv6'].filter(Boolean).join(' / '))
  if (d.value.seen) add(t('lastSeen'), fmtTime(d.value.seen, true))
  return out
})

/* ---- 流量：net_rx/net_tx 为累计，*_monthly 为本月（字节） ---- */
const tf = computed(() => {
  const x = m.value
  const lim = parseLimit(x.traffic_limit)
  const used = monthUsed(x)
  const pct = lim.state === 'ok' && used != null ? Math.min(100, (used / lim.bytes) * 100) : null
  return {
    cumRx: num(x.net_rx), cumTx: num(x.net_tx), monRx: num(x.net_rx_monthly), monTx: num(x.net_tx_monthly),
    lim, used, pct, calcKnown: x.traffic_calc_type === 'total', reset: num(x.reset_day)
  }
})

/* ---- 线路：延迟 + 丢包 ---- */
const label = (k) => lineName(k, cfgGet)
const quality = computed(() => LINES.map((k) => ({ k, lat: probe(m.value, 'ping', k), loss: probe(m.value, 'loss', k) }))
  .filter((q) => q.lat.state !== 'hide' || q.loss.state !== 'hide'))
const lossText = (p) => (p.state === 'timeout' ? t('timeout') : +p.val.toFixed(2) + '%')
const COL = { ct: 'var(--ct)', cu: 'var(--cu)', cm: 'var(--cm)', bd: 'var(--bd)', node_1: 'var(--n1)', node_2: 'var(--n2)', node_3: 'var(--n3)', node_4: 'var(--n4)' }

/* ---- 历史曲线：全部来自 /api/history/all 的行(裸数组，时间字段 timestamp) ---- */
const rows = computed(() => {
  const all = history.value.rows.map((r) => ({ t: rowTime(r), r })).filter((x) => x.t).sort((a, b) => a.t - b.t)
  const step = Math.ceil(all.length / 300)
  return step > 1 ? all.filter((_, i) => i % step === 0) : all
})
const line = (name, color, fn) => ({
  name, color,
  points: rows.value.map(({ t: tm, r }) => [tm, fn(r)]).filter((p) => p[1] !== undefined)
})
// probe → 图表值：隐藏则跳过(undefined)，超时为 null(曲线断开)，0 是有效值
const pv = (kind, k) => (r) => { const p = probe(r, kind, k); return p.state === 'hide' ? undefined : p.state === 'timeout' ? null : p.val }
const ioVal = (key) => (r) => (r.disk && typeof r.disk === 'object' ? num(r.disk[key]) ?? undefined : undefined)
const activeLines = computed(() => LINES.filter((k) => rows.value.some(({ r }) => probe(r, 'ping', k).state !== 'hide' || probe(r, 'loss', k).state !== 'hide')))
const hasIo = computed(() => rows.value.some(({ r }) => r.disk && typeof r.disk === 'object'))

// 线路卡片里的迷你趋势：复用已加载的历史行，不额外请求
const sparks = computed(() => Object.fromEntries(quality.value.map((q) => [q.k, [{
  color: COL[q.k],
  values: rows.value.map(({ r }) => { const p = probe(r, 'ping', q.k); return p.state === 'ok' ? p.val : null })
}]])))
const hasSpark = (k) => (sparks.value[k]?.[0].values.filter((v) => v != null).length ?? 0) >= 2

// 图表分组，每组固定 2 列，避免最后一行落单
const groups = computed(() => {
  const ms = t('ms')
  const g = [{
    k: 'res', title: t('g_res'), charts: [
      { k: 'usage', title: t('c_usage'), max: 100, fmt: (v) => Math.round(v) + '%', series: [line(t('cpu'), 'var(--cpu)', cpuPct), line(t('ram'), 'var(--ram)', (r) => ramInfo(r).pct)] },
      { k: 'net', title: t('c_net'), fmt: fmtSpeed, series: [line(t('up'), 'var(--cpu)', netUp), line(t('down'), 'var(--ram)', netDown)] }
    ]
  }]
  if (showNet.value && activeLines.value.length) {
    g.push({
      k: 'net', title: t('g_net'), charts: [
        { k: 'lat', title: t('c_lat'), fmt: (v) => Math.round(v) + ms, series: activeLines.value.map((k) => line(label(k), COL[k], pv('ping', k))) },
        { k: 'loss', title: t('c_loss'), fmt: (v) => +v.toFixed(2) + '%', series: activeLines.value.map((k) => line(label(k), COL[k], pv('loss', k))) }
      ]
    })
  }
  if (hasIo.value) { // 缺失 disk 对象时不渲染磁盘 IO 图表
    g.push({
      k: 'io', title: t('g_io'), charts: [
        { k: 'iothr', title: t('c_io_thr'), fmt: fmtSpeed, series: [line(t('read'), 'var(--ram)', ioVal('read_bps')), line(t('write'), 'var(--disk)', ioVal('write_bps'))] },
        { k: 'ioiops', title: t('c_io_iops'), fmt: (v) => +v.toFixed(2), series: [line(t('read'), 'var(--ram)', ioVal('read_iops')), line(t('write'), 'var(--disk)', ioVal('write_iops'))] },
        { k: 'ioawait', title: t('c_io_await'), fmt: (v) => +v.toFixed(2) + ms, series: [line(t('await'), 'var(--cpu)', ioVal('await_ms'))] },
        { k: 'ioutil', title: t('c_io_util'), fmt: (v) => +v.toFixed(2) + '%', series: [line(t('util'), 'var(--cu)', ioVal('util'))] }
      ]
    })
  }
  return g
})
</script>

<template>
  <div v-if="item" class="detail">
    <section class="glass panel head">
      <a class="btn" href="#/">← {{ t('back') }}</a>
      <div class="head-main">
        <span class="dot" :class="st"></span>
        <h2>{{ m.name }}</h2>
        <span class="status" :class="st">{{ t('st_' + st) }}</span>
        <span v-for="b in badges" :key="b.k" class="badge" :class="'lv-' + b.lv">{{ b.text }}</span>
      </div>
      <span v-if="m.region" class="loc">
        <img v-if="code" class="flag" :src="`/flags/${code}.svg`" :alt="code.toUpperCase()" />
        <span>{{ m.region }}</span>
      </span>
      <dl v-if="meta.length" class="meta">
        <div v-for="[k, v] in meta" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></div>
      </dl>
      <p v-if="gpus.length" class="gpus"><b>{{ t('gpu') }}</b> {{ gpus.map((g) => g.name + (g.info != null ? ' ' + Math.round(g.info) + '%' : '')).join(' · ') }}</p>
    </section>

    <div class="split a">
      <section class="glass panel">
        <h3>{{ t('resources') }}</h3>
        <div class="rings">
          <Ring :value="cpu" :color="ringColor(cpu, 'var(--cpu)')" :label="t('cpu')" :sub="m.cpu_cores ? `${m.cpu_cores} ${t('cores')}` : ''" />
          <Ring :value="ram.pct" :color="ringColor(ram.pct, 'var(--ram)')" :label="t('ram')" :sub="sub(ram)" />
          <Ring :value="disk.pct" :color="ringColor(disk.pct, 'var(--disk)')" :label="t('disk')" :sub="sub(disk)" />
        </div>
        <p v-if="swap.used != null && swap.total > 0" class="muted swapline">{{ t('swap') }} {{ fmtMB(swap.used) }} / {{ fmtMB(swap.total) }}</p>
      </section>

      <section class="glass panel">
        <h3>{{ t('netSpeed') }}</h3>
        <p class="big"><em class="u">↑</em> {{ fmtSpeed(netUp(m)) }}</p>
        <p class="big"><em class="d">↓</em> {{ fmtSpeed(netDown(m)) }}</p>
        <h3 class="gap">{{ t('load') }}</h3>
        <p v-if="load" class="loads"><b v-for="(v, i) in load" :key="i">{{ v == null ? '--' : v }}</b></p>
        <p v-else class="muted">--</p>
        <small class="muted">{{ t('loadHint') }}</small>
      </section>
    </div>

    <div class="split b">
      <section v-if="showTf" class="glass panel">
        <h3>{{ t('traffic') }}</h3>
        <div class="tf"><span>{{ t('tfMonthly') }}</span><b>{{ fmtBytes(tf.monRx != null && tf.monTx != null ? tf.monRx + tf.monTx : null) }}</b></div>
        <p class="tfsub muted"><span>↓ {{ fmtBytes(tf.monRx) }}</span><span>↑ {{ fmtBytes(tf.monTx) }}</span></p>
        <div class="tf"><span>{{ t('tfCum') }}</span><b>{{ fmtBytes(tf.cumRx != null && tf.cumTx != null ? tf.cumRx + tf.cumTx : null) }}</b></div>
        <p class="tfsub muted"><span>↓ {{ fmtBytes(tf.cumRx) }}</span><span>↑ {{ fmtBytes(tf.cumTx) }}</span></p>

        <template v-if="tf.lim.state !== 'none'">
          <div class="tf"><span>{{ t('tfQuota') }}</span>
            <b>{{ tf.lim.state === 'ok' ? fmtBytes(tf.lim.bytes) : tf.lim.raw }}</b></div>
          <div v-if="tf.pct != null" class="track"><i class="disk" :class="'lv-' + levelOf(tf.pct)" :style="{ width: tf.pct + '%' }"></i></div>
          <small v-if="tf.pct != null" class="muted">{{ Math.round(tf.pct) }}%</small>
          <small v-else-if="tf.lim.state === 'nounit'" class="muted">{{ t('unitUnknown') }}</small>
          <small v-else-if="!tf.calcKnown" class="muted">{{ t('calcUnknown') }}</small>
        </template>
        <small v-if="tf.reset != null" class="muted resetline">{{ t('reset') }}: {{ tf.reset === 0 ? t('noReset') : tf.reset }}</small>
      </section>

      <section v-if="io" class="glass panel">
        <h3>{{ t('io') }}</h3>
        <div class="iogrid">
          <div><small>{{ t('read') }}</small><b>{{ fmtSpeed(num(io.read_bps)) }}</b></div>
          <div><small>{{ t('write') }}</small><b>{{ fmtSpeed(num(io.write_bps)) }}</b></div>
          <div><small>{{ t('read') }} {{ t('iops') }}</small><b>{{ +(num(io.read_iops) ?? 0).toFixed(2) }}</b></div>
          <div><small>{{ t('write') }} {{ t('iops') }}</small><b>{{ +(num(io.write_iops) ?? 0).toFixed(2) }}</b></div>
          <div><small>{{ t('await') }}</small><b>{{ +(num(io.await_ms) ?? 0).toFixed(2) }}{{ t('ms') }}</b></div>
          <div><small>{{ t('util') }}</small><b>{{ +(num(io.util) ?? 0).toFixed(2) }}%</b></div>
        </div>
      </section>
    </div>

    <section v-if="showNet && quality.length" class="glass panel">
      <h3>{{ t('quality') }}</h3>
      <div class="qgrid">
        <div v-for="q in quality" :key="q.k" class="qcard" :style="{ '--c': COL[q.k] }">
          <div class="qhead"><i class="qdot"></i><b>{{ label(q.k) }}</b></div>
          <div class="qmain">
            <span class="qlat" :class="{ warn: q.lat.state === 'timeout' }">{{ q.lat.state === 'ok' ? Math.round(q.lat.val) + t('ms') : q.lat.state === 'timeout' ? t('timeout') : '--' }}</span>
            <span class="qloss" :class="{ bad: q.loss.state === 'ok' && q.loss.val > 0 }">{{ t('lossRate') }} {{ q.loss.state === 'hide' ? '--' : lossText(q.loss) }}</span>
          </div>
          <Sparkline v-if="hasSpark(q.k)" :series="sparks[q.k]" :height="34" />
        </div>
      </div>
    </section>

    <section class="glass panel">
      <div class="hist-head">
        <h3>{{ t('history') }}</h3>
        <div class="ranges">
          <button v-for="h in HOURS" :key="h" class="chipbtn" :class="{ on: history.hours === h }" :disabled="history.loading" @click="h !== history.hours && loadHistory(h)">{{ t('h_' + h) }}</button>
        </div>
      </div>
      <p v-if="history.needLogin" class="err-text" role="alert">{{ t('needLogin') }} · <a href="/admin#/admin">{{ t('admin') }}</a></p>
      <p v-if="history.error" class="err-text" role="alert">{{ history.error }}</p>
      <p v-if="history.loading" class="muted">{{ t('loadingHist') }}</p>
      <div v-for="g in groups" :key="g.k" class="cgroup" :class="{ dim: history.loading }">
        <h4 class="gtitle">{{ g.title }}</h4>
        <div class="charts">
          <section v-for="c in g.charts" :key="c.k" class="cwrap">
            <h5>{{ c.title }}</h5>
            <LineChart :series="c.series" :fmt="c.fmt" :max="c.max" />
          </section>
        </div>
      </div>
    </section>
  </div>
  <p v-else class="hint">{{ t('loading') }}</p>
</template>
