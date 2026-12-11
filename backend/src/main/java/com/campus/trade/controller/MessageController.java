package com.campus.trade.controller;

import com.campus.trade.pojo.ApiResult;
import com.campus.trade.pojo.Message;
import com.campus.trade.service.MessageService;
import org.springframework.web.bind.annotation.*;

import javax.validation.Valid;
import java.util.List;

@RestController
@RequestMapping("/api/messages")
public class MessageController {
    private final MessageService messageService;

    public MessageController(MessageService messageService) {
        this.messageService = messageService;
    }

    @PostMapping
    public ApiResult<Message> send(@Valid @RequestBody Message message) {
        return ApiResult.success(messageService.send(message));
    }

    @GetMapping
    public ApiResult<List<Message>> mine() {
        return ApiResult.success(messageService.mine());
    }

    @GetMapping("/unread-count")
    public ApiResult<Integer> unreadCount() {
        return ApiResult.success(messageService.unreadCount());
    }

    @PutMapping("/{id}/read")
    public ApiResult<Void> markRead(@PathVariable Long id) {
        messageService.markRead(id);
        return ApiResult.success(null);
    }
}
