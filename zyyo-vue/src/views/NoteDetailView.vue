<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { notesApi } from '@/api'
import { t } from '@/i18n'

/**
 * 作品详情页（/notes/:id）：封面 + 连载状态 + 评分 / 篇幅 + 书名 / 作者 / 标签 / 介绍。
 */
const route = useRoute()
const note = ref(null)
const loading = ref(true)

const tags = computed(() =>
  (note.value?.tags || '')
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter(Boolean),
)

const rating = computed(() => {
  const n = Number(note.value?.rating || 0)
  return n > 0 ? n.toFixed(1) : ''
})

const heading = computed(() => note.value?.title || (note.value?.text || '').slice(0, 20))

onMounted(async () => {
  try {
    note.value = await notesApi.getNote(route.params.id)
    if (note.value?.title) document.title = `${note.value.title} — Leo`
  } catch {
    note.value = null
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="container page note-page">
    <RouterLink to="/notes" class="back">{{ t('notes.detailBack') }}</RouterLink>

    <p v-if="loading" class="state muted">{{ t('notes.loadingWork') }}</p>
    <p v-else-if="!note" class="state muted">{{ t('notes.notFound') }}</p>

    <article v-else class="note">
      <div class="note__hero">
        <div class="note__cover">
          <img v-if="note.cover" :src="note.cover" :alt="heading" />
          <span v-else class="note__cover-ph serif">{{ heading.slice(0, 1) }}</span>
        </div>

        <div class="note__info">
          <div class="note__meta">
            <span v-if="rating" class="note__score serif">{{ rating }}</span>
            <span v-if="note.status" class="note__badge mono">{{ note.status }}</span>
            <span v-if="note.length" class="note__len mono">{{ note.length }}</span>
          </div>

          <h1 class="note__title serif">{{ heading }}</h1>
          <p v-if="note.author" class="note__author">{{ note.author }}</p>

          <div v-if="tags.length" class="note__tags">
            <span v-for="tg in tags" :key="tg" class="tag">{{ tg }}</span>
          </div>

          <p class="note__date mono">{{ note.date }}</p>
        </div>
      </div>

      <div class="note__text">{{ note.text }}</div>
    </article>
  </div>
</template>

<style scoped>
.note-page {
  padding-top: 1.2rem;
  max-width: 54rem;
}

.back {
  display: inline-flex;
  align-items: center;
  font-size: 0.82rem;
  color: var(--muted);
  margin-bottom: 1.4rem;
  transition: color 0.2s ease;
}
.back:hover { color: var(--accent); }

.state {
  padding: 3rem 0;
  text-align: center;
  font-size: 0.9rem;
}

.note__hero {
  display: flex;
  gap: 1.8rem;
  align-items: flex-start;
}

.note__cover {
  position: relative;
  flex: 0 0 190px;
  width: 190px;
  aspect-ratio: 3 / 4;
  border-radius: 0.8rem;
  overflow: hidden;
  background: linear-gradient(150deg, rgba(255, 130, 130, 0.22), rgba(120, 120, 140, 0.16));
  box-shadow: 0 22px 46px -26px rgba(0, 0, 0, 0.85);
}
.note__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.note__cover-ph {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 3rem;
  color: var(--text);
  opacity: 0.5;
}

.note__info {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  min-width: 0;
  padding-top: 0.3rem;
}

.note__meta {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.note__score {
  font-size: 2rem;
  font-weight: 600;
  line-height: 1;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.note__badge {
  padding: 0.14rem 0.55rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  font-size: 0.7rem;
  color: var(--muted);
}
.note__len {
  font-size: 0.72rem;
  color: var(--faint);
}

.note__title {
  margin: 0.1rem 0 0;
  font-size: clamp(1.6rem, 2.6vw, 2.15rem);
  font-weight: 600;
  line-height: 1.35;
}
.note__author {
  margin: 0;
  font-size: 0.86rem;
  color: var(--muted);
}
.note__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.2rem;
}
.note__date {
  margin: 0.3rem 0 0;
  font-size: 0.74rem;
  color: var(--faint);
}

.note__text {
  margin: 2.2rem 0 0;
  padding-top: 1.6rem;
  border-top: 1px solid var(--card-border);
  font-size: 1rem;
  line-height: 2;
  color: var(--text);
  white-space: pre-wrap;
}

@media (max-width: 640px) {
  .note__hero {
    flex-direction: column;
    gap: 1.2rem;
  }
  .note__cover {
    flex: none;
    width: 132px;
    align-self: center;
  }
  .note__text {
    margin-top: 1.6rem;
    padding-top: 1.2rem;
  }
}
</style>
