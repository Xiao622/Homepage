package com.leo.blog.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.leo.blog.entity.GuestbookMessage;
import com.leo.blog.mapper.GuestbookMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * 留言板服务：
 *  - 列表公开，按时间倒序
 *  - 留言需登录（作者取自登录态），同一账号 10 秒限 1 条，最多 300 字
 *  - 删除：本人删自己的，管理员删任意
 *  - 回复：仅管理员，一条留言挂一条站长回复；回复留空表示清除
 */
@Service
@RequiredArgsConstructor
public class GuestbookService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final int MAX_LEN = 300;

    private final GuestbookMapper guestbookMapper;

    public Map<String, Object> list() {
        List<GuestbookMessage> rows = guestbookMapper.selectList(
                new LambdaQueryWrapper<GuestbookMessage>()
                        .orderByDesc(GuestbookMessage::getCreatedAt)
                        .orderByDesc(GuestbookMessage::getId));
        List<Map<String, Object>> list = rows.stream().map(this::toMap).collect(Collectors.toList());
        return Map.of("list", list, "total", list.size());
    }

    public Map<String, Object> create(Long userId, String username, String content) {
        if (!StringUtils.hasText(content)) {
            throw new IllegalArgumentException("请填写留言内容");
        }
        String text = content.trim();
        if (text.length() > MAX_LEN) {
            throw new IllegalArgumentException("留言最多 " + MAX_LEN + " 字");
        }
        GuestbookMessage last = guestbookMapper.selectOne(
                new LambdaQueryWrapper<GuestbookMessage>()
                        .eq(GuestbookMessage::getUserId, userId)
                        .orderByDesc(GuestbookMessage::getId)
                        .last("LIMIT 1"));
        if (last != null && last.getCreatedAt() != null
                && last.getCreatedAt().isAfter(LocalDateTime.now().minusSeconds(10))) {
            throw new IllegalArgumentException("留言太快了，请 10 秒后再试");
        }
        GuestbookMessage m = new GuestbookMessage();
        m.setUserId(userId);
        m.setAuthor(username);
        m.setContent(text);
        guestbookMapper.insert(m);
        return toMap(guestbookMapper.selectById(m.getId()));
    }

    /** 删除留言：本人可删自己的，管理员可删任意一条。 */
    public void delete(Long id, Long userId, boolean admin) {
        GuestbookMessage m = guestbookMapper.selectById(id);
        if (m == null) {
            throw new IllegalArgumentException("留言不存在");
        }
        if (!admin && !Objects.equals(m.getUserId(), userId)) {
            throw new IllegalStateException("只能删除自己的留言");
        }
        guestbookMapper.deleteById(id);
    }

    /** 站长回复；回复为空表示清除回复。 */
    public Map<String, Object> reply(Long id, String reply) {
        GuestbookMessage m = guestbookMapper.selectById(id);
        if (m == null) {
            throw new IllegalArgumentException("留言不存在");
        }
        if (StringUtils.hasText(reply)) {
            String text = reply.trim();
            if (text.length() > MAX_LEN) {
                throw new IllegalArgumentException("回复最多 " + MAX_LEN + " 字");
            }
            GuestbookMessage upd = new GuestbookMessage();
            upd.setId(id);
            upd.setReply(text);
            upd.setReplyAt(LocalDateTime.now());
            guestbookMapper.updateById(upd);
        } else {
            // 清除回复：updateById 默认跳过 null，这里显式 set null
            guestbookMapper.update(null, new LambdaUpdateWrapper<GuestbookMessage>()
                    .eq(GuestbookMessage::getId, id)
                    .set(GuestbookMessage::getReply, null)
                    .set(GuestbookMessage::getReplyAt, null));
        }
        return toMap(guestbookMapper.selectById(id));
    }

    private Map<String, Object> toMap(GuestbookMessage m) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", m.getId());
        map.put("userId", m.getUserId());
        map.put("author", m.getAuthor());
        map.put("content", m.getContent());
        map.put("reply", m.getReply());
        map.put("replyAt", m.getReplyAt() == null ? "" : m.getReplyAt().format(TIME_FMT));
        map.put("createdAt", m.getCreatedAt() == null ? "" : m.getCreatedAt().format(TIME_FMT));
        return map;
    }
}
