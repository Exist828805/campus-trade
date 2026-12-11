package com.campus.trade.mapper;

import com.campus.trade.pojo.Item;
import org.apache.ibatis.annotations.*;

import java.util.List;

public interface ItemMapper {
    @Update("UPDATE item SET status=#{status} WHERE id=#{id} AND status=#{expected}")
    int transitionStatus(@Param("id") Long id, @Param("expected") String expected, @Param("status") String status);

    @Insert("INSERT INTO item(seller_id,category_id,title,description,price,images,status,view_count) " +
            "VALUES(#{sellerId},#{categoryId},#{title},#{description},#{price},#{images},#{status},0)")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(Item item);

    @Update("UPDATE item SET category_id=#{categoryId}, title=#{title}, description=#{description}, price=#{price}, images=#{images} " +
            "WHERE id=#{id} AND seller_id=#{sellerId}")
    int update(Item item);

    @Update("UPDATE item SET status=#{status} WHERE id=#{id} AND seller_id=#{sellerId}")
    int updateStatusBySeller(@Param("id") Long id, @Param("sellerId") Long sellerId, @Param("status") String status);

    @Update("UPDATE item SET status=#{status} WHERE id=#{id}")
    int updateStatus(@Param("id") Long id, @Param("status") String status);

    @Update("UPDATE item SET view_count=view_count+1 WHERE id=#{id}")
    int addViewCount(Long id);

    @Select("SELECT i.*, c.name category_name, u.nickname seller_name, u.username seller_username " +
            "FROM item i LEFT JOIN category c ON i.category_id=c.id LEFT JOIN user u ON i.seller_id=u.id WHERE i.id=#{id}")
    Item selectById(Long id);

    @Select("<script>SELECT i.*, c.name category_name, u.nickname seller_name, u.username seller_username " +
            "FROM item i LEFT JOIN category c ON i.category_id=c.id LEFT JOIN user u ON i.seller_id=u.id WHERE 1=1 " +
            "<if test='status!=null and status!=\"\"'>AND i.status=#{status}</if> " +
            "<if test='categoryId!=null'>AND i.category_id=#{categoryId}</if> " +
            "<if test='keyword!=null and keyword!=\"\"'>AND (i.title LIKE CONCAT('%',#{keyword},'%') OR i.description LIKE CONCAT('%',#{keyword},'%'))</if> " +
            "ORDER BY i.created_at DESC LIMIT #{offset},#{pageSize}</script>")
    List<Item> page(@Param("keyword") String keyword, @Param("categoryId") Long categoryId,
                    @Param("status") String status, @Param("offset") int offset, @Param("pageSize") int pageSize);

    @Select("<script>SELECT COUNT(*) FROM item i WHERE 1=1 " +
            "<if test='status!=null and status!=\"\"'>AND i.status=#{status}</if> " +
            "<if test='categoryId!=null'>AND i.category_id=#{categoryId}</if> " +
            "<if test='keyword!=null and keyword!=\"\"'>AND (i.title LIKE CONCAT('%',#{keyword},'%') OR i.description LIKE CONCAT('%',#{keyword},'%'))</if></script>")
    long count(@Param("keyword") String keyword, @Param("categoryId") Long categoryId, @Param("status") String status);

    @Select("SELECT i.*, c.name category_name FROM item i LEFT JOIN category c ON i.category_id=c.id " +
            "WHERE i.seller_id=#{sellerId} ORDER BY i.created_at DESC")
    List<Item> listBySeller(Long sellerId);

    @Select("SELECT COUNT(*) FROM item")
    long total();
}
