package com.campus.trade.controller;

import com.campus.trade.pojo.AiItemAnalysis;
import com.campus.trade.pojo.ApiResult;
import com.campus.trade.service.AiItemService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/ai")
public class AiController {
    private final AiItemService aiItemService;

    public AiController(AiItemService aiItemService) {
        this.aiItemService = aiItemService;
    }

    @PostMapping("/item-analysis")
    public ApiResult<AiItemAnalysis> analyzeItem(@RequestParam(value = "image", required = false) MultipartFile image,
                                                  @RequestParam(required = false) String hint) {
        return ApiResult.success(aiItemService.analyze(image, hint));
    }
}
