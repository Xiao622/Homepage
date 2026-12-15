<script setup>
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { photosApi } from '@/api'
import { useEditMode } from '@/composables/useEditMode'
import PhotoLightbox from '@/components/photos/PhotoLightbox.vue'
import { t } from '@/i18n'
import { photoThumb } from '@/utils/photoThumb'
import { morphPhoto } from '@/utils/photoMorph'

/**
 * 照片档案页：取消相册入口，所有照片按「主题（category）」分段平铺。
 * - 主题之间留大间距 + 发丝分隔线，主题按最新拍摄时间倒序
 * - 主题内按拍摄时间倒序（同月按 id 倒序）
 * - 每张照片保持原始比例（CSS 多列瀑布流），点击打开大图弹窗
 * - 编辑模式：上传（可填已有主题或新主题）、删除按钮常显、卡片信息原地编辑 + 保存条
 */
const { isEditMode } = useEditMode()

const photos = ref([])
const loading = ref(true)
const loadError = ref(false)

/* ---------- 分组 / 排序 ---------- */
function fmtMonth(m) {
  return m ? m.replace('-', '.') : ''
}

/** 主题内的时间跨度：2026.10 / 2026.09 – 10 / 2025.12 – 2026.02 */
function spanOf(items) {
  const ds = items.map((p) => p.takenDate).filter(Boolean).sort()
  if (!ds.length) return ''
  const min = ds[0]
  const max = ds[ds.length - 1]
  if (min === max) return fmtMonth(min)
  if (min.slice(0, 4) === max.slice(0, 4)) return `${fmtMonth(min)} – ${max.slice(5)}`
  return `${fmtMonth(min)} – ${fmtMonth(max)}`
}

const groups = computed(() => {
  const map = new Map()
  for (const p of photos.value) {
    const key = (p.category || '').trim() || t('photos.untitledTheme')
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(p)
  }
  const list = [...map.entries()].map(([name, items]) => {
    items.sort(
      (a, b) =>
        (b.takenDate || '').localeCompare(a.takenDate || '') || Number(b.id) - Number(a.id),
    )
    return {
      name,
      items,
      latest: items[0]?.takenDate || '',
      span: spanOf(items),
    }
  })
  list.sort(
    (a, b) =>
      (b.latest || '').localeCompare(a.latest || '') ||
      Number(b.items[0]?.id || 0) - Number(a.items[0]?.id || 0),
  )
  return list
})

const totalCount = computed(() => photos.value.length)
const themeCount = computed(() => groups.value.length)
const themeNames = computed(() => groups.value.map((g) => g.name))

/* ---------- 大图弹窗 ---------- */
const lightboxIndex = ref(-1)
const activeTheme = ref('')
const lightboxPhotos = computed(
  () => groups.value.find((g) => g.name === activeTheme.value)?.items || [],
)

function openLightbox(group, i, event) {
  const thumb = event?.currentTarget?.querySelector?.('img') || null
  morphPhoto(
    thumb,
    () => {
      activeTheme.value = group.name
      lightboxIndex.value = i
      return nextTick()
    },
    () => document.querySelector('.lb-img'),
  )
}
function closeLightbox() {
  const id = lightboxPhotos.value[lightboxIndex.value]?.id
  const full = document.querySelector('.lb-img')
  morphPhoto(
    full,
    () => {
      lightboxIndex.value = -1
      activeTheme.value = ''
      return nextTick()
    },
    () => (id == null ? null : document.querySelector(`[data-photo-id="${id}"]`)),
  )
}

/* ---------- 上传面板 ---------- */
const showUpload = ref(false)
const uploading = ref(false)
const fileInput = ref(null)
const uploadFile = ref(null)
const upCategory = ref('')
const upTakenDate = ref('')
const upCaption = ref('')

function nowMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
function openUpload() {
  showUpload.value = true
  upTakenDate.value = nowMonth()
}
function chooseFile(e) {
  uploadFile.value = e.target.files[0] || null
}
async function doUpload() {
  if (!uploadFile.value) {
    alert(t('photos.uploadFileFirst'))
    return
  }
  if (!upCategory.value.trim()) {
    alert(t('photos.albumNameRequired'))
    return
  }
  uploading.value = true
  try {
    const fd = new FormData()
    fd.append('file', uploadFile.value)
    fd.append('category', upCategory.value.trim())
    if (upTakenDate.value) fd.append('takenDate', upTakenDate.value)
    if (upCaption.value.trim()) fd.append('caption', upCaption.value.trim())
    await photosApi.uploadPhoto(fd)
    uploadFile.value = null
    if (fileInput.value) fileInput.value.value = ''
    upCategory.value = ''
    upTakenDate.value = nowMonth()
    upCaption.value = ''
    showUpload.value = false
    await load()
  } catch (e) {
    alert(e.message || t('photos.uploadFailed'))
  } finally {
    uploading.value = false
  }
}

