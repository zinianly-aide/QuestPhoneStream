import { describe, expect, it } from "vitest";
import { GitHubClient } from "../src/github.js";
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
});
