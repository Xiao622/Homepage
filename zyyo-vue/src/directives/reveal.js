/**
 * v-reveal —— 元素滚入视口时淡入上浮（只触发一次）。
 *
 * 用法：
 *   <section v-reveal>…</section>
 *   <section v-reveal="120">…</section>            // 延迟 120ms
 *   <div v-reveal="{ delay: 60 }">…</div>
 *
 * 约定：
 *  - 只动 opacity / transform，不触发布局，不产生 CLS
 *  - prefers-reduced-motion 或浏览器没有 IntersectionObserver 时直接落到终态
 *  - 触发后立即 disconnect，不持续观察
 */
const REDUCED = '(prefers-reduced-motion: reduce)'

function reduceMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(REDUCED).matches
  )
}

function resolveDelay(value) {
  if (typeof value === 'number') return value
  if (value && typeof value === 'object' && typeof value.delay === 'number') return value.delay
  return 0
}

export const reveal = {
  mounted(el, binding) {
    el.dataset.reveal = ''

    // 减少动效 / 不支持 IO：直接显示，避免内容永远藏着
    if (reduceMotion() || typeof IntersectionObserver === 'undefined') {
      el.classList.add('is-revealed')
      return
    }

    const delay = resolveDelay(binding.value)
    if (delay > 0) el.style.setProperty('--reveal-delay', `${delay}ms`)

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          el.classList.add('is-revealed')
          io.disconnect()
          el._revealObserver = null
        }
      },
      // 露头一点就触发；长列表也不用滚到底才动
      { threshold: 0.01, rootMargin: '0px 0px -6% 0px' },
    )
    io.observe(el)
    el._revealObserver = io
  },

  unmounted(el) {
    if (el._revealObserver) {
      el._revealObserver.disconnect()
      el._revealObserver = null
    }
  },
}
