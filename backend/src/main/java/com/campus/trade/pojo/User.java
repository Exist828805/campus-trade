package com.campus.trade.pojo;

import javax.validation.constraints.NotBlank;
import javax.validation.constraints.Pattern;
import javax.validation.constraints.Size;
import java.time.LocalDateTime;

public class User {
    public Long id;
    @NotBlank(message = "用户名不能为空")
    @Pattern(regexp = "^[a-zA-Z0-9_]{4,20}$", message = "用户名只能包含字母、数字和下划线，长度4到20位")
    public String username;
    @NotBlank(message = "密码不能为空")
    @Size(min = 6, max = 30, message = "密码长度必须为6到30位")
    public String password;
    @NotBlank(message = "昵称不能为空")
    @Size(max = 30, message = "昵称不能超过30位")
    public String nickname;
    public String phone;
    public String avatar;
    public String role;
    public Integer status;
    public LocalDateTime createdAt;
    public LocalDateTime updatedAt;
}
