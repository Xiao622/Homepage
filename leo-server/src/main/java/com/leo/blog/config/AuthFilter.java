package com.leo.blog.config;

import com.leo.blog.common.JwtUtil;
import com.leo.blog.common.UserContext;
import com.leo.blog.entity.User;
import com.leo.blog.mapper.UserMapper;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * JWT 认证过滤器：
 *  1) 读取请求头 Authorization: Bearer <token>
 *  2) 解析出 userId/username/role，从数据库回查用户（禁用账号直接剔除）
 *  3) 写入 UserContext（ThreadLocal），请求结束自动清除
 * 不拦截任何请求（放行），受保护接口自行通过 UserContext 判断，与既有 requireAdmin 模式一致。
 */
@Component
@RequiredArgsConstructor
public class AuthFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;
    private final UserMapper userMapper;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        try {
            String auth = request.getHeader("Authorization");
            if (auth != null && auth.startsWith("Bearer ")) {
                Claims claims = jwtUtil.parse(auth.substring(7));
                if (claims != null) {
                    Long userId = Long.valueOf(claims.getSubject());
                    User user = userMapper.selectById(userId);
                    // 仅当账号仍存在且启用时才注入上下文
                    if (user != null && Integer.valueOf(1).equals(user.getStatus())) {
                        UserContext.set(user);
                    }
                }
            }
            filterChain.doFilter(request, response);
        } finally {
            UserContext.clear();
        }
    }
}
