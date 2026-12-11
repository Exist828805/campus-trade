# Campus Trade · 校园二手交易平台

这是我的第二个个人项目，使用 AI 辅助开发（Vibe Coding）。平台面向校园闲置交易，学生可以用同一个账号买卖物品，从发布、沟通到确认交易都能在站内操作。管理员可管理用户与物品、查询交易、查看统计并导出报表。

![Campus Trade 首页](docs/screenshots/01-landing.webp)

## 功能

| 使用角色 | 主要操作 |
| --- | --- |
| 买家 | 按分类或关键词浏览物品，查看详情、给卖家留言、发起或取消交易，按角色和状态查看交易记录 |
| 卖家 | 上传图片，手动或通过 AI 辅助填写商品资料，编辑和下架自己的物品，接收站内提醒，确认完成或取消交易 |
| 学生账户 | 注册登录，修改昵称、联系电话与头像，查看会话与未读留言 |
| 管理员 | 查看系统概览，按学号或用户名查询用户，启用或禁用账号，筛选并强制下架违规物品，查询交易状态，查看热门交易分类并导出 Excel 报表 |

平台记录线下交易的约定与状态，付款和交接由买卖双方线下完成。

## 页面展示

| 物品集市 | AI 辅助发布 |
| --- | --- |
| ![物品集市](docs/screenshots/02-market.webp) | ![AI 辅助发布](docs/screenshots/04-ai-publish.webp) |

| 管理后台概览 | 后台统计分析 |
| --- | --- |
| ![管理后台概览](docs/screenshots/08-admin-overview.webp) | ![后台统计分析](docs/screenshots/12-admin-statistics.webp) |

<details>
<summary>查看其余 7 张截图</summary>

| 学生端 | 管理端 |
| --- | --- |
| [我的发布](docs/screenshots/03-my-listings.webp) | [用户管理](docs/screenshots/09-admin-users.webp) |
| [我的交易](docs/screenshots/05-my-trades.webp) | [物品管理](docs/screenshots/10-admin-items.webp) |
| [留言中心](docs/screenshots/06-messages.webp) | [交易管理](docs/screenshots/11-admin-trades.webp) |
| [个人中心](docs/screenshots/07-profile.webp) | |

</details>

截图来自本地演示环境，用户管理截图中的账号和联系方式，以及个人中心截图中的联系电话已遮盖。初始化脚本提供独立的演示数据。

## 技术栈

| 层级 | 技术与职责 |
| --- | --- |
| 前端 | 原生 HTML、CSS、JavaScript，首页动效使用 GSAP，页面通过 Fetch 调用 REST API |
| 后端 | Java 17、Spring Boot 2.7.14、MyBatis 2.3.1、Druid |
| 数据与认证 | MySQL 8、JWT、BCrypt |
| 中间件 | Redis 缓存商品分类，RabbitMQ 异步发送站内交易提醒 |
| 业务集成 | 服务端调用 OpenAI Responses API，Apache POI 导出 XLSX，本地文件系统保存上传图片 |
| 测试 | JUnit 5、Mockito、Spring Boot Test、H2 |

浏览器加载独立的静态页面，再向 Spring Boot 请求数据。MySQL 保存用户、分类、物品、留言、交易、通知任务和消费凭据。

## 实现要点

### 一件商品只接受一笔待确认交易

买家发起交易时，后端根据商品当前状态做条件更新，并使用数据库中的标价。商品预订、创建交易和写入通知任务在同一事务提交。买卖双方可取消待确认交易，完成操作由卖家执行。

| 操作 | 商品状态 | 交易状态 |
| --- | --- | --- |
| 买家发起交易 | 在售 → 交易中 | 新建待确认交易 |
| 卖家确认完成 | 交易中 → 已售出 | 待确认 → 已完成 |
| 买家或卖家取消 | 交易中 → 在售 | 待确认 → 已取消 |

### 交易提醒与分类缓存

- **交易提醒**使用 MySQL Outbox 表记录待发送任务，后台定时扫描，收到 RabbitMQ 发布确认且消息可路由后移除任务。发送失败的任务会保留并重试。消费者在同一事务里写入卖家留言和去重凭据，重复投递只生成一条提醒。持续消费失败的消息进入失败队列。
- **分类缓存**使用 Cache Aside 模式，Redis 缓存有效期为 300～359 秒。缓存未命中、数据损坏或 Redis 不可用时，分类接口查询 MySQL。

### AI 辅助发布

学生选择图片后，可附带补充说明。后端向模型请求结构化的商品标题、分类、成色、描述和估价。如果有同分类已完成交易，后端会用历史价格的中位数融合模型估价，并给出参考区间和样本数。用户可以修改生成结果，再手动提交发布。

## 本地运行

### 1. 准备环境并克隆

安装 JDK 17、Maven 3.8+、MySQL 8 和 Node.js。体验交易提醒时启动 RabbitMQ，体验缓存时启动 Redis。前端脚本使用 Node.js 内置模块，无需安装 npm 依赖。

```powershell
git clone https://github.com/Exist828805/campus-trade.git
cd campus-trade
```

### 2. 初始化 MySQL

在仓库根目录启动 MySQL 客户端。`database.sql` 用于全新环境，会创建 `campus_trade` 库并添加演示数据。通知任务与消费凭据表由第二个脚本建立。

