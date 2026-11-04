import { ref, reactive, computed } from 'vue'
import { siteApi } from '@/api'
import { useAuth } from '@/composables/useAuth'

/**
 * 全局编辑模式（单例，多个组件共享同一状态）：
 *  - 账号登录后仅 ADMIN 可进入编辑模式（enterEditMode 需 role=ADMIN）
 *  - 编辑模式下可编辑 Home 页文字（EditableText 组件），改动进 drafts
 *  - save() 将 { 后端值 + drafts } 整体提交到 PUT /api/site/home-content
 */
const { token, user, isLoggedIn, isAdmin, login: authLogin, logout: authLogout } = useAuth()

const isEditMode = ref(false)
const homeContent = ref({})   // 后端拉取的 Home 页可编辑文字
const drafts = reactive({})   // 本次会话的未保存修改（cfgKey -> 新值）
const loading = ref(false)

/** 登录：进入编辑模式仅限 ADMIN（普通用户仅保持登录态）。 */
async function login(username, password) {
  loading.value = true
  try {
    const res = await authLogin(username, password)
    if (res?.user?.role === 'ADMIN') {
      isEditMode.value = true
      await loadContent()
    }
    return res
  } finally {
    loading.value = false
  }
}

/** 进入编辑模式（需已登录且为 ADMIN）。 */
async function enterEditMode() {
  if (!isAdmin.value) return false
  isEditMode.value = true
  await loadContent()
  return true
}

/** 退出编辑模式：仅关闭编辑态，保留账号登录态。 */
function exitEditMode() {
  isEditMode.value = false
  Object.keys(drafts).forEach((k) => delete drafts[k])
}

/** 拉取 Home 页可编辑文字（覆盖本地 draft）。 */
async function loadContent() {
  try {
    homeContent.value = (await siteApi.getHomeContent()) || {}
  } catch {
    /* 网络异常时保持现状，不阻塞编辑 */
  }
}

/** 记录一次文字修改；与后端当前值一致时视为未修改（撤销）。 */
function setDraft(key, val) {
  if (val === homeContent.value[key]) {
    delete drafts[key]
  } else {
    drafts[key] = val
  }
}

/** 保存全部修改（整体覆盖）。 */
async function save() {
  loading.value = true
  try {
    const merged = { ...homeContent.value, ...drafts }
    await siteApi.updateHomeContent(merged)
    homeContent.value = merged
    Object.keys(drafts).forEach((k) => delete drafts[k])
    return true
  } finally {
    loading.value = false
  }
}

/** 退出编辑模式并注销账号。 */
async function logout() {
  await authLogout()
  isEditMode.value = false
  Object.keys(drafts).forEach((k) => delete drafts[k])
}

/** 模块加载时拉取 Home 页内容：
 *  无论是否登录都加载，保证非编辑模式也显示后端已保存的文案（而非写死占位）。 */
loadContent()

const hasDraft = computed(() => Object.keys(drafts).length > 0)

export function useEditMode() {
  return {
    token,
    user,
    isLoggedIn,
    isAdmin,
    isEditMode,
    homeContent,
    drafts,
    hasDraft,
    loading,
    login,
    logout,
    enterEditMode,
    exitEditMode,
    loadContent,
    setDraft,
    save,
  }
}
