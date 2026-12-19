import type { InkColorKey, VectorAnnotation } from '../types';

export const INK_STROKE_CLASS: Record<InkColorKey, string> = {
  indigo: 'stroke-light-primary',
  charcoal: 'stroke-light-on-surface',
  crimson: 'stroke-doc-pdf-fg',
  forest: 'stroke-doc-excel-fg',
  amber: 'stroke-doc-ppt-fg',
  highlight: 'stroke-light-warning',
};

export const INK_FILL_CLASS: Record<InkColorKey, string> = {
  indigo: 'fill-light-primary',
  charcoal: 'fill-light-on-surface',
  crimson: 'fill-doc-pdf-fg',
  forest: 'fill-doc-excel-fg',
  amber: 'fill-doc-ppt-fg',
  highlight: 'fill-light-warning',
};

export const INK_HEX: Record<InkColorKey, string> = {
  indigo: '#3D4785',
  charcoal: '#17191F',
  crimson: '#B42318',
  forest: '#157347',
  amber: '#B54708',
  highlight: '#D97706',
};

export function renderHighlightText(text: string, query?: string, highlightPhrase?: string) {
  if (query && query.trim().length > 0) {
    const q = query.trim();
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={idx} className="bg-light-warning-container text-light-on-surface px-0.5 rounded-sm">
          {part}
        </mark>
      ) : (
        <span key={idx}>{part}</span>
      )
    );
  }
  if (highlightPhrase && text.includes(highlightPhrase)) {
    const [before, after] = text.split(highlightPhrase);
    return (
      <>
        {before}
        <span className="bg-light-warning-container px-1 rounded-sm">{highlightPhrase}</span>
        {after}
      </>
    );
  }
  return text;
}

export function AnnotationSvgElement({
  ann,
  selected,
  onClick,
}: {
  ann: VectorAnnotation;
  selected?: boolean;
  onClick?: () => void;
}) {
  const strokeClass = INK_STROKE_CLASS[ann.color] || 'stroke-light-primary';
  const fillClass = INK_FILL_CLASS[ann.color] || 'fill-light-primary';
  const commonProps = {
    strokeWidth: ann.strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    opacity: ann.opacity ?? 1,
    className: `${strokeClass} ${selected ? 'drop-shadow-[0_0_4px_rgba(61,71,133,0.65)]' : ''}`,
    onClick: onClick
      ? (e: React.MouseEvent) => {
          e.stopPropagation();
          onClick();
        }
      : undefined,
    style: onClick ? { cursor: 'pointer' } : undefined,
  };

  if (ann.kind === 'ellipse') {
    return (
      <ellipse
        cx={ann.cx ?? 0}
        cy={ann.cy ?? 0}
        rx={ann.rx ?? 1}
        ry={ann.ry ?? 1}
        fill="none"
        {...commonProps}
      />
    );
  }
  if (ann.kind === 'rect') {
    return (
      <rect
        x={ann.x ?? 0}
        y={ann.y ?? 0}
        width={ann.width ?? 1}
        height={ann.height ?? 1}
        rx={4}
        fill="none"
        {...commonProps}
      />
    );
  }
  if (ann.kind === 'line') {
    return (
      <line
        x1={ann.x1 ?? 0}
        y1={ann.y1 ?? 0}
        x2={ann.x2 ?? 0}
        y2={ann.y2 ?? 0}
        {...commonProps}
      />
    );
  }
  if (ann.kind === 'text') {
    return (
      <text
        x={ann.x ?? 24}
        y={ann.y ?? 80}
        fontSize={14}
        fontWeight={600}
        className={`${fillClass} select-none`}
        style={onClick ? { cursor: 'pointer' } : undefined}
        onClick={
          onClick
            ? (e) => {
                e.stopPropagation();
                onClick();
              }
            : undefined
        }
      >
        {ann.text || ''}
      </text>
    );
  }
  return (
    <path
      d={ann.d || ''}
      fill="none"
      strokeDasharray={ann.tool === 'Pencil' ? '1 2.2' : undefined}
      {...commonProps}
    />
  );
}
