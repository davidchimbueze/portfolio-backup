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
    const data = (await res.json()) as { token: string };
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
}
