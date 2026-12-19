import type { Metadata } from 'next';
import { Inter, Instrument_Serif, JetBrains_Mono } from 'next/font/google';
import { findLatestNotice } from '@portfolio/shared';
import { SiteNoticePopup } from '@/components/SiteNoticePopup';
import { fetchPublicManifest } from '@/lib/api';
import './globals.css';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const display = Instrument_Serif({
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
});
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await fetchPublicManifest();
  const owner = site.ownerName || 'Portfolio Owner';
  const headline = site.headline || 'Software Engineer';
  const title = site.seoTitle || `${owner} — ${headline}`;
  const description =
    site.seoDescription ||
    site.tagline ||
    'A personal portfolio with project case studies, writing, and a tested backup system.';

  return {
    title,
    description,
    icons: {
      icon: [
        { url: '/favicon.ico' },
        { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
        { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      ],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    manifest: '/site.webmanifest',
    alternates: {
      types: {
        'application/rss+xml': '/writing/rss.xml',
      },
    },
    openGraph: {
      title,
      description,
      type: 'website',
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const manifest = await fetchPublicManifest();
  const notice = findLatestNotice(manifest.posts);
  const accentVars: Record<string, string> = {};
  if (/^#[0-9a-fA-F]{6}$/.test(manifest.site.themeAccent)) {
    accentVars['--color-accent'] = manifest.site.themeAccent;
  }
  if (
    manifest.site.themeAccentHover &&
    /^(transparent|#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?)$/.test(manifest.site.themeAccentHover)
  ) {
    accentVars['--color-accent-hover'] = manifest.site.themeAccentHover;
    if (manifest.site.themeAccentHover.toLowerCase() === 'transparent') {
      accentVars['--color-accent-hover-text'] = '#12100e';
    }
  }
  const accentStyle =
    Object.keys(accentVars).length > 0 ? (accentVars as React.CSSProperties) : undefined;

  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <body style={accentStyle} className="min-h-screen bg-paper text-ink antialiased">
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{if(location.pathname.indexOf('/admin')!==0)return;var p=localStorage.getItem('admin-theme')||'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.adminTheme=p;document.documentElement.dataset.adminMode=d?'dark':'light';}catch(e){}})();",
          }}
        />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:bg-ink focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:uppercase focus:tracking-[0.12em] focus:text-paper"
        >
          Skip to main content
        </a>
        {children}
        <SiteNoticePopup notice={notice} />
      </body>
    </html>
  );
}
