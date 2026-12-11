package com.campus.trade.service;

import com.campus.trade.mapper.ItemMapper;
import com.campus.trade.pojo.*;
import com.campus.trade.utils.UserContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ItemService {
    private final ItemMapper itemMapper;
    private final CategoryCacheService categoryCache;

    public ItemService(ItemMapper itemMapper, CategoryCacheService categoryCache) {
        this.itemMapper = itemMapper;
        this.categoryCache = categoryCache;
    }

    public List<Category> categories() {
        return categoryCache.list();
    }

    @Transactional
    public Item publish(Item item) {
        item.sellerId = UserContext.get().id;
        item.status = "ON_SALE";
        itemMapper.insert(item);
        return item;
    }

    public void update(Item item) {
        item.sellerId = UserContext.get().id;
        if (itemMapper.update(item) == 0) {
            throw new BusinessException(404, "商品不存在或无权编辑");
        }
    }

    public void offShelf(Long id) {
        if (itemMapper.updateStatusBySeller(id, UserContext.get().id, "OFF_SHELF") == 0) {
            throw new BusinessException(404, "商品不存在或无权下架");
        }
    }

    public PageResult<Item> page(String keyword, Long categoryId, String status, int pageNum, int pageSize) {
        if (status == null || status.isBlank()) {
            status = "ON_SALE";
        }
        int offset = (pageNum - 1) * pageSize;//分页公式
        return new PageResult<>(itemMapper.count(keyword, categoryId, status), pageNum, pageSize,
                itemMapper.page(keyword, categoryId, status, offset, pageSize));
    }

    public Item detail(Long id) {
        itemMapper.addViewCount(id);
        Item item = itemMapper.selectById(id);
        if (item == null) {
            throw new BusinessException(404, "商品不存在");
        }
        return item;
    }

    public List<Item> myItems() {
        return itemMapper.listBySeller(UserContext.get().id);
    }

    public void adminTakeDown(Long id) {
        if (!"ADMIN".equals(UserContext.get().role)) {
            throw new BusinessException(403, "需要管理员权限");
        }
        itemMapper.updateStatus(id, "VIOLATION");
    }
}
