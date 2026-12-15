<script setup>
import { computed, onMounted, ref } from 'vue'
import { adminApi } from '@/api'
import { t } from '@/i18n'

/**
 * 游客管理（仅管理员）：
 *  - 账号列表：用户名 / 角色 / 状态 / 评论数 / 注册时间
 *  - 搜索用户名，分页
 *  - 启用 / 禁用游客账号（管理员账号不在此处操作）
 */
const users = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const keyword = ref('')
const loading = ref(true)
const error = ref('')
const busyId = ref(null)

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await adminApi.listUsers({
      page: page.value,
      pageSize,
      keyword: keyword.value.trim(),
    })
    users.value = data.list || []
    total.value = data.total || 0
  } catch (e) {
    error.value = e.message || t('admin.loadFailed')
  } finally {
    loading.value = false
  }
}

function onSearch() {
  page.value = 1
  load()
}

function changePage(delta) {
  const next = page.value + delta
  if (next < 1 || next > totalPages.value) return
  page.value = next
  load()
}

async function toggle(user) {
  busyId.value = user.id
  try {
    const updated = await adminApi.setUserStatus(user.id, user.status === 1 ? 0 : 1)
    const idx = users.value.findIndex((u) => u.id === user.id)
    if (idx >= 0) users.value[idx] = { ...users.value[idx], ...updated }
  } catch (e) {
    alert(e.message || t('admin.updateFailed'))
  } finally {
    busyId.value = null
  }
}

function roleLabel(role) {
  return role === 'ADMIN' ? t('admin.roleAdmin') : t('admin.roleTourist')
}

onMounted(load)
</script>

<template>
  <div class="container page admin-users">
    <header class="page-header">
      <div class="page-header__main">
        <h1>{{ t('admin.title') }}</h1>
        <p class="sub">{{ t('admin.sub', { n: total }) }}</p>
      </div>
      <div class="admin-tools">
        <input
          v-model="keyword"
          class="admin-search"
          type="search"
          :placeholder="t('admin.search')"
          :aria-label="t('admin.search')"
          @keyup.enter="onSearch"
        />
        <button class="btn" @click="onSearch">{{ t('admin.searchBtn') }}</button>
      </div>
    </header>

    <p v-if="loading" class="admin-empty muted">{{ t('admin.loading') }}</p>
    <p v-else-if="error" class="admin-empty">{{ error }}</p>
    <p v-else-if="!users.length" class="admin-empty muted">{{ t('admin.empty') }}</p>

    <ul v-else class="admin-list">
      <li v-for="u in users" :key="u.id" class="admin-row card">
        <div class="admin-row__main">
          <span class="admin-row__name">{{ u.username }}</span>
          <span class="admin-role" :class="{ 'admin-role--admin': u.role === 'ADMIN' }">
            {{ roleLabel(u.role) }}
          </span>
          <span class="admin-status" :class="{ 'admin-status--off': u.status !== 1 }">
            {{ u.status === 1 ? t('admin.statusOn') : t('admin.statusOff') }}
          </span>
        </div>
        <div class="admin-row__meta mono">
          <span>{{ t('admin.comments', { n: u.commentCount || 0 }) }}</span>
          <span>{{ u.createdAt }}</span>
        </div>
        <button
          v-if="u.role !== 'ADMIN'"
          class="btn btn--ghost admin-row__btn"
          :disabled="busyId === u.id"
          @click="toggle(u)"
        >
          {{ u.status === 1 ? t('admin.disable') : t('admin.enable') }}
        </button>
      </li>
    </ul>

    <nav v-if="totalPages > 1" class="admin-pager">
      <button class="btn btn--ghost" :disabled="page <= 1" @click="changePage(-1)">
        {{ t('blog.prev') }}
      </button>
      <span class="admin-pager__info mono">{{ page }} / {{ totalPages }}</span>
      <button class="btn btn--ghost" :disabled="page >= totalPages" @click="changePage(1)">
        {{ t('blog.next') }}
      </button>
    </nav>
  </div>
</template>

<style scoped>
.admin-users {
  padding-top: 0.6rem;
}

.admin-tools {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.admin-search {
  width: 12rem;
  padding: 0.5rem 0.8rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--text);
  font-size: 0.85rem;
  font-family: inherit;
  outline: none;
}
.admin-search:focus { border-color: var(--accent); }

.admin-empty {
  padding: 2rem 0;
  text-align: center;
  font-size: 0.9rem;
}
.admin-empty:not(.muted) { color: var(--accent); }

.admin-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.admin-row {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.8rem 1rem;
}
.admin-row__main {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
}
.admin-row__name {
  font-size: 0.95rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.admin-row__meta {
  margin-left: auto;
  display: flex;
  gap: 1rem;
  font-size: 0.74rem;
  color: var(--faint);
}
.admin-row__btn {
  flex: none;
  font-size: 0.8rem;
  padding: 0.35rem 0.9rem;
}

.admin-role,
.admin-status {
  font-size: 0.7rem;
  padding: 0.12rem 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  color: var(--muted);
}
.admin-role--admin {
  color: var(--accent);
  border-color: var(--accent);
}
.admin-status--off {
  color: #ff9a9a;
  border-color: rgba(255, 130, 130, 0.5);
}

.admin-pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.2rem;
  padding: 1.4rem 0 0.5rem;
}
.admin-pager__info {
  font-size: 0.82rem;
  color: var(--faint);
}

@media (max-width: 720px) {
  .admin-row {
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .admin-row__meta {
    margin-left: 0;
    width: 100%;
  }
}
</style>
