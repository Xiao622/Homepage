import http from '@/api/http'

/**
 * 管理端接口（需管理员 token）：
 *  - GET /api/admin/users?keyword=&page=&pageSize=
 *  - PUT /api/admin/users/{id}/status   { status: 0|1 }
 */
export function listUsers(params) {
  return http.get('/admin/users', { params })
}

export function setUserStatus(id, status) {
  return http.put(`/admin/users/${id}/status`, { status })
}
