/**
 * 首页首屏快照读取。
 *
 * 构建时由 vite.config.js 的 inline-home-data 插件把 public/data/home.json
 * 内联成 index.html 里的 window.__LEO_HOME__，所以这里是同步读，不发请求。
 * 开发环境（vite dev）不注入，返回 null，组件行为与原来一致。
 */
export function getStaticHome() {
  if (typeof window === 'undefined') return null
  const data = window.__LEO_HOME__
  if (!data || typeof data !== 'object') return null
  return data
}
