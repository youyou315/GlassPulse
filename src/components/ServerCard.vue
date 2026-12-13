<script setup>
import { computed } from 'vue'
import Sparkline from './Sparkline.vue'
import { t } from '../i18n'
import { now, cfgGet } from '../monitor'
import { netUp, netDown, probe, LINES, lineName, fmtSpeed } from '../fields'
import { derive, levelOf, badgesOf, isFav, toggleFav, trendOf, trendHours, isDesktop } from '../dashboard'

const props = defineProps({ item: { type: Object, required: true } })

const m = computed(() => ({ ...props.item.info, ...props.item.live }))
const d = computed(() => derive(m.value, now.value))
const st = computed(() => d.value.st)
const name = computed(() => m.value.name || String(props.item.id))
const code = computed(() => { const c = String(m.value.region || '').toLowerCase(); return /^[a-z]{2}$/.test(c) ? c : '' })
const badges = computed(() => badgesOf(d.value, now.value))
const fav = computed(() => isFav(props.item.key))

const bars = computed(() => [
  { k: 'cpu', v: d.value.cpu },
  { k: 'ram', v: d.value.ram.pct },
  { k: 'disk', v: d.value.disk.pct }
].map((b) => ({ ...b, lv: levelOf(b.v) })))

// 三网延迟 + 丢包：均为 /api/servers 与 WS 推送的真实字段
const lat = computed(() => LINES
  .map((k) => ({ k, ...probe(m.value, 'ping', k), loss: probe(m.value, 'loss', k) }))
  .filter((x) => x.state !== 'hide'))
const lossText = (x) => (x.loss.state === 'ok' ? +x.loss.val.toFixed(1) + '%' : t('timeout'))
// 延迟已超时的线路不再重复显示"丢包 超时"
const showLoss = (x) => x.loss.state === 'ok' || (x.loss.state === 'timeout' && x.state === 'ok')

// 趋势小图：只用 servers[].ping 窗口；show_three_net_details 为 true 且桌面端才显示
const trend = computed(() => (isDesktop.value && cfgGet('show_three_net_details') === true ? trendOf(props.item) : null))
const trendLabel = computed(() => (trendHours.value ? t('trend').replace('{h}', trendHours.value) : t('trendNoH')))
</script>

<template>
  <a class="card" :class="{ off: st === 'off' }" :href="`#/server/${encodeURIComponent(item.id)}`">
    <header class="card-head">
      <span class="dot" :class="st" :title="t('st_' + st)" role="img" :aria-label="t('st_' + st)"></span>
      <h3 class="name" :title="name">{{ name }}</h3>
      <span v-if="badges.length" class="badge" :class="'lv-' + badges[0].lv" :title="badges.map((b) => b.text).join(' / ')">
        {{ badges[0].text }}<i v-if="badges.length > 1">+{{ badges.length - 1 }}</i>
      </span>
      <span v-if="!badges.length" class="loc" :title="m.region">
        <img v-if="code" class="flag" :src="`/flags/${code}.svg`" :alt="code.toUpperCase()" loading="lazy" />
        <span class="region">{{ m.region }}</span>
      </span>
      <button class="star" :class="{ on: fav }" type="button" :aria-pressed="fav" :aria-label="fav ? t('unfav') : t('fav')" :title="fav ? t('unfav') : t('fav')" @click.prevent.stop="toggleFav(item.key)">{{ fav ? '★' : '☆' }}</button>
    </header>

    <ul class="bars">
      <li v-for="b in bars" :key="b.k">
        <span class="lb">{{ t(b.k) }}</span>
        <span class="track"><i :class="[b.k, 'lv-' + b.lv]" :style="{ width: (b.v ?? 0) + '%' }"></i></span>
        <b class="val" :class="'t-' + b.lv">{{ b.v == null ? '--' : Math.round(b.v) + '%' }}</b>
      </li>
    </ul>

    <div class="net" :title="t('net')">
      <span><em>↑</em> {{ fmtSpeed(netUp(m)) }}</span>
      <span><em>↓</em> {{ fmtSpeed(netDown(m)) }}</span>
    </div>

    <div class="lat">
      <span v-for="x in lat" :key="x.k" class="chip" :class="[x.state, 'k-' + x.k]">
        <small>{{ lineName(x.k, cfgGet) }}</small>
        <b>{{ x.state === 'ok' ? Math.round(x.val) + t('ms') : t('timeout') }}</b>
        <em v-if="showLoss(x)" class="ls" :class="{ bad: x.loss.state === 'ok' && x.loss.val > 0 }">{{ t('lossShort') }} {{ lossText(x) }}</em>
      </span>
    </div>

    <div v-if="trend" class="trend">
      <Sparkline :series="trend" :height="34" />
      <small>{{ trendLabel }}</small>
    </div>
  </a>
</template>
