'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { AvailabilityStatus, SiteSettingsDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

type ContactLink = SiteSettingsDTO['contactLinks'][number];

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
const SECONDARY_BUTTON =
  'inline-flex min-h-[38px] items-center gap-2 rounded border border-console-line bg-console-elevated px-3.5 py-1.5 font-mono text-xs text-console-text transition-colors hover:border-emerald/50 hover:text-emerald disabled:cursor-not-allowed disabled:opacity-50';
const DANGER_BUTTON =
  'inline-flex min-h-[38px] items-center gap-2 rounded border border-console-line bg-transparent px-3.5 py-1.5 font-mono text-xs text-console-muted transition-colors hover:border-danger/50 hover:text-danger disabled:cursor-not-allowed disabled:opacity-50';

export default function SiteProfilePage() {
  const [ownerName, setOwnerName] = useState('');
  const [headline, setHeadline] = useState('');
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
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const data = await apiProxyFetch<SiteSettingsDTO>('admin/settings');
      setOwnerName(data.ownerName);
      setHeadline(data.headline);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile');
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateContactLink = (index: number, patch: Partial<ContactLink>) => {
    setContactLinks((links) => links.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  };

  const normalizedContactLinks = (): ContactLink[] =>
    contactLinks
      .map((link) => ({ label: link.label.trim(), url: normalizeUrl(link.url) }))
      .filter((link) => link.label || link.url);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaved(false);
    setError(null);
    try {
      const links = normalizedContactLinks();
      if (links.some((link) => !link.label || !link.url)) {
        throw new Error('Each contact link needs both a name and a URL.');
      }

      await apiProxyFetch('admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ownerName,
          headline,
          location,
          timezone,
          availabilityStatus,
          availabilityNote,
          emailPublic,
          bookingUrl,
          bioMd,
          showBio,
          skills: skillsText
            .split(',')
            .map((skill) => skill.trim())
            .filter(Boolean),
          contactLinks: links,
        }),
      });
      setContactLinks(links);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    }
  };

  const locationGroups = withCurrentValue(LOCATION_GROUPS, location);
  const timezoneGroups = withCurrentValue(TIMEZONE_GROUPS, timezone);

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      )}
      {saved && (
        <div className="rounded border border-emerald/40 bg-emerald/10 p-3 text-sm text-emerald">
          Profile saved and public manifest updated.
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5 rounded-lg border border-console-line bg-console p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-console-text">Identity</h2>
            <p className="mt-1 font-mono text-xs text-console-dim">
              The owner name and role line appear in the header and metadata fallback.
            </p>
          </div>
          <Link href="/admin/media" className="font-mono text-xs text-emerald hover:underline">
            Portrait, résumé &amp; OG image →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ownerName" className="block font-mono text-xs text-console-muted">Owner Name</label>
            <input id="ownerName" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={INPUT_CLASS} />
          </div>
          <div>
            <label htmlFor="headline" className="block font-mono text-xs text-console-muted">Role / Headline</label>
            <input id="headline" value={headline} onChange={(e) => setHeadline(e.target.value)} className={INPUT_CLASS} />
          </div>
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
        </div>

        <div className="grid gap-4 border-t border-console-line pt-4 sm:grid-cols-2">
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
        </div>

        <div className="border-t border-console-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="bio" className="block font-mono text-xs text-console-muted">Bio (Markdown)</label>
            <label className="inline-flex items-center gap-2 font-mono text-xs text-console-muted">
              <input
                type="checkbox"
                checked={showBio}
                onChange={(e) => setShowBio(e.target.checked)}
                className="accent-emerald"
              />
              Show About / Bio section on the public home page
            </label>
          </div>
          <textarea id="bio" rows={5} value={bioMd} onChange={(e) => setBioMd(e.target.value)} className={`${INPUT_CLASS} font-mono text-xs`} />
        </div>

        <div>
          <label htmlFor="skills" className="block font-mono text-xs text-console-muted">Skills (comma-separated)</label>
          <input id="skills" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} className={INPUT_CLASS} />
        </div>

        <fieldset className="space-y-3 border-t border-console-line pt-4">
          <legend className="font-mono text-xs text-console-muted">Contact details</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="emailPublic" className="block font-mono text-xs text-console-muted">Public Contact Email</label>
              <input id="emailPublic" value={emailPublic} onChange={(e) => setEmailPublic(e.target.value)} className={INPUT_CLASS} />
            </div>
            <div>
              <label htmlFor="bookingUrl" className="block font-mono text-xs text-console-muted">Booking URL (Cal.com)</label>
              <input id="bookingUrl" value={bookingUrl} onChange={(e) => setBookingUrl(e.target.value)} className={INPUT_CLASS} />
            </div>
          </div>
          <p className="font-mono text-[10px] text-console-dim">
            The public contact panel is information only. It does not send messages.
          </p>
          <p className="font-mono text-[10px] text-console-dim">
            Each contact link shows its name and URL side by side in the public contact panel.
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

        <div className="border-t border-console-line pt-4">
          <button type="submit" className="min-h-[42px] rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg hover:bg-emerald">
            Save profile
          </button>
        </div>
      </form>
    </div>
  );
}
