import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'

// 把首页首屏快照（public/data/home.json）内联进 index.html。
// 首屏渲染不再等 /api：HTML 本身就带着最新文章 / 随记 / 照片 / 跑马灯标签，
// 网络再慢也不会出现「骨架屏等 30 秒」。开发环境不注入，保持原有行为。
function inlineHomeData() {
  const file = fileURLToPath(new URL('./public/data/home.json', import.meta.url))
  return {
    name: 'inline-home-data',
    apply: 'build',
    transformIndexHtml(html) {
      if (!existsSync(file)) return html
      try {
        const raw = JSON.parse(readFileSync(file, 'utf8'))
        // 防止内容里出现 </script> 提前闭合标签
        const safe = JSON.stringify(raw).replace(/</g, '\\u003c')
        const tag = `<script>window.__LEO_HOME__=${safe}</script>`
        return html.replace('<script type="module"', `${tag}\n    <script type="module"`)
      } catch (e) {
        console.warn('[inline-home-data] 读取快照失败，跳过注入：', e.message)
        return html
      }
    },
  }
}

// 豆包内置浏览器对「经代理转发的 /api/music 列表 GET 响应」存在挂起 bug（永久 pending），
// 但同一后端响应用 curl 秒回、静态 JSON 却能正常 fetch。
// 因此对 GET /api/music/* 用本中间件在 Node 侧取完整响应后：
//  - 普通请求：以完整响应头回给浏览器（常规 JSON）
//  - jsonp 请求（tracks/jsonp?callback=xxx）：包装成 callback(json) 返回，
//    前端用 script 标签加载（资源通道），彻底绕开 XHR/fetch 挂起。
// 上传（POST multipart）与删除（DELETE）走原 proxy（实测正常），不受影响。
function musicBypass() {
  const BACKEND = 'http://localhost:8080'
  return {
    name: 'music-bypass',
    configureServer(server) {
      server.middlewares.use('/api/music', (req, res, next) => {
        if (req.method !== 'GET') {
          next()
          return
        }
        const isJsonp = req.url.indexOf('jsonp') >= 0
        const cbMatch = req.url.match(/callback=([A-Za-z0-9_]+)/)
        // jsonp 请求打普通 tracks 端点（后端可能未重启、暂无 jsonp 端点），由本中间件负责包装
        const backendPath = isJsonp ? '/tracks' : req.url
        // connect 中间件挂载路径会把 req.url 剥离为挂载点之后的部分（如 /tracks），需手动补回
        const backendUrl = BACKEND + '/api/music' + backendPath
        const proxyReq = http.request(
          backendUrl,
          { method: 'GET' },
          (r) => {
            let body = ''
            r.setEncoding('utf8')
            r.on('data', (c) => {
              body += c
            })
            r.on('end', () => {
              res.statusCode = r.statusCode || 200
              if (isJsonp && cbMatch) {
                body = cbMatch[1] + '(' + body + ')'
                res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
              } else {
                res.setHeader('Content-Type', 'application/json; charset=utf-8')
              }
              // 静态文件风格的完整响应头，与 Vite public 静态 JSON 的响应保持一致
              res.setHeader('Cache-Control', 'no-cache')
              res.setHeader('ETag', '"' + Date.now().toString(36) + '"')
              res.setHeader('Access-Control-Allow-Origin', '*')
              res.setHeader('X-Content-Type-Options', 'nosniff')
              res.setHeader('Content-Length', Buffer.byteLength(body))
              res.end(body)
            })
          },
        )
        proxyReq.on('error', (err) => {
          console.error('[music-bypass] backend request failed:', err.message)
          next()
        })
        proxyReq.end()
      })
    },
  }
}

