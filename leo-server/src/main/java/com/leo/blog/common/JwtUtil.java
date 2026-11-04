package com.leo.blog.common;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

/**
 * JWT 工具类（HS256 对称签名）。
 *
 * 载荷（Claims）只放非敏感信息：userId / username / role。
 * access token 默认 24 小时有效（refresh token 后续扩展）。
 */
@Component
public class JwtUtil {

    /** 默认密钥：32+ 字节，仅本地开发；生产环境必须用环境变量 LEO_JWT_SECRET 覆盖 */
    private static final String DEFAULT_SECRET = "LeoBlog-Jwt-Secret-Key-Change-Me-In-Production-2026!!";

    @Value("${leo.jwt.secret:}")
    private String secret;

    @Value("${leo.jwt.expire-hours:24}")
    private long expireHours;

    private SecretKey key() {
        String s = (secret == null || secret.isBlank()) ? DEFAULT_SECRET : secret;
        return Keys.hmacShaKeyFor(s.getBytes(StandardCharsets.UTF_8));
    }

    /** 生成 access token。 */
    public String createToken(Long userId, String username, String role) {
        Date now = new Date();
        Date expire = new Date(now.getTime() + expireHours * 3600_000L);
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("username", username)
                .claim("role", role)
                .issuedAt(now)
                .expiration(expire)
                .signWith(key())
                .compact();
    }

    /** 解析 token；非法/过期返回 null（调用方自行判 401）。 */
    public Claims parse(String token) {
        if (token == null || token.isBlank()) return null;
        try {
            return Jwts.parser()
                    .verifyWith(key())
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
        } catch (JwtException | IllegalArgumentException e) {
            return null;
        }
    }

    /** 校验 token 是否有效。 */
    public boolean valid(String token) {
        return parse(token) != null;
    }
}
