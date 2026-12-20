
import { useEffect, useRef, useState } from 'react';
import type {
  AnnotationTool,
  DocItem,
  InkColorKey,
  VectorAnnotation,
} from '../types';
import { getFileBlob } from '../storage/fileBlobs';
import {
  buildExportedAnnotatedPdf,
  exportAnnotatedImagePng,
  getDocPlainText,
  triggerDownload,
} from '../utils/documentEngine';
import { Icon } from '../components/DocBadges';
import { AnnotationSvgElement, renderHighlightText } from '../components/DocumentPageSurface';
import { RealDocxView, RealMediaView, RealPdfPageCanvas } from '../components/RealDocumentCanvas';
import { TextPromptModal } from '../components/Overlays';

const SWATCHES: { key: InkColorKey; label: string; bgClass: string }[] = [
  { key: 'indigo', label: 'Indigo ink', bgClass: 'bg-light-primary' },
  { key: 'charcoal', label: 'Charcoal ink', bgClass: 'bg-light-on-surface' },
  { key: 'crimson', label: 'Crimson ink', bgClass: 'bg-doc-pdf-fg' },
  { key: 'forest', label: 'Forest ink', bgClass: 'bg-doc-excel-fg' },
  { key: 'amber', label: 'Amber ink', bgClass: 'bg-doc-ppt-fg' },
  { key: 'highlight', label: 'Highlighter yellow', bgClass: 'bg-light-warning-container border border-light-outline' },
];

const SIZES = [
  { px: 2, label: 'Thin stroke 2px', dotClass: 'w-1.5 h-1.5' },
  { px: 3, label: 'Medium stroke 3px', dotClass: 'w-2.5 h-2.5' },
  { px: 6, label: 'Thick stroke 6px', dotClass: 'w-3.5 h-3.5' },
];

const SVG_W = 358;
const SVG_H = 520;

