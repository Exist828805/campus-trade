package com.campus.trade.pojo;

import javax.validation.constraints.NotBlank;
import javax.validation.constraints.NotNull;
import java.time.LocalDateTime;

public class Message {
    public Long id;
    @NotNull(message = "商品ID不能为空")
    public Long itemId;
    public Long senderId;
    public Long receiverId;
    @NotBlank(message = "留言内容不能为空")
    public String content;
    public Integer readStatus;
    public LocalDateTime createdAt;
    public String senderName;
    public String receiverName;
    public String itemTitle;
}
