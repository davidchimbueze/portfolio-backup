import type { Metadata } from 'next';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import { PublicProjectCard } from '@/components/PublicProjectCard';
import { fetchPublicManifest } from '@/lib/api';

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await fetchPublicManifest();
  return {
    title: `${site.ownerName} — ${site.headline}`,
    description: site.headline,
    openGraph: {
      title: `${site.ownerName} — ${site.headline}`,
      description: site.headline,
      type: 'website',
    },
  };
}

export default async function HomePage() {
  const manifest = await fetchPublicManifest();
  const { site, projects } = manifest;

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <header className="border-b border-gray-200 pb-8">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
          {site.ownerName}
        </h1>
        <p className="mt-2 text-lg text-gray-700">{site.headline}</p>
        {site.contactLinks.length > 0 && (
          <nav aria-label="Contact links" className="mt-4 flex flex-wrap gap-4 text-sm">
            {site.contactLinks.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-blue-700 hover:underline"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <main id="main-content" className="mt-10 space-y-12">
        {site.bioMd && (
          <section aria-labelledby="about-heading">
            <h2 id="about-heading" className="text-xl font-semibold text-gray-900">
              About
            </h2>
            <div className="prose prose-gray mt-3 max-w-none text-gray-700">
              <Markdown rehypePlugins={[rehypeSanitize]}>{site.bioMd}</Markdown>
            </div>
          </section>
        )}

        {site.skills.length > 0 && (
          <section aria-labelledby="skills-heading">
            <h2 id="skills-heading" className="text-xl font-semibold text-gray-900">
              Skills
            </h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {site.skills.map((skill) => (
                <li
                  key={skill}
                  className="rounded-md border border-gray-200 bg-white px-3 py-1 text-sm text-gray-800"
                >
                  {skill}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="projects-heading">
          <h2 id="projects-heading" className="text-xl font-semibold text-gray-900">
            Projects
          </h2>
          {projects.length === 0 ? (
            <p className="mt-3 text-sm text-gray-600">No published projects yet.</p>
          ) : (
            <div className="mt-4 grid gap-6 sm:grid-cols-2">
              {projects.map((project) => (
                <PublicProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="mt-16 border-t border-gray-200 pt-6 text-xs text-gray-500">
        © {new Date().getFullYear()} {site.ownerName}
      </footer>
    </div>
  );
}
