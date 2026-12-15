package com.leo.blog.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.leo.blog.common.PageResult;
import com.leo.blog.dto.AdminUserVO;
import com.leo.blog.entity.PhotoComment;
import com.leo.blog.entity.User;
import com.leo.blog.mapper.PhotoCommentMapper;
import com.leo.blog.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * 管理端账号服务：游客列表、启用 / 禁用。
 * 只处理游客账号；管理员账号不在这里改动，避免把自己锁在外面。
 */
@Service
@RequiredArgsConstructor
public class AdminUserService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final UserMapper userMapper;
    private final PhotoCommentMapper photoCommentMapper;

    public PageResult<AdminUserVO> listUsers(String keyword, long page, long pageSize) {
        long p = Math.max(1, page);
        long size = Math.min(50, Math.max(1, pageSize));

        LambdaQueryWrapper<User> wrapper = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            wrapper.like(User::getUsername, keyword.trim());
        }
        wrapper.orderByDesc(User::getId);
        long total = userMapper.selectCount(wrapper);
        wrapper.last("LIMIT " + (p - 1) * size + ", " + size);
        List<User> users = userMapper.selectList(wrapper);

        Map<Long, Long> counts = new HashMap<>();
        if (!users.isEmpty()) {
            List<Long> ids = users.stream().map(User::getId).collect(Collectors.toList());
            QueryWrapper<PhotoComment> cq = new QueryWrapper<>();
            cq.select("user_id AS userId", "COUNT(*) AS cnt").in("user_id", ids).groupBy("user_id");
            for (Map<String, Object> row : photoCommentMapper.selectMaps(cq)) {
                Object uid = row.get("userId");
                Object cnt = row.get("cnt");
                if (uid != null) {
                    counts.put(((Number) uid).longValue(), cnt == null ? 0L : ((Number) cnt).longValue());
                }
            }
        }

        List<AdminUserVO> list = users.stream().map(u -> new AdminUserVO(
                u.getId(),
                u.getUsername(),
                u.getRole(),
                u.getStatus(),
                u.getCreatedAt() == null ? "" : u.getCreatedAt().format(TIME_FMT),
                counts.getOrDefault(u.getId(), 0L)
        )).collect(Collectors.toList());
        return new PageResult<>(list, total, p, size);
    }

    public AdminUserVO setStatus(Long id, Integer status) {
        User user = userMapper.selectById(id);
        if (user == null) {
            throw new IllegalArgumentException("账号不存在");
        }
        if (User.ROLE_ADMIN.equals(user.getRole())) {
            throw new IllegalArgumentException("管理员账号不能在这里禁用");
        }
        User update = new User();
        update.setId(id);
        update.setStatus(Integer.valueOf(0).equals(status) ? 0 : 1);
        userMapper.updateById(update);

        User fresh = userMapper.selectById(id);
        Long comments = photoCommentMapper.selectCount(
                new LambdaQueryWrapper<PhotoComment>().eq(PhotoComment::getUserId, id));
        return new AdminUserVO(
                fresh.getId(),
                fresh.getUsername(),
                fresh.getRole(),
                fresh.getStatus(),
                fresh.getCreatedAt() == null ? "" : fresh.getCreatedAt().format(TIME_FMT),
                comments == null ? 0L : comments);
    }
}
