<script setup>
import { computed, ref, onMounted } from 'vue'
import { t, locale } from '@/i18n'
import { blogApi } from '@/api'

/**
 * 关于页：个人介绍、联系方式、数据、博客历史、技术栈、个人特点、开源项目、关于小站。
 * 桌面端右侧提供目录（TOC）锚点跳转。
 * 所有文字为前端固定文案，随右上角语言切换（zh / en）。
 * 联系方式：GitHub 直接外链；Email 弹出发件邮箱弹窗；QQ / 微信 弹出二维码图片。
 */
const toc = computed(() => t('about.toc'))
const about = computed(() => t('about'))
const statusText = (s) => {
  const map = t('about.statusText')
  return (map && map[s]) || s
}

/** 真实文章总数（发给 /api/posts 的 total）；取不到时用文案里的默认值 */
const postTotal = ref(null)
onMounted(async () => {
  try {
    const data = await blogApi.getPosts({ page: 1, pageSize: 1 })
    if (typeof data?.total === 'number') postTotal.value = data.total
  } catch {
    /* 接口不可用时保持默认文案 */
  }
})

/**
 * 「一点数据」前两项跟真实数据走：
 * 文章数 = 接口 total；写作年数 = 当前年份 - 2022（建站年份）。
 */
const stats = computed(() =>
  (about.value.stats || []).map((s, i) => {
    if (i === 0 && postTotal.value !== null) {
      return { ...s, value: String(postTotal.value) }
    }
    if (i === 1) {
      const years = Math.max(1, new Date().getFullYear() - 2022)
      return { ...s, value: locale.value === 'en' ? `${years} yrs` : `${years} 年` }
    }
    return s
  }),
)

/** 技术栈：每组一行，组内平均熟练度 + 可展开的逐项明细 */
const skillRows = computed(() =>
  (about.value.skillGroups || []).map((g) => {
    const items = g.items || []
    const total = items.reduce((sum, s) => sum + s.level, 0)
    return { title: g.title, items, avg: items.length ? Math.round(total / items.length) : 0 }
  }),
)

/** 分组配色已改为单一强调色，见样式中的 --accent */

/** 当前展开的分组索引，同一时间只允许一个（用索引以兼容中英切换） */
const openSkill = ref(-1)
function toggleSkill(index) {
  openSkill.value = openSkill.value === index ? -1 : index
}

/** 联系方式弹窗（mailto 弹窗 / 图片弹窗），null 表示关闭 */
const contactModal = ref(null)
const copied = ref(false)

function openContact(c) {
  if (c.type === 'link') {
    window.open(c.href, '_blank', 'noopener')
    return
  }
  copied.value = false
  contactModal.value = c
}

async function copyEmail(v) {
  try {
    await navigator.clipboard.writeText(v)
    copied.value = true
  } catch {
    /* 剪贴板不可用时保持原样 */
  }
}
</script>

