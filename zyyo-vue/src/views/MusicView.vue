<script setup>
import { computed, onMounted, ref } from 'vue'
import { useMusicPlayer } from '@/composables/useMusicPlayer'
import { useEditMode } from '@/composables/useEditMode'
import { musicApi } from '@/api'
import { t } from '@/i18n'

/**
 * Music 页：编辑式曲目表（布局参考 amphoreus 音乐库，视觉语言保留 Leo 本站）。
 *  - 页头：eyebrow（音乐库 · MUSIC LIBRARY）+ 大号衬线 Music + 副文案
 *  - 曲目区：细分隔线行列表 —— 序号 / 封面 / 标题·英文名 / 演唱者·曲目号 / 时长 / 圆形播放键
 *  - 播放中：整行淡粉底 + 左侧强调线 + 封面均衡器 + 行底进度条
 *  - 编辑模式：上传曲目（音频 + 封面 + 歌名 + 演唱者）、删除曲目
 *  - 封面优先使用真实封面图，未上传时按 coverSeed 生成渐变占位
 *  - 真实音频会探测真实时长，替换数据库里的默认 180 秒
 */
const { tracks, currentIndex, playing, progress, select, togglePlay } = useMusicPlayer()
const { isEditMode } = useEditMode()

/** 页面本地曲目列表：直接驱动本页模板渲染（不依赖单例引用），同时同步到播放器单例。 */
const localTracks = ref([])

/** 真实音频时长（按曲目 id 缓存），仅用于本页展示 */
const durationMap = ref({})

function effectiveDuration(tr) {
  return durationMap.value[tr.id] || tr.duration || 0
}

const totalSeconds = computed(() =>
  localTracks.value.reduce((sum, tr) => sum + effectiveDuration(tr), 0),
)

/* ===================== 封面 ===================== */

/** 封面渐变：按 seed 偏移色相，深浅主题均清晰 */
function coverStyle(seed) {
  const hue = ((seed % 8) * 45 + 210) % 360
  return {
    background: `linear-gradient(135deg, hsl(${hue}, 68%, 56%), hsl(${(hue + 42) % 360}, 76%, 32%))`,
  }
}

