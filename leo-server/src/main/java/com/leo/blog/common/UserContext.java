package com.leo.blog.common;

import com.leo.blog.entity.User;

/**
 * 当前登录用户上下文（ThreadLocal，由 AuthFilter 写入，请求结束后清除）。
 * 受保护接口通过 isAdmin() / current() 判断身份，无需再手动解析 token。
 */
public class UserContext {

    private static final ThreadLocal<User> HOLDER = new ThreadLocal<>();

    public static void set(User user) {
        HOLDER.set(user);
    }

    public static User current() {
        return HOLDER.get();
    }

    public static Long userId() {
        User u = HOLDER.get();
        return u == null ? null : u.getId();
    }

    public static boolean isLogin() {
        return HOLDER.get() != null;
    }

    public static boolean isAdmin() {
        User u = HOLDER.get();
        return u != null && User.ROLE_ADMIN.equals(u.getRole());
    }

    public static void clear() {
        HOLDER.remove();
    }
}