<template>
  <div class="container page">
    <header class="page-header">
      <h1>{{ about.title }}</h1>
      <p class="sub">{{ about.sub }}</p>
    </header>

    <div class="about-layout">
      <!-- 主体 -->
      <div class="about-main">
        <!-- 简介 -->
        <section id="intro" class="about-intro card card-pad">
          <p class="serif">{{ about.intro }}</p>
          <div class="contact-line">
            <button
              v-for="(c, i) in about.contacts"
              :key="c.label + i"
              class="contact-chip"
              @click="openContact(c)"
            >
              <span>{{ c.label }}</span>
              <span class="mono">{{ c.value }}</span>
            </button>
          </div>
        </section>

        <!-- 一点数据 -->
        <section id="stats" v-reveal class="about-sec">
          <h2 class="about-h2 serif">{{ about.statsTitle }}</h2>
          <div class="stats-grid">
            <div v-for="(s, i) in stats" :key="s.label + i" class="stat card card-pad">
              <span class="stat__value serif">{{ s.value }}</span>
              <span class="stat__label">{{ s.label }}</span>
            </div>
          </div>
        </section>

        <!-- 博客历史 -->
        <section id="history" v-reveal class="about-sec">
          <h2 class="about-h2 serif">{{ about.historyTitle }}</h2>
          <p class="about-desc">{{ about.historyDesc }}</p>
          <div class="history">
            <div
              v-for="(h, i) in about.history"
              :key="h.year + i"
              class="history__item"
            >
              <span class="history__year mono">{{ h.year }}</span>
              <div class="history__card card card-pad">
                <h3 class="history__title serif">{{ i + 1 }} · {{ h.title }}</h3>
                <p class="history__text">{{ h.text }}</p>
              </div>
            </div>
          </div>
        </section>

        <!-- 技术栈 -->
        <section id="skills" v-reveal class="about-sec">
          <h2 class="about-h2 serif">{{ about.skillsTitle }}</h2>
          <p class="about-desc">{{ about.skillsDesc }}</p>
          <div class="skills-list card">
            <div
              v-for="(g, i) in skillRows"
              :key="g.title"
              class="skill-row"
              :class="{ 'is-open': openSkill === i }"
            >
              <button
                type="button"
                class="skill-row__head"
                :aria-expanded="openSkill === i"
                :aria-controls="`skills-panel-${i}`"
                @click="toggleSkill(i)"
              >
                <span class="skill-row__top">
                  <span class="skill-row__name">{{ g.title }}</span>
                  <span class="skill-row__meta">
                    <span class="skill-row__pct mono">{{ g.avg }}%</span>
                    <span class="skill-row__chev" aria-hidden="true" />
                  </span>
                </span>
                <span class="skill-row__track" aria-hidden="true">
                  <span class="skill-row__fill" :style="{ width: `${g.avg}%` }" />
                </span>
              </button>
              <div :id="`skills-panel-${i}`" class="skill-row__panel">
                <div class="skill-row__panel-inner">
                  <div class="skill-lines">
                    <div v-for="(s, k) in g.items" :key="s.name + k" class="skill-line">
                      <div class="skill-line__head">
                        <span class="skill-line__name">{{ s.name }}</span>
                        <span class="skill-line__pct mono">{{ s.level }}%</span>
                      </div>
                      <div class="skill-line__track">
                        <span class="skill-line__fill" :style="{ width: `${s.level}%` }" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- 个人特点 -->
        <section id="traits" class="about-sec">
          <h2 class="about-h2 serif">{{ about.traitsTitle }}</h2>
          <div class="traits-grid">
            <div
              v-for="(trait, i) in about.traits"
              :key="trait.title + i"
              class="trait card card-pad"
            >
              <span class="trait__num mono">{{ i + 1 }}</span>
              <h3 class="trait__title serif">{{ trait.title }}</h3>
              <p class="trait__text">{{ trait.text }}</p>
            </div>
          </div>
        </section>

        <!-- 开源项目 -->
        <section id="projects" class="about-sec">
          <h2 class="about-h2 serif">{{ about.projectsTitle }}</h2>
          <p class="about-desc">{{ about.projectsDesc }}</p>
          <div class="project-list">
            <a
              v-for="(p, i) in about.projects"
              :key="p.name + i"
              class="project card card-pad"
              :href="p.href || '#'"
              target="_blank"
              rel="noopener"
            >
              <div class="project__head">
                <span class="project__name mono">{{ p.name }}</span>
                <span class="project__status" :class="`project__status--${p.status}`">
                  {{ statusText(p.status) }}
                </span>
              </div>
              <p class="project__desc">{{ p.desc }}</p>
              <div class="project__tags">
                <span v-for="tag in p.tags" :key="tag" class="tag">{{ tag }}</span>
              </div>
            </a>
          </div>
        </section>

        <!-- 关于小站 -->
        <section id="features" class="about-sec">
          <h2 class="about-h2 serif">{{ about.featuresTitle }}</h2>
          <div class="feature-grid">
            <div
              v-for="(f, i) in about.features"
              :key="f.title + i"
              class="feature card card-pad"
            >
              <span class="feature__icon" aria-hidden="true">{{ f.icon }}</span>
              <h3 class="feature__title serif">{{ f.title }}</h3>
              <p class="feature__text">{{ f.text }}</p>
            </div>
          </div>
        </section>

        <!-- 一句话 -->
        <section id="closing" class="about-sec">
          <blockquote class="closing card card-pad">
            <p class="closing__text serif">「{{ about.closing }}」</p>
            <p class="closing__motto serif">{{ about.motto }}</p>
            <cite>{{ about.mottoOrigin }}</cite>
          </blockquote>
        </section>
      </div>

      <!-- 目录（桌面端） -->
      <aside class="about-toc">
        <nav class="card card-pad toc">
          <p class="toc__title serif">{{ t('blog.onThisPage') }}</p>
          <a
            v-for="entry in toc"
            :key="entry.id"
            :href="`#${entry.id}`"
            class="toc__link"
          >
            {{ entry.label }}
          </a>
        </nav>
      </aside>
    </div>

    <!-- 联系方式弹窗（邮件 / 二维码） -->
    <Teleport to="body">
      <div
        v-if="contactModal"
        class="contact-modal"
        role="dialog"
        aria-modal="true"
        @click.self="contactModal = null"
      >
        <div class="contact-modal__box card">
          <button
            class="contact-modal__close"
            :aria-label="about.contactModal.close"
            @click="contactModal = null"
          >✕</button>

          <!-- 邮件弹窗 -->
          <template v-if="contactModal.type === 'mailto'">
            <h3 class="contact-modal__title serif">{{ about.contactModal.mailTitle }}</h3>
            <p class="contact-modal__line">
              {{ about.contactModal.from }}：<span class="mono">{{ contactModal.value }}</span>
            </p>
            <p class="contact-modal__hint">{{ about.contactModal.mailHint }}</p>
            <button class="contact-modal__copy" @click="copyEmail(contactModal.value)">
              {{ copied ? about.contactModal.copied : about.contactModal.copy }}
            </button>
          </template>

          <!-- 二维码弹窗 -->
          <template v-else>
            <h3 class="contact-modal__title serif">{{ contactModal.label }}</h3>
            <img
              class="contact-modal__img"
              :src="contactModal.img"
              :alt="contactModal.label"
            />
          </template>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.about-layout {
  display: grid;
  gap: 2rem;
}
@media (min-width: 960px) {
  .about-layout {
    grid-template-columns: minmax(0, 1fr) 12.5rem;
  }
}

