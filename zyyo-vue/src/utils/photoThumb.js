/**
 * 照片地址分档 + 加载失败回退。
 *
 * 后端由 tools/make_photo_thumbs.py 预生成两档（同一次读图出两份）：
 *   uploads/photos/thumbs-sm/<同名>.jpg  最长边 480、q76，约 20–40KB —— 网格「样张」
 *   uploads/photos/thumbs/<同名>.jpg     最长边 1600、q82，约 200KB  —— 灯箱大图
 * 原图（uploads/photos/<同名>.jpg，单张 4MB 上下）只在点“下载”时取。
 *
 * 线上这两档都随 Pages 一起发布，走 /media/... 由 CDN 直接给（不再经 /uploads 的 302 回源 ECS）；
 * 本地开发没有 /media，走 Vite 代理的 /uploads。
 *
 * 回退顺序：样张 → 1600 → 原图。刚上传还没跑脚本时前两档都可能是 404，
 * 模板里给 img 配上 data-md / data-full，错误处理会按顺序换源，全失败才标记破损。
 */

const PHOTO_PATH =
  /^(?:https?:\/\/[^/]+)?\/(?:uploads|media)\/photos\/(?:thumbs-sm\/|thumbs\/)?([^/?#]+)\.(?:jpe?g|png|webp|gif|bmp)$/i

function isLocalHost() {
  if (typeof location === 'undefined') return false
  return /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname)
}

// 开发环境或本机预览走本地后端；线上走 Pages 的 /media
const BASE = import.meta.env.DEV || isLocalHost() ? '/uploads' : '/media'

function stemOf(url) {
  const m = String(url || '').match(PHOTO_PATH)
  return m ? m[1] : null
}

/** 网格用：480 样张 */
export function photoSmall(url) {
  const stem = stemOf(url)
  return stem ? `${BASE}/photos/thumbs-sm/${stem}.jpg` : url
}

/** 灯箱用：1600 大图 */
export function photoThumb(url) {
  const stem = stemOf(url)
  return stem ? `${BASE}/photos/thumbs/${stem}.jpg` : url
}

/** 原图：保持数据库里的地址（/uploads/... 由后端回放） */
export function photoFull(url) {
  return url
}

/**
 * img @error：按 data 里给的阶梯依次换源，走到底才标记破损。
 * 模板约定：:src=photoSmall(...) :data-md=photoThumb(...) :data-full=p.url
 */
export function onThumbError(event) {
  const el = event && event.target
  if (!el) return
  const steps = [el.dataset.md, el.dataset.full].filter(Boolean)
  const idx = Number(el.dataset.photoStep || 0)
  if (idx < steps.length) {
    el.dataset.photoStep = String(idx + 1)
    const next = steps[idx]
    if (next && next !== el.getAttribute('src')) {
      el.src = next
      return
    }
  }
  el.dataset.broken = '1'
}
