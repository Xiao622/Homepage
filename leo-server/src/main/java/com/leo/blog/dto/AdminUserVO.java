package com.leo.blog.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** 管理端账号视图（不含任何密码字段）。 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class AdminUserVO {

    private Long id;
    private String username;
    private String role;
    private Integer status;
    private String createdAt;
    private Long commentCount;
}
