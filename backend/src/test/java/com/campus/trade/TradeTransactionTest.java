package com.campus.trade;

import com.campus.trade.mapper.ItemMapper;
import com.campus.trade.mapper.TradeMapper;
import com.campus.trade.pojo.CurrentUser;
import com.campus.trade.pojo.Trade;
import com.campus.trade.service.TradeOutboxService;
import com.campus.trade.service.TradeService;
import com.campus.trade.utils.UserContext;
import org.apache.ibatis.session.SqlSessionFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionFactoryBean;
import org.mybatis.spring.annotation.MapperScan;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

@SpringJUnitConfig(TradeTransactionTest.Config.class)
class TradeTransactionTest {
    @Configuration
    @EnableTransactionManagement
    @MapperScan("com.campus.trade.mapper")
    static class Config {
        @Bean DataSource dataSource() { return new DriverManagerDataSource("jdbc:h2:mem:trade_tx;MODE=MySQL;NON_KEYWORDS=USER;DB_CLOSE_DELAY=-1", "sa", ""); }
        @Bean JdbcTemplate jdbc(DataSource ds) { return new JdbcTemplate(ds); }
        @Bean PlatformTransactionManager transactionManager(DataSource ds) { return new DataSourceTransactionManager(ds); }
        @Bean SqlSessionFactory sqlSessionFactory(DataSource ds) throws Exception {
            SqlSessionFactoryBean factory = new SqlSessionFactoryBean(); factory.setDataSource(ds);
            org.apache.ibatis.session.Configuration configuration = new org.apache.ibatis.session.Configuration();
            configuration.setMapUnderscoreToCamelCase(true); factory.setConfiguration(configuration);
            return factory.getObject();
        }
        @Bean TradeOutboxService outbox(JdbcTemplate jdbc, PlatformTransactionManager manager) { return new TradeOutboxService(jdbc, mock(RabbitTemplate.class), manager); }
        @Bean TradeService tradeService(TradeMapper trades, ItemMapper items, TradeOutboxService outbox) { return new TradeService(trades, items, outbox); }
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired TradeService service;

    @BeforeEach void prepare() {
        jdbc.execute("DROP ALL OBJECTS");
        jdbc.execute("CREATE TABLE user(id BIGINT PRIMARY KEY,nickname VARCHAR(50),username VARCHAR(50))");
        jdbc.execute("CREATE TABLE category(id BIGINT PRIMARY KEY,name VARCHAR(50))");
        jdbc.execute("CREATE TABLE item(id BIGINT PRIMARY KEY,seller_id BIGINT,category_id BIGINT,title VARCHAR(100),price DECIMAL(10,2),status VARCHAR(20))");
        jdbc.execute("CREATE TABLE trade_order(id BIGINT AUTO_INCREMENT PRIMARY KEY,item_id BIGINT,buyer_id BIGINT,seller_id BIGINT,price DECIMAL(10,2),status VARCHAR(20))");
        jdbc.execute("CREATE TABLE trade_notification_outbox(trade_id BIGINT PRIMARY KEY,attempts INT DEFAULT 0,next_retry_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
        jdbc.update("INSERT INTO item VALUES(1,10,1,'书',20,'ON_SALE')");
    }

    @Test void competingBuyersProduceOneTradeAndOneOutbox() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            Future<Boolean> first = pool.submit(() -> buy(2L,start));
            Future<Boolean> second = pool.submit(() -> buy(3L,start));
            start.countDown();
            int successes = (first.get(10,TimeUnit.SECONDS) ? 1 : 0) + (second.get(10,TimeUnit.SECONDS) ? 1 : 0);
            assertEquals(1,successes);
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM trade_order",Integer.class));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM trade_notification_outbox",Integer.class));
            assertEquals("TRADING",jdbc.queryForObject("SELECT status FROM item",String.class));
        } finally { pool.shutdownNow(); }
    }

    @Test void notificationInsertFailureRollsBackReservationAndTrade() {
        jdbc.update("INSERT INTO trade_notification_outbox(trade_id) VALUES(1)");
        UserContext.set(new CurrentUser(2L,"buyer","STUDENT"));
        try {
            Trade trade = new Trade(); trade.itemId=1L;
            assertThrows(RuntimeException.class, () -> service.create(trade));
            assertEquals("ON_SALE",jdbc.queryForObject("SELECT status FROM item",String.class));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM trade_order",Integer.class));
        } finally { UserContext.remove(); }
    }

    @Test void completedTradeCannotBeCancelledAndRelisted() {
        UserContext.set(new CurrentUser(2L,"buyer","STUDENT"));
        try {
            Trade trade = new Trade(); trade.itemId=1L; service.create(trade);
            UserContext.set(new CurrentUser(10L,"seller","STUDENT"));
            service.confirm(trade.id);
            assertThrows(com.campus.trade.pojo.BusinessException.class, () -> service.cancel(trade.id));
            assertEquals("COMPLETED",jdbc.queryForObject("SELECT status FROM trade_order",String.class));
            assertEquals("SOLD",jdbc.queryForObject("SELECT status FROM item",String.class));
        } finally { UserContext.remove(); }
    }

    private boolean buy(Long buyer, CountDownLatch start) throws InterruptedException {
        start.await(); UserContext.set(new CurrentUser(buyer,"buyer","STUDENT"));
        try { Trade trade=new Trade(); trade.itemId=1L; service.create(trade); return true; }
        catch (com.campus.trade.pojo.BusinessException e) { return false; }
        finally { UserContext.remove(); }
    }
}
