# Outlook Mail Manage API（Agent 调用手册）

管理 Outlook/Hotmail 邮箱账号，以及每个邮箱注册到了哪些平台（如 cloudflare、raycast）。
完整机器可读定义见 `openapi.yaml`；本文是面向 agent 的精简调用指南。

## 基本约定

- Base URL：`{HOST}/api/v1`（`HOST` 由部署方提供，例如 `https://example.com`）
- 鉴权：每个请求都必须带 `Authorization: Bearer {API_KEY}`
- 请求/响应均为 JSON；有请求体时带 `Content-Type: application/json`
- 时间字段一律是 epoch 毫秒（整数）
- 成功响应：单个资源 `{ "data": {...} }`；列表 `{ "data": [...], "page", "pageSize", "total", "totalPages" }`
- 错误响应：`{ "error": string, "message": string }`

## 状态码

| 状态码    | 含义                                           | 处理方式                   |
| --------- | ---------------------------------------------- | -------------------------- |
| 200 / 201 | 成功 / 创建成功                                | -                          |
| 400       | JSON 非法，或 ID/参数非法                      | 修正请求，不要原样重试     |
| 401       | 缺失、无效或已禁用的 API Key                   | 停止并向用户报告，不要重试 |
| 404       | 资源不存在                                     | 确认 ID 是否正确           |
| 409       | 邮箱地址或平台名称已存在                       | 视为已存在，改用查询或更新 |
| 422       | 参数校验失败，`message` 为 `; ` 分隔的错误列表 | 按 message 修正字段        |

## 数据模型

### Email

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| emailId | integer | 主键 |
| email | string | 邮箱地址，全局唯一 |
| password | string \| null | 明文密码 |
| clientId | string \| null | OAuth client id |
| secondaryEmail | string \| null | 辅助邮箱 |
| refreshToken | string \| null |  |
| accessToken | string \| null |  |
| expireAt | integer \| null | accessToken 过期时间（epoch 毫秒） |
| platformConfig | object | `{ "<platformId>": 0 \| 1 }`，1 表示已注册该平台，0 表示未注册。key 是字符串形式的 platformId |
| createDate / updateDate | integer | epoch 毫秒 |

### Platform

| 字段                    | 类型    | 说明                                           |
| ----------------------- | ------- | ---------------------------------------------- |
| platformId              | integer | 主键                                           |
| platformName            | string  | 平台名称，全局唯一，1 到 64 字符               |
| bindCount               | integer | 已注册该平台的邮箱数，由服务端自动维护，不可写 |
| createDate / updateDate | integer | epoch 毫秒                                     |

## 接口

### 邮箱

#### `GET /emails`：分页查询

查询参数（均可选）：

| 参数              | 类型    | 默认 | 说明                                                                |
| ----------------- | ------- | ---- | ------------------------------------------------------------------- |
| page              | integer | 1    | 从 1 开始                                                           |
| pageSize          | integer | 10   | 最大 100，超出会被截断                                              |
| search            | string  | -    | 对 `email` 字段模糊匹配                                             |
| unboundPlatformId | integer | -    | 只返回未绑定该平台的邮箱（值不为 1，或 key 缺失）。非正整数返回 400 |

按 `emailId` 升序排列。`total` 是过滤后的总数。

#### `POST /emails`：创建

请求体：

| 字段           | 必填 | 约束                         |
| -------------- | ---- | ---------------------------- |
| email          | 是   | 合法邮箱格式，最长 254       |
| password       | 否   | 字符串，最长 1024，可为 null |
| clientId       | 否   | 字符串或 null                |
| secondaryEmail | 否   | 最长 254，可为 null          |
| refreshToken   | 否   | 字符串或 null                |
| accessToken    | 否   | 字符串或 null                |
| expireAt       | 否   | 整数（epoch 毫秒）或 null    |
| platformConfig | 否   | `{ "<platformId>": 0 或 1 }` |

返回 201 和 `{ data: Email }`。`platformConfig` 会与全部已有平台合并：未列出的平台为 0，不存在的 platformId 被忽略。
重复邮箱返回 409。

#### `GET /emails/{emailId}`：获取单个

返回 `{ data: Email }`。

#### `PATCH /emails/{emailId}`：部分更新

请求体字段与创建相同，但全部可选，只更新出现的字段；可空字段传 `null` 表示清空。

