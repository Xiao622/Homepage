<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import { useEditMode } from '@/composables/useEditMode'
import { t } from '@/i18n'

/**
 * 账号页（/login）
 *  - 未登录：左右分栏的登录 / 注册（左侧品牌，右侧表单），分段切换带滑动指示条
 *  - 已登录：个人中心（身份、改密、管理入口、注销）
 *  - 登录 / 注册成功直接跳主页（若带 ?redirect= 则回到原页面）
 */
const route = useRoute()
const router = useRouter()
const { user, isLoggedIn, isAdmin, loading, login, register, logout, changePassword, clearSession } = useAuth()
const { isEditMode, enterEditMode, exitEditMode } = useEditMode()

const mode = ref('login') // login | register
const username = ref('')
const password = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)

const oldPassword = ref('')
const newPassword = ref('')
const confirmNew = ref('')

const error = ref('')
const success = ref('')

const isAdminUser = computed(() => isAdmin.value)
const isEditing = computed(() => isEditMode.value)
const roleLabel = computed(() => (isAdminUser.value ? t('auth.roleAdmin') : t('auth.roleTourist')))
const initial = computed(() => (user.value?.username || 'L').slice(0, 1).toUpperCase())

/** 登录后回哪里：优先 ?redirect=（站内路径），否则主页 */
const redirectTo = computed(() => {
  const r = route.query.redirect
  if (typeof r === 'string' && r.startsWith('/') && !r.startsWith('//')) return r
  return '/'
})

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
    const res =
      mode.value === 'login'
        ? await login(username.value.trim(), password.value)
        : await register(username.value.trim(), password.value)
    // 管理员登录后照旧进入编辑模式
    if (res?.user?.role === 'ADMIN') await enterEditMode()
    // 成功后直接走人，不在本页停留
    await router.push(redirectTo.value)
  } catch (e) {
    error.value = e.message || t('login.failed')
  }
}

function switchMode(m) {
  if (mode.value === m) return
  mode.value = m
  error.value = ''
  success.value = ''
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
  if (newPassword.value.length < 8) {
    error.value = t('auth.passwordTooShort')
    return
  }
  try {
    await changePassword(oldPassword.value, newPassword.value)
    oldPassword.value = newPassword.value = confirmNew.value = ''
    clearSession()
    success.value = t('auth.passwordChanged')
  } catch (e) {
    error.value = e.message || t('login.failed')
  }
}

/* ---------- 注销 / 编辑模式 ---------- */
async function submitLogout() {
  try {
    await logout()
    mode.value = 'login'
    success.value = ''
  } catch {
    /* 本地状态已清 */
  }
}

async function onEnterEdit() {
  if (await enterEditMode()) router.push('/')
}

function onExitEdit() {
  exitEditMode()
}
</script>

