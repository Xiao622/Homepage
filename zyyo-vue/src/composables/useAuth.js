import { ref, computed } from 'vue'
import { authApi } from '@/api'

/**
 * 全局账号用户态（单例，多个组件共享同一状态）：
 *  - token 持久化 localStorage（key: Leo-token），user 持久化（Leo-user）
 *  - 登录 / 注册成功写入 token + user；注销 / 改密后清除并提示重新登录
 *  - isAdmin 供编辑模式等受控入口判断
 */
const token = ref(localStorage.getItem('Leo-token') || '')
const user = ref(JSON.parse(localStorage.getItem('Leo-user') || 'null'))
const loading = ref(false)

const isLoggedIn = computed(() => !!token.value)
const isAdmin = computed(() => user.value?.role === 'ADMIN')
const isTourist = computed(() => user.value?.role === 'TOURIST')

/** 登录：{ token, user } 落地本地。 */
async function login(username, password) {
  loading.value = true
  try {
    const res = await authApi.login({ username, password })
    applySession(res)
    return res
  } finally {
    loading.value = false
  }
}

/** 注册：成功后自动登录。 */
async function register(username, password) {
  loading.value = true
  try {
    const res = await authApi.register({ username, password })
    applySession(res)
    return res
  } finally {
    loading.value = false
  }
}

/** 注销：调后端（无状态 JWT 由前端清除），清空本地登录态。 */
async function logout() {
  try {
    await authApi.logout()
  } catch {
    /* 网络异常也照常退出本地状态 */
  }
  clearSession()
}

/** 修改密码：成功后清除登录态，由调用方引导重新登录。 */
async function changePassword(oldPassword, newPassword) {
  loading.value = true
  try {
    await authApi.changePassword({ oldPassword, newPassword })
  } finally {
    loading.value = false
  }
}

/** 刷新当前用户信息（token 失效时返回 null）。 */
async function fetchMe() {
  if (!token.value) return null
  try {
    const me = await authApi.me()
    user.value = me
    localStorage.setItem('Leo-user', JSON.stringify(me))
    return me
  } catch {
    clearSession()
    return null
  }
}

function applySession(res) {
  if (res?.token) token.value = res.token
  if (res?.user) {
    user.value = res.user
    localStorage.setItem('Leo-user', JSON.stringify(res.user))
  } else {
    localStorage.removeItem('Leo-user')
    user.value = null
  }
  localStorage.setItem('Leo-token', token.value)
}

function clearSession() {
  token.value = ''
  user.value = null
  localStorage.removeItem('Leo-token')
  localStorage.removeItem('Leo-user')
}

export function useAuth() {
  return {
    token,
    user,
    isLoggedIn,
    isAdmin,
    isTourist,
    loading,
    login,
    register,
    logout,
    changePassword,
    fetchMe,
    clearSession,
  }
}
