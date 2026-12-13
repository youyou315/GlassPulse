<script setup>
import { computed } from 'vue'
// series: [{ color, values: [number|null] }]  null = 超时/缺失(曲线断开)
const props = defineProps({ series: Array, height: { type: Number, default: 34 } })
const W = 100, PAD = 3
const dom = computed(() => {
  const v = props.series.flatMap((s) => s.values).filter((x) => x != null)
  return v.length ? [Math.min(...v), Math.max(...v)] : [0, 1]
})
const paths = computed(() => props.series.map((s) => {
  const [lo, hi] = dom.value
  const n = s.values.length
  const X = (i) => (n <= 1 ? W / 2 : (i / (n - 1)) * W)
  const Y = (v) => (hi === lo ? props.height / 2 : PAD + (1 - (v - lo) / (hi - lo)) * (props.height - PAD * 2))
  let d = '', open = false
  s.values.forEach((v, i) => {
    if (v == null) { open = false; return }
    d += `${open ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(v).toFixed(2)}`
    if (!open) d += 'h0.01'
    open = true
  })
  return d
}))
</script>

<template>
  <svg class="spark" :viewBox="`0 0 ${W} ${height}`" preserveAspectRatio="none" :style="{ height: height + 'px' }" aria-hidden="true">
    <path v-for="(d, i) in paths" :key="i" :d="d" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
      vector-effect="non-scaling-stroke" :style="{ stroke: series[i].color }" />
  </svg>
</template>
