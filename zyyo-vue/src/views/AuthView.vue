<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import { useEditMode } from '@/composables/useEditMode'
import { t } from '@/i18n'

/**
 * 账号中心页（/login）：
 *  - 未登录：登录 / 注册 切换
 *  - 已登录：用户信息 + 修改密码 + 注销；ADMIN 可进入编辑模式
 */
const router = useRouter()
const { user, isLoggedIn, isAdmin, loading, login, register, logout, changePassword, clearSession } = useAuth()
const { isEditMode, enterEditMode, exitEditMode } = useEditMode()

const mode = ref('login') // login | register
const username = ref('')
const password = ref('')
const confirmPassword = ref('')

const oldPassword = ref('')
const newPassword = ref('')
const confirmNew = ref('')

const error = ref('')
const success = ref('')

const isAdminUser = computed(() => isAdmin.value)
const isEditing = computed(() => isEditMode.value)

/* ---------- 登录 / 注册 ---------- */
async function submitAuth() {
  error.value = ''
  success.value = ''
  if (!username.value.trim() || !password.value) {
    error.value = t('login.required')
    return
  }
  if (mode.value === 'register' && password.value !== confirmPassword.value) {
    error.value = t('auth.passwordMismatch')
    return
  }
  try {
    if (mode.value === 'login') {
      const res = await login(username.value.trim(), password.value)
      if (res?.user) {
        success.value = t('auth.loggedIn')
        // 管理员直接进入编辑模式；普通用户停留在账号中心
        if (res.user.role === 'ADMIN') await enterEditMode()
      }
    } else {
      const res = await register(username.value.trim(), password.value)
      if (res?.user) {
        success.value = t('auth.registered')
        if (res.user.role === 'ADMIN') await enterEditMode()
      }
    }
  } catch (e) {
    error.value = e.message || t('login.failed')
  }
}

/* ---------- 修改密码 ---------- */
async function submitPassword() {
  error.value = ''
  success.value = ''
  if (!oldPassword.value || !newPassword.value || !confirmNew.value) {
    error.value = t('auth.passwordRequired')
    return
  }
  if (newPassword.value !== confirmNew.value) {
    error.value = t('auth.passwordMismatch')
    return
  }
  if (newPassword.value.length < 6) {
    error.value = t('auth.passwordTooShort')
    return
  }
  try {
    await changePassword(oldPassword.value, newPassword.value)
    oldPassword.value = newPassword.value = confirmNew.value = ''
    clearSession()
    success.value = ''
    error.value = t('auth.passwordChanged')
  } catch (e) {
    error.value = e.message || t('login.failed')
  }
}

/* ---------- 注销 / 编辑模式 ---------- */
async function submitLogout() {
  try {
    await logout()
    mode.value = 'login'
    success.value = t('auth.loggedOut')
  } catch {
    /* 本地状态已清 */
  }
}

async function onEnterEdit() {
  if (await enterEditMode()) {
    router.push('/')
  }
}

function onExitEdit() {
  exitEditMode()
}

function switchMode(m) {
  mode.value = m
  error.value = ''
  success.value = ''
}
</script>

