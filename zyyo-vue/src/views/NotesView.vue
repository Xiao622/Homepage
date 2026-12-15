<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { blogApi, notesApi } from '@/api'
import { useEditMode } from '@/composables/useEditMode'
import { t } from '@/i18n'

/**
 * 随记页（/notes）：读过作品的卡片墙。
 *  - 标题区沿用「Notes / 随想与日常」，搜索与按时间 / 随机保留
 *  - 卡片：封面 + 连载状态 + 评分 / 篇幅 + 书名 + 介绍 + 标签
 *  - 整张卡片可点，进入 /notes/:id 详情（同 Blog 的 stretched link）
 *  - 编辑模式：右上角「记录一本」，卡片上编辑 / 删除
 */
const { isEditMode } = useEditMode()

const notes = ref([])
const total = ref(0)
const order = ref('time')
const loading = ref(true)

const keywordInput = ref('')
const keyword = ref('')
let searchTimer = null

function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    keyword.value = keywordInput.value.trim()
    load()
  }, 300)
}

async function load() {
  loading.value = true
  try {
    const data = await notesApi.getNotes({ order: order.value, keyword: keyword.value })
    notes.value = data.list || []
    total.value = typeof data.total === 'number' ? data.total : notes.value.length
  } catch (e) {
    console.error('Load notes failed:', e)
  } finally {
    loading.value = false
  }
}

function switchOrder(v) {
  if (order.value === v) return
  order.value = v
  load()
}

/* ---------- 展示helper ---------- */
function fmtRating(r) {
  const n = Number(r || 0)
  return n > 0 ? n.toFixed(1) : ''
}

