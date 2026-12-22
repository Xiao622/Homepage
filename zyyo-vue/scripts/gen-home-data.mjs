/**
 * 生成首页「首屏数据快照」：public/data/home.json。
 *
 * 由 `npm run build` 的 prebuild 触发，在 gen-feeds 之后运行。
 * 数据只包含首页首屏要用的公开只读接口，失败时保留旧文件，绝不让构建失败。
 *
 * - 接口默认 http://localhost:8080，可用 FEED_API 覆盖
 * - 产物随后由 vite.config.js 里的 inline-home-data 插件内联进 index.html，
 *   首页无需再等 /api 请求即可渲染
 */
import { writeFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const API = (process.env.FEED_API || 'http://localhost:8080').replace(/\/$/, '')
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = resolve(ROOT, 'public', 'data')
const OUT_FILE = resolve(OUT_DIR, 'home.json')

async function get(path, ms = 8000) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch(`${API}${path}`, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = await res.json()
    // 后端统一返回体 { code, message, data }
    if (json && json.code !== 0 && json.code !== 200) throw new Error(`code ${json.code}`)
    return json ? json.data : null
  } finally {
    clearTimeout(timer)
  }
}

const results = await Promise.allSettled([
  get('/api/posts?page=1&pageSize=3'),
  get('/api/notes?order=time'),
  get('/api/photos?limit=5'),
  get('/api/site/marquee-tags'),
])

const pick = (i) => (results[i].status === 'fulfilled' ? results[i].value : null)
const posts = pick(0)
const notes = pick(1)
const photos = pick(2)
const marqueeTags = pick(3)

const okCount = [posts, notes, photos, marqueeTags].filter(Boolean).length

// 全失败时不要覆盖旧快照，避免把线上首页数据清空
if (okCount === 0) {
  console.warn('[gen-home-data] 所有接口都取不到，保留旧快照（如存在）')
  if (!existsSync(OUT_FILE)) {
    mkdirSync(OUT_DIR, { recursive: true })
    writeFileSync(OUT_FILE, JSON.stringify({ generatedAt: new Date().toISOString() }, null, 2) + '\n', 'utf8')
  }
  process.exit(0)
}

// 部分失败时，用旧快照的对应字段补上
let prev = {}
if (existsSync(OUT_FILE)) {
  try {
    prev = JSON.parse(readFileSync(OUT_FILE, 'utf8'))
  } catch {
    prev = {}
  }
}

const payload = {
  generatedAt: new Date().toISOString(),
  posts: posts?.list || prev.posts || [],
  notes: (notes?.list || prev.notes || []).slice(0, 3),
  photos: photos?.list || prev.photos || [],
  marqueeTags: marqueeTags || prev.marqueeTags || [],
}

mkdirSync(OUT_DIR, { recursive: true })
writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2) + '\n', 'utf8')

console.log(
  `[gen-home-data] posts=${payload.posts.length} notes=${payload.notes.length} ` +
    `photos=${payload.photos.length} tags=${payload.marqueeTags.length} → public/data/home.json`,
)
