import crypto from 'node:crypto';
import type { GitHubRepoDTO } from '@portfolio/shared';

export interface GitHubAppConfig {
  appId: string;
  privateKey: string;
}

export function loadGitHubAppConfigFromEnv(): GitHubAppConfig {
  const rawKey = (process.env.GITHUB_APP_PRIVATE_KEY ?? '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n');
  return {
    appId: (process.env.GITHUB_APP_ID ?? '').trim(),
    privateKey: rawKey,
  };
}

/** Creates an RS256 JWT for GitHub App authentication (10-minute lifetime). */
export function createGitHubAppJwt(appId: string, privateKeyPem: string): string {
  if (!appId || !privateKeyPem) {
    throw new Error('GITHUB_APP_ID or GITHUB_APP_PRIVATE_KEY is missing');
  }
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iat: now - 60,
      exp: now + 540,
      iss: appId,
    })
  ).toString('base64url');
  const unsigned = `${header}.${payload}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), privateKeyPem).toString('base64url');
  return `${unsigned}.${signature}`;
}

export interface BranchHeadInfo {
  branches: string[];
  defaultBranch: string;
  heads: Record<string, string>;
  rateLimitRemaining: number | null;
  retryAfterSeconds: number | null;
}

export class GitHubAppClient {
  private readonly config: GitHubAppConfig;
  private readonly tokenCache = new Map<number, { token: string; expiresAtMs: number }>();

  constructor(config: GitHubAppConfig = loadGitHubAppConfigFromEnv()) {
    this.config = config;
  }

  private getJwt(): string {
    return createGitHubAppJwt(this.config.appId, this.config.privateKey);
  }

  public async discoverInstallationId(): Promise<number | null> {
    const res = await fetch('https://api.github.com/app/installations', {
      headers: {
        Authorization: `Bearer ${this.getJwt()}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'portfolio-backup-app',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub installations lookup failed: ${res.status}`);
    }
    const data = (await res.json()) as Array<{ id: number }>;
    return data[0]?.id ?? null;
  }

  public async mintInstallationToken(installationId: number): Promise<string> {
    const cached = this.tokenCache.get(installationId);
    if (cached && cached.expiresAtMs - Date.now() > 5 * 60 * 1000) {
      return cached.token;
    }

    const res = await fetch(`https://api.github.com/app/installations/${installationId}/access_tokens`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.getJwt()}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'portfolio-backup-app',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub installation token mint failed: ${res.status}`);
    }
    const data = (await res.json()) as { token: string; expires_at?: string };
    const expiresAtMs = data.expires_at ? Date.parse(data.expires_at) : Date.now() + 55 * 60 * 1000;
    this.tokenCache.set(installationId, { token: data.token, expiresAtMs });
    return data.token;
  }

  public async listInstallationRepos(installationId: number): Promise<GitHubRepoDTO[]> {
    const token = await this.mintInstallationToken(installationId);
    const res = await fetch('https://api.github.com/installation/repositories?per_page=100', {
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'portfolio-backup-app',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub repo list failed: ${res.status}`);
    }
    const data = (await res.json()) as {
      repositories: Array<{
        id: number;
        full_name: string;
        name: string;
        private: boolean;
        default_branch: string;
        size: number;
      }>;
    };
    return data.repositories.map((repo) => ({
      id: repo.id,
      fullName: repo.full_name,
      name: repo.name,
      private: repo.private,
      defaultBranch: repo.default_branch,
      sizeKb: repo.size,
    }));
  }

  public async getRepoSizeKb(installationId: number, repoFullName: string): Promise<number> {
    const token = await this.mintInstallationToken(installationId);
    const res = await fetch(`https://api.github.com/repos/${repoFullName}`, {
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'portfolio-backup-app',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub repo metadata failed: ${res.status}`);
    }
    const data = (await res.json()) as { size: number };
    return data.size;
  }

  public async listRepoBranches(installationId: number, repoFullName: string): Promise<BranchHeadInfo> {
    const token = await this.mintInstallationToken(installationId);
    const [repoRes, branchesRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${repoFullName}`, {
        headers: {
          Authorization: `token ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'portfolio-backup-app',
        },
      }),
      fetch(`https://api.github.com/repos/${repoFullName}/branches?per_page=100`, {
        headers: {
          Authorization: `token ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'portfolio-backup-app',
        },
      }),
    ]);

    const rateLimitHeader = branchesRes.headers.get('x-ratelimit-remaining');
    const retryAfterHeader = branchesRes.headers.get('retry-after');
    const rateLimitRemaining = rateLimitHeader ? Number(rateLimitHeader) : null;
    const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : null;

    if (!repoRes.ok || !branchesRes.ok) {
      throw new Error(`GitHub branches fetch failed: repo=${repoRes.status} branches=${branchesRes.status}`);
    }

    const repoData = (await repoRes.json()) as { default_branch: string };
    const branchesData = (await branchesRes.json()) as Array<{
      name: string;
      commit: { sha: string };
    }>;

    const heads: Record<string, string> = {};
    for (const b of branchesData) {
      heads[b.name] = b.commit.sha;
    }

    return {
      branches: branchesData.map((b) => b.name),
      defaultBranch: repoData.default_branch,
      heads,
      rateLimitRemaining,
      retryAfterSeconds,
    };
  }

  public async fetchRepoDetailsAndFiles(
    installationId: number,
    repoFullName: string
  ): Promise<{
    description: string;
    homepage: string;
    topics: string[];
    languages: Record<string, number>;
    stars: number;
    forks: number;
    license: string;
    isPrivate: boolean;
    defaultBranch: string;
    createdAt: string;
    pushedAt: string;
    readmeMd: string;
    manifests: Record<string, string>;
    token: string;
  }> {
    const token = await this.mintInstallationToken(installationId);
    const headers = {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'portfolio-backup-app',
    };

    const [repoRes, langRes, readmeRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${repoFullName}`, { headers }),
      fetch(`https://api.github.com/repos/${repoFullName}/languages`, { headers }),
      fetch(`https://api.github.com/repos/${repoFullName}/readme`, { headers }),
    ]);

    if (!repoRes.ok) {
      throw new Error(`GitHub repo fetch failed: ${repoRes.status}`);
    }

    const repoData = (await repoRes.json()) as {
      description?: string | null;
      homepage?: string | null;
      topics?: string[];
      stargazers_count?: number;
      forks_count?: number;
      license?: { spdx_id?: string | null } | null;
      private: boolean;
      default_branch: string;
      created_at: string;
      pushed_at: string;
    };

    const languages = langRes.ok ? ((await langRes.json()) as Record<string, number>) : {};

    let readmeMd = '';
    if (readmeRes.ok) {
      const rJson = (await readmeRes.json()) as { content?: string; encoding?: string };
      if (rJson.content && rJson.encoding === 'base64') {
        readmeMd = Buffer.from(rJson.content, 'base64').toString('utf8');
      }
    }

    const manifestNames = ['package.json', 'requirements.txt', 'pyproject.toml', 'go.mod', 'Cargo.toml', 'Dockerfile'];
    const manifests: Record<string, string> = {};
    await Promise.all(
      manifestNames.map(async (name) => {
        const res = await fetch(`https://api.github.com/repos/${repoFullName}/contents/${name}`, { headers });
        if (res.ok) {
          const json = (await res.json()) as { content?: string; encoding?: string };
          if (json.content && json.encoding === 'base64') {
            manifests[name] = Buffer.from(json.content, 'base64').toString('utf8');
          }
        }
      })
    );

    return {
      description: repoData.description ?? '',
      homepage: repoData.homepage ?? '',
      topics: repoData.topics ?? [],
      languages,
      stars: repoData.stargazers_count ?? 0,
      forks: repoData.forks_count ?? 0,
      license: repoData.license?.spdx_id ?? '',
      isPrivate: repoData.private,
      defaultBranch: repoData.default_branch,
      createdAt: repoData.created_at,
      pushedAt: repoData.pushed_at,
      readmeMd,
      manifests,
      token,
    };
  }

  /**
   * Lists recent GitHub App webhook deliveries and replays failed deliveries from the last 24 hours
   * (useful when Render Free tier was asleep or restarting during a push).
   */
  public async replayFailedDeliveries(replayedIds: Set<number>): Promise<number> {
    if (!this.config.appId || !this.config.privateKey) return 0;

    const res = await fetch('https://api.github.com/app/hook/deliveries?per_page=30', {
      headers: {
        Authorization: `Bearer ${this.getJwt()}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'portfolio-backup-app',
      },
    });
    if (!res.ok) return 0;

    const deliveries = (await res.json()) as Array<{
      id: number;
      delivered_at: string;
      status_code: number;
      event: string;
    }>;

    const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
    const failed = deliveries
      .filter(
        (d) =>
          !replayedIds.has(d.id) &&
          (d.status_code === 0 || d.status_code >= 500 || d.status_code === 408) &&
          Date.parse(d.delivered_at) >= cutoffMs
      )
      .slice(0, 10);

    let replayed = 0;
    for (const delivery of failed) {
      replayedIds.add(delivery.id);
      const attemptRes = await fetch(`https://api.github.com/app/hook/deliveries/${delivery.id}/attempts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.getJwt()}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'portfolio-backup-app',
        },
      });
      if (attemptRes.ok || attemptRes.status === 202) {
        replayed += 1;
      }
    }
    return replayed;
  }
}
