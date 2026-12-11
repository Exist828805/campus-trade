package com.campus.trade;

import com.campus.trade.service.TradeOutboxService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.TestPropertySource;

@SpringBootTest
@TestPropertySource(properties = {
    "spring.config.location=classpath:/application.yml",
    "spring.datasource.url=jdbc:h2:mem:campus_context;MODE=MySQL",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.rabbitmq.listener.simple.auto-startup=false"
})
class CampusTradeApplicationTests {
    @MockBean
    private TradeOutboxService tradeOutboxService;

    @Test
    void contextLoads() {
    }
}