<template>
  <div class="auth-page">
    <div class="auth-shell">
      <!-- 左：品牌面板 -->
      <aside class="auth-brand" aria-hidden="true">
        <div class="auth-brand__top">
          <span class="auth-brand__mark serif">Leo</span>
          <span class="auth-brand__scan" />
        </div>

        <div class="auth-brand__body">
          <p class="auth-brand__line serif">慢慢写，<br />慢慢生活。</p>
          <p class="auth-brand__meta mono">NOTES · CODE · DESIGN</p>
        </div>

        <div class="auth-brand__foot mono">
          <span>EST. 2022</span>
          <span>FUXIAOTIAN.TECH</span>
        </div>
      </aside>

      <!-- 右：表单 / 个人中心 -->
      <section class="auth-main">
        <!-- ========== 未登录 ========== -->
        <template v-if="!isLoggedIn">
          <div class="auth-switch" :data-mode="mode" role="tablist" :aria-label="t('auth.title')">
            <span class="auth-switch__pill" aria-hidden="true" />
            <button
              type="button"
              role="tab"
              class="auth-switch__btn"
              :class="{ 'is-active': mode === 'login' }"
              :aria-selected="mode === 'login'"
              @click="switchMode('login')"
            >
              {{ t('auth.loginTab') }}
            </button>
            <button
              type="button"
              role="tab"
              class="auth-switch__btn"
              :class="{ 'is-active': mode === 'register' }"
              :aria-selected="mode === 'register'"
              @click="switchMode('register')"
            >
              {{ t('auth.registerTab') }}
            </button>
          </div>

          <header class="auth-head">
            <h1 class="auth-head__title serif">
              {{ mode === 'login' ? t('auth.welcomeBack') : t('auth.createAccount') }}
            </h1>
            <p class="auth-head__sub">{{ t('auth.hint') }}</p>
          </header>

          <p v-if="error" class="auth-msg auth-msg--error" role="alert">{{ error }}</p>

          <form class="auth-form" @submit.prevent="submitAuth">
            <label class="auth-field">
              <span class="auth-field__label">{{ t('auth.username') }}</span>
              <span class="auth-field__box">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="8" r="3.6" />
                  <path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4S18.1 16.4 19.5 20" />
                </svg>
                <input
                  v-model="username"
                  type="text"
                  autocomplete="username"
                  :placeholder="t('auth.usernamePlaceholder')"
                  spellcheck="false"
                />
              </span>
            </label>

            <label class="auth-field">
              <span class="auth-field__label">{{ t('auth.password') }}</span>
              <span class="auth-field__box">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
                  <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
                </svg>
                <input
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                  :placeholder="t('auth.passwordPlaceholder')"
                />
                <button
                  type="button"
                  class="auth-field__eye"
                  :aria-label="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
                  :title="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
                  @click="showPassword = !showPassword"
                >
                  <svg v-if="!showPassword" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3.2 3.8M6.4 7.6A16.6 16.6 0 0 0 2.5 12S6 18 12 18c1.2 0 2.3-.2 3.3-.6" />
                  </svg>
                </button>
              </span>
            </label>

            <label v-if="mode === 'register'" class="auth-field">
              <span class="auth-field__label">{{ t('auth.confirm') }}</span>
              <span class="auth-field__box">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
                  <path d="M9 10.5V8a3 3 0 0 1 6 0v2.5" />
                </svg>
                <input
                  v-model="confirmPassword"
                  type="password"
                  autocomplete="new-password"
                  :placeholder="t('auth.confirmPlaceholder')"
                />
              </span>
            </label>

            <div class="auth-row">
              <RouterLink v-if="mode === 'login'" to="/about" class="auth-link">{{ t('auth.forgot') }}</RouterLink>
              <span v-else class="auth-hint mono">{{ t('auth.passwordRule') }}</span>
            </div>

            <button type="submit" class="auth-primary" :disabled="loading">
              <span>{{ loading ? t('auth.submitting') : mode === 'login' ? t('auth.loginTab') : t('auth.registerTab') }}</span>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M5 12h13m-5-5 5 5-5 5" />
              </svg>
            </button>
          </form>

          <p class="auth-foot">
            {{ mode === 'login' ? t('auth.noAccount') : t('auth.hasAccount') }}
            <button type="button" class="auth-foot__link" @click="switchMode(mode === 'login' ? 'register' : 'login')">
              {{ mode === 'login' ? t('auth.toRegister') : t('auth.toLogin') }}
            </button>
          </p>
        </template>

        <!-- ========== 已登录：个人中心 ========== -->
        <template v-else>
          <div class="profile-head">
            <span class="profile-avatar serif">{{ initial }}</span>
            <div class="profile-id">
              <p class="profile-name">{{ user?.username || '' }}</p>
              <p class="profile-role mono">
                <span class="profile-chip" :class="{ 'profile-chip--admin': isAdminUser }">{{ roleLabel }}</span>
                <span class="profile-hint">{{ t('auth.profileHint') }}</span>
              </p>
            </div>
          </div>

          <p v-if="error" class="auth-msg auth-msg--error" role="alert">{{ error }}</p>
          <p v-if="success" class="auth-msg auth-msg--success">{{ success }}</p>

          <div v-if="isAdminUser" class="profile-actions">
            <button v-if="!isEditing" type="button" class="auth-primary auth-primary--ghost" @click="onEnterEdit">
              {{ t('auth.enterEdit') }}
            </button>
            <button v-else type="button" class="auth-primary auth-primary--ghost" @click="onExitEdit">
              {{ t('auth.exitEdit') }}
            </button>
            <RouterLink to="/admin/users" class="auth-secondary">{{ t('auth.manageUsers') }}</RouterLink>
          </div>

          <h2 class="auth-section">{{ t('auth.changePassword') }}</h2>
          <form class="auth-form" @submit.prevent="submitPassword">
            <label class="auth-field">
              <span class="auth-field__label">{{ t('auth.oldPassword') }}</span>
              <span class="auth-field__box">
                <input v-model="oldPassword" type="password" autocomplete="current-password" :placeholder="t('auth.oldPasswordPlaceholder')" />
              </span>
            </label>
            <label class="auth-field">
              <span class="auth-field__label">{{ t('auth.newPassword') }}</span>
              <span class="auth-field__box">
                <input v-model="newPassword" type="password" autocomplete="new-password" :placeholder="t('auth.newPasswordPlaceholder')" />
              </span>
            </label>
            <label class="auth-field">
              <span class="auth-field__label">{{ t('auth.confirmNew') }}</span>
              <span class="auth-field__box">
                <input v-model="confirmNew" type="password" autocomplete="new-password" :placeholder="t('auth.confirmNewPlaceholder')" />
              </span>
            </label>
            <button type="submit" class="auth-primary" :disabled="loading">
              <span>{{ loading ? t('auth.submitting') : t('auth.savePassword') }}</span>
            </button>
          </form>

          <div class="profile-foot">
            <button type="button" class="auth-logout" @click="submitLogout">{{ t('auth.logout') }}</button>
            <RouterLink to="/" class="auth-link">{{ t('auth.backHome') }}</RouterLink>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* ---------- 主题令牌：深色走黑、浅色走白 ---------- */
