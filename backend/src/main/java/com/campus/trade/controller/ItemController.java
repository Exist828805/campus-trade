package com.campus.trade.controller;

import com.campus.trade.pojo.*;
import com.campus.trade.service.ItemService;
import org.springframework.web.bind.annotation.*;

import javax.validation.Valid;
import java.util.List;

@RestController
@RequestMapping("/api/items")
public class ItemController {
    private final ItemService itemService;

    public ItemController(ItemService itemService) {
        this.itemService = itemService;
    }

    @GetMapping("/categories")
    public ApiResult<List<Category>> categories() {
        return ApiResult.success(itemService.categories());
    }

    @PostMapping
    public ApiResult<Item> publish(@Valid @RequestBody Item item) {
        return ApiResult.success(itemService.publish(item));
    }

    @PutMapping("/{id}")
    public ApiResult<Void> update(@PathVariable Long id, @RequestBody Item item) {
        item.id = id;
        itemService.update(item);
        return ApiResult.success(null);
    }

    @PutMapping("/{id}/off-shelf")
    public ApiResult<Void> offShelf(@PathVariable Long id) {
        itemService.offShelf(id);
        return ApiResult.success(null);
    }

    @GetMapping
    public ApiResult<PageResult<Item>> page(String keyword, Long categoryId, String status,
                                           @RequestParam(defaultValue = "1") int pageNum,
                                           @RequestParam(defaultValue = "10") int pageSize) {
        return ApiResult.success(itemService.page(keyword, categoryId, status, pageNum, pageSize));
    }

    @GetMapping("/{id}")
    public ApiResult<Item> detail(@PathVariable Long id) {
        return ApiResult.success(itemService.detail(id));
    }

    @GetMapping("/mine")
    public ApiResult<List<Item>> mine() {
        return ApiResult.success(itemService.myItems());
    }
}
