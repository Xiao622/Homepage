<script setup>
import { onMounted, ref } from 'vue'
import { guestbookApi } from '@/api'
import { useAuth } from '@/composables/useAuth'
import { t } from '@/i18n'

/**
 * 留言板（/guestbook）：
 *  - 所有人可读；登录后才能留言（作者取自登录态）
 *  - 本人可删自己的留言，管理员可删任意一条、可回复
 *  - 一条留言挂一条站长回复（可编辑、可清空）
 */
const { isLoggedIn, isAdmin, user } = useAuth()

const list = ref([])
const total = ref(0)
const loading = ref(true)

const draft = ref('')
const sending = ref(false)
const formError = ref('')

const replyingId = ref(null)
const replyDraft = ref('')
const replySaving = ref(false)
const replyError = ref('')

async function load() {
  loading.value = true
  try {
    const data = await guestbookApi.getMessages()
    list.value = data.list || []
    total.value = typeof data.total === 'number' ? data.total : list.value.length
  } catch (e) {
    console.error('Load guestbook failed:', e)
  } finally {
    loading.value = false
  }
}

async function submit() {
  formError.value = ''
  const content = draft.value.trim()
  if (!content) {
    formError.value = t('guestbook.required')
    return
  }
  if (content.length > 300) {
    formError.value = t('guestbook.tooLong')
    return
  }
  sending.value = true
  try {
    await guestbookApi.createMessage(content)
    draft.value = ''
    await load()
  } catch (e) {
    formError.value = e.message || t('guestbook.failed')
  } finally {
    sending.value = false
  }
}

async function remove(m) {
  if (!window.confirm(t('guestbook.deleteConfirm'))) return
  try {
    await guestbookApi.deleteMessage(m.id)
    await load()
  } catch (e) {
    alert(e.message || t('guestbook.deleteFailed'))
  }
}

function startReply(m) {
  replyingId.value = m.id
  replyDraft.value = m.reply || ''
  replyError.value = ''
}

function cancelReply() {
  replyingId.value = null
  replyDraft.value = ''
  replyError.value = ''
}

async function saveReply(m) {
  replyError.value = ''
  const text = replyDraft.value.trim()
  if (text.length > 300) {
    replyError.value = t('guestbook.tooLong')
    return
  }
  replySaving.value = true
  try {
    await guestbookApi.replyMessage(m.id, text)
    cancelReply()
    await load()
  } catch (e) {
    replyError.value = e.message || t('guestbook.replyFailed')
  } finally {
    replySaving.value = false
  }
}

function canDelete(m) {
  return isAdmin.value || (!!user.value && m.userId === user.value.id)
}

function initial(name) {
  return (name || '?').slice(0, 1).toUpperCase()
}

onMounted(load)
</script>

<template>
  <div class="container page gb-page">
    <header class="page-header">
      <div class="page-header__main">
        <h1>Guestbook</h1>
        <p class="sub">{{ t('guestbook.sub', { n: total }) }}</p>
      </div>
    </header>

    <!-- 开场：一句古诗 + 一段邀请 -->
    <figure class="gb-quote">
      <blockquote class="gb-quote__poem serif">{{ t('guestbook.quotePoem') }}</blockquote>
      <figcaption class="gb-quote__from mono">{{ t('guestbook.quoteFrom') }}</figcaption>
      <p class="gb-quote__note">{{ t('guestbook.quoteNote') }}</p>
    </figure>

    <!-- 发表 -->
    <section class="gb-compose card">
      <template v-if="isLoggedIn">
        <textarea
          v-model="draft"
          class="gb-compose__input"
          rows="3"
          maxlength="300"
          :placeholder="t('guestbook.placeholder')"
          :aria-label="t('guestbook.placeholder')"
        />
        <div class="gb-compose__foot">
          <span class="gb-count mono">{{ draft.length }}/300</span>
          <p v-if="formError" class="gb-error">{{ formError }}</p>
          <button type="button" class="btn btn--accent" :disabled="sending || !draft.trim()" @click="submit">
            {{ sending ? t('guestbook.submitting') : t('guestbook.submit') }}
          </button>
        </div>
      </template>
      <div v-else class="gb-compose__login">
        <p>{{ t('guestbook.loginHint') }}</p>
        <RouterLink to="/login?redirect=/guestbook" class="btn btn--accent">{{ t('guestbook.loginBtn') }}</RouterLink>
      </div>
    </section>

    <p v-if="loading" class="gb-state muted">{{ t('guestbook.loading') }}</p>
    <p v-else-if="!list.length" class="gb-state muted">{{ t('guestbook.empty') }}</p>

    <div v-else class="gb-list">
      <article v-for="m in list" :key="m.id" class="gb-item card">
        <header class="gb-item__head">
          <span class="gb-avatar serif">{{ initial(m.author) }}</span>
          <div class="gb-meta">
            <p class="gb-name">
              {{ m.author }}
              <span v-if="user && m.userId === user.id" class="gb-me">{{ t('guestbook.me') }}</span>
            </p>
            <p class="gb-time mono">{{ m.createdAt }}</p>
          </div>
          <div class="gb-actions">
            <button v-if="isAdmin" type="button" class="gb-action" @click="startReply(m)">
              {{ t('guestbook.replyBtn') }}
            </button>
            <button v-if="canDelete(m)" type="button" class="gb-action" :title="t('guestbook.deleteTitle')" @click="remove(m)">
              ✕
            </button>
          </div>
        </header>

        <p class="gb-content">{{ m.content }}</p>

        <div v-if="m.reply" class="gb-reply">
          <p class="gb-reply__head">
            <span class="gb-reply__tag">{{ t('guestbook.replyLabel') }}</span>
            <span class="gb-reply__time mono">{{ m.replyAt }}</span>
          </p>
          <p class="gb-reply__text">{{ m.reply }}</p>
        </div>

        <form v-if="replyingId === m.id" class="gb-reply-form" @submit.prevent="saveReply(m)">
          <textarea v-model="replyDraft" rows="2" maxlength="300" :placeholder="t('guestbook.replyPlaceholder')" />
          <p v-if="replyError" class="gb-error">{{ replyError }}</p>
          <div class="gb-reply-form__foot">
            <button type="button" class="btn btn--ghost" :disabled="replySaving" @click="cancelReply">
              {{ t('guestbook.replyCancel') }}
            </button>
            <button type="submit" class="btn btn--accent" :disabled="replySaving">
              {{ t('guestbook.replySend') }}
            </button>
          </div>
        </form>
      </article>
    </div>
  </div>
