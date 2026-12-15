package com.leo.blog.controller;

import com.leo.blog.common.PageResult;
import com.leo.blog.common.Result;
import com.leo.blog.common.UserContext;
import com.leo.blog.dto.AdminUserVO;
import com.leo.blog.service.AdminUserService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 管理端账号接口（仅管理员）：
 *  - GET /api/admin/users?keyword=&page=&pageSize=
 *  - PUT /api/admin/users/{id}/status   body: {status: 0|1}
 */
@RestController
@RequestMapping("/api/admin/users")
@RequiredArgsConstructor
public class AdminUserController {

    private final AdminUserService adminUserService;

    @GetMapping
    public Result<PageResult<AdminUserVO>> list(
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(defaultValue = "1") long page,
            @RequestParam(defaultValue = "20") long pageSize) {
        if (!UserContext.isAdmin()) {
            return Result.error(401, "请先用管理员账号登录");
        }
        return Result.ok(adminUserService.listUsers(keyword, page, pageSize));
    }

    @PutMapping("/{id}/status")
    public Result<AdminUserVO> setStatus(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, Integer> body) {
        if (!UserContext.isAdmin()) {
            return Result.error(401, "请先用管理员账号登录");
        }
        try {
            return Result.ok(adminUserService.setStatus(id, body == null ? null : body.get("status")));
        } catch (IllegalArgumentException e) {
            return Result.error(400, e.getMessage());
        }
    }
}
