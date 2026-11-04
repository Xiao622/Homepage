package com.leo.blog.dto;

import lombok.Data;

/** 登录请求：{ username, password } */
@Data
public class LoginReq {
    private String username;
    private String password;
}
