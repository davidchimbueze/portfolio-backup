'use client';

import { useEffect, useState } from 'react';
import type { SiteSettingsDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

export default function SiteIntegrationsPage() {
  const [installationId, setInstallationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiProxyFetch<SiteSettingsDTO & { githubInstallationId: number | null }>('admin/settings')
      .then((data) => {
        setInstallationId(data.githubInstallationId ? String(data.githubInstallationId) : '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load integrations'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);
    setError(null);
    const trimmed = installationId.trim();
    const parsed = trimmed ? Number(trimmed) : null;
    if (parsed !== null && (!Number.isInteger(parsed) || parsed <= 0)) {
      setError('Enter a positive whole number for the installation ID, or leave it blank.');
      return;
    }

    setSaving(true);
    try {
      await apiProxyFetch('admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ githubInstallationId: parsed }),
      });
      setMessage('GitHub connection saved. Repository lists will use the updated installation.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save GitHub connection');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="font-mono text-xs text-console-muted">Loading integrations…</p>;
  }

  return (
    <section aria-labelledby="github-app-heading" className="space-y-6 rounded-lg border border-console-line bg-console p-6">
      <div>
        <h2 id="github-app-heading" className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald">
          GitHub App Connection
        </h2>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-console-muted">
          The Installation ID links this console to your GitHub App installation. The API normally discovers it
          automatically during setup. Update it here if you reinstall the app or move to a new GitHub account.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded border border-danger/40 bg-danger/10 p-3 font-mono text-xs text-danger">
          {error}
        </p>
      )}
      {message && (
        <p className="rounded border border-emerald/40 bg-emerald/10 p-3 font-mono text-xs text-emerald">
          {message}
        </p>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="max-w-sm">
          <label htmlFor="installationId" className="block font-mono text-[10px] uppercase text-console-dim">
            GitHub App Installation ID
          </label>
          <input
            id="installationId"
            value={installationId}
            onChange={(e) => setInstallationId(e.target.value)}
            placeholder="12345678"
            inputMode="numeric"
            className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text focus:border-console-focus focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[40px] rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg transition-colors hover:bg-emerald/90 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save connection'}
        </button>
      </form>

      <div className="border-t border-console-line pt-4">
        <h3 className="font-mono text-[10px] uppercase tracking-wider text-console-text">
          Recovering a lost GitHub account or switching GitHub Apps
        </h3>
        <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-console-dim">
          If you create a brand-new GitHub App on another account, update{' '}
          <code className="text-console-muted">GITHUB_APP_ID</code>,{' '}
          <code className="text-console-muted">GITHUB_APP_PRIVATE_KEY</code>, and{' '}
          <code className="text-console-muted">GITHUB_WEBHOOK_SECRET</code> in your API host environment
          (e.g. Render), then paste the new <strong className="text-console-muted">Installation ID</strong> above.
        </p>
      </div>
    </section>
  );
}
