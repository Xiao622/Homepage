<script setup>
import { ref, onMounted } from 'vue'
import { siteApi } from '@/api'
import { getStaticHome } from '@/api/staticHome'

/**
 * 首页标签跑马灯（Technology / Design 标签带）。
 * 两组完全相同的内容首尾相接，位移 -50% 正好等于一组宽度，循环无缝。
 * 容器固定宽度 + 强制裁剪（overflow/contain），标签再长也不会撑开页面。
 */
const DEFAULT_TAGS = ['TypeScript', 'React', 'Astro', 'Tailwind', 'Node.js', 'Git', 'Docker', 'REST', 'Figma', 'Typography', 'Color', 'Terminal', 'Writing', 'Running']

const boot = getStaticHome()
const tags = ref(boot?.marqueeTags?.length ? boot.marqueeTags : DEFAULT_TAGS)

onMounted(async () => {
  try {
    const list = await siteApi.getMarqueeTags()
    if (Array.isArray(list) && list.length) tags.value = list
  } catch {
    /* 使用首屏快照或默认标签 */
  }
})
</script>

<template>
  <div class="marquee" aria-hidden="true">
    <div class="marquee__track">
      <div v-for="g in 2" :key="`group-${g}`" class="marquee__group">
        <span v-for="(t, i) in tags" :key="`${g}-${t}-${i}`" class="marquee__tag serif">
          {{ t }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.marquee {
  width: 100%;
  max-width: 100%;
  overflow: hidden;
  /* 强制裁剪并把绘制限制在本元素内：内容再长也不会影响页面宽度 */
  contain: paint;
  border-block: 1px solid var(--card-border);
  padding-block: 0.85rem;
  margin-block: 1.6rem 0.4rem;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent);
  mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent);
}

.marquee__track {
  display: flex;
  width: max-content;
  will-change: transform;
  animation: marquee 26s linear infinite;
}
.marquee:hover .marquee__track {
  animation-play-state: paused;
}

/* 每组内部用 gap 排布，结尾补同样的间距，保证组宽 = 一组完整内容 */
.marquee__group {
  display: flex;
  gap: 2.2rem;
  padding-right: 2.2rem;
}

.marquee__tag {
  font-size: 1.05rem;
  font-style: italic;
  color: var(--faint);
  white-space: nowrap;
  transition: color 0.2s ease;
}
.marquee__tag:hover { color: var(--accent); }
</style>
