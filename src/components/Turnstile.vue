<script setup>
import { onMounted, ref } from 'vue'
import { t } from '../i18n'

const props = defineProps({ siteKey: String })
const emit = defineEmits(['token'])
const box = ref(null)
const failed = ref(false)

function load() {
  if (window.turnstile) return Promise.resolve()
  return new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = res
    s.onerror = () => rej(new Error('turnstile script'))
    document.head.appendChild(s)
  })
}

onMounted(async () => {
  try {
    await load()
    window.turnstile.render(box.value, { sitekey: props.siteKey, callback: (tok) => emit('token', tok) })
  } catch { failed.value = true }
})
</script>

<template>
  <div>
    <p>{{ t('verify') }}</p>
    <div ref="box"></div>
    <p v-if="failed" class="err-text" role="alert">{{ t('verifyFail') }}</p>
  </div>
</template>
