package com.campus.trade;

import com.campus.trade.mapper.CategoryMapper;
import com.campus.trade.mapper.TradeMapper;
import com.campus.trade.pojo.Category;
import com.campus.trade.pojo.CurrentUser;
import com.campus.trade.service.AiItemService;
import com.campus.trade.utils.UserContext;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.net.InetSocketAddress;
import java.net.ProxySelector;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class AiItemServiceTest {
    @Test void localAiSettingsOverrideLegacyEnvironment() {
        try (var context = new org.springframework.context.annotation.AnnotationConfigApplicationContext()) {
            context.getEnvironment().getPropertySources().addFirst(
                    new org.springframework.core.env.SystemEnvironmentPropertySource("legacy-test-env", java.util.Map.of(
                            "OPENAI_BASE_URL", "https://old.invalid", "OPENAI_MODEL", "old-model",
                            "OPENAI_API_KEY", "old-key", "OPENAI_PROXY_HOST", "127.0.0.1", "OPENAI_PROXY_PORT", "7890")));
            context.getEnvironment().getPropertySources().addLast(
                    new org.springframework.core.env.MapPropertySource("local-ai", java.util.Map.of(
                            "app.ai.base-url", "https://api.deepseek.com", "app.ai.model", "deepseek-flash",
                            "app.ai.api-key", "local-key", "app.ai.proxy-host", "", "app.ai.proxy-port", "0")));
            context.registerBean(CategoryMapper.class, () -> mock(CategoryMapper.class));
            context.registerBean(TradeMapper.class, () -> mock(TradeMapper.class));
            context.register(AiItemService.class);
            context.refresh();
            var service = context.getBean(AiItemService.class);
            assertEquals("https://api.deepseek.com", org.springframework.test.util.ReflectionTestUtils.getField(service, "baseUrl"));
            assertEquals("deepseek-flash", org.springframework.test.util.ReflectionTestUtils.getField(service, "model"));
            assertEquals("local-key", org.springframework.test.util.ReflectionTestUtils.getField(service, "apiKey"));
            var client = (java.net.http.HttpClient) org.springframework.test.util.ReflectionTestUtils.getField(service, "httpClient");
            assertEquals(List.of(java.net.Proxy.NO_PROXY), client.proxy().orElseThrow().select(java.net.URI.create("https://api.deepseek.com")));
        }
    }

    @Test void unsetProxyBypassesDefaultProxy() throws Exception {
        checkRequest(false);
    }

    @Test void configuredProxyIsUsed() throws Exception {
        checkRequest(true);
    }

    private void checkRequest(boolean explicitProxy) throws Exception {
        HttpServer upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        HttpServer inheritedProxy = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        AtomicInteger upstreamCalls = new AtomicInteger();
        AtomicInteger inheritedCalls = new AtomicInteger();
        upstream.createContext("/", exchange -> {
            upstreamCalls.incrementAndGet();
            exchange.getRequestBody().readAllBytes();
            byte[] response = ("{\"output\":[{\"content\":[{\"type\":\"output_text\",\"text\":"
                    + "\"{\\\"title\\\":\\\"test\\\",\\\"categoryName\\\":\\\"books\\\",\\\"suggestedPrice\\\":10}\"}]}]}")
                    .getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, response.length);
            try (var out = exchange.getResponseBody()) { out.write(response); }
        });
        inheritedProxy.createContext("/", exchange -> {
            inheritedCalls.incrementAndGet();
            exchange.sendResponseHeaders(502, -1);
            exchange.close();
        });
        ProxySelector original = ProxySelector.getDefault();
        upstream.start();
        inheritedProxy.start();
        try {
            ProxySelector.setDefault(ProxySelector.of(inheritedProxy.getAddress()));
            CategoryMapper categories = mock(CategoryMapper.class);
            TradeMapper trades = mock(TradeMapper.class);
            Category category = new Category(); category.id = 1L; category.name = "books";
            when(categories.list()).thenReturn(List.of(category));
            when(trades.completedPricesByCategory(1L)).thenReturn(List.of());
            String baseUrl = explicitProxy ? "http://ai.invalid" : "http://127.0.0.1:" + upstream.getAddress().getPort();
            AiItemService service = new AiItemService(categories, trades, "test-key", "test-model", baseUrl,
                    explicitProxy ? "127.0.0.1" : "", explicitProxy ? upstream.getAddress().getPort() : 0);
            UserContext.set(new CurrentUser(2L, "test-student", "STUDENT"));
            var result = service.analyze(new MockMultipartFile("image", "test.png", "image/png", new byte[]{1}), "test");
            assertEquals("test", result.title);
            assertEquals(1, upstreamCalls.get());
            assertEquals(0, inheritedCalls.get());
        } finally {
            UserContext.remove();
            ProxySelector.setDefault(original);
            upstream.stop(0);
            inheritedProxy.stop(0);
        }
    }
}
