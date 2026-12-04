import Image from 'next/image';
import Link from 'next/link';
import type { PublicProjectDTO } from '@portfolio/shared';

export function PublicProjectCard({ project }: { project: PublicProjectDTO }) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-lg border border-[#232834] bg-[#11141a] transition-colors hover:border-emerald-500/40">
      {project.coverMedia && (
        <div className="relative aspect-video w-full border-b border-[#232834] bg-[#090b0e]">
          <Image
            src={project.coverMedia.url}
            alt={project.coverMedia.altText || `${project.title} preview`}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </div>
      )}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-gray-400">
            <span>{project.category}</span>
            <span className="rounded border border-[#232834] bg-[#171b23] px-2 py-0.5 text-emerald-400">
              {project.status}
            </span>
          </div>
          <h3 className="mt-2 text-lg font-semibold text-gray-100">
            <Link href={`/projects/${project.slug}`} className="hover:text-emerald-400">
              {project.title}
            </Link>
          </h3>
          {(project.tagline || project.summary) && (
            <p className="mt-2 text-sm text-gray-400">{project.tagline || project.summary}</p>
          )}
          {project.metrics.length > 0 && (
            <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-[#232834] pt-3">
              {project.metrics.slice(0, 2).map((m) => (
                <div key={m.id}>
                  <dt className="font-mono text-[10px] uppercase tracking-wider text-gray-500">
                    {m.label}
                  </dt>
                  <dd className="font-mono text-sm font-semibold text-emerald-400">{m.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {project.techStack.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Technologies used">
            {project.techStack.slice(0, 6).map((tech) => (
              <li
                key={tech}
                className="rounded border border-[#232834] bg-[#171b23] px-2 py-0.5 font-mono text-[11px] text-gray-300"
              >
                {tech}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
