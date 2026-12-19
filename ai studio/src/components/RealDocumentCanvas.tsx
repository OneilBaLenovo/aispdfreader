import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { DocItem } from '../types';
import { formatBytes } from '../data/seedData';
import {
  extractZipEntryBytes,
  listZipEntries,
  loadPdfDocument,
  parseDocxFile,
  triggerDownload,
} from '../utils/documentEngine';
import {
  parseEpubRich,
  parsePptxRich,
  type RichEpubBook,
  type RichPptxDeck,
  type RichPptxSlide,
} from '../utils/richParsers';
import { Icon } from './DocBadges';

/** Renders an actual PDF page from binary ArrayBuffer onto a crisp HiDPI canvas */
export function RealPdfPageCanvas({
  bytes,
  pageNumber,
  scale = 1.6,
  onPageCount,
  onError,
}: {
  bytes: ArrayBuffer;
  pageNumber: number;
  scale?: number;
  onPageCount?: (count: number) => void;
  onError?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const onPageCountRef = useRef(onPageCount);
  const onErrorRef = useRef(onError);
  onPageCountRef.current = onPageCount;
  onErrorRef.current = onError;

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel?: () => void; promise: Promise<void> } | null = null;
    let loadedPdf: { cleanup: (keepLoadedFonts?: boolean) => Promise<unknown> } | null = null;

    async function render() {
      setLoading(true);
      setFailed(false);
      try {
        const pdf = await loadPdfDocument(bytes);
        if (cancelled) {
          pdf.cleanup().catch(() => {});
          return;
        }
        loadedPdf = pdf;
        onPageCountRef.current?.(pdf.numPages);
        const safePage = Math.max(1, Math.min(pdf.numPages, pageNumber));
        const page = await pdf.getPage(safePage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = '100%';
        canvas.style.height = 'auto';

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({ canvas, canvasContext: ctx, viewport });
        renderTask = task;
        await task.promise;
        if (!cancelled) setLoading(false);
      } catch (err) {
        if (cancelled) return;
        if ((err as { name?: string })?.name === 'RenderingCancelledException') return;
        setFailed(true);
        setLoading(false);
        onErrorRef.current?.();
      }
    }

    render();
    return () => {
      cancelled = true;
      renderTask?.cancel?.();
      loadedPdf?.cleanup().catch(() => {});
    };
  }, [bytes, pageNumber, scale]);

  if (failed) {
    return (
      <div className="p-8 text-center text-light-on-surface-variant font-body text-body-sm">
        Unable to render binary PDF page preview.
      </div>
    );
  }

  return (
    <div className="relative w-full bg-white">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-light-surface/70 z-10">
          <span className="px-3 py-1.5 rounded-full bg-light-surface border border-light-outline-variant shadow-sm font-label text-label-sm text-light-on-surface-variant">
            Rendering page {pageNumber}...
          </span>
        </div>
      )}
      <canvas ref={canvasRef} className="block w-full h-auto" />
    </div>
  );
}

/** Small thumbnail canvas for Jump-to-Page sheet inside PDF reader */
export function RealPdfThumbCanvas({
  bytes,
  pageNumber,
}: {
  bytes: ArrayBuffer;
  pageNumber: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel?: () => void; promise: Promise<void> } | null = null;
    let loadedPdf: { cleanup: (keepLoadedFonts?: boolean) => Promise<unknown> } | null = null;
    loadPdfDocument(bytes)
      .then((pdf) => {
        if (cancelled) {
          pdf.cleanup().catch(() => {});
          return null;
        }
        loadedPdf = pdf;
        return pdf.getPage(Math.max(1, Math.min(pdf.numPages, pageNumber)));
      })
      .then((page) => {
        if (!page || cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({ scale: 0.32 });
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const task = page.render({ canvas, canvasContext: ctx, viewport });
        renderTask = task;
        return task.promise;
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      renderTask?.cancel?.();
      loadedPdf?.cleanup().catch(() => {});
    };
  }, [bytes, pageNumber]);

  return <canvas ref={canvasRef} className="w-full h-full object-contain bg-white rounded-sm" />;
}