</template>

<style scoped>
.gb-page {
  padding-top: 0.6rem;
  max-width: 54rem;
}

/* 开场引文 */
.gb-quote {
  margin: 0 0 1rem;
  padding: 1.1rem 1.3rem 1.15rem;
  border-radius: 0.9rem;
  border: 1px solid var(--card-border);
  border-left: 2px solid var(--accent);
  background: var(--card-bg);
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.gb-quote__poem {
  margin: 0;
  font-size: 1.12rem;
  letter-spacing: 0.05em;
  color: var(--text);
}
.gb-quote__from {
  margin: 0;
  font-size: 0.7rem;
  color: var(--faint);
}
.gb-quote__note {
  margin: 0.35rem 0 0;
  font-size: 0.86rem;
  line-height: 1.85;
  color: var(--muted);
}

/* 发表区 */
.gb-compose {
  padding: 1rem 1.1rem;
  margin-bottom: 1.2rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.gb-compose__input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.7rem 0.8rem;
  border-radius: 0.7rem;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--text);
  font-size: 0.9rem;
  font-family: inherit;
  line-height: 1.7;
  resize: vertical;
  outline: none;
}
.gb-compose__input:focus { border-color: var(--accent); }
.gb-compose__foot {
  display: flex;
  align-items: center;
  gap: 0.8rem;
}
.gb-count {
  font-size: 0.7rem;
  color: var(--faint);
}
.gb-error {
  margin: 0;
  font-size: 0.78rem;
  color: #ff9a9a;
}
.gb-compose__foot .gb-error { margin-right: auto; }
.gb-compose__foot .btn { margin-left: auto; }

.gb-compose__login {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}
.gb-compose__login p {
  margin: 0;
  font-size: 0.86rem;
  color: var(--muted);
}

.gb-state {
  padding: 2.4rem 0;
  text-align: center;
  font-size: 0.9rem;
}

/* 留言列表 */
.gb-list {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.gb-item {
  padding: 0.95rem 1.1rem 1rem;
}

.gb-item__head {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}
.gb-avatar {
  flex: 0 0 2.3rem;
  width: 2.3rem;
  height: 2.3rem;
  border-radius: 0.7rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 1rem;
  font-weight: 600;
}
.gb-meta {
  min-width: 0;
  flex: 1;
}
.gb-name {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gb-me {
  padding: 0.02rem 0.35rem;
  border-radius: 999px;
  border: 1px solid var(--accent);
  color: var(--accent);
  font-size: 0.6rem;
  font-weight: 400;
}
.gb-time {
  margin: 0.12rem 0 0;
  font-size: 0.7rem;
  color: var(--faint);
}

.gb-actions {
  display: flex;
  gap: 0.15rem;
}
.gb-action {
  border: none;
  background: transparent;
  padding: 0.15rem 0.4rem;
  border-radius: 0.4rem;
  color: var(--faint);
  font-size: 0.74rem;
  font-family: inherit;
  cursor: pointer;
  transition: color 0.2s ease;
}
.gb-action:hover { color: var(--accent); }

.gb-content {
  margin: 0.7rem 0 0;
  font-size: 0.9rem;
  line-height: 1.8;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}

/* 站长回复 */
.gb-reply {
  margin-top: 0.8rem;
  padding: 0.6rem 0.8rem;
  border-left: 2px solid var(--accent);
  border-radius: 0.2rem 0.6rem 0.6rem 0.2rem;
  background: rgba(255, 130, 130, 0.07);
}
.gb-reply__head {
  margin: 0 0 0.25rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.gb-reply__tag {
  padding: 0.05rem 0.4rem;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 0.66rem;
}
.gb-reply__time {
  font-size: 0.66rem;
  color: var(--faint);
}
.gb-reply__text {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.75;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}

/* 回复表单 */
.gb-reply-form {
  margin-top: 0.8rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.gb-reply-form textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 0.6rem 0.75rem;
  border-radius: 0.6rem;
  border: 1px solid var(--card-border);
  background: var(--card-bg);
  color: var(--text);
  font-size: 0.86rem;
  font-family: inherit;
  line-height: 1.7;
  resize: vertical;
  outline: none;
}
.gb-reply-form textarea:focus { border-color: var(--accent); }
.gb-reply-form__foot {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

@media (max-width: 640px) {
  .gb-compose__foot { flex-wrap: wrap; }
}
</style>
