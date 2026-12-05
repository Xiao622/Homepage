const fs = require('fs')
const path = require('path')

const root = 'C:/Users/Dell/DoubaoWork/chats/2026-09-22/new-chat-1/zyyo-vue'
const work = 'C:/Users/Dell/DoubaoWork/chats/2026-12-05/fontwork'
const fontsDir = path.join(root, 'src/assets/fonts')

// 1. 复制字体文件
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true })
  for (const f of fs.readdirSync(src)) {
    fs.copyFileSync(path.join(src, f), path.join(dst, f))
  }
}
copyDir(path.join(work, 'package/files'), path.join(fontsDir, 'noto-serif-sc'))

const jbmSrc = path.join(work, 'jbm/package/files')
fs.mkdirSync(path.join(fontsDir, 'jetbrains-mono'), { recursive: true })
for (const f of ['jetbrains-mono-latin-wght-normal.woff2', 'jetbrains-mono-latin-ext-wght-normal.woff2']) {
  fs.copyFileSync(path.join(jbmSrc, f), path.join(fontsDir, 'jetbrains-mono', f))
}

// 2. 生成 fonts.css：把 fontsource 的 @font-face 改成本地路径与站点沿用的族名
let css = fs.readFileSync(path.join(work, 'package/index.css'), 'utf8')
css = css
  .replace(/Noto Serif SC Variable/g, 'Noto Serif SC')
  .replace(/\.\/files\//g, './noto-serif-sc/')

let mono = fs.readFileSync(path.join(work, 'jbm/package/wght.css'), 'utf8')
const monoBlocks = mono
  .split('/*')
  .filter((b) => b.includes('latin-wght-normal') || b.includes('latin-ext-wght-normal'))
  .map((b) => '/*' + b)
  .join('')
const monoCss = monoBlocks
  .replace(/JetBrains Mono Variable/g, 'JetBrains Mono')
  .replace(/\.\/files\//g, './jetbrains-mono/')
  .replace(/font-style:\s*normal;/g, 'font-style: normal;')

const header = `/* 字体自托管：思源宋体（可变字重 200–900）+ JetBrains Mono（400–800）
   文件来自 @fontsource-variable 的可变字体包，按 unicode-range 分片，
   浏览器只加载页面实际用到的分片，不依赖外部 CDN。 */\n\n`

fs.writeFileSync(path.join(fontsDir, 'fonts.css'), header + monoCss + '\n' + css, 'utf8')

console.log('fonts copied; css bytes', fs.statSync(path.join(fontsDir, 'fonts.css')).size)
