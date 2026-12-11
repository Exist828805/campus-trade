package com.campus.trade.pojo;

public class BusinessException extends RuntimeException {
    public int code;

    public BusinessException(int code, String message) {
        super(message);
        this.code = code;
    }
}
