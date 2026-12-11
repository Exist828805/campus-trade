package com.campus.trade.service;

import com.campus.trade.mapper.UserMapper;
import com.campus.trade.pojo.*;
import com.campus.trade.utils.JwtUtils;
import com.campus.trade.utils.UserContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtils jwtUtils;

    public UserService(UserMapper userMapper, PasswordEncoder passwordEncoder, JwtUtils jwtUtils) {
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtils = jwtUtils;
    }

    @Transactional
    public User register(User user) {
        if (userMapper.selectByUsername(user.username) != null) {
            throw new BusinessException(400, "用户名已存在");
        }
        user.password = passwordEncoder.encode(user.password);
        user.role = "STUDENT";
        user.status = 1;
        userMapper.insert(user);
        user.password = null;
        return user;
    }

    public LoginResult login(User request) {
        User user = userMapper.selectByUsername(request.username);
        if (user == null || !passwordEncoder.matches(request.password, user.password)) {
            throw new BusinessException(400, "用户名或密码错误");
        }
        if (user.status == null || user.status == 0) {
            throw new BusinessException(403, "账号已被禁用");
        }
        String token = jwtUtils.createToken(new CurrentUser(user.id, user.username, user.role));
        user.password = null;
        return new LoginResult(token, user);
    }

    public User me() {
        User user = userMapper.selectById(UserContext.get().id);
        if (user != null) {
            user.password = null;
        }
        return user;
    }

    public User updateProfile(User user) {
        user.id = UserContext.get().id;
        userMapper.updateProfile(user);
        return me();
    }

    public PageResult<User> page(String keyword, int pageNum, int pageSize) {
        requireAdmin();
        int offset = (pageNum - 1) * pageSize;
        PageResult<User> result = new PageResult<>(userMapper.count(keyword), pageNum, pageSize,
                userMapper.page(keyword, offset, pageSize));
        result.records.forEach(user -> user.password = null);
        return result;
    }

    public void updateStatus(Long id, Integer status) {
        requireAdmin();
        userMapper.updateStatus(id, status);
    }

    public void requireAdmin() {
        if (!"ADMIN".equals(UserContext.get().role)) {
            throw new BusinessException(403, "需要管理员权限");
        }
    }
}