/** Safely converts parsed HTML string into React nodes using DOMParser (zero dangerouslySetInnerHTML) */
export function domNodeToReact(node: ChildNode, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (['script', 'style', 'iframe', 'object', 'embed', 'form'].includes(tag)) return null;

  const children = Array.from(el.childNodes).map((c, i) => domNodeToReact(c, `${key}-${i}`));

  switch (tag) {
    case 'h1':
      return (
        <h1 key={key} className="font-headline text-[24px] lg:text-[28px] leading-tight mt-5 mb-2.5 text-current">
          {children}
        </h1>
      );
    case 'h2':
      return (
        <h2 key={key} className="font-headline text-[20px] lg:text-[22px] leading-snug mt-5 mb-2 text-current">
          {children}
        </h2>
      );
    case 'h3':
    case 'h4':
      return (
        <h3 key={key} className="font-title text-[16px] lg:text-[18px] mt-4 mb-1.5 text-current">
          {children}
        </h3>
      );
    case 'p':
      return (
        <p key={key} className="leading-[1.72] mb-3.5 text-current">
          {children}
        </p>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className="border-l-[3px] border-light-primary/60 pl-4 my-4 italic opacity-85"
        >
          {children}
        </blockquote>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc pl-6 mb-3.5 space-y-1.5 text-current">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal pl-6 mb-3.5 space-y-1.5 text-current">
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} className="leading-relaxed">
          {children}
        </li>
      );
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-semibold">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return <u key={key}>{children}</u>;
    case 's':
    case 'del':
      return <s key={key}>{children}</s>;
    case 'sup':
      return <sup key={key}>{children}</sup>;
    case 'sub':
      return <sub key={key}>{children}</sub>;
    case 'code':
      return (
        <code key={key} className="px-1.5 py-0.5 rounded bg-light-surface-container font-mono text-[0.9em]">
          {children}
        </code>
      );
    case 'pre':
      return (
        <pre key={key} className="p-3.5 my-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant overflow-x-auto font-mono text-[13px] leading-relaxed">
          {children}
        </pre>
      );
    case 'hr':
      return <hr key={key} className="my-5 border-light-outline-variant" />;
    case 'br':
      return <br key={key} />;
    case 'img': {
      const src = el.getAttribute('src') || '';
      const safeSrc = /^(data:image\/|https?:)/i.test(src) ? src : '';
      if (!safeSrc) return null;
      return (
        <img
          key={key}
          src={safeSrc}
          alt={el.getAttribute('alt') || 'Document image'}
          className="max-w-full h-auto rounded-md my-3 border border-light-outline-variant/60 mx-auto block"
        />
      );
    }
    case 'table':
      return (
        <div key={key} className="overflow-x-auto my-4 border border-light-outline-variant rounded-md">
          <table className="w-full border-collapse text-left text-[13px]">{children}</table>
        </div>
      );
    case 'thead':
      return <thead key={key} className="bg-light-surface-container-low">{children}</thead>;
    case 'tbody':
      return <tbody key={key} className="divide-y divide-light-outline-variant">{children}</tbody>;
    case 'tr':
      return <tr key={key} className="divide-x divide-light-outline-variant">{children}</tr>;
    case 'th':
      return (
        <th key={key} className="px-3 py-2 font-semibold text-current">
          {children}
        </th>
      );
    case 'td':
      return (
        <td key={key} className="px-3 py-2 text-current align-top">
          {children}
        </td>
      );
    case 'a': {
      const href = el.getAttribute('href') || '#';
      const safeHref = /^(https?:|mailto:|#)/i.test(href) ? href : '#';
      return (
        <a key={key} href={safeHref} target="_blank" rel="noopener noreferrer" className="text-light-primary underline">
          {children}
        </a>
      );
    }
    default:
      return <div key={key}>{children}</div>;
  }
}