/** 有真实封面图时覆盖渐变 */
function coverBg(tr) {
  return tr.cover
    ? { backgroundImage: `url(${tr.cover})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : coverStyle(tr.coverSeed)
}

/* ===================== 播放 ===================== */

function isCurrent(i) {
  return currentIndex.value === i
}

/** 点击整行：当前播放 → 暂停/继续；其他 → 切到该曲并播放 */
function onCardClick(i) {
  if (isCurrent(i)) togglePlay()
  else select(i)
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function fmtDuration(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/* ===================== 编辑模式：上传 / 删除 ===================== */

const showUpload = ref(false)
const uploading = ref(false)
const uploadMsg = ref('')
const form = ref({
  file: null,
  cover: null,
  title: '',
  artist: '',
})

function pickFile(e, key) {
  form.value[key] = e.target.files[0] || null
}

/** 探测真实音频时长（preload=metadata，按 id 缓存） */
function probeDurations(list) {
  list.forEach((tr) => {
    if (!tr.url || durationMap.value[tr.id]) return
    try {
      const audio = new Audio()
      audio.preload = 'metadata'
      audio.addEventListener(
        'loadedmetadata',
        () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            durationMap.value = { ...durationMap.value, [tr.id]: Math.round(audio.duration) }
          }
        },
        { once: true },
      )
      audio.addEventListener('error', () => {}, { once: true })
      audio.src = tr.url
    } catch {
      /* 探测失败时保留数据库时长 */
    }
  })
}

async function refreshTracks() {
  try {
    const data = await musicApi.getTracks()
    if (data) {
      localTracks.value = data
      tracks.value = data
      probeDurations(data)
    }
  } catch {
    /* 保持现状 */
  }
}

async function submitUpload() {
  uploadMsg.value = ''
  if (!form.value.file) {
    uploadMsg.value = t('music.selectAudio')
    return
  }
  if (!form.value.title.trim()) {
    uploadMsg.value = t('music.titleRequired')
    return
  }
  if (!form.value.artist.trim()) {
    uploadMsg.value = t('music.artistRequired')
    return
  }
  uploading.value = true
  try {
    const fd = new FormData()
    fd.append('file', form.value.file)
    if (form.value.cover) fd.append('cover', form.value.cover)
    fd.append('title', form.value.title.trim())
    fd.append('artist', form.value.artist.trim())
    await musicApi.uploadTrack(fd)
    form.value = { file: null, cover: null, title: '', artist: '' }
    showUpload.value = false
    await refreshTracks()
  } catch (e) {
    uploadMsg.value = e.message || t('music.uploadFailed')
  } finally {
    uploading.value = false
  }
}

async function removeTrack(tr, i) {
  if (!window.confirm(t('music.deleteConfirm', { title: tr.title }))) return
  try {
    await musicApi.deleteTrack(tr.id)
    await refreshTracks()
    // 调整播放索引：被删曲目在播或在其后时，指向同一首歌
    if (currentIndex.value >= tracks.value.length) {
      select(Math.max(0, tracks.value.length - 1)).catch(() => {})
    } else if (currentIndex.value >= i) {
      select(Math.max(0, currentIndex.value - 1)).catch(() => {})
    }
  } catch (e) {
    window.alert(e.message || t('music.deleteFailed'))
  }
}

/** 从接口加载曲目（上传/删除后重新拉取） */
async function loadTracks() {
  try {
    const data = await musicApi.getTracks()
    if (data && data.length) {
      localTracks.value = data
      tracks.value = data
      probeDurations(data)
      return true
    }
  } catch {
    /* 本轮失败，交由重试 */
  }
  return false
}

/** 播放器曲目为空时加载（与抽屉/首页共用同一份列表） */
onMounted(async () => {
  if (localTracks.value.length) return
  for (let i = 0; i < 3; i++) {
    if (await loadTracks()) return
    await new Promise((r) => setTimeout(r, 1200))
  }
})
</script>

<template>
  <div class="container page music-page">
    <header class="music-head">
      <div class="music-head__main">
        <span class="music-eyebrow">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M5 9v6M9 5v14M13 8v8M17 4v16M21 10v4" />
          </svg>
          {{ t('music.libraryEyebrow') }}
        </span>
        <h1>Music</h1>
        <p class="sub">{{ t('music.sub', { n: localTracks.length }) }}</p>
      </div>

      <div class="music-head__tools">
        <button v-if="isEditMode" class="music-upload-btn" @click="showUpload = true">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          {{ t('music.upload') }}
        </button>
      </div>
    </header>

    <div class="music-sect-head">
      <h2>
        {{ t('music.library') }}
        <span class="music-sect-head__en">{{ t('music.libraryEn') }}</span>
      </h2>
      <span v-if="localTracks.length" class="music-sect-head__stat">
        {{ t('music.libraryStat', { time: fmtDuration(totalSeconds) }) }}
      </span>
    </div>

    <!-- 曲目表 -->
    <section v-if="localTracks.length" class="track-list" :aria-label="t('music.library')">
      <article
        v-for="(tr, i) in localTracks"
        :key="tr.id"
        class="track-row"
        :class="{ 'is-current': isCurrent(i), 'is-playing': isCurrent(i) && playing }"
        @click="onCardClick(i)"
      >
        <span class="track-no">{{ pad(i + 1) }}</span>

        <div class="track-cover" :style="coverBg(tr)">
          <svg
            v-if="!tr.cover"
            class="track-cover__glyph"
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M9 18V6l10-2v12" />
            <circle cx="6.5" cy="18" r="2.5" />
            <circle cx="16.5" cy="16" r="2.5" />
          </svg>

          <span v-if="isCurrent(i)" class="track-cover__eq" :class="{ 'is-live': playing }" aria-hidden="true">
            <i /><i /><i /><i />
          </span>
        </div>

        <div class="track-main">
          <div class="track-title-line">
            <h3 class="track-title">{{ tr.title }}</h3>
            <span v-if="tr.enTitle" class="track-en">{{ tr.enTitle }}</span>
          </div>
          <p class="track-meta">{{ tr.artist }} · {{ t('music.trackNo', { n: pad(i + 1) }) }}</p>
        </div>

        <div class="track-side">
          <span class="track-dur">{{ fmtDuration(effectiveDuration(tr)) }}</span>

          <button
            class="track-play"
            :aria-label="isCurrent(i) && playing ? t('music.pause') : t('music.play')"
            @click.stop="onCardClick(i)"
          >
            <svg v-if="isCurrent(i) && playing" viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
            </svg>
            <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          </button>

          <button
            v-if="isEditMode"
            class="track-del"
            :aria-label="t('music.deleteTrackAria', { title: tr.title })"
            :title="t('music.deleteTrackTitle')"
            @click.stop="removeTrack(tr, i)"
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12" />
            </svg>
          </button>
        </div>

        <div v-if="isCurrent(i)" class="track-progress" aria-hidden="true">
          <div class="track-progress__fill" :style="{ width: progress + '%' }" />
        </div>
      </article>
    </section>

    <!-- 空态 -->
    <div v-else class="track-empty">
      <p>{{ t('music.empty') }}</p>
      <p v-if="isEditMode" class="track-empty__hint">{{ t('music.emptyEditHint') }}</p>
    </div>

    <!-- 上传弹窗 -->
    <div v-if="showUpload" class="upload-mask" @click.self="showUpload = false">
      <form class="upload-panel card" @submit.prevent="submitUpload">
        <h3 class="upload-title">{{ t('music.uploadTitle') }}</h3>

        <label class="upload-row">
          <span class="upload-label">{{ t('music.audioFile') }}</span>
          <input class="upload-input" type="file" accept="audio/*" @change="pickFile($event, 'file')" />
          <span v-if="form.file" class="upload-file-name" :title="form.file.name">{{ form.file.name }}</span>
        </label>

        <label class="upload-row">
          <span class="upload-label">{{ t('music.coverImage') }}</span>
          <input class="upload-input" type="file" accept="image/*" @change="pickFile($event, 'cover')" />
          <span v-if="form.cover" class="upload-file-name" :title="form.cover.name">{{ form.cover.name }}</span>
        </label>

        <label class="upload-row">
          <span class="upload-label">{{ t('music.songTitle') }}</span>
          <input v-model="form.title" class="upload-input" type="text" :placeholder="t('music.titlePlaceholder')" />
        </label>

        <label class="upload-row">
          <span class="upload-label">{{ t('music.artist') }}</span>
          <input v-model="form.artist" class="upload-input" type="text" :placeholder="t('music.artistPlaceholder')" />
        </label>

        <p v-if="uploadMsg" class="upload-msg">{{ uploadMsg }}</p>

        <div class="upload-actions">
          <button type="button" class="upload-cancel" @click="showUpload = false">{{ t('music.cancel') }}</button>
          <button type="submit" class="upload-submit" :disabled="uploading">
            {{ uploading ? t('music.uploading') : t('music.upload') }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
/* ---------- 页头 ---------- */
.music-page {
  padding-bottom: 3.5rem;
}

.music-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  padding: 2.9rem 0 1.6rem;
}

.music-head__main {
  min-width: 0;
}

.music-eyebrow {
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
.music-eyebrow svg {
  opacity: 0.9;
}

.music-head h1 {
  margin: 0 0 0.2rem;
  font-size: clamp(2.2rem, 5.2vw, 3rem);
  font-weight: 600;
  letter-spacing: 0.05em;
  line-height: 1.12;
}

.music-head .sub {
  margin: 0;
  color: var(--muted);
  font-size: 0.92rem;
}

.music-head__tools {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding-bottom: 0.3rem;
}

.music-upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.45rem 0.95rem;
  border-radius: 999px;
  border: 1px solid rgba(255, 130, 130, 0.34);
  background: transparent;
  color: var(--accent);
  font-size: 0.82rem;
  cursor: pointer;
  transition: background-color 0.2s ease, color 0.2s ease;
}
.music-upload-btn:hover {
  background: var(--accent);
  color: #1a0e0e;
}

/* ---------- 区块标题 ---------- */
.music-sect-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 1.5rem;
}
.music-sect-head h2 {
  display: flex;
  align-items: baseline;
  gap: 0.55rem;
  margin: 0;
  font-size: 1.02rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}
.music-sect-head__en {
  font-family: var(--font-mono);
  font-size: 0.62rem;
  font-weight: 500;
  letter-spacing: 0.18em;
  color: var(--faint);
}
.music-sect-head__stat {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.02em;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* ---------- 曲目表：玻璃唱片目录 ---------- */
.track-list {
  position: relative;
  margin-top: 0.7rem;
  border-radius: var(--card-radius);
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: var(--card-shadow);
  overflow: hidden;
}
/* 顶部一道极细的粉色标记线，呼应参考站的目录边框 */
.track-list::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 2px;
  z-index: 1;
  pointer-events: none;
  background: linear-gradient(
    90deg,
    rgba(255, 130, 130, 0.55),
    rgba(255, 130, 130, 0.18) 55%,
    transparent
  );
}

.track-row {
  position: relative;
  display: grid;
  grid-template-columns: 2.4rem 4.25rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 1.15rem;
  padding: 1.3rem 1.15rem;
  cursor: pointer;
  transition: background-color 0.25s ease, box-shadow 0.25s ease;
}
.track-row + .track-row {
  border-top: 1px solid var(--card-border);
}
.track-row:hover {
  background: rgba(255, 130, 130, 0.05);
}
.track-row.is-current {
  background: linear-gradient(
    90deg,
    rgba(255, 130, 130, 0.11),
    rgba(255, 130, 130, 0.02) 62%,
    transparent
  );
  box-shadow: inset 3px 0 0 var(--accent);
}

.track-no {
  font-family: var(--font-serif);
  font-size: 1.32rem;
  line-height: 1;
  font-weight: 500;
  color: var(--faint);
  font-variant-numeric: tabular-nums;
  transition: color 0.2s ease;
}
.track-row:hover .track-no,
.track-row.is-current .track-no {
  color: var(--accent);
}

.track-cover {
  position: relative;
  width: 4.25rem;
  aspect-ratio: 1 / 1;
  border-radius: 0.7rem;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.92);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
.track-cover__glyph {
  opacity: 0.82;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.28));
}
.track-cover__eq {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-end;
  justify-content: flex-start;
  gap: 2px;
  padding: 0.42rem;
  background: linear-gradient(to top, rgba(8, 8, 10, 0.55), rgba(8, 8, 10, 0.08) 55%, transparent);
}
.track-cover__eq i {
  display: block;
  width: 2.5px;
  height: 5px;
  border-radius: 1px;
  background: #fff;
  opacity: 0.9;
}
.track-cover__eq.is-live i {
  animation: eq-bounce 0.9s ease-in-out infinite;
}
.track-cover__eq.is-live i:nth-child(2) { animation-delay: 0.13s; }
.track-cover__eq.is-live i:nth-child(3) { animation-delay: 0.26s; }
.track-cover__eq.is-live i:nth-child(4) { animation-delay: 0.4s; }

@keyframes eq-bounce {
  0%, 100% { height: 4px; }
  50% { height: 13px; }
}

.track-main {
  min-width: 0;
}

.track-title-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.5rem;
  min-width: 0;
}
.track-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(1.12rem, 2.4vw, 1.42rem);
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: 0.01em;
  color: var(--text);
  transition: color 0.2s ease;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.track-en {
  font-size: 0.72rem;
  color: var(--faint);
  letter-spacing: 0.02em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}
.track-meta {
  margin: 0.22rem 0 0;
  font-size: 0.79rem;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-side {
  display: flex;
  align-items: center;
  gap: 0.8rem;
}
.track-dur {
  font-family: var(--font-mono);
  font-size: 0.74rem;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.track-play {
  width: 2.7rem;
  height: 2.7rem;
  flex: none;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--text);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: border-color 0.22s ease, background-color 0.22s ease, color 0.22s ease,
    transform 0.22s ease;
}
.track-row:hover .track-play {
  border-color: var(--accent);
  color: var(--accent);
}
.track-play:hover {
  transform: scale(1.04);
}
.track-play:active {
  transform: scale(0.97);
}
.track-row.is-playing .track-play {
  background: var(--accent);
  border-color: var(--accent);
  color: #1a0e0e;
}

.track-del {
  width: 1.85rem;
  height: 1.85rem;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--faint);
  opacity: 0.6;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease, opacity 0.2s ease,
    background-color 0.2s ease;
}
.track-del:hover {
  opacity: 1;
  color: #e5484d;
  border-color: rgba(229, 72, 77, 0.35);
  background: rgba(229, 72, 77, 0.08);
}

.track-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  overflow: hidden;
  pointer-events: none;
}
.track-progress__fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.45s linear;
}

/* ---------- 空态 ---------- */
.track-empty {
  margin-top: 0.7rem;
  padding: 2.6rem 1rem;
  border: 1px dashed var(--card-border);
  border-radius: var(--card-radius);
  text-align: center;
  color: var(--muted);
  font-size: 0.9rem;
}
.track-empty p {
  margin: 0;
}
.track-empty__hint {
  margin-top: 0.35rem !important;
  font-size: 0.8rem;
  color: var(--faint);
}

/* ---------- 上传弹窗 ---------- */
.upload-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(3px);
}
.upload-panel {
  width: min(430px, 100%);
  max-height: 88vh;
  overflow: auto;
  padding: 1.3rem 1.4rem 1.1rem;
}
.upload-title {
  font-family: var(--font-serif);
  font-size: 1.15rem;
  margin: 0 0 0.9rem;
}
.upload-row {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin-bottom: 0.65rem;
}
.upload-label {
  flex: none;
  width: 5.6rem;
  font-size: 0.8rem;
  color: var(--muted);
}
.upload-input {
  flex: 1;
  min-width: 0;
  padding: 0.42rem 0.6rem;
  border-radius: 0.5rem;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--text);
  font-size: 0.82rem;
}
.upload-input[type='file'] {
  padding: 0.3rem 0.5rem;
  font-size: 0.75rem;
}
.upload-file-name {
  max-width: 38%;
  font-size: 0.72rem;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.upload-msg {
  margin: 0.2rem 0 0;
  font-size: 0.78rem;
  color: #e5484d;
}
.upload-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 1rem;
}
.upload-cancel {
  padding: 0.42rem 0.95rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: transparent;
  color: var(--muted);
  font-size: 0.82rem;
  cursor: pointer;
}
.upload-submit {
  padding: 0.42rem 1.1rem;
  border-radius: 999px;
  border: none;
  background: var(--accent);
  color: #1a0e0e;
  font-size: 0.82rem;
  cursor: pointer;
}
.upload-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* ---------- 响应式 ---------- */
@media (max-width: 820px) {
  .track-row {
    grid-template-columns: 2rem 3.5rem minmax(0, 1fr) auto;
    gap: 0.8rem;
    padding: 1rem 0.85rem;
  }
  .track-cover {
    width: 3.5rem;
    border-radius: 0.6rem;
  }
  .track-no {
    font-size: 1.02rem;
  }
  .track-title {
    font-size: 1.05rem;
  }
  .track-side {
    gap: 0.55rem;
  }
  .track-dur {
    font-size: 0.7rem;
  }
  .track-play {
    width: 2.45rem;
    height: 2.45rem;
  }
}

@media (max-width: 560px) {
  .music-head {
    padding-top: 2.3rem;
  }
  .track-row {
    grid-template-columns: 1.6rem 3rem minmax(0, 1fr) auto;
    gap: 0.65rem;
    padding: 0.9rem 0.65rem;
  }
  .track-cover {
    width: 3rem;
    border-radius: 0.5rem;
  }
  .track-no {
    font-size: 0.88rem;
  }
  .track-dur {
    display: none;
  }
  .track-play {
    width: 2.3rem;
    height: 2.3rem;
  }
  .track-side {
    gap: 0.35rem;
  }
  .track-en {
    display: none;
  }
  .music-sect-head__en {
    display: none;
  }
}
</style>