.auth-page {
  --au-surface: #0e0e11;
  --au-panel: #121215;
  --au-soft: rgba(255, 255, 255, 0.06);
  --au-border: rgba(255, 255, 255, 0.12);
  --au-input: rgba(255, 255, 255, 0.04);
  --au-text: #f5f5f5;
  --au-muted: rgba(245, 245, 245, 0.52);
  --au-faint: rgba(245, 245, 245, 0.34);
  --au-ink: #f4f4f5;
  --au-ink-text: #101013;

  min-height: calc(100vh - 140px);
  display: grid;
  place-items: center;
  padding: 3.2rem 1rem 4.5rem;
}

[data-theme='light'] .auth-page {
  --au-surface: #ffffff;
  --au-panel: #f4f4f1;
  --au-soft: rgba(15, 23, 42, 0.05);
  --au-border: rgba(15, 23, 42, 0.12);
  --au-input: rgba(15, 23, 42, 0.03);
  --au-text: #14181f;
  --au-muted: rgba(20, 24, 31, 0.6);
  --au-faint: rgba(20, 24, 31, 0.4);
  --au-ink: #14181f;
  --au-ink-text: #ffffff;
}

.auth-shell {
  width: min(940px, 100%);
  display: grid;
  grid-template-columns: 0.92fr 1fr;
  border-radius: 1.5rem;
  overflow: hidden;
  border: 1px solid var(--au-border);
  background: var(--au-surface);
  color: var(--au-text);
  box-shadow: 0 40px 90px -46px rgba(0, 0, 0, 0.75);
}

