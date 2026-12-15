package com.leo.blog.dto;

import lombok.Data;

/**
 * 随记展示对象（字段与前端 notes 数据一致）。
 */
@Data
public class NoteVO {

    private Long id;

    private String date;

    private String title;

    private String text;

    /** 作者（作品字段） */
    private String author;

    /** 封面图 URL */
    private String cover;

    /** 标签，逗号分隔 */
    private String tags;

    /** 评分 0~10；0 表示未评分 */
    private java.math.BigDecimal rating;

    /** 阅读状态 */
    private String status;

    /** 篇幅（展示用） */
    private String length;

    private Boolean expandable;
}
