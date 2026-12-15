package com.leo.blog.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

/**
 * 照片评论（t_photo_comment）。
 */
@Data
@TableName("t_photo_comment")
public class PhotoComment {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 所属照片 id */
    private Long photoId;

    /** 评论者账号 id（历史匿名评论为 null） */
    private Long userId;

    /** 评论者昵称（发评时的用户名快照） */
    private String author;

    /** 评论内容 */
    private String content;

    private java.time.LocalDateTime createdAt;
}
