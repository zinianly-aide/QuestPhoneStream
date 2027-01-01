import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { GitHubClient } from "./github.js";
import { planProgress } from "./plan.js";

/**
 * Quest 开发工作台数据服务。
 *
 * Quest 面板只是显示层；PR/CI/项目状态在这里聚合，操作（合并/评论）
 * 经确认后在这里执行。默认只绑 127.0.0.1，局域网暴露需显式设置
 * WORKBENCH_HOST 并配置 WORKBENCH_TOKEN。
 *
 * 环境变量：
 *   GITHUB_TOKEN     GitHub 访问令牌（读 PR/CI；合并/评论需要写权限）
 *   WORKBENCH_REPOS  逗号分隔的 owner/repo 列表
 *   WORKBENCH_TOKEN  操作接口鉴权 token；未设置时禁用所有写操作
 *   WORKBENCH_HOST   默认 127.0.0.1
 *   WORKBENCH_PORT   默认 8788
 */

const owner = process.env.WORKBENCH_OWNER ?? "zinianly-aide";
const repos = (process.env.WORKBENCH_REPOS ??
  "autoglm-phone-agent-sop,QuestPhoneStream,ai-gateway")
  .split(",").map((s) => s.trim()).filter(Boolean);
const github = new GitHubClient(process.env.GITHUB_TOKEN ?? "");
const actionToken = process.env.WORKBENCH_TOKEN ?? "";

function send(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(payload);
}

async function readJson(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function authorized(req: IncomingMessage): boolean {
  if (!actionToken) return false;
  return req.headers["x-workbench-token"] === actionToken;
}

export async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let url: URL;
  try {
    // Malformed absolute request targets (e.g. "GET http://[ HTTP/1.1")
    // pass the HTTP parser but throw here; that must be a 400, not an
    // unhandled rejection that terminates the process.
    url = new URL(req.url ?? "/", "http://localhost");
  } catch {
    return send(res, 400, { error: "bad_request_target" });
  }
  try {
    if (req.method === "GET" && url.pathname === "/health") {
      return send(res, 200, { ok: true, service: "workbench" });
    }
    if (req.method === "GET" && url.pathname === "/api/dashboard") {
      const summaries = await Promise.all(
        repos.map((repo) => github.repoSummary(owner, repo).catch((e) => ({
          repo, openPullRequests: [], error: String(e?.message ?? e)
        })))
      );
      return send(res, 200, {
        generatedAt: new Date().toISOString(),
        plan: planProgress(new Date()),
        repos: summaries
      });
    }
    if (req.method === "POST" && url.pathname.startsWith("/api/actions/")) {
      if (!authorized(req)) {
        return send(res, 401, { error: "unauthorized: set WORKBENCH_TOKEN and send X-Workbench-Token" });
      }
      const body = await readJson(req);
      // 不可逆操作必须显式确认，Quest 端确认卡批准后才带 confirm=true。
      if (body.confirm !== true) {
        return send(res, 400, { error: "confirm_required" });
      }
      if (url.pathname === "/api/actions/merge") {
        const result = await github.mergePullRequest(owner, body.repo, body.number);
        return send(res, 200, result);
      }
      if (url.pathname === "/api/actions/comment") {
        const result = await github.commentOnPullRequest(owner, body.repo, body.number, body.body);
        return send(res, 200, result);
      }
      return send(res, 404, { error: "unknown_action" });
    }
    return send(res, 404, { error: "not_found" });
  } catch (error: any) {
    return send(res, 500, { error: String(error?.message ?? error) });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const host = process.env.WORKBENCH_HOST ?? "127.0.0.1";
  const port = Number(process.env.WORKBENCH_PORT ?? 8788);
  createServer(handle).listen(port, host, () => {
    console.log(`[workbench] listening on http://${host}:${port}`);
    if (!actionToken) console.log("[workbench] WORKBENCH_TOKEN not set: write actions disabled");
  });
}
