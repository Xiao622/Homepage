import { ref, computed, watch } from 'vue'
import { musicApi } from '@/api'

/**
 * 音乐播放器状态（模块级单例）：顶栏、首页 NowPlaying 卡片、抽屉、Music 页共用。
 *
 * 播放策略：
 *  - 曲目带 url（真实音频）→ 用模块级 <audio> 播放，进度监听 timeupdate / ended
 *  - 曲目无 url（占位曲目）→ 保持模拟进度推进，播完自动切下一首
 */
const tracks = ref([])
const currentIndex = ref(-1)
const playing = ref(false)
const progress = ref(0) // 0 ~ 100
const duration = ref(0) // 秒
const open = ref(false)
const volume = ref(0.8) // 0 ~ 1
const muted = ref(false)
const repeat = ref(false) // 单曲循环

let progressTimer = null
let audioEl = null

function getAudio() {
  if (!audioEl) {
    audioEl = new Audio()
    audioEl.preload = 'metadata'
    audioEl.addEventListener('timeupdate', () => {
      if (audioEl.duration > 0) {
        duration.value = audioEl.duration
        progress.value = (audioEl.currentTime / audioEl.duration) * 100
      }
    })
    audioEl.addEventListener('ended', () => {
      // 单曲循环：回到开头继续放，不切歌
      if (repeat.value) {
        audioEl.currentTime = 0
        progress.value = 0
        audioEl.play().catch(() => {})
        return
      }
      progress.value = 0
      next()
    })
    audioEl.addEventListener('play', () => (playing.value = true))
    audioEl.addEventListener('pause', () => (playing.value = false))
  }
  return audioEl
}

/* ---------- 音频图：给 Music 页的实时频谱用 ---------- */

let audioCtx = null
let analyserNode = null

/**
 * 建立 AudioContext + AnalyserNode。
 * 必须在用户手势里调用：自动播放策略下，挂起的 Context 会把声音吞掉。
 */
function ensureAudioGraph() {
  if (analyserNode) {
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
    return analyserNode
  }
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  try {
    const audio = getAudio()
    audioCtx = new Ctx()
    const source = audioCtx.createMediaElementSource(audio)
    analyserNode = audioCtx.createAnalyser()
    analyserNode.fftSize = 1024
    analyserNode.smoothingTimeConstant = 0.72
    source.connect(analyserNode)
    analyserNode.connect(audioCtx.destination)
  } catch {
    audioCtx = null
    analyserNode = null
    return null
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
  return analyserNode
}

function getAnalyser() {
  return analyserNode
}

/** 音量 / 静音同步到真实音频 */
watch([volume, muted], ([v, m]) => {
  if (audioEl) {
    audioEl.volume = v
    audioEl.muted = m
  }
})

async function ensureTracks() {
  if (!tracks.value.length) {
    try {
      const data = await musicApi.getTracks()
      tracks.value = data
    } catch {
      /* 曲目加载失败时保持空列表 */
    }
  }
}

// 抽屉打开时加载播放列表
watch(open, (v) => {
  if (v) ensureTracks()
})

function stopProgress() {
  clearInterval(progressTimer)
  progressTimer = null
}

function play() {
  const track = currentTrack.value
  if (!track) return
  if (track.url) {
    // 真实音频：设置 src 后播放（重复选择同一首时从头播）
    const audio = getAudio()
    audio.volume = volume.value
    audio.muted = muted.value
    if (audio.src !== track.url) {
      audio.src = track.url
      audio.currentTime = 0
    } else if (audio.paused) {
      audio.currentTime = 0
    }
    audio.play().catch(() => {
      /* 自动播放被拦截时保持静默，用户可手动点击 */
    })
    return
  }
  // 占位曲目：模拟推进（演示 3 分钟）
  playing.value = true
  duration.value = track.duration || 180
  stopProgress()
  progressTimer = setInterval(() => {
    const step = 100 / ((track.duration || 180) / 0.6)
    progress.value += step
    if (progress.value >= 100) {
      if (repeat.value) {
        progress.value = 0
        return
      }
      progress.value = 0
      next()
    }
  }, 600)
}

function pause() {
  playing.value = false
  stopProgress()
  if (audioEl && !audioEl.paused) audioEl.pause()
}

async function select(index) {
  await ensureTracks()
  if (index < 0 || index >= tracks.value.length) return
  // 切歌时先停旧音频
  if (audioEl) {
    audioEl.pause()
    audioEl.removeAttribute('src')
  }
  stopProgress()
  currentIndex.value = index
  progress.value = 0
  play()
}

function togglePlay() {
  if (currentIndex.value < 0) {
    select(0)
    return
  }
  const track = currentTrack.value
  if (track && track.url && audioEl) {
    // 真实音频：交给 audio 自身的 paused 状态
    if (audioEl.paused) {
      audioEl.play().catch(() => {})
    } else {
      audioEl.pause()
    }
    return
  }
  playing.value ? pause() : play()
}

/** 按百分比跳转（0~100）：真实音频改 currentTime，占位曲目只推进进度 */
function seek(percent) {
  const track = currentTrack.value
  if (!track) return
  const pct = Math.max(0, Math.min(100, Number(percent) || 0))
  if (track.url && audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
    audioEl.currentTime = (pct / 100) * audioEl.duration
  }
  progress.value = pct
}

/** 按秒快进 / 快退 */
function seekBy(seconds) {
  const track = currentTrack.value
  if (!track) return
  const total =
    track.url && audioEl && Number.isFinite(audioEl.duration) && audioEl.duration > 0
      ? audioEl.duration
      : track.duration || 180
  const current = (progress.value / 100) * total
  seek(((current + seconds) / total) * 100)
}

function next() {
  if (currentIndex.value < 0) return select(0)
  select((currentIndex.value + 1) % tracks.value.length)
}
function prev() {
  if (currentIndex.value < 0) return select(0)
  select((currentIndex.value - 1 + tracks.value.length) % tracks.value.length)
}

function close() {
  open.value = false
}

function toggleDrawer() {
  open.value = !open.value
}

const currentTrack = computed(() =>
  currentIndex.value >= 0 ? tracks.value[currentIndex.value] : null,
)

export function useMusicPlayer() {
  return {
    tracks,
    currentIndex,
    currentTrack,
    playing,
    progress,
    duration,
    open,
    volume,
    muted,
    repeat,
    ensureTracks,
    select,
    togglePlay,
    seek,
    seekBy,
    next,
    prev,
    close,
    toggleDrawer,
    ensureAudioGraph,
    getAnalyser,
  }
}