function tagList(n) {
  return (n.tags || '')
    .split(/[,，、]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function titleOf(n) {
  return n.title || (n.text || '').slice(0, 18)
}

/* ---------- 编辑弹窗 ---------- */
const editor = ref(null)
const saving = ref(false)
const uploading = ref(false)
const formError = ref('')

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function blank() {
  return {
    id: null, title: '', author: '', cover: '', tags: '', rating: '',
    status: '', length: '', date: today(), text: '',
  }
}

function openEditor(note) {
  formError.value = ''
  editor.value = note
    ? {
        id: note.id,
        title: note.title || '',
        author: note.author || '',
        cover: note.cover || '',
        tags: note.tags || '',
        rating: Number(note.rating) > 0 ? String(note.rating) : '',
        status: note.status || '',
        length: note.length || '',
        date: note.date || '',
        text: note.text || '',
      }
    : blank()
}

function closeEditor() {
  if (saving.value || uploading.value) return
  editor.value = null
  formError.value = ''
}

async function onCoverPick(e) {
  const file = e.target.files?.[0]
  if (!file) return
  uploading.value = true
  formError.value = ''
  try {
    const url = await blogApi.uploadImage(file)
    editor.value.cover = url
  } catch (err) {
    formError.value = err.message || t('notes.saveFailed')
  } finally {
    uploading.value = false
    e.target.value = ''
  }
}

async function saveEditor() {
  const f = editor.value
  if (!f) return
  formError.value = ''
  if (!f.title.trim() || !f.date.trim() || !f.text.trim()) {
    formError.value = t('notes.workRequired')
    return
  }
  saving.value = true
  try {
    const payload = {
      date: f.date.trim(),
      title: f.title.trim(),
      text: f.text.trim(),
      author: f.author.trim(),
      cover: f.cover.trim(),
      tags: f.tags.trim(),
      status: f.status.trim(),
      length: f.length.trim(),
      rating: f.rating === '' ? 0 : Number(f.rating),
    }
    if (f.id) await notesApi.updateNote(f.id, payload)
    else await notesApi.createNote(payload)
    editor.value = null
    await load()
  } catch (e) {
    formError.value = e.message || t('notes.saveFailed')
  } finally {
    saving.value = false
  }
}

async function removeNote(note) {
  if (!window.confirm(t('notes.deleteConfirm'))) return
  try {
    await notesApi.deleteNote(note.id)
    await load()
  } catch (e) {
    alert(e.message || t('notes.deleteFailed'))
  }
}

function onKeydown(e) {
  if (e.key === 'Escape' && editor.value) closeEditor()
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  load()
})
onBeforeUnmount(() => {
  clearTimeout(searchTimer)
  document.removeEventListener('keydown', onKeydown)
})

const countLabel = computed(() => t('notes.sub', { n: total.value }))
</script>

<template>
  <div class="container page notes-page">
    <header class="page-header">
      <div class="page-header__main">
        <h1>Notes</h1>
        <p class="sub">{{ countLabel }}</p>
      </div>
      <div class="page-header__tools">
        <div class="search">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            v-model="keywordInput"
            type="search"
            class="search__input"
            :placeholder="t('notes.searchPlaceholder')"
            :aria-label="t('notes.searchPlaceholder')"
            spellcheck="false"
            @input="onSearchInput"
          />
        </div>
        <button v-if="isEditMode" type="button" class="btn btn--accent" @click="openEditor(null)">
          {{ t('notes.addWork') }}
        </button>
      </div>
    </header>

    <div class="notes-bar">
      <div class="seg" role="group" :aria-label="t('notes.sortLabel')">
        <button
          type="button"
          class="seg__btn"
          :class="{ 'seg__btn--active': order === 'time' }"
          :aria-pressed="order === 'time'"
          @click="switchOrder('time')"
        >
          {{ t('notes.byTime') }}
        </button>
        <button
          type="button"
          class="seg__btn"
          :class="{ 'seg__btn--active': order === 'random' }"
          :aria-pressed="order === 'random'"
          @click="switchOrder('random')"
        >
          {{ t('notes.random') }}
        </button>
      </div>
    </div>

    <p v-if="loading" class="notes-state muted">{{ t('notes.loadingWork') }}</p>
    <p v-else-if="!notes.length" class="notes-state muted">
      {{ keyword ? t('notes.emptyWithKeyword', { kw: keyword }) : t('notes.emptyWork') }}
    </p>

    <div v-else class="works">
      <article v-for="n in notes" :key="n.id" class="work card">
        <div class="work__cover">
          <img v-if="n.cover" :src="n.cover" :alt="titleOf(n)" loading="lazy" />
          <span v-else class="work__cover-ph serif">{{ n.title ? n.title.slice(0, 1) : '“' }}</span>

          <span v-if="fmtRating(n.rating)" class="work__score serif">{{ fmtRating(n.rating) }}</span>
          <span v-if="n.status" class="work__badge mono">{{ n.status }}</span>
          <div v-if="tagList(n).length" class="work__tags">
            <span v-for="tg in tagList(n).slice(0, 3)" :key="tg" class="tag">{{ tg }}</span>
          </div>
        </div>

        <div class="work__body">
          <h2 v-if="n.title" class="work__title">
            <RouterLink class="work__link" :to="`/notes/${n.id}`">{{ n.title }}</RouterLink>
          </h2>

          <p class="work__text" :class="{ 'work__text--lead': !n.title }">
            <RouterLink v-if="!n.title" class="work__link" :to="`/notes/${n.id}`">{{ n.text }}</RouterLink>
            <template v-else>{{ n.text }}</template>
          </p>
        </div>

        <div v-if="isEditMode" class="work__actions">
          <button type="button" class="work__action" :title="t('notes.editWork')" @click="openEditor(n)">
            {{ t('notes.editWork') }}
          </button>
          <button type="button" class="work__action" :title="t('notes.deleteTitle')" @click="removeNote(n)">✕</button>
        </div>
      </article>
    </div>

    <!-- 编辑弹窗 -->
    <Teleport to="body">
      <div v-if="editor" class="work-modal" @click.self="closeEditor">
        <form class="work-form card" @submit.prevent="saveEditor">
          <header class="work-form__head">
            <h2 class="work-form__title serif">
              {{ editor.id ? t('notes.editWork') : t('notes.addWork') }}
            </h2>
            <button type="button" class="work-form__close" :aria-label="t('notes.cancelWork')" @click="closeEditor">✕</button>
          </header>

          <p v-if="formError" class="work-form__error">{{ formError }}</p>

          <div class="work-form__grid">
            <label class="work-field work-field--wide">
              <span>{{ t('notes.titleLabel') }}</span>
              <input v-model="editor.title" type="text" maxlength="120" required />
            </label>

            <label class="work-field">
              <span>{{ t('notes.authorLabel') }}</span>
              <input v-model="editor.author" type="text" maxlength="60" />
            </label>

            <label class="work-field">
              <span>{{ t('notes.statusLabel') }}</span>
              <input v-model="editor.status" type="text" maxlength="10" list="work-status" placeholder="连载中 / 已完结" />
            </label>

            <label class="work-field">
              <span>{{ t('notes.ratingLabel') }}</span>
              <input v-model="editor.rating" type="number" min="0" max="10" step="0.1" placeholder="0–10" />
            </label>

            <label class="work-field">
              <span>{{ t('notes.lengthLabel') }}</span>
              <input v-model="editor.length" type="text" maxlength="20" placeholder="65 万字" />
            </label>

            <label class="work-field">
              <span>{{ t('notes.dateLabel') }}</span>
              <input v-model="editor.date" type="text" maxlength="20" required />
            </label>

            <label class="work-field">
              <span>{{ t('notes.tagsLabel') }}</span>
              <input v-model="editor.tags" type="text" maxlength="120" :placeholder="t('notes.tagsHint')" />
            </label>

            <div class="work-field work-field--wide">
              <span>{{ t('notes.coverLabel') }}</span>
              <div class="cover-row">
                <span class="cover-thumb">
                  <img v-if="editor.cover" :src="editor.cover" alt="" />
                  <span v-else class="cover-thumb__ph serif">封</span>
                </span>
                <input v-model="editor.cover" type="text" placeholder="/uploads/blog/…" />
                <label class="btn btn--ghost cover-upload">
                  {{ uploading ? t('notes.uploading') : t('notes.uploadCover') }}
                  <input type="file" accept="image/*" hidden @change="onCoverPick" />
                </label>
              </div>
            </div>

            <label class="work-field work-field--wide">
              <span>{{ t('notes.textLabel') }}</span>
              <textarea v-model="editor.text" rows="4" maxlength="500" required />
            </label>
          </div>

          <datalist id="work-status">
            <option value="连载中" />
            <option value="已完结" />
            <option value="已读完" />
            <option value="在读" />
            <option value="搁置" />
          </datalist>

          <footer class="work-form__foot">
            <button type="button" class="btn btn--ghost" :disabled="saving" @click="closeEditor">
              {{ t('notes.cancelWork') }}
            </button>
            <button type="submit" class="btn btn--accent" :disabled="saving || uploading">
              {{ saving ? t('notes.saving') : t('notes.save') }}
            </button>
          </footer>
        </form>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.notes-page { padding-top: 0.6rem; }

/* ---------- 搜索 + 排序 ---------- */
.page-header__tools {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.search {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.38rem 0.7rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--faint);
  transition: border-color 0.2s ease;
}
.search:focus-within { border-color: var(--accent); }
.search__input {
  min-width: 0;
  width: 9.5rem;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 0.85rem;
  font-family: inherit;
  outline: none;
}
.search__input::placeholder { color: var(--faint); }

.notes-bar {
  display: flex;
  align-items: center;
  margin: 0.2rem 0 1.3rem;
}
.seg {
  display: inline-flex;
  gap: 0.25rem;
  padding: 0.2rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
}
.seg__btn {
  padding: 0.32rem 0.85rem;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  font-size: 0.8rem;
  font-family: inherit;
  cursor: pointer;
  transition: color 0.2s ease, background-color 0.2s ease;
}
.seg__btn:hover { color: var(--text); }
.seg__btn--active {
  color: #1a0e0e;
  background: var(--accent);
  font-weight: 600;
}

.notes-state {
  padding: 3rem 0;
  text-align: center;
  font-size: 0.9rem;
}

/* ---------- 卡片墙 ---------- */
.works {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 1.1rem;
}

.work {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  transition: border-color 0.25s ease, transform 0.25s ease, box-shadow 0.25s ease;
}
.work:hover {
  border-color: var(--card-border-hover);
  transform: translateY(-2px);
  box-shadow: var(--card-shadow-hover);
}

/* 图案在上：整宽封面，文字在下 */
.work__cover {
  position: relative;
  width: 100%;
  height: 200px;
  overflow: hidden;
  background: linear-gradient(150deg, rgba(255, 130, 130, 0.22), rgba(120, 120, 140, 0.16));
}
.work__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 25%;
  display: block;
}
.work__cover-ph {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 1.8rem;
  color: var(--text);
  opacity: 0.38;
}

