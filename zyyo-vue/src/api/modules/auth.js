import http from '@/api/http'

/**
 * 账号认证模块（JWT）：
 *  - POST /api/auth/register   注册（role=USER）
 *  - POST /api/auth/login      登录，返回 { token, user }
 *  - POST /api/auth/logout     注销
 *  - PUT  /api/auth/password   改密（须旧密码）
 *  - GET  /api/auth/me         当前用户
 */
export function login(data) {
  return http.post('/auth/login', data)
}

export function register(data) {
  return http.post('/auth/register', data)
}

export function logout() {
  return http.post('/auth/logout')
}

export function changePassword(data) {
  return http.put('/auth/password', data)
}

export function me() {
  return http.get('/auth/me')
}
