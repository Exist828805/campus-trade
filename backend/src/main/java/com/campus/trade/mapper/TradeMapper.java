package com.campus.trade.mapper;

import com.campus.trade.pojo.Trade;
import org.apache.ibatis.annotations.*;

import java.util.List;
import java.util.Map;
import java.math.BigDecimal;

public interface TradeMapper {
    @Update("UPDATE trade_order SET status=#{status} WHERE id=#{id} AND status='PENDING'")
    int transitionPending(@Param("id") Long id, @Param("status") String status);

    @Insert("INSERT INTO trade_order(item_id,buyer_id,seller_id,price,status) " +
            "VALUES(#{itemId},#{buyerId},#{sellerId},#{price},#{status})")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(Trade trade);

    @Select("SELECT t.*, i.title item_title, bu.nickname buyer_name, su.nickname seller_name FROM trade_order t " +
            "LEFT JOIN item i ON t.item_id=i.id LEFT JOIN user bu ON t.buyer_id=bu.id LEFT JOIN user su ON t.seller_id=su.id " +
            "WHERE t.buyer_id=#{userId} OR t.seller_id=#{userId} ORDER BY t.created_at DESC")
    List<Trade> listMine(Long userId);

    @Select("<script>SELECT t.*, i.title item_title, bu.nickname buyer_name, su.nickname seller_name FROM trade_order t " +
            "LEFT JOIN item i ON t.item_id=i.id LEFT JOIN user bu ON t.buyer_id=bu.id LEFT JOIN user su ON t.seller_id=su.id " +
            "WHERE 1=1 " +
            "<if test='status!=null and status!=\"\"'>AND t.status=#{status}</if> " +
            "<if test='keyword!=null and keyword!=\"\"'>AND (i.title LIKE CONCAT('%',#{keyword},'%') OR bu.nickname LIKE CONCAT('%',#{keyword},'%') OR su.nickname LIKE CONCAT('%',#{keyword},'%'))</if> " +
            "ORDER BY t.created_at DESC LIMIT #{offset},#{pageSize}</script>")
    List<Trade> page(@Param("keyword") String keyword, @Param("status") String status,
                     @Param("offset") int offset, @Param("pageSize") int pageSize);

    @Select("<script>SELECT COUNT(*) FROM trade_order t LEFT JOIN item i ON t.item_id=i.id " +
            "LEFT JOIN user bu ON t.buyer_id=bu.id LEFT JOIN user su ON t.seller_id=su.id WHERE 1=1 " +
            "<if test='status!=null and status!=\"\"'>AND t.status=#{status}</if> " +
            "<if test='keyword!=null and keyword!=\"\"'>AND (i.title LIKE CONCAT('%',#{keyword},'%') OR bu.nickname LIKE CONCAT('%',#{keyword},'%') OR su.nickname LIKE CONCAT('%',#{keyword},'%'))</if></script>")
    long count(@Param("keyword") String keyword, @Param("status") String status);

    @Select("SELECT * FROM trade_order WHERE id=#{id}")
    Trade selectById(Long id);

    @Update("UPDATE trade_order SET status=#{status} WHERE id=#{id}")
    int updateStatus(@Param("id") Long id, @Param("status") String status);

    @Select("SELECT COUNT(*) FROM trade_order")
    long total();

    @Select("SELECT COUNT(*) FROM trade_order WHERE status='COMPLETED'")
    long completedTotal();

    @Select("SELECT COUNT(*) FROM trade_order WHERE status IN ('PENDING','TRADING')")
    long pendingTotal();

    @Select("SELECT COALESCE(SUM(price),0) FROM trade_order WHERE status='COMPLETED'")
    java.math.BigDecimal completedAmount();

    @Select("SELECT t.price FROM trade_order t JOIN item i ON t.item_id=i.id " +
            "WHERE i.category_id=#{categoryId} AND t.status IN ('COMPLETED','FINISHED') ORDER BY t.price")
    List<BigDecimal> completedPricesByCategory(Long categoryId);

    @Select("SELECT DATE(created_at) tradeDate, COUNT(*) tradeCount FROM trade_order " +
            "WHERE created_at BETWEEN #{start} AND #{end} GROUP BY DATE(created_at) ORDER BY tradeDate")
    List<Map<String, Object>> countByDate(@Param("start") String start, @Param("end") String end);
}
