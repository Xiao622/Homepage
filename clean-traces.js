const fs = require('fs')
const path = require('path')

const root = 'C:/Users/Dell/DoubaoWork/chats/2026-09-22/new-chat-1/zyyo-vue'

const edits = [
  ['package.json', '"description": "Leo.net 的个人站点复刻 · Vue 3 + Vite 前端（预留 Spring Boot 接口层）"',
    '"description": "Leo 个人站点的 Vue 3 + Vite 前端（对接 Spring Boot 接口层）"'],
  ['src/App.vue', ' * 首屏加载动画（复刻源站）：深色遮罩 + “Leo” 大字 + 红色扫描线，',
    ' * 首屏加载动画：深色遮罩 + “Leo” 大字 + 红色扫描线，'],
  ['src/assets/styles/main.css', '   Leo 复刻站 · 全局样式与设计系统', '   Leo 站点 · 全局样式与设计系统'],
  ['src/assets/styles/main.css', '  /* 强调色（源站品牌色） */', '  /* 强调色（站点品牌红） */'],
  ['src/components/common/PlaceholderPhoto.vue', ' * 占位照片组件：相片属于源站作者版权内容，复刻阶段用按分类着色的',
    ' * 占位照片组件：真实相片尚未入库时，用按分类着色的'],
  ['src/data/blog.js', ' * 博客文章 Mock 数据（内容摘自 Leo.net 公开页面，用于前端先行复刻）。',
    ' * 博客文章 Mock 数据（离线开发时使用，真实内容以接口为准）。'],
  ['src/data/blog.js', ' *   excerpt  摘要（复刻中取原文开头）', ' *   excerpt  摘要（离线数据取正文开头）'],
  ['src/data/blog.js', '/** 全站标签云（含文章数）。复刻自 /blog 页 Tags 侧栏。 */',
    '/** 全站标签云（含文章数），与 /blog 页 Tags 侧栏一致。 */'],
  ['src/data/notes.js', ' * 随记（Notes）Mock 数据 —— 一句话式生活记录，摘自 Leo.net/notes。',
    ' * 随记（Notes）Mock 数据 —— 一句话式生活记录，离线开发时使用。'],
  ['src/data/notes.js', 'text: \'新的博客上线到 Leo.net，内部开发了很久终于上线了\',',
    'text: \'新的博客上线了，内部开发了很久终于上线了\',' ],
  ['src/data/photos.js', ' * 真实相片属于站点作者版权内容，复刻中以 SVG 占位图展示结构；',
    ' * 真实相片尚未入库时，用 SVG 占位图展示版式；'],
  ['src/data/site.js', ' * 站点信息 / 关于页 Mock 数据 —— 摘自 Leo.net/about。',
    ' * 站点信息 / 关于页 Mock 数据 —— 离线开发时使用。'],
  ['src/data/site.js', "email: 'mailto:i@Leo.net',", "email: 'mailto:i@example.com',"],
  ['src/data/site.js', "{ label: 'Email', value: 'i@Leo.net', href: 'mailto:i@Leo.net' },",
    "{ label: 'Email', value: 'i@example.com', href: 'mailto:i@example.com' },"],
  ['src/data/tracks.js', ' * 复刻阶段无真实音频源：播放由 useMusicPlayer 模拟进度推进；',
    ' * 离线数据没有音频源：播放由 useMusicPlayer 模拟进度推进；'],
  ['src/components/home/ConsoleCard.vue', ' * 首页 Console 卡：仿终端输出（复刻源站的 "featured" 控制台卡片）。',
    ' * 首页 Console 卡：仿终端输出（站点的 featured 控制台卡片）。'],
  ['src/components/music/MusicPlayer.vue', ' * 结构复刻自源站：状态行（Now Playing / Not Playing）→ 进度条与时间 → 曲目列表。',
    ' * 结构：状态行（Now Playing / Not Playing）→ 进度条与时间 → 曲目列表。'],
  ['src/components/home/NowCard.vue', ' * 首页 Now 卡：实时时钟（复刻源站的金色数字时钟 + 柔和光晕）。',
    ' * 首页 Now 卡：实时时钟（金色数字时钟 + 柔和光晕）。'],
  ['src/components/home/TagMarquee.vue', ' * 首页标签跑马灯（复刻源站 Technology / Design 标签带）。',
    ' * 首页标签跑马灯（Technology / Design 标签带）。'],
]

let changed = 0
for (const [rel, from, to] of edits) {
  const file = path.join(root, rel)
  const text = fs.readFileSync(file, 'utf8')
  if (!text.includes(from)) {
    console.log('MISS', rel, '|', from.slice(0, 40))
    continue
  }
  fs.writeFileSync(file, text.replace(from, to), 'utf8')
  changed += 1
}
console.log('done', changed)
