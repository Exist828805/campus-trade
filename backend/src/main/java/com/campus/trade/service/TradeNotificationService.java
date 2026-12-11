package com.campus.trade.service;

import com.campus.trade.config.TradeMessageConfig;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** 消息只携带交易 ID，收件人等业务字段由服务端查询，重复投递由唯一键去重。 */
@Service
public class TradeNotificationService {
    private final JdbcTemplate jdbc;

    public TradeNotificationService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @RabbitListener(queues = TradeMessageConfig.QUEUE)
    @Transactional
    public void receive(Long tradeId) {
        List<Long> trades = jdbc.queryForList("SELECT id FROM trade_order WHERE id=? FOR UPDATE", Long.class, tradeId);
        if (trades.isEmpty()) throw new IllegalArgumentException("交易不存在: " + tradeId);
        String eventKey = "trade-created:" + tradeId;
        if (jdbc.queryForObject("SELECT COUNT(*) FROM trade_notification_receipt WHERE event_key=?", Integer.class, eventKey) > 0) return;
        jdbc.update("INSERT INTO message(item_id,sender_id,receiver_id,content,read_status) "
                + "SELECT item_id,buyer_id,seller_id,?,0 FROM trade_order WHERE id=?",
                "【交易提醒】买家已发起交易，请在我的交易中查看。交易编号：" + tradeId, tradeId);
        jdbc.update("INSERT INTO trade_notification_receipt(event_key) VALUES (?)", eventKey);
    }
}
