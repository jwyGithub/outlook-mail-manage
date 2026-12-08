<div align="center">

# Outlook Mail Manage

**集中管理 Outlook / Hotmail 邮箱账号，并追踪每个邮箱注册了哪些平台**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE) [![TanStack Start](https://img.shields.io/badge/TanStack-Start-ef4444?logo=reactquery&logoColor=white)](https://tanstack.com/start) [![React 19](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)](https://react.dev) [![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)

[项目说明](#项目说明) · [核心功能](#核心功能) · [运行方式](#运行方式) · [开放 API](#开放-api) · [LICENSE](#license)

</div>

---

## 项目说明

当你持有大量 Outlook / Hotmail 邮箱，并用它们注册了各种平台（Cloudflare、Raycast 等）时，很容易搞不清：哪个邮箱注册过哪个平台、令牌是否还有效、收件箱里有没有验证码邮件。

本项目是一个单管理员的 Web 管理后台，同时提供一套带 API Key 鉴权的开放 API，方便脚本或 AI Agent 自动化调用。

| 层       | 技术                                                      |
| -------- | --------------------------------------------------------- |
| 全栈框架 | TanStack Start、TanStack Router、TanStack Query、React 19 |
| UI       | Tailwind CSS v4、shadcn/ui（Radix）、lucide-react         |
| 数据     | Turso（libSQL）、Drizzle ORM                              |
| 认证     | Better Auth（用户名密码，仅一个管理员账号）               |
| 部署     | Cloudflare Workers（Vite 插件 + Wrangler）                |

## 核心功能

### 邮箱管理

- 邮箱账号的增删改查，支持搜索、分页
- 批量导入与按当前搜索条件导出（JSON）
- 查看详情，一键复制各字段
- 检查 Access Token 是否有效，刷新 Token
- 直接查看邮箱收件箱和邮件详情

### 平台标记

- 维护平台列表（如 cloudflare、raycast）
- 为每个邮箱勾选已注册的平台，平台上的绑定邮箱数由服务端自动维护
- 开放 API 支持按平台筛出尚未注册的邮箱（`unboundPlatformId` 参数）

### API Key

- 创建、启用 / 停用、重命名、删除 API Key
- 列表中可直接复制完整令牌
- 令牌用于鉴权开放 API，服务端按 SHA-256 哈希校验

### 开放 API

- 邮箱与平台的 REST 接口，路径前缀 `/api/v1`
- 使用 `Authorization: Bearer <API_KEY>` 鉴权
- 完整定义见 [openapi.yaml](./openapi.yaml)，面向 Agent 的精简手册见 [API.md](./API.md)

## 运行方式

### 环境要求

- Node.js 22+
- pnpm
- 一个 [Turso](https://turso.tech) 数据库
- 一个可访问的 OAuth 服务，用于检查和刷新 Outlook 令牌，接口约定见 [oauth.openapi.yaml](./oauth.openapi.yaml)

### 本地开发

```bash
# 1. 安装依赖
pnpm install

# 2. 准备环境变量，并按注释填写真实值
cp .dev.vars.example .dev.vars

# 3. 同步表结构并创建管理员账号
pnpm db:push
pnpm db:seed

# 4. 启动，访问 http://localhost:3000
pnpm dev
```

`db:push` 和 `db:seed` 读取 `.env.local` / `.dev.vars` 里的数据库配置。

### 环境变量

| 变量                                                | 说明                                                 |
| --------------------------------------------------- | ---------------------------------------------------- |
| `TURSO_URL` / `TURSO_AUTH_TOKEN`                    | Turso 数据库地址与令牌                               |
| `BETTER_AUTH_URL`                                   | 站点访问地址                                         |
| `BETTER_AUTH_SECRET`                                | 会话密钥，用 `pnpm dlx @better-auth/cli secret` 生成 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` / `ADMIN_EMAIL` | 唯一可登录的管理员账号                               |
| `OAUTH_API_URL`                                     | 外部 OAuth 服务地址                                  |
| `OAUTH_ORIGIN`                                      | 刷新令牌时发送的 `origin`，SPA 类型的 client_id 需要 |

### 常用命令

| 命令             | 说明                        |
| ---------------- | --------------------------- |
| `pnpm dev`       | 启动开发服务器（3000 端口） |
| `pnpm build`     | 构建生产版本                |
| `pnpm preview`   | 构建并本地预览              |
| `pnpm db:push`   | 把 schema 同步到数据库      |
| `pnpm db:seed`   | 创建管理员账号（幂等）      |
| `pnpm db:studio` | 打开 Drizzle Studio         |
| `pnpm format`    | Prettier 格式化             |

### 部署到 Cloudflare Workers

```bash
npx wrangler login

# 敏感变量用 secret 设置，不要写进 wrangler.jsonc
npx wrangler secret put TURSO_AUTH_TOKEN
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put ADMIN_PASSWORD

pnpm deploy
```

非敏感变量（如 `BETTER_AUTH_URL`、`OAUTH_API_URL`）放在 [wrangler.jsonc](./wrangler.jsonc) 的 `vars` 中。

> [!WARNING]
> 不要把密码、`BETTER_AUTH_SECRET`、数据库令牌等写进 `wrangler.jsonc` 的 `vars` 并提交到仓库。

## 开放 API

```bash
curl -H "Authorization: Bearer $API_KEY" \
     "https://your-host/api/v1/emails?page=1&pageSize=20"
```

| 方法    | 路径                        | 说明              |
| ------- | --------------------------- | ----------------- |
| `GET`   | `/emails`                   | 分页查询邮箱      |
| `POST`  | `/emails`                   | 创建邮箱          |
| `PATCH` | `/emails/{emailId}`         | 部分更新          |
| `POST`  | `/emails/{emailId}/check`   | 检查 Access Token |
| `POST`  | `/emails/{emailId}/refresh` | 刷新 Token        |
| `GET`   | `/emails/{emailId}/mails`   | 收件箱邮件列表    |
| `GET`   | `/platforms`                | 分页查询平台      |

这里只列了部分接口，全部接口、请求参数和状态码见 [API.md](./API.md)。

## 目录结构

```text
src/
├── routes/        文件路由：管理后台页面（_app/）与开放 API（api/v1/）
├── server/        服务端函数：邮箱、平台、API Key、OAuth 调用
├── db/            Drizzle schema 与数据库连接
├── lib/           鉴权、校验、加密等公共逻辑
└── components/    UI 组件（shadcn/ui）
scripts/seed.ts    创建管理员账号
```

## LICENSE

本项目基于 [MIT License](./LICENSE) 开源。
