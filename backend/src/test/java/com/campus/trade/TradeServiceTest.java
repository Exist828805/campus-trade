package com.campus.trade;

import com.campus.trade.mapper.ItemMapper;
import com.campus.trade.mapper.TradeMapper;
import com.campus.trade.pojo.*;
import com.campus.trade.service.TradeOutboxService;
import com.campus.trade.service.TradeService;
import com.campus.trade.utils.UserContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TradeServiceTest {
    ItemMapper items = mock(ItemMapper.class);
    TradeMapper trades = mock(TradeMapper.class);
    TradeOutboxService outbox = mock(TradeOutboxService.class);
    TradeService service = new TradeService(trades, items, outbox);

    @BeforeEach void login() { UserContext.set(new CurrentUser(2L,"buyer","STUDENT")); }
    @AfterEach void clear() { UserContext.remove(); }

    @Test void losingReservationDoesNotCreateOrderOrNotification() {
        Item item = new Item(); item.id=1L; item.sellerId=3L; item.status="ON_SALE";
        when(items.selectById(1L)).thenReturn(item);
        Trade trade = new Trade(); trade.itemId=1L;
        assertThrows(BusinessException.class, () -> service.create(trade));
        verifyNoInteractions(trades,outbox);
    }

    @Test void repeatedCancelDoesNotRelistSoldItem() {
        Trade trade = new Trade(); trade.id=1L; trade.itemId=5L; trade.buyerId=2L; trade.sellerId=3L;
        when(trades.selectById(1L)).thenReturn(trade);
        assertThrows(BusinessException.class, () -> service.cancel(1L));
        verifyNoInteractions(items);
    }

    @Test void repeatedConfirmDoesNotChangeItem() {
        UserContext.set(new CurrentUser(3L,"seller","STUDENT"));
        Trade trade = new Trade(); trade.id=1L; trade.itemId=5L; trade.buyerId=2L; trade.sellerId=3L;
        when(trades.selectById(1L)).thenReturn(trade);
        assertThrows(BusinessException.class, () -> service.confirm(1L));
        verifyNoInteractions(items);
    }
}
