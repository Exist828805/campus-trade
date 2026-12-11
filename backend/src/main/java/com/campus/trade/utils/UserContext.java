package com.campus.trade.utils;

import com.campus.trade.pojo.BusinessException;
import com.campus.trade.pojo.CurrentUser;

public class UserContext {
    private static final ThreadLocal<CurrentUser> USER_HOLDER = new ThreadLocal<>();

    public static void set(CurrentUser user) {
        USER_HOLDER.set(user);
    }

    public static CurrentUser get() {
        CurrentUser user = USER_HOLDER.get();
        if (user == null) {
            throw new BusinessException(401, "请先登录");
        }
        return user;
    }

    public static void remove() {
        USER_HOLDER.remove();
    }
}
