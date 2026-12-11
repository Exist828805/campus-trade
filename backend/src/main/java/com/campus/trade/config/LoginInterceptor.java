package com.campus.trade.config;

import com.campus.trade.pojo.BusinessException;
import com.campus.trade.pojo.CurrentUser;
import com.campus.trade.utils.JwtUtils;
import com.campus.trade.utils.UserContext;
import io.jsonwebtoken.JwtException;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

@Component
public class LoginInterceptor implements HandlerInterceptor {
    private final JwtUtils jwtUtils;

    public LoginInterceptor(JwtUtils jwtUtils) {
        this.jwtUtils = jwtUtils;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        String path = request.getRequestURI();
        if ("GET".equalsIgnoreCase(request.getMethod()) && isPublicItemApi(path)) {
            return true;
        }

        String authorization = request.getHeader("Authorization");
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw new BusinessException(401, "\u8bf7\u5148\u767b\u5f55");
        }

        try {
            CurrentUser user = jwtUtils.parseToken(authorization.substring(7));
            UserContext.set(user);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            throw new BusinessException(401, "\u767b\u5f55\u72b6\u6001\u5df2\u5931\u6548");
        }
    }

    private boolean isPublicItemApi(String path) {
        return "/api/items".equals(path)
                || "/api/items/categories".equals(path)
                || path.matches("^/api/items/\\d+$");
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        UserContext.remove();//结束清理ThreadLcal
    }
}
