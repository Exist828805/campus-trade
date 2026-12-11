package com.campus.trade.service;

import com.campus.trade.mapper.ItemMapper;
import com.campus.trade.mapper.TradeMapper;
import com.campus.trade.pojo.BusinessException;
import com.campus.trade.pojo.Item;
import com.campus.trade.pojo.Trade;
import com.campus.trade.utils.UserContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class TradeService {
    private final TradeMapper tradeMapper;
    private final ItemMapper itemMapper;
    private final TradeOutboxService outbox;

    public TradeService(TradeMapper tradeMapper, ItemMapper itemMapper, TradeOutboxService outbox) {
        this.tradeMapper = tradeMapper;
        this.itemMapper = itemMapper;
        this.outbox = outbox;
    }

    @Transactional
    public Trade create(Trade trade) {
        Item item = itemMapper.selectById(trade.itemId);
        if (item == null || !"ON_SALE".equals(item.status)) {
            throw new BusinessException(400, "商品不可交易");
        }
        trade.buyerId = UserContext.get().id;
        if (trade.buyerId.equals(item.sellerId)) {
            throw new BusinessException(400, "不能购买自己的商品");
        }
        trade.sellerId = item.sellerId;
        trade.price = item.price;
        trade.status = "PENDING";
        if (itemMapper.transitionStatus(item.id, "ON_SALE", "TRADING") != 1) {
            throw new BusinessException(409, "商品已被其他买家预订或已下架");
        }
        tradeMapper.insert(trade);
        outbox.enqueue(trade.id);
        return trade;
    }

    @Transactional
    public void confirm(Long id) {
        Trade trade = tradeMapper.selectById(id);
        if (trade == null || !trade.sellerId.equals(UserContext.get().id)) {
            throw new BusinessException(404, "交易不存在或无权确认");
        }
        if (tradeMapper.transitionPending(id, "COMPLETED") != 1) {
            throw new BusinessException(409, "交易状态已变化，请刷新后重试");
        }
        if (itemMapper.transitionStatus(trade.itemId, "TRADING", "SOLD") != 1) {
            throw new BusinessException(409, "商品状态异常，无法完成交易");
        }
    }

    @Transactional
    public void cancel(Long id) {
        Trade trade = tradeMapper.selectById(id);
        Long userId = UserContext.get().id;
        if (trade == null || (!trade.buyerId.equals(userId) && !trade.sellerId.equals(userId))) {
            throw new BusinessException(404, "交易不存在或无权取消");
        }
        if (tradeMapper.transitionPending(id, "CANCELLED") != 1) {
            throw new BusinessException(409, "交易状态已变化，请刷新后重试");
        }
        if (itemMapper.transitionStatus(trade.itemId, "TRADING", "ON_SALE") != 1) {
            throw new BusinessException(409, "商品状态异常，无法取消交易");
        }
    }

    public List<Trade> mine() {
        return tradeMapper.listMine(UserContext.get().id);
    }
}
