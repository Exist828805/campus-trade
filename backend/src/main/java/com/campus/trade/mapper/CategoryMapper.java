package com.campus.trade.mapper;

import com.campus.trade.pojo.Category;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Map;

public interface CategoryMapper {
    @Select("SELECT * FROM category ORDER BY sort ASC, id ASC")
    List<Category> list();

    @Select("SELECT c.name categoryName, COUNT(t.id) tradeCount FROM category c " +
            "LEFT JOIN item i ON c.id=i.category_id " +
            "LEFT JOIN trade_order t ON i.id=t.item_id " +
            "GROUP BY c.id,c.name,c.sort ORDER BY tradeCount DESC,c.sort ASC,c.id ASC LIMIT 10")
    List<Map<String, Object>> hotRank();
}