/* ---------- 删除 ---------- */
const deletingId = ref(null)
async function removePhoto(photo) {
  if (!window.confirm(t('photos.deletePhotoConfirm'))) return
  deletingId.value = photo.id
  try {
    await photosApi.deletePhoto(photo.id)
    closeLightbox()
    await load()
  } catch (e) {
    alert(e.message || t('photos.deleteFailed'))
  } finally {
    deletingId.value = null
  }
}

/* ---------- 卡片信息原地编辑 + 保存条 ---------- */
const hasChanges = ref(false)
const pendingCount = ref(0)
const saving = ref(false)
const saved = ref(false)
const gridEl = ref(null)

const vFill = {
  mounted(el, binding) {
    el.textContent = binding.value ?? ''
  },
  updated(el, binding) {
    if (binding.value !== binding.oldValue) {
      el.textContent = binding.value ?? ''
    }
  },
}

function fillDom() {
  if (!gridEl.value) return
  gridEl.value.querySelectorAll('[data-path^="photo."]').forEach((el) => {
    const parts = el.dataset.path.split('.')
    const photo = photos.value.find((p) => String(p.id) === parts[1])
    if (!photo) return
    el.textContent = photo[parts[2]] || ''
  })
}

function onEdit() {
  hasChanges.value = true
  pendingCount.value = draftCount()
}

function collectDrafts() {
  const drafts = {}
  gridEl.value?.querySelectorAll('[data-path^="photo."]').forEach((el) => {
    const parts = el.dataset.path.split('.')
    const id = parts[1]
    const field = parts[2]
    if (!drafts[id]) drafts[id] = {}
    drafts[id][field] = (el.textContent || '').trim()
  })
  for (const id of Object.keys(drafts)) {
    const photo = photos.value.find((p) => String(p.id) === id)
    if (!photo) {
      delete drafts[id]
      continue
    }
    const d = drafts[id]
    if (
      (d.takenDate ?? '') === (photo.takenDate || '') &&
      (d.caption ?? '') === (photo.caption || '')
    ) {
      delete drafts[id]
    }
  }
  return drafts
}

async function save() {
  const drafts = collectDrafts()
  const ids = Object.keys(drafts)
  saving.value = true
  try {
    for (const id of ids) {
      await photosApi.updatePhoto(id, drafts[id])
    }
    hasChanges.value = false
    pendingCount.value = 0
    await load()
    saved.value = true
    setTimeout(() => (saved.value = false), 2200)
  } catch (e) {
    alert(e.message || t('photos.saveFailed'))
  } finally {
    saving.value = false
  }
}

const draftCount = () => Object.keys(collectDrafts()).length

/* ---------- 加载 ---------- */
async function load() {
  // 刷新（上传 / 删除 / 保存后）不闪骨架屏，只有首次进入才占位
  if (!photos.value.length) loading.value = true
  loadError.value = false
  try {
    const data = await photosApi.getPhotos({})
    photos.value = data.list || []
  } catch (e) {
    console.error('Load photos failed:', e)
    loadError.value = true
  } finally {
    loading.value = false
    hasChanges.value = false
    pendingCount.value = 0
    await nextTick()
    fillDom()
  }
}

function onImgError(e) {
  const img = e.target
  // 缩略图缺失（例如刚上传还没跑脚本）→ 先回退原图，原图也失败才标记破损
  if (!img.dataset.thumbFallback && img.dataset.full) {
    img.dataset.thumbFallback = '1'
    img.src = img.dataset.full
    return
  }
  const fig = img.closest('.shot')
  if (fig) fig.classList.add('shot--broken')
  img.style.visibility = 'hidden'
}

onMounted(load)
onBeforeUnmount(() => closeLightbox())
</script>

