<script setup>
import { ref, onUnmounted, watch, computed, nextTick } from 'vue'
import { useTheme } from '@/composables/useTheme'
import { t, locale } from '@/i18n'

/**
 * 地图卡：展示「辽宁省沈阳市沈北新区 · 辽宁大学（蒲河校区）」。
 * Leaflet + 高德矢量瓦片（无 key），红色标记，支持缩放拖动。
 * 地图内不再挂弹窗（会压住缩放按钮和小屏下的标题），地名交给卡片头部；
 * 版权信息从地图角落挪到卡片脚注，避免和控件挤在一起。
 * Leaflet 不随首屏加载：点击占位格子后才引入依赖并请求瓦片。
 * 深色主题下轻微压暗地图。
 */
const LON = 123.38671
const LAT = 41.926588
const mapName = computed(() => t('home.mapName'))
const attribution = computed(() => (locale.value === 'en' ? 'Leaflet · © AMap' : 'Leaflet · © 高德地图'))

const { theme } = useTheme()
const isDark = computed(() => theme.value === 'dark')

const mapEl = ref(null)
const active = ref(false)
let map = null
let marker = null

/* 红色水滴标记（纯 SVG，避免 Leaflet 默认图标图片在打包后的 404 问题） */
function buildPin(L) {
  return L.divIcon({
    className: 'map-pin',
    html: '<svg viewBox="0 0 24 24" width="26" height="34" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 0C6.5 0 2 4.5 2 10c0 7.2 10 14 10 14s10-6.8 10-14C22 4.5 17.5 0 12 0Z" fill="#e5484d"/><circle cx="12" cy="10" r="4.5" fill="#fff"/></svg>',
    iconSize: [26, 34],
    iconAnchor: [13, 32],
    popupAnchor: [0, -30],
  })
}

/* 高德瓦片（style=7 标准街道图；webrd01~04 轮询） */
function buildLayer(L) {
  return L.tileLayer(
    'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
    {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18,
      attribution: locale.value === 'en' ? '© AMap' : '© 高德地图',
    }
  )
}

async function initMap() {
  if (!mapEl.value || map) return
  const { default: L } = await import('leaflet')
  await import('leaflet/dist/leaflet.css')
  map = L.map(mapEl.value, {
    center: [LAT, LON],
    zoom: 15,
    scrollWheelZoom: false, // 避免与页面滚动冲突
    zoomControl: true,
    attributionControl: false, // 版权信息放到卡片脚注
  })
  buildLayer(L).addTo(map)
  marker = L.marker([LAT, LON], { icon: buildPin(L) }).addTo(map)
}

/* 点击占位后才真正载入地图（Leaflet + 瓦片约 150KB） */
async function loadMap() {
  if (active.value) return
  active.value = true
  await nextTick()
  initMap()
}

onUnmounted(() => {
  if (map) {
    map.remove()
    map = null
  }
})

/* 主题变化时重绘瓦片，让深色滤镜即时生效（Leaflet 容器不变） */
watch(isDark, () => {
  if (map) map.invalidateSize()
})
</script>

<template>
  <section class="mapcard card" :class="{ 'mapcard--dark': isDark }">
    <div class="mapcard__head">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
      <span class="mapcard__title">{{ t('home.mapTitle') }}</span>
    </div>

    <div ref="mapEl" class="mapcard__frame">
      <button v-if="!active" type="button" class="mapcard__lazy" @click="loadMap">
        <svg viewBox="0 0 24 24" width="20" height="22" fill="none" aria-hidden="true">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" fill="#e5484d" fill-opacity="0.9" />
          <circle cx="12" cy="10" r="3" fill="#fff" />
        </svg>
        <span class="mapcard__lazy-text">{{ t('home.mapLazy') }}</span>
        <span class="mapcard__lazy-hint">{{ t('home.mapLazyHint') }}</span>
      </button>
    </div>

    <div class="mapcard__foot">
      <div class="mapcard__meta">
        <span class="mapcard__addr">{{ t('home.mapAddr') }}</span>
        <span class="mapcard__attr">{{ attribution }}</span>
      </div>
      <a
        class="mapcard__link"
        :href="'https://uri.amap.com/marker?position=' + LON + ',' + LAT + '&name=' + encodeURIComponent(mapName) + '&callnative=0'"
        target="_blank"
        rel="noreferrer"
      >{{ t('home.mapOpen') }}</a>
    </div>
  </section>
</template>

<style scoped>
.mapcard {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.9rem 0.9rem 0.7rem;
  min-height: 15rem;
  overflow: hidden;
}

.mapcard__head {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0 0.2rem;
  font-size: 0.82rem;
  letter-spacing: 0.02em;
  color: var(--muted);
}

.mapcard__frame {
  flex: 1;
  position: relative;
  width: 100%;
  min-height: 0;
  border-radius: 0.55rem;
  overflow: hidden;
  background: var(--card-border);
}

/* 未加载时的占位格子：一点地图纸的感觉，不抢眼 */
.mapcard__lazy {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  width: 100%;
  height: 100%;
  border: 0;
  cursor: pointer;
  color: var(--muted);
  font: inherit;
  background-color: var(--card-bg);
  background-image:
    linear-gradient(var(--card-border) 1px, transparent 1px),
    linear-gradient(90deg, var(--card-border) 1px, transparent 1px);
  background-size: 26px 26px;
  transition: background-color 0.25s ease, color 0.25s ease;
}
.mapcard__lazy:hover {
  color: var(--text);
  background-color: var(--card-border);
}
.mapcard__lazy-text {
  margin-top: 0.5rem;
  font-size: 0.78rem;
}
.mapcard__lazy-hint {
  font-size: 0.66rem;
  color: var(--faint);
}

/* 深色主题下轻微压暗地图，避免过亮抢眼 */
.mapcard--dark .mapcard__frame {
  filter: brightness(0.82) saturate(0.88);
}

.mapcard__foot {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.05rem 0.2rem 0;
}

.mapcard__meta {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.mapcard__addr {
  font-size: 0.72rem;
  color: var(--faint);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mapcard__attr {
  font-size: 0.62rem;
  line-height: 1.2;
  letter-spacing: 0.02em;
  color: var(--faint);
  opacity: 0.85;
}

.mapcard__link {
  flex: none;
  font-size: 0.74rem;
  color: var(--accent);
  text-decoration: none;
}
.mapcard__link:hover { text-decoration: underline; }
</style>

<style>
/* Leaflet 控件跟随站点主题 */
.mapcard__frame .leaflet-container {
  width: 100%;
  height: 100%;
  font-family: inherit;
}
.map-pin {
  background: none;
  border: none;
}
.map-pin svg {
  display: block;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35));
}
</style>