```powershell
mysql -h 127.0.0.1 -u root -p --default-character-set=utf8mb4
```

```sql
SOURCE database.sql;
USE campus_trade;
SOURCE backend/src/main/resources/db/migration/001-trade-notification.sql;
EXIT;
```

已有 `campus_trade` 数据库时，直接选择该数据库，再手动执行第二个迁移脚本。首次初始化已包含演示数据，`seed-demo.sql` 可用于单独填充空的业务表。

### 3. 启动后端

在仓库根目录的 PowerShell 窗口设置连接信息，再切换到后端目录启动 Maven。

```powershell
$env:DB_USERNAME = 'root'
$env:DB_PASSWORD = '<你的 MySQL 密码>'
$env:JWT_SECRET = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
cd backend
mvn spring-boot:run
```

| 环境变量 | 配置说明 |
| --- | --- |
| `DB_URL`、`DB_USERNAME`、`DB_PASSWORD` | 默认连接 `127.0.0.1:3306/campus_trade`，默认用户 `root`，密码在本地设置 |
| `SERVER_PORT` | 后端默认监听 `8080`。如果修改端口，也更新前端的 `window.CAMPUS_TRADE_API` |
| `JWT_SECRET` | 签发 JWT 的密钥。固定本地密钥可让登录状态跨重启保留 |
| `REDIS_HOST`、`REDIS_PORT`、`REDIS_PASSWORD` | 默认 `localhost:6379`，密码按实例配置填写 |
| `RABBITMQ_HOST`、`RABBITMQ_PORT`、`RABBITMQ_USERNAME`、`RABBITMQ_PASSWORD`、`RABBITMQ_VHOST` | 默认 `localhost:5672`、`guest/guest`、虚拟主机 `/`。远程实例配置有目标虚拟主机权限的账号 |
| `UPLOAD_DIR` | 默认 `uploads`，相对于后端进程的工作目录 |

如果 RabbitMQ 暂时不可用，交易仍可提交，待发送提醒会在服务恢复后重试。体验基本流程时，可在后端启动前设置 `SPRING_RABBITMQ_LISTENER_SIMPLE_AUTO_STARTUP=false` 停止监听。Redis 不可用时分类从数据库读取。

### 4. 启动前端并登录

另外打开一个终端，进入仓库根目录。

```powershell
node serve-frontend.js
```

打开 [本地首页](http://localhost:5500/frontend/index.html)，点击「登录 / 注册」。在 Windows 上也可以从已配置环境变量的终端运行 `.\start-project.cmd` 同时启动前后端。使用 IntelliJ IDEA 时可打开根目录的 pom.xml，选择 backend 模块并运行 CampusTradeApplication，工作目录设为 backend。

| 角色 | 账号 | 演示密码 |
| --- | --- | --- |
| 学生 | `student1` | `123456` |
| 学生 | `student2` | `123456` |
| 管理员 | `admin` | `123456` |

这些账号用于本地演示。对外部署前应移除演示账号或更换其密码，并设置独立的 JWT 密钥。

### 5. 可选配置 AI 发布助手

在启动后端的终端设置 `OPENAI_API_KEY` 和支持图像输入及结构化输出的 `OPENAI_MODEL`。仓库的默认模型名记录在 `application.yml`。还可按需设置 `OPENAI_BASE_URL` 以及 `OPENAI_PROXY_HOST`、`OPENAI_PROXY_PORT`。

如果使用 Windows 启动脚本，可将 `ai-config.example.cmd` 复制为 `ai-config.cmd` 后填入自己的配置。密钥只保存在服务端。未配置时仍可手动发布商品。

## 演示流程

1. 用 `student1` 登录，在「我的发布」上传图片并发布一件物品。
2. 用另一浏览器或隐身窗口登录 `student2`。通过首页找到物品，查看详情、给卖家留言并发起交易。
3. 在 `student1` 的「留言中心」查看交易提醒。到「我的交易」确认完成后，物品状态会更新为「已售出」。要体验取消操作，可用另一件物品再次发起交易。
4. 用 `admin` 登录后台，在「交易管理」查看交易，在「统计分析」导出 Excel 报表。

## 项目结构

```text
campus-trade/
├── backend/
│   ├── src/main/java/com/campus/trade/
│   │   ├── controller/     REST API
│   │   ├── service/        用户、商品、交易、缓存及消息流程
│   │   └── mapper/         MyBatis 数据访问
│   ├── src/main/resources/ Spring Boot 配置与数据库迁移
│   └── src/test/           后端测试
├── frontend/
│   ├── index.html          公开首页
│   └── pages/              学生端、管理员端及公共资源
├── docs/screenshots/       界面截图
├── api.md                  REST API 说明
├── database.sql            初始化结构和演示数据
├── seed-demo.sql           空业务表的演示数据
└── serve-frontend.js       本地静态服务器
```

## 测试与文档

在仓库根目录运行后端测试。

```powershell
mvn -pl backend test
```

交易测试覆盖预订竞争、状态转换及事务回滚。中间件测试覆盖缓存回源、发布确认、重试与消费去重。AI 测试覆盖学生权限、图片上传校验与客户端配置。

- 接口路径、授权头与请求用途见 [REST API 说明](api.md)。
- 缓存与消息拓扑、失败恢复及历史联调记录见 [中间件实现与联调](docs/中间件接入与简历亮点.md)。
