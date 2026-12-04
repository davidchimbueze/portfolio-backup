'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { SiteSettingsDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

export default function AdminSettingsPage() {
  const [ownerName, setOwnerName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bioMd, setBioMd] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [contactLinksJson, setContactLinksJson] = useState('[]');
  const [installationId, setInstallationId] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiProxyFetch<SiteSettingsDTO & { githubInstallationId: number | null }>('admin/settings')
      .then((data) => {
        setOwnerName(data.ownerName);
        setHeadline(data.headline);
        setBioMd(data.bioMd);
        setSkillsText(data.skills.join(', '));
        setContactLinksJson(JSON.stringify(data.contactLinks, null, 2));
        setInstallationId(data.githubInstallationId ? String(data.githubInstallationId) : '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load settings'));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    setError(null);
    try {
      const contactLinks = JSON.parse(contactLinksJson);
      await apiProxyFetch('admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ownerName,
          headline,
          bioMd,
          skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
          contactLinks,
          githubInstallationId: installationId ? Number(installationId) : null,
        }),
      });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    }
  };

  return (
    <main id="main-content" className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div className="border-b border-gray-200 pb-4">
        <Link href="/admin" className="text-sm text-blue-700 hover:underline">
          ← Back to Dashboard
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">Site Profile & GitHub App Settings</h1>
      </div>

      {error && <div role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {saved && <div className="rounded bg-emerald-50 p-3 text-sm text-emerald-900">Settings saved and public manifest updated.</div>}

      <form onSubmit={handleSave} className="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
        <div>
          <label htmlFor="ownerName" className="block text-sm font-medium text-gray-800">Owner Name</label>
          <input id="ownerName" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label htmlFor="headline" className="block text-sm font-medium text-gray-800">Headline</label>
          <input id="headline" value={headline} onChange={(e) => setHeadline(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label htmlFor="bio" className="block text-sm font-medium text-gray-800">Bio (Markdown)</label>
          <textarea id="bio" rows={5} value={bioMd} onChange={(e) => setBioMd(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label htmlFor="skills" className="block text-sm font-medium text-gray-800">Skills (comma-separated)</label>
          <input id="skills" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label htmlFor="links" className="block text-sm font-medium text-gray-800">Contact Links (JSON array of &#123; label, url &#125;)</label>
          <textarea id="links" rows={4} value={contactLinksJson} onChange={(e) => setContactLinksJson(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2 font-mono text-sm" />
        </div>
        <div>
          <label htmlFor="installId" className="block text-sm font-medium text-gray-800">GitHub App Installation ID</label>
          <input id="installId" value={installationId} onChange={(e) => setInstallationId(e.target.value)} className="mt-1 w-64 rounded border border-gray-300 px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="min-h-[44px] rounded bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800">
          Save Settings
        </button>
      </form>
    </main>
  );
}
