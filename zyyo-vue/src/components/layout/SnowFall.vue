<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 全站飘雪：一块固定的 canvas，用一百来个圆点模拟。
 *
 * 几条刻意为之的约束：
 *  - pointer-events: none，绝不挡点击
 *  - 只在页面可见时跑（visibilitychange），后台不烧 CPU
 *  - 系统开了「减少动效」就完全不渲染
 *  - 画布按 CSS 像素绘制（不乘 devicePixelRatio），边缘略柔和，也省一半填充开销
 *  - 颜色跟随主题：深色用白，浅色用偏冷的灰蓝，否则白点落在浅底上根本看不见
 */
const enabled = ref(false)
const canvasRef = ref(null)

let ctx = null
let raf = 0
let width = 0
let height = 0
let last = 0
let flakes = []
let themeObserver = null
let ink = 'rgba(255, 255, 255,'

function themeInk() {
  return document.documentElement.dataset.theme === 'light'
    ? 'rgba(96, 112, 140,'
    : 'rgba(255, 255, 255,'
}

function makeFlakes() {
  const count = Math.round(Math.min(170, Math.max(40, width / 9)))
  flakes = Array.from({ length: count }, () => {
    const near = Math.random() < 0.18 // 少部分“近景”雪片：更大更亮更快
    const r = near ? 2.1 + Math.random() * 1.3 : 0.9 + Math.random() * 1.7
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      r,
      vy: 8 + r * 12 + Math.random() * 16, // px / 秒
      amp: 4 + Math.random() * 18,
      speed: 0.2 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      alpha: near ? 0.5 + Math.random() * 0.28 : 0.2 + Math.random() * 0.4,
    }
  })
}

function resize() {
  const el = canvasRef.value
  if (!el) return
  width = window.innerWidth
  height = window.innerHeight
  el.width = width
  el.height = height
  const context = el.getContext('2d')
  if (!context) return
  ctx = context
  makeFlakes()
}

function frame(ts) {
  raf = requestAnimationFrame(frame)
  if (!ctx) return
  if (!last) last = ts
  const dt = Math.min(0.05, (ts - last) / 1000)
  last = ts
  const t = ts / 1000
  const wind = Math.sin(t / 9) * 8 // 缓慢左右飘的风

  ctx.clearRect(0, 0, width, height)
  for (const f of flakes) {
    f.y += f.vy * dt
    f.x += wind * dt
    if (f.y > height + 6) {
      f.y = -6
      f.x = Math.random() * width
    }
    if (f.x < -12) f.x = width + 12
    else if (f.x > width + 12) f.x = -12

    const x = f.x + Math.sin(t * f.speed + f.phase) * f.amp
    ctx.beginPath()
    ctx.fillStyle = `${ink}${f.alpha})`
    ctx.arc(x, f.y, f.r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function start() {
  if (!raf && ctx) {
    last = 0
    raf = requestAnimationFrame(frame)
  }
}

function stop() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}

function onVisibility() {
  if (document.hidden) stop()
  else start()
}

function onResize() {
  resize()
}

onMounted(() => {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (reduce) return
  enabled.value = true
  // 等 canvas 真正挂上再初始化
  requestAnimationFrame(() => {
    resize()
    ink = themeInk()
    start()
  })
  window.addEventListener('resize', onResize)
  document.addEventListener('visibilitychange', onVisibility)

  themeObserver = new MutationObserver(() => {
    ink = themeInk()
  })
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
})

onBeforeUnmount(() => {
  stop()
  window.removeEventListener('resize', onResize)
  document.removeEventListener('visibilitychange', onVisibility)
  if (themeObserver) themeObserver.disconnect()
})
</script>

<template>
  <canvas v-if="enabled" ref="canvasRef" class="snow" aria-hidden="true" />
</template>

<style scoped>
.snow {
  position: fixed;
  inset: 0;
  z-index: 2;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
