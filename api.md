# 校园二手交易平台接口说明

## 认证

注册、登录后，访问商品、留言、交易、个人资料等接口需要以下请求头。管理接口还要求管理员角色。

```text
Authorization: Bearer token
```

## 用户

| 方法 | 地址 | 功能 |
| --- | --- | --- |
| POST | `/api/auth/register` | 学生注册 |
| POST | `/api/auth/login` | 登录 |
| GET | `/api/auth/me` | 当前用户信息 |
| PUT | `/api/auth/me` | 修改个人资料 |

## 商品

| 方法 | 地址 | 功能 |
| --- | --- | --- |
| GET | `/api/items/categories` | 商品分类 |
| GET | `/api/items` | 分页搜索商品 |
| GET | `/api/items/{id}` | 商品详情 |
| GET | `/api/items/mine` | 我的发布 |
| POST | `/api/items` | 发布商品 |
| PUT | `/api/items/{id}` | 编辑商品 |
| PUT | `/api/items/{id}/off-shelf` | 下架自己的商品 |

## 留言

| 方法 | 地址 | 功能 |
| --- | --- | --- |
| POST | `/api/messages` | 给卖家留言 |
| GET | `/api/messages` | 我的留言 |
| GET | `/api/messages/unread-count` | 未读数量 |
| PUT | `/api/messages/{id}/read` | 标记已读 |

## 交易

| 方法 | 地址 | 功能 |
| --- | --- | --- |
| POST | `/api/trades` | 发起交易 |
| GET | `/api/trades` | 我的交易记录 |
| PUT | `/api/trades/{id}/confirm` | 卖家确认完成交易 |
| PUT | `/api/trades/{id}/cancel` | 取消交易 |

## 管理员

| 方法 | 地址 | 功能 |
| --- | --- | --- |
| GET | `/api/admin/users` | 用户分页管理 |
| PUT | `/api/admin/users/{id}/status` | 启用/禁用用户 |
| PUT | `/api/admin/items/{id}/take-down` | 违规商品下架 |
| GET | `/api/admin/trades` | 全站交易查询，可按状态和关键词筛选 |
| GET | `/api/admin/stats` | 数据统计 |
| GET | `/api/admin/hot-categories` | 热门分类排行 |
| GET | `/api/admin/trade-report` | 时间段交易报表 |
| GET | `/api/admin/trade-report/export` | POI 导出 Excel |

## 文件上传

| 方法 | 地址 | 功能 |
| --- | --- | --- |
| POST | `/api/files/upload` | 上传商品图片 |

## AI 辅助发布

| 方法 | 地址 | 功能 |
| --- | --- | --- |
| POST | `/api/ai/item-analysis` | 学生上传图片获取商品草稿及建议价格 |

请求类型为 multipart/form-data，字段为 image（图片）和 hint（可选补充说明）。
