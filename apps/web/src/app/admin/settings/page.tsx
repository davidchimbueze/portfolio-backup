'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_SITE_IMAGE_SIZE_BYTES,
  MAX_SITE_RESUME_SIZE_BYTES,
} from '@portfolio/shared';
import type { AvailabilityStatus, SiteSettingsDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';
import { compressImage } from '@/lib/image-compression';

type ContactLink = SiteSettingsDTO['contactLinks'][number];
type SiteMediaKind = 'avatar' | 'resume';

const LOCATION_GROUPS: Array<{ region: string; options: string[] }> = [
  { region: 'Remote', options: ['Remote'] },
  {
    region: 'Africa',
    options: [
      'Lagos, Nigeria',
      'Abuja, Nigeria',
      'Accra, Ghana',
      'Nairobi, Kenya',
      'Kigali, Rwanda',
      'Cape Town, South Africa',
      'Johannesburg, South Africa',
      'Cairo, Egypt',
      'Casablanca, Morocco',
      'Addis Ababa, Ethiopia',
      'Dar es Salaam, Tanzania',
      'Kampala, Uganda',
      'Dakar, Senegal',
      'Abidjan, Côte d’Ivoire',
      'Douala, Cameroon',
      'Lusaka, Zambia',
      'Harare, Zimbabwe',
      'Tunis, Tunisia',
      'Algiers, Algeria',
      'Gaborone, Botswana',
      'Windhoek, Namibia',
      'Maputo, Mozambique',
      'Luanda, Angola',
    ],
  },
  {
    region: 'Americas',
    options: [
      'United States',
      'Canada',
      'Mexico',
      'Brazil',
      'Argentina',
      'Chile',
      'Colombia',
      'Peru',
      'Uruguay',
      'Ecuador',
      'Costa Rica',
      'Jamaica',
      'Trinidad and Tobago',
    ],
  },
  {
    region: 'Asia',
    options: [
      'India',
      'Pakistan',
      'Bangladesh',
      'Sri Lanka',
      'Nepal',
      'China',
      'Japan',
      'South Korea',
      'Singapore',
      'Malaysia',
      'Indonesia',
      'Philippines',
      'Thailand',
      'Vietnam',
      'United Arab Emirates',
      'Saudi Arabia',
      'Qatar',
      'Israel',
      'Turkey',
      'Lebanon',
      'Jordan',
    ],
  },
  {
    region: 'Europe',
    options: [
      'United Kingdom',
      'Ireland',
      'France',
      'Germany',
      'Netherlands',
      'Belgium',
      'Spain',
      'Portugal',
      'Italy',
      'Switzerland',
      'Austria',
      'Sweden',
      'Norway',
      'Denmark',
      'Finland',
      'Poland',
      'Czechia',
      'Romania',
      'Greece',
      'Ukraine',
      'Estonia',
      'Lithuania',
      'Latvia',
    ],
  },
  {
    region: 'Oceania',
    options: ['Australia', 'New Zealand', 'Fiji', 'Papua New Guinea'],
  },
];

const TIMEZONE_GROUPS: Array<{ region: string; options: string[] }> = [
  { region: 'UTC', options: ['UTC (UTC+0)'] },
  {
    region: 'Africa',
    options: [
      'Lagos — WAT (UTC+1)',
      'Accra — GMT (UTC+0)',
      'Cairo — EET (UTC+2)',
      'Nairobi — EAT (UTC+3)',
      'Johannesburg — SAST (UTC+2)',
      'Casablanca — WEST (UTC+1)',
    ],
  },
  {
    region: 'Europe',
    options: [
      'London — GMT/BST (UTC+0/+1)',
      'Dublin — GMT/IST (UTC+0/+1)',
      'Lisbon — WET/WEST (UTC+0/+1)',
      'Paris — CET/CEST (UTC+1/+2)',
      'Berlin — CET/CEST (UTC+1/+2)',
      'Madrid — CET/CEST (UTC+1/+2)',
      'Rome — CET/CEST (UTC+1/+2)',
      'Amsterdam — CET/CEST (UTC+1/+2)',
      'Stockholm — CET/CEST (UTC+1/+2)',
      'Warsaw — CET/CEST (UTC+1/+2)',
      'Athens — EET/EEST (UTC+2/+3)',
      'Istanbul — TRT (UTC+3)',
      'Moscow — MSK (UTC+3)',
    ],
  },
  {
    region: 'Americas',
    options: [
      'New York — EST/EDT (UTC−5/−4)',
      'Toronto — EST/EDT (UTC−5/−4)',
      'Chicago — CST/CDT (UTC−6/−5)',
      'Denver — MST/MDT (UTC−7/−6)',
      'Los Angeles — PST/PDT (UTC−8/−7)',
      'Mexico City — CST (UTC−6)',
      'Bogotá — COT (UTC−5)',
      'Lima — PET (UTC−5)',
      'São Paulo — BRT (UTC−3)',
      'Buenos Aires — ART (UTC−3)',
    ],
  },
  {
    region: 'Asia',
    options: [
      'Dubai — GST (UTC+4)',
      'Karachi — PKT (UTC+5)',
      'Kolkata — IST (UTC+5:30)',
      'Dhaka — BST (UTC+6)',
      'Bangkok — ICT (UTC+7)',
      'Jakarta — WIB (UTC+7)',
      'Singapore — SGT (UTC+8)',
      'Hong Kong — HKT (UTC+8)',
      'Shanghai — CST (UTC+8)',
      'Manila — PHT (UTC+8)',
      'Tokyo — JST (UTC+9)',
      'Seoul — KST (UTC+9)',
    ],
  },
  {
    region: 'Oceania',
    options: [
      'Perth — AWST (UTC+8)',
      'Brisbane — AEST (UTC+10)',
      'Sydney — AEST/AEDT (UTC+10/+11)',
      'Melbourne — AEST/AEDT (UTC+10/+11)',
      'Auckland — NZST/NZDT (UTC+12/+13)',
    ],
  },
];

/** Keeps a previously saved free-text location/timezone selectable. */
function withCurrentValue(
  groups: Array<{ region: string; options: string[] }>,
  current: string
): Array<{ region: string; options: string[] }> {
  const known = groups.some((group) => group.options.includes(current));
  if (!current || known) return groups;
  return [{ region: 'Current', options: [current] }, ...groups];
}

/** Adds https:// to contact URLs typed without a scheme. */
function normalizeUrl(value: string): string {
  const url = value.trim();
  if (!url) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`;
}

const INPUT_CLASS =
  'mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text outline-none transition-colors focus:border-emerald/60';
const PRIMARY_BUTTON =
  'inline-flex min-h-[38px] items-center gap-2 rounded bg-emerald px-3.5 py-1.5 font-mono text-xs font-semibold text-console-bg transition-colors hover:bg-emerald disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON =
  'inline-flex min-h-[38px] items-center gap-2 rounded border border-console-line bg-console-elevated px-3.5 py-1.5 font-mono text-xs text-console-text transition-colors hover:border-emerald/50 hover:text-emerald disabled:cursor-not-allowed disabled:opacity-50';
const DANGER_BUTTON =
  'inline-flex min-h-[38px] items-center gap-2 rounded border border-console-line bg-transparent px-3.5 py-1.5 font-mono text-xs text-console-muted transition-colors hover:border-danger/50 hover:text-danger disabled:cursor-not-allowed disabled:opacity-50';

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AdminSettingsPage() {
  const [ownerName, setOwnerName] = useState('');
  const [headline, setHeadline] = useState('');
  const [heroTitle, setHeroTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [location, setLocation] = useState('');
  const [timezone, setTimezone] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState<AvailabilityStatus>('open');
  const [availabilityNote, setAvailabilityNote] = useState('');
  const [emailPublic, setEmailPublic] = useState('');
  const [bookingUrl, setBookingUrl] = useState('');
  const [bioMd, setBioMd] = useState('');
  const [showBio, setShowBio] = useState(true);
  const [skillsText, setSkillsText] = useState('');
  const [contactLinks, setContactLinks] = useState<ContactLink[]>([]);
  const [installationId, setInstallationId] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [mediaBusy, setMediaBusy] = useState<SiteMediaKind | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);

  const loadSettings = useCallback(async () => {
    try {
      const data = await apiProxyFetch<SiteSettingsDTO & { githubInstallationId: number | null }>('admin/settings');
      setOwnerName(data.ownerName);
      setHeadline(data.headline);
      setHeroTitle(data.heroTitle ?? 'Intelligence, built for the real world.');
      setTagline(data.tagline);
      setLocation(data.location);
      setTimezone(data.timezone);
      setAvailabilityStatus(data.availabilityStatus);
      setAvailabilityNote(data.availabilityNote);
      setEmailPublic(data.emailPublic);
      setBookingUrl(data.bookingUrl);
      setBioMd(data.bioMd);
      setShowBio(data.showBio ?? true);
      setSkillsText(data.skills.join(', '));
      setContactLinks(
        data.contactLinks.length > 0 ? data.contactLinks.map((link) => ({ ...link })) : []
      );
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

  const uploadSiteMedia = async (kind: SiteMediaKind, file: File) => {
    setMediaBusy(kind);
    setError(null);
    setSaved(false);
    try {
      if (kind === 'resume' && file.type !== 'application/pdf') {
        throw new Error('Choose a PDF file for the résumé.');
      }

      // The portrait and social image are re-encoded in the browser so the
      // public hero stays small. The server caps the result again on confirm.
      const prepared = kind === 'resume' ? file : await compressImage(file);
      const limit =
        kind === 'resume' ? MAX_SITE_RESUME_SIZE_BYTES : MAX_SITE_IMAGE_SIZE_BYTES;
      if (prepared.size > limit) {
        throw new Error(
          `That file is ${formatMegabytes(prepared.size)}. The ${
            kind === 'resume' ? 'résumé' : 'image'
          } limit is ${formatMegabytes(limit)}.`
        );
      }

      const presign = await apiProxyFetch<{ uploadUrl: string; objectKey: string }>(
        'admin/site-media/presign',
        {
          method: 'POST',
          body: JSON.stringify({
            kind,
            filename: prepared.name,
            mimeType: prepared.type,
            sizeBytes: prepared.size,
          }),
        }
      );

      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': prepared.type },
        body: prepared,
      });
      if (!putRes.ok) throw new Error('Direct storage upload failed');

      const confirmed = await apiProxyFetch<{ url: string }>('admin/site-media', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          objectKey: presign.objectKey,
          filename: prepared.name,
          mimeType: prepared.type,
          sizeBytes: prepared.size,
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

  const removeSiteMedia = async (kind: SiteMediaKind) => {
    const noun = kind === 'avatar' ? 'portrait' : 'résumé';
    if (!confirm(`Remove the ${noun} from the public site?`)) return;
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

  const updateContactLink = (index: number, patch: Partial<ContactLink>) => {
    setContactLinks((links) => links.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  };

  const normalizedContactLinks = (): ContactLink[] =>
    contactLinks
      .map((link) => ({ label: link.label.trim(), url: normalizeUrl(link.url) }))
      .filter((link) => link.label || link.url);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    setError(null);
    try {
      const links = normalizedContactLinks();
      if (links.some((link) => !link.label || !link.url)) {
        throw new Error('Each contact link needs both a name and a URL.');
      }

      await apiProxyFetch('admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ownerName,
          headline,
          heroTitle,
          tagline,
          location,
          timezone,
          availabilityStatus,
          availabilityNote,
          emailPublic,
          bookingUrl,
          bioMd,
          showBio,
          skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
          contactLinks: links,
          githubInstallationId: installationId ? Number(installationId) : null,
        }),
      });
      setContactLinks(links);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    }
  };

  const locationGroups = withCurrentValue(LOCATION_GROUPS, location);
  const timezoneGroups = withCurrentValue(TIMEZONE_GROUPS, timezone);

  return (
    <main id="main-content" className="mx-auto max-w-3xl space-y-6">
      <header className="border-b border-console-line pb-4">
        <h1 className="text-2xl font-bold text-console-text">Profile &amp; Settings</h1>
        <p className="mt-1 font-mono text-xs text-console-muted">
          Hero identity, portrait, contact links, availability, and GitHub App ID
        </p>
      </header>

      {error && <div role="alert" className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{error}</div>}
      {saved && <div className="rounded border border-emerald/40 bg-emerald/10 p-3 text-sm text-emerald">Settings saved and public manifest updated.</div>}

      <form onSubmit={handleSave} className="space-y-4 rounded-lg border border-console-line bg-console p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ownerName" className="block font-mono text-xs text-console-muted">Owner Name</label>
            <input id="ownerName" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor="headline" className="block font-mono text-xs text-console-muted">Role / Headline</label>
            <input id="headline" value={headline} onChange={(e) => setHeadline(e.target.value)} className={INPUT_CLASS} />
          </div>
        </div>
        <div>
          <label htmlFor="heroTitle" className="block font-mono text-xs text-console-muted">Hero Display Headline</label>
          <input id="heroTitle" value={heroTitle} onChange={(e) => setHeroTitle(e.target.value)} placeholder="Intelligence, built for the real world." className={INPUT_CLASS} />
        </div>
        <div>
          <label htmlFor="tagline" className="block font-mono text-xs text-console-muted">Positioning Tagline</label>
          <input id="tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Building resilient distributed systems and AI tooling." className={INPUT_CLASS} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="location" className="block font-mono text-xs text-console-muted">Location</label>
            <select id="location" value={location} onChange={(e) => setLocation(e.target.value)} className={INPUT_CLASS}>
              <option value="">Select location…</option>
              {locationGroups.map((group) => (
                <optgroup key={group.region} label={group.region}>
                  {group.options.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="timezone" className="block font-mono text-xs text-console-muted">Timezone</label>
            <select id="timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} className={INPUT_CLASS}>
              <option value="">Select timezone…</option>
              {timezoneGroups.map((group) => (
                <optgroup key={group.region} label={group.region}>
                  {group.options.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="availStatus" className="block font-mono text-xs text-console-muted">Availability Status</label>
            <select id="availStatus" value={availabilityStatus} onChange={(e) => setAvailabilityStatus(e.target.value as AvailabilityStatus)} className={INPUT_CLASS}>
              <option value="open">Open to roles</option>
              <option value="limited">Limited availability</option>
              <option value="unavailable">Unavailable</option>
            </select>
          </div>
          <div>
            <label htmlFor="availNote" className="block font-mono text-xs text-console-muted">Availability Badge Note</label>
            <input id="availNote" value={availabilityNote} onChange={(e) => setAvailabilityNote(e.target.value)} placeholder="Open to AI/Backend roles" className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor="emailPublic" className="block font-mono text-xs text-console-muted">Public Contact Email</label>
            <input id="emailPublic" value={emailPublic} onChange={(e) => setEmailPublic(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor="bookingUrl" className="block font-mono text-xs text-console-muted">Booking URL (Cal.com)</label>
            <input id="bookingUrl" value={bookingUrl} onChange={(e) => setBookingUrl(e.target.value)} className={INPUT_CLASS} />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="bio" className="block font-mono text-xs text-console-muted">Bio (Markdown)</label>
            <label className="inline-flex items-center gap-2 font-mono text-xs text-console-muted">
              <input
                type="checkbox"
                checked={showBio}
                onChange={(e) => setShowBio(e.target.checked)}
                className="accent-emerald"
              />
              Show About / Bio section on public home page
            </label>
          </div>
          <textarea id="bio" rows={5} value={bioMd} onChange={(e) => setBioMd(e.target.value)} className={`${INPUT_CLASS} font-mono text-xs`} />
        </div>
        <div>
          <label htmlFor="skills" className="block font-mono text-xs text-console-muted">Skills (comma-separated)</label>
          <input id="skills" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} className={INPUT_CLASS} />
        </div>

        <fieldset className="space-y-3">
          <legend className="font-mono text-xs text-console-muted">Contact links</legend>
          <p className="font-mono text-[10px] text-console-dim">
            Name and URL are shown side by side in the public contact section.
          </p>
          {contactLinks.length === 0 && (
            <p className="rounded border border-dashed border-console-line px-3 py-3 font-mono text-xs text-console-dim">
              No contact links yet.
            </p>
          )}
          {contactLinks.map((link, index) => (
            <div key={index} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
              <input
                aria-label={`Contact link ${index + 1} name`}
                placeholder="GitHub"
                value={link.label}
                onChange={(e) => updateContactLink(index, { label: e.target.value })}
                className={INPUT_CLASS}
              />
              <input
                aria-label={`Contact link ${index + 1} URL`}
                placeholder="https://github.com/username"
                value={link.url}
                onChange={(e) => updateContactLink(index, { url: e.target.value })}
                className={INPUT_CLASS}
              />
              <button
                type="button"
                onClick={() => setContactLinks((links) => links.filter((_, i) => i !== index))}
                className={`${DANGER_BUTTON} sm:mt-1`}
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setContactLinks((links) => [...links, { label: '', url: '' }])}
            className={SECONDARY_BUTTON}
          >
            <span aria-hidden="true">+</span> Add contact link
          </button>
        </fieldset>

        <div>
          <label htmlFor="installId" className="block font-mono text-xs text-console-muted">GitHub App Installation ID</label>
          <input id="installId" value={installationId} onChange={(e) => setInstallationId(e.target.value)} className={`${INPUT_CLASS} w-64 font-mono text-xs`} />
        </div>
        <button type="submit" className="min-h-[42px] rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg hover:bg-emerald">
          Save Settings
        </button>
      </form>

      <section className="space-y-5 rounded-lg border border-console-line bg-console p-6">
        <div>
          <h2 className="text-base font-semibold text-console-text">Portrait &amp; résumé</h2>
          <p className="mt-1 font-mono text-xs text-console-dim">
            The portrait is the hero image on the public site. The résumé is linked from the contact section.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <span className="block font-mono text-xs text-console-muted">Portrait</span>
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt="Current portrait"
                className="mt-3 aspect-[4/5] w-40 rounded-sm border border-console-line object-cover"
              />
            ) : (
              <div className="mt-3 flex aspect-[4/5] w-40 items-center justify-center rounded-sm border border-dashed border-console-line px-4 text-center font-mono text-[10px] leading-relaxed text-console-dim">
                No portrait uploaded
              </div>
            )}
            <p className="mt-2 font-mono text-[10px] text-console-dim">
              4:5 portrait · JPG, PNG, WebP, or AVIF · resized to 1600px · max 8 MB
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={mediaBusy !== null}
                onClick={() => avatarInputRef.current?.click()}
                className={PRIMARY_BUTTON}
              >
                {mediaBusy === 'avatar'
                  ? 'Uploading…'
                  : avatarUrl
                    ? 'Replace portrait'
                    : 'Upload portrait'}
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={mediaBusy !== null}
                  onClick={() => void removeSiteMedia('avatar')}
                  className={DANGER_BUTTON}
                >
                  Remove
                </button>
              )}
            </div>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              disabled={mediaBusy !== null}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadSiteMedia('avatar', file);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>

          <div>
            <span className="block font-mono text-xs text-console-muted">Résumé</span>
            <div className="mt-3 flex aspect-[4/5] w-40 flex-col items-center justify-center gap-2 rounded-sm border border-console-line bg-console-input px-4 text-center">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-console-dim">PDF</span>
              <span className="font-mono text-[11px] text-console-muted">
                {resumeUrl ? 'Résumé uploaded' : 'No résumé uploaded'}
              </span>
            </div>
            <p className="mt-2 font-mono text-[10px] text-console-dim">
              {resumeUrl
                ? 'Linked from the contact section · PDF · max 10 MB'
                : 'Upload a PDF to enable the public link · max 10 MB'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={mediaBusy !== null}
                onClick={() => resumeInputRef.current?.click()}
                className={PRIMARY_BUTTON}
              >
                {mediaBusy === 'resume' ? 'Uploading…' : resumeUrl ? 'Replace résumé' : 'Upload résumé'}
              </button>
              {resumeUrl && (
                <>
                  <a
                    href={resumeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={SECONDARY_BUTTON}
                  >
                    View <span aria-hidden="true">↗</span>
                  </a>
                  <button
                    type="button"
                    disabled={mediaBusy !== null}
                    onClick={() => void removeSiteMedia('resume')}
                    className={DANGER_BUTTON}
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
            <input
              ref={resumeInputRef}
              type="file"
              accept="application/pdf"
              disabled={mediaBusy !== null}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadSiteMedia('resume', file);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>
        </div>
      </section>
    </main>
  );
}