/* ---------- 左侧品牌 ---------- */
.auth-brand {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 2rem;
  padding: 2.6rem 2.3rem;
  background: var(--au-panel);
  border-right: 1px solid var(--au-border);
  overflow: hidden;
}
.auth-brand::after {
  /* 极淡的斜向纹理，避免大块纯色发闷 */
  content: '';
  position: absolute;
  inset: -30%;
  background: repeating-linear-gradient(115deg, transparent 0 22px, rgba(255, 255, 255, 0.02) 22px 23px);
  pointer-events: none;
}
.auth-brand__top {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.auth-brand__mark {
  font-size: 1.9rem;
  font-style: italic;
  font-weight: 600;
  letter-spacing: 0.01em;
}
.auth-brand__scan {
  flex: 1;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(90deg, var(--accent), transparent);
  opacity: 0.75;
  transform-origin: left center;
  animation: brand-scan 4.5s ease-in-out infinite;
}
@keyframes brand-scan {
  0%, 100% { transform: scaleX(0.15); opacity: 0.35; }
  50% { transform: scaleX(1); opacity: 0.85; }
}
.auth-brand__body {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.auth-brand__line {
  margin: 0;
  font-size: clamp(1.5rem, 2.4vw, 2rem);
  line-height: 1.45;
  letter-spacing: 0.02em;
}
.auth-brand__meta {
  margin: 0;
  font-size: 0.7rem;
  letter-spacing: 0.22em;
  color: var(--au-faint);
}
.auth-brand__foot {
  position: relative;
  display: flex;
  justify-content: space-between;
  font-size: 0.66rem;
  letter-spacing: 0.14em;
  color: var(--au-faint);
}

/* ---------- 右侧表单 ---------- */
.auth-main {
  padding: 2.5rem 2.4rem 2.2rem;
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
  min-width: 0;
}

.auth-switch {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  padding: 4px;
  border-radius: 999px;
  background: var(--au-soft);
  border: 1px solid var(--au-border);
}
.auth-switch__pill {
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: 4px;
  width: calc(50% - 4px);
  border-radius: 999px;
  background: var(--au-ink);
  transition: transform 0.32s cubic-bezier(0.22, 0.82, 0.24, 1);
}
.auth-switch[data-mode='register'] .auth-switch__pill {
  transform: translateX(100%);
}
.auth-switch__btn {
  position: relative;
  z-index: 1;
  padding: 0.5rem 0;
  border: none;
  background: transparent;
  color: var(--au-muted);
  font-size: 0.86rem;
  font-family: inherit;
  cursor: pointer;
  transition: color 0.24s ease;
}
.auth-switch__btn.is-active {
  color: var(--au-ink-text);
  font-weight: 600;
}

.auth-head {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin-top: 0.3rem;
}
.auth-head__title {
  margin: 0;
  font-size: clamp(1.5rem, 2.2vw, 1.85rem);
  font-weight: 600;
  line-height: 1.35;
}
.auth-head__sub {
  margin: 0;
  font-size: 0.82rem;
  line-height: 1.7;
  color: var(--au-muted);
}

.auth-msg {
  margin: 0;
  padding: 0.55rem 0.8rem;
  border-radius: 0.6rem;
  font-size: 0.82rem;
  line-height: 1.5;
}
.auth-msg--error {
  color: #ff9a9a;
  background: rgba(255, 130, 130, 0.12);
  border: 1px solid rgba(255, 130, 130, 0.28);
}
.auth-msg--success {
  color: #7cd992;
  background: rgba(124, 217, 146, 0.12);
  border: 1px solid rgba(124, 217, 146, 0.28);
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}
.auth-field {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.auth-field__label {
  font-size: 0.74rem;
  letter-spacing: 0.06em;
  color: var(--au-muted);
}
.auth-field__box {
  position: relative;
  display: flex;
  align-items: center;
}
.auth-field__box > svg {
  position: absolute;
  left: 0.95rem;
  color: var(--au-faint);
  pointer-events: none;
}
.auth-field__box input {
  width: 100%;
  padding: 0.82rem 0.95rem 0.82rem 2.65rem;
  border-radius: 0.85rem;
  border: 1px solid var(--au-border);
  background: var(--au-input);
  color: var(--au-text);
  font-size: 0.92rem;
  font-family: inherit;
  outline: none;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}
.auth-field__box input::placeholder { color: var(--au-faint); }
.auth-field__box input:focus {
  border-color: var(--accent);
  background: transparent;
}
.auth-field__eye {
  position: absolute;
  right: 0.55rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--au-faint);
  cursor: pointer;
}
.auth-field__eye:hover { color: var(--au-text); }

.auth-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
  margin-top: -0.1rem;
}
.auth-link {
  font-size: 0.78rem;
  color: var(--au-muted);
  border-bottom: 1px dashed transparent;
  transition: color 0.2s ease, border-color 0.2s ease;
}
.auth-link:hover {
  color: var(--accent);
  border-bottom-color: var(--accent);
}
.auth-hint {
  font-size: 0.68rem;
  color: var(--au-faint);
}

.auth-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  width: 100%;
  margin-top: 0.35rem;
  padding: 0.88rem 1.1rem;
  border: 1px solid transparent;
  border-radius: 0.9rem;
  background: var(--au-ink);
  color: var(--au-ink-text);
  font-size: 0.9rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  font-family: inherit;
  cursor: pointer;
  transition: transform 0.18s ease, opacity 0.2s ease, background-color 0.2s ease;
}
.auth-primary:hover { transform: translateY(-1px); opacity: 0.92; }
.auth-primary:active { transform: translateY(0); }
.auth-primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

