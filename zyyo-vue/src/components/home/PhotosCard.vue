<script setup>
import { ref, computed, onMounted } from 'vue'
import { photosApi } from '@/api'
import { getStaticHome } from '@/api/staticHome'
import { t } from '@/i18n'
import { photoSmall, photoThumb, onThumbError } from '@/utils/photoThumb'

/**
 * 首页 Photos 卡：封面流（cover flow）。
 *  - 一排照片以 3D 透视扇形摊开：正中一张正对镜头，越往两边越向后仰、缩得越小、压得越暗
 *  - 点两侧照片 / 左右箭头切一张，整排一起转过去；首尾箭头自动禁用
 *  - 取最近 5 张（缩略图），初始把中间那张摆正（左右各有邻居，扇形才对称）
 *  - 点「View all →」进 /photos 全量照片墙
 */
const boot = getStaticHome()
const photos = ref(boot?.photos?.length ? boot.photos : [])
const active = ref(Math.floor(photos.value.length / 2))
const loading = ref(!photos.value.length)

onMounted(async () => {
  try {
    const data = await photosApi.getPhotos({ limit: 5 })
    const list = (data && data.list) || []
    if (list.length) {
      photos.value = list
      active.value = Math.floor(list.length / 2)
    }
  } catch {
    /* 保留首屏快照里的照片 */
  } finally {
    loading.value = false
  }
})

const current = computed(() => photos.value[active.value] || null)

function select(i) {
  if (i >= 0 && i < photos.value.length) active.value = i
}
function go(step) {
  select(active.value + step)
}
function two(n) {
  return String(n).padStart(2, '0')
}

/** 相对中心的位置 d → 位移 / 后仰角 / 退深 / 缩放 / 压暗 */
function transformFor(d) {
  const abs = Math.abs(d)
  const sign = d >= 0 ? '+' : '-'
  const shift = `calc(-50% ${sign} ${abs} * 38%)`
  return [
    `translate(${shift}, -50%)`,
    `translateZ(${-abs * 40}px)`,
    `rotateY(${d * 32}deg)`,
    `scale(${Math.max(0.78, 1 - abs * 0.055)})`,
  ].join(' ')
}

function cardStyle(d) {
  const abs = Math.abs(d)
  return {
    transform: transformFor(d),
    zIndex: 20 - abs * 2,
    filter: `brightness(${Math.max(0.36, 1 - abs * 0.15)}) saturate(${1 - abs * 0.03})`,
    opacity: abs > 3 ? 0 : 1,
  }
}

function cardStyleAt(i) {
  return cardStyle(i - active.value)
}
</script>

<template>
  <section class="photoscard card" aria-label="Photos">
    <div class="photoscard__head">
      <span class="photoscard__label serif">{{ t('home.photosLabel') }}</span>
      <RouterLink to="/photos" class="photoscard__more">{{ t('home.viewAll') }}</RouterLink>
    </div>

    <!-- 封面流 -->
    <div v-if="photos.length" class="coverflow">
      <div class="coverflow__viewport">
        <div class="coverflow__stage">
          <button
          v-for="(p, i) in photos"
          :key="p.id"
          type="button"
          class="cf-card"
          :class="{ 'cf-card--active': i === active }"
          :style="cardStyleAt(i)"
          :title="p.caption || p.category"
          :aria-label="t('photos.viewPhoto', { title: p.caption || p.category })"
          @click="select(i)"
        >
          <img
            :src="photoSmall(p.url)"
            :data-md="photoThumb(p.url)"
            :data-full="p.url"
            width="400"
            height="300"
            :alt="p.caption || p.category"
            loading="lazy"
            @error="onThumbError"
          />
        </button>
        </div>
      </div>

      <div class="coverflow__meta">
        <span class="coverflow__caption">{{ current.caption || current.category }}</span>
        <div class="coverflow__nav">
          <button
            type="button"
            class="cf-step"
            :disabled="active === 0"
            :aria-label="t('photos.prevPhoto')"
            @click="go(-1)"
          >
            ‹
          </button>
          <span class="coverflow__index mono">{{ two(active + 1) }} / {{ two(photos.length) }}</span>
          <button
            type="button"
            class="cf-step"
            :disabled="active === photos.length - 1"
            :aria-label="t('photos.nextPhoto')"
            @click="go(1)"
          >
            ›
          </button>
        </div>
      </div>
    </div>

    <!-- 占位（无照片） -->
    <div v-else class="coverflow coverflow--empty">
      <div class="coverflow__stage">
        <span
          v-for="i in 3"
          :key="i"
          class="cf-card cf-card--ph"
          :style="cardStyle(i - 2)"
          aria-hidden="true"
        />
      </div>
      <p class="photoscard__note">{{ t('home.photosEmpty') }}</p>
    </div>
  </section>
