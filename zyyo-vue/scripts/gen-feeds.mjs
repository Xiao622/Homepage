/**
 * 生成 RSS 与 sitemap。
 *
 * 由 `npm run build` 的 prebuild 自动触发：先从后端读文章列表，再写
 * public/rss.xml 与 public/sitemap.xml，Vite 构建时会一并拷进 dist。
 *
 * - 站点域名默认 fuxiaotian.tech，可用 SITE_URL 覆盖
 * - 接口默认 http://localhost:8080，可用 FEED_API 覆盖
 * - 接口取不到时不覆盖旧文件，只打警告，避免把线上 feed 清空
 */
import { writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SITE = (process.env.SITE_URL || 'https://fuxiaotian.tech').replace(/\/$/, '')
const API = (process.env.FEED_API || 'http://localhost:8080').replace(/\/$/, '')
const OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public')

const SITE_TITLE = 'Leo — notes on code and design'
const SITE_DESC = '慢慢写，慢慢生活。代码、设计与生活的笔记。'
const STATIC_PAGES = ['/', '/blog', '/notes', '/photos', '/music', '/about']

const esc = (s = '') =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** "2026.12.01" → Date（按 +0800 零点） */
function parseDate(str) {
  const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(String(str || '').trim())
  if (!m) return null
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+08:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

async function fetchPosts() {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(`${API}/api/posts?page=1&pageSize=200`, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = await res.json()
    return json?.data?.list || []
  } finally {
    clearTimeout(timer)
  }
}

function buildRss(posts) {
  const items = posts
    .map((p) => {
      const url = `${SITE}/blog/${p.slug}`
      const date = parseDate(p.date)
      return `    <item>
      <title>${esc(p.title)}</title>
      <link>${esc(url)}</link>
      <guid isPermaLink="true">${esc(url)}</guid>
      <pubDate>${date ? date.toUTCString() : ''}</pubDate>
      <description>${esc(p.excerpt || '')}</description>
    </item>`
    })
    .join('\n')

  const last = posts.map((p) => parseDate(p.date)).filter(Boolean).sort((a, b) => b - a)[0]

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(SITE_TITLE)}</title>
    <link>${SITE}/blog</link>
    <description>${esc(SITE_DESC)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${last ? last.toUTCString() : new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`
}

function buildSitemap(posts) {
  const pages = STATIC_PAGES.map(
    (p) => `  <url>
    <loc>${SITE}${p === '/' ? '/' : p}</loc>
    <changefreq>weekly</changefreq>
    <priority>${p === '/' ? '1.0' : '0.7'}</priority>
  </url>`,
  )
  const postUrls = posts.map((p) => {
    const d = parseDate(p.date)
    const lastmod = d ? d.toISOString().slice(0, 10) : ''
    return `  <url>
    <loc>${esc(`${SITE}/blog/${p.slug}`)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ''}
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...pages, ...postUrls].join('\n')}
</urlset>
`
}

try {
  const posts = await fetchPosts()
  writeFileSync(`${OUT_DIR}/rss.xml`, buildRss(posts), 'utf8')
  writeFileSync(`${OUT_DIR}/sitemap.xml`, buildSitemap(posts), 'utf8')
  console.log(`[feeds] rss.xml / sitemap.xml 已更新（${posts.length} 篇文章）`)
} catch (err) {
  const stale = existsSync(`${OUT_DIR}/rss.xml`) && existsSync(`${OUT_DIR}/sitemap.xml`)
  console.warn(
    `[feeds] 读取文章列表失败（${err.message}）${stale ? '，保留上次生成的文件' : '，未生成 feed'}`,
  )
}