<template>
  <div class="container page photos-page">
    <header class="photos-head">
      <div class="photos-head__main">
        <span class="photos-eyebrow">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 7h3l2-3h6l2 3h3v13H4z" />
            <circle cx="12" cy="13.5" r="3.6" />
          </svg>
          {{ t('photos.eyebrow') }}
        </span>
        <h1>Photos</h1>
        <p class="photos-sub">
          {{ t('photos.sub', { n: totalCount, m: themeCount }) }}
        </p>
      </div>
      <button v-if="isEditMode" class="btn btn--accent photos-head__btn" @click="openUpload">
        {{ t('photos.upload') }}
      </button>
    </header>

    <!-- 上传面板：可直接填入已有主题，也可新建主题 -->
    <div v-if="isEditMode && showUpload" class="upload-panel card">
      <input
        ref="fileInput"
        type="file"
        accept="image/*"
        class="upload-file"
        :aria-label="t('photos.upload')"
        @change="chooseFile"
      />
      <div class="upload-fields">
        <input
          v-model="upCategory"
          class="upload-input"
          list="photo-themes"
          :placeholder="t('photos.albumPlaceholder')"
          :aria-label="t('photos.albumLabel')"
        />
        <datalist id="photo-themes">
          <option v-for="name in themeNames" :key="name" :value="name" />
        </datalist>
        <input
          v-model="upTakenDate"
          type="month"
          class="upload-input mono"
          :aria-label="t('photos.takenMonth')"
        />
        <input
          v-model="upCaption"
          class="upload-input"
          :placeholder="t('photos.captionOptional')"
          :aria-label="t('photos.captionLabel')"
        />
      </div>
      <div class="upload-actions">
        <button class="btn btn--accent" :disabled="uploading" @click="doUpload">
          {{ uploading ? t('photos.uploading') : t('photos.uploadBtn') }}
        </button>
        <button class="btn btn--ghost" @click="showUpload = false">{{ t('photos.cancel') }}</button>
      </div>
    </div>

    <div v-if="loading" class="skeleton-grid">
      <div v-for="i in 6" :key="i" class="skeleton" />
    </div>

    <div v-else ref="gridEl" class="themes">
      <section
        v-for="(g, gi) in groups"
        :key="g.name"
        v-reveal="Math.min(gi, 3) * 70"
        class="theme"
        :class="{ 'theme--first': gi === 0 }"
      >
        <header class="theme__head">
          <div class="theme__main">
            <span class="theme__index mono">{{ String(gi + 1).padStart(2, '0') }}</span>
            <div class="theme__text">
              <h2 class="theme__title">{{ g.name }}</h2>
              <p class="theme__meta mono">{{ g.span }}</p>
            </div>
          </div>
          <span class="theme__count mono">{{ t('photos.themeCount', { n: g.items.length }) }}</span>
        </header>

        <div class="theme__grid">
          <figure
            v-for="(p, i) in g.items"
            :key="p.id"
            class="shot"
            :style="{ '--img-broken': JSON.stringify(t('photos.imgBroken')) }"
          >
            <div class="shot__frame">
              <button
                type="button"
                class="shot__open"
                :aria-label="t('photos.viewPhoto', { title: p.caption || g.name })"
                @click="openLightbox(g, i, $event)"
              >
                <img
                  :src="photoThumb(p.url)"
                  :data-full="p.url"
                  :data-photo-id="p.id"
                  width="400"
                  height="300"
                  :alt="p.caption || g.name"
                  loading="lazy"
                  decoding="async"
                  @error="onImgError"
                />
              </button>
              <button
                v-if="isEditMode"
                class="shot__del"
                :title="t('photos.deletePhotoTitle')"
                :aria-label="t('photos.deletePhotoTitle')"
                :disabled="deletingId === p.id"
                @click.stop="removePhoto(p)"
              >
                ✕
              </button>
            </div>
            <figcaption class="shot__meta">
              <span
                class="shot__date mono"
                :contenteditable="isEditMode ? 'true' : null"
                v-fill="p.takenDate"
                :data-path="`photo.${p.id}.takenDate`"
                :data-placeholder="t('photos.addTimePlaceholder')"
                spellcheck="false"
                @input="onEdit"
              />
              <span
                class="shot__caption"
                :contenteditable="isEditMode ? 'true' : null"
                v-fill="p.caption"
                :data-path="`photo.${p.id}.caption`"
                :data-placeholder="t('photos.addCaptionPlaceholder')"
                spellcheck="false"
                @input="onEdit"
              />
            </figcaption>
          </figure>
        </div>
      </section>

      <p v-if="!photos.length" class="empty">
        {{ loadError ? t('photos.loadFailed') : t('photos.empty') }}
      </p>
    </div>

    <!-- 大图弹窗 -->
    <PhotoLightbox
      v-if="lightboxIndex >= 0 && activeTheme"
      :photos="lightboxPhotos"
      :index="Math.min(lightboxIndex, Math.max(lightboxPhotos.length - 1, 0))"
      :category="activeTheme"
      @close="closeLightbox"
      @update:index="(i) => (lightboxIndex = i)"
      @uploaded="load"
      @updated="load"
    />

    <!-- 编辑模式浮动保存条 -->
    <Transition name="fade">
      <div v-if="isEditMode && hasChanges" class="edit-bar">
        <span class="edit-bar__hint">
          <span class="edit-bar__dot" /> {{ t('photos.editMode') }}
          <template v-if="pendingCount"> {{ t('photos.pendingPhotos', { n: pendingCount }) }}</template>
        </span>
        <button class="edit-bar__save" :disabled="saving" @click="save">
          {{ saving ? t('photos.uploading') : t('blog.save') }}
        </button>
        <span v-if="saved" class="edit-bar__saved">{{ t('blog.saved') }}</span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.photos-page {
  padding-bottom: 4rem;
}