/* 图片上的三处信息：评分左上、连载状态右上、标签右下 */
.work__score,
.work__badge {
  position: absolute;
  top: 0.6rem;
  padding: 0.1rem 0.42rem;
  border-radius: 0.45rem;
  background: rgba(8, 8, 10, 0.55);
  line-height: 1.5;
  backdrop-filter: blur(6px);
}
.work__score {
  left: 0.6rem;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--accent);
  font-variant-numeric: tabular-nums;
}
.work__badge {
  right: 0.6rem;
  font-size: 0.62rem;
  color: #f2f2f2;
}

.work__tags {
  position: absolute;
  right: 0.6rem;
  bottom: 0.6rem;
  left: 0.6rem;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.25rem;
}
.work__tags .tag {
  padding: 0.05rem 0.42rem;
  font-size: 0.62rem;
  color: #f2f2f2;
  border-color: transparent;
  background: rgba(8, 8, 10, 0.55);
  backdrop-filter: blur(6px);
}

.work__body {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-width: 0;
  padding: 0.85rem 0.95rem 1rem;
}

.work__title {
  margin: 0;
  font-size: 0.98rem;
  font-weight: 600;
  line-height: 1.45;
}
.work__link {
  color: inherit;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.work__link::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: var(--card-radius);
}
.work__link:focus-visible { outline: none; }
.work__link:focus-visible::after {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.work__text {
  margin: 0;
  font-size: 0.8rem;
  line-height: 1.7;
  color: var(--muted);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.work__text--lead {
  font-size: 0.86rem;
  color: var(--text);
  -webkit-line-clamp: 4;
}

.work__actions {
  position: absolute;
  top: 0.4rem;
  right: 0.45rem;
  z-index: 3;
  display: flex;
  gap: 0.15rem;
  padding: 0.1rem;
  border-radius: 0.5rem;
  background: var(--card-bg);
  opacity: 0;
  transition: opacity 0.2s ease;
}
.work:hover .work__actions,
.work:focus-within .work__actions { opacity: 1; }
.work__action {
  border: none;
  background: transparent;
  padding: 0.08rem 0.34rem;
  border-radius: 0.35rem;
  color: var(--faint);
  font-size: 0.7rem;
  font-family: inherit;
  cursor: pointer;
}
.work__action:hover { color: var(--accent); }

/* ---------- 编辑弹窗 ---------- */
.work-modal {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.2rem;
  background: rgba(8, 8, 10, 0.62);
  backdrop-filter: blur(6px);
}
.work-form {
  width: min(580px, 100%);
  max-height: 88vh;
  overflow-y: auto;
  padding: 1.4rem 1.5rem 1.2rem;
  border-radius: 1.1rem;
}
.work-form__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.9rem;
}
.work-form__title { margin: 0; font-size: 1.15rem; font-weight: 600; }
.work-form__close {
  border: none;
  background: transparent;
  color: var(--muted);
  font-size: 0.95rem;
  cursor: pointer;
  padding: 0.2rem 0.4rem;
}
.work-form__close:hover { color: var(--accent); }

.work-form__error {
  margin: 0 0 0.7rem;
  padding: 0.5rem 0.7rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(255, 130, 130, 0.3);
  background: rgba(255, 130, 130, 0.12);
  color: #ff9a9a;
  font-size: 0.8rem;
}

.work-form__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}
.work-field {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.74rem;
  color: var(--muted);
}
.work-field--wide { grid-column: 1 / -1; }
.work-field input,
.work-field textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 0.55rem 0.7rem;
  border-radius: 0.6rem;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--text);
  font-size: 0.86rem;
  font-family: inherit;
  outline: none;
  resize: vertical;
}
.work-field input:focus,
.work-field textarea:focus { border-color: var(--accent); }

.cover-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.cover-thumb {
  flex: 0 0 40px;
  width: 40px;
  height: 53px;
  border-radius: 0.35rem;
  overflow: hidden;
  background: rgba(120, 120, 140, 0.18);
  display: grid;
  place-items: center;
}
.cover-thumb img { width: 100%; height: 100%; object-fit: cover; }
.cover-thumb__ph { font-size: 0.85rem; color: var(--faint); }
.cover-row input { flex: 1; min-width: 0; }
.cover-upload {
  flex: 0 0 auto;
  padding: 0.45rem 0.8rem;
  font-size: 0.76rem;
  cursor: pointer;
  white-space: nowrap;
}

.work-form__foot {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 1rem;
}

@media (max-width: 640px) {
  .page-header__tools { flex-wrap: wrap; }
  .search__input { width: 7rem; }
  .work-form__grid { grid-template-columns: 1fr; }
  .works { grid-template-columns: 1fr; }
  .work__cover { height: 168px; }
}
</style>
