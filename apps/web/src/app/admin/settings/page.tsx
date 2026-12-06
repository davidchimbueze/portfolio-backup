'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AvailabilityStatus, SiteSettingsDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

export default function AdminSettingsPage() {
  const [ownerName, setOwnerName] = useState('');
  const [headline, setHeadline] = useState('');
  const [tagline, setTagline] = useState('');
  const [location, setLocation] = useState('');
  const [timezone, setTimezone] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState<AvailabilityStatus>('open');
  const [availabilityNote, setAvailabilityNote] = useState('');
  const [emailPublic, setEmailPublic] = useState('');
  const [bookingUrl, setBookingUrl] = useState('');
  const [bioMd, setBioMd] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [contactLinksJson, setContactLinksJson] = useState('[]');
  const [installationId, setInstallationId] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [mediaBusy, setMediaBusy] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const data = await apiProxyFetch<SiteSettingsDTO & { githubInstallationId: number | null }>('admin/settings');
      setOwnerName(data.ownerName);
      setHeadline(data.headline);
      setTagline(data.tagline);
      setLocation(data.location);
      setTimezone(data.timezone);
      setAvailabilityStatus(data.availabilityStatus);
      setAvailabilityNote(data.availabilityNote);
      setEmailPublic(data.emailPublic);
      setBookingUrl(data.bookingUrl);
      setBioMd(data.bioMd);
      setSkillsText(data.skills.join(', '));
      setContactLinksJson(JSON.stringify(data.contactLinks, null, 2));
      setInstallationId(data.githubInstallationId ? String(data.githubInstallationId) : '');
      setAvatarUrl(data.avatarUrl);
      setResumeUrl(data.resumeUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const uploadSiteMedia = async (kind: 'avatar' | 'resume', file: File) => {
    setMediaBusy(kind);
    setError(null);
    setSaved(false);
    try {
      const presign = await apiProxyFetch<{ uploadUrl: string; objectKey: string }>(
        'admin/site-media/presign',
        {
          method: 'POST',
          body: JSON.stringify({
            kind,
            filename: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
          }),
        }
      );

      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error('Direct storage upload failed');

      const confirmed = await apiProxyFetch<{ url: string }>('admin/site-media', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          objectKey: presign.objectKey,
          filename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
        }),
      });

      if (kind === 'avatar') setAvatarUrl(confirmed.url);
      else setResumeUrl(confirmed.url);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setMediaBusy(null);
    }
  };

  const removeSiteMedia = async (kind: 'avatar' | 'resume') => {
    if (!confirm(`Remove the ${kind === 'avatar' ? 'portrait' : 'résumé'} from the public site?`)) return;
    setMediaBusy(kind);
    setError(null);
    try {
      await apiProxyFetch(`admin/site-media/${kind}`, { method: 'DELETE' });
      if (kind === 'avatar') setAvatarUrl('');
      else setResumeUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remove failed');
    } finally {
      setMediaBusy(null);
    }
  };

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
          tagline,
          location,
          timezone,
          availabilityStatus,
          availabilityNote,
          emailPublic,
          bookingUrl,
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
    <main id="main-content" className="mx-auto max-w-3xl space-y-6">
      <header className="border-b border-[#232834] pb-4">
        <h1 className="text-2xl font-bold text-gray-50">Profile & Settings</h1>
        <p className="mt-1 font-mono text-xs text-gray-400">Configure hero identity, availability, and GitHub App ID</p>
      </header>

      {error && <div role="alert" className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
      {saved && <div className="rounded border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-300">Settings saved and public manifest updated.</div>}

      <form onSubmit={handleSave} className="space-y-4 rounded-lg border border-[#232834] bg-[#11141a] p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ownerName" className="block font-mono text-xs text-gray-300">Owner Name</label>
            <input id="ownerName" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
          </div>
          <div>
            <label htmlFor="headline" className="block font-mono text-xs text-gray-300">Role / Headline</label>
            <input id="headline" value={headline} onChange={(e) => setHeadline(e.target.value)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
          </div>
        </div>
        <div>
          <label htmlFor="tagline" className="block font-mono text-xs text-gray-300">Positioning Tagline</label>
          <input id="tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Building resilient distributed systems and AI tooling." className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="location" className="block font-mono text-xs text-gray-300">Location</label>
            <input id="location" value={location} onChange={(e) => setLocation(e.target.value)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
          </div>
          <div>
            <label htmlFor="timezone" className="block font-mono text-xs text-gray-300">Timezone</label>
            <input id="timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="UTC+1" className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
          </div>
          <div>
            <label htmlFor="availStatus" className="block font-mono text-xs text-gray-300">Availability Status</label>
            <select id="availStatus" value={availabilityStatus} onChange={(e) => setAvailabilityStatus(e.target.value as AvailabilityStatus)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100">
              <option value="open">Open to roles</option>
              <option value="limited">Limited availability</option>
              <option value="unavailable">Unavailable</option>
            </select>
          </div>
          <div>
            <label htmlFor="availNote" className="block font-mono text-xs text-gray-300">Availability Badge Note</label>
            <input id="availNote" value={availabilityNote} onChange={(e) => setAvailabilityNote(e.target.value)} placeholder="Open to AI/Backend roles" className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
          </div>
          <div>
            <label htmlFor="emailPublic" className="block font-mono text-xs text-gray-300">Public Contact Email</label>
            <input id="emailPublic" value={emailPublic} onChange={(e) => setEmailPublic(e.target.value)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
          </div>
          <div>
            <label htmlFor="bookingUrl" className="block font-mono text-xs text-gray-300">Booking URL (Cal.com)</label>
            <input id="bookingUrl" value={bookingUrl} onChange={(e) => setBookingUrl(e.target.value)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
          </div>
        </div>
        <div>
          <label htmlFor="bio" className="block font-mono text-xs text-gray-300">Bio (Markdown)</label>
          <textarea id="bio" rows={5} value={bioMd} onChange={(e) => setBioMd(e.target.value)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 font-mono text-xs text-gray-200" />
        </div>
        <div>
          <label htmlFor="skills" className="block font-mono text-xs text-gray-300">Skills (comma-separated)</label>
          <input id="skills" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
        </div>
        <div>
          <label htmlFor="links" className="block font-mono text-xs text-gray-300">Contact Links (JSON array of &#123; label, url &#125;)</label>
          <textarea id="links" rows={4} value={contactLinksJson} onChange={(e) => setContactLinksJson(e.target.value)} className="mt-1 w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 font-mono text-xs text-gray-200" />
        </div>
        <div>
          <label htmlFor="installId" className="block font-mono text-xs text-gray-300">GitHub App Installation ID</label>
          <input id="installId" value={installationId} onChange={(e) => setInstallationId(e.target.value)} className="mt-1 w-64 rounded border border-[#232834] bg-[#090b0e] px-3 py-2 font-mono text-xs text-gray-100" />
        </div>
        <button type="submit" className="min-h-[42px] rounded bg-emerald-500 px-4 py-2 font-mono text-xs font-semibold text-black hover:bg-emerald-400">
          Save Settings
        </button>
      </form>

      <section className="space-y-5 rounded-lg border border-[#232834] bg-[#11141a] p-6">
        <div>
          <h2 className="text-base font-semibold text-gray-100">Portrait &amp; résumé</h2>
          <p className="mt-1 font-mono text-xs text-gray-500">
            Public assets for the hero portrait and the contact résumé link.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="avatar-upload" className="block font-mono text-xs text-gray-300">Portrait</label>
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt="Current portrait"
                className="mt-3 aspect-[4/5] w-40 border border-[#232834] object-cover"
              />
            ) : (
              <div className="mt-3 flex aspect-[4/5] w-40 items-center justify-center border border-dashed border-[#232834] px-4 text-center font-mono text-[10px] leading-relaxed text-gray-500">
                No portrait uploaded
              </div>
            )}
            <input
              id="avatar-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              disabled={mediaBusy !== null}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadSiteMedia('avatar', file);
                e.target.value = '';
              }}
              className="mt-3 block font-mono text-xs text-gray-300"
            />
            {avatarUrl && (
              <button
                type="button"
                disabled={mediaBusy !== null}
                onClick={() => void removeSiteMedia('avatar')}
                className="mt-2 font-mono text-xs text-red-400 hover:underline disabled:opacity-50"
              >
                Remove portrait
              </button>
            )}
          </div>

          <div>
            <label htmlFor="resume-upload" className="block font-mono text-xs text-gray-300">Résumé (PDF)</label>
            <p className="mt-3 font-mono text-xs text-gray-400">
              {resumeUrl ? 'PDF uploaded and linked from the contact section.' : 'No PDF uploaded.'}
            </p>
            {resumeUrl && (
              <a
                href={resumeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block font-mono text-xs text-emerald-400 hover:underline"
              >
                Open current résumé ↗
              </a>
            )}
            <input
              id="resume-upload"
              type="file"
              accept="application/pdf"
              disabled={mediaBusy !== null}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadSiteMedia('resume', file);
                e.target.value = '';
              }}
              className="mt-3 block font-mono text-xs text-gray-300"
            />
            {resumeUrl && (
              <button
                type="button"
                disabled={mediaBusy !== null}
                onClick={() => void removeSiteMedia('resume')}
                className="mt-2 font-mono text-xs text-red-400 hover:underline disabled:opacity-50"
              >
                Remove résumé
              </button>
            )}
          </div>
        </div>

        {mediaBusy && (
          <p className="font-mono text-xs text-gray-400">Uploading {mediaBusy}…</p>
        )}
      </section>
    </main>
  );
}