</template>

<style scoped>
.photoscard {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1.1rem 1.15rem 1rem;
  min-height: 15rem;
  container-type: inline-size;
}

.photoscard__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.6rem;
}
.photoscard__label {
  font-size: 1.05rem;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--card-text);
}
.photoscard__more {
  font-size: 0.78rem;
  color: var(--faint);
  transition: color 0.2s ease;
  white-space: nowrap;
}
.photoscard__more:hover { color: var(--accent); }

/* ---------- 封面流 ---------- */
.coverflow {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  min-width: 0;
}

.coverflow__viewport {
  border-radius: 0.6rem;
  mask-image: linear-gradient(to right, transparent 0, #000 6%, #000 94%, transparent 100%);
}

.coverflow__stage {
  position: relative;
  height: calc(min(49.5cqw, 210px) + 12px);
  overflow: hidden;
  border-radius: 0.6rem;
  perspective: 1080px;
  perspective-origin: 50% 42%;
  background: radial-gradient(120% 92% at 50% 36%, rgba(255, 130, 130, 0.1), transparent 70%);
}

.cf-card {
  position: absolute;
  top: 50%;
  left: 50%;
  width: min(66cqw, 280px);
  aspect-ratio: 4 / 3;
  padding: 0;
  border: 1px solid var(--card-border);
  border-radius: 0.5rem;
  overflow: hidden;
  background: var(--card-bg);
  box-shadow: 0 10px 22px rgba(0, 0, 0, 0.22);
  transform-origin: center center;
  backface-visibility: hidden;
  cursor: pointer;
  transition:
    transform 0.58s cubic-bezier(0.22, 0.68, 0.3, 1),
    filter 0.58s ease,
    opacity 0.45s ease,
    box-shadow 0.58s ease;
  will-change: transform, filter;
}
.cf-card img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  pointer-events: none;
}
.cf-card--active {
  box-shadow:
    0 16px 34px rgba(0, 0, 0, 0.26),
    0 0 22px rgba(255, 130, 130, 0.12),
    0 0 0 1.5px rgba(255, 130, 130, 0.45);
  border-color: rgba(255, 130, 130, 0.38);
}
.cf-card:not(.cf-card--active):hover {
  box-shadow:
    0 12px 26px rgba(0, 0, 0, 0.26),
    0 0 0 1px rgba(255, 130, 130, 0.22);
}
.cf-card:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}

.cf-card--ph {
  background: linear-gradient(140deg, var(--card-border), color-mix(in srgb, var(--card-border) 45%, transparent));
}

/* 左右切换：放在说明行尾，避开扇形的两侧留白 */
.coverflow__nav {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex: none;
}
.cf-step {
  width: 1.45rem;
  height: 1.45rem;
  display: grid;
  place-items: center;
  padding: 0;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: color-mix(in srgb, var(--card-bg) 72%, transparent);
  color: var(--text);
  font-size: 0.9rem;
  line-height: 1;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease, opacity 0.2s ease;
}
.cf-step:hover:not(:disabled) {
  color: var(--accent);
  border-color: rgba(255, 130, 130, 0.55);
}
.cf-step:disabled {
  opacity: 0.28;
  cursor: default;
}

.coverflow__meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0 0.15rem;
  min-width: 0;
}
.coverflow__caption {
  font-size: 0.76rem;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.coverflow__index {
  font-size: 0.66rem;
  letter-spacing: 0.12em;
  color: var(--faint);
  flex: none;
}

.coverflow--empty .coverflow__stage {
  background: none;
}
.photoscard__note {
  margin: 0;
  font-size: 0.78rem;
  color: var(--faint);
}
</style>