**注意**：只要传了 `platformConfig`，服务端会按全部已知平台重建配置，**未列出的平台会被重置为 0**。
要只改一个平台，先 GET 取出当前 `platformConfig`，修改后整体回传。

#### `DELETE /emails/{emailId}`

返回 `{ data: { ok: true } }`。

#### `POST /emails/{emailId}/check`：检查 accessToken

通过外部 OAuth 服务校验已存储的 `accessToken`，只读，无需请求体。返回 `{ data: { valid: boolean } }`。
没有 `accessToken` 返回 422；OAuth 服务不可达返回 502。

#### `POST /emails/{emailId}/refresh`：刷新 token

用已存储的 `refreshToken` + `clientId` 换取新 token 并写入数据库（新 `accessToken`、`expireAt`、轮换后的 `refreshToken`），无需请求体。
返回 `{ data: Email }`。缺少 `refreshToken` / `clientId` 返回 422；OAuth 服务不可达或微软拒绝（如 `invalid_grant`）返回 502。

#### `GET /emails/{emailId}/mails`：收件箱邮件列表

通过外部 OAuth 服务读取收件箱最新 50 封邮件（按 `receivedDateTime` 倒序），只读。返回 `{ data: MailSummary[] }`，
每项含 `id`、`subject`、`from`、`receivedDateTime`（ISO 8601）、`bodyPreview`、`isRead`。

使用已存储的 `accessToken`：没有或已失效返回 422，此时先调用 `POST /emails/{emailId}/refresh`；OAuth 服务不可达返回 502。

#### `GET /emails/{emailId}/mails/{messageId}`：邮件详情

`messageId` 取自上面列表返回的 `id`。返回 `{ data: MailDetail }`，在摘要字段基础上增加 `toRecipients`、`hasAttachments`、
`importance` 和 `body`（`contentType` 为 `html` 或 `text`，`content` 为正文）。邮件不存在返回 404，其余错误同上。

### 平台

#### `GET /platforms`：分页查询

参数：`page`、`pageSize`、`search`，含义同上，`search` 对 `platformName` 模糊匹配。按 `platformId` 升序。

**注意**：`search` 是模糊匹配，会同时命中 `cloudflare` 和 `cloudflare-pages`。
按名称找平台时，必须在返回的 `data` 里对 `platformName` 做精确比较。

#### `POST /platforms`：创建

请求体：`{ "platformName": "cloudflare" }`。返回 201 和 `{ data: Platform }`。重名返回 409。

#### `GET /platforms/{platformId}`

返回 `{ data: Platform }`。

#### `PATCH /platforms/{platformId}`：改名

请求体：`{ "platformName": "new-name" }`。重名返回 409。

#### `DELETE /platforms/{platformId}`

返回 `{ data: { ok: true } }`。

## 常见任务

### 查询所有未绑定某平台的邮箱（例：cloudflare）

1. `GET /platforms?search=cloudflare`
2. 在 `data` 中找到 `platformName === "cloudflare"`（精确匹配）的项，取其 `platformId`（假设为 3）。找不到则说明平台不存在，直接告知用户，不要猜 ID。
3. `GET /emails?unboundPlatformId=3&pageSize=100`
4. 若 `page < totalPages`，递增 `page` 继续请求，直到取完。

```bash
curl -H "Authorization: Bearer $API_KEY" \
  "$HOST/api/v1/emails?unboundPlatformId=3&pageSize=100&page=1"
```

### 把某个邮箱标记为已注册某平台

1. `GET /emails/{emailId}`，读取当前 `platformConfig`
2. 把目标平台设为 1，其余保持不变：
   `PATCH /emails/{emailId}`，请求体 `{ "platformConfig": { ...原有内容, "3": 1 } }`

### 按邮箱地址查找账号

`GET /emails?search=foo@outlook.com`，在返回的 `data` 里对 `email` 精确比较（`search` 是模糊匹配）。

### 创建邮箱（幂等处理）

`POST /emails`，遇到 409 说明已存在：用 `search` 查出 `emailId`，再用 PATCH 更新。

## 使用注意

- 邮箱的 `password`、`refreshToken`、`accessToken` 是明文返回的。不要把它们写进日志、对话摘要或其他外发内容。
- 删除操作不可恢复，执行 DELETE 前应得到用户明确确认。
- `bindCount` 只读，邮箱增删改时服务端自动重算，无需手动维护。
- 所有 ID 必须是正整数，不要用邮箱地址或平台名称代替 ID。