.about-main {
  display: flex;
  flex-direction: column;
  gap: 2.4rem;
  min-width: 0;
}

/* ---------- 简介 ---------- */
.about-intro p {
  margin: 0 0 1.1rem;
  font-size: 1.05rem;
  line-height: 1.9;
  color: var(--text);
}
.contact-line {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.contact-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.42rem 0.9rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  font-size: 0.85rem;
  font-family: inherit;
  cursor: pointer;
  color: var(--muted);
  transition: border-color 0.2s ease, color 0.2s ease;
}
.contact-chip:hover { border-color: var(--accent); color: var(--accent); }

/* ---------- 联系方式弹窗 ---------- */
.contact-modal {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.2rem;
  background: rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(3px);
}
.contact-modal__box {
  position: relative;
  width: min(92vw, 26rem);
  padding: 1.6rem 1.5rem;
  text-align: center;
}
.contact-modal__close {
  position: absolute;
  top: 0.6rem;
  right: 0.75rem;
  border: 0;
  background: none;
  font-size: 1rem;
  line-height: 1;
  cursor: pointer;
  color: var(--faint);
  transition: color 0.2s ease;
}
.contact-modal__close:hover { color: var(--accent); }
.contact-modal__title {
  margin: 0 0 0.8rem;
  font-size: 1.25rem;
  font-weight: 600;
}
.contact-modal__line {
  margin: 0 0 0.6rem;
  font-size: 0.95rem;
  color: var(--text);
}
.contact-modal__hint {
  margin: 0 0 1rem;
  font-size: 0.85rem;
  color: var(--muted);
}
.contact-modal__copy {
  border: 1px solid var(--card-border);
  border-radius: 999px;
  padding: 0.45rem 1.1rem;
  background: var(--card-bg);
  font-size: 0.85rem;
  font-family: inherit;
  cursor: pointer;
  color: var(--accent);
  transition: border-color 0.2s ease, background 0.2s ease;
}
.contact-modal__copy:hover { border-color: var(--accent); }
.contact-modal__img {
  display: block;
  width: 100%;
  max-width: 16rem;
  margin: 0 auto;
  border-radius: 0.6rem;
}

/* ---------- 通用小节 ---------- */
.about-sec { scroll-margin-top: 5.5rem; }
.about-h2 {
  margin: 0 0 0.7rem;
  font-size: 1.4rem;
  font-weight: 600;
}
.about-desc {
  color: var(--muted);
  font-size: 0.93rem;
  line-height: 1.8;
  margin-bottom: 1.1rem;
}

/* ---------- 数据 ---------- */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.8rem;
}
@media (min-width: 640px) {
  .stats-grid { grid-template-columns: repeat(4, 1fr); }
}
.stat { text-align: center; }
.stat__value {
  display: block;
  font-size: 1.7rem;
  font-weight: 600;
  color: var(--accent);
}
.stat__label {
  font-size: 0.82rem;
  color: var(--faint);
}

/* ---------- 历史 ---------- */
.history {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}
.history__item {
  display: flex;
  align-items: flex-start;
  gap: 1.1rem;
}
.history__year {
  flex: none;
  width: 3.4rem;
  padding-top: 0.95rem;
  font-size: 0.8rem;
  color: var(--faint);
  text-align: right;
}
.history__card { flex: 1; }
.history__title {
  margin: 0 0 0.3rem;
  font-size: 1.02rem;
}
.history__text {
  margin: 0;
  font-size: 0.9rem;
  color: var(--muted);
  line-height: 1.75;
}

