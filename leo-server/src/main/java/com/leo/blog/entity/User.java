package com.leo.blog.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.time.LocalDateTime;

/**
 * 用户表（t_user）：账号系统的唯一凭证来源。
 * password_hash 使用 BCrypt（含随机盐，不可逆）。
 */
@Data
@TableName("t_user")
public class User {

    /** 角色：游客（只能浏览站点 + 在相册里评论） */
    public static final String ROLE_TOURIST = "TOURIST";
    /** 角色：管理员（可进入编辑模式，改站点数据） */
    public static final String ROLE_ADMIN = "ADMIN";

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 登录名（唯一约束） */
    private String username;

    /** BCrypt 哈希后的密码 */
    private String passwordHash;

    /** TOURIST / ADMIN */
    private String role;

    /** 1 正常 / 0 禁用 */
    private Integer status;

    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;
}
