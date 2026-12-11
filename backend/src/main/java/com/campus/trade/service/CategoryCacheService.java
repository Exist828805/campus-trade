package com.campus.trade.service;

import com.campus.trade.mapper.CategoryMapper;
import com.campus.trade.pojo.Category;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

/** 分类是低频修改的公共字典；数据库为准，缓存故障不阻断浏览。 */
@Service
public class CategoryCacheService {
    static final String KEY = "campus:categories:v1";
    private static final Logger LOG = LoggerFactory.getLogger(CategoryCacheService.class);
    private final CategoryMapper mapper;
    private final StringRedisTemplate redis;
    private final ObjectMapper json;

    public CategoryCacheService(CategoryMapper mapper, StringRedisTemplate redis, ObjectMapper json) {
        this.mapper = mapper;
        this.redis = redis;
        this.json = json;
    }

    public List<Category> list() {
        try {
            String cached = redis.opsForValue().get(KEY);
            if (cached != null) {
                List<Category> result = json.readValue(cached, new TypeReference<List<Category>>() {});
                if (result != null) return result;
            }
        } catch (Exception e) {
            LOG.warn("分类缓存读取失败，回源数据库: {}", e.getClass().getSimpleName());
        }
        List<Category> result = mapper.list();
        try {
            // 空列表也缓存；TTL 抖动避免多环境同时失效。直接修改分类后最多等待约 6 分钟。
            redis.opsForValue().set(KEY, json.writeValueAsString(result),
                    Duration.ofSeconds(300 + ThreadLocalRandom.current().nextInt(60)));
        } catch (Exception e) {
            LOG.warn("分类缓存写入失败: {}", e.getClass().getSimpleName());
        }
        return result;
    }
}
