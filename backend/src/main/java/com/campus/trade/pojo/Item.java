package com.campus.trade.pojo;

import javax.validation.constraints.NotBlank;
import javax.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public class Item {
    public Long id;
    public Long sellerId;
    @NotNull(message = "分类不能为空")
    public Long categoryId;
    public String categoryName;
    public String sellerName;
    public String sellerUsername;
    @NotBlank(message = "商品标题不能为空")
    public String title;
    public String description;
    @NotNull(message = "价格不能为空")
    public BigDecimal price;
    public String images;
    public String status;
    public Integer viewCount;
    public LocalDateTime createdAt;
    public LocalDateTime updatedAt;
}
