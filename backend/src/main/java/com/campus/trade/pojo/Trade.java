package com.campus.trade.pojo;

import javax.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public class Trade {
    public Long id;
    @NotNull(message = "商品ID不能为空")
    public Long itemId;
    public Long buyerId;
    public Long sellerId;
    public BigDecimal price;
    public String status;
    public LocalDateTime createdAt;
    public LocalDateTime updatedAt;
    public String itemTitle;
    public String buyerName;
    public String sellerName;
}