/** Authentic Word (.docx) document sheet renderer preserving images, tables, formatting & word count */
export function RealDocxView({
  bytes,
  fallbackTitle,
  onMeta,
}: {
  bytes: ArrayBuffer;
  fallbackTitle: string;
  onMeta?: (info: { wordCount: number }) => void;
}) {
  const [nodes, setNodes] = useState<React.ReactNode[] | null>(null);
  const [error, setError] = useState(false);

  const onMetaRef = useRef(onMeta);
  onMetaRef.current = onMeta;

  useEffect(() => {
    let cancelled = false;
    setError(false);
    parseDocxFile(bytes)
      .then(({ html, text }) => {
        if (cancelled) return;
        const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
        onMetaRef.current?.({ wordCount });
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const rendered = Array.from(parsed.body.childNodes).map((n, i) =>
          domNodeToReact(n, `docx-${i}`)
        );
        setNodes(rendered);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bytes]);

  if (error) {
    return (
      <p className="font-body text-body-md text-light-on-surface-variant">
        Could not parse DOCX markup for {fallbackTitle}.
      </p>
    );
  }
  if (!nodes) {
    return (
      <div className="py-12 text-center font-body text-body-sm text-light-on-surface-variant">
        Formatting Word document...
      </div>
    );
  }
  return <div className="docx-content font-body text-[15px] text-[#1D2026]">{nodes}</div>;
}

/** Render a single faithful PPTX slide with positioned elements, images, fills, and typography */
function RichSlideSurface({
  slide,
  aspectRatio,
  isThumb = false,
}: {
  slide: RichPptxSlide;
  aspectRatio: number;
  isThumb?: boolean;
}) {
  return (
    <div
      className="relative w-full overflow-hidden rounded-md border border-light-outline-variant shadow-[0_2px_12px_rgba(23,25,31,0.08)]"
      style={{
        aspectRatio: `${aspectRatio}`,
        backgroundColor: slide.backgroundHex || '#FFFFFF',
      }}
    >
      {slide.elements.length === 0 ? (
        <div className="w-full h-full flex items-center justify-center text-light-on-surface-variant text-xs">
          Slide {slide.number}
        </div>
      ) : (
        slide.elements.map((el) => {
          const baseStyle: React.CSSProperties = {
            position: 'absolute',
            left: `${el.xPct}%`,
            top: `${el.yPct}%`,
            width: `${el.wPct}%`,
            height: `${el.hPct}%`,
            transform: el.rotationDeg ? `rotate(${el.rotationDeg}deg)` : undefined,
            backgroundColor: el.fillHex,
            border: el.borderHex ? `1px solid ${el.borderHex}` : undefined,
            overflow: 'hidden',
          };

          if (el.kind === 'image' && el.imageUrl) {
            return (
              <img
                key={el.id}
                src={el.imageUrl}
                alt=""
                draggable={false}
                style={{ ...baseStyle, objectFit: 'contain' }}
              />
            );
          }

          if (el.kind === 'shape') {
            return <div key={el.id} style={baseStyle} />;
          }

          const justify =
            el.valign === 'middle' ? 'center' : el.valign === 'bottom' ? 'flex-end' : 'flex-start';

          return (
            <div
              key={el.id}
              style={{
                ...baseStyle,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: justify,
                padding: isThumb ? '2%' : '1.4%',
              }}
            >
              {el.paragraphs?.map((p, idx) => {
                // Scale PPTX pt font sizes proportionally to slide viewport width using clamp/vw-like sizing
                const pt = p.fontSizePt || (idx === 0 ? 20 : 14);
                const fontSize = isThumb
                  ? `${Math.max(4, Math.round(pt * 0.28))}px`
                  : `${Math.max(10, Math.min(38, Math.round(pt * 0.85)))}px`;
                return (
                  <p
                    key={idx}
                    style={{
                      textAlign: p.align || 'left',
                      fontWeight: p.bold ? 700 : 400,
                      fontStyle: p.italic ? 'italic' : 'normal',
                      color: p.colorHex || '#17191F',
                      fontSize,
                      lineHeight: 1.24,
                      marginBottom: isThumb ? '1px' : '0.28em',
                      wordBreak: 'break-word',
                    }}
                  >
                    {p.bullet ? `• ${p.text}` : p.text}
                  </p>
                );
              })}
            </div>
          );
        })
      )}
    </div>
  );
}

/** Dedicated PowerPoint (.pptx) Presentation Reader showing real slide layout, images, notes & thumbnails */
export function RealPptxDeckView({
  bytes,
  slideIndex,
  onSelectSlide,
  onSlideCount,
}: {
  bytes: ArrayBuffer;
  slideIndex: number;
  onSelectSlide: (idx: number) => void;
  onSlideCount?: (count: number) => void;
}) {
  const [deck, setDeck] = useState<RichPptxDeck | null>(null);
  const [error, setError] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  const onSlideCountRef = useRef(onSlideCount);
  onSlideCountRef.current = onSlideCount;

  useEffect(() => {
    let cancelled = false;
    setError(false);
    parsePptxRich(bytes)
      .then((parsed) => {
        if (cancelled) return;
        setDeck(parsed);
        onSlideCountRef.current?.(Math.max(1, parsed.slides.length));
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bytes]);

  useEffect(() => {
    if (!deck) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onSelectSlide(Math.min(deck.slides.length - 1, slideIndex + 1));
      if (e.key === 'ArrowLeft') onSelectSlide(Math.max(0, slideIndex - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deck, slideIndex, onSelectSlide]);

  if (error) {
    return (
      <div className="p-8 text-center font-body text-body-md text-light-on-surface-variant">
        Unable to parse PowerPoint presentation layout.
      </div>
    );
  }
  if (!deck) {
    return (
      <div className="p-12 text-center font-body text-body-sm text-light-on-surface-variant">
        Loading PowerPoint slides...
      </div>
    );
  }

  const safeIdx = Math.max(0, Math.min(deck.slides.length - 1, slideIndex));
  const slide = deck.slides[safeIdx];

  return (
    <div className="flex flex-col gap-4">
      <RichSlideSurface slide={slide} aspectRatio={deck.aspectRatio} />

      {/* Speaker notes drawer toggle */}
      {slide.notes && (
        <div className="bg-light-surface rounded-lg border border-light-outline-variant overflow-hidden">
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-light-surface-container-low"
          >
            <span className="inline-flex items-center gap-2 font-label text-label-md text-light-on-surface">
              <Icon name="speaker_notes" size={18} className="text-doc-ppt-fg" />
              Speaker Notes
            </span>
            <Icon name={showNotes ? 'expand_less' : 'expand_more'} size={20} className="text-light-on-surface-variant" />
          </button>
          {showNotes && (
            <div className="px-4 pb-3 pt-1 border-t border-light-outline-variant font-body text-body-sm text-light-on-surface-variant leading-relaxed">
              {slide.notes}
            </div>
          )}
        </div>
      )}

      {/* Real Miniature Slide Thumbnail Strip */}
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
        {deck.slides.map((s, idx) => {
          const active = idx === safeIdx;
          return (
            <button
              key={s.number}
              type="button"
              onClick={() => onSelectSlide(idx)}
              aria-label={`Slide ${s.number}: ${s.title}`}
              className={`w-32 shrink-0 flex flex-col gap-1 p-1 rounded-md transition-all ${
                active
                  ? 'ring-2 ring-light-primary bg-light-primary-container/40'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <RichSlideSurface slide={s} aspectRatio={deck.aspectRatio} isThumb />
              <span className="font-mono text-[10px] text-light-on-surface-variant tabular-nums text-left px-0.5 truncate">
                {String(s.number).padStart(2, '0')} · {s.title}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Dedicated EPUB E-Book Reader with real cover art, chapters, serif typography, themes & font size */
export function RealEpubReaderView({
  bytes,
  chapterIndex,
  onSelectChapter,
  onChapterCount,
}: {
  bytes: ArrayBuffer;
  chapterIndex: number;
  onSelectChapter: (idx: number) => void;
  onChapterCount?: (count: number) => void;
}) {
  const [book, setBook] = useState<RichEpubBook | null>(null);
  const [theme, setTheme] = useState<'paper' | 'sepia' | 'night'>('paper');
  const [fontSize, setFontSize] = useState(17);
  const [tocOpen, setTocOpen] = useState(false);

  const onChapterCountRef = useRef(onChapterCount);
  onChapterCountRef.current = onChapterCount;

  useEffect(() => {
    let cancelled = false;
    parseEpubRich(bytes)
      .then((parsed) => {
        if (cancelled) return;
        setBook(parsed);
        onChapterCountRef.current?.(Math.max(1, parsed.chapters.length));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bytes]);

  const chapterCount = book?.chapters.length ?? 0;
  const safeIdx = chapterCount > 0 ? Math.max(0, Math.min(chapterCount - 1, chapterIndex)) : 0;
  const chapter = book?.chapters[safeIdx];

  const renderedChapter = useMemo(() => {
    if (!chapter) return [];
    const parsed = new DOMParser().parseFromString(chapter.html, 'text/html');
    return Array.from(parsed.body.childNodes).map((n, i) => domNodeToReact(n, `epub-${safeIdx}-${i}`));
  }, [chapter, safeIdx]);

  if (!book) {
    return (
      <div className="p-12 text-center font-body text-body-sm text-light-on-surface-variant">
        Loading EPUB book chapters...
      </div>
    );
  }

  const themeClass =
    theme === 'sepia'
      ? 'bg-[#FBF3E4] text-[#3B2E1E] border-[#E4D5BC]'
      : theme === 'night'
      ? 'bg-[#17191F] text-[#E6E8EE] border-[#2C313C]'
      : 'bg-light-surface text-[#1B1E24] border-light-outline-variant';

  return (
    <div className="flex flex-col gap-3">
      {/* Dedicated Book Reading Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-light-surface rounded-xl border border-light-outline-variant px-3.5 py-2">
        <button
          type="button"
          onClick={() => setTocOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container text-light-on-surface font-label text-label-sm hover:opacity-90"
        >
          <Icon name="menu_book" size={16} className="text-doc-epub-fg" />
          <span>Chapters ({book.chapters.length})</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            {([
              ['paper', 'bg-white border-light-outline'],
              ['sepia', 'bg-[#F4E6CC] border-[#C9B38D]'],
              ['night', 'bg-[#17191F] border-[#4A5162]'],
            ] as const).map(([t, cls]) => (
              <button
                key={t}
                type="button"
                aria-label={`${t} reading theme`}
                onClick={() => setTheme(t)}
                className={`w-6 h-6 rounded-full border-2 ${cls} ${theme === t ? 'ring-2 ring-light-primary ring-offset-1' : ''}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1 border-l border-light-outline-variant pl-3">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(13, s - 1))}
              className="px-2 py-0.5 rounded font-serif text-xs border border-light-outline-variant text-light-on-surface"
            >
              A-
            </button>
            <span className="font-mono text-[11px] text-light-on-surface-variant w-6 text-center tabular-nums">
              {fontSize}
            </span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(26, s + 1))}
              className="px-2 py-0.5 rounded font-serif text-sm border border-light-outline-variant text-light-on-surface"
            >
              A+
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Chapter TOC */}
      {tocOpen && (
        <div className="bg-light-surface rounded-xl border border-light-outline-variant p-3 max-h-60 overflow-y-auto divide-y divide-light-outline-variant">
          {book.chapters.map((c, idx) => (
            <button
              key={c.href}
              type="button"
              onClick={() => {
                onSelectChapter(idx);
                setTocOpen(false);
              }}
              className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 rounded hover:bg-light-surface-container-low ${
                idx === safeIdx ? 'text-light-primary font-semibold' : 'text-light-on-surface'
              }`}
            >
              <span className="font-body text-body-sm truncate">
                {c.index}. {c.title}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Book Page Surface */}
      <article className={`rounded-xl border p-7 sm:p-11 shadow-[0_2px_14px_rgba(23,25,31,0.06)] min-h-[520px] ${themeClass}`}>
        {safeIdx === 0 && book.coverUrl && (
          <div className="flex flex-col items-center gap-3 pb-8 mb-8 border-b border-current/15 text-center">
            <img
              src={book.coverUrl}
              alt={book.title}
              className="w-40 max-h-56 object-cover rounded-md shadow-md"
            />
            <h1 className="font-headline text-2xl">{book.title}</h1>
            <p className="font-body text-sm opacity-75">{book.author}</p>
          </div>
        )}
        <div
          className="max-w-[65ch] mx-auto"
          style={{ fontSize: `${fontSize}px`, fontFamily: 'Georgia, Cambria, "Times New Roman", serif' }}
        >
          {renderedChapter}
        </div>
      </article>
    </div>
  );
}

/** Simple safe Markdown -> HTML string converter (parsed via DOMParser, zero dangerouslySetInnerHTML) */
function simpleMarkdownToHtml(md: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const lines = md.split('\n');
  const out: string[] = [];
  let inCode = false;
  let codeBuf: string[] = [];

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inCode) {
        out.push(`<pre><code>${esc(codeBuf.join('\n'))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    const inline = (raw: string) =>
      esc(raw)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');

    if (/^###\s+/.test(line)) out.push(`<h3>${inline(line.replace(/^###\s+/, ''))}</h3>`);
    else if (/^##\s+/.test(line)) out.push(`<h2>${inline(line.replace(/^##\s+/, ''))}</h2>`);
    else if (/^#\s+/.test(line)) out.push(`<h1>${inline(line.replace(/^#\s+/, ''))}</h1>`);
    else if (/^>\s+/.test(line)) out.push(`<blockquote>${inline(line.replace(/^>\s+/, ''))}</blockquote>`);
    else if (/^[-*]\s+/.test(line)) out.push(`<ul><li>${inline(line.replace(/^[-*]\s+/, ''))}</li></ul>`);
    else if (/^---+$/.test(line.trim())) out.push('<hr/>');
    else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  return out.join('\n');
}

/** Dedicated Text, Markdown, JSON, HTML & Source Code viewer */
export function RealTextCodeView({
  ext,
  text,
  searchQuery = '',
}: {
  ext: string;
  text: string;
  searchQuery?: string;
}) {
  const upper = ext.toUpperCase();
  const isMd = upper === 'MD' || upper === 'MARKDOWN';
  const isJson = upper === 'JSON';
  const isHtml = upper === 'HTML' || upper === 'HTM';
  const [mode, setMode] = useState<'preview' | 'source'>(isMd || isHtml ? 'preview' : 'source');

  const displayText = useMemo(() => {
    if (isJson) {
      try {
        return JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        return text;
      }
    }
    return text;
  }, [isJson, text]);

  const mdNodes = useMemo(() => {
    if (!isMd || mode !== 'preview') return [];
    const html = simpleMarkdownToHtml(text);
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(parsed.body.childNodes).map((n, i) => domNodeToReact(n, `md-${i}`));
  }, [isMd, mode, text]);

  const lines = useMemo(() => displayText.split('\n'), [displayText]);

  return (
    <div className="bg-light-surface rounded-xl border border-light-outline-variant overflow-hidden shadow-[0_2px_12px_rgba(23,25,31,0.05)]">
      <div className="px-4 py-2.5 bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between gap-3">
        <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
          {upper} · {lines.length} lines · {text.length.toLocaleString()} chars
        </span>
        {(isMd || isHtml) && (
          <div className="inline-flex rounded-full bg-light-surface-container p-0.5 border border-light-outline-variant">
            {(['preview', 'source'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1 rounded-full font-label text-label-sm capitalize transition-colors ${
                  mode === m ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface-variant'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      {isMd && mode === 'preview' ? (
        <div className="p-7 sm:p-10 max-w-[70ch] mx-auto font-body text-[15px] text-light-on-surface">
          {mdNodes}
        </div>
      ) : isHtml && mode === 'preview' ? (
        <iframe
          title="HTML document preview"
          sandbox=""
          srcDoc={text}
          className="w-full min-h-[560px] bg-white border-0"
        />
      ) : (
        <div className="overflow-x-auto max-h-[72vh] overflow-y-auto bg-[#FAFBFC]">
          <table className="w-full border-collapse font-mono text-[13px] leading-[1.6]">
            <tbody>
              {lines.map((ln, idx) => {
                const matched =
                  searchQuery.trim() && ln.toLowerCase().includes(searchQuery.trim().toLowerCase());
                return (
                  <tr key={idx} className={matched ? 'bg-light-warning-container/70' : ''}>
                    <td className="select-none text-right pr-3 pl-3 py-0 text-light-outline w-12 border-r border-light-outline-variant/60 tabular-nums align-top">
                      {idx + 1}
                    </td>
                    <td className="pl-3 pr-4 py-0 whitespace-pre text-[#1C2029]">{ln || ' '}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Dedicated Image, Studio Audio, and Cinema Video viewers */
export function RealMediaView({ doc, bytes }: { doc: DocItem; bytes: ArrayBuffer }) {
  const [url, setUrl] = useState<string>('');
  const [imgDim, setImgDim] = useState<{ w: number; h: number } | null>(null);
  const [darkBg, setDarkBg] = useState(false);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);

  useEffect(() => {
    const blob = new Blob([bytes.slice(0)], { type: doc.mimeType || undefined });
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    return () => URL.revokeObjectURL(objectUrl);
  }, [bytes, doc.mimeType]);

  if (!url) return null;

  if (doc.category === 'images') {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant px-1">
          <span className="font-mono text-mono-sm tabular-nums">
            {doc.ext} {imgDim ? `· ${imgDim.w} × ${imgDim.h} px` : ''} · {doc.sizeLabel}
          </span>
          <button
            type="button"
            onClick={() => setDarkBg((d) => !d)}
            className="px-3 py-1 rounded-full border border-light-outline-variant bg-light-surface text-light-on-surface font-label text-label-sm inline-flex items-center gap-1.5"
          >
            <Icon name={darkBg ? 'light_mode' : 'dark_mode'} size={15} />
            {darkBg ? 'Light mat' : 'Dark mat'}
          </button>
        </div>
        <div
          className={`w-full flex items-center justify-center rounded-xl border border-light-outline-variant overflow-hidden transition-colors p-3 ${
            darkBg ? 'bg-[#0F1115]' : 'bg-light-surface-container-low'
          }`}
        >
          <img
            src={url}
            alt={doc.name}
            onLoad={(e) => {
              const el = e.currentTarget;
              setImgDim({ w: el.naturalWidth, h: el.naturalHeight });
            }}
            className="w-full h-auto max-h-[72vh] object-contain rounded"
          />
        </div>
      </div>
    );
  }

  if (doc.category === 'audio') {
    const togglePlay = () => {
      const a = audioRef.current;
      if (!a) return;
      if (a.paused) a.play().catch(() => {});
      else a.pause();
    };
    const skip = (delta: number) => {
      const a = audioRef.current;
      if (!a) return;
      a.currentTime = Math.max(0, Math.min(duration || 0, a.currentTime + delta));
    };
    const cycleRate = () => {
      const speeds = [0.75, 1, 1.25, 1.5, 2];
      const next = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
      setRate(next);
      if (audioRef.current) audioRef.current.playbackRate = next;
    };

    return (
      <div className="p-7 sm:p-10 rounded-2xl bg-light-surface border border-light-outline-variant shadow-[0_6px_24px_rgba(23,25,31,0.06)] flex flex-col items-center gap-6">
        <audio
          ref={audioRef}
          src={url}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        />

        <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-light-primary-container to-doc-media-bg text-light-primary flex items-center justify-center shadow-inner">
          <Icon name={playing ? 'graphic_eq' : 'headphones'} size={44} />
        </div>

        <div className="text-center max-w-md">
          <div className="font-headline text-headline-md text-light-on-surface break-words">
            {doc.displayTitle}
          </div>
          <div className="font-mono text-mono-sm text-light-on-surface-variant mt-1">
            {doc.ext} · {doc.sizeLabel}
          </div>
        </div>

        {/* Scrub bar */}
        <div className="w-full max-w-md flex flex-col gap-1.5">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={currentTime}
            aria-label="Audio progress"
            onChange={(e) => {
              const val = Number(e.target.value);
              if (audioRef.current) audioRef.current.currentTime = val;
              setCurrentTime(val);
            }}
            className="w-full accent-light-primary cursor-pointer"
          />
          <div className="flex items-center justify-between font-mono text-[11px] text-light-on-surface-variant tabular-nums">
            <span>{formatClock(currentTime)}</span>
            <span>{formatClock(duration)}</span>
          </div>
        </div>

        {/* Transport controls */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={cycleRate}
            className="h-9 px-2.5 rounded-full border border-light-outline-variant font-mono text-xs text-light-on-surface min-w-[46px]"
          >
            {rate}×
          </button>
          <button
            type="button"
            onClick={() => skip(-10)}
            aria-label="Back 10 seconds"
            className="w-11 h-11 rounded-full hover:bg-light-surface-container flex items-center justify-center text-light-on-surface"
          >
            <Icon name="replay_10" size={24} />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause' : 'Play'}
            className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shadow-lg hover:opacity-95 active:scale-95 transition-all"
          >
            <Icon name={playing ? 'pause' : 'play_arrow'} size={30} filled />
          </button>
          <button
            type="button"
            onClick={() => skip(10)}
            aria-label="Forward 10 seconds"
            className="w-11 h-11 rounded-full hover:bg-light-surface-container flex items-center justify-center text-light-on-surface"
          >
            <Icon name="forward_10" size={24} />
          </button>
          <div className="w-[46px]" />
        </div>
      </div>
    );
  }

  if (doc.category === 'video') {
    return (
      <div className="w-full rounded-xl overflow-hidden bg-black border border-light-outline-variant shadow-lg">
        <video controls playsInline src={url} className="w-full max-h-[72vh] block" />
      </div>
    );
  }

  return null;
}

/** Dedicated searchable ZIP archive browser with one-click file extraction */
export function RealArchiveView({
  doc,
  bytes,
  onToast,
}: {
  doc: DocItem;
  bytes: ArrayBuffer;
  onToast: (msg: string) => void;
}) {
  const [entries, setEntries] = useState<{ path: string; size: number; isDir: boolean }[]>(
    doc.archiveEntries || []
  );
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    listZipEntries(bytes)
      .then((list) => {
        if (!cancelled) setEntries(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [bytes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.path.toLowerCase().includes(q));
  }, [entries, query]);

  const fileCount = entries.filter((e) => !e.isDir).length;
  const uncompressed = entries.reduce((sum, e) => sum + e.size, 0);

  const handleExtract = async (path: string) => {
    try {
      const data = await extractZipEntryBytes(bytes, path);
      const name = path.split('/').pop() || path;
      triggerDownload(data, name);
      onToast(`Extracted ${name}`);
    } catch {
      onToast('Could not extract file from archive');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm text-light-on-surface-variant tabular-nums">
        <span>
          {fileCount} {fileCount === 1 ? 'file' : 'files'} · {formatBytes(uncompressed)} uncompressed
        </span>
        <span className="font-mono text-mono-sm">Compressed: {doc.sizeLabel}</span>
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter archive entries..."
        className="h-10 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
      />

      <ul className="border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant max-h-[520px] overflow-y-auto">
        {filtered.map((entry) => (
          <li key={entry.path} className="px-3 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon
                name={entry.isDir ? 'folder' : 'description'}
                size={18}
                className={entry.isDir ? 'text-light-primary' : 'text-light-on-surface-variant'}
              />
              <span className="font-mono text-mono-sm text-light-on-surface truncate">
                {entry.path}
              </span>
            </div>
            {!entry.isDir && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {formatBytes(entry.size)}
                </span>
                <button
                  type="button"
                  onClick={() => handleExtract(entry.path)}
                  className="px-2.5 py-1 rounded-full bg-light-primary-container text-light-primary font-label text-label-sm hover:opacity-90"
                >
                  Extract
                </button>
              </div>
            )}
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="px-3 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
            No matching files in this archive.
          </li>
        )}
      </ul>
    </div>
  );
}