export function EditorView({
  doc,
  annotations,
  allAnnotations,
  palmRejection,
  autoSaveAnnotations = true,
  onTogglePalmRejection,
  onSaveAnnotations,
  onSaveEditedText,
  onDone,
  onToast,
}: {
  doc: DocItem;
  annotations: VectorAnnotation[];
  allAnnotations: Record<string, VectorAnnotation[]>;
  palmRejection: boolean;
  autoSaveAnnotations?: boolean;
  onTogglePalmRejection: () => void;
  onSaveAnnotations: (items: VectorAnnotation[]) => void;
  onSaveEditedText: (text: string) => void;
  onDone: () => void;
  onToast: (msg: string) => void;
}) {
  const [blobBytes, setBlobBytes] = useState<ArrayBuffer | null>(null);
  const [items, setItems] = useState<VectorAnnotation[]>(annotations);
  const [redoStack, setRedoStack] = useState<VectorAnnotation[][]>([]);
  const [history, setHistory] = useState<VectorAnnotation[][]>([]);
  const [currentTool, setCurrentTool] = useState<AnnotationTool>('Fountain Pen');
  const [currentColor, setCurrentColor] = useState<InkColorKey>('indigo');
  const [currentSize, setCurrentSize] = useState<number>(3);
  const [draft, setDraft] = useState<VectorAnnotation | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingTextPt, setPendingTextPt] = useState<{ x: number; y: number } | null>(null);
  const [mode, setMode] = useState<'annotate' | 'text'>('annotate');
  const [textDraft, setTextDraft] = useState(() => getDocPlainText(doc));
  const [exporting, setExporting] = useState(false);
  const [hasUnsaved, setHasUnsaved] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const startPtRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const drawingRef = useRef(false);
  const stylusSeenRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    getFileBlob(doc.id)
      .then((buf) => {
        if (!cancelled) setBlobBytes(buf);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [doc.id]);

  const pageContent =
    doc.pages && doc.pages.length > 0
      ? doc.pages[(doc.currentPage - 1) % doc.pages.length]
      : {
          sectionLabel: doc.ext,
          heading: doc.displayTitle,
          body: doc.editedText
            ? doc.editedText.split(/\n{2,}/)
            : doc.rawText
            ? doc.rawText.split(/\n+/).slice(0, 30)
            : ['Draw annotations directly on this page and click Export to save your modified file.'],
        };

  const commit = (next: VectorAnnotation[]) => {
    setHistory((h) => [...h, items]);
    setRedoStack([]);
    setItems(next);
    if (autoSaveAnnotations) {
      onSaveAnnotations(next);
      setHasUnsaved(false);
    } else {
      setHasUnsaved(true);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [items, ...r]);
    setItems(prev);
    if (autoSaveAnnotations) {
      onSaveAnnotations(prev);
      setHasUnsaved(false);
    } else {
      setHasUnsaved(true);
    }
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[0];
    setRedoStack((r) => r.slice(1));
    setHistory((h) => [...h, items]);
    setItems(next);
    if (autoSaveAnnotations) {
      onSaveAnnotations(next);
      setHasUnsaved(false);
    } else {
      setHasUnsaved(true);
    }
  };

  const getSvgPoint = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * SVG_W),
      y: Math.round(((e.clientY - rect.top) / rect.height) * SVG_H),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (currentTool === 'Eraser' || currentTool === 'Lasso Select') return;
    if (e.pointerType === 'pen') {
      stylusSeenRef.current = true;
    } else if (palmRejection && e.pointerType === 'touch') {
      const isWidePalm = (e.width || 0) > 24 || (e.height || 0) > 24;
      if (stylusSeenRef.current || isWidePalm) return;
    }
    const pt = getSvgPoint(e);
    if (currentTool === 'Text Box') {
      setPendingTextPt(pt);
      return;
    }

    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // Some Android WebViews throw on rapid touch cancel
    }
    drawingRef.current = true;
    startPtRef.current = pt;
    const id = `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isHighlight = currentTool === 'Highlighter';
    const strokeWidth = isHighlight
      ? Math.max(12, currentSize * 3.5)
      : currentTool === 'Calligraphy Pen'
      ? currentSize + 2
      : currentSize;

    const base: VectorAnnotation = {
      id,
      tool: currentTool,
      color: isHighlight && currentColor === 'indigo' ? 'highlight' : currentColor,
      strokeWidth,
      opacity: isHighlight ? 0.42 : 1,
      kind:
        currentTool === 'Circle Shape'
          ? 'ellipse'
          : currentTool === 'Square Shape'
          ? 'rect'
          : currentTool === 'Direct Line'
          ? 'line'
          : 'path',
    };

    if (base.kind === 'ellipse') {
      base.cx = pt.x;
      base.cy = pt.y;
      base.rx = 1;
      base.ry = 1;
    } else if (base.kind === 'rect') {
      base.x = pt.x;
      base.y = pt.y;
      base.width = 1;
      base.height = 1;
    } else if (base.kind === 'line') {
      base.x1 = pt.x;
      base.y1 = pt.y;
      base.x2 = pt.x;
      base.y2 = pt.y;
    } else {
      base.d = `M${pt.x} ${pt.y}`;
    }

    setDraft(base);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current || !draft) return;
    const pt = getSvgPoint(e);
    const { x: sx, y: sy } = startPtRef.current;

    if (draft.kind === 'ellipse') {
      setDraft({ ...draft, rx: Math.abs(pt.x - sx), ry: Math.abs(pt.y - sy) });
    } else if (draft.kind === 'rect') {
      setDraft({
        ...draft,
        x: Math.min(sx, pt.x),
        y: Math.min(sy, pt.y),
        width: Math.abs(pt.x - sx),
        height: Math.abs(pt.y - sy),
      });
    } else if (draft.kind === 'line') {
      setDraft({ ...draft, x2: pt.x, y2: pt.y });
    } else {
      setDraft({ ...draft, d: `${draft.d} L${pt.x} ${pt.y}` });
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !draft) return;
    drawingRef.current = false;
    commit([...items, draft]);
    setDraft(null);
  };

  const handleAnnotationClick = (annId: string) => {
    if (currentTool === 'Eraser') {
      commit(items.filter((a) => a.id !== annId));
      onToast('Stroke erased');
    } else if (currentTool === 'Lasso Select') {
      setSelectedId((prev) => (prev === annId ? null : annId));
    }
  };

  const handleSaveAndExport = async () => {
    if (exporting) return;

    setExporting(true);
    try {
      onSaveAnnotations(items);
      setHasUnsaved(false);

      const updatedDoc: DocItem =
        mode === 'text' ? { ...doc, editedText: textDraft } : doc;

      if (mode === 'text') {
        onSaveEditedText(textDraft);
      }

      const mergedMap: Record<string, VectorAnnotation[]> = {
        ...allAnnotations,
        [`${doc.id}:${doc.currentPage}`]: items,
      };

      const base = doc.name.replace(/\.[^.]+$/, '');

      if (mode === 'text' && ['TXT', 'MD', 'CSV', 'JSON', 'HTML', 'XML', 'LOG'].includes(doc.ext)) {
        const filename = `${base}_edited.${doc.ext.toLowerCase()}`;

        await triggerDownload(
          textDraft,
          filename,
          'text/plain;charset=utf-8'
        );

        onToast(`Saved ${filename} to Downloads`);
      } else if (doc.category === 'images' && blobBytes) {
        const png = await exportAnnotatedImagePng(blobBytes, doc.mimeType, items);
        const filename = `${base}_annotated.png`;

        await triggerDownload(png, filename, 'image/png');

        onToast(`Saved ${filename} to Downloads`);
      } else {
        const pdfBytes = await buildExportedAnnotatedPdf(updatedDoc, mergedMap, blobBytes);
        const filename = `${base}_edited.pdf`;

        await triggerDownload(pdfBytes, filename, 'application/pdf');

        onToast(`Saved ${filename} to Downloads`);
      }
    } catch (error) {
      console.error('[DOCURA EDITOR EXPORT ERROR]', error);

      onToast(
        error instanceof Error
          ? error.message
          : 'Could not export file'
      );
    } finally {
      setExporting(false);
    }
  };

  const toolButtons: {
    tool: AnnotationTool;
    label: string;
    node: React.ReactNode;
    dividerAfter?: boolean;
  }[] = [
    {
      tool: 'Fountain Pen',
      label: 'Fountain',
      node: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 19L19 12L22 15L15 22H12V19Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M18 13L16.5 5.5L2 2L5.5 16.5L13 18L18 13Z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
          <path d="M2 2L9.586 9.586" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      tool: 'Ballpoint Pen',
      label: 'Ballpoint',
      node: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M17 3A2.828 2.828 0 1 1 21 7L7.5 20.5L2 22L3.5 16.5L17 3Z" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    { tool: 'Calligraphy Pen', label: 'Brush', node: <Icon name="stylus_note" size={20} /> },
    { tool: 'Pencil', label: 'Pencil', node: <Icon name="edit" size={20} /> },
    { tool: 'Highlighter', label: 'Highlight', node: <Icon name="ink_highlighter" size={20} /> },
    { tool: 'Eraser', label: 'Eraser', node: <Icon name="ink_eraser" size={20} />, dividerAfter: true },
    {
      tool: 'Circle Shape',
      label: 'Circle',
      node: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      ),
    },
    {
      tool: 'Square Shape',
      label: 'Square',
      node: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="2" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      ),
    },
    {
      tool: 'Direct Line',
      label: 'Line',
      node: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <line x1="4" y1="20" x2="20" y2="4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ),
    },
    { tool: 'Text Box', label: 'Text', node: <Icon name="title" size={20} /> },
    { tool: 'Lasso Select', label: 'Lasso', node: <Icon name="lasso_select" size={20} /> },
  ];

  const canEditText = doc.category !== 'images' && doc.category !== 'audio' && doc.category !== 'video';

  return (
    <div className="min-h-screen w-full bg-light-background flex flex-col relative pb-40">
      <header className="sticky top-0 z-30 bg-light-surface border-b border-light-outline-variant px-gutter-sm lg:px-6 safe-reader-bar flex items-center justify-between gap-gutter-xs">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <button
            type="button"
            onClick={() => {
              onSaveAnnotations(items);
              if (mode === 'text') onSaveEditedText(textDraft);
              onToast('Changes saved locally');
              onDone();
            }}
            aria-label="Save and exit edit mode"
            className="inline-flex items-center gap-1 h-9 px-gutter-md rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90 shrink-0"
          >
            <Icon name="check" size={18} />
            <span>Done</span>
          </button>

          <button
            type="button"
            disabled={exporting}
            onClick={handleSaveAndExport}
            aria-label="Export edited file to Downloads"
            className="inline-flex items-center gap-1 h-9 px-3 rounded-full border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-md shrink-0 disabled:opacity-50"
          >
            <Icon name="download" size={18} />
            <span className="hidden sm:inline">{exporting ? 'Exporting...' : 'Save to Downloads'}</span>
          </button>

          <div className="hidden md:flex flex-col min-w-0 ml-1">
            <h1 className="font-title text-title-sm text-light-on-surface truncate">
              {doc.name}
            </h1>
            <span className="font-body text-body-sm text-light-primary tabular-nums truncate">
              {mode === 'text' ? 'Text Editor' : `${currentTool} · ${currentSize}px`}
              {hasUnsaved ? ' · Unsaved' : ''}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {canEditText && (
            <div className="flex items-center rounded-full bg-light-surface-container p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setMode('annotate')}
                className={`px-2.5 py-1 rounded-full font-label text-label-sm ${
                  mode === 'annotate'
                    ? 'bg-light-surface text-light-primary shadow-sm'
                    : 'text-light-on-surface-variant'
                }`}
              >
                Ink
              </button>
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`px-2.5 py-1 rounded-full font-label text-label-sm ${
                  mode === 'text'
                    ? 'bg-light-surface text-light-primary shadow-sm'
                    : 'text-light-on-surface-variant'
                }`}
              >
                Text
              </button>
            </div>
          )}

          {mode === 'annotate' && selectedId && (
            <button
              type="button"
              onClick={() => {
                commit(items.filter((a) => a.id !== selectedId));
                setSelectedId(null);
              }}
              aria-label="Delete selected annotation"
              className="w-10 h-10 rounded-full flex items-center justify-center text-light-error hover:bg-light-error-container"
            >
              <Icon name="delete" size={20} />
            </button>
          )}
          {mode === 'annotate' && (
            <>
              <button
                type="button"
                disabled={history.length === 0}
                onClick={handleUndo}
                aria-label="Undo last stroke"
                className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface hover:bg-light-surface-container disabled:opacity-35"
              >
                <Icon name="undo" size={20} />
              </button>
              <button
                type="button"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                aria-label="Redo stroke"
                className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container disabled:opacity-35"
              >
                <Icon name="redo" size={20} />
              </button>
              <button
                type="button"
                onClick={() => {
                  onTogglePalmRejection();
                  onToast(palmRejection ? 'Touch drawing enabled' : 'Palm rejection enabled');
                }}
                aria-label="Palm rejection"
                aria-pressed={palmRejection}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  palmRejection
                    ? 'bg-light-primary-container text-light-primary'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container'
                }`}
              >
                <Icon name="pan_tool" size={20} />
              </button>
            </>
          )}
        </div>
      </header>

      <main className="flex-1 p-gutter-md lg:p-8 flex justify-center">
        {mode === 'text' ? (
          <div className="w-full max-w-[780px] bg-light-surface rounded-lg border border-light-outline-variant p-gutter-lg shadow-[0_2px_12px_rgba(23,25,31,0.05)] flex flex-col gap-3">
            <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant">
              <span className="font-title text-title-sm text-light-on-surface">
                Editing text content of {doc.name}
              </span>
              <span className="font-mono text-mono-sm tabular-nums">
                {textDraft.length} chars
              </span>
            </div>
            <textarea
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              className="w-full min-h-[520px] p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface leading-relaxed focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary resize-y"
            />
          </div>
        ) : (
          <div className="relative w-full max-w-[780px] bg-light-surface rounded-lg border border-light-outline-variant shadow-[0_2px_12px_rgba(23,25,31,0.05)] flex flex-col min-h-[560px] overflow-hidden select-none">
            {doc.category === 'pdf' && blobBytes ? (
              <RealPdfPageCanvas bytes={blobBytes} pageNumber={doc.currentPage} scale={1.5} />
            ) : doc.category === 'images' && blobBytes ? (
              <div className="p-4">
                <RealMediaView doc={doc} bytes={blobBytes} />
              </div>
            ) : doc.ext === 'DOCX' && blobBytes && doc.editedText === undefined ? (
              <div className="p-gutter-xl lg:p-10">
                <RealDocxView bytes={blobBytes} fallbackTitle={doc.name} />
              </div>
            ) : (
              <div className="p-gutter-xl lg:p-10 flex flex-col gap-gutter-lg">
                <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md">
                  <span className="px-gutter-sm py-0.5 rounded-sm bg-doc-pdf-bg text-doc-pdf-fg font-mono text-mono-sm">
                    {pageContent.sectionLabel}
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                    p. {doc.currentPage}
                  </span>
                </div>

                <div className="flex flex-col gap-gutter-md">
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    {pageContent.heading}
                  </h2>
                  {pageContent.body.map((para, i) => (
                    <p key={i} className="font-body text-body-md text-light-on-surface leading-relaxed text-pretty">
                      {renderHighlightText(para, undefined, pageContent.highlightedPhrase)}
                    </p>
                  ))}
                </div>
              </div>
            )}

            <svg
              ref={svgRef}
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              preserveAspectRatio="none"
              className={`absolute inset-0 w-full h-full touch-none z-20 ${
                currentTool === 'Eraser'
                  ? 'cursor-not-allowed'
                  : currentTool === 'Text Box'
                  ? 'cursor-text'
                  : currentTool === 'Lasso Select'
                  ? 'cursor-pointer'
                  : 'cursor-crosshair'
              }`}
              aria-label="Document annotation canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              {items.map((ann) => (
                <AnnotationSvgElement
                  key={ann.id}
                  ann={ann}
                  selected={ann.id === selectedId}
                  onClick={
                    currentTool === 'Eraser' || currentTool === 'Lasso Select'
                      ? () => handleAnnotationClick(ann.id)
                      : undefined
                  }
                />
              ))}
              {draft && <AnnotationSvgElement ann={draft} />}
            </svg>
          </div>
        )}
      </main>

      {mode === 'annotate' && (
        <section
          aria-label="Annotation tools"
          className="fixed bottom-0 left-0 right-0 lg:left-1/2 lg:-translate-x-1/2 lg:max-w-[780px] lg:rounded-t-2xl lg:border-x z-30 bg-light-surface border-t border-light-outline-variant shadow-[0_-4px_24px_rgba(23,25,31,0.1)] flex flex-col safe-bottom-bar"
        >
          <div className="flex items-center gap-gutter-xs overflow-x-auto no-scrollbar px-gutter-md py-gutter-sm border-b border-light-outline-variant lg:justify-center">
            {toolButtons.map((btn) => {
              const active = currentTool === btn.tool;
              return (
                <div key={btn.tool} className="flex items-center shrink-0">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCurrentTool(btn.tool);
                      if (btn.tool !== 'Lasso Select') setSelectedId(null);
                    }}
                    className={`shrink-0 flex flex-col items-center gap-0.5 px-2.5 py-1.5 rounded-md transition-colors ${
                      active
                        ? 'bg-light-primary-container text-light-primary'
                        : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                    }`}
                  >
                    {btn.node}
                    <span className="font-label text-label-sm whitespace-nowrap">{btn.label}</span>
                  </button>
                  {btn.dividerAfter && (
                    <div className="w-px h-8 bg-light-outline-variant shrink-0 mx-1.5" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="px-gutter-md py-gutter-sm flex items-center justify-between lg:justify-center gap-gutter-md lg:gap-10">
            <div className="flex items-center gap-gutter-sm" role="group" aria-label="Ink colors">
              {SWATCHES.map((sw) => {
                const active = currentColor === sw.key;
                return (
                  <button
                    key={sw.key}
                    type="button"
                    aria-label={sw.label}
                    aria-pressed={active}
                    onClick={() => setCurrentColor(sw.key)}
                    className={`w-6 h-6 rounded-full ${sw.bgClass} transition-transform ${
                      active ? 'ring-2 ring-offset-2 ring-light-primary scale-105' : 'hover:scale-105'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-gutter-xs" role="group" aria-label="Stroke thickness">
              {SIZES.map((sz) => {
                const active = currentSize === sz.px;
                return (
                  <button
                    key={sz.px}
                    type="button"
                    aria-label={sz.label}
                    aria-pressed={active}
                    onClick={() => setCurrentSize(sz.px)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                      active ? 'bg-light-primary-container' : 'hover:bg-light-surface-container'
                    }`}
                  >
                    <span
                      className={`${sz.dotClass} rounded-full ${
                        active ? 'bg-light-primary' : 'bg-light-on-surface'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <TextPromptModal
        open={Boolean(pendingTextPt)}
        title="Add Text Annotation"
        placeholder="Enter margin note..."
        submitLabel="Place Note"
        onSubmit={(text) => {
          if (!pendingTextPt) return;
          commit([
            ...items,
            {
              id: `ann-text-${Date.now()}`,
              kind: 'text',
              tool: 'Text Box',
              color: currentColor,
              strokeWidth: 1,
              x: pendingTextPt.x,
              y: pendingTextPt.y,
              text,
            },
          ]);
          setPendingTextPt(null);
        }}
        onClose={() => setPendingTextPt(null)}
      />
    </div>
  );
}