/* ---------- 技术栈 ---------- */
.skills-list {
  display: flex;
  flex-direction: column;
  padding: 0.55rem 1.25rem 0.9rem;
}
.skill-row {
  border-bottom: 1px solid var(--card-border);
}
.skill-row:last-child { border-bottom: 0; }
.skill-row__head {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  width: 100%;
  padding: 1rem 0 0.85rem;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.skill-row__head:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
  border-radius: 0.35rem;
}
.skill-row__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.9rem;
}
.skill-row__name {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--card-text);
  transition: color 0.2s ease;
}
.skill-row__head:hover .skill-row__name { color: var(--accent); }
.skill-row__meta {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0.62rem;
}
.skill-row__pct {
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--faint);
}
.skill-row__chev {
  width: 0.44rem;
  height: 0.44rem;
  border-right: 1.5px solid var(--faint);
  border-bottom: 1.5px solid var(--faint);
  transform: rotate(45deg) translateY(-2px);
  transition: transform 0.3s ease, border-color 0.2s ease;
}
.skill-row.is-open .skill-row__chev {
  transform: rotate(225deg) translateY(-1px);
  border-color: var(--accent);
}
.skill-row__track {
  display: block;
  height: 8px;
  border-radius: 999px;
  background: var(--card-border);
  overflow: hidden;
}
.skill-row__fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
  transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1);
}
.skill-row__panel {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.36s cubic-bezier(0.22, 1, 0.36, 1);
}
.skill-row.is-open .skill-row__panel { grid-template-rows: 1fr; }
.skill-row__panel-inner {
  min-height: 0;
  overflow: hidden;
}
.skill-lines {
  display: flex;
  flex-direction: column;
  gap: 0.72rem;
  padding: 0.15rem 0 1.05rem 0.9rem;
  border-left: 2px solid color-mix(in srgb, #c9a882 55%, transparent);
}
.skill-line__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.8rem;
  margin-bottom: 0.3rem;
}
.skill-line__name {
  font-size: 0.85rem;
  color: var(--muted);
}
.skill-line__pct {
  font-size: 0.72rem;
  color: var(--faint);
}
.skill-line__track {
  height: 5px;
  border-radius: 999px;
  background: var(--card-border);
  overflow: hidden;
}
.skill-line__fill {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: #c9a882;
}

/* ---------- 个人特点 ---------- */
.traits-grid {
  display: grid;
  gap: 0.8rem;
  grid-template-columns: 1fr;
}
@media (min-width: 700px) {
  .traits-grid { grid-template-columns: repeat(3, 1fr); }
}
.trait__num {
  font-size: 0.78rem;
  color: var(--faint);
}
.trait__title {
  margin: 0.3rem 0 0.35rem;
  font-size: 1.05rem;
}
.trait__text {
  margin: 0;
  font-size: 0.88rem;
  color: var(--muted);
  line-height: 1.7;
}

/* ---------- 项目 ---------- */
.project-list {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}
.project {
  display: block;
  transition: border-color 0.2s ease, transform 0.2s ease;
}
.project:hover { border-color: var(--card-border-hover); transform: translateY(-1px); }
.project__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  margin-bottom: 0.3rem;
}
.project__name {
  font-size: 0.92rem;
  color: var(--text);
}
.project__status {
  flex: none;
  font-size: 0.72rem;
  padding: 0.12rem 0.55rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  color: var(--faint);
}
.project__status--stable { color: #34d399; border-color: rgba(52, 211, 153, 0.4); }
.project__status--active { color: #fbbf24; border-color: rgba(251, 191, 36, 0.4); }
.project__status--demo { color: var(--faint); }
.project__desc {
  margin: 0 0 0.6rem;
  font-size: 0.88rem;
  color: var(--muted);
  line-height: 1.7;
}
.project__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

/* ---------- 功能点 ---------- */
.feature-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.8rem;
}
@media (min-width: 640px) {
  .feature-grid { grid-template-columns: repeat(2, 1fr); }
}
.feature__icon { font-size: 1.2rem; }
.feature__title { margin: 0.3rem 0 0.3rem; font-size: 1rem; }
.feature__text { margin: 0; font-size: 0.85rem; color: var(--muted); }

/* ---------- 一句话 ---------- */
.closing {
  background: linear-gradient(160deg, var(--accent-soft), transparent 70%);
  border-color: var(--accent-soft);
}
.closing__text {
  margin: 0 0 0.8rem;
  font-size: 1.1rem;
  line-height: 1.8;
}
.closing__motto {
  margin: 0 0 0.4rem;
  font-size: 0.95rem;
  color: var(--muted);
}
.closing cite {
  font-style: normal;
  font-size: 0.82rem;
  color: var(--faint);
}

/* ---------- 目录 ---------- */
.about-toc { display: none; }
@media (min-width: 960px) {
  .about-toc { display: block; }
  .toc {
    position: sticky;
    top: 5.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
}
.toc__title {
  margin: 0 0 0.4rem;
  font-size: 0.95rem;
  font-weight: 600;
}
.toc__link {
  font-size: 0.84rem;
  color: var(--muted);
  padding: 0.15rem 0;
  transition: color 0.2s ease;
}
.toc__link:hover { color: var(--accent); }
</style>