package com.leo.blog.controller;

import com.leo.blog.common.Result;
import com.leo.blog.dto.LoginReq;
import com.leo.blog.dto.LoginVO;
import com.leo.blog.dto.PasswordReq;
import com.leo.blog.dto.RegisterReq;
import com.leo.blog.dto.UserVO;
import com.leo.blog.service.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 账号认证接口（JWT）：
 *  - POST /api/auth/register   注册（role=USER）
 *  - POST /api/auth/login      登录（老管理员凭证自动迁移）
 *  - POST /api/auth/logout     注销（前端清除 token）
 *  - PUT  /api/auth/password   改密（须验旧密码）
 *  - GET  /api/auth/me         当前登录用户
 * 统一返回 { token, user }（登录/注册）或 { user }（me）。
 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    /** 注册新用户。 */
    @PostMapping("/register")
    public Result<LoginVO> register(@RequestBody RegisterReq req) {
        return Result.ok(authService.register(req));
    }

    /** 登录：返回 { token, user }。 */
    @PostMapping("/login")
    public Result<LoginVO> login(@RequestBody LoginReq req) {
        return Result.ok(authService.login(req));
    }

    /** 注销：无状态 JWT 由前端清除（接口保留，便于后续接黑名单）。 */
    @PostMapping("/logout")
    public Result<Void> logout() {
        authService.logout();
        return Result.ok();
    }

    /** 修改密码：须携带旧密码，成功后前端应清除 token 重新登录。 */
    @PutMapping("/password")
    public Result<Void> changePassword(@RequestBody PasswordReq req) {
        authService.changePassword(req);
        return Result.ok();
    }

    /** 当前登录用户。 */
    @GetMapping("/me")
    public Result<UserVO> me() {
        return Result.ok(authService.me());
    }
}
