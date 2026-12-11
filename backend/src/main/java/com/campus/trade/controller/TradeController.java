package com.campus.trade.controller;

import com.campus.trade.pojo.ApiResult;
import com.campus.trade.pojo.Trade;
import com.campus.trade.service.TradeService;
import org.springframework.web.bind.annotation.*;

import javax.validation.Valid;
import java.util.List;

@RestController
@RequestMapping("/api/trades")
public class TradeController {
    private final TradeService tradeService;

    public TradeController(TradeService tradeService) {
        this.tradeService = tradeService;
    }

    @PostMapping
    public ApiResult<Trade> create(@Valid @RequestBody Trade trade) {
        return ApiResult.success(tradeService.create(trade));
    }

    @PutMapping("/{id}/confirm")
    public ApiResult<Void> confirm(@PathVariable Long id) {
        tradeService.confirm(id);
        return ApiResult.success(null);
    }

    @PutMapping("/{id}/cancel")
    public ApiResult<Void> cancel(@PathVariable Long id) {
        tradeService.cancel(id);
        return ApiResult.success(null);
    }

    @GetMapping
    public ApiResult<List<Trade>> mine() {
        return ApiResult.success(tradeService.mine());
    }
}
