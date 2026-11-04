package com.leo.blog.dto;

import lombok.Data;

/** 注册请求：{ username, password } */
@Data
public class RegisterReq {
    private String username;
    private String password;
}
