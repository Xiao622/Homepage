/**
 * 相册共享元素过渡（View Transitions API）。
 *
 * 用法：把「旧状态里要保留的元素」交给 morphPhoto，
 * 在 mutate 里改状态，再把「新状态里接棒的元素」给它，
 * 浏览器会在两张快照之间做几何补间，看起来像图片自己飞进了弹窗。
 *
 * 不支持该 API / 用户开启了「减少动效」时，直接执行 mutate，行为与以前一致。
 */
const NAME = 'photo-morph'

export function canMorph() {
  return (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  )
}

/**
 * @param {HTMLElement|null} source 过渡起点（旧状态中带 view-transition-name 的元素）
 * @param {Function} mutate 状态变更，可返回 Promise（DOM 更新完成后才会截图）
 * @param {Function|HTMLElement|null} target 过渡终点（新状态中接棒的元素）
 */
export async function morphPhoto(source, mutate, target) {
  if (!canMorph() || !source) {
    await mutate()
    return
  }

  let to = null
  source.style.viewTransitionName = NAME
  try {
    const vt = document.startViewTransition(async () => {
      // 起点的名字必须先摘掉，否则新旧快照里会有两个同名元素
      source.style.viewTransitionName = ''
      await mutate()
      to = typeof target === 'function' ? target() : target
      if (to) to.style.viewTransitionName = NAME
    })
    await vt.finished
  } catch {
    /* 快速连点导致过渡被打断时，静默降级 */
  } finally {
    source.style.viewTransitionName = ''
    if (to) to.style.viewTransitionName = ''
  }
}
