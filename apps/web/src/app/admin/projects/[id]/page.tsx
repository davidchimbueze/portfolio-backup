'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { AdminProjectDetailDTO, ProjectVisibility } from '@portfolio/shared';
import { BranchSelector } from '@/components/BranchSelector';
import { VisibilityToggle } from '@/components/VisibilityToggle';
import { apiProxyFetch } from '@/lib/api';

export default function AdminProjectEditorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<AdminProjectDetailDTO | null>(null);
  const [availableBranches, setAvailableBranches] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [techStackText, setTechStackText] = useState('');
  const [visibility, setVisibility] = useState<ProjectVisibility>('private');
  const [trackedBranches, setTrackedBranches] = useState<string[]>(['main']);
  const [retentionLimit, setRetentionLimit] = useState(10);
  const [altText, setAltText] = useState('');
  const [isPublicCover, setIsPublicCover] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    try {
      const data = await apiProxyFetch<AdminProjectDetailDTO>(`admin/projects/${id}`);
      setDetail(data);
      setTitle(data.project.title);
      setSummary(data.project.summary);
      setContentMd(data.project.contentMd);
      setTechStackText(data.project.techStack.join(', '));
      setVisibility(data.project.visibility);
      setTrackedBranches(data.project.trackedBranches);
      setRetentionLimit(data.project.retentionLimit);
      setAvailableBranches(data.project.trackedBranches);

      apiProxyFetch<{ branches: string[] }>(
        `admin/github/branches?repoFullName=${encodeURIComponent(data.project.githubFullName)}`
      )
        .then((b) => setAvailableBranches(b.branches))
        .catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load project');
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      await apiProxyFetch(`admin/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          summary,
          contentMd,
          techStack: techStackText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          visibility,
          trackedBranches,
          retentionLimit: Number(retentionLimit),
        }),
      });
      setStatusMsg('Project saved and public manifest updated.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const presign = await apiProxyFetch<{ uploadUrl: string; objectKey: string; assetId: string }>(
        `admin/projects/${id}/media/presign`,
        {
          method: 'POST',
          body: JSON.stringify({
            filename: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            altText,
            isPublicCover,
          }),
        }
      );

      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Direct storage upload failed');
      }

      await apiProxyFetch(`admin/projects/${id}/media`, {
        method: 'POST',
        body: JSON.stringify({
          assetId: presign.assetId,
          objectKey: presign.objectKey,
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          altText,
          isPublicCover,
        }),
      });
      setAltText('');
      setStatusMsg('Media uploaded.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media upload failed');
    }
  };

  const handleDeleteProject = async () => {
    if (!confirm('Disconnect repository and delete all stored backups and media?')) return;
    await apiProxyFetch(`admin/projects/${id}`, { method: 'DELETE' });
    router.push('/admin');
  };

  if (!detail) {
    return (
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-12 text-sm text-gray-600">
        {error ? error : 'Loading project…'}
      </main>
    );
  }

  return (
    <main id="main-content" className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <Link href="/admin" className="text-sm text-blue-700 hover:underline">
            ← Back to Dashboard
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">{detail.project.title}</h1>
        </div>
        <VisibilityToggle value={visibility} onChange={setVisibility} />
      </div>

      {error && <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {statusMsg && <div className="rounded bg-emerald-50 p-3 text-sm text-emerald-900">{statusMsg}</div>}

      <form onSubmit={handleSave} className="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-gray-800">Title</label>
          <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label htmlFor="summary" className="block text-sm font-medium text-gray-800">Summary</label>
          <input id="summary" value={summary} onChange={(e) => setSummary(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label htmlFor="tech" className="block text-sm font-medium text-gray-800">Tech Stack (comma-separated)</label>
          <input id="tech" value={techStackText} onChange={(e) => setTechStackText(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label htmlFor="content" className="block text-sm font-medium text-gray-800">Case Study (Markdown)</label>
          <textarea id="content" rows={8} value={contentMd} onChange={(e) => setContentMd(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <span className="mb-2 block text-sm font-medium text-gray-800">Tracked Branches</span>
          <BranchSelector availableBranches={availableBranches} selectedBranches={trackedBranches} onChange={setTrackedBranches} />
        </div>
        <div>
          <label htmlFor="retention" className="block text-sm font-medium text-gray-800">Snapshot Retention Limit</label>
          <input id="retention" type="number" min={1} max={50} value={retentionLimit} onChange={(e) => setRetentionLimit(Number(e.target.value))} className="mt-1 w-32 rounded border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <div className="flex justify-between pt-2">
          <button type="submit" className="min-h-[44px] rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800">
            Save Changes
          </button>
          <button type="button" onClick={handleDeleteProject} className="min-h-[44px] rounded border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50">
            Disconnect & Delete Backups
          </button>
        </div>
      </form>

      <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">Project Media</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1">
            <label htmlFor="alt-text" className="block text-xs font-medium text-gray-700">Alt Text (required for public accessibility)</label>
            <input id="alt-text" value={altText} onChange={(e) => setAltText(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" />
          </div>
          <label className="inline-flex min-h-[44px] items-center gap-2 text-sm">
            <input type="checkbox" checked={isPublicCover} onChange={(e) => setIsPublicCover(e.target.checked)} />
            Cover image
          </label>
          <input type="file" onChange={handleFileUpload} className="text-sm" />
        </div>
        <ul className="divide-y divide-gray-200 text-sm">
          {detail.mediaAssets.map((a) => (
            <li key={a.id} className="flex items-center justify-between py-2">
              <span>{a.filename} ({a.altText || 'no alt text'})</span>
              <button
                type="button"
                onClick={() => apiProxyFetch(`admin/media/${a.id}`, { method: 'DELETE' }).then(loadDetail)}
                className="min-h-[44px] px-2 text-xs text-red-700 hover:underline"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">Backup Snapshots</h2>
        <ul className="divide-y divide-gray-200 text-sm">
          {detail.snapshots.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <span className="font-medium">{s.status}</span> · {s.triggerSource} · {new Date(s.createdAt).toLocaleString()}
                <div className="text-xs text-gray-500">
                  {Object.entries(s.branchRefs).map(([b, sha]) => `${b}: ${sha.slice(0, 8)}`).join(', ')}
                </div>
              </div>
              {s.status === 'completed' && s.bundleObjectKey && (
                <button
                  type="button"
                  onClick={async () => {
                    const { downloadUrl } = await apiProxyFetch<{ downloadUrl: string }>(`admin/snapshots/${s.id}/download`);
                    window.open(downloadUrl, '_blank', 'noopener,noreferrer');
                  }}
                  className="min-h-[44px] rounded border border-gray-300 px-3 py-1 text-xs font-medium hover:bg-gray-100"
                >
                  Download Bundle
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
