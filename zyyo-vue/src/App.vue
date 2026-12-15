<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { RouterView } from 'vue-router'
import TopBar from '@/components/layout/TopBar.vue'
import SiteFooter from '@/components/layout/SiteFooter.vue'
import MusicPlayer from '@/components/music/MusicPlayer.vue'
import SnowFall from '@/components/layout/SnowFall.vue'
import { t } from '@/i18n'

/**
 * 首屏加载动画：深色遮罩 + “Leo” 大字 + 红色扫描线。
 * 只在本次会话的第一次进入时播放一次，之后刷新/跳转不再遮挡内容。
 */
const SEEN_KEY = 'leo-loader-seen'

function seenThisSession() {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}

const loading = ref(!seenThisSession())
let timer = null

onMounted(() => {
  if (!loading.value) return
  try {
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* 隐私模式下 sessionStorage 不可用，忽略 */
  }
  timer = setTimeout(() => {
    loading.value = false
  }, 800)
})

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <!-- 键盘用户：第一个 Tab 焦点就是「跳到正文」 -->
  <a class="skip-link" href="#main-content">{{ t('a11y.skip') }}</a>

  <!-- 背景层：呼吸动画只动 transform，不重绘背景图 -->
  <div class="site-bg" aria-hidden="true" />

  <!-- 全站飘雪（减少动效时自动不渲染） -->
  <SnowFall />

  <!-- 首屏 Loader -->
  <Transition name="loader-fade">
    <div v-if="loading" class="loader" aria-hidden="true">
      <div class="loader__word">
        <span v-for="ch in ['L', 'e', 'o']" :key="ch" class="loader__letter">
          {{ ch }}
        </span>
        <span class="loader__scan" />
      </div>
    </div>
  </Transition>

  <TopBar />

  <!-- 页面主体：路由出口 -->
  <main id="main-content" class="app-main" tabindex="-1">
    <RouterView v-slot="{ Component }">
      <Transition name="fade" mode="out-in">
        <component :is="Component" />
      </Transition>
    </RouterView>
  </main>

  <SiteFooter />

  <!-- 音乐播放器抽屉（桌面右滑 / 移动端底部弹层） -->
  <MusicPlayer />
</template>

<style scoped>
.app-main {
  min-height: calc(100vh - 20rem);
}

/* ---------- Loader ---------- */
.loader {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #111111;
}

.loader__word {
  position: relative;
  display: flex;
  font-family: var(--font-serif);
  font-size: clamp(2.6rem, 9vw, 4.4rem);
  font-weight: 600;
  font-style: italic;
  color: #f2fff0;
}

.loader__letter {
  display: inline-block;
  animation: loader-letter 1s cubic-bezier(0.175, 0.885, 0.32, 1.275) both;
}

.loader__letter:nth-child(2) { animation-delay: 0.08s; }
.loader__letter:nth-child(3) { animation-delay: 0.16s; }
.loader__letter:nth-child(4) { animation-delay: 0.24s; }

@keyframes loader-letter {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

/* 红色扫描线 */
.loader__scan {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 1;
  height: 5px;
  width: 100%;
  border-radius: 4px;
  background: #ff8282;
  opacity: 0.9;
  box-shadow: 0 0 18px 4px rgba(255, 130, 130, 0.5);
  animation: scan 1.2s ease-in-out 0.35s 2;
}

.loader-fade-leave-active {
  transition: opacity 0.4s ease;
}
.loader-fade-leave-to {
  opacity: 0;
}
</style>
