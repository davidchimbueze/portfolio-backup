import crypto from 'node:crypto';
import {
  MAX_MEDIA_SIZE_BYTES,
  type GitHubContentEntryDTO,
  type GitHubImageEntryDTO,
  type GitHubRepoDTO,
} from '@portfolio/shared';

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
};

export function imageMimeForRepoPath(filePath: string): string | null {
  const dot = filePath.lastIndexOf('.');
  if (dot < 0) return null;
  return IMAGE_MIME_BY_EXT[filePath.slice(dot).toLowerCase()] ?? null;
}

interface GitHubAppConfig {
  appId: string;
  privateKey: string;
}

function loadGitHubAppConfigFromEnv(): GitHubAppConfig {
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
function createGitHubAppJwt(appId: string, privateKeyPem: string): string {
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

interface BranchHeadInfo {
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

  /**
   * Lists image files in a repository tree (on `branch` or the repo default branch)
   * that match allowed portfolio image MIME types and size limits.
   */
  public async listRepoImages(
    installationId: number,
    repoFullName: string,
    branch?: string
  ): Promise<{ branch: string; images: GitHubImageEntryDTO[] }> {
    const token = await this.mintInstallationToken(installationId);
    const headers = {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'portfolio-backup-app',
    };

    let targetBranch = branch;
    if (!targetBranch) {
      const repoRes = await fetch(`https://api.github.com/repos/${repoFullName}`, { headers });
      if (!repoRes.ok) {
        throw new Error(`GitHub repo fetch failed: ${repoRes.status}`);
      }
      const repoJson = (await repoRes.json()) as { default_branch: string };
      targetBranch = repoJson.default_branch;
    }

    const treeRes = await fetch(
      `https://api.github.com/repos/${repoFullName}/git/trees/${encodeURIComponent(targetBranch)}?recursive=1`,
      { headers }
    );
    if (!treeRes.ok) {
      throw new Error(`GitHub tree fetch failed: ${treeRes.status}`);
    }

    const treeJson = (await treeRes.json()) as {
      tree?: Array<{ path?: string; type?: string; size?: number }>;
    };

    const images: GitHubImageEntryDTO[] = [];
    for (const item of treeJson.tree ?? []) {
      if (item.type !== 'blob' || !item.path) continue;
      if (item.path.includes('node_modules/') || item.path.startsWith('.git/')) continue;
      const mimeType = imageMimeForRepoPath(item.path);
      if (!mimeType) continue;
      const sizeBytes = item.size ?? 0;
      if (sizeBytes <= 0 || sizeBytes > MAX_MEDIA_SIZE_BYTES) continue;
      const filename = item.path.slice(item.path.lastIndexOf('/') + 1);
      images.push({ path: item.path, filename, mimeType, sizeBytes });
    }

    images.sort((a, b) => a.path.localeCompare(b.path));
    return { branch: targetBranch, images };
  }

  /**
   * Lists all folders and files at a directory path in a repository (on `branch`
   * or the repo default branch) so the admin can browse the entire repo tree.
   */
  public async listRepoContents(
    installationId: number,
    repoFullName: string,
    dirPath = '',
    branch?: string
  ): Promise<{ branch: string; path: string; entries: GitHubContentEntryDTO[] }> {
    const cleanPath = dirPath.replace(/^\/+|\/+$/g, '');
    if (cleanPath.includes('..') || cleanPath.includes('\\')) {
      throw new Error('Invalid repository directory path');
    }

    const token = await this.mintInstallationToken(installationId);
    const headers = {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'portfolio-backup-app',
    };

    let targetBranch = branch;
    if (!targetBranch) {
      const repoRes = await fetch(`https://api.github.com/repos/${repoFullName}`, { headers });
      if (!repoRes.ok) {
        throw new Error(`GitHub repo fetch failed: ${repoRes.status}`);
      }
      const repoJson = (await repoRes.json()) as { default_branch: string };
      targetBranch = repoJson.default_branch;
    }

    const encodedDir = cleanPath
      ? '/' + cleanPath.split('/').map(encodeURIComponent).join('/')
      : '';
    const res = await fetch(
      `https://api.github.com/repos/${repoFullName}/contents${encodedDir}?ref=${encodeURIComponent(targetBranch)}`,
      { headers }
    );
    if (!res.ok) {
      throw new Error(`GitHub contents fetch failed: ${res.status}`);
    }

    const raw = (await res.json()) as
      | Array<{ path: string; name: string; type: string; size?: number }>
      | { path: string; name: string; type: string; size?: number };

    const items = Array.isArray(raw) ? raw : [raw];
    const entries: GitHubContentEntryDTO[] = items
      .filter((item) => item.type === 'dir' || item.type === 'file')
      .map((item): GitHubContentEntryDTO => ({
        path: item.path,
        name: item.name,
        type: item.type === 'dir' ? 'dir' : 'file',
        sizeBytes: item.size ?? 0,
        mimeType: item.type === 'file' ? imageMimeForRepoPath(item.path) : null,
      }))
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    return { branch: targetBranch, path: cleanPath, entries };
  }

  /**
   * Downloads raw bytes for a single image file from a repository via the
   * authenticated GitHub App installation token.
   */
  public async downloadRepoFile(
    installationId: number,
    repoFullName: string,
    filePath: string,
    branch?: string
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string }> {
    const mimeType = imageMimeForRepoPath(filePath);
    if (!mimeType) {
      throw new Error('Unsupported image extension');
    }

    const token = await this.mintInstallationToken(installationId);
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    const query = branch ? `?ref=${encodeURIComponent(branch)}` : '';
    const res = await fetch(`https://api.github.com/repos/${repoFullName}/contents/${encodedPath}${query}`, {
      headers: {
        Authorization: `token ${token}`,
        Accept: 'application/vnd.github.raw+json',
        'User-Agent': 'portfolio-backup-app',
      },
    });
    if (!res.ok) {
      throw new Error(`GitHub file download failed: ${res.status}`);
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length === 0 || buffer.length > MAX_MEDIA_SIZE_BYTES) {
      throw new Error('Downloaded file size is invalid or exceeds limit');
    }

    const filename = filePath.slice(filePath.lastIndexOf('/') + 1);
    return { buffer, filename, mimeType };
  }
}
