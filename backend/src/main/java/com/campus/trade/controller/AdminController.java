package com.campus.trade.controller;

import com.campus.trade.pojo.*;
import com.campus.trade.service.AdminService;
import com.campus.trade.service.ItemService;
import com.campus.trade.service.UserService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final UserService userService;
    private final ItemService itemService;
    private final AdminService adminService;

    public AdminController(UserService userService, ItemService itemService, AdminService adminService) {
        this.userService = userService;
        this.itemService = itemService;
        this.adminService = adminService;
    }

    @GetMapping("/users")
    public ApiResult<PageResult<User>> users(String keyword,
                                             @RequestParam(defaultValue = "1") int pageNum,
                                             @RequestParam(defaultValue = "10") int pageSize) {
        return ApiResult.success(userService.page(keyword, pageNum, pageSize));
    }

    @PutMapping("/users/{id}/status")
    public ApiResult<Void> updateUserStatus(@PathVariable Long id, Integer status) {
        userService.updateStatus(id, status);
        return ApiResult.success(null);
    }

    @PutMapping("/items/{id}/take-down")
    public ApiResult<Void> takeDown(@PathVariable Long id) {
        itemService.adminTakeDown(id);
        return ApiResult.success(null);
    }

    @GetMapping("/trades")
    public ApiResult<PageResult<Trade>> trades(String keyword,
                                               String status,
                                               @RequestParam(defaultValue = "1") int pageNum,
                                               @RequestParam(defaultValue = "10") int pageSize) {
        return ApiResult.success(adminService.trades(keyword, status, pageNum, pageSize));
    }

    @GetMapping("/stats")
    public ApiResult<StatsResult> stats() {
        return ApiResult.success(adminService.stats());
    }

    @GetMapping("/hot-categories")
    public ApiResult<List<Map<String, Object>>> hotCategories() {
        return ApiResult.success(adminService.hotCategories());
    }

    @GetMapping("/trade-report")
    public ApiResult<List<Map<String, Object>>> tradeReport(String start, String end) {
        return ApiResult.success(adminService.tradeReport(start, end));
    }

    @GetMapping("/trade-report/export")
    public ResponseEntity<byte[]> exportTradeReport(String start, String end) {
        byte[] bytes = adminService.exportTradeReport(start, end);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=trade-report.xlsx")
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .body(bytes);
    }
}