<template>
  <div class="auth-page">
    <div class="auth-card">
      <h1 class="auth-card__title serif">{{ isLoggedIn ? t('auth.center') : t('auth.title') }}</h1>
      <p class="auth-card__sub">
        {{ isLoggedIn ? `${t('auth.welcome')}，${user?.username || ''}` : t('auth.sub') }}
      </p>

      <!-- 全局提示 -->
      <p v-if="error" class="auth-msg auth-msg--error">{{ error }}</p>
      <p v-if="success" class="auth-msg auth-msg--success">{{ success }}</p>

      <!-- ========== 未登录：登录 / 注册 ========== -->
      <template v-if="!isLoggedIn">
        <div class="auth-tabs">
          <button
            class="auth-tab"
            :class="{ 'auth-tab--active': mode === 'login' }"
            @click="switchMode('login')"
          >
            {{ t('auth.loginTab') }}
          </button>
          <button
            class="auth-tab"
            :class="{ 'auth-tab--active': mode === 'register' }"
            @click="switchMode('register')"
          >
            {{ t('auth.registerTab') }}
          </button>
        </div>

        <form class="auth-form" @submit.prevent="submitAuth">
          <label class="auth-field">
            <span>{{ t('auth.username') }}</span>
            <input
              v-model="username"
              type="text"
              autocomplete="username"
              :placeholder="t('auth.usernamePlaceholder')"
              spellcheck="false"
            />
          </label>

          <label class="auth-field">
            <span>{{ t('auth.password') }}</span>
            <input
              v-model="password"
              type="password"
              :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
              :placeholder="t('auth.passwordPlaceholder')"
            />
          </label>

          <label v-if="mode === 'register'" class="auth-field">
            <span>{{ t('auth.confirm') }}</span>
            <input
              v-model="confirmPassword"
              type="password"
              autocomplete="new-password"
              :placeholder="t('auth.confirmPlaceholder')"
            />
          </label>

          <button type="submit" class="auth-submit" :disabled="loading">
            {{ loading ? t('auth.submitting') : mode === 'login' ? t('auth.loginTab') : t('auth.registerTab') }}
          </button>
        </form>
      </template>

      <!-- ========== 已登录：账号中心 ========== -->
      <template v-else>
        <!-- 编辑模式入口（仅 ADMIN） -->
        <div v-if="isAdminUser" class="auth-admin-zone">
          <button v-if="!isEditing" class="auth-submit" @click="onEnterEdit">
            {{ t('auth.enterEdit') }}
          </button>
          <button v-else class="auth-submit auth-submit--ghost" @click="onExitEdit">
            {{ t('auth.exitEdit') }}
          </button>
        </div>

        <!-- 修改密码 -->
        <h2 class="auth-section-title">{{ t('auth.changePassword') }}</h2>
        <form class="auth-form" @submit.prevent="submitPassword">
          <label class="auth-field">
            <span>{{ t('auth.oldPassword') }}</span>
            <input
              v-model="oldPassword"
              type="password"
              autocomplete="current-password"
              :placeholder="t('auth.oldPasswordPlaceholder')"
            />
          </label>

          <label class="auth-field">
            <span>{{ t('auth.newPassword') }}</span>
            <input
              v-model="newPassword"
              type="password"
              autocomplete="new-password"
              :placeholder="t('auth.newPasswordPlaceholder')"
            />
          </label>

          <label class="auth-field">
            <span>{{ t('auth.confirmNew') }}</span>
            <input
              v-model="confirmNew"
              type="password"
              autocomplete="new-password"
              :placeholder="t('auth.confirmNewPlaceholder')"
            />
          </label>

          <button type="submit" class="auth-submit" :disabled="loading">
            {{ loading ? t('auth.submitting') : t('auth.savePassword') }}
          </button>
        </form>

        <!-- 注销 -->
        <div class="auth-logout-row">
          <button class="auth-logout" @click="submitLogout">{{ t('auth.logout') }}</button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.auth-page {
  min-height: calc(100vh - 140px);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 3rem 1rem 4rem;
}

.auth-card {
  width: min(400px, 100%);
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 2rem 1.8rem 1.8rem;
  border-radius: 1.1rem;
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.25);
  color: var(--text);
}

.auth-card__title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
}
.auth-card__sub {
  margin: -0.4rem 0 0.2rem;
  font-size: 0.84rem;
  color: var(--faint);
}

.auth-msg {
  margin: 0;
  padding: 0.55rem 0.8rem;
  border-radius: 0.6rem;
  font-size: 0.82rem;
}
.auth-msg--error {
  color: #ff8282;
  background: rgba(255, 130, 130, 0.1);
}
.auth-msg--success {
  color: #7cd992;
  background: rgba(124, 217, 146, 0.12);
}

/* ---------- Tabs ---------- */
.auth-tabs {
  display: flex;
  gap: 0.35rem;
  background: var(--input-bg, rgba(128, 128, 128, 0.08));
  border-radius: 999px;
  padding: 0.25rem;
}
.auth-tab {
  flex: 1;
  padding: 0.45rem 0;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  font-size: 0.88rem;
  cursor: pointer;
  transition: color 0.2s ease, background-color 0.2s ease;
}
.auth-tab--active {
  background: var(--card-bg);
  color: var(--accent);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}

/* ---------- 表单 ---------- */
.auth-form {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  margin-top: 0.2rem;
}
.auth-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.82rem;
  color: var(--muted);
}
.auth-field input {
  padding: 0.6rem 0.75rem;
  border-radius: 0.6rem;
  border: 1px solid var(--card-border);
  background: var(--input-bg, rgba(128, 128, 128, 0.08));
  color: var(--text);
  font-size: 0.92rem;
  outline: none;
  transition: border-color 0.2s ease;
}
.auth-field input:focus {
  border-color: var(--accent);
}

.auth-submit {
  margin-top: 0.2rem;
  padding: 0.62rem 1.15rem;
  border-radius: 999px;
  border: none;
  background: var(--accent);
  color: #fff;
  font-size: 0.9rem;
  cursor: pointer;
  transition: opacity 0.2s ease;
}
.auth-submit:hover { opacity: 0.88; }
.auth-submit:disabled { opacity: 0.55; cursor: not-allowed; }
.auth-submit--ghost {
  background: transparent;
  color: var(--accent);
  border: 1px solid var(--accent);
}

/* ---------- 编辑模式区 / 改密 / 注销 ---------- */
.auth-admin-zone {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.auth-section-title {
  margin: 0.4rem 0 0;
  font-size: 1rem;
  font-weight: 600;
  color: var(--text);
}
.auth-logout-row {
  margin-top: 0.4rem;
  text-align: center;
}
.auth-logout {
  padding: 0.45rem 1.2rem;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: transparent;
  color: #ff8282;
  font-size: 0.85rem;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease;
}
.auth-logout:hover {
  color: #ff5c5c;
  border-color: #ff5c5c;
}
</style>
