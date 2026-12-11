package com.campus.trade.controller;

import com.campus.trade.pojo.ApiResult;
import com.campus.trade.pojo.LoginResult;
import com.campus.trade.pojo.User;
import com.campus.trade.service.UserService;
import org.springframework.web.bind.annotation.*;

import javax.validation.Valid;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UserService userService;

    public AuthController(UserService userService) {
        this.userService = userService;
    }

    @PostMapping("/register")
    public ApiResult<User> register(@Valid @RequestBody User user) {
        return ApiResult.success(userService.register(user));
    }

    @PostMapping("/login")
    public ApiResult<LoginResult> login(@RequestBody User user) {
        return ApiResult.success(userService.login(user));
    }

    @GetMapping("/me")
    public ApiResult<User> me() {
        return ApiResult.success(userService.me());
    }

    @PutMapping("/me")
    public ApiResult<User> updateProfile(@RequestBody User user) {
        return ApiResult.success(userService.updateProfile(user));
    }
}
