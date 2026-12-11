package com.campus.trade.mapper;

import com.campus.trade.pojo.User;
import org.apache.ibatis.annotations.*;

import java.util.List;

public interface UserMapper {
    @Insert("INSERT INTO user(username,password,nickname,phone,avatar,role,status) " +
            "VALUES(#{username},#{password},#{nickname},#{phone},#{avatar},#{role},#{status})")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(User user);

    @Select("SELECT * FROM user WHERE username=#{username}")
    User selectByUsername(String username);

    @Select("SELECT * FROM user WHERE id=#{id}")
    User selectById(Long id);

    @Update("UPDATE user SET nickname=#{nickname}, phone=#{phone}, avatar=#{avatar} WHERE id=#{id}")
    int updateProfile(User user);

    @Select("<script>SELECT * FROM user WHERE 1=1 " +
            "<if test='keyword!=null and keyword!=\"\"'>AND (username LIKE CONCAT('%',#{keyword},'%') OR nickname LIKE CONCAT('%',#{keyword},'%'))</if> " +
            "ORDER BY id DESC LIMIT #{offset},#{pageSize}</script>")
    List<User> page(@Param("keyword") String keyword, @Param("offset") int offset, @Param("pageSize") int pageSize);

    @Select("<script>SELECT COUNT(*) FROM user WHERE 1=1 " +
            "<if test='keyword!=null and keyword!=\"\"'>AND (username LIKE CONCAT('%',#{keyword},'%') OR nickname LIKE CONCAT('%',#{keyword},'%'))</if></script>")
    long count(@Param("keyword") String keyword);

    @Update("UPDATE user SET status=#{status} WHERE id=#{id}")
    int updateStatus(@Param("id") Long id, @Param("status") Integer status);

    @Select("SELECT COUNT(*) FROM user")
    long total();
}
