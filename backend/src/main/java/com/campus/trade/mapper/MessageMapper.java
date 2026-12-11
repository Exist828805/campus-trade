package com.campus.trade.mapper;

import com.campus.trade.pojo.Message;
import org.apache.ibatis.annotations.*;

import java.util.List;

public interface MessageMapper {
    @Insert("INSERT INTO message(item_id,sender_id,receiver_id,content,read_status) " +
            "VALUES(#{itemId},#{senderId},#{receiverId},#{content},0)")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(Message message);

    @Select("SELECT m.*, us.nickname sender_name, ur.nickname receiver_name, i.title item_title FROM message m " +
            "LEFT JOIN user us ON m.sender_id=us.id LEFT JOIN user ur ON m.receiver_id=ur.id " +
            "LEFT JOIN item i ON m.item_id=i.id " +
            "WHERE m.receiver_id=#{userId} OR m.sender_id=#{userId} ORDER BY m.created_at DESC")
    List<Message> listMine(Long userId);

    @Select("SELECT COUNT(*) FROM message WHERE receiver_id=#{userId} AND read_status=0")
    int unreadCount(Long userId);

    @Update("UPDATE message SET read_status=1 WHERE id=#{id} AND receiver_id=#{userId}")
    int markRead(@Param("id") Long id, @Param("userId") Long userId);
}
