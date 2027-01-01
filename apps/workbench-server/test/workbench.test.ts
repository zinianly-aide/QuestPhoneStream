import { describe, expect, it } from "vitest";
import { GitHubClient } from "../src/github.js";
import { handle } from "../src/index.js";
import { planProgress } from "../src/plan.js";

function fakeFetch(routes: Record<string, unknown>) {
  return async (url: string) => {
    const path = new URL(url).pathname;
    const body = routes[path];
    if (body === undefined) return new Response("{}", { status: 404 });
    return new Response(JSON.stringify(body), { status: 200 });
  };
}

describe("planProgress", () => {
  it("day 1 is phase 1", () => {
    const p = planProgress(new Date("2026-12-25T10:00:00+08:00"));
    expect(p.day).toBe(1);
    expect(p.phase).toBe(1);
  });
  it("day 45 is phase 2", () => {
    const p = planProgress(new Date("2027-02-07T10:00:00+08:00"));
    expect(p.phase).toBe(2);
  });
});

describe("GitHubClient.repoSummary", () => {
  it("maps PRs and CI status", async () => {
    const client = new GitHubClient("token", fakeFetch({
      "/repos/o/r/pulls": [{
        number: 12, title: "feat: x", html_url: "https://example.com/12",
        state: "open", draft: false, updated_at: "2026-12-25T00:00:00Z",
        head: { ref: "feat/x", sha: "abc" }, base: { ref: "main" }
      }],
      "/repos/o/r/commits/abc/check-runs": {
        check_runs: [{ status: "completed", conclusion: "failure" }]
      }
    }) as any);
    const summary = await client.repoSummary("o", "r");
    expect(summary.openPullRequests).toHaveLength(1);
    expect(summary.openPullRequests[0].ci).toBe("failure");
    expect(summary.openPullRequests[0].number).toBe(12);
  });

  it.each(["timed_out", "cancelled", "action_required", "startup_failure"])(
    "does not report %s checks as success",
    async (conclusion) => {
      const client = new GitHubClient("token", fakeFetch({
        "/repos/o/r/pulls": [{
          number: 13, title: "feat: y", html_url: "https://example.com/13",
          state: "open", draft: false, updated_at: "2026-12-25T00:00:00Z",
          head: { ref: "feat/y", sha: "def" }, base: { ref: "main" }
        }],
        "/repos/o/r/commits/def/check-runs": {
          total_count: 1,
          check_runs: [{ status: "completed", conclusion }]
        }
      }) as any);
      const summary = await client.repoSummary("o", "r");
      expect(summary.openPullRequests[0].ci).toBe("failure");
    }
  );

  it("fetches later check-run pages before aggregating CI", async () => {
    const pages: Record<string, unknown> = {
      "1": { total_count: 2, check_runs: [{ status: "completed", conclusion: "success" }] },
      "2": { total_count: 2, check_runs: [{ status: "completed", conclusion: "failure" }] }
    };
    const fetchFn = async (url: string) => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith("/pulls")) {
        return new Response(JSON.stringify([{
          number: 14, title: "feat: z", html_url: "https://example.com/14",
          state: "open", draft: false, updated_at: "2026-12-25T00:00:00Z",
          head: { ref: "feat/z", sha: "ghi" }, base: { ref: "main" }
        }]), { status: 200 });
      }
      return new Response(JSON.stringify(pages[parsed.searchParams.get("page") ?? "1"]), { status: 200 });
    };
    const client = new GitHubClient("token", fetchFn as any);
    const summary = await client.repoSummary("o", "r");
    expect(summary.openPullRequests[0].ci).toBe("failure");
  });
});

describe("GitHubClient.repoSummary PR pagination", () => {
  it("fetches later open-PR pages instead of truncating", async () => {
    const mkPr = (n: number) => ({
      number: n, title: `pr ${n}`, html_url: `https://example.com/${n}`,
      state: "open", draft: false, updated_at: "2026-12-25T00:00:00Z",
      head: { ref: `feat/${n}`, sha: `sha${n}` }, base: { ref: "main" }
    });
    const fetchFn = async (url: string) => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith("/pulls")) {
        const page = parsed.searchParams.get("page");
        const body = page === "2" ? [mkPr(101)] : Array.from({ length: 100 }, (_, i) => mkPr(i + 1));
        return new Response(JSON.stringify(body), { status: 200 });
      }
      return new Response(JSON.stringify({ total_count: 0, check_runs: [] }), { status: 200 });
    };
    const client = new GitHubClient("token", fetchFn as any);
    const summary = await client.repoSummary("o", "r");
    expect(summary.openPullRequests).toHaveLength(101);
    expect(summary.openPullRequests[100].number).toBe(101);
  });
});

describe("handle malformed request target", () => {
  it("returns 400 instead of throwing on unparseable URL", async () => {
    let status = 0; let payload = "";
    const req: any = { method: "GET", url: "http://[", headers: {} };
    const res: any = {
      writeHead: (s: number) => { status = s; },
      end: (p: string) => { payload = p; }
    };
    await expect(handle(req, res)).resolves.toBeUndefined();
    expect(status).toBe(400);
    expect(JSON.parse(payload).error).toBe("bad_request_target");
  });
  it("still serves /health", async () => {
    let status = 0;
    const req: any = { method: "GET", url: "/health", headers: {} };
    const res: any = { writeHead: (s: number) => { status = s; }, end: () => {} };
    await handle(req, res);
    expect(status).toBe(200);
  });
});