// 首屏字体预加载（“先备好笔再写字”）。
// 字体按 unicode-range 拆成 100 多片，浏览器要等 CSS 下载完、布局时才发现缺字再去取，
// 在慢链路上就是「先显示系统字体，几秒后才跳成宋体」。
// 这里在构建时按首页实际用到的汉字，算出最值钱的几个分片，直接 <link rel="preload">，
// 让字体请求和 CSS/JS 同时出发；同时固定预载两个拉丁分片（数字、英文、代码用）。
function preloadFonts() {
  const MAX_FACES = 5
  const MAX_BYTES = 460 * 1024

  function parseRanges(text) {
    return text
      .split(',')
      .map((tok) => tok.trim())
      .map((tok) => {
        const m = /^U\+([0-9a-f]+)(?:-([0-9a-f]+))?$/i.exec(tok)
        if (!m) return null
        const start = parseInt(m[1], 16)
        return [start, m[2] ? parseInt(m[2], 16) : start]
      })
      .filter(Boolean)
  }

  return {
    name: 'preload-fonts',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const html = Object.values(bundle).find(
        (f) => f.type === 'asset' && f.fileName.endsWith('.html'),
      )
      if (!html || typeof html.source !== 'string') return

      // 1) 从打包后的 CSS 里还原每个 @font-face 覆盖的码位
      const faces = []
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !file.fileName.endsWith('.css')) continue
        const css = String(file.source)
        const re = /@font-face\{([^}]+)\}/g
        let m
        while ((m = re.exec(css))) {
          const body = m[1]
          const url = /url\(([^)]+)\)/.exec(body)?.[1]?.replace(/["']/g, '')
          const range = /unicode-range:([^;]+)/.exec(body)?.[1]
          if (!url || !range) continue
          const asset = bundle[url.replace(/^\//, '')]
          const bytes = asset && asset.type === 'asset' ? asset.source.byteLength || 0 : 0
          faces.push({ url, ranges: parseRanges(range), bytes })
        }
      }
      if (!faces.length) return

      // 2) 统计首页静态文案里的汉字（取不到就退化成「只预载拉丁」）
      const counts = new Map()
      const cjk = /[\u2e80-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]/gu
      for (const file of Object.values(bundle)) {
        if (file.type !== 'chunk') continue
        if (!/HomeView|index-|SiteHeader|SiteFooter/.test(file.fileName)) continue
        for (const ch of (file.code || '').match(cjk) || []) {
          counts.set(ch, (counts.get(ch) || 0) + 1)
        }
      }
      const chars = [...counts.keys()]
      const totalWeight = chars.reduce((s, ch) => s + counts.get(ch), 0)

      const covers = (face, cp) => face.ranges.some(([a, b]) => cp >= a && cp <= b)

      // 3) 拉丁分片先占两个名额（英文、数字、代码都靠它）
      const selected = []
      for (const face of faces) {
        if (face.bytes > 80 * 1024) continue
        if (!covers(face, 0x41) || !covers(face, 0x61)) continue
        if (selected.some((f) => f.url === face.url)) continue
        selected.push(face)
        if (selected.length >= 2) break
      }

      // 4) 汉字分片按「覆盖的字符权重」贪心取，直到 85% 或名额 / 体积到顶
      // 首屏主标语的字额外加权：它一变字体，整页观感就“跳”一下
      const PRIORITY_TEXT = '慢慢写，慢慢生活'
      const weightOf = (ch) => (PRIORITY_TEXT.includes(ch) ? 20 : 1)
      const scored = faces
        .map((face) => {
          let score = 0
          for (const ch of chars) {
            if (covers(face, ch.codePointAt(0))) score += counts.get(ch) * weightOf(ch)
          }
          return { face, score }
        })
        .filter((x) => x.score > 0 && x.face.bytes <= 110 * 1024)
        .sort((a, b) => b.score - a.score)

      const covered = new Set()
      let bytes = selected.reduce((s, f) => s + f.bytes, 0)
      for (const { face } of scored) {
        if (selected.length >= 2 + MAX_FACES) break
        if (bytes + face.bytes > MAX_BYTES) continue
        if (selected.some((f) => f.url === face.url)) continue
        selected.push(face)
        bytes += face.bytes
        for (const ch of chars) {
          if (covers(face, ch.codePointAt(0))) covered.add(ch)
        }
        const coveredWeight = [...covered].reduce((s, ch) => s + counts.get(ch), 0)
        if (totalWeight && coveredWeight / totalWeight >= 0.85) break
      }

      if (!selected.length) return
      // 主标语的字必须备齐：贪心按词频会漏掉“慢”这种只出现两三次、但在标题里的字
      for (const ch of PRIORITY_TEXT) {
        if (covered.has(ch)) continue
        const face = faces.find(
          (f) => covers(f, ch.codePointAt(0)) && !selected.some((s) => s.url === f.url),
        )
        if (face && bytes + face.bytes <= MAX_BYTES + 120 * 1024) {
          selected.push(face)
          bytes += face.bytes
          covered.add(ch)
        }
      }
      // 标题 / 导航要用的分片优先，其余分片让一让 JS，别在慢链路上互相抢带宽
      const heroUrls = new Set(
        selected
          .filter(
            (f) =>
              covers(f, 0x41) ||
              [...PRIORITY_TEXT].some((ch) => covers(f, ch.codePointAt(0))),
          )
          .map((f) => f.url),
      )
      const links = selected
        .map(
          (f) =>
            `    <link rel="preload" as="font" type="font/woff2" crossorigin${
              heroUrls.has(f.url) ? '' : ' fetchpriority="low"'
            } href="${f.url}" />`,
        )
        .join('\n')
      html.source = html.source.replace('</head>', `${links}\n  </head>`)
      const kb = Math.round(bytes / 1024)
      const coveredPct = totalWeight
        ? Math.round(
            ([...covered].reduce((s, ch) => s + counts.get(ch), 0) / totalWeight) * 100,
          )
        : 0
      console.log(
        `[preload-fonts] 预载 ${selected.length} 个分片 / ${kb} KB，覆盖首页汉字 ${coveredPct}%`,
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), musicBypass(), inlineHomeData(), preloadFonts()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 5173,
    // 开发代理：/api 前缀的请求转发到本地 Spring Boot 后端
    // 后端启动后按需调整 target；开启代理后前端 axios 无需关心跨域
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        // 若后端本身不带 /api 前缀，可放开下面这行去掉前缀
        // rewrite: (path) => path.replace(/^\/api/, ''),
      },
      // 照片静态访问：/uploads 前缀转发到后端，由 PhotoController 回放文件
      '/uploads': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
})