.auth-primary--ghost {
  background: transparent;
  color: var(--au-text);
  border-color: var(--au-border);
}
.auth-primary--ghost:hover { border-color: var(--accent); color: var(--accent); }

.auth-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.62rem 1rem;
  border-radius: 0.9rem;
  border: 1px solid var(--au-border);
  color: var(--au-muted);
  font-size: 0.84rem;
  transition: color 0.2s ease, border-color 0.2s ease;
}
.auth-secondary:hover { color: var(--accent); border-color: var(--accent); }

.auth-foot {
  margin: 0.2rem 0 0;
  font-size: 0.82rem;
  color: var(--au-muted);
  text-align: center;
}
.auth-foot__link {
  border: none;
  background: transparent;
  padding: 0 0.15rem;
  color: var(--au-text);
  font-size: inherit;
  font-family: inherit;
  font-weight: 600;
  border-bottom: 1px solid var(--au-border);
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease;
}
.auth-foot__link:hover { color: var(--accent); border-color: var(--accent); }

/* ---------- 个人中心 ---------- */
.profile-head {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.profile-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3.4rem;
  height: 3.4rem;
  border-radius: 1rem;
  background: var(--au-ink);
  color: var(--au-ink-text);
  font-size: 1.5rem;
  font-weight: 600;
}
.profile-id { min-width: 0; }
.profile-name {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.profile-role {
  margin: 0.25rem 0 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.72rem;
  color: var(--au-muted);
}
.profile-chip {
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--au-border);
}
.profile-chip--admin {
  color: var(--accent);
  border-color: var(--accent);
}
.profile-hint {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.profile-actions {
  display: flex;
  gap: 0.6rem;
}
.profile-actions > * { flex: 1; }
.auth-section {
  margin: 0.4rem 0 0;
  font-size: 0.95rem;
  font-weight: 600;
}
.profile-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 0.6rem;
}
.auth-logout {
  padding: 0.45rem 1.1rem;
  border-radius: 999px;
  border: 1px solid var(--au-border);
  background: transparent;
  color: #ff8282;
  font-size: 0.82rem;
  font-family: inherit;
  cursor: pointer;
  transition: color 0.2s ease, border-color 0.2s ease;
}
.auth-logout:hover { color: #ff5c5c; border-color: #ff5c5c; }

/* ---------- 响应式 ---------- */
@media (max-width: 860px) {
  .auth-shell { grid-template-columns: 1fr; }
  .auth-brand {
    border-right: none;
    border-bottom: 1px solid var(--au-border);
    padding: 1.6rem 1.8rem;
    gap: 1rem;
  }
  .auth-brand__line { font-size: 1.25rem; }
  .auth-brand__body { flex-direction: row; align-items: baseline; gap: 0.8rem; flex-wrap: wrap; }
  .auth-brand__foot { display: none; }
  .auth-main { padding: 1.8rem 1.6rem 1.8rem; }
}

@media (max-width: 480px) {
  .auth-page { padding: 1.2rem 0.8rem 2.4rem; }
  .auth-shell { border-radius: 1.1rem; }
}
</style>
