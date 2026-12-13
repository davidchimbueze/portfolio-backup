'use client';

import { useEffect, useRef, useState } from 'react';
import type { MediaFitMode, PublicMediaDTO, PublicProjectDTO } from '@portfolio/shared';
import { ProjectPlate } from './ProjectPlate';

export interface MediaFrameProps {
  media: PublicMediaDTO | null;
  project?: PublicProjectDTO;
  slot: 'featured' | 'grid' | 'hero' | 'gallery';
  className?: string;
  hoverZoom?: boolean;
  altFallback?: string;
}

type ResolvedFit = Exclude<MediaFitMode, 'auto'>;

function resolveFrameBg(media: PublicMediaDTO): { className: string; style?: React.CSSProperties } {
  const bg = media.frameBg ?? 'auto';
  if (bg === 'white') return { className: 'bg-white' };
  if (bg === 'dark') return { className: 'bg-[#0d0f12]' };
  if (bg === 'surface') return { className: 'bg-surface' };
  if (bg.startsWith('#')) return { className: '', style: { backgroundColor: bg } };

  const isVectorOrArch = media.mimeType === 'image/svg+xml' || media.role === 'architecture';
  return { className: isVectorOrArch ? 'bg-white' : 'bg-surface' };
}

function resolveFitMode(
  media: PublicMediaDTO,
  slot: MediaFrameProps['slot'],
  dims: { w: number; h: number } | null
): ResolvedFit {
  const explicit = media.fitMode;
  if (explicit && explicit !== 'auto') {
    return explicit;
  }

  const isVectorOrArch = media.mimeType === 'image/svg+xml' || media.role === 'architecture';
  const ratio = dims && dims.w > 0 && dims.h > 0 ? dims.w / dims.h : null;
  const isExtremeRatio = ratio !== null && (ratio > 1.85 || ratio < 0.8);
  const isSquareIcon =
    media.mimeType === 'image/png' &&
    dims !== null &&
    dims.w > 0 &&
    dims.w === dims.h &&
    dims.w <= 512;

  if (slot === 'grid') {
    return isVectorOrArch || isExtremeRatio || isSquareIcon ? 'contain' : 'cover';
  }
  if (slot === 'featured') {
    return isVectorOrArch || isExtremeRatio ? 'natural' : 'cover';
  }
  return 'natural';
}

export function MediaFrame({
  media,
  project,
  slot,
  className = '',
  hoverZoom = false,
  altFallback,
}: MediaFrameProps) {
  const [measured, setMeasured] = useState<{ w: number; h: number } | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (
      img &&
      img.complete &&
      img.naturalWidth > 0 &&
      img.naturalHeight > 0 &&
      !(media?.width && media?.height)
    ) {
      setMeasured({ w: img.naturalWidth, h: img.naturalHeight });
    }
  }, [media?.url, media?.width, media?.height]);

  if (!media) {
    if (!project) return null;
    const plateAspect =
      slot === 'featured'
        ? 'aspect-[600/420] lg:aspect-auto lg:flex-1'
        : slot === 'hero'
          ? 'aspect-[1280/620]'
          : 'aspect-[3/2]';

    return (
      <div className={`${plateAspect} w-full overflow-hidden border border-rule ${className}`}>
        <ProjectPlate
          project={project}
          className={`h-full w-full ${hoverZoom ? 'transition-transform duration-500 group-hover:scale-[1.015]' : ''}`}
        />
      </div>
    );
  }

  const dims =
    media.width && media.height
      ? { w: media.width, h: media.height }
      : measured;

  const fit = resolveFitMode(media, slot, dims);
  const bg = resolveFrameBg(media);
  const zoomClass = hoverZoom ? 'transition-transform duration-500 group-hover:scale-[1.015]' : '';

  let containerClass = 'w-full overflow-hidden border border-rule';
  let imgClass = '';

  if (slot === 'grid') {
    containerClass += ' aspect-[3/2]';
    imgClass =
      fit === 'cover'
        ? `h-full w-full object-cover ${zoomClass}`
        : `h-full w-full object-contain p-3 ${zoomClass}`;
  } else if (slot === 'featured') {
    if (fit === 'natural') {
      imgClass = `block h-auto w-full ${zoomClass}`;
    } else {
      containerClass += ' aspect-[600/420] lg:aspect-auto lg:flex-1';
      imgClass =
        fit === 'cover'
          ? `h-full w-full object-cover ${zoomClass}`
          : `h-full w-full object-contain p-3 ${zoomClass}`;
    }
  } else {
    // 'hero' or 'gallery'
    if (fit === 'natural') {
      imgClass =
        media.mimeType === 'image/svg+xml'
          ? `mx-auto block h-auto w-full ${zoomClass}`
          : `mx-auto block h-auto max-w-full ${zoomClass}`;
    } else {
      containerClass += ' aspect-[16/9] max-h-[560px]';
      imgClass =
        fit === 'cover'
          ? `h-full w-full object-cover ${zoomClass}`
          : `h-full w-full object-contain p-4 ${zoomClass}`;
    }
  }

  return (
    <div className={`${containerClass} ${bg.className} ${className}`} style={bg.style}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={media.url}
        alt={media.altText || altFallback || (project ? `${project.title} cover` : media.filename)}
        className={imgClass}
        onLoad={(e) => {
          if (media.width && media.height) return;
          const img = e.currentTarget;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setMeasured({ w: img.naturalWidth, h: img.naturalHeight });
          }
        }}
      />
    </div>
  );
}
