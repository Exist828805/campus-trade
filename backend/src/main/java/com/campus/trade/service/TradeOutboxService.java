package com.campus.trade.service;

import com.campus.trade.config.TradeMessageConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/** 小规模校园场景的本地消息表：与交易同事务落盘，后台确认发送后删除。 */
@Service
public class TradeOutboxService {
    private static final Logger LOG = LoggerFactory.getLogger(TradeOutboxService.class);
    private final JdbcTemplate jdbc;
    private final RabbitTemplate rabbit;
    private final TransactionTemplate transaction;

    public TradeOutboxService(JdbcTemplate jdbc, RabbitTemplate rabbit, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.rabbit = rabbit;
        this.transaction = new TransactionTemplate(manager);
        this.transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public void enqueue(Long tradeId) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("通知任务必须与交易创建处于同一事务");
        }
        jdbc.update("INSERT INTO trade_notification_outbox(trade_id) VALUES (?)", tradeId);
    }

    @Scheduled(fixedDelayString = "${app.notification.poll-delay-ms:5000}")
    public void publishPending() {
        try {
            List<Long> ids = jdbc.queryForList("SELECT trade_id FROM trade_notification_outbox "
                    + "WHERE next_retry_at <= CURRENT_TIMESTAMP ORDER BY trade_id LIMIT 20", Long.class);
            for (Long id : ids) publishOne(id);
        } catch (Exception e) {
            LOG.error("交易通知补偿扫描失败，将在下轮重试", e);
        }
    }

    private void publishOne(Long id) {
        try {
            transaction.executeWithoutResult(status -> {
                List<Long> rows = jdbc.queryForList("SELECT trade_id FROM trade_notification_outbox "
                        + "WHERE trade_id=? AND next_retry_at <= CURRENT_TIMESTAMP FOR UPDATE", Long.class, id);
                if (rows.isEmpty()) return;
                try {
                    CorrelationData correlation = new CorrelationData(UUID.randomUUID().toString());
                    rabbit.convertAndSend(TradeMessageConfig.EXCHANGE, TradeMessageConfig.ROUTE, id, message -> {
                        message.getMessageProperties().setDeliveryMode(MessageDeliveryMode.PERSISTENT);
                        message.getMessageProperties().setMessageId("trade-created:" + id);
                        return message;
                    }, correlation);
                    CorrelationData.Confirm confirm = correlation.getFuture().get(5, TimeUnit.SECONDS);
                    if (!confirm.isAck() || correlation.getReturned() != null) {
                        throw new IllegalStateException("消息未确认或无法路由");
                    }
                    jdbc.update("DELETE FROM trade_notification_outbox WHERE trade_id=?", id);
                } catch (Exception e) {
                    if (e instanceof InterruptedException) Thread.currentThread().interrupt();
                    jdbc.update("UPDATE trade_notification_outbox SET attempts=attempts+1,next_retry_at=? WHERE trade_id=?",
                            new Timestamp(System.currentTimeMillis() + 30000), id);
                    LOG.warn("交易提醒发送失败，保留补偿任务 tradeId:{} cause:{}", id, e.getClass().getSimpleName());
                }
            });
        } catch (Exception e) {
            LOG.error("交易通知事务失败，任务保留 tradeId:{}", id, e);
        }
    }
}
