package com.campus.trade.config;

import org.springframework.amqp.core.*;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
public class TradeMessageConfig {
    public static final String EXCHANGE = "campus.trade";
    public static final String QUEUE = "campus.trade.notification";
    public static final String ROUTE = "trade.created";
    public static final String FAILED = "campus.trade.notification.failed";

    @Bean
    public Declarables tradeMessageTopology() {
        DirectExchange exchange = new DirectExchange(EXCHANGE, true, false);
        Queue queue = QueueBuilder.durable(QUEUE)
                .deadLetterExchange(EXCHANGE).deadLetterRoutingKey(FAILED).build();
        Queue failed = QueueBuilder.durable(FAILED).build();
        return new Declarables(exchange, queue, failed,
                BindingBuilder.bind(queue).to(exchange).with(ROUTE),
                BindingBuilder.bind(failed).to(exchange).with(FAILED));
    }
}
