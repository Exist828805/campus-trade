package com.campus.trade.pojo;

import java.math.BigDecimal;

public class AiItemAnalysis {
    public String title;
    public Long categoryId;
    public String categoryName;
    public String condition;
    public String description;
    public BigDecimal suggestedPrice;
    public BigDecimal priceMin;
    public BigDecimal priceMax;
    public Integer referenceCount;
    public String priceBasis;
    public BigDecimal confidence;
}
