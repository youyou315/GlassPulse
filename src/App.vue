<script setup>
import { ref, computed, onMounted, watch, watchEffect } from 'vue'
import ServerCard from './components/ServerCard.vue'
import ServerDetail from './components/ServerDetail.vue'
import Overview from './components/Overview.vue'
import FilterBar from './components/FilterBar.vue'
import Turnstile from './components/Turnstile.vue'
import { lang, t, initLang, toggleLang } from './i18n'
import { visible, filter } from './dashboard'
import { init, servers, phase, errorMsg, wsState, turnstile, config, cfgGet, continueWs, route } from './monitor'

const theme = ref(localStorage.getItem('gp_theme') || 'light')
const toggleTheme = () => { theme.value = theme.value === 'light' ? 'dark' : 'light'; localStorage.setItem('gp_theme', theme.value) }
watchEffect(() => { document.documentElement.dataset.theme = theme.value })

const title = computed(() => cfgGet('site_title') || 'GlassPulse')
watchEffect(() => { document.title = title.value })

const note = computed(() => ({
  paused: t('wsPaused'), reconnecting: t('wsReconnecting'), failed: t('wsFailed')
}[wsState.value] || ''))

watch(() => route.value.id ?? '', () => window.scrollTo(0, 0))

const emptyText = computed(() => (filter.value === 'fav' ? t('emptyFav') : t('emptyFilter')))

const previewOn = ref(false)
onMounted(async () => {
  initLang()
  // 预览模式：只在开发/预览构建中存在，正式构建会被整段裁掉
  if ((import.meta.env.DEV || import.meta.env.MODE === 'preview') && location.search.includes('preview')) {
    const { installPreview } = await import('./preview.js')
    installPreview()
    previewOn.value = true
  }
  await init()
  // 后台配置：默认语言 / 默认主题 / 背景图（访客本地选择优先）
  initLang(cfgGet('default_language'))
  if (!localStorage.getItem('gp_theme') && cfgGet('preferred_theme') === 'dark') theme.value = 'dark'
})
</script>

<template>
  <div class="shell">
    <header class="bar glass">
      <div class="brand">
        <span class="logo" aria-hidden="true"></span>
        <div>
          <h1>{{ title }}</h1>
          <p>{{ t('sub') }}</p>
        </div>
      </div>
      <div v-if="previewOn" class="pills">
        <span class="pill preview"><i></i>{{ t('preview') }}</span>
      </div>
      <div class="tools">
        <button class="btn" @click="toggleLang">{{ lang === 'zh' ? 'EN' : '中文' }}</button>
        <button class="btn" @click="toggleTheme">{{ theme === 'light' ? t('dark') : t('light') }}</button>
        <a class="btn" href="/admin#/admin">{{ t('admin') }}</a>
      </div>
    </header>

    <p v-if="errorMsg" class="banner bad" role="alert">{{ errorMsg }}</p>
    <p v-if="note" class="banner" role="status">
      {{ note }}
      <button v-if="wsState === 'failed'" class="link" @click="continueWs">{{ t('retry') }}</button>
    </p>

    <main>
      <template v-if="route.name === 'home'">
        <Overview v-if="phase === 'ready' && servers.length" />
        <FilterBar v-if="phase === 'ready' && servers.length" />
        <p v-if="phase === 'loading'" class="hint">{{ t('loading') }}</p>
        <p v-else-if="phase === 'ready' && !servers.length" class="hint">{{ t('empty') }}</p>
        <p v-else-if="phase === 'ready' && !visible.length" class="hint">{{ emptyText }}</p>
        <section class="grid">
          <ServerCard v-for="s in visible" :key="s.key" :item="s" />
        </section>
      </template>
      <ServerDetail v-else />
    </main>

    <footer>
      <a href="https://github.com/huilang-me/CF-Server-Monitor/" target="_blank" rel="noopener" :title="config.version || ''">{{ t('footer') }}</a>
    </footer>

    <div v-if="wsState === 'timeout'" class="modal">
      <div class="dialog glass">
        <p>{{ t('wsTimeout') }}</p>
        <div class="row">
          <button class="btn" @click="wsState = 'paused'">{{ t('stop') }}</button>
          <button class="btn primary" @click="continueWs">{{ t('cont') }}</button>
        </div>
      </div>
    </div>

    <div v-if="turnstile" class="modal">
      <div class="dialog glass">
        <Turnstile :site-key="turnstile.siteKey" @token="turnstile.resolve" />
      </div>
    </div>
  </div>
</template>
