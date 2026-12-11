-- Fresh local installation only. For an existing database, apply the migration instead.
CREATE DATABASE campus_trade DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE campus_trade;

CREATE TABLE user (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(100) NOT NULL,
    nickname VARCHAR(50) NOT NULL,
    phone VARCHAR(30),
    avatar VARCHAR(255),
    role VARCHAR(20) NOT NULL DEFAULT 'STUDENT',
    status TINYINT NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE category (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(50) NOT NULL,
    sort INT NOT NULL DEFAULT 0
);

CREATE TABLE item (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    seller_id BIGINT NOT NULL,
    category_id BIGINT NOT NULL,
    title VARCHAR(100) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    images TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'ON_SALE',
    view_count INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_item_category (category_id),
    INDEX idx_item_seller (seller_id),
    INDEX idx_item_status (status),
    CONSTRAINT fk_item_seller FOREIGN KEY (seller_id) REFERENCES user(id),
    CONSTRAINT fk_item_category FOREIGN KEY (category_id) REFERENCES category(id)
);

CREATE TABLE message (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    item_id BIGINT NOT NULL,
    sender_id BIGINT NOT NULL,
    receiver_id BIGINT NOT NULL,
    content VARCHAR(500) NOT NULL,
    read_status TINYINT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_message_receiver (receiver_id, read_status),
    CONSTRAINT fk_message_item FOREIGN KEY (item_id) REFERENCES item(id),
    CONSTRAINT fk_message_sender FOREIGN KEY (sender_id) REFERENCES user(id),
    CONSTRAINT fk_message_receiver FOREIGN KEY (receiver_id) REFERENCES user(id)
);

CREATE TABLE trade_order (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    item_id BIGINT NOT NULL,
    buyer_id BIGINT NOT NULL,
    seller_id BIGINT NOT NULL,
    price DECIMAL(10, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_trade_buyer (buyer_id),
    INDEX idx_trade_seller (seller_id),
    INDEX idx_trade_status (status),
    CONSTRAINT fk_trade_item FOREIGN KEY (item_id) REFERENCES item(id),
    CONSTRAINT fk_trade_buyer FOREIGN KEY (buyer_id) REFERENCES user(id),
    CONSTRAINT fk_trade_seller FOREIGN KEY (seller_id) REFERENCES user(id)
);

INSERT INTO category(name, sort) VALUES
('数码电子', 1),
('书籍教材', 2),
('生活用品', 3),
('运动器材', 4),
('服饰鞋包', 5),
('其他闲置', 99);

-- 管理员初始账号：admin / 123456
INSERT INTO user(username, password, nickname, role, status)
VALUES ('admin', '$2a$10$pu9BxsPq6vCk1yEXNhHwNOoK4IW9HoUrl4pKSFhraKbBcelgIpwJy', '管理员', 'ADMIN', 1);

-- 学生演示账号：student1 / 123456，student2 / 123456
INSERT INTO user(username, password, nickname, phone, role, status) VALUES
('student1', '$2a$10$pu9BxsPq6vCk1yEXNhHwNOoK4IW9HoUrl4pKSFhraKbBcelgIpwJy', '林小北', NULL, 'STUDENT', 1),
('student2', '$2a$10$pu9BxsPq6vCk1yEXNhHwNOoK4IW9HoUrl4pKSFhraKbBcelgIpwJy', '陈同学', NULL, 'STUDENT', 1);

INSERT INTO item(seller_id, category_id, title, description, price, images, status, view_count) VALUES
(2, 1, '蓝牙降噪耳机', '自用耳机，降噪正常，适合图书馆和宿舍使用。', 199.00, '', 'ON_SALE', 368),
(2, 2, '考研英语全套资料', '包含真题、单词书和作文模板，支持校内自提。', 39.00, '', 'SOLD', 156),
(3, 4, '山地自行车', '轻量车架，刹车正常，适合校园通勤。', 480.00, '', 'ON_SALE', 214),
(3, 3, '宿舍护眼台灯', '三档亮度，晚上学习不刺眼。', 58.00, '', 'TRADING', 89),
(2, 1, '九成新机械键盘', '青轴机械键盘，键帽完整，手感清脆。', 129.00, '', 'ON_SALE', 420),
(3, 2, '高数复习笔记', '期末复习重点整理，适合同专业同学参考。', 26.00, '', 'ON_SALE', 77);

INSERT INTO message(item_id, sender_id, receiver_id, content, read_status) VALUES
(5, 3, 2, '这个键盘还在吗？可以今晚看一下吗？', 0),
(2, 3, 2, '资料可以便宜一点吗？', 0),
(1, 3, 2, '耳机支持当面试用吗？', 1);

INSERT INTO trade_order(item_id, buyer_id, seller_id, price, status) VALUES
(2, 3, 2, 39.00, 'COMPLETED'),
(4, 2, 3, 58.00, 'PENDING');
