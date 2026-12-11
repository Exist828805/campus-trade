USE campus_trade;

INSERT IGNORE INTO user(username, password, nickname, phone, role, status) VALUES
('student1', '$2a$10$pu9BxsPq6vCk1yEXNhHwNOoK4IW9HoUrl4pKSFhraKbBcelgIpwJy', '林小北', NULL, 'STUDENT', 1),
('student2', '$2a$10$pu9BxsPq6vCk1yEXNhHwNOoK4IW9HoUrl4pKSFhraKbBcelgIpwJy', '陈同学', NULL, 'STUDENT', 1);

INSERT INTO item(seller_id, category_id, title, description, price, images, status, view_count)
SELECT seller_id, category_id, title, description, price, images, status, view_count
FROM (
    SELECT u.id seller_id, c.id category_id, '蓝牙降噪耳机' title, '自用耳机，降噪正常，适合图书馆和宿舍使用。' description, 199.00 price, '' images, 'ON_SALE' status, 368 view_count
    FROM user u JOIN category c ON u.username='student1' AND c.name='数码电子'
    UNION ALL
    SELECT u.id, c.id, '考研英语全套资料', '包含真题、单词书和作文模板，支持校内自提。', 39.00, '', 'ON_SALE', 156
    FROM user u JOIN category c ON u.username='student1' AND c.name='书籍教材'
    UNION ALL
    SELECT u.id, c.id, '山地自行车', '轻量车架，刹车正常，适合校园通勤。', 480.00, '', 'ON_SALE', 214
    FROM user u JOIN category c ON u.username='student2' AND c.name='运动器材'
    UNION ALL
    SELECT u.id, c.id, '宿舍护眼台灯', '三档亮度，晚上学习不刺眼。', 58.00, '', 'TRADING', 89
    FROM user u JOIN category c ON u.username='student2' AND c.name='生活用品'
    UNION ALL
    SELECT u.id, c.id, '九成新机械键盘', '青轴机械键盘，键帽完整，手感清脆。', 129.00, '', 'ON_SALE', 420
    FROM user u JOIN category c ON u.username='student1' AND c.name='数码电子'
    UNION ALL
    SELECT u.id, c.id, '高数复习笔记', '期末复习重点整理，适合同专业同学参考。', 26.00, '', 'ON_SALE', 77
    FROM user u JOIN category c ON u.username='student2' AND c.name='书籍教材'
) seed_items
WHERE NOT EXISTS (SELECT 1 FROM item);

INSERT INTO message(item_id, sender_id, receiver_id, content, read_status)
SELECT item_id, sender_id, receiver_id, content, read_status
FROM (
    SELECT i.id item_id, s.id sender_id, r.id receiver_id, '这个键盘还在吗？可以今晚看一下吗？' content, 0 read_status
    FROM item i JOIN user s ON s.username='student2' JOIN user r ON r.username='student1'
    WHERE i.title='九成新机械键盘'
    UNION ALL
    SELECT i.id, s.id, r.id, '资料可以便宜一点吗？', 0
    FROM item i JOIN user s ON s.username='student2' JOIN user r ON r.username='student1'
    WHERE i.title='考研英语全套资料'
) seed_messages
WHERE NOT EXISTS (SELECT 1 FROM message);

INSERT INTO trade_order(item_id, buyer_id, seller_id, price, status)
SELECT item_id, buyer_id, seller_id, price, status
FROM (
    SELECT i.id item_id, b.id buyer_id, s.id seller_id, 39.00 price, 'COMPLETED' status
    FROM item i JOIN user b ON b.username='student2' JOIN user s ON s.username='student1'
    WHERE i.title='考研英语全套资料' AND i.seller_id = s.id AND i.status = 'SOLD'
    UNION ALL
    SELECT i.id, b.id, s.id, 58.00, 'PENDING'
    FROM item i JOIN user b ON b.username='student1' JOIN user s ON s.username='student2'
    WHERE i.title='宿舍护眼台灯' AND i.seller_id = s.id AND i.status = 'TRADING'
) seed_trades
WHERE NOT EXISTS (SELECT 1 FROM trade_order);
