import { ref } from 'vue'

/**
 * 主题状态（模块级单例）：dark / light。
 *
 * 规则：
 *  - 用户手动切换过 → 写入 localStorage，之后不再跟随系统
 *  - 没切换过 → 跟随系统 prefers-color-scheme，且随系统设置变化实时切换
 *  - 首屏由 index.html 的内联脚本提前写好 data-theme，避免浅色用户先闪一帧黑底
 */
const THEME_KEY = 'Leo-theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

/** 用户明确选过的主题；没有就返回 null */
function stored() {
  try {
    const v = localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

function systemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark'
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

const theme = ref(stored() || systemTheme())

function apply() {
  document.documentElement.dataset.theme = theme.value
}

/** 只有用户主动选择才落盘 */
function remember(value) {
  try {
    localStorage.setItem(THEME_KEY, value)
  } catch {
    /* 隐私模式忽略 */
  }
}

function set(value) {
  theme.value = value === 'light' ? 'light' : 'dark'
  remember(theme.value)
  apply()
}

function toggle() {
  set(theme.value === 'dark' ? 'light' : 'dark')
}

/* 从未手动选择时，跟随系统设置变化 */
if (typeof window !== 'undefined' && window.matchMedia) {
  const mq = window.matchMedia(DARK_QUERY)
  const onChange = (event) => {
    if (stored()) return
    theme.value = event.matches ? 'dark' : 'light'
    apply()
  }
  if (mq.addEventListener) mq.addEventListener('change', onChange)
  else if (mq.addListener) mq.addListener(onChange)
}

apply()

export function useTheme() {
  return { theme, toggle, set }
}
