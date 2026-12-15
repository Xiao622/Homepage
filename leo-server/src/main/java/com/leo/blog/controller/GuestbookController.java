package com.leo.blog.controller;

import com.leo.blog.common.Result;
import com.leo.blog.common.UserContext;
import com.leo.blog.service.GuestbookService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 留言板接口：
 *  - GET  /api/guestbook            列表（公开）
 *  - POST /api/guestbook            发表留言（需登录，作者取自登录态）
 *  - DELETE /api/guestbook/{id}     删除留言（本人或管理员）
 *  - PUT  /api/guestbook/{id}/reply 站长回复（仅管理员）
 */
@RestController
@RequestMapping("/api/guestbook")
@RequiredArgsConstructor
public class GuestbookController {

    private final GuestbookService guestbookService;

    @GetMapping
    public Result<Map<String, Object>> list() {
        return Result.ok(guestbookService.list());
    }

    @PostMapping
    public Result<Map<String, Object>> create(@RequestBody(required = false) Map<String, String> body) {
        if (!UserContext.isLogin()) {
            return Result.error(401, "请先登录后再留言");
        }
        String content = body == null ? null : body.get("content");
        try {
            return Result.ok(guestbookService.create(
                    UserContext.userId(), UserContext.current().getUsername(), content));
        } catch (IllegalArgumentException e) {
            return Result.error(400, e.getMessage());
        }
    }

    @DeleteMapping("/{id}")
    public Result<Void> delete(@PathVariable Long id) {
        if (!UserContext.isLogin()) {
            return Result.error(401, "请先登录");
        }
        try {
            guestbookService.delete(id, UserContext.userId(), UserContext.isAdmin());
            return Result.ok();
        } catch (IllegalArgumentException e) {
            return Result.error(404, e.getMessage());
        } catch (IllegalStateException e) {
            return Result.error(403, e.getMessage());
        }
    }

    @PutMapping("/{id}/reply")
    public Result<Map<String, Object>> reply(@PathVariable Long id,
                                             @RequestBody(required = false) Map<String, String> body) {
        if (!UserContext.isAdmin()) {
            return Result.error(401, "请先用管理员账号登录");
        }
        String reply = body == null ? null : body.get("reply");
        try {
            return Result.ok(guestbookService.reply(id, reply));
        } catch (IllegalArgumentException e) {
            String msg = e.getMessage();
            int code = msg != null && msg.contains("不存在") ? 404 : 400;
            return Result.error(code, msg);
        }
    }
}
