package com.campus.trade;

import com.alibaba.fastjson.JSON;
import com.campus.trade.config.GlobalExceptionHandler;
import com.campus.trade.controller.AiController;
import com.campus.trade.mapper.CategoryMapper;
import com.campus.trade.mapper.TradeMapper;
import com.campus.trade.pojo.*;
import com.campus.trade.service.AiItemService;
import com.campus.trade.utils.UserContext;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

class AiItemAcceptanceTest {
    CategoryMapper categories = mock(CategoryMapper.class);
    TradeMapper trades = mock(TradeMapper.class);
    MockMultipartFile image = new MockMultipartFile("image", "test.png", "image/png", new byte[]{1});

    @BeforeEach void login() {
        UserContext.set(new CurrentUser(2L, "test-student", "STUDENT"));
        Category c = new Category(); c.id = 1L; c.name = "books";
        when(categories.list()).thenReturn(List.of(c));
        when(trades.completedPricesByCategory(1L)).thenReturn(List.of());
    }
    @AfterEach void clear() { UserContext.remove(); }

    AiItemService service(String base, String key) {
        return new AiItemService(categories, trades, key, "test-model", base, "", 0);
    }
    void failure(AiItemService service, org.springframework.web.multipart.MultipartFile file, int code, String message) {
        BusinessException error = assertThrows(BusinessException.class, () -> service.analyze(file, null));
        assertEquals(code, error.code);
        assertTrue(error.getMessage().contains(message), error.getMessage());
    }

    @Test void missingEmptyUnsupportedAndOversizedImagesAreRejectedBeforeModelCall() {
        var service = service("http://unused.invalid", "test-key");
        failure(service, null, 400, "请先选择");
        failure(service, new MockMultipartFile("image", new byte[0]), 400, "请先选择");
        failure(service, new MockMultipartFile("image", "test.txt", "text/plain", new byte[]{1}), 400, "仅支持");
        failure(service, new MockMultipartFile("image", "large.png", "image/png", new byte[8 * 1024 * 1024 + 1]), 400, "8MB");
        verifyNoInteractions(categories, trades);
    }

    @Test void permissionsAndMissingConfigurationAreRejected() {
        var service = service("http://unused.invalid", "test-key");
        UserContext.remove();
        failure(service, image, 401, "请先登录");
        UserContext.set(new CurrentUser(1L, "admin", "ADMIN"));
        failure(service, image, 403, "仅学生");
        UserContext.set(new CurrentUser(2L, "test-student", "STUDENT"));
        failure(service("http://unused.invalid", ""), image, 503, "尚未配置");
        verifyNoInteractions(categories, trades);
    }

    @Test void missingMultipartImageHasUsefulClientError() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new AiController(service("http://unused.invalid", "test-key")))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        mvc.perform(multipart("/api/ai/item-analysis"))
                .andExpect(jsonPath("$.code").value(400))
                .andExpect(jsonPath("$.message").value("请先选择一张商品图片"));
    }

    @ParameterizedTest
    @CsvSource({"401,auth,AI 服务调用失败", "200,invalid,解析失败", "200,empty,未返回可用", "0,disconnect,无法连接"})
    void upstreamFailuresBecomeBusinessErrors(int status, String kind, String message) throws Exception {
        String body = kind.equals("auth") ? "{\"error\":{\"message\":\"Invalid test API key\"}}"
                : kind.equals("invalid") ? "not JSON" : "{\"output\":[]}";
        withUpstream(status, body, base -> failure(service(base, "test-key"), image, 502, message));
        verifyNoInteractions(trades);
    }

    @ParameterizedTest
    @CsvSource({"none,100.00,85.00,115.00,0", "20;40,86.00,73.10,98.90,2", "10;20;1000,72.00,61.20,82.80,3"})
    void pricesUseSortedHistoryMedianAndConfiguredWeights(String values, String expected, String min, String max, int count) throws Exception {
        List<BigDecimal> history = values.equals("none") ? List.of()
                : Stream.of(values.split(";")).map(BigDecimal::new).collect(Collectors.toList());
        when(trades.completedPricesByCategory(1L)).thenReturn(history);
        String result = "{\"title\":\"test book\",\"categoryName\":\"books\",\"suggestedPrice\":100,\"confidence\":0.8}";
        String body = "{\"output\":[{\"content\":[{\"type\":\"output_text\",\"text\":" + JSON.toJSONString(result) + "}]}]}";
        withUpstream(200, body, base -> {
            AiItemAnalysis analysis = service(base, "test-key").analyze(image, "test hint");
            assertEquals(new BigDecimal(expected), analysis.suggestedPrice);
            assertEquals(new BigDecimal(min), analysis.priceMin);
            assertEquals(new BigDecimal(max), analysis.priceMax);
            assertEquals(count, analysis.referenceCount);
        });
    }

    interface UpstreamCheck { void run(String base) throws Exception; }
    void withUpstream(int status, String body, UpstreamCheck check) throws Exception {
        HttpServer upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/responses", exchange -> {
            exchange.getRequestBody().readAllBytes();
            if (status == 0) { exchange.close(); return; }
            byte[] response = body.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, response.length);
            try (var out = exchange.getResponseBody()) { out.write(response); }
        });
        upstream.start();
        try { check.run("http://127.0.0.1:" + upstream.getAddress().getPort()); }
        finally { upstream.stop(0); }
    }
}
