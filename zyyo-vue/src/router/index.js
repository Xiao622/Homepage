import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '@/composables/useAuth'

/**
 * 路由表：站点各页面。
 * 新增页面：在 views 下建组件 → 在这里注册一条路由即可。
 * 页面组件统一按「目录结构」组织在 src/views/<Page>View.vue。
 */
const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/HomeView.vue'),
    meta: { title: 'Leo — notes on code and design' },
  },
  {
    path: '/blog',
    name: 'blog',
    component: () => import('@/views/BlogView.vue'),
    meta: { title: 'Blog — Leo' },
  },
  {
    path: '/blog/new',
    name: 'post-new',
    component: () => import('@/views/BlogNewView.vue'),
    meta: { title: 'New Post — Leo' },
  },
  {
    path: '/blog/:slug',
    name: 'post',
    component: () => import('@/views/BlogPostView.vue'),
    meta: { title: 'Post — Leo' },
  },
  {
    path: '/notes',
    name: 'notes',
    component: () => import('@/views/NotesView.vue'),
    meta: { title: 'Notes — Leo' },
  },
  {
    path: '/notes/:id',
    name: 'note-detail',
    component: () => import('@/views/NoteDetailView.vue'),
    meta: { title: 'Note — Leo' },
  },
  {
    path: '/music',
    name: 'music',
    component: () => import('@/views/MusicView.vue'),
    meta: { title: 'Music — Leo' },
  },
  {
    path: '/about',
    name: 'about',
    component: () => import('@/views/AboutView.vue'),
    meta: { title: 'About — Leo' },
  },
  {
    path: '/photos',
    name: 'photos',
    component: () => import('@/views/PhotosView.vue'),
    meta: { title: 'Photos — Leo' },
  },
  {
    path: '/photos/:category',
    name: 'photo-album',
    component: () => import('@/views/AlbumView.vue'),
    meta: { title: 'Album — Leo' },
  },
  {
    path: '/login',
    name: 'auth',
    component: () => import('@/views/AuthView.vue'),
    meta: { title: 'Account — Leo' },
  },
  {
    path: '/admin/users',
    name: 'admin-users',
    component: () => import('@/views/AdminUsersView.vue'),
    meta: { title: 'Users — Leo', requiresAdmin: true },
  },
  // 兜底：未匹配的地址进 404 页（保留原地址，方便点返回）
  {
    path: '/guestbook',
    name: 'guestbook',
    component: () => import('@/views/GuestbookView.vue'),
    meta: { title: 'Guestbook — Leo' },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: '404 — Leo' },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    // 详情页滚动位置还原；普通跳转回到顶部
    if (savedPosition) return savedPosition
    return { top: 0 }
  },
})

router.afterEach((to) => {
  document.title = to.meta?.title || 'Leo'
})

/* 管理页守卫：非管理员直接送回登录页，登录后再跳回来 */
router.beforeEach((to) => {
  if (!to.meta?.requiresAdmin) return true
  const { isAdmin } = useAuth()
  if (isAdmin.value) return true
  return { path: '/login', query: { redirect: to.fullPath } }
})

export default router
