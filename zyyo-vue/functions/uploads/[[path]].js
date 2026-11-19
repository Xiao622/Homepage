// Cloudflare Pages Function：/uploads/* 请求处理
// - photos/music/covers → 302 到同源 /media/*（Pages 静态 CDN，走 CF 边缘，国内外均可访问）
// - models → 代理到 API_ORIGIN（cloudflared 隧道 → ECS 8080，绕开阿里云未备案拦截）
// 保持 DB 里的 /uploads/... 相对路径不变，前端零改动。
export async function onRequest(context) {
  const url = new URL(context.request.url)
  const p = url.pathname

  if (p.startsWith('/uploads/models/')) {
    const origin = context.env.API_ORIGIN
    if (!origin) return new Response('API_ORIGIN missing', { status: 500 })
    const target = origin + p + url.search
    let resp = null
    try {
      resp = await fetch(target)
    } catch (e) {
      try {
        resp = await fetch(target) // 隧道偶发断连，重试一次
      } catch (e2) {
        return new Response('origin error: ' + e2.message, { status: 502 })
      }
    }
    const headers = new Headers(resp.headers)
    headers.set('Cache-Control', 'public, max-age=86400')
    return new Response(resp.body, { status: resp.status, headers })
  }

  // photos / music / covers → 同源 /media 静态
  // MEDIA_VERSION：媒体内容更新后手动递增，强制所有访客绕过旧缓存拿到新文件
  const MEDIA_VERSION = '20261104a'
  const media = '/media' + p.slice('/uploads'.length) + '?v=' + MEDIA_VERSION
  return new Response(null, {
    status: 302,
    headers: { Location: media, 'Cache-Control': 'no-store' },
  })
}
