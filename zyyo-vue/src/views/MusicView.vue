<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMusicPlayer } from '@/composables/useMusicPlayer'
import { useEditMode } from '@/composables/useEditMode'
import { musicApi } from '@/api'
import { t } from '@/i18n'

/**
 * Music 页 · 唱片机（唱片机版式，色彩语言保留 Leo 本站）。
 *  - 页头：kicker（音乐 · 唱片机）+ 大号 Music + 右侧文案与母带参数
 *  - 舞台：左列黑胶唱片（可拖动快进 / 点击播放，播放中缓慢旋转）+ 右列控制台
 *  - 控制台：曲目铭牌 / 工具 chips / 波形 / 进度轨 / 走带 / 音量 / A 面曲目表 / 快捷键
 *  - 编辑模式：上传曲目（音频 + 封面 + 歌名 + 英文名 + 演唱者）、删除曲目
 */
const { tracks, currentIndex, playing, progress, volume, muted, repeat, select, togglePlay, seek, seekBy, next, prev, ensureAudioGraph, getAnalyser } =
  useMusicPlayer()
const { isEditMode } = useEditMode()

/** 页面本地曲目列表：直接驱动本页模板渲染（不依赖单例引用），同时同步到播放器单例。 */
const localTracks = ref([])

/** 真实音频时长（按曲目 id 缓存），仅用于本页展示 */
const durationMap = ref({})

function effectiveDuration(tr) {
  if (!tr) return 0
  return durationMap.value[tr.id] || tr.duration || 0
}

const totalSeconds = computed(() =>
  localTracks.value.reduce((sum, tr) => sum + effectiveDuration(tr), 0),
)

/* ===================== 展示用派生状态 ===================== */

/** 面板恒有“当前展示曲目”：未选曲时展示第一首（STANDBY） */
const displayIndex = computed(() => (currentIndex.value >= 0 ? currentIndex.value : 0))
const displayTrack = computed(() => localTracks.value[displayIndex.value] || null)
const isLive = computed(() => currentIndex.value >= 0)

const displayDuration = computed(() => effectiveDuration(displayTrack.value))
const progPct = computed(() => (isLive.value ? progress.value : 0))
const elapsed = computed(() => (progPct.value / 100) * displayDuration.value)

const subLine = computed(() => {
  const tr = displayTrack.value
  if (!tr) return ''
  return [tr.enTitle, tr.artist].filter(Boolean).join(' · ')
})

const vinylStatus = computed(() => {
  if (!isLive.value) return t('music.statusStandby')
  return playing.value ? t('music.statusNowSpinning') : t('music.statusPaused')
})

const isSpinning = computed(() => isLive.value && playing.value)

/* ===================== 封面 / 唱片标签 ===================== */

function hueOf(seed) {
  return ((Number(seed) || 0) % 8) * 45 + 210
}

