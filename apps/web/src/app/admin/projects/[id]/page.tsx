'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_PROJECT_CATEGORY,
  isProjectCategory,
  PROJECT_CATEGORIES,
  type AdminProjectDetailDTO,
  type GitHubImageEntryDTO,
  type MediaFitMode,
  type MediaRole,
  type ProjectMetricDTO,
  type ProjectSectionDTO,
  type ProjectStatus,
  type ProjectVisibility,
} from '@portfolio/shared';
import { BranchSelector } from '@/components/BranchSelector';
import { GitHubMediaPickerModal } from '@/components/admin/GitHubMediaPickerModal';
import { SectionEditorModal } from '@/components/admin/SectionEditorModal';
import { SnapshotRestoreDialog, type SnapshotDownloadInfo } from '@/components/SnapshotRestoreDialog';
import { VisibilityToggle } from '@/components/VisibilityToggle';
import { apiProxyFetch } from '@/lib/api';

const CUSTOM_CATEGORY = '__custom__';

export default function AdminProjectEditorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<AdminProjectDetailDTO | null>(null);
  const [availableBranches, setAvailableBranches] = useState<string[]>([]);

  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [summary, setSummary] = useState('');
  const [categoryChoice, setCategoryChoice] = useState<string>(DEFAULT_PROJECT_CATEGORY);
  const [customCategory, setCustomCategory] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('shipped');
  const [role, setRole] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [startedOn, setStartedOn] = useState('');
  const [endedOn, setEndedOn] = useState('');
  const [featured, setFeatured] = useState(false);
  const [homeMetricsLimit, setHomeMetricsLimit] = useState(3);
  const [showRepoLink, setShowRepoLink] = useState(false);
  const [liveUrl, setLiveUrl] = useState('');
  const [demoVideoUrl, setDemoVideoUrl] = useState('');
  const [docsUrl, setDocsUrl] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [techStackText, setTechStackText] = useState('');
  const [visibility, setVisibility] = useState<ProjectVisibility>('private');
  const [trackedBranches, setTrackedBranches] = useState<string[]>(['main']);
  const [retentionLimit, setRetentionLimit] = useState(5);
  const [sections, setSections] = useState<ProjectSectionDTO[]>([]);
  const [metrics, setMetrics] = useState<ProjectMetricDTO[]>([]);
  const [dragMetricIdx, setDragMetricIdx] = useState<number | null>(null);
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);

  const moveItem = <T,>(list: T[], from: number, to: number): T[] => {
    if (to < 0 || to >= list.length || from === to) return list;
    const copy = [...list];
    const [item] = copy.splice(from, 1);
    if (item === undefined) return list;
    copy.splice(to, 0, item);
    return copy;
  };

  const [altText, setAltText] = useState('');
  const [caption, setCaption] = useState('');
  const [mediaRole, setMediaRole] = useState<MediaRole>('cover');
  const [mediaFitMode, setMediaFitMode] = useState<MediaFitMode>('auto');
  const [mediaFrameBg, setMediaFrameBg] = useState<string>('auto');
  const [isPublicCover, setIsPublicCover] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [importingPath, setImportingPath] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadInfo, setDownloadInfo] = useState<SnapshotDownloadInfo | null>(null);

  const loadDetail = useCallback(async () => {
    try {
      const data = await apiProxyFetch<AdminProjectDetailDTO>(`admin/projects/${id}`);
      setDetail(data);
      const p = data.project;
      setTitle(p.title);
      setTagline(p.tagline);
      setSummary(p.summary);
      if (isProjectCategory(p.category)) {
        setCategoryChoice(p.category);
        setCustomCategory('');
      } else {
        setCategoryChoice(CUSTOM_CATEGORY);
        setCustomCategory(p.category);
      }
      setStatus(p.status);
      setRole(p.role);
      setTeamSize(p.teamSize);
      setStartedOn(p.startedOn);
      setEndedOn(p.endedOn);
      setFeatured(p.featured);
      setHomeMetricsLimit(p.homeMetricsLimit ?? 3);
      setShowRepoLink(p.showRepoLink);
      setLiveUrl(p.liveUrl);
      setDemoVideoUrl(p.demoVideoUrl);
      setDocsUrl(p.docsUrl);
      setContentMd(p.contentMd);
      setTechStackText(p.techStack.join(', '));
      setVisibility(p.visibility);
      setTrackedBranches(p.trackedBranches);
      setRetentionLimit(p.retentionLimit);
      setSections(data.sections);
      setMetrics(data.metrics);
      setAvailableBranches(p.trackedBranches);

      apiProxyFetch<{ branches: string[] }>(
        `admin/github/branches?repoFullName=${encodeURIComponent(p.githubFullName)}`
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

  const persistProject = async () => {
    const resolvedCategory =
      categoryChoice === CUSTOM_CATEGORY ? customCategory.trim() : categoryChoice;

    if (!resolvedCategory) {
      throw new Error('Choose a category or enter a custom category name.');
    }

    await apiProxyFetch(`admin/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title,
        tagline,
        summary,
        category: resolvedCategory,
        status,
        role,
        teamSize,
        startedOn,
        endedOn,
        featured,
        homeMetricsLimit,
        showRepoLink,
        liveUrl,
        demoVideoUrl,
        docsUrl,
        contentMd,
        techStack: techStackText.split(',').map((s) => s.trim()).filter(Boolean),
        visibility,
        trackedBranches,
        retentionLimit: Number(retentionLimit),
        sections: sections.map((s, idx) => ({
          kind: s.kind,
          title: s.title,
          bodyMd: s.bodyMd,
          sortOrder: idx,
        })),
        metrics: metrics.map((m, idx) => ({
          label: m.label,
          value: m.value,
          sortOrder: idx,
        })),
      }),
    });
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      await persistProject();
      setStatusMsg('Draft saved.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handlePublish = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      // Publish the form as it stands, not the last saved revision.
      await persistProject();
      await apiProxyFetch(`admin/projects/${id}/publish`, { method: 'POST' });
      setStatusMsg('Published live to public portfolio.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publish failed');
    }
  };

  const handleUnpublish = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      await apiProxyFetch(`admin/projects/${id}/unpublish`, { method: 'POST' });
      setStatusMsg('Unpublished. The project is now draft-only.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unpublish failed');
    }
  };

  const handleRefreshFromGitHub = async () => {
    setError(null);
    setStatusMsg(null);
    try {
      await apiProxyFetch(`admin/projects/${id}/refresh`, { method: 'POST' });
      setStatusMsg('Refreshed unlocked fields from GitHub.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub refresh failed');
    }
  };

  const readImageDimensions = (file: File): Promise<{ width: number; height: number } | null> => {
    if (!file.type.startsWith('image/')) return Promise.resolve(null);
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        URL.revokeObjectURL(url);
        resolve(w > 0 && h > 0 ? { width: w, height: h } : null);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dims = await readImageDimensions(file);
      const presign = await apiProxyFetch<{ uploadUrl: string; objectKey: string; assetId: string }>(
        `admin/projects/${id}/media/presign`,
        {
          method: 'POST',
          body: JSON.stringify({
            filename: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            altText,
            caption,
            role: mediaRole,
            isPublicCover,
            width: dims?.width ?? null,
            height: dims?.height ?? null,
            fitMode: mediaFitMode,
            frameBg: mediaFrameBg,
          }),
        }
      );

      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error('Direct storage upload failed');

      await apiProxyFetch(`admin/projects/${id}/media`, {
        method: 'POST',
        body: JSON.stringify({
          assetId: presign.assetId,
          objectKey: presign.objectKey,
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          altText,
          caption,
          role: mediaRole,
          isPublicCover,
          width: dims?.width ?? null,
          height: dims?.height ?? null,
          fitMode: mediaFitMode,
          frameBg: mediaFrameBg,
        }),
      });
      setAltText('');
      setCaption('');
      setMediaFitMode('auto');
      setMediaFrameBg('auto');
      setStatusMsg('Media uploaded.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media upload failed');
    }
  };

  const handleImportRepoImage = async (entry: GitHubImageEntryDTO, branch: string) => {
    setError(null);
    setImportingPath(entry.path);
    try {
      await apiProxyFetch(`admin/projects/${id}/media/from-github`, {
        method: 'POST',
        body: JSON.stringify({
          path: entry.path,
          branch: branch || undefined,
          altText: altText.trim() || entry.filename,
          caption: caption.trim(),
          role: mediaRole,
          isPublicCover,
          fitMode: mediaFitMode,
          frameBg: mediaFrameBg,
        }),
      });
      setAltText('');
      setCaption('');
      setMediaFitMode('auto');
      setMediaFrameBg('auto');
      setPickerOpen(false);
      setStatusMsg(`Imported ${entry.filename} from GitHub (${branch || 'default'}).`);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GitHub image import failed');
    } finally {
      setImportingPath(null);
    }
  };

  const handleDeleteProject = async () => {
    if (!confirm('Disconnect repository and delete all stored backups and media?')) return;
    await apiProxyFetch(`admin/projects/${id}`, { method: 'DELETE' });
    router.push('/admin');
  };

  if (!detail) {
    return (
      <main id="main-content" className="mx-auto max-w-4xl py-12 font-mono text-xs text-console-muted">
        {error ? error : 'Loading project…'}
      </main>
    );
  }

  const missing: string[] = [];
  if (!tagline && !summary) missing.push('Tagline/Summary');
  if (detail.mediaAssets.length === 0) missing.push('Cover Image');
  if (sections.length === 0) missing.push('Case Study Sections');
  if (metrics.length === 0) missing.push('Impact Metrics');

  return (
    <main id="main-content" className="mx-auto max-w-4xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-console-line pb-4">
        <div>
          <Link href="/admin" className="font-mono text-xs text-emerald hover:underline">
            ← Back to Dashboard
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-console-text">{detail.project.title}</h1>
          <p className="font-mono text-xs text-console-dim">
            {detail.project.githubFullName} · {detail.project.publishState}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <VisibilityToggle value={visibility} onChange={setVisibility} />
          <button
            type="button"
            onClick={handleRefreshFromGitHub}
            className="min-h-[38px] rounded border border-console-line bg-console-elevated px-3 py-1.5 font-mono text-xs text-console-text hover:border-emerald/50"
          >
            Refresh from GitHub
          </button>
          <button
            type="button"
            onClick={handlePublish}
            className="min-h-[38px] rounded bg-emerald px-3.5 py-1.5 font-mono text-xs font-semibold text-console-bg hover:bg-emerald"
          >
            {detail.project.publishState === 'published' ? 'Publish changes' : 'Publish Live'}
          </button>
          {detail.project.publishState === 'published' && (
            <button
              type="button"
              onClick={handleUnpublish}
              className="min-h-[38px] rounded border border-console-line bg-console-elevated px-3 py-1.5 font-mono text-xs text-console-text hover:border-danger/50 hover:text-danger"
            >
              Unpublish
            </button>
          )}
        </div>
      </div>

      {missing.length > 0 && (
        <div className="rounded border border-amber-500/30 bg-amber-500/10 p-3 font-mono text-xs text-amber-200">
          Completeness hints — missing: {missing.join(', ')}
        </div>
      )}

      {error && <div role="alert" className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{error}</div>}
      {statusMsg && <div className="rounded border border-emerald/40 bg-emerald/10 p-3 text-sm text-emerald">{statusMsg}</div>}

      <form onSubmit={handleSaveDraft} className="space-y-6 rounded-lg border border-console-line bg-console p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="title" className="block font-mono text-xs text-console-muted">Title</label>
            <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
          </div>
          <div>
            <label htmlFor="category" className="block font-mono text-xs text-console-muted">Category</label>
            <select
              id="category"
              value={categoryChoice}
              onChange={(e) => {
                const value = e.target.value;
                setCategoryChoice(value);
                if (value !== CUSTOM_CATEGORY) setCustomCategory('');
              }}
              className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text"
            >
              {PROJECT_CATEGORIES.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              <option value={CUSTOM_CATEGORY}>Custom category…</option>
            </select>
            {categoryChoice === CUSTOM_CATEGORY && (
              <div className="mt-2">
                <label htmlFor="custom-category" className="block font-mono text-[10px] text-console-muted">
                  Custom category name
                </label>
                <input
                  id="custom-category"
                  value={customCategory}
                  maxLength={80}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="e.g. Research Prototypes"
                  className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text"
                />
              </div>
            )}
          </div>
          <div>
            <label htmlFor="role" className="block font-mono text-xs text-console-muted">Your Role</label>
            <input id="role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Lead Engineer" className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
          </div>
          <div>
            <label htmlFor="status" className="block font-mono text-xs text-console-muted">Status</label>
            <select id="status" value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)} className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text">
              <option value="shipped">shipped</option>
              <option value="in_progress">in_progress</option>
              <option value="paused">paused (shipped, inactive)</option>
              <option value="archived">archived</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="tagline" className="block font-mono text-xs text-console-muted">Tagline (One-line outcome)</label>
          <input id="tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="liveUrl" className="block font-mono text-xs text-console-muted">Live URL</label>
            <input id="liveUrl" value={liveUrl} onChange={(e) => setLiveUrl(e.target.value)} className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
          </div>
          <div>
            <label htmlFor="demoUrl" className="block font-mono text-xs text-console-muted">Demo Video URL</label>
            <input id="demoUrl" value={demoVideoUrl} onChange={(e) => setDemoVideoUrl(e.target.value)} className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
          </div>
          <div>
            <label htmlFor="docsUrl" className="block font-mono text-xs text-console-muted">Docs URL</label>
            <input id="docsUrl" value={docsUrl} onChange={(e) => setDocsUrl(e.target.value)} className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 font-mono text-xs text-console-muted">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="accent-emerald" />
            Featured in Selected Work
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={showRepoLink} onChange={(e) => setShowRepoLink(e.target.checked)} className="accent-emerald" />
            Show public GitHub repo link
          </label>
        </div>

        <div>
          <label htmlFor="tech" className="block font-mono text-xs text-console-muted">Tech Stack (comma-separated)</label>
          <input id="tech" value={techStackText} onChange={(e) => setTechStackText(e.target.value)} className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
        </div>

        {/* Impact Metrics */}
        <div className="space-y-2 border-t border-console-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold text-emerald">Impact Metrics</span>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 font-mono text-[11px] text-console-muted">
                <span>Home preview:</span>
                <select
                  aria-label="Home metrics limit"
                  value={homeMetricsLimit}
                  onChange={(e) => setHomeMetricsLimit(Number(e.target.value))}
                  className="rounded border border-console-line bg-console-input px-2 py-1 text-[11px] text-console-text"
                >
                  <option value={3}>3 metrics (default)</option>
                  <option value={4}>4 metrics</option>
                  <option value={5}>5 metrics</option>
                  <option value={6}>6 metrics</option>
                  <option value={0}>All metrics</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => setMetrics([...metrics, { id: crypto.randomUUID(), label: 'Latency', value: '<50ms', sortOrder: metrics.length }])}
                className="font-mono text-xs text-emerald hover:underline"
              >
                + Add Metric
              </button>
            </div>
          </div>
          {metrics.map((m, idx) => (
            <div
              key={m.id}
              draggable
              onDragStart={() => setDragMetricIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragMetricIdx !== null) {
                  setMetrics(moveItem(metrics, dragMetricIdx, idx));
                  setDragMetricIdx(null);
                }
              }}
              onDragEnd={() => setDragMetricIdx(null)}
              className={`flex items-center gap-2 rounded border border-transparent px-1 py-0.5 ${
                dragMetricIdx === idx ? 'opacity-50' : ''
              }`}
            >
              <span
                title="Drag to reorder"
                className="cursor-grab select-none px-1 font-mono text-xs text-console-dim active:cursor-grabbing"
              >
                ⋮⋮
              </span>
              <input
                value={m.label}
                onChange={(e) => setMetrics(metrics.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
                placeholder="Label (e.g. p95 Latency)"
                className="flex-1 rounded border border-console-line bg-console-input px-3 py-1.5 text-sm text-console-text"
              />
              <input
                value={m.value}
                onChange={(e) => setMetrics(metrics.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))}
                placeholder="Value (e.g. 40% faster)"
                className="w-40 rounded border border-console-line bg-console-input px-3 py-1.5 text-sm text-console-text"
              />
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => setMetrics(moveItem(metrics, idx, idx - 1))}
                aria-label={`Move ${m.label || 'metric'} up`}
                className="rounded border border-console-line px-2 py-1 font-mono text-xs text-console-muted hover:text-console-text disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={idx === metrics.length - 1}
                onClick={() => setMetrics(moveItem(metrics, idx, idx + 1))}
                aria-label={`Move ${m.label || 'metric'} down`}
                className="rounded border border-console-line px-2 py-1 font-mono text-xs text-console-muted hover:text-console-text disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => setMetrics(metrics.filter((_, i) => i !== idx))}
                className="px-2 font-mono text-xs text-danger"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        {/* Case Study Sections */}
        <div className="space-y-2.5 border-t border-console-line pt-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-mono text-xs font-semibold text-emerald">Case Study Sections</span>
              <p className="font-mono text-[10px] text-console-dim">
                Click any section to open the full Markdown &amp; Preview editor. Drag ⋮⋮ or use ↑ / ↓ to reorder.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const newId = crypto.randomUUID();
                setSections([
                  ...sections,
                  { id: newId, kind: 'problem', title: 'New Section', bodyMd: '', sortOrder: sections.length },
                ]);
                setEditingSectionId(newId);
              }}
              className="font-mono text-xs text-emerald hover:underline"
            >
              + Add Section
            </button>
          </div>
          {sections.length === 0 ? (
            <p className="rounded border border-dashed border-console-line px-4 py-6 text-center font-mono text-xs text-console-dim">
              No case study sections yet. Click + Add Section to create one.
            </p>
          ) : (
            sections.map((sec, idx) => {
              const words = sec.bodyMd.trim() ? sec.bodyMd.trim().split(/\s+/).length : 0;
              const preview = sec.bodyMd.replace(/\s+/g, ' ').trim();
              return (
                <div
                  key={sec.id}
                  draggable
                  onDragStart={() => setDragSectionIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragSectionIdx !== null) {
                      setSections(moveItem(sections, dragSectionIdx, idx));
                      setDragSectionIdx(null);
                    }
                  }}
                  onDragEnd={() => setDragSectionIdx(null)}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded border border-console-line bg-console-input px-3 py-2.5 transition-colors hover:border-emerald/40 ${
                    dragSectionIdx === idx ? 'opacity-50' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      title="Drag to reorder"
                      className="cursor-grab select-none px-1 font-mono text-xs text-console-dim active:cursor-grabbing"
                    >
                      ⋮⋮
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingSectionId(sec.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span className="shrink-0 rounded border border-console-line bg-console px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-emerald">
                        {sec.kind}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-console-text">
                          {sec.title || 'Untitled section'}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-console-dim">
                          {preview || 'Empty section — click to write'}
                        </span>
                      </span>
                    </button>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="mr-1 font-mono text-[10px] text-console-dim">{words}w</span>
                    <button
                      type="button"
                      onClick={() => setEditingSectionId(sec.id)}
                      className="rounded border border-emerald/40 bg-emerald/15 px-2.5 py-1 font-mono text-[11px] text-emerald hover:bg-emerald/25"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => setSections(moveItem(sections, idx, idx - 1))}
                      aria-label={`Move ${sec.title || 'section'} up`}
                      className="rounded border border-console-line px-2 py-1 font-mono text-xs text-console-muted hover:text-console-text disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === sections.length - 1}
                      onClick={() => setSections(moveItem(sections, idx, idx + 1))}
                      aria-label={`Move ${sec.title || 'section'} down`}
                      className="rounded border border-console-line px-2 py-1 font-mono text-xs text-console-muted hover:text-console-text disabled:opacity-30"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => setSections(sections.filter((_, i) => i !== idx))}
                      className="px-2 font-mono text-xs text-danger"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-console-line pt-4">
          <span className="mb-2 block font-mono text-xs text-console-muted">Tracked Branches</span>
          <BranchSelector availableBranches={availableBranches} selectedBranches={trackedBranches} onChange={setTrackedBranches} />
        </div>

        <div className="border-t border-console-line pt-4">
          <label htmlFor="retention-limit" className="mb-2 block font-mono text-xs text-console-muted">
            Snapshots kept
          </label>
          <select
            id="retention-limit"
            value={retentionLimit}
            onChange={(e) => setRetentionLimit(Number(e.target.value))}
            className="min-h-[38px] rounded border border-console-line bg-console px-2.5 py-1.5 font-mono text-xs text-console-text"
          >
            {[3, 5, 10, 25].map((value) => (
              <option key={value} value={value}>
                {value} snapshots
              </option>
            ))}
          </select>
          <p className="mt-2 font-mono text-[10px] text-console-dim">
            Newest {retentionLimit} distinct states are kept. The oldest is removed when the next snapshot arrives.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button type="submit" className="min-h-[42px] rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg hover:bg-emerald">
            Save Draft
          </button>
          <button type="button" onClick={handleDeleteProject} className="min-h-[42px] rounded border border-danger/40 px-4 py-2 font-mono text-xs font-medium text-danger hover:bg-danger/10">
            Delete Repo & Backups
          </button>
        </div>
      </form>

      {/* Media Manager */}
      <section className="space-y-4 rounded-lg border border-console-line bg-console p-6">
        <h2 className="text-base font-semibold text-console-text">Project Media</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input value={altText} onChange={(e) => setAltText(e.target.value)} placeholder="Alt text (required)" className="rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
          <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption (optional)" className="rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text" />
          <select value={mediaRole} onChange={(e) => setMediaRole(e.target.value as MediaRole)} aria-label="Media role" className="rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text">
            <option value="cover">cover</option>
            <option value="gallery">gallery</option>
            <option value="architecture">architecture</option>
          </select>
          <select value={mediaFitMode} onChange={(e) => setMediaFitMode(e.target.value as MediaFitMode)} aria-label="Fit mode" className="rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text">
            <option value="auto">fit: auto</option>
            <option value="cover">fit: cover</option>
            <option value="contain">fit: contain</option>
            <option value="natural">fit: natural</option>
          </select>
          <select value={mediaFrameBg} onChange={(e) => setMediaFrameBg(e.target.value)} aria-label="Frame backdrop" className="rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text">
            <option value="auto">bg: auto</option>
            <option value="surface">bg: surface</option>
            <option value="white">bg: white</option>
            <option value="dark">bg: dark</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 font-mono text-xs text-console-muted">
            <input type="checkbox" checked={isPublicCover} onChange={(e) => setIsPublicCover(e.target.checked)} className="accent-emerald" />
            Set as public cover
          </label>
          <input
            type="file"
            onChange={handleFileUpload}
            className="block cursor-pointer font-mono text-xs text-console-muted file:mr-4 file:cursor-pointer file:rounded-[2px] file:border file:border-emerald/40 file:bg-emerald/15 file:px-4 file:py-2 file:font-mono file:text-[11px] file:font-semibold file:uppercase file:tracking-[0.1em] file:text-emerald file:transition-colors hover:file:border-emerald hover:file:bg-emerald/25"
          />
          {detail.project.githubFullName && (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="rounded-[2px] border border-console-line bg-console-elevated px-3 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-console-text transition-colors hover:border-emerald/50"
            >
              Pick from GitHub repo
            </button>
          )}
        </div>
        {detail.project.githubFullName && (
          <GitHubMediaPickerModal
            open={pickerOpen}
            projectId={id}
            repoFullName={detail.project.githubFullName}
            trackedBranches={detail.project.trackedBranches}
            importingPath={importingPath}
            onClose={() => setPickerOpen(false)}
            onImport={handleImportRepoImage}
          />
        )}
        <ul className="divide-y divide-console-line text-sm">
          {detail.mediaAssets.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 font-mono text-xs text-console-muted">
              <span>
                {a.filename} · {a.role}
                {a.width && a.height ? ` · ${a.width}×${a.height}` : ''} · {a.altText || 'no alt text'}
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={a.fitMode ?? 'auto'}
                  aria-label={`Fit mode for ${a.filename}`}
                  onChange={(e) => {
                    setError(null);
                    apiProxyFetch(`admin/projects/${id}/media/${a.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ fitMode: e.target.value }),
                    })
                      .then(() => {
                        setStatusMsg(`Updated ${a.filename} fit mode.`);
                        return loadDetail();
                      })
                      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to update fit mode'));
                  }}
                  className="rounded border border-console-line bg-console-input px-2 py-1 text-[11px] text-console-text"
                >
                  <option value="auto">fit: auto</option>
                  <option value="cover">fit: cover</option>
                  <option value="contain">fit: contain</option>
                  <option value="natural">fit: natural</option>
                </select>
                <select
                  value={a.frameBg ?? 'auto'}
                  aria-label={`Frame backdrop for ${a.filename}`}
                  onChange={(e) => {
                    setError(null);
                    apiProxyFetch(`admin/projects/${id}/media/${a.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ frameBg: e.target.value }),
                    })
                      .then(() => {
                        setStatusMsg(`Updated ${a.filename} backdrop.`);
                        return loadDetail();
                      })
                      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to update backdrop'));
                  }}
                  className="rounded border border-console-line bg-console-input px-2 py-1 text-[11px] text-console-text"
                >
                  <option value="auto">bg: auto</option>
                  <option value="surface">bg: surface</option>
                  <option value="white">bg: white</option>
                  <option value="dark">bg: dark</option>
                </select>
                <button
                  type="button"
                  onClick={() => apiProxyFetch(`admin/media/${a.id}`, { method: 'DELETE' }).then(loadDetail)}
                  className="text-danger hover:underline"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Backup Snapshots & Restore */}
      <section className="space-y-3 rounded-lg border border-console-line bg-console p-6">
        <h2 className="text-base font-semibold text-console-text">Backup Snapshots & Restore</h2>
        <ul className="divide-y divide-console-line font-mono text-xs">
          {detail.snapshots.map((s) => (
            <li key={s.id} className="space-y-1.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className={s.status === 'completed' ? 'text-emerald' : 'text-danger'}>{s.status}</span>
                  <span className="ml-2 text-console-muted">{s.triggerSource} · {new Date(s.createdAt).toLocaleString()}</span>
                </div>
                {s.status === 'completed' && s.bundleObjectKey && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const info = await apiProxyFetch<SnapshotDownloadInfo>(
                          `admin/snapshots/${s.id}/download`
                        );
                        setDownloadInfo(info);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Download failed');
                      }
                    }}
                    className="rounded border border-console-line bg-console-elevated px-3 py-1 text-console-text hover:border-emerald/50"
                  >
                    Download Bundle
                  </button>
                )}
              </div>
              <div className="text-console-dim">
                {Object.entries(s.branchRefs).map(([b, sha]) => `${b}@${sha.slice(0, 8)}`).join(', ')}
              </div>
              {s.status === 'completed' && (
                <div className="rounded bg-console-input px-2.5 py-1.5 text-[11px] text-console-muted">
                  Restore opens a short guide with the verified download link and three Git commands.
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <SnapshotRestoreDialog
        info={downloadInfo}
        repoName={detail.project.githubFullName}
        onClose={() => setDownloadInfo(null)}
      />

      <SectionEditorModal
        section={sections.find((s) => s.id === editingSectionId) ?? null}
        index={editingSectionId ? sections.findIndex((s) => s.id === editingSectionId) : null}
        onClose={() => setEditingSectionId(null)}
        onChange={(updated) =>
          setSections(sections.map((s) => (s.id === updated.id ? updated : s)))
        }
      />
    </main>
  );
}