/* ---------- 页头 ---------- */
.photos-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  padding: 2.9rem 0 1.6rem;
}
.photos-head__main {
  min-width: 0;
}
.photos-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  margin-bottom: 0.75rem;
  font-family: var(--font-sans);
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}
.photos-eyebrow svg {
  opacity: 0.9;
}
.photos-head h1 {
  margin: 0 0 0.2rem;
  font-size: clamp(2.2rem, 5.2vw, 3rem);
  font-weight: 600;
  letter-spacing: 0.05em;
  line-height: 1.12;
}
.photos-sub {
  margin: 0;
  font-size: 0.9rem;
  color: var(--muted);
  max-width: 34rem;
}
.photos-head__btn {
  flex-shrink: 0;
}

/* ---------- 上传面板 ---------- */
.upload-panel {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  margin-bottom: 1.6rem;
  padding: 1rem 1.1rem;
}
.upload-file {
  font-size: 0.85rem;
  color: var(--muted);
}
.upload-file::file-selector-button {
  margin-right: 0.7rem;
  padding: 0.4rem 0.9rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--text);
  font-size: 0.8rem;
  cursor: pointer;
}
.upload-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}
.upload-input {
  flex: 1;
  min-width: 8rem;
  padding: 0.42rem 0.7rem;
  border-radius: 0.6rem;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--text);
  font-size: 0.85rem;
  outline: none;
}
.upload-input:focus {
  border-color: var(--accent);
}
.upload-actions {
  display: flex;
  gap: 0.5rem;
}

/* ---------- 骨架屏 ---------- */
.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.8rem;
}
@media (min-width: 820px) {
  .skeleton-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
.skeleton {
  aspect-ratio: 3 / 4;
  border-radius: var(--card-radius-sm);
  background: var(--card-border);
  opacity: 0.5;
  animation: blink 1.4s ease-in-out infinite;
}

/* ---------- 主题分段 ---------- */
.theme {
  position: relative;
  margin-top: 3.6rem;
  padding-top: 1.5rem;
}
/* 主题分隔：从左端粉色渐隐到透明的发丝线，压在插画背景上也看得见 */
.theme::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(
    90deg,
    rgba(255, 130, 130, 0.58) 0%,
    rgba(255, 130, 130, 0.16) 42%,
    rgba(255, 130, 130, 0.04) 100%
  );
}
.theme--first {
  margin-top: 2.2rem;
  padding-top: 0;
}
.theme--first::before {
  display: none;
}

.theme__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.15rem;
}
.theme__main {
  display: flex;
  align-items: flex-start;
  gap: 0.9rem;
  min-width: 0;
}
.theme__index {
  padding-top: 0.35rem;
  font-size: 0.82rem;
  color: var(--accent);
  opacity: 0.85;
  letter-spacing: 0.06em;
}
.theme__text {
  min-width: 0;
}
.theme__title {
  margin: 0;
  font-size: clamp(1.45rem, 3vw, 1.95rem);
  font-weight: 600;
  letter-spacing: 0.03em;
  line-height: 1.25;
  overflow-wrap: anywhere;
}
.theme__meta {
  margin: 0.28rem 0 0;
  font-size: 0.72rem;
  color: var(--muted);
  opacity: 0.8;
  letter-spacing: 0.08em;
}
.theme__count {
  flex-shrink: 0;
  font-size: 0.72rem;
  color: var(--muted);
  padding-bottom: 0.15rem;
}

/* ---------- 照片网格：统一 4:3 裁切，和相册详情页一致 ---------- */
.theme__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.8rem;
}
@media (min-width: 820px) {
  .theme__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }
}

