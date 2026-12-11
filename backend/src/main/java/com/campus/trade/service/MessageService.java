package com.campus.trade.service;

import com.campus.trade.mapper.ItemMapper;
import com.campus.trade.mapper.MessageMapper;
import com.campus.trade.pojo.BusinessException;
import com.campus.trade.pojo.Item;
import com.campus.trade.pojo.Message;
import com.campus.trade.utils.UserContext;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class MessageService {
    private final MessageMapper messageMapper;
    private final ItemMapper itemMapper;

    public MessageService(MessageMapper messageMapper, ItemMapper itemMapper) {
        this.messageMapper = messageMapper;
        this.itemMapper = itemMapper;
    }

    public Message send(Message message) {
        Item item = itemMapper.selectById(message.itemId);
        if (item == null) {
            throw new BusinessException(404, "商品不存在");
        }
        message.senderId = UserContext.get().id;
        if (message.receiverId == null) {
            message.receiverId = item.sellerId;
        }
        if (message.senderId.equals(message.receiverId)) {
            throw new BusinessException(400, "不能给自己的商品留言");
        }
        if (!message.receiverId.equals(item.sellerId) && !message.senderId.equals(item.sellerId)) {
            throw new BusinessException(403, "只能给卖家留言或由卖家回复");
        }
        messageMapper.insert(message);
        return message;
    }

    public List<Message> mine() {
        return messageMapper.listMine(UserContext.get().id);
    }

    public int unreadCount() {
        return messageMapper.unreadCount(UserContext.get().id);
    }

    public void markRead(Long id) {
        messageMapper.markRead(id, UserContext.get().id);
    }
}
