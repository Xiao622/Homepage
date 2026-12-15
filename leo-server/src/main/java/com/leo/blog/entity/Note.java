package com.leo.blog.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

/**
 * 随记（t_note）。
 */
@Data
@TableName("t_note")
public class Note {

    @TableId(type = IdType.AUTO)
    private Long id;

    /** 日期，展示用（如 09-11 / 2026-9-17） */
    @TableField("note_date")
    private String date;

    /** 可选标题 */
    private String title;

    private String text;

    /** 作者（作品字段，纯随记时为空） */
    private String author;

    /** 封面图 URL（相对站点的 /uploads/...） */
    private String cover;

    /** 标签，逗号分隔（科幻,经典） */
    private String tags;

    /** 评分 0~10，一位小数；0 表示未评分 */
    private java.math.BigDecimal rating;

    /** 阅读状态：已读完 / 在读 / 搁置… */
    private String status;

    /** 篇幅，展示用（如「32 万字」「12 篇」） */
    private String length;

    /** 是否可展开 */
    private Boolean expandable;

    @TableField("created_at")
    private java.time.LocalDateTime createdAt;
}