.shot {
  position: relative;
  margin: 0;
  padding: 0;
}
.shot__frame {
  position: relative;
  border-radius: var(--card-radius-sm);
  border: 1px solid var(--card-border);
  background: var(--card-border);
  overflow: hidden;
  transition: border-color 0.25s ease, box-shadow 0.25s ease, transform 0.25s ease;
}
.shot:hover .shot__frame {
  border-color: rgba(255, 130, 130, 0.42);
  box-shadow: 0 14px 30px rgba(15, 23, 42, 0.14);
  transform: translateY(-2px);
}
.shot__open {
  display: block;
  width: 100%;
  /* 统一比例：不管原图横竖，格子一律 4:3，图片 cover 裁切 */
  aspect-ratio: 4 / 3;
  padding: 0;
  border: none;
  background: transparent;
  cursor: zoom-in;
  line-height: 0;
}
.shot__open img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.5s cubic-bezier(0.22, 0.61, 0.36, 1);
}
.shot__open:hover img {
  transform: scale(1.035);
}
.shot--broken .shot__frame {
  min-height: 12rem;
  display: flex;
  align-items: center;
  justify-content: center;
}
.shot--broken .shot__frame::after {
  content: var(--img-broken, 'load failed');
  font-size: 0.78rem;
  color: var(--faint);
}

.shot__del {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  z-index: 2;
  width: 1.7rem;
  height: 1.7rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 999px;
  background: rgba(10, 10, 14, 0.62);
  color: #fff;
  font-size: 0.74rem;
  cursor: pointer;
  opacity: 0.82;
  transition: opacity 0.2s ease, background-color 0.2s ease;
}
.shot:hover .shot__del,
.shot__del:focus-visible {
  opacity: 1;
}
.shot__del:hover {
  background: rgba(255, 90, 90, 0.9);
}
.shot__del:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.shot__meta {
  display: flex;
  align-items: baseline;
  gap: 0.55rem;
  margin: 0;
  padding: 0.5rem 0.15rem 0;
}
.shot__date {
  flex-shrink: 0;
  font-size: 0.7rem;
  color: var(--faint);
  letter-spacing: 0.04em;
}
.shot__caption {
  min-width: 0;
  font-size: 0.78rem;
  color: var(--muted);
  line-height: 1.5;
  overflow-wrap: anywhere;
}

/* 编辑态可编辑字段 */
.shot__meta [contenteditable='true'] {
  outline: none;
  border-radius: 3px;
  transition: box-shadow 0.15s ease;
  cursor: text;
}
.shot__meta [contenteditable='true']:hover {
  box-shadow: 0 0 0 1px var(--accent-soft);
}
.shot__meta [contenteditable='true']:focus {
  box-shadow: 0 0 0 1.5px var(--accent);
}
.shot__meta [contenteditable='true']:empty::before {
  content: attr(data-placeholder);
  color: var(--faint);
  font-style: italic;
}

.empty {
  text-align: center;
  color: var(--faint);
  padding: 5rem 0 3rem;
  font-size: 0.9rem;
}

/* ---------- 浮动保存条 ---------- */
.edit-bar {
  position: fixed;
  right: 1.2rem;
  bottom: 1.2rem;
  z-index: 90;
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.6rem 0.9rem 0.6rem 1rem;
  border-radius: 999px;
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
}
.edit-bar__hint {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.8rem;
  color: var(--muted);
  white-space: nowrap;
}
.edit-bar__dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 999px;
  background: var(--accent);
  box-shadow: 0 0 8px var(--accent-soft);
  animation: blink 2s ease-in-out infinite;
}
.edit-bar__save {
  padding: 0.42rem 1rem;
  border-radius: 999px;
  border: none;
  background: var(--accent);
  color: #1a0e0e;
  font-weight: 600;
  font-size: 0.82rem;
  cursor: pointer;
  transition: opacity 0.2s ease;
}
.edit-bar__save:hover:not(:disabled) {
  opacity: 0.88;
}
.edit-bar__save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.edit-bar__saved {
  font-size: 0.8rem;
  color: #34d399;
  white-space: nowrap;
}

@media (max-width: 560px) {
  .photos-head {
    padding-top: 2.3rem;
  }
  .theme {
    margin-top: 2.6rem;
  }
  .theme__head {
    align-items: flex-start;
  }
  .theme__index {
    display: none;
  }
  .theme__title {
    font-size: 1.3rem;
  }
}
</style>
