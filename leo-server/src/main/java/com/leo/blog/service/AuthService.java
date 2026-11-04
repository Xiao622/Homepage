package com.leo.blog.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.leo.blog.common.JwtUtil;
import com.leo.blog.common.UserContext;
import com.leo.blog.dto.LoginReq;
import com.leo.blog.dto.LoginVO;
import com.leo.blog.dto.PasswordReq;
import com.leo.blog.dto.RegisterReq;
import com.leo.blog.dto.UserVO;
import com.leo.blog.entity.SiteConfig;
import com.leo.blog.entity.User;
import com.leo.blog.mapper.SiteConfigMapper;
import com.leo.blog.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Map;

/**
 * 账号认证服务（JWT + BCrypt）：
 *  - 注册：用户名唯一 + BCrypt 哈希入库，默认 USER
 *  - 登录：优先 t_user（BCrypt 校验）；未注册的老管理员账号回退旧凭证校验，
 *          通过后自动迁移进 t_user（BCrypt + ADMIN），实现平滑升级
 *  - 改密：必须校验旧密码，新密码哈希更新
 *  - 注销：无状态 JWT 由前端清除；接口保留以便后续接黑名单
 */
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserMapper userMapper;
    private final SiteConfigMapper siteConfigMapper;
    private final SiteService siteService;
    private final JwtUtil jwtUtil;
    private final ObjectMapper objectMapper;

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    /** 注册新用户（role=USER）。 */
    public LoginVO register(RegisterReq req) {
        String username = trim(req == null ? null : req.getUsername());
        String password = req == null ? null : req.getPassword();
        validateCredential(username, password);

        // 用户名唯一（t_user）
        Long exist = userMapper.selectCount(new LambdaQueryWrapper<User>().eq(User::getUsername, username));
        if (exist != null && exist > 0) {
            throw new IllegalArgumentException("该用户名已被注册");
        }
        // 防止抢注现有管理员账号
        if (isLegacyAdminName(username)) {
            throw new IllegalArgumentException("该用户名已被注册");
        }

        User user = new User();
        user.setUsername(username);
        user.setPasswordHash(encoder.encode(password));
        user.setRole(User.ROLE_USER);
        user.setStatus(1);
        userMapper.insert(user);

        return buildLogin(user);
    }

    /** 登录：t_user 优先，未迁移的老管理员自动迁移。 */
    public LoginVO login(LoginReq req) {
        String username = trim(req == null ? null : req.getUsername());
        String password = req == null ? null : req.getPassword();
        if (!StringUtils.hasText(username) || !StringUtils.hasText(password)) {
            throw new IllegalArgumentException("账号或密码错误");
        }

        User user = userMapper.selectOne(
                new LambdaQueryWrapper<User>().eq(User::getUsername, username).last("LIMIT 1"));

        if (user == null) {
            // 老管理员凭证（t_site_config）回退：验证通过则自动迁移
            if (siteService.verifyAdmin(username, password)) {
                user = new User();
                user.setUsername(username);
                user.setPasswordHash(encoder.encode(password));
                user.setRole(User.ROLE_ADMIN);
                user.setStatus(1);
                userMapper.insert(user);
                return buildLogin(user);
            }
            throw new IllegalArgumentException("账号或密码错误");
        }

        if (!Integer.valueOf(1).equals(user.getStatus())) {
            throw new IllegalArgumentException("账号已被禁用");
        }
        if (!encoder.matches(password, user.getPasswordHash())) {
            throw new IllegalArgumentException("账号或密码错误");
        }
        return buildLogin(user);
    }

    /** 修改密码：必须先通过旧密码校验。 */
    public void changePassword(PasswordReq req) {
        User current = UserContext.current();
        if (current == null) {
            throw new IllegalStateException("未登录");
        }
        String oldPassword = req == null ? null : req.getOldPassword();
        String newPassword = req == null ? null : req.getNewPassword();
        if (!StringUtils.hasText(oldPassword) || !StringUtils.hasText(newPassword)) {
            throw new IllegalArgumentException("请输入旧密码与新密码");
        }
        if (newPassword.length() < 6 || newPassword.length() > 64) {
            throw new IllegalArgumentException("新密码长度需为 6~64 位");
        }
        if (!encoder.matches(oldPassword, current.getPasswordHash())) {
            throw new IllegalArgumentException("旧密码不正确");
        }
        User update = new User();
        update.setId(current.getId());
        update.setPasswordHash(encoder.encode(newPassword));
        userMapper.updateById(update);
    }

    /** 当前登录用户信息。 */
    public UserVO me() {
        User current = UserContext.current();
        if (current == null) {
            throw new IllegalStateException("未登录");
        }
        return toVO(current);
    }

    /** 注销：无状态 JWT 由前端清除；接口保留。 */
    public void logout() {
        // 预留：如需强制失效，可将 jti 加入黑名单（Redis / 内存）
    }

    /* ---------- 内部工具 ---------- */

    private LoginVO buildLogin(User user) {
        String token = jwtUtil.createToken(user.getId(), user.getUsername(), user.getRole());
        return new LoginVO(token, toVO(user));
    }

    private UserVO toVO(User user) {
        return new UserVO(user.getId(), user.getUsername(), user.getRole());
    }

    private void validateCredential(String username, String password) {
        if (!StringUtils.hasText(username) || username.length() < 3 || username.length() > 32) {
            throw new IllegalArgumentException("用户名长度需为 3~32 位");
        }
        if (!StringUtils.hasText(password) || password.length() < 6 || password.length() > 64) {
            throw new IllegalArgumentException("密码长度需为 6~64 位");
        }
    }

    private String trim(String s) {
        return s == null ? null : s.trim();
    }

    /** 判断用户名是否已被老管理员凭证占用（admin_accounts 或 admin_user）。 */
    private boolean isLegacyAdminName(String username) {
        SiteConfig accountsCfg = siteConfigMapper.selectById("admin_accounts");
        if (accountsCfg != null && StringUtils.hasText(accountsCfg.getConfigValue())) {
            try {
                List<Map<String, String>> accounts = objectMapper.readValue(
                        accountsCfg.getConfigValue(),
                        new TypeReference<List<Map<String, String>>>() {
                        });
                for (Map<String, String> acc : accounts) {
                    if (username.equals(acc.get("username"))) {
                        return true;
                    }
                }
            } catch (Exception ignored) {
                // JSON 损坏时忽略，继续查单账户
            }
        }
        SiteConfig userCfg = siteConfigMapper.selectById("admin_user");
        return userCfg != null && username.equals(userCfg.getConfigValue());
    }
}