function labelStyle() {
  const tr = displayTrack.value
  if (!tr) return {}
  if (tr.cover) {
    return {
      backgroundImage: `url(${tr.cover})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  }
  const hue = hueOf(tr.coverSeed)
  return {
    backgroundImage: `radial-gradient(circle at 38% 30%, hsl(${hue} 62% 60%), hsl(${(hue + 38) % 360} 66% 26%))`,
  }
}

/* ===================== 播放控制 ===================== */

function pad(n) {
  return String(n).padStart(2, '0')
}

function fmtTime(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** 在用户手势里建音频图：频谱需要 AnalyserNode，晚建会被自动播放策略挂起 */
function primeAudioGraph() {
  if (displayTrack.value?.url) ensureAudioGraph()
}

/** 主播放键：未选曲时从第一首开始 */
function toggleMain() {
  if (!displayTrack.value) return
  primeAudioGraph()
  if (!isLive.value) {
    select(displayIndex.value)
    return
  }
  togglePlay()
}

function onRowClick(i) {
  primeAudioGraph()
  if (isLive.value && currentIndex.value === i) togglePlay()
  else select(i)
}

const volumePct = computed({
  get: () => Math.round(volume.value * 100),
  set: (v) => {
    const num = Number(v)
    if (Number.isFinite(num)) volume.value = Math.min(1, Math.max(0, num / 100))
  },
})

function toggleRepeat() {
  repeat.value = !repeat.value
}

function toggleMute() {
  muted.value = !muted.value
}

/* ===================== 黑胶拖动 ===================== */

const manualDeg = ref(0)
const vinylDragging = ref(false)
const glare = ref({ gx: 50, gy: 40 })

let dragStartX = 0
let dragStartPct = 0
let dragStartDeg = 0
let dragMoved = 0
let dragStartedPlay = false

const vinylStyle = computed(() => ({
  '--gx': glare.value.gx + '%',
  '--gy': glare.value.gy + '%',
}))

function onVinylDown(e) {
  if (!displayTrack.value) return
  primeAudioGraph()
  dragStartedPlay = !isLive.value
  if (!isLive.value) select(displayIndex.value)
  vinylDragging.value = true
  dragMoved = 0
  dragStartX = e.clientX
  dragStartPct = progress.value
  dragStartDeg = manualDeg.value
  e.currentTarget?.setPointerCapture?.(e.pointerId)
}

function onVinylMove(e) {
  // 悬停光斑
  const rect = e.currentTarget.getBoundingClientRect()
  glare.value = {
    gx: Math.round(((e.clientX - rect.left) / rect.width) * 100),
    gy: Math.round(((e.clientY - rect.top) / rect.height) * 100),
  }

  if (!vinylDragging.value) return
  const dx = e.clientX - dragStartX
  dragMoved = Math.max(dragMoved, Math.abs(dx))
  // 唱片随手转动 + 按位移比例快进
  manualDeg.value = dragStartDeg + dx * 0.5
  const width = rect.width || 1
  seek(dragStartPct + (dx / width) * 100)
}

function onVinylUp() {
  if (!vinylDragging.value) return
  vinylDragging.value = false
  // 位移很小视为“点击唱片”：已经在 pointerdown 里点唱时不再反向暂停
  if (dragMoved < 6 && !dragStartedPlay) toggleMain()
  dragStartedPlay = false
}

/* ===================== 进度轨拖动 ===================== */

const railRef = ref(null)
const railDrag = ref(false)
const railHoverPct = ref(null)

function pctFromEvent(e) {
  const el = railRef.value
  if (!el) return 0
  const rect = el.getBoundingClientRect()
  return ((e.clientX - rect.left) / rect.width) * 100
}

function onRailDown(e) {
  if (!displayTrack.value) return
  if (!isLive.value) select(displayIndex.value)
  railDrag.value = true
  seek(pctFromEvent(e))
  window.addEventListener('pointermove', onRailMove)
  window.addEventListener('pointerup', onRailUp)
}

function onRailMove(e) {
  if (!railDrag.value) return
  seek(pctFromEvent(e))
}

function onRailUp() {
  railDrag.value = false
  window.removeEventListener('pointermove', onRailMove)
  window.removeEventListener('pointerup', onRailUp)
}

function onRailHover(e) {
  railHoverPct.value = Math.max(0, Math.min(100, pctFromEvent(e)))
}

/* ===================== 波形画布 ===================== */

const waveRef = ref(null)
/** synth = 设计好的静态曲线；spectrum = 正在跑真实频谱 */
const waveMode = ref('synth')
let waveCtx = null
let waveW = 0
let waveH = 0
let rafId = 0
let smoothPct = 0

let waveBars = []
let waveBarsKey = ''

function barRandom(i, seed) {
  const x = Math.sin(i * 127.1 + seed * 311.7 + 4.17) * 43758.5453
  return x - Math.floor(x)
}

/** 生成一版振幅曲线（换曲或换宽度时重建）：随机峰值 + 缓慢包络，接近真实频谱 */
function buildBars(count, seed) {
  waveBars = []
  for (let i = 0; i < count; i += 1) {
    const r1 = barRandom(i, seed)
    const r2 = barRandom(i * 1.37 + 11, seed)
    const env = 0.42 + 0.58 * Math.abs(Math.sin(i * 0.12 + seed * 0.55))
    let amp = 0.09 + 0.94 * Math.pow(0.55 * r1 + 0.45 * r2, 0.7) * env
    // 偶尔来一个高音峰
    if (i % 17 === 3) amp = Math.min(1, amp * 1.6)
    waveBars.push(Math.min(1, amp))
  }
}

function resizeWave() {
  const el = waveRef.value
  if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  waveW = el.clientWidth
  waveH = el.clientHeight
  if (!waveW || !waveH) return
  el.width = Math.round(waveW * dpr)
  el.height = Math.round(waveH * dpr)
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  waveCtx = ctx

  const count = Math.max(12, Math.floor(waveW / 5))
  const seed = Number(displayTrack.value?.id) || 1
  const key = `${count}-${seed}`
  if (key !== waveBarsKey) {
    buildBars(count, seed)
    waveBarsKey = key
    // 柱数变了，旧的频谱快照不再对齐
    frozenBars = null
    specPrev = []
  }
}

/* ---------- 真实频谱 ---------- */

let specData = null
/** 逐条下落惯性：上升即时、回落有缓动 */
let specPrev = []
/** 全局增益：按 90 分位定标，避免整条波形贴地或全部顶格 */
let specGain = 1
/** 暂停时冻结最后一帧频谱，避免画面跳回设计曲线 */
let frozenBars = null

/**
 * 读一次频域数据，映射成与柱子等宽的高度数组。
 * 低频能量远大于高频：先做对数分箱 + 按位置补偿，
 * 再用 90 分位做全局定标，让响的部分顶格、轻的部分仍有层次。
 */
function readSpectrum() {
  const analyser = getAnalyser()
  if (!analyser || !waveBars.length) return null

  const count = waveBars.length
  if (!specData || specData.length !== analyser.frequencyBinCount) {
    specData = new Uint8Array(analyser.frequencyBinCount)
  }
  if (specPrev.length !== count) specPrev = new Array(count).fill(0)
  analyser.getByteFrequencyData(specData)

  const bins = specData.length
  const topBin = Math.max(8, Math.floor(bins * 0.5)) // 高频尾巴基本是空的，砍掉
  const raw = new Array(count)
  const sample = []
  let peakAll = 0

  for (let i = 0; i < count; i += 1) {
    // 对数分箱：低频分到更多柱子，符合听感
    const from = Math.floor(Math.pow(i / count, 2) * topBin)
    const to = Math.max(from + 1, Math.floor(Math.pow((i + 1) / count, 2) * topBin))
    let peak = 0
    for (let k = from; k < to && k < bins; k += 1) {
      if (specData[k] > peak) peak = specData[k]
    }
    const tilt = 1 + 1.3 * (i / count)
    let amp = Math.pow(Math.min(1, (peak / 255) * tilt), 0.8)
    amp = Math.max(amp, specPrev[i] * 0.72) // 下落惯性
    if (!Number.isFinite(amp)) amp = 0
    specPrev[i] = amp
    raw[i] = amp
    if (i % 3 === 0) sample.push(amp)
  }

  // 用 90 分位定标：只有最响的那批能顶到满格
  sample.sort((a, b) => a - b)
  const p90 = sample[Math.floor(sample.length * 0.9)] || 0
  const want = Math.min(3.4, 0.9 / Math.max(p90, 0.06))
  specGain += (want - specGain) * 0.08

  const out = new Array(count)
  for (let i = 0; i < count; i += 1) {
    out[i] = Math.max(0.05, Math.min(1, Math.pow(raw[i] * specGain, 0.85)))
    if (out[i] > peakAll) peakAll = out[i]
  }

  frozenBars = out
  // 真有声音时才宣称自己在跑频谱
  if (peakAll > 0.12 && waveMode.value !== 'spectrum') waveMode.value = 'spectrum'
  return out
}

function drawWave(pct, ts) {
  if (!waveCtx || !waveBars.length) return
  const ctx = waveCtx
  const styles = getComputedStyle(waveRef.value)
  const accent = styles.getPropertyValue('--accent').trim() || '#ff8282'
  const ink = styles.getPropertyValue('--text').trim() || '#1e293b'

  ctx.clearRect(0, 0, waveW, waveH)
  const barW = 2
  const gap = 3
  const step = barW + gap
  const playedX = (pct / 100) * waveW
  const mid = waveH / 2
  const live = isSpinning.value
  const pulseBase = ts || 0

  // 播放中优先用真实频谱；没有音频图 / 暂停时退回静态曲线与上一帧快照
  const spectrum = live ? readSpectrum() : null
  const bars = spectrum || frozenBars || waveBars
  const modulate = !spectrum && !frozenBars && live

  for (let i = 0; i < bars.length; i += 1) {
    const x = i * step
    if (x > waveW) break
    const pulse = modulate ? 0.88 + 0.12 * Math.sin(pulseBase / 320 + i * 0.55) : 1
    const h = Math.max(3, (bars[i] || 0) * (waveH - 6) * pulse)
    ctx.globalAlpha = x < playedX ? 0.92 : 0.26
    ctx.fillStyle = x < playedX ? accent : ink
    ctx.fillRect(x, mid - h / 2, barW, h)
  }
  ctx.globalAlpha = 1
}

function targetPct() {
  return isLive.value ? progress.value : 0
}

function frame(ts) {
  rafId = requestAnimationFrame(frame)
  smoothPct += (targetPct() - smoothPct) * 0.16
  drawWave(smoothPct, ts)
}

function stopRaf() {
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
}

function syncRaf() {
  stopRaf()
  smoothPct = targetPct()
  if (isSpinning.value) rafId = requestAnimationFrame(frame)
  else drawWave(smoothPct)
}

/* ===================== 键盘操作 ===================== */

function onKeydown(e) {
  if (showUpload.value) return
  const tag = (e.target?.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return
  if (!displayTrack.value) return

  switch (e.key) {
    case ' ':
      // 焦点在按钮 / 链接上时交给原生行为，避免空格触发两次播放切换
      if (e.target?.closest?.('button, a, [role="button"], input, textarea, select')) return
      e.preventDefault()
      toggleMain()
      break
    case 'ArrowLeft':
      e.preventDefault()
      if (isLive.value) seekBy(-5)
      break
    case 'ArrowRight':
      e.preventDefault()
      if (isLive.value) seekBy(5)
      break
    case 'ArrowUp':
      e.preventDefault()
      volume.value = Math.min(1, volume.value + 0.08)
      break
    case 'ArrowDown':
      e.preventDefault()
      volume.value = Math.max(0, volume.value - 0.08)
      break
    case 'm':
    case 'M':
      toggleMute()
      break
    default:
      break
  }
}

/* ===================== 编辑模式：上传 / 删除 ===================== */

const showUpload = ref(false)
const uploading = ref(false)
const uploadMsg = ref('')
const form = ref({
  file: null,
  cover: null,
  title: '',
  enTitle: '',
  artist: '',
})

function openUpload() {
  uploadMsg.value = ''
  showUpload.value = true
}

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
    if (form.value.enTitle.trim()) fd.append('enTitle', form.value.enTitle.trim())
    fd.append('artist', form.value.artist.trim())
    await musicApi.uploadTrack(fd)
    form.value = { file: null, cover: null, title: '', enTitle: '', artist: '' }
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

/* ===================== 生命周期 ===================== */

let ro = null
let themeObserver = null

function ensureWave() {
  nextTick(() => {
    if (!waveRef.value) return
    if (ro) ro.disconnect()
    ro = new ResizeObserver(() => {
      resizeWave()
      drawWave(smoothPct)
    })
    ro.observe(waveRef.value)
    resizeWave()
    smoothPct = targetPct()
    drawWave(smoothPct)
  })
}

watch([displayTrack, () => localTracks.value.length], () => ensureWave())
/* 换曲后频谱要重新起跳，别带着上一首的形状 */
watch(
  () => displayTrack.value?.id,
  () => {
    specPrev = []
    frozenBars = null
    waveMode.value = 'synth'
  },
)
watch([() => playing.value, () => isLive.value], () => syncRaf())
watch(progress, (v) => {
  if (!rafId) {
    smoothPct = v
    drawWave(v)
  }
})

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  themeObserver = new MutationObserver(() => drawWave(smoothPct))
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

  if (localTracks.value.length) {
    ensureWave()
    return
  }
  // 播放器曲目为空时加载（与抽屉/首页共用同一份列表）
  for (let i = 0; i < 3; i++) {
    if (await loadTracks()) {
      ensureWave()
      return
    }
    await new Promise((r) => setTimeout(r, 1200))
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('pointermove', onRailMove)
  window.removeEventListener('pointerup', onRailUp)
  stopRaf()
  if (ro) ro.disconnect()
  if (themeObserver) themeObserver.disconnect()
})
</script>

<template>
  <div class="container container--board music-page">
    <div class="shell">
    <!-- 页头 -->
    <header class="music-head">
      <div class="head-main">
        <p class="kicker">
          <span class="kicker__dot" aria-hidden="true"></span>
          {{ t('music.kicker') }}
        </p>
        <h1>Music</h1>
      </div>

      <div class="head-side">
        <p class="tagline">{{ t('music.tagline') }}</p>
        <p class="meta">
          <span>{{ t('music.metaTracks', { n: localTracks.length }) }}</span>
          <span>{{ t('music.metaRpm') }}</span>
          <span>{{ t('music.metaMaster') }}</span>
        </p>
        <div class="head-tools">
          <button v-if="isEditMode" class="upload-btn" @click="openUpload">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
            {{ t('music.upload') }}
          </button>
        </div>
      </div>
    </header>

    <!-- 唱片机舞台 -->
    <div class="stage">
      <!-- 左：黑胶 -->
      <div class="vinyl-col">
        <div
          class="vinyl"
          :data-spinning="isSpinning ? 'true' : 'false'"
          :style="vinylStyle"
          role="slider"
          tabindex="0"
          :aria-label="displayTrack ? `${displayTrack.title} · ${t('music.vinylAria')}` : t('music.vinylAria')"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(progPct)"
          @pointerdown="onVinylDown"
          @pointermove="onVinylMove"
          @pointerup="onVinylUp"
          @pointercancel="onVinylUp"
        >
          <span class="vinyl-body" :style="{ transform: `rotate(${manualDeg}deg)` }">
            <span class="disc-spin">
              <span class="disc-grooves" aria-hidden="true"></span>
              <span class="disc-sheen" aria-hidden="true"></span>
              <span class="disc-grain" aria-hidden="true"></span>
              <span class="disc-label" :style="labelStyle()">
                <svg
                  v-if="!displayTrack || !displayTrack.cover"
                  class="label-glyph"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.3"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 18V6l10-2v12" />
                  <circle cx="6.5" cy="18" r="2.5" />
                  <circle cx="16.5" cy="16" r="2.5" />
                </svg>
              </span>
            </span>
            <span class="disc-spindle" aria-hidden="true"></span>
          </span>
          <span class="vinyl-glare" aria-hidden="true"></span>
        </div>

        <p class="vinyl-caption">
          <span>{{ t('music.vinylSeries') }}</span>
          <span :class="{ 'is-live': isSpinning }">{{ vinylStatus }}</span>
        </p>
      </div>

      <!-- 右：控制台 -->
      <div class="console">
        <div v-if="displayTrack" class="panel">
          <div class="panel-head">
            <div class="panel-title" :key="displayTrack.id">
              <span class="panel-side">{{ t('music.panelSide', { n: pad(displayIndex + 1) }) }}</span>
              <h2 class="panel-name">{{ displayTrack.title }}</h2>
              <em class="panel-sub">{{ subLine }}</em>
            </div>

            <div class="panel-flags">
              <button
                type="button"
                class="chip"
                :data-on="repeat ? 'true' : 'false'"
                :aria-pressed="repeat"
                @click="toggleRepeat"
              >
                {{ t('music.chipLoop') }}
              </button>
              <button
                type="button"
                class="chip"
                :data-on="muted ? 'true' : 'false'"
                :aria-pressed="muted"
                @click="toggleMute"
              >
                {{ t('music.chipMute') }}
              </button>
            </div>
          </div>

          <canvas
            ref="waveRef"
            :data-wave="waveMode"
            class="panel-wave"
            :class="{ 'is-live': isSpinning }"
            aria-hidden="true"
          ></canvas>

          <div
            ref="railRef"
            class="rail"
            role="slider"
            tabindex="0"
            :aria-label="t('music.seekAria')"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(progPct)"
            @pointerdown="onRailDown"
            @pointermove="onRailHover"
            @pointerleave="railHoverPct = null"
          >
            <span class="rail-track" aria-hidden="true"></span>
            <span class="rail-fill" :style="{ transform: `scaleX(${progPct / 100})` }" aria-hidden="true"></span>
            <span
              class="rail-dot"
              :style="{ left: `${progPct}%` }"
              :class="{ 'is-live': isSpinning }"
              aria-hidden="true"
            ></span>
            <span
              v-if="railHoverPct !== null"
              class="rail-bubble"
              :style="{ left: `${railHoverPct}%` }"
              aria-hidden="true"
            >
              {{ fmtTime((railHoverPct / 100) * displayDuration) }}
            </span>
          </div>

          <div class="panel-row">
            <p class="panel-time mono">
              <strong>{{ fmtTime(elapsed) }}</strong>
              <span>/ {{ fmtTime(displayDuration) }}</span>
            </p>

            <div class="panel-transport">
              <button type="button" class="tbtn" :aria-label="t('music.prevTrack')" @click="prev">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M17.5 5.5 8.5 12l9 6.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M5.5 5.5v13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                </svg>
              </button>

              <button
                type="button"
                class="tbtn tbtn--play"
                :class="{ 'is-on': isSpinning }"
                :aria-label="isSpinning ? t('music.pause') : t('music.play')"
                @click="toggleMain"
              >
                <svg v-if="isSpinning" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M9 6v12M15 6v12" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                </svg>
                <svg v-else viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M8.5 5.2 19 12 8.5 18.8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
                </svg>
              </button>

              <button type="button" class="tbtn" :aria-label="t('music.nextTrack')" @click="next">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M6.5 5.5 15.5 12l-9 6.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M18.5 5.5v13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
                </svg>
              </button>
            </div>

            <label class="panel-volume">
              <button
                type="button"
                class="vol-icon"
                :aria-label="t('music.chipMute')"
                @click.prevent.stop="toggleMute"
              >
                <svg v-if="muted || volume === 0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                  <path d="M4 9h3l4-3v12l-4-3H4z" />
                  <path d="M15.5 9.5l5 5M20.5 9.5l-5 5" />
                </svg>
                <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
                  <path d="M4 9h3l4-3v12l-4-3H4z" />
                  <path d="M15 8.5a4.5 4.5 0 0 1 0 7M17.5 6a8 8 0 0 1 0 12" />
                </svg>
              </button>
              <input
                v-model.number="volumePct"
                type="range"
                min="0"
                max="100"
                step="1"
                :aria-label="t('music.volumeLabel')"
              />
            </label>
          </div>
        </div>

        <!-- A 面曲目表 -->
        <div v-if="localTracks.length" class="list">
          <p class="list-head">
            <span>{{ t('music.listTitle') }}</span>
            <span class="list-head__meta">
              {{ t('music.listCount', { n: localTracks.length }) }}
              <em v-if="totalSeconds">{{ t('music.libraryStat', { time: fmtTime(totalSeconds) }) }}</em>
            </span>
          </p>

          <ol class="list-body">
            <li v-for="(tr, i) in localTracks" :key="tr.id" class="list-item">
              <div
                class="list-row"
                role="button"
                tabindex="0"
                :data-active="isLive && currentIndex === i ? 'true' : 'false'"
                @click="onRowClick(i)"
                @keydown.enter.prevent="onRowClick(i)"
                @keydown.space.prevent="onRowClick(i)"
              >
                <span class="list-index mono">
                  <span v-if="isLive && currentIndex === i" class="list-bars" :class="{ 'is-live': isSpinning }" aria-hidden="true">
                    <i></i><i></i><i></i>
                  </span>
                  <template v-else>{{ pad(i + 1) }}</template>
                </span>

                <span class="list-copy">
                  <strong>{{ tr.title }}</strong>
                  <em>{{ tr.enTitle ? `${tr.enTitle} · ${tr.artist}` : tr.artist }}</em>
                </span>

                <span class="list-time mono">{{ fmtTime(effectiveDuration(tr)) }}</span>

                <span class="list-arrow" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </span>

                <button
                  v-if="isEditMode"
                  type="button"
                  class="row-del"
                  :aria-label="t('music.deleteTrackAria', { title: tr.title })"
                  :title="t('music.deleteTrackTitle')"
                  @click.stop="removeTrack(tr, i)"
                >
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12" />
                  </svg>
                </button>
              </div>
            </li>
          </ol>

          <p class="keys mono">
            <span>{{ t('music.keysHint') }}</span>
          </p>
        </div>

        <!-- 空态 -->
        <div v-else class="list-empty">
          <p class="list-empty__title">{{ t('music.empty') }}</p>
          <p v-if="isEditMode" class="list-empty__hint">{{ t('music.emptyEditHint') }}</p>
        </div>
      </div>
    </div>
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
          <span class="upload-label">{{ t('music.enTitleLabel') }}</span>
          <input v-model="form.enTitle" class="upload-input" type="text" :placeholder="t('music.enTitlePlaceholder')" />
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
/* ============================================================
   唱片机页面：舞台式布局（黑胶 + 唱臂 + A 面曲目表），
   颜色全部走 Leo 本站令牌（亮色 / 暗色自动适配）
   ============================================================ */

.music-page {
  padding-top: 2.2rem;
  padding-bottom: 4rem;
}

/* 唱片机整体：装进本站的玻璃卡片，压住背景图的杂色 */
.shell {
  position: relative;
  padding: clamp(1.3rem, 2.6vw, 2.5rem);
  border-radius: var(--card-radius);
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  backdrop-filter: blur(18px) saturate(1.05);
  -webkit-backdrop-filter: blur(18px) saturate(1.05);
  box-shadow: var(--card-shadow-hover);
}
.shell::before {
  content: '';
  position: absolute;
  inset-inline: 1rem;
  top: 0;
  height: 2px;
  border-radius: 0 0 2px 2px;
  background: linear-gradient(
    90deg,
    rgba(255, 130, 130, 0.6),
    rgba(255, 130, 130, 0.16) 55%,
    transparent
  );
  pointer-events: none;
}

/* ---------- 页头 ---------- */
.music-head {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(15rem, 0.85fr);
  align-items: end;
  gap: clamp(1.5rem, 3vw, 3rem);
  padding-bottom: clamp(2rem, 3vw, 3rem);
}

.head-main {
  min-width: 0;
}

.kicker {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--accent);
}

.kicker__dot {
  width: 5px;
  height: 5px;
  flex: none;
  background: currentColor;
  transform: rotate(45deg);
}

.music-head h1 {
  margin: 0.85rem 0 0;
  font-family: var(--font-serif);
  font-size: clamp(2.5rem, 5.6vw, 4rem);
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1.02;
  color: var(--text);
}

.head-side {
  display: grid;
  gap: 0.85rem;
  padding-bottom: 0.2rem;
}

.tagline {
  margin: 0;
  font-size: 0.92rem;
  line-height: 1.75;
  color: var(--muted);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1rem;
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.62rem;
  letter-spacing: 0.16em;
  color: var(--faint);
}
.meta span {
  position: relative;
  padding-left: 0.7rem;
}
.meta span::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  width: 3px;
  height: 3px;
  background: var(--accent);
  opacity: 0.7;
  transform: translateY(-50%) rotate(45deg);
}

.head-tools {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.8rem;
  min-height: 1.6rem;
}

.upload-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.4rem 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: transparent;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 0.66rem;
  letter-spacing: 0.12em;
  transition: color 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;
}
.upload-btn:hover {
  color: var(--accent);
  border-color: var(--accent);
  background: var(--accent-soft);
}

/* ---------- 舞台 ---------- */
.stage {
  display: grid;
  grid-template-columns: minmax(0, 0.94fr) minmax(0, 1.06fr);
  align-items: start;
  gap: clamp(2rem, 4.5vw, 4.5rem);
}

/* ---------- 黑胶 ---------- */
.vinyl-col {
  position: sticky;
  top: 5.5rem;
  align-self: stretch;
  align-content: center;
  display: grid;
  justify-items: center;
  gap: 1.35rem;
  min-width: 0;
}

.vinyl {
  position: relative;
  width: min(100%, 26rem);
  aspect-ratio: 1 / 1;
  border-radius: 50%;
  cursor: grab;
  touch-action: pan-y;
  will-change: transform;
}
.vinyl:active {
  cursor: grabbing;
}
.vinyl:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: 12px;
}

.vinyl-body {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  will-change: transform;
}

@keyframes disc-spin {
  to {
    transform: rotate(360deg);
  }
}

.disc-spin {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  animation: disc-spin 9s linear infinite;
  animation-play-state: paused;
  background:
    radial-gradient(circle at 26% 18%, rgba(255, 255, 255, 0.16) 0%, transparent 48%),
    repeating-radial-gradient(circle, rgba(255, 255, 255, 0.05) 0 1px, rgba(0, 0, 0, 0.24) 1px 2px),
    repeating-radial-gradient(circle, transparent 0 11px, rgba(0, 0, 0, 0.32) 11px 12px),
    radial-gradient(circle at 40% 30%, #23212a 0%, #16151a 34%, #0d0c10 70%, #070608 100%);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.14),
    inset 0 0 0 3px rgba(0, 0, 0, 0.8),
    0 0 0 1px rgba(0, 0, 0, 0.9),
    0 2rem 3.4rem -1.8rem rgba(15, 23, 42, 0.55),
    0 0 0 0.01px rgba(255, 255, 255, 0.04);
}

.vinyl[data-spinning='true'] .disc-spin {
  animation-play-state: running;
}

.disc-grooves,
.disc-sheen,
.disc-grain {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
}

.disc-grooves {
  background: radial-gradient(circle, transparent 0 94%, rgba(255, 255, 255, 0.1) 96%, transparent 100%);
}

.disc-sheen {
  mix-blend-mode: screen;
  background: conic-gradient(
    from 188deg,
    rgba(255, 255, 255, 0) 0deg,
    rgba(255, 210, 210, 0.14) 12deg,
    rgba(255, 255, 255, 0.04) 32deg,
    transparent 54deg 150deg,
    rgba(255, 255, 255, 0.035) 168deg,
    transparent 190deg 296deg,
    rgba(255, 200, 200, 0.05) 314deg,
    transparent 340deg
  );
  -webkit-mask: radial-gradient(circle, transparent 0 33%, #000 35% 88%, transparent 97%);
  mask: radial-gradient(circle, transparent 0 33%, #000 35% 88%, transparent 97%);
}

.disc-grain {
  opacity: 0.06;
  mix-blend-mode: overlay;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='0.7'/%3E%3C/svg%3E");
}

.disc-label {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 38%;
  aspect-ratio: 1 / 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  overflow: hidden;
  display: grid;
  place-items: center;
  color: rgba(255, 255, 255, 0.9);
  background-color: #12100e;
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.42),
    inset 0 0 0 4px rgba(0, 0, 0, 0.35),
    inset 0 0 26px rgba(0, 0, 0, 0.42),
    0 0 0 1px rgba(0, 0, 0, 0.9),
    0 6px 20px -10px rgba(0, 0, 0, 0.95);
}

.disc-label::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  mix-blend-mode: screen;
  pointer-events: none;
  background: radial-gradient(58% 46% at 28% 18%, rgba(255, 255, 255, 0.2) 0%, transparent 62%);
}

.label-glyph {
  position: relative;
  width: 42%;
  height: 42%;
  opacity: 0.9;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.35));
}

.disc-spindle {
  position: absolute;
  z-index: 3;
  top: 50%;
  left: 50%;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle at 36% 30%, #ffe9d1 0%, var(--now-digit) 46%, rgba(0, 0, 0, 0.6) 100%);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.7), 0 0 14px rgba(201, 168, 130, 0.35);
}

.vinyl-glare {
  position: absolute;
  inset: 0;
  z-index: 4;
  border-radius: 50%;
  pointer-events: none;
  opacity: 0;
  mix-blend-mode: screen;
  background: radial-gradient(
    42% 32% at var(--gx, 50%) var(--gy, 40%),
    rgba(255, 255, 255, 0.16) 0%,
    rgba(255, 255, 255, 0.05) 38%,
    transparent 70%
  );
  transition: opacity 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}
.vinyl:hover .vinyl-glare {
  opacity: 1;
}

.vinyl-caption {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  width: min(100%, 26rem);
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.6rem;
  letter-spacing: 0.2em;
  color: var(--faint);
}
.vinyl-caption .is-live {
  color: var(--accent);
}

/* ---------- 控制台 ---------- */
.console {
  display: grid;
  gap: clamp(1.75rem, 3vw, 2.75rem);
  min-width: 0;
  padding-top: 0.25rem;
}

.panel {
  display: grid;
  gap: 1rem;
  padding-top: 1.1rem;
  border-top: 1px solid var(--card-border);
  position: relative;
}
.panel::before {
  content: '';
  position: absolute;
  inset-inline: 0;
  top: -1px;
  height: 1px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--accent) 70%, transparent),
    color-mix(in srgb, var(--accent) 22%, transparent) 55%,
    transparent
  );
  pointer-events: none;
}

.panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.panel-title {
  display: grid;
  gap: 0.28rem;
  min-width: 0;
  animation: panel-title-in 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes panel-title-in {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.panel-side {
  font-family: var(--font-mono);
  font-size: 0.65rem;
  letter-spacing: 0.22em;
  color: var(--accent);
}

.panel-name {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(1.5rem, 2.6vw, 1.95rem);
  font-weight: 600;
  line-height: 1.25;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
}

.panel-sub {
  font-family: var(--font-mono);
  font-size: 0.6rem;
  font-style: normal;
  letter-spacing: 0.14em;
  color: var(--faint);
  overflow: hidden;
  text-overflow: ellipsis;
}

.panel-flags {
  display: flex;
  gap: 0.45rem;
  padding-top: 0.15rem;
}

.chip {
  min-height: 32px;
  padding: 0 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--card-border-hover);
  background: rgba(255, 255, 255, 0.03);
  color: var(--text);
  opacity: 0.8;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  transition: color 0.25s ease, border-color 0.25s ease, background-color 0.25s ease, opacity 0.25s ease;
}
.chip:hover {
  opacity: 1;
  border-color: var(--accent);
}
.chip[data-on='true'] {
  background: var(--accent);
  border-color: var(--accent);
  color: #2a1010;
}

.panel-wave {
  display: block;
  width: 100%;
  height: 54px;
  opacity: 0.74;
  transition: opacity 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}
.panel-wave.is-live {
  opacity: 1;
}

/* 进度轨 */
.rail {
  position: relative;
  display: flex;
  align-items: center;
  height: 40px;
  cursor: pointer;
  touch-action: none;
}
.rail:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: 6px;
}

.rail-track {
  width: 100%;
  height: 3px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--text) 16%, transparent);
}

.rail-fill {
  position: absolute;
  left: 0;
  top: 50%;
  width: 100%;
  height: 3px;
  border-radius: 3px;
  background: var(--accent);
  transform-origin: 0 50%;
  transform: scaleX(0);
  translate: 0 -50%;
}

.rail-dot {
  position: absolute;
  top: 50%;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.18), 0 2px 8px rgba(0, 0, 0, 0.25);
  transform: translate(-50%, -50%);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.rail:hover .rail-dot {
  transform: translate(-50%, -50%) scale(1.3);
}
.rail-dot.is-live {
  animation: dot-pulse 2s ease-in-out infinite;
}
@keyframes dot-pulse {
  0%, 100% { box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.18), 0 0 0 0 var(--accent-soft); }
  50% { box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.18), 0 0 0 6px transparent; }
}

.rail-bubble {
  position: absolute;
  top: -1.3rem;
  padding: 0.15rem 0.4rem;
  border-radius: 5px;
  background: var(--card-bg-solid);
  border: 1px solid var(--card-border);
  color: var(--text);
  font-family: var(--font-mono);
  font-size: 0.6rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
}

/* 走带行 */
.panel-row {
  display: flex;
  align-items: center;
  gap: clamp(0.8rem, 2vw, 1.5rem);
}

.panel-time {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  flex: 0 0 5.4rem;
  margin: 0;
  font-size: 0.68rem;
  letter-spacing: 0.08em;
  font-variant-numeric: tabular-nums;
}
.panel-time strong {
  color: var(--text);
  font-weight: 400;
}
.panel-time span {
  color: var(--faint);
}

.panel-transport {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-inline: auto;
}

.tbtn {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid transparent;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
  transition: color 0.2s ease, background-color 0.22s ease, border-color 0.22s ease,
    transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}
.tbtn svg {
  width: 19px;
  height: 19px;
}
.tbtn:hover {
  color: var(--text);
  background: var(--accent-soft);
}
.tbtn:active {
  transform: scale(0.94);
}

.tbtn--play {
  width: 52px;
  height: 52px;
  border-color: var(--card-border);
  background: var(--card-bg);
  color: var(--text);
}
.tbtn--play svg {
  width: 22px;
  height: 22px;
}
.tbtn--play:hover {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--accent-soft);
}
.tbtn--play.is-on {
  background: var(--accent);
  border-color: var(--accent);
  color: #2a1010;
}
.tbtn--play.is-on:hover {
  color: #2a1010;
  filter: brightness(1.06);
}

.panel-volume {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: clamp(6rem, 12vw, 8rem);
  flex: 0 0 auto;
  margin-left: 0;
  color: var(--faint);
}

.vol-icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 1.4rem;
  height: 1.4rem;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  transition: color 0.2s ease;
}
.vol-icon:hover {
  color: var(--accent);
}
.vol-icon svg {
  width: 15px;
  height: 15px;
}

.panel-volume input[type='range'] {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 28px;
  background: transparent;
  cursor: pointer;
}
.panel-volume input[type='range']::-webkit-slider-runnable-track {
  height: 3px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--text) 16%, transparent);
}
.panel-volume input[type='range']::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 11px;
  height: 11px;
  margin-top: -4px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.12);
}
.panel-volume input[type='range']::-moz-range-track {
  height: 3px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--text) 16%, transparent);
}
.panel-volume input[type='range']::-moz-range-thumb {
  width: 11px;
  height: 11px;
  border: 0;
  border-radius: 50%;
  background: var(--accent);
}

/* ---------- A 面曲目表 ---------- */
.list {
  min-width: 0;
}

.list-head {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin: 0 0 0.4rem;
  font-family: var(--font-mono);
  font-size: 0.6rem;
  letter-spacing: 0.2em;
  color: var(--faint);
}

.list-head__meta {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
}
.list-head__meta em {
  font-style: normal;
  letter-spacing: 0.08em;
  color: var(--faint);
  opacity: 0.75;
}

.list-body {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--card-border);
}

.list-item {
  border-bottom: 1px solid var(--card-border);
}

.list-row {
  display: grid;
  grid-template-columns: 1.7rem minmax(0, 1fr) auto 1.1rem auto;
  align-items: center;
  gap: 0.9rem;
  padding: 0.8rem 0.5rem;
  border-radius: 0.4rem;
  cursor: pointer;
  transition: background-color 0.28s cubic-bezier(0.22, 1, 0.36, 1), color 0.28s ease;
}
.list-row:hover,
.list-row:focus-visible {
  background: var(--accent-soft);
  outline: none;
}

.list-index {
  display: grid;
  place-items: center;
  font-size: 0.68rem;
  color: var(--faint);
}
.list-row[data-active='true'] .list-index {
  color: var(--accent);
}

.list-bars {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
}
.list-bars i {
  width: 2px;
  height: 4px;
  border-radius: 1px;
  background: var(--accent);
  transform-origin: bottom;
}
.list-bars.is-live i {
  animation: bar-rise 1.05s ease-in-out infinite;
}
.list-bars.is-live i:nth-child(2) {
  animation-delay: 0.18s;
}
.list-bars.is-live i:nth-child(3) {
  animation-delay: 0.36s;
}
@keyframes bar-rise {
  0%, 100% { opacity: 0.6; transform: scaleY(0.5); }
  50% { opacity: 1; transform: scaleY(2.6); }
}

.list-copy {
  display: grid;
  gap: 0.12rem;
  min-width: 0;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}
.list-row:hover .list-copy {
  transform: translateX(3px);
}
.list-copy strong {
  font-family: var(--font-serif);
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.list-copy em {
  font-family: var(--font-mono);
  font-style: normal;
  font-size: 0.58rem;
  letter-spacing: 0.12em;
  color: var(--faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.list-time {
  font-size: 0.62rem;
  color: var(--faint);
  font-variant-numeric: tabular-nums;
}

.list-arrow {
  display: grid;
  place-items: center;
  color: var(--muted);
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 0.3s cubic-bezier(0.22, 1, 0.36, 1), transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}
.list-arrow svg {
  width: 13px;
  height: 13px;
}
.list-row:hover .list-arrow {
  opacity: 1;
  transform: translateX(0);
}

.row-del {
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--faint);
  opacity: 0.55;
  transition: color 0.2s ease, border-color 0.2s ease, opacity 0.2s ease, background-color 0.2s ease;
}
.row-del:hover {
  opacity: 1;
  color: #e5484d;
  border-color: rgba(229, 72, 77, 0.35);
  background: rgba(229, 72, 77, 0.08);
}

.keys {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 1rem 0 0;
  font-size: 0.68rem;
  letter-spacing: 0.06em;
  color: var(--muted);
}
.keys kbd {
  display: inline-block;
  min-width: 1.1rem;
  margin: 0 0.15rem;
  padding: 0.05rem 0.25rem;
  border: 1px solid var(--card-border);
  border-radius: 3px;
  text-align: center;
  font-family: inherit;
  font-size: 0.6rem;
  color: var(--text);
  opacity: 0.85;
}

/* ---------- 空态 ---------- */
.list-empty {
  padding: 2.6rem 1rem;
  border: 1px dashed var(--card-border);
  border-radius: var(--card-radius);
  text-align: center;
  color: var(--muted);
}
.list-empty__title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1.05rem;
}
.list-empty__hint {
  margin: 0.4rem 0 0;
  font-size: 0.78rem;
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
}
.upload-submit {
  padding: 0.42rem 1.1rem;
  border-radius: 999px;
  border: none;
  background: var(--accent);
  color: #1a0e0e;
  font-size: 0.82rem;
}
.upload-submit:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

/* ---------- 响应式 ---------- */
@media (max-width: 1024px) {
  .music-head {
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
    gap: 1.5rem;
  }
  .stage {
    grid-template-columns: minmax(0, 1fr);
    gap: clamp(2rem, 5vw, 3rem);
  }
  .vinyl-col {
    position: static;
    width: min(100%, 24rem);
    margin-inline: auto;
  }
}

@media (max-width: 768px) {
  .panel-row {
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .panel-time {
    order: 1;
    min-width: 0;
  }
  .panel-volume {
    order: 2;
    width: 44%;
    margin-left: auto;
  }
  .panel-transport {
    order: 3;
    justify-content: center;
    width: 100%;
  }
  .list-row {
    gap: 0.75rem;
  }
  .music-page {
    padding-top: 1.2rem;
  }
  .shell {
    padding: 1.15rem 1rem 1.4rem;
  }
}

@media (max-width: 560px) {
  .vinyl-col {
    width: min(100%, 18rem);
  }
  .vinyl-caption {
    font-size: 0.54rem;
    letter-spacing: 0.14em;
  }
  .panel-name {
    font-size: 1.35rem;
  }
  .list-row {
    grid-template-columns: 1.5rem minmax(0, 1fr) auto auto;
    gap: 0.6rem;
    padding: 0.7rem 0.35rem;
  }
  .list-arrow {
    display: none;
  }
  .list-copy strong {
    font-size: 0.92rem;
  }
  .list-copy em {
    font-size: 0.52rem;
  }
  .list-time {
    font-size: 0.58rem;
  }
  .keys {
    display: none;
  }
  .panel-wave {
    height: 44px;
  }
  .head-tools {
    flex-wrap: wrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .disc-spin,
  .list-bars i,
  .rail-dot,
  .panel-title {
    animation: none !important;
  }
}
</style>

