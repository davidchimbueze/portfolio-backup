import Image from 'next/image';
import Link from 'next/link';
import type { PublicProjectDTO } from '@portfolio/shared';

export function PublicProjectCard({ project }: { project: PublicProjectDTO }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white transition-colors hover:border-gray-300">
      {project.coverMedia && (
        <div className="relative aspect-video w-full bg-gray-100">
          <Image
            src={project.coverMedia.url}
            alt={project.coverMedia.altText || `${project.title} preview`}
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
      )}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            <Link href={`/projects/${project.slug}`} className="hover:underline">
              {project.title}
            </Link>
          </h3>
          {project.summary && (
            <p className="mt-2 text-sm text-gray-600">{project.summary}</p>
          )}
        </div>
        {project.techStack.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Technologies used">
            {project.techStack.map((tech) => (
              <li
                key={tech}
                className="rounded bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700"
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
