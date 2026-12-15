import http from '@/api/http'

/** 留言列表（公开） */
export function getMessages() {
  return http.get('/guestbook')
}

/** 发表留言（需登录） */
export function createMessage(content) {
  return http.post('/guestbook', { content })
}

/** 删除留言（本人或管理员） */
export function deleteMessage(id) {
  return http.delete(`/guestbook/${id}`)
}

/** 站长回复（仅管理员） */
export function replyMessage(id, reply) {
  return http.put(`/guestbook/${id}/reply`, { reply })
}
