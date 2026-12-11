package com.campus.trade.pojo;

public class CurrentUser {
    public Long id;
    public String username;
    public String role;

    public CurrentUser(Long id, String username, String role) {
        this.id = id;
        this.username = username;
        this.role = role;
    }
}
