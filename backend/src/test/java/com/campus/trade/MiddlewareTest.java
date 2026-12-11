package com.campus.trade;

import com.campus.trade.mapper.CategoryMapper;
import com.campus.trade.pojo.Category;
import com.campus.trade.service.CategoryCacheService;
import com.campus.trade.service.TradeNotificationService;
import com.campus.trade.service.TradeOutboxService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.MessagePostProcessor;
import org.springframework.amqp.core.ReturnedMessage;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class MiddlewareTest {
    JdbcTemplate jdbc;
    TransactionTemplate tx;
    TradeOutboxService outbox;
    TradeNotificationService consumer;
    RabbitTemplate rabbit;

    @BeforeEach
    void setup() {
        DriverManagerDataSource ds = new DriverManagerDataSource("jdbc:h2:mem:middleware;MODE=MySQL;DB_CLOSE_DELAY=-1", "sa", "");
        jdbc = new JdbcTemplate(ds);
        jdbc.execute("DROP ALL OBJECTS");
        jdbc.execute("CREATE TABLE trade_order(id BIGINT PRIMARY KEY,item_id BIGINT,buyer_id BIGINT,seller_id BIGINT)");
        jdbc.execute("CREATE TABLE message(id BIGINT AUTO_INCREMENT PRIMARY KEY,item_id BIGINT,sender_id BIGINT,receiver_id BIGINT,content VARCHAR(500),read_status INT)");
        jdbc.execute("CREATE TABLE trade_notification_outbox(trade_id BIGINT PRIMARY KEY,attempts INT DEFAULT 0,next_retry_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
        jdbc.execute("CREATE TABLE trade_notification_receipt(event_key VARCHAR(100) PRIMARY KEY)");
        DataSourceTransactionManager manager = new DataSourceTransactionManager(ds);
        tx = new TransactionTemplate(manager);
        rabbit = mock(RabbitTemplate.class);
        outbox = new TradeOutboxService(jdbc, rabbit, manager);
        consumer = new TradeNotificationService(jdbc);
    }

    @Test void rollbackRemovesBusinessDataAndOutbox() {
        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(s -> {
            jdbc.update("INSERT INTO trade_order VALUES(1,2,3,4)");
            outbox.enqueue(1L);
            throw new IllegalStateException("rollback");
        }));
        assertEquals(0, count("trade_order"));
        assertEquals(0, count("trade_notification_outbox"));
        verifyNoInteractions(rabbit);
    }

    @Test void enqueueRequiresTransaction() {
        assertThrows(IllegalStateException.class, () -> outbox.enqueue(1L));
    }

    @Test void failedSendSurvivesAndRecoversOnConfirmedRetry() {
        tx.executeWithoutResult(s -> outbox.enqueue(1L));
        doThrow(new IllegalStateException("offline")).when(rabbit).convertAndSend(anyString(), anyString(), any(Long.class), any(MessagePostProcessor.class), any(CorrelationData.class));
        outbox.publishPending();
        assertEquals(1, count("trade_notification_outbox"));
        assertEquals(1, jdbc.queryForObject("SELECT attempts FROM trade_notification_outbox", Integer.class));
        reset(rabbit);
        mockConfirmation(true, false);
        jdbc.update("UPDATE trade_notification_outbox SET next_retry_at='2000-01-01 00:00:00'");
        outbox.publishPending();
        assertEquals(0, count("trade_notification_outbox"));
    }

    @Test void returnedMessageIsNotTreatedAsSuccessEvenWithAck() {
        tx.executeWithoutResult(s -> outbox.enqueue(1L));
        mockConfirmation(true, true);
        outbox.publishPending();
        assertEquals(1, count("trade_notification_outbox"));
    }

    @Test void negativeConfirmationRetainsTask() {
        tx.executeWithoutResult(s -> outbox.enqueue(1L));
        mockConfirmation(false, false);
        outbox.publishPending();
        assertEquals(1, count("trade_notification_outbox"));
    }

    @Test void duplicateDeliveryCreatesOneMessage() {
        jdbc.update("INSERT INTO trade_order VALUES(1,2,3,4)");
        tx.executeWithoutResult(s -> consumer.receive(1L));
        tx.executeWithoutResult(s -> consumer.receive(1L));
        assertEquals(1, count("message"));
        assertEquals(1, count("trade_notification_receipt"));
        assertEquals(4L, jdbc.queryForObject("SELECT receiver_id FROM message", Long.class));
    }

    @Test void consumerRollbackCanBeRetried() {
        jdbc.update("INSERT INTO trade_order VALUES(1,2,3,4)");
        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(s -> {
            consumer.receive(1L);
            throw new IllegalStateException("commit failure");
        }));
        assertEquals(0, count("message"));
        assertEquals(0, count("trade_notification_receipt"));
        tx.executeWithoutResult(s -> consumer.receive(1L));
        assertEquals(1, count("message"));
    }

    @Test void cacheHitSkipsDatabase() {
        CategoryMapper mapper = mock(CategoryMapper.class);
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> values = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenReturn("[{\"id\":1,\"name\":\"书籍\",\"sort\":1}]");
        assertEquals("书籍", new CategoryCacheService(mapper, redis, new ObjectMapper()).list().get(0).name);
        verifyNoInteractions(mapper);
    }

    @Test void cacheFailureFallsBackToDatabase() {
        CategoryMapper mapper = mock(CategoryMapper.class);
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        when(redis.opsForValue()).thenThrow(new IllegalStateException("offline"));
        List<Category> categories = List.of(new Category());
        when(mapper.list()).thenReturn(categories);
        assertSame(categories, new CategoryCacheService(mapper, redis, new ObjectMapper()).list());
    }

    @Test void corruptCacheFallsBackAndRefreshesWithTtl() {
        CategoryMapper mapper = mock(CategoryMapper.class);
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        ValueOperations<String, String> values = mock(ValueOperations.class);
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(anyString())).thenReturn("invalid-json");
        when(mapper.list()).thenReturn(List.of());
        assertTrue(new CategoryCacheService(mapper, redis, new ObjectMapper()).list().isEmpty());
        verify(values).set(anyString(), eq("[]"), argThat((Duration ttl) -> ttl.getSeconds() >= 300 && ttl.getSeconds() < 360));
    }

    private int count(String table) { return jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class); }

    private void mockConfirmation(boolean ack, boolean returned) {
        doAnswer(invocation -> {
            CorrelationData correlation = invocation.getArgument(4);
            if (returned) correlation.setReturned(new ReturnedMessage(new Message(new byte[0], new MessageProperties()), 312, "NO_ROUTE", "campus.trade", "trade.created"));
            correlation.getFuture().set(new CorrelationData.Confirm(ack, null));
            return null;
        }).when(rabbit).convertAndSend(anyString(), anyString(), any(Long.class), any(MessagePostProcessor.class), any(CorrelationData.class));
    }
}
