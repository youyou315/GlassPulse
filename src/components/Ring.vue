<script setup>
import { computed, getCurrentInstance } from 'vue'
const p = defineProps({ value: Number, color: String, label: String, sub: String })
const id = 'rg' + getCurrentInstance().uid
const C = 2 * Math.PI * 52
const off = computed(() => C * (1 - Math.max(0, Math.min(100, p.value ?? 0)) / 100))
</script>

<template>
  <div class="ring">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient :id="id" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" :style="{ stopColor: `color-mix(in srgb, ${color} 45%, white)` }" />
          <stop offset="1" :style="{ stopColor: color }" />
        </linearGradient>
      </defs>
      <circle class="rt" cx="60" cy="60" r="52" />
      <circle class="rf" cx="60" cy="60" r="52" transform="rotate(-90 60 60)"
        :stroke="`url(#${id})`" :style="{ strokeDasharray: C, strokeDashoffset: off, color }" />
    </svg>
    <div class="rc">
      <small>{{ label }}</small>
      <b>{{ value == null ? '--' : Math.round(value) + '%' }}</b>
      <span>{{ sub }}</span>
    </div>
  </div>
</template>
