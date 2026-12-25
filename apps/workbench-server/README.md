# Workbench Server（Quest 开发工作台数据服务）

Quest 面板是显示层；PR / CI / 项目状态在这里聚合，合并、评论等操作经确认后在这里执行。

## 接口

- `GET /health` 健康检查
- `GET /api/dashboard` 聚合数据：90 天计划进度 + 各仓库开放 PR 与 CI 状态
- `POST /api/actions/merge` 合并 PR（需 `X-Workbench-Token` 头 + body `confirm: true`）
- `POST /api/actions/comment` 评论 PR（同上）

## 运行

```bash
cd apps/workbench-server
pnpm install
GITHUB_TOKEN=<token> WORKBENCH_TOKEN=<随机字符串> pnpm dev
```

默认只监听 `127.0.0.1:8788`。Quest 在局域网访问时设置 `WORKBENCH_HOST=0.0.0.0`，
且必须设置 `WORKBENCH_TOKEN`；未设置 token 时所有写操作禁用。

环境变量：`WORKBENCH_OWNER`、`WORKBENCH_REPOS`（逗号分隔仓库名）、
`WORKBENCH_HOST`、`WORKBENCH_PORT`。
