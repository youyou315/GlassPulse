<script setup>
import { computed } from 'vue'
import { t } from '../i18n'
import { cfgGet } from '../monitor'
import { fmtSpeed, fmtBytes } from '../fields'
import { counts, overview, regions, levelOf } from '../dashboard'

const showTf = computed(() => cfgGet('show_tf') !== false)
const res = computed(() => [
  { k: 'cpu', v: overview.value.cpu },
  { k: 'ram', v: overview.value.ram },
  { k: 'disk', v: overview.value.disk }
])
const add = (a, b) => (a != null && b != null ? a + b : null)
</script>

<template>
  <section class="glass overview">
    <div class="ov-grid">
      <div class="ov-tile">
        <small>{{ t('ov_servers') }}</small>
        <b class="ov-big">{{ counts.all }}</b>
        <span class="ov-sub"><i class="d on"></i>{{ t('online') }} {{ counts.online }}<i class="d off"></i>{{ t('offline') }} {{ counts.offline }}</span>
      </div>

      <div class="ov-tile">
        <small>{{ t('ov_res') }}</small>
        <ul class="ov-res">
          <li v-for="r in res" :key="r.k">
            <span>{{ t(r.k) }}</span>
            <span class="track"><i :class="[r.k, 'lv-' + levelOf(r.v)]" :style="{ width: (r.v ?? 0) + '%' }"></i></span>
            <b>{{ r.v == null ? '--' : Math.round(r.v) + '%' }}</b>
          </li>
        </ul>
      </div>

      <div class="ov-tile">
        <small>{{ t('ov_speed') }}</small>
        <p class="ov-line"><em class="u">↑</em> {{ fmtSpeed(overview.up) }}</p>
        <p class="ov-line"><em class="d">↓</em> {{ fmtSpeed(overview.down) }}</p>
      </div>

      <div v-if="showTf" class="ov-tile">
        <small>{{ t('ov_traffic') }}</small>
        <p class="ov-line"><span class="k">{{ t('ov_cum') }}</span> {{ fmtBytes(add(overview.cumRx, overview.cumTx)) }}</p>
        <p class="ov-line"><span class="k">{{ t('ov_month') }}</span> {{ fmtBytes(add(overview.monRx, overview.monTx)) }}</p>
      </div>
    </div>

    <div v-if="regions.length" class="regions">
      <span v-for="r in regions" :key="r.code" class="rg" :title="r.code + ' × ' + r.n">
        <img class="flag" :src="`/flags/${r.code.toLowerCase()}.svg`" :alt="r.code" loading="lazy" />{{ r.code }}<b>{{ r.n }}</b>
      </span>
    </div>
  </section>
</template>
