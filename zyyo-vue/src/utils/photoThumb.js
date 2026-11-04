/**
 * 照片缩略图地址 / 加载失败回退。
 *
 * 后端由 tools/make_photo_thumbs.py 预生成 uploads/photos/thumbs/<同名>.jpg：
 * 已按 EXIF Orientation 转正、最长边 1600、体积约为原图 1/20。
 * 缩略图缺失（比如刚上传还没跑脚本）时，img 的 error 事件会把 src 换回原图。
 */

const THUMB_PATTERN = /^((?:https?:\/\/[^/]+)?\/uploads\/photos\/)([^/?#]+)\.(?:jpe?g|png|webp|gif|bmp)$/i

/** 把 /uploads/photos/xxx.jpg 映射成 /uploads/photos/thumbs/xxx.jpg */
export function photoThumb(url) {
  if (!url) return url
  const match = String(url).match(THUMB_PATTERN)
  if (!match) return url
  return `${match[1]}thumbs/${match[2]}.jpg`
}

/** img @error：缩略图 404 时回退到原图（每个元素只回退一次） */
export function onThumbError(event) {
  const el = event && event.target
  if (!el || el.dataset.thumbFallback) return
  el.dataset.thumbFallback = '1'
  if (el.dataset.full) el.src = el.dataset.full
}
