<script setup>
import { useRoute } from 'vue-router'
import { t } from '@/i18n'

/**
 * 404 页：只在地址写错或旧链接失效时出现。
 * 把访问的路径原样回显，方便确认是拼错了还是页面搬走了。
 */
const route = useRoute()
const path = route.fullPath
</script>

<template>
  <div class="container page">
    <div class="nf card card-pad">
      <p class="nf__code serif" aria-hidden="true">404</p>
      <h1 class="nf__title serif">{{ t('notFound.title') }}</h1>
      <p class="nf__path mono">{{ path }}</p>
      <p class="nf__sub">{{ t('notFound.sub') }}</p>
      <div class="nf__actions">
        <RouterLink to="/" class="btn btn--accent">{{ t('notFound.home') }}</RouterLink>
        <RouterLink to="/blog" class="btn btn--ghost">{{ t('notFound.blog') }}</RouterLink>
      </div>
    </div>
  </div>
</template>

<style scoped>
.nf {
  max-width: 34rem;
  margin: 3.5rem auto 5rem;
  padding: 2.6rem 2.2rem 2.2rem;
  text-align: center;
}

.nf__code {
  margin: 0;
  font-size: 4.2rem;
  line-height: 1;
  letter-spacing: 0.08em;
  color: var(--accent);
  opacity: 0.9;
}

.nf__title {
  margin: 0.6rem 0 0;
  font-size: 1.25rem;
  font-weight: 600;
}

.nf__path {
  margin: 0.9rem 0 0;
  font-size: 0.78rem;
  color: var(--faint);
  word-break: break-all;
}

.nf__sub {
  margin: 0.45rem auto 0;
  max-width: 26rem;
  font-size: 0.9rem;
  line-height: 1.75;
  color: var(--muted);
}

.nf__actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.7rem;
  margin-top: 1.6rem;
}
</style>
