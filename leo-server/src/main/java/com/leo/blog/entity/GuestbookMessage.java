package com.leo.blog.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

/**
 * 留言板留言（t_guestbook）。
 */
@Data
@TableName("t_guestbook")
public class GuestbookMessage {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 留言者账号 id */
    private Long userId;

    /** 留言者昵称（发留言时的用户名快照） */
    private String author;

    /** 留言内容 */
    private String content;

    /** 站长回复（可空） */
    private String reply;

    /** 站长回复时间 */
    private java.time.LocalDateTime replyAt;

    private java.time.LocalDateTime createdAt;
}
