package com.campus.trade.pojo;

public class LoginResult {
    public String token;
    public User user;

    public LoginResult(String token, User user) {
        this.token = token;
        this.user = user;
    }
}
