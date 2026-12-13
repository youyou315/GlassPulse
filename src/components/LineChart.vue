<script setup>
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref } from 'vue'
import { t } from '../i18n'
import { fmtTime } from '../fields'

// series: [{ name, color, points: [[t, v|null]] }]  null = 超时/断点(断开曲线)
const props = defineProps({ series: Array, fmt: Function, max: Number })
const uid = getCurrentInstance().uid
const H = 190, L = 46, R = 10, T = 10, B = 24
// 按容器实际宽度渲染，坐标轴文字在任何尺寸下都保持原始字号
const W = ref(600)
const box = ref(null)
let ro
onMounted(() => {
  ro = new ResizeObserver(([e]) => { W.value = Math.max(240, Math.round(e.contentRect.width)) })
  ro.observe(box.value)
})
onBeforeUnmount(() => ro && ro.disconnect())

const all = computed(() => props.series.flatMap((s) => s.points))
const hasData = computed(() => all.value.some((p) => p[1] != null))
const x0 = computed(() => Math.min(...all.value.map((p) => p[0])))
const x1 = computed(() => Math.max(...all.value.map((p) => p[0])))
const yMax = computed(() => {
  if (props.max) return props.max
  const m = Math.max(0, ...all.value.map((p) => p[1] ?? 0))
  if (m <= 0) return 1
  const e = 10 ** Math.floor(Math.log10(m)); const n = m / e
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * e
})
const X = (t0) => L + (x1.value === x0.value ? 0.5 : (t0 - x0.value) / (x1.value - x0.value)) * (W.value - L - R)
const Y = (v) => T + (1 - v / yMax.value) * (H - T - B)

// 每条曲线拆成连续片段(null 处断开)，同时生成折线与渐变面积
const shapes = computed(() => props.series.map((s) => {
  const segs = []
  let cur = null
  for (const [tm, v] of s.points) {
    if (v == null) { cur = null; continue }
    if (!cur) { cur = []; segs.push(cur) }
    cur.push([X(tm), Y(v)])
  }
  const base = H - B
  let line = '', area = ''
  for (const g of segs) {
    line += g.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + (g.length === 1 ? 'h0.1' : '')
    if (g.length > 1) area += `M${g[0][0].toFixed(1)} ${base}` + g.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join('') + `L${g[g.length - 1][0].toFixed(1)} ${base}Z`
  }
  return { line, area }
}))
const ticks = computed(() => [0, 0.5, 1].map((r) => ({ y: Y(yMax.value * r), v: yMax.value * r })))
const long = computed(() => x1.value - x0.value > 864e5)

const hover = ref(null)
function move(e) {
  const r = e.currentTarget.getBoundingClientRect()
  const tm = x0.value + (((e.clientX - r.left) / r.width * W.value - L) / (W.value - L - R)) * (x1.value - x0.value)
  let best = null
  for (const [pt] of props.series[0]?.points ?? all.value) if (best == null || Math.abs(pt - tm) < Math.abs(best - tm)) best = pt
  if (best == null) return
  const vals = props.series.map((s) => {
    const p = s.points.reduce((a, b) => (!a || Math.abs(b[0] - best) < Math.abs(a[0] - best) ? b : a), null)
    return { name: s.name, color: s.color, v: p && Math.abs(p[0] - best) < (x1.value - x0.value) / 20 + 1 ? p[1] : undefined }
  }).filter((x) => x.v !== undefined)
  hover.value = { t: best, vals, pct: (X(best) / W.value) * 100 }
}
</script>

<template>
  <div ref="box" class="chart">
    <div class="legend">
      <span v-for="s in series" :key="s.name"><i :style="{ background: s.color }"></i>{{ s.name }}</span>
    </div>
    <p v-if="!hasData" class="nodata">{{ t('noData') }}</p>
    <div v-else class="plot" @pointermove="move" @pointerleave="hover = null">
      <svg :viewBox="`0 0 ${W} ${H}`" role="img">
        <defs>
          <linearGradient v-for="(sr, i) in series" :id="`ga${uid}-${i}`" :key="i" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" :style="{ stopColor: sr.color }" stop-opacity="0.28" />
            <stop offset="1" :style="{ stopColor: sr.color }" stop-opacity="0" />
          </linearGradient>
        </defs>
        <g class="grid-l">
          <line v-for="k in ticks" :key="k.y" :x1="L" :x2="W - R" :y1="k.y" :y2="k.y" />
        </g>
        <text v-for="k in ticks" :key="'t' + k.y" :x="L - 6" :y="k.y + 4" text-anchor="end" class="ax">{{ fmt(k.v) }}</text>
        <text :x="L" :y="H - 6" class="ax">{{ fmtTime(x0, long) }}</text>
        <text :x="W - R" :y="H - 6" text-anchor="end" class="ax">{{ fmtTime(x1, long) }}</text>
        <path v-for="(sh, i) in shapes" :key="'a' + i" :d="sh.area" :fill="`url(#ga${uid}-${i})`" stroke="none" />
        <path v-for="(sh, i) in shapes" :key="'l' + i" :d="sh.line" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" :style="{ stroke: series[i].color }" />
        <line v-if="hover" :x1="(hover.pct / 100) * W" :x2="(hover.pct / 100) * W" :y1="T" :y2="H - B" class="cursor" />
      </svg>
      <div v-if="hover" class="tip" :style="{ left: hover.pct + '%' }" :class="{ flip: hover.pct > 60 }">
        <small>{{ fmtTime(hover.t, true) }}</small>
        <div v-for="v in hover.vals" :key="v.name"><i :style="{ background: v.color }"></i>{{ v.name }} <b>{{ v.v == null ? t('timeout') : fmt(v.v) }}</b></div>
      </div>
    </div>
  </div>
</template>
