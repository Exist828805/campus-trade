package com.campus.trade.service;

import com.campus.trade.mapper.CategoryMapper;
import com.campus.trade.mapper.ItemMapper;
import com.campus.trade.mapper.TradeMapper;
import com.campus.trade.mapper.UserMapper;
import com.campus.trade.pojo.StatsResult;
import com.campus.trade.pojo.PageResult;
import com.campus.trade.pojo.Trade;
import com.campus.trade.utils.UserContext;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;

@Service
public class AdminService {
    private final UserMapper userMapper;
    private final ItemMapper itemMapper;
    private final TradeMapper tradeMapper;
    private final CategoryMapper categoryMapper;
    private final UserService userService;

    public AdminService(UserMapper userMapper, ItemMapper itemMapper, TradeMapper tradeMapper,
                        CategoryMapper categoryMapper, UserService userService) {
        this.userMapper = userMapper;
        this.itemMapper = itemMapper;
        this.tradeMapper = tradeMapper;
        this.categoryMapper = categoryMapper;
        this.userService = userService;
    }

    public StatsResult stats() {
        userService.requireAdmin();
        StatsResult result = new StatsResult();
        result.userCount = userMapper.total();
        result.itemCount = itemMapper.total();
        result.tradeCount = tradeMapper.total();
        result.completedTradeCount = tradeMapper.completedTotal();
        result.pendingTradeCount = tradeMapper.pendingTotal();
        result.tradeAmount = tradeMapper.completedAmount();
        return result;
    }

    public PageResult<Trade> trades(String keyword, String status, int pageNum, int pageSize) {
        userService.requireAdmin();
        int offset = (pageNum - 1) * pageSize;
        return new PageResult<>(tradeMapper.count(keyword, status), pageNum, pageSize,
                tradeMapper.page(keyword, status, offset, pageSize));
    }

    public List<Map<String, Object>> hotCategories() {
        userService.requireAdmin();
        return categoryMapper.hotRank();
    }

    public List<Map<String, Object>> tradeReport(String start, String end) {
        userService.requireAdmin();
        return tradeMapper.countByDate(start, end);
    }

    public byte[] exportTradeReport(String start, String end) {
        userService.requireAdmin();
        List<Map<String, Object>> data = tradeMapper.countByDate(start, end);
        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("交易报表");
            Row head = sheet.createRow(0);
            head.createCell(0).setCellValue("日期");
            head.createCell(1).setCellValue("交易数量");
            for (int i = 0; i < data.size(); i++) {
                Row row = sheet.createRow(i + 1);
                row.createCell(0).setCellValue(String.valueOf(data.get(i).get("tradeDate")));
                row.createCell(1).setCellValue(String.valueOf(data.get(i).get("tradeCount")));
            }
            workbook.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }
}
