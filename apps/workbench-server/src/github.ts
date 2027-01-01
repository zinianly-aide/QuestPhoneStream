export interface PullRequestSummary {
  repo: string;
  number: number;
  title: string;
  url: string;
  state: string;
  draft: boolean;
  headRef: string;
  baseRef: string;
  updatedAt: string;
  ci: "success" | "failure" | "pending" | "none";
}

export interface RepoSummary {
  repo: string;
  openPullRequests: PullRequestSummary[];
}

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

const API = "https://api.github.com";

export class GitHubClient {
  constructor(
    private readonly token: string,
    private readonly fetchFn: FetchFn = fetch
  ) {}

  private async request(path: string, init: RequestInit = {}): Promise<any> {
    const res = await this.fetchFn(`${API}${path}`, {
      ...init,
      headers: {
        Accept: "application/vnd.github+json",
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...(init.headers ?? {})
      }
    });
    if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
    return res.json();
  }

  async repoSummary(owner: string, repo: string): Promise<RepoSummary> {
    // Follow pagination: repos with more than one page of open PRs must
    // not silently lose the older ones (and their CI states).
    const prs: any[] = [];
    for (let page = 1; ; page++) {
      const batch = await this.request(
        `/repos/${owner}/${repo}/pulls?state=open&per_page=100&page=${page}`
      );
      if (!Array.isArray(batch) || batch.length === 0) break;
      prs.push(...batch);
      if (batch.length < 100) break;
    }
    const summaries: PullRequestSummary[] = [];
    for (const pr of prs) {
      summaries.push({
        repo,
        number: pr.number,
        title: pr.title,
        url: pr.html_url,
        state: pr.state,
        draft: Boolean(pr.draft),
        headRef: pr.head?.ref ?? "",
        baseRef: pr.base?.ref ?? "",
        updatedAt: pr.updated_at,
        ci: await this.ciStatus(owner, repo, pr.head?.sha)
      });
    }
    return { repo, openPullRequests: summaries };
  }

  private async ciStatus(owner: string, repo: string, sha?: string): Promise<PullRequestSummary["ci"]> {
    if (!sha) return "none";
    try {
      // Follow pagination: a failing or running check beyond the first
      // page must not be hidden behind a page of passing checks.
      const runs: any[] = [];
      for (let page = 1; ; page++) {
        const data = await this.request(
          `/repos/${owner}/${repo}/commits/${sha}/check-runs?per_page=100&page=${page}`
        );
        const batch = data.check_runs ?? [];
        runs.push(...batch);
        const total = typeof data.total_count === "number" ? data.total_count : runs.length;
        if (batch.length === 0 || runs.length >= total) break;
      }
      if (runs.length === 0) return "none";
      // Only success / neutral / skipped count as passing. Everything else
      // (failure, timed_out, cancelled, action_required, startup_failure,
      // stale, ...) means CI did not pass and must not read as success.
      const passing = new Set(["success", "neutral", "skipped"]);
      if (runs.some((r: any) => r.status === "completed" && !passing.has(r.conclusion))) {
        return "failure";
      }
      if (runs.some((r: any) => r.status !== "completed")) return "pending";
      return "success";
    } catch {
      return "none";
    }
  }

  async mergePullRequest(owner: string, repo: string, number: number): Promise<{ merged: boolean; sha?: string }> {
    const data = await this.request(`/repos/${owner}/${repo}/pulls/${number}/merge`, {
      method: "PUT",
      body: JSON.stringify({ merge_method: "squash" })
    });
    return { merged: Boolean(data.merged), sha: data.sha };
  }

  async commentOnPullRequest(owner: string, repo: string, number: number, body: string): Promise<{ url: string }> {
    const data = await this.request(`/repos/${owner}/${repo}/issues/${number}/comments`, {
      method: "POST",
      body: JSON.stringify({ body })
    });
    return { url: data.html_url };
  }
}
