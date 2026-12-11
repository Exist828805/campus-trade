package com.campus.trade.service;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONArray;
import com.alibaba.fastjson.JSONObject;
import com.campus.trade.mapper.CategoryMapper;
import com.campus.trade.mapper.TradeMapper;
import com.campus.trade.pojo.AiItemAnalysis;
import com.campus.trade.pojo.BusinessException;
import com.campus.trade.pojo.Category;
import com.campus.trade.utils.UserContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.InetSocketAddress;
import java.net.ProxySelector;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class AiItemService {
    private static final Logger log = LoggerFactory.getLogger(AiItemService.class);
    private final CategoryMapper categoryMapper;
    private final TradeMapper tradeMapper;
    private final HttpClient httpClient;
    private final String apiKey;
    private final String model;
    private final String baseUrl;

    public AiItemService(CategoryMapper categoryMapper,
                         TradeMapper tradeMapper,
                         @Value("${app.ai.api-key:${openai.api-key:}}") String apiKey,
                         @Value("${app.ai.model:${openai.model:gpt-5.4-mini}}") String model,
                         @Value("${app.ai.base-url:${openai.base-url:https://api.openai.com/v1}}") String baseUrl,
                         @Value("${app.ai.proxy-host:${openai.proxy-host:}}") String proxyHost,
                         @Value("${app.ai.proxy-port:${openai.proxy-port:0}}") int proxyPort) {
        this.categoryMapper = categoryMapper;
        this.tradeMapper = tradeMapper;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = model;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        HttpClient.Builder clientBuilder = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .version(HttpClient.Version.HTTP_1_1);
        if (proxyHost != null && !proxyHost.trim().isEmpty() && proxyPort > 0) {
            clientBuilder.proxy(ProxySelector.of(new InetSocketAddress(proxyHost.trim(), proxyPort)));
        } else {
            // An unset proxy must mean direct access, rather than inheriting a JVM/system proxy.
            clientBuilder.proxy(ProxySelector.of(null));
        }
        this.httpClient = clientBuilder.build();
        log.info("AI client initialized: baseUrl={}, model={}, proxy={}", this.baseUrl, this.model,
                proxyHost != null && !proxyHost.trim().isEmpty() && proxyPort > 0
                        ? proxyHost.trim() + ":" + proxyPort : "DIRECT");
    }

    public AiItemAnalysis analyze(MultipartFile image, String hint) {
        if (!"STUDENT".equals(UserContext.get().role)) {
            throw new BusinessException(403, "仅学生用户可以使用 AI 发布助手");
        }
        validateImage(image);
        if (apiKey.isEmpty()) {
            throw new BusinessException(503, "AI 服务尚未配置，请先设置 app.ai.api-key 或 OPENAI_API_KEY");
        }

        List<Category> categories = categoryMapper.list();
        if (categories == null || categories.isEmpty()) {
            throw new BusinessException(500, "系统尚未配置商品分类");
        }
        JSONObject modelResult = callOpenAi(image, hint, categories);
        return buildResult(modelResult, categories);
    }

    private void validateImage(MultipartFile image) {
        if (image == null || image.isEmpty()) {
            throw new BusinessException(400, "请先选择一张商品图片");
        }
        if (image.getSize() > 8L * 1024 * 1024) {
            throw new BusinessException(400, "用于 AI 识别的图片不能超过 8MB");
        }
        String contentType = image.getContentType();
        if (contentType == null || !(contentType.equals("image/jpeg") || contentType.equals("image/png") || contentType.equals("image/webp"))) {
            throw new BusinessException(400, "AI 识别仅支持 JPG、PNG 或 WebP 图片");
        }
    }

    private JSONObject callOpenAi(MultipartFile image, String hint, List<Category> categories) {
        try {
            String categoryNames = categories.stream().map(category -> category.name).collect(Collectors.joining("、"));
            String dataUrl = "data:" + image.getContentType() + ";base64," + Base64.getEncoder().encodeToString(image.getBytes());

            JSONObject requestBody = new JSONObject(true);
            requestBody.put("model", model);
            requestBody.put("instructions", "你是校园二手交易平台的商品发布助手。根据图片生成真实、克制的中文商品信息，不得虚构图片中无法确认的品牌、型号、功能或成色。价格使用人民币，按校园二手交易场景估算。只返回符合给定 JSON Schema 的结果。");

            JSONArray content = new JSONArray();
            JSONObject textInput = new JSONObject(true);
            textInput.put("type", "input_text");
            textInput.put("text", "可选分类：" + categoryNames + "。用户补充信息：" + normalizeHint(hint) + "。请选择且只能选择一个给定分类，并分析商品标题、成色、描述和建议价格。");
            content.add(textInput);
            JSONObject imageInput = new JSONObject(true);
            imageInput.put("type", "input_image");
            imageInput.put("image_url", dataUrl);
            imageInput.put("detail", "low");
            content.add(imageInput);

            JSONObject userMessage = new JSONObject(true);
            userMessage.put("role", "user");
            userMessage.put("content", content);
            JSONArray input = new JSONArray();
            input.add(userMessage);
            requestBody.put("input", input);
            requestBody.put("text", structuredOutput(categories));

            HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + "/responses"))
                    .timeout(Duration.ofSeconds(60))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(requestBody.toJSONString()))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            JSONObject responseJson = JSON.parseObject(response.body());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                String message = responseJson.getJSONObject("error") == null
                        ? "上游服务返回 " + response.statusCode()
                        : responseJson.getJSONObject("error").getString("message");
                throw new BusinessException(502, "AI 服务调用失败：" + safeMessage(message));
            }
            return JSON.parseObject(extractOutputText(responseJson));
        } catch (BusinessException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new BusinessException(502, "AI 分析已中断，请重试");
        } catch (IOException e) {
            throw new BusinessException(502, "无法连接 AI 服务：" + safeMessage(e.getMessage()));
        } catch (RuntimeException e) {
            throw new BusinessException(502, "AI 返回结果解析失败：" + safeMessage(e.getMessage()));
        }
    }

    private JSONObject structuredOutput(List<Category> categories) {
        JSONArray categoryEnum = new JSONArray();
        categories.forEach(category -> categoryEnum.add(category.name));

        JSONObject properties = new JSONObject(true);
        properties.put("title", schemaString(null));
        properties.put("categoryName", schemaString(categoryEnum));
        JSONArray conditionEnum = new JSONArray();
        conditionEnum.add("全新");
        conditionEnum.add("九成新");
        conditionEnum.add("八成新");
        conditionEnum.add("七成新及以下");
        conditionEnum.add("无法判断");
        properties.put("condition", schemaString(conditionEnum));
        properties.put("description", schemaString(null));
        properties.put("suggestedPrice", schemaNumber(0, 100000));
        properties.put("confidence", schemaNumber(0, 1));

        JSONObject schema = new JSONObject(true);
        schema.put("type", "object");
        schema.put("properties", properties);
        JSONArray required = new JSONArray();
        required.add("title");
        required.add("categoryName");
        required.add("condition");
        required.add("description");
        required.add("suggestedPrice");
        required.add("confidence");
        schema.put("required", required);
        schema.put("additionalProperties", false);

        JSONObject format = new JSONObject(true);
        format.put("type", "json_schema");
        format.put("name", "campus_secondhand_item");
        format.put("strict", true);
        format.put("schema", schema);
        JSONObject text = new JSONObject(true);
        text.put("format", format);
        return text;
    }

    private JSONObject schemaString(JSONArray values) {
        JSONObject schema = new JSONObject(true);
        schema.put("type", "string");
        if (values != null) schema.put("enum", values);
        return schema;
    }

    private JSONObject schemaNumber(Number minimum, Number maximum) {
        JSONObject schema = new JSONObject(true);
        schema.put("type", "number");
        schema.put("minimum", minimum);
        schema.put("maximum", maximum);
        return schema;
    }

    private String extractOutputText(JSONObject response) {
        JSONArray output = response.getJSONArray("output");
        if (output != null) {
            for (int i = 0; i < output.size(); i++) {
                JSONArray content = output.getJSONObject(i).getJSONArray("content");
                if (content == null) continue;
                for (int j = 0; j < content.size(); j++) {
                    JSONObject part = content.getJSONObject(j);
                    if ("output_text".equals(part.getString("type")) && part.getString("text") != null) {
                        return part.getString("text");
                    }
                }
            }
        }
        throw new BusinessException(502, "AI 未返回可用的商品分析结果");
    }

    private AiItemAnalysis buildResult(JSONObject result, List<Category> categories) {
        Category category = categories.stream()
                .filter(item -> item.name.equals(result.getString("categoryName")))
                .findFirst()
                .orElse(categories.get(categories.size() - 1));
        BigDecimal aiPrice = result.getBigDecimal("suggestedPrice");
        if (aiPrice == null || aiPrice.signum() < 0) aiPrice = BigDecimal.ZERO;
        List<BigDecimal> history = tradeMapper.completedPricesByCategory(category.id);
        BigDecimal suggested = blendPrice(aiPrice, history);

        AiItemAnalysis analysis = new AiItemAnalysis();
        analysis.title = limit(result.getString("title"), 100);
        analysis.categoryId = category.id;
        analysis.categoryName = category.name;
        analysis.condition = result.getString("condition");
        analysis.description = limit(result.getString("description"), 500);
        analysis.suggestedPrice = suggested;
        analysis.priceMin = suggested.multiply(new BigDecimal("0.85")).setScale(2, RoundingMode.HALF_UP);
        analysis.priceMax = suggested.multiply(new BigDecimal("1.15")).setScale(2, RoundingMode.HALF_UP);
        analysis.referenceCount = history.size();
        analysis.priceBasis = history.isEmpty() ? "AI 图片识别估价" : "AI 识别并参考 " + history.size() + " 条同分类已完成交易";
        analysis.confidence = result.getBigDecimal("confidence");
        return analysis;
    }

    private BigDecimal blendPrice(BigDecimal aiPrice, List<BigDecimal> history) {
        if (history.isEmpty()) return aiPrice.setScale(2, RoundingMode.HALF_UP);
        BigDecimal median;
        int middle = history.size() / 2;
        if (history.size() % 2 == 0) {
            median = history.get(middle - 1).add(history.get(middle)).divide(new BigDecimal("2"), 2, RoundingMode.HALF_UP);
        } else {
            median = history.get(middle);
        }
        BigDecimal historyWeight = history.size() >= 3 ? new BigDecimal("0.35") : new BigDecimal("0.20");
        return aiPrice.multiply(BigDecimal.ONE.subtract(historyWeight))
                .add(median.multiply(historyWeight))
                .setScale(2, RoundingMode.HALF_UP);
    }

    private String normalizeHint(String hint) {
        if (hint == null || hint.trim().isEmpty()) return "无";
        return limit(hint.trim(), 300);
    }

    private String limit(String value, int maxLength) {
        if (value == null) return "";
        String trimmed = value.trim();
        return trimmed.length() <= maxLength ? trimmed : trimmed.substring(0, maxLength);
    }

    private String safeMessage(String message) {
        if (message == null || message.trim().isEmpty()) return "未知错误";
        return limit(message, 160);
    }
}
