import { useState } from 'react';
import { CATEGORY_META } from '../data/seedData';
import type { DocItem } from '../types';
import { Icon } from './AppIcon';

export { Icon };

export function DocuraLogo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="3"
          y="2"
          width="16"
          height="21"
          rx="3.5"
          className="fill-light-primary-container stroke-light-primary"
          strokeWidth="1.75"
        />
        <rect
          x="9"
          y="5"
          width="16"
          height="21"
          rx="3.5"
          className="fill-light-surface stroke-light-primary"
          strokeWidth="1.75"
        />
        <path
          d="M13 11.5H21M13 15.5H21M13 19.5H18"
          className="stroke-light-primary"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-headline text-headline-md tracking-tight text-light-on-surface whitespace-nowrap">
        DOCURA
      </span>
    </span>
  );
}

export function AvatarImg({
  name = 'Reader',
  src,
  sizeClass = 'w-8 h-8',
  textClass = 'text-xs',
}: {
  name?: string;
  src?: string;
  sizeClass?: string;
  textClass?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const safeName = (name || 'Reader').trim();
  const initials = safeName
    .split(/\s+/)
    .map((p) => p[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'U';

  const imgSrc = src && src !== failedSrc ? src : null;

  if (!imgSrc) {
    return (
      <span
        className={`${sizeClass} rounded-full bg-light-primary-container text-light-primary border border-light-outline-variant inline-flex items-center justify-center font-headline ${textClass} font-semibold shrink-0 select-none`}
        aria-label={safeName}
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={safeName}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(imgSrc)}
      className={`${sizeClass} rounded-full object-cover border border-light-outline-variant shrink-0`}
    />
  );
}

export function CoverImg({
  src,
  alt,
  className = '',
  badgeText,
}: {
  src: string;
  alt: string;
  className?: string;
  badgeText?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-doc-epub-bg via-light-primary-container to-light-surface-container flex flex-col justify-between p-2.5 ${className}`}
      >
        {badgeText && (
          <span className="self-start px-1.5 py-0.5 rounded-sm bg-light-surface/90 text-doc-epub-fg font-mono text-mono-sm border border-light-outline-variant">
            {badgeText}
          </span>
        )}
        <div className="flex flex-col gap-1">
          <div className="h-1.5 w-3/4 rounded-full bg-light-primary/25" />
          <div className="h-1.5 w-1/2 rounded-full bg-light-primary/15" />
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}

export function DocListBadge({ doc }: { doc: DocItem }) {
  const meta = CATEGORY_META[doc.category];
  if (doc.coverUrl || doc.mediaDataUrl) {
    return (
      <div className="w-10 h-11 rounded overflow-hidden border border-light-outline-variant shrink-0 bg-doc-epub-bg">
        <CoverImg src={doc.coverUrl || doc.mediaDataUrl || ''} alt={doc.displayTitle} badgeText={meta.shortBadge} />
      </div>
    );
  }

  if (doc.category === 'audio' || doc.category === 'video' || doc.category === 'images') {
    return (
      <div
        className={`w-10 h-11 rounded ${meta.bgClass} ${meta.fgClass} flex items-center justify-center shrink-0`}
      >
        <Icon name={meta.icon} size={20} />
      </div>
    );
  }

  return (
    <div
      className={`w-10 h-11 rounded ${meta.bgClass} ${meta.fgClass} flex items-center justify-center shrink-0`}
    >
      <span className="font-mono text-mono-sm">{meta.shortBadge}</span>
    </div>
  );
}

export function DocPreviewThumbnail({ doc, showPercent }: { doc: DocItem; showPercent?: boolean }) {
  const meta = CATEGORY_META[doc.category];

  if (doc.coverUrl || doc.mediaDataUrl) {
    return (
      <div className="w-full h-[108px] rounded border border-light-outline-variant overflow-hidden relative bg-light-surface-container-low">
        <CoverImg src={doc.coverUrl || doc.mediaDataUrl || ''} alt={doc.displayTitle} badgeText={doc.ext} />
        <span
          className={`absolute top-1.5 left-1.5 px-1 py-0.5 rounded-sm ${meta.bgClass} ${meta.fgClass} font-mono text-mono-sm border border-light-outline-variant`}
        >
          {doc.ext}
        </span>
      </div>
    );
  }

  if (doc.category === 'excel') {
    return (
      <div className="w-full h-[108px] rounded bg-light-surface-container-low border border-light-outline-variant p-2 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between">
          <span className={`px-1 py-0.5 rounded-sm ${meta.bgClass} ${meta.fgClass} font-mono text-mono-sm`}>
            {doc.ext}
          </span>
          {showPercent && (
            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
              {doc.progress}%
            </span>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1">
          <div className="h-2.5 rounded-sm bg-light-surface-container-high" />
          <div className="h-2.5 rounded-sm bg-light-surface-container-high" />
          <div className="h-2.5 rounded-sm bg-light-surface-container-high" />
          <div className="h-2.5 rounded-sm bg-light-surface border border-light-outline-variant" />
          <div className="h-2.5 rounded-sm bg-light-surface border border-light-outline-variant" />
          <div className="h-2.5 rounded-sm bg-light-surface border border-light-outline-variant" />
          <div className="h-2.5 rounded-sm bg-light-surface border border-light-outline-variant" />
          <div className="h-2.5 rounded-sm bg-light-surface border border-light-outline-variant" />
          <div className="h-2.5 rounded-sm bg-light-surface border border-light-outline-variant" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-[108px] rounded bg-light-surface-container-low border border-light-outline-variant p-2 flex flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between">
        <span className={`px-1 py-0.5 rounded-sm ${meta.bgClass} ${meta.fgClass} font-mono text-mono-sm`}>
          {doc.ext}
        </span>
        {showPercent && (
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {doc.progress}%
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="h-1.5 w-4/5 rounded-full bg-light-surface-container-high" />
        <div className="h-1.5 w-full rounded-full bg-light-surface-container-high" />
        <div className="h-1.5 w-2/3 rounded-full bg-light-surface-container-high" />
        <div className="h-1.5 w-3/4 rounded-full bg-light-surface-container-high" />
      </div>
    </div>
  );
}
