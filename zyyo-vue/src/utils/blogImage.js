/**
 * 博客正文配件的共享工具（详情页编辑 / 新建文章页共用）。
 *
 * 约定：正文里的图片统一包成
 *   <figure data-w="full|wide|half" data-align="center|left|right">
 *     <img src="/uploads/blog/xxx" alt="…" loading="lazy">
 *     <figcaption>图注（可留空）</figcaption>
 *   </figure>
 * 宽度与对齐写在 data-* 属性上，展示样式由页面 CSS 负责，正文本身不塞内联样式，
 * 换主题、换字号都不会把图片尺寸锁死。
 */

export const IMG_WIDTHS = ['full', 'wide', 'half']
export const IMG_ALIGNS = ['left', 'center', 'right']

const ALIGN_LABEL = { left: 'Left', center: 'Center', right: 'Right' }

/** 图片宽度档位对应的 i18n key 后缀（100% / 78% / 50%） */
export const IMG_WIDTH_LABEL = { full: '100%', wide: '78%', half: '50%' }
export const ALIGN_LABEL_KEY = ALIGN_LABEL

/** 生成一个图块 + 尾部空段落的 HTML（保证插完还能接着打字） */
export function figureHtml(url, alt = '') {
  const safeAlt = String(alt || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
  return (
    '<figure data-w="full" data-align="center">' +
    `<img src="${url}" alt="${safeAlt}" loading="lazy">` +
    '<figcaption></figcaption>' +
    '</figure><p><br></p>'
  )
}

/** 保存前清理：去掉空图注、正文尾部的空段落，避免数据库里堆垃圾节点 */
export function cleanContent(html) {
  const tmp = document.createElement('div')
  tmp.innerHTML = html || ''
  tmp.querySelectorAll('figcaption').forEach((fc) => {
    if (!fc.textContent.trim() && !fc.querySelector('img, video')) fc.remove()
  })
  while (
    tmp.lastElementChild &&
    tmp.lastElementChild.tagName === 'P' &&
    !tmp.lastElementChild.textContent.trim() &&
    !tmp.lastElementChild.querySelector('img, video, br + *')
  ) {
    tmp.lastElementChild.remove()
  }
  return tmp.innerHTML
}
