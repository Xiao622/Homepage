package com.leo.blog.dto;

import lombok.Data;

/** 改密请求：{ oldPassword, newPassword } —— 必须携带旧密码 */
@Data
public class PasswordReq {
    private String oldPassword;
    private String newPassword;
}
