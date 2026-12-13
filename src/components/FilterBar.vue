<script setup>
import { t } from '../i18n'
import { counts, filter } from '../dashboard'
const KEYS = [['all', 'f_all'], ['online', 'f_online'], ['offline', 'f_offline'], ['high', 'f_high'], ['fav', 'f_fav']]
</script>

<template>
  <nav class="filters" aria-label="filter">
    <button v-for="[k, label] in KEYS" :key="k" class="fbtn" :class="{ on: filter === k }" :aria-pressed="filter === k" @click="filter = k">
      {{ t(label) }}<i>{{ counts[k] }}</i>
    </button>
  </nav>
</template>
