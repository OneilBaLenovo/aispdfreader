import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BookmarkItem, DocItem, VectorAnnotation } from '../types';
import { getFileBlob } from '../storage/fileBlobs';
import {
  buildExportedAnnotatedPdf,
  exportAnnotatedImagePng,
  exportSpreadsheetToXlsx,
  getDocPlainText,
  triggerDownload,
} from '../utils/documentEngine';
import { colIndexToLetter, extractSpreadsheetFormulas } from '../utils/richParsers';
import { CoverImg, Icon } from '../components/DocBadges';
import { AnnotationSvgElement, renderHighlightText } from '../components/DocumentPageSurface';
import { PinchZoomCanvas } from '../components/PinchZoomCanvas';
import {
  RealArchiveView,
  RealDocxView,
  RealEpubReaderView,
  RealMediaView,
  RealPdfPageCanvas,
  RealPdfThumbCanvas,
  RealPptxDeckView,
  RealTextCodeView,
} from '../components/RealDocumentCanvas';

const TEXT_CODE_EXTS = new Set([
  'TXT',
  'MD',
  'MARKDOWN',
  'JSON',
  'HTML',
  'HTM',
  'XML',
  'LOG',
  'JS',
  'TS',
  'TSX',
  'JSX',
  'CSS',
  'PY',
  'JAVA',
  'C',
  'CPP',
  'H',
  'GO',
  'RS',
  'YML',
  'YAML',
  'INI',
  'SQL',
  'SH',
  'ENV',
  'CSV',
]);

export function ReaderView({
  doc,
  bookmarks,
  annotations,
  allAnnotations,
  defaultZoom,
  showPageNumbers = true,
  onBack,
  onOpenEditor,
  onToggleBookmark,
  onChangePage,
  onUpdateCell,
  onSyncTotalPages,
  onShowDetails,
  onToast,
}: {
  doc: DocItem;
  allDocs?: DocItem[];
  bookmarks: BookmarkItem[];
  annotations: VectorAnnotation[];
  allAnnotations: Record<string, VectorAnnotation[]>;
  defaultZoom: number;
  showPageNumbers?: boolean;
  onBack: () => void;
  onOpenEditor: () => void;
  onToggleBookmark: (docId: string, page: number, label: string) => void;
  onChangePage: (docId: string, page: number) => void;
  onUpdateCell: (docId: string, sheetIdx: number, rowIdx: number, colIdx: number, value: string) => void;
  onSyncTotalPages?: (docId: string, totalPages: number) => void;
  onShowDetails: (doc: DocItem) => void;
  onToast: (msg: string) => void;
}) {
  const [blobBytes, setBlobBytes] = useState<ArrayBuffer | null>(null);
  const [blobLoaded, setBlobLoaded] = useState(false);
  const [scale, setScale] = useState(() => Math.max(1, (defaultZoom || 100) / 100));
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [thumbsOpen, setThumbsOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Format-specific state
  const [wordCount, setWordCount] = useState<number | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [editingCell, setEditingCell] = useState<{ r: number; c: number } | null>(null);
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number } | null>(null);
  const [sheetFilter, setSheetFilter] = useState('');
  const [formulas, setFormulas] = useState<Record<string, string>>({});
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [liveTotalPages, setLiveTotalPages] = useState(doc.totalPages);

  // Reset per-document UI state on document switch
  useEffect(() => {
    setScale(Math.max(1, (defaultZoom || 100) / 100));
    setActiveSheetIdx(0);
    setActiveSlideIdx(0);
    setActiveChapterIdx(0);
    setEditingCell(null);
    setSelectedCell(null);
    setSheetFilter('');
    setWordCount(null);
    setFormulas({});
    setLiveTotalPages(doc.totalPages);
    setSearchQuery('');
    setSearchOpen(false);
  }, [doc.id, defaultZoom, doc.totalPages]);

  // Load real binary bytes from IndexedDB
  useEffect(() => {
    let cancelled = false;
    setBlobLoaded(false);
    setBlobBytes(null);
    getFileBlob(doc.id)
      .then((buf) => {
        if (cancelled) return;
        setBlobBytes(buf);
        setBlobLoaded(true);
        if (buf && (doc.category === 'excel' || doc.ext === 'CSV')) {
          try {
            setFormulas(extractSpreadsheetFormulas(buf));
          } catch {
            setFormulas({});
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBlobBytes(null);
          setBlobLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [doc.id, doc.category, doc.ext]);

  const handleTotalCount = useCallback(
    (count: number) => {
      if (count > 0 && count !== liveTotalPages) {
        setLiveTotalPages(count);
        onSyncTotalPages?.(doc.id, count);
      }
    },
    [doc.id, liveTotalPages, onSyncTotalPages]
  );

  const handleDocxMeta = useCallback(({ wordCount: wc }: { wordCount: number }) => {
    setWordCount(wc);
  }, []);

  const isBookmarked = bookmarks.some(
    (b) => b.docId === doc.id && b.page === doc.currentPage
  );

  const isSpreadsheet = doc.category === 'excel' && Boolean(doc.spreadsheet);
  const isPresentation = doc.category === 'ppt';
  const isEpub = doc.category === 'epub' || doc.ext === 'EPUB';
  const isPdf = doc.category === 'pdf';
  const isWord = doc.category === 'word';
  const isImage = doc.category === 'images';
  const isAudio = doc.category === 'audio';
  const isVideo = doc.category === 'video';
  const isZip = doc.ext === 'ZIP' || doc.category === 'archives';
  const isTextOrCode =
    !isPdf &&
    !isWord &&
    !isSpreadsheet &&
    !isPresentation &&
    !isEpub &&
    !isImage &&
    !isAudio &&
    !isVideo &&
    !isZip &&
    (TEXT_CODE_EXTS.has(doc.ext.toUpperCase()) ||
      doc.mimeType.startsWith('text/') ||
      doc.rawText !== undefined ||
      doc.editedText !== undefined);

  const canPinchZoom = isPdf || isWord || isImage || isPresentation || isEpub;
  const showEditButton = isPdf || isWord || isImage || isTextOrCode || isEpub;

  const pageContent = useMemo(() => {
    if (doc.editedText !== undefined) {
      return {
        sectionLabel: `${doc.ext} · EDITED`,
        heading: doc.displayTitle,
        body: doc.editedText.split(/\n{2,}/),
        footerNote: 'Edited locally — tap Export to save',
      };
    }
    if (doc.pages && doc.pages.length > 0) {
      return doc.pages[(doc.currentPage - 1) % doc.pages.length];
    }
    return {
      sectionLabel: doc.ext,
      heading: doc.displayTitle,
      body: doc.rawText
        ? doc.rawText.split(/\n+/).slice(0, 60)
        : ['Stored in your local DOCURA vault.'],
      footerNote: `${doc.author} · Offline copy`,
    };
  }, [doc]);

  // Subtle format-specific subtitle in header
  const subtitle = useMemo(() => {
    if (isPdf) return `PDF · Page ${doc.currentPage} of ${liveTotalPages}`;
    if (isWord) {
      const wc = wordCount !== null ? ` · ${wordCount.toLocaleString()} words` : '';
      return `Word ${doc.ext}${wc}`;
    }
    if (isSpreadsheet) {
      const sheetCount = doc.spreadsheet?.sheets.length || 1;
      return `${doc.ext} · Sheet ${activeSheetIdx + 1} of ${sheetCount}`;
    }
    if (isPresentation) return `Presentation · Slide ${activeSlideIdx + 1} of ${liveTotalPages}`;
    if (isEpub) return `E-Book · Chapter ${activeChapterIdx + 1} of ${liveTotalPages}`;
    if (isImage) return `Image · ${doc.ext} · ${doc.sizeLabel}`;
    if (isAudio) return `Audio · ${doc.ext} · ${doc.sizeLabel}`;
    if (isVideo) return `Video · ${doc.ext} · ${doc.sizeLabel}`;
    if (isZip) return `Archive · ${doc.sizeLabel}`;
    return `${doc.ext} · ${doc.sizeLabel}`;
  }, [
    isPdf,
    isWord,
    isSpreadsheet,
    isPresentation,
    isEpub,
    isImage,
    isAudio,
    isVideo,
    isZip,
    doc.currentPage,
    doc.ext,
    doc.sizeLabel,
    doc.spreadsheet,
    liveTotalPages,
    wordCount,
    activeSheetIdx,
    activeSlideIdx,
    activeChapterIdx,
  ]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return 0;
    const text = (doc.editedText ?? doc.rawText ?? [pageContent.heading, ...pageContent.body].join(' ')).toLowerCase();
    return text.split(q).length - 1;
  }, [doc.editedText, doc.rawText, pageContent, searchQuery]);

  const currentSheet =
    doc.spreadsheet?.sheets[activeSheetIdx] || doc.spreadsheet?.sheets[0];

  const selectedCellMeta = useMemo(() => {
    if (!currentSheet || !selectedCell) {
      return {
        addr: currentSheet?.formulaCell || 'A1',
        expr: currentSheet?.formulaPreview || '',
      };
    }
    const addr = `${colIndexToLetter(Math.max(0, selectedCell.c - 1))}${selectedCell.r + 1}`;
    const key = `${activeSheetIdx}:${selectedCell.r}:${selectedCell.c}`;
    const val = currentSheet.rows[selectedCell.r]?.[selectedCell.c] ?? '';
    return {
      addr,
      expr: formulas[key] || val || '(Empty)',
    };
  }, [currentSheet, selectedCell, activeSheetIdx, formulas]);

  const filteredRows = useMemo(() => {
    if (!currentSheet) return [];
    const q = sheetFilter.trim().toLowerCase();
    return currentSheet.rows
      .map((row, origIdx) => ({ row, origIdx }))
      .filter(({ row }) => !q || row.some((c) => c.toLowerCase().includes(q)));
  }, [currentSheet, sheetFilter]);

  const handleExportToDownloads = async (asOriginal = false) => {
    setExporting(true);
    setOverflowOpen(false);
    try {
      const base = doc.name.replace(/\.[^.]+$/, '');
      if (asOriginal && blobBytes) {
        triggerDownload(blobBytes, doc.name, doc.mimeType || 'application/octet-stream');
        onToast(`Downloaded original ${doc.name}`);
        return;
      }

      const hasAnyAnnotations = Object.entries(allAnnotations).some(
        ([k, arr]) => k.startsWith(`${doc.id}:`) && arr.length > 0
      );

      if (isSpreadsheet && !hasAnyAnnotations) {
        const xlsxBytes = exportSpreadsheetToXlsx(doc);
        triggerDownload(
          xlsxBytes,
          `${base}_edited.xlsx`,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        onToast(`Saved ${base}_edited.xlsx to Downloads`);
        return;
      }

      if (
        doc.editedText !== undefined &&
        !hasAnyAnnotations &&
        TEXT_CODE_EXTS.has(doc.ext.toUpperCase())
      ) {
        triggerDownload(
          doc.editedText,
          `${base}_edited.${doc.ext.toLowerCase()}`,
          'text/plain;charset=utf-8'
        );
        onToast(`Saved ${base}_edited.${doc.ext.toLowerCase()} to Downloads`);
        return;
      }

      if (isImage && blobBytes) {
        const png = await exportAnnotatedImagePng(blobBytes, doc.mimeType, annotations);
        triggerDownload(png, `${base}_annotated.png`, 'image/png');
        onToast(`Saved ${base}_annotated.png to Downloads`);
        return;
      }

      if ((isAudio || isVideo || isZip) && blobBytes) {
        triggerDownload(blobBytes, doc.name, doc.mimeType || 'application/octet-stream');
        onToast(`Downloaded ${doc.name}`);
        return;
      }

      const pdfBytes = await buildExportedAnnotatedPdf(doc, allAnnotations, blobBytes);
      const outName = hasAnyAnnotations ? `${base}_annotated.pdf` : `${base}.pdf`;
      triggerDownload(pdfBytes, outName, 'application/pdf');
      onToast(`Saved ${outName} to Downloads`);
    } catch {
      onToast('Export failed for this file');
    } finally {
      setExporting(false);
    }
  };

  // Determine bottom floating pill state (NO +/- zoom buttons!)
  const showPageNav =
    (isPdf && liveTotalPages > 1) ||
    (isPresentation && liveTotalPages > 1) ||
    (isEpub && liveTotalPages > 1);
  const isZoomed = scale > 1.03;

  const navCurrent = isPresentation
    ? activeSlideIdx + 1
    : isEpub
    ? activeChapterIdx + 1
    : doc.currentPage;
  const navTotal = liveTotalPages;

  const goToNavPage = (nextOneBased: number) => {
    const clamped = Math.max(1, Math.min(navTotal, nextOneBased));
    if (isPresentation) {
      setActiveSlideIdx(clamped - 1);
      onChangePage(doc.id, clamped);
    } else if (isEpub) {
      setActiveChapterIdx(clamped - 1);
      onChangePage(doc.id, clamped);
    } else {
      onChangePage(doc.id, clamped);
    }
  };

  return (
    <div className="min-h-screen w-full bg-light-background flex flex-col relative pb-24">
      {/* Clean Format-Native Top Bar (NO PDF/Word/Excel/PPTX switcher buttons) */}
      <header className="sticky top-0 z-30 bg-light-surface/95 backdrop-blur-sm border-b border-light-outline-variant px-gutter-sm lg:px-6 safe-reader-bar flex items-center justify-between gap-gutter-xs">
        <div className="flex items-center gap-gutter-xs min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to library"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface hover:bg-light-surface-container shrink-0"
          >
            <Icon name="arrow_back" size={22} />
          </button>

          <div className="flex flex-col min-w-0">
            <h1 className="font-title text-title-sm text-light-on-surface truncate">
              {doc.name}
            </h1>
            <span className="font-body text-[12px] text-light-on-surface-variant tabular-nums truncate">
              {subtitle}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExportToDownloads(false)}
            aria-label="Save and export file to Downloads"
            title="Save / Export to Downloads"
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-full border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container disabled:opacity-50"
          >
            <Icon name="download" size={18} className="text-light-primary" />
            <span className="hidden md:inline font-label text-label-md">
              {exporting ? 'Saving...' : 'Export'}
            </span>
          </button>

          {showEditButton && (
            <button
              type="button"
              onClick={onOpenEditor}
              aria-label="Open annotation and edit mode"
              title="Edit & Annotate"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-full bg-light-primary-container text-light-primary hover:opacity-90 transition-opacity"
            >
              <Icon name="edit" size={17} />
              <span className="hidden sm:inline font-label text-label-md">Edit</span>
            </button>
          )}

          {!isImage && !isAudio && !isVideo && !isZip && (
            <button
              type="button"
              onClick={() => setSearchOpen((s) => !s)}
              aria-label="Search inside document"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full text-light-on-surface hover:bg-light-surface-container"
            >
              <Icon name="search" size={20} />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onToggleBookmark(doc.id, navCurrent, pageContent.heading);
              onToast(isBookmarked ? 'Bookmark removed' : `Bookmarked page ${navCurrent}`);
            }}
            aria-label="Bookmark this page"
            aria-pressed={isBookmarked}
            className={`inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-light-surface-container ${
              isBookmarked ? 'text-light-primary' : 'text-light-on-surface'
            }`}
          >
            <Icon name={isBookmarked ? 'bookmark' : 'bookmark_border'} size={20} filled={isBookmarked} />
          </button>

          <button
            type="button"
            onClick={() => setOverflowOpen(true)}
            aria-label="More reader options"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full text-light-on-surface hover:bg-light-surface-container"
          >
            <Icon name="more_vert" size={20} />
          </button>
        </div>
      </header>

      {/* In-Document Search Bar */}
      {searchOpen && (
        <div className="bg-light-surface border-b border-light-outline-variant px-gutter-md lg:px-6 py-2 flex items-center justify-center">
          <div className="flex items-center gap-2 w-full max-w-[780px]">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (isSpreadsheet) setSheetFilter(e.target.value);
              }}
              placeholder={isSpreadsheet ? 'Filter rows...' : 'Find inside document...'}
              autoFocus
              aria-label="Find in document"
              className="flex-1 h-9 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
            {!isSpreadsheet && (
              <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums min-w-[32px] text-center">
                {searchQuery.trim() ? `${searchMatches}` : '0'}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
                setSheetFilter('');
              }}
              aria-label="Close search"
              className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Main Dedicated Format-Specific Document Viewport */}
      <main className="flex-1 p-3 sm:p-5 lg:p-8 flex justify-center overflow-x-hidden">
        <div className={`w-full ${isSpreadsheet ? 'max-w-[1200px]' : isPresentation ? 'max-w-[960px]' : 'max-w-[820px]'}`}>
          <PinchZoomCanvas
            scale={scale}
            onScaleChange={setScale}
            rotationDeg={doc.rotationDeg || 0}
            disabled={!canPinchZoom}
          >
            {/* Loading guard only while reading raw IndexedDB binary */}
            {!blobLoaded && doc.hasBlob ? (
              <div className="bg-light-surface rounded-xl border border-light-outline-variant p-14 text-center text-light-on-surface-variant font-body text-body-md">
                Opening {doc.name}...
              </div>
            ) : isPdf ? (
              /* ---- DEDICATED PDF READER ---- */
              <section className="relative bg-white rounded-lg border border-light-outline-variant shadow-[0_3px_18px_rgba(23,25,31,0.08)] overflow-hidden min-h-[540px]">
                {doc.watermarkText && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 z-20 flex items-center justify-center -rotate-24 opacity-[0.11] font-headline text-4xl lg:text-6xl font-bold text-light-primary tracking-widest"
                  >
                    {doc.watermarkText}
                  </div>
                )}

                {blobBytes ? (
                  <div className="relative w-full">
                    <RealPdfPageCanvas
                      bytes={blobBytes}
                      pageNumber={doc.currentPage}
                      scale={1.8}
                      onPageCount={handleTotalCount}
                    />
                    {annotations.length > 0 && (
                      <svg
                        viewBox="0 0 358 520"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 w-full h-full z-10"
                        aria-label="Saved annotations"
                      >
                        {annotations.map((ann) => (
                          <AnnotationSvgElement key={ann.id} ann={ann} />
                        ))}
                      </svg>
                    )}
                  </div>
                ) : (
                  <div className="p-8 lg:p-12 flex flex-col gap-6 relative min-h-[560px]">
                    <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
                      <span className="px-2 py-0.5 rounded-sm bg-doc-pdf-bg text-doc-pdf-fg font-mono text-mono-sm">
                        {pageContent.sectionLabel}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        Page {doc.currentPage} / {liveTotalPages}
                      </span>
                    </div>
                    <h2 className="font-headline text-headline-md lg:text-headline-lg-mobile text-light-on-surface">
                      {renderHighlightText(pageContent.heading, searchQuery)}
                    </h2>
                    {pageContent.body.map((para, i) => (
                      <p
                        key={i}
                        className="font-body text-body-md text-light-on-surface leading-[1.72] whitespace-pre-wrap"
                      >
                        {renderHighlightText(para, searchQuery, pageContent.highlightedPhrase)}
                      </p>
                    ))}
                    {pageContent.bullets && (
                      <ul className="flex flex-col gap-2 pl-5 list-disc text-light-on-surface">
                        {pageContent.bullets.map((b) => (
                          <li key={b} className="font-body text-body-md">
                            {b}
                          </li>
                        ))}
                      </ul>
                    )}
                    {annotations.length > 0 && (
                      <svg
                        viewBox="0 0 358 520"
                        preserveAspectRatio="none"
                        className="pointer-events-none absolute inset-0 w-full h-full"
                      >
                        {annotations.map((ann) => (
                          <AnnotationSvgElement key={ann.id} ann={ann} />
                        ))}
                      </svg>
                    )}
                  </div>
                )}
              </section>
            ) : isWord ? (
              /* ---- DEDICATED WORD / DOCX READER ---- */
              <section className="relative bg-white rounded-md border border-light-outline-variant shadow-[0_4px_20px_rgba(23,25,31,0.07)] px-7 py-9 sm:px-14 sm:py-12 min-h-[680px]">
                {blobBytes && doc.ext === 'DOCX' && doc.editedText === undefined ? (
                  <RealDocxView
                    bytes={blobBytes}
                    fallbackTitle={doc.name}
                    onMeta={handleDocxMeta}
                  />
                ) : (
                  <div className="flex flex-col gap-4 max-w-[68ch] mx-auto">
                    <h2 className="font-headline text-2xl sm:text-3xl text-[#17191F] pb-3 border-b border-light-outline-variant">
                      {doc.editedText !== undefined
                        ? doc.displayTitle
                        : pageContent.heading}
                    </h2>
                    {(doc.editedText !== undefined
                      ? doc.editedText.split(/\n{2,}/)
                      : pageContent.body
                    ).map((p, idx) => (
                      <p
                        key={idx}
                        className="font-body text-[15px] text-[#1D2026] leading-[1.75] whitespace-pre-wrap"
                      >
                        {renderHighlightText(p, searchQuery)}
                      </p>
                    ))}
                    {pageContent.bullets && doc.editedText === undefined && (
                      <ul className="list-disc pl-6 space-y-1.5 text-[#1D2026]">
                        {pageContent.bullets.map((b) => (
                          <li key={b} className="font-body text-[15px]">
                            {b}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {annotations.length > 0 && (
                  <svg
                    viewBox="0 0 358 520"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 w-full h-full"
                  >
                    {annotations.map((ann) => (
                      <AnnotationSvgElement key={ann.id} ann={ann} />
                    ))}
                  </svg>
                )}
              </section>
            ) : isSpreadsheet && currentSheet ? (
              /* ---- DEDICATED EXCEL / SPREADSHEET READER ---- */
              <section className="bg-light-surface rounded-xl border border-light-outline-variant overflow-hidden shadow-[0_3px_16px_rgba(23,25,31,0.06)] flex flex-col">
                {/* Authentic Formula Bar */}
                <div className="bg-light-surface-container-low border-b border-light-outline-variant px-3 py-2 flex items-center gap-2.5">
                  <span className="px-2 py-1 rounded bg-light-surface border border-light-outline-variant font-mono text-xs text-light-on-surface font-semibold min-w-[44px] text-center">
                    {selectedCellMeta.addr}
                  </span>
                  <span className="font-serif italic text-sm text-doc-excel-fg font-semibold select-none">
                    fx
                  </span>
                  <div className="flex-1 px-2.5 py-1 rounded bg-light-surface border border-light-outline-variant font-mono text-xs text-light-on-surface truncate min-h-[28px]">
                    {selectedCellMeta.expr}
                  </div>
                </div>

                {/* Scrollable Spreadsheet Grid */}
                <div className="overflow-auto max-h-[68vh]">
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                        {currentSheet.headers.map((h, i) => (
                          <th
                            key={i}
                            className={`px-3 py-2 font-mono text-xs font-semibold text-light-on-surface-variant whitespace-nowrap ${
                              i < currentSheet.headers.length - 1 ? 'border-r border-light-outline-variant' : ''
                            } ${i === 0 ? 'w-11 text-center sticky left-0 bg-light-surface-container-low z-20' : ''}`}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {filteredRows.map(({ row, origIdx }) => {
                        const isTotal =
                          currentSheet.totalRow && origIdx === currentSheet.rows.length - 1;
                        return (
                          <tr key={origIdx} className={isTotal ? 'bg-light-primary-container/35' : 'bg-white'}>
                            {row.map((cell, cIdx) => {
                              const isSelected =
                                selectedCell?.r === origIdx && selectedCell?.c === cIdx;
                              const isEditing =
                                editingCell?.r === origIdx && editingCell?.c === cIdx;
                              return (
                                <td
                                  key={cIdx}
                                  onClick={() => {
                                    if (cIdx > 0) setSelectedCell({ r: origIdx, c: cIdx });
                                  }}
                                  onDoubleClick={() => {
                                    if (cIdx > 0) setEditingCell({ r: origIdx, c: cIdx });
                                  }}
                                  className={`p-0 ${
                                    cIdx === 0
                                      ? 'px-2 py-2 font-mono text-xs text-light-on-surface-variant bg-light-surface-container-low text-center tabular-nums sticky left-0 border-r border-light-outline-variant'
                                      : `cursor-cell border-r border-light-outline-variant last:border-r-0 ${
                                          isSelected ? 'ring-2 ring-inset ring-doc-excel-fg bg-doc-excel-bg/25' : 'hover:bg-light-surface-container-low/60'
                                        }`
                                  }`}
                                >
                                  {cIdx === 0 ? (
                                    cell
                                  ) : isEditing ? (
                                    <input
                                      type="text"
                                      defaultValue={cell}
                                      autoFocus
                                      onBlur={(e) => {
                                        onUpdateCell(doc.id, activeSheetIdx, origIdx, cIdx, e.target.value);
                                        setEditingCell(null);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          onUpdateCell(doc.id, activeSheetIdx, origIdx, cIdx, e.currentTarget.value);
                                          setEditingCell(null);
                                        } else if (e.key === 'Escape') {
                                          setEditingCell(null);
                                        }
                                      }}
                                      className="w-full h-full min-w-[96px] px-2.5 py-2 bg-white font-mono text-xs text-light-on-surface outline-2 outline-doc-excel-fg"
                                    />
                                  ) : (
                                    <div
                                      className={`px-2.5 py-2 min-h-[34px] min-w-[80px] whitespace-nowrap ${
                                        isTotal
                                          ? 'font-semibold font-mono text-xs text-light-on-surface'
                                          : 'font-mono text-xs text-light-on-surface tabular-nums'
                                      }`}
                                    >
                                      {cell}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Sheet Tabs Bar */}
                <div className="bg-light-surface-container-low border-t border-light-outline-variant px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto">
                  {doc.spreadsheet?.sheets.map((s, idx) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => {
                        setActiveSheetIdx(idx);
                        setSelectedCell(null);
                        setEditingCell(null);
                      }}
                      className={`px-3 py-1.5 rounded-md font-label text-label-sm whitespace-nowrap transition-colors ${
                        idx === activeSheetIdx
                          ? 'bg-white border border-light-outline-variant text-doc-excel-fg font-semibold shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                  <span className="ml-auto font-body text-[11px] text-light-on-surface-variant whitespace-nowrap pl-3">
                    Double-click any cell to edit
                  </span>
                </div>
              </section>
            ) : isPresentation ? (
              /* ---- DEDICATED POWERPOINT (.PPTX) SLIDE READER ---- */
              blobBytes && doc.ext === 'PPTX' ? (
                <RealPptxDeckView
                  bytes={blobBytes}
                  slideIndex={activeSlideIdx}
                  onSelectSlide={(idx) => {
                    setActiveSlideIdx(idx);
                    onChangePage(doc.id, idx + 1);
                  }}
                  onSlideCount={handleTotalCount}
                />
              ) : doc.slides && doc.slides.length > 0 ? (
                <section className="flex flex-col gap-4">
                  {(() => {
                    const s = doc.slides[Math.min(activeSlideIdx, doc.slides.length - 1)];
                    return (
                      <div className="bg-white rounded-xl border border-light-outline-variant p-8 sm:p-12 shadow-[0_4px_20px_rgba(23,25,31,0.08)] aspect-[16/9] flex flex-col justify-between">
                        <span className="self-start px-2.5 py-0.5 rounded-sm bg-doc-ppt-bg text-doc-ppt-fg font-mono text-mono-sm">
                          SLIDE {String(s.number).padStart(2, '0')} / {doc.slides!.length}
                        </span>
                        <div className="flex flex-col gap-3">
                          <h2 className="font-headline text-2xl sm:text-4xl text-light-on-surface">
                            {s.title}
                          </h2>
                          <p className="font-body text-base text-light-on-surface-variant max-w-2xl leading-relaxed">
                            {s.subtitle}
                          </p>
                          {s.metric && (
                            <div className="pt-2">
                              <span className="font-headline text-4xl text-light-primary tabular-nums">
                                {s.metric}
                              </span>
                              <span className="ml-2 font-body text-sm text-light-on-surface-variant">
                                {s.metricLabel}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between text-xs text-light-on-surface-variant">
                          <span>{s.footer}</span>
                          <span className="font-mono text-light-primary">
                            {String(s.number).padStart(2, '0')}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {doc.slides.map((s, idx) => (
                      <button
                        key={s.number}
                        type="button"
                        onClick={() => {
                          setActiveSlideIdx(idx);
                          onChangePage(doc.id, idx + 1);
                        }}
                        className={`w-32 aspect-[16/9] shrink-0 rounded-md bg-white p-2 flex flex-col justify-between text-left ${
                          idx === activeSlideIdx
                            ? 'ring-2 ring-light-primary border border-light-primary'
                            : 'border border-light-outline-variant opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span className="font-mono text-[10px] text-light-primary tabular-nums">
                          {String(s.number).padStart(2, '0')}
                        </span>
                        <span className="font-body text-[10px] text-light-on-surface truncate">
                          {s.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : null
            ) : isEpub ? (
              /* ---- DEDICATED EPUB E-BOOK READER ---- */
              blobBytes ? (
                <RealEpubReaderView
                  bytes={blobBytes}
                  chapterIndex={activeChapterIdx}
                  onSelectChapter={(idx) => {
                    setActiveChapterIdx(idx);
                    onChangePage(doc.id, idx + 1);
                  }}
                  onChapterCount={handleTotalCount}
                />
              ) : (
                <article className="bg-light-surface rounded-xl border border-light-outline-variant p-8 sm:p-12 shadow-[0_3px_16px_rgba(23,25,31,0.06)] max-w-[68ch] mx-auto">
                  {doc.coverUrl && (
                    <div className="flex justify-center mb-6">
                      <div className="w-40 aspect-[3/4] rounded-md overflow-hidden shadow-md border border-light-outline-variant">
                        <CoverImg src={doc.coverUrl} alt={doc.displayTitle} />
                      </div>
                    </div>
                  )}
                  <h2 className="font-headline text-2xl text-light-on-surface mb-4">
                    {pageContent.heading}
                  </h2>
                  <div className="space-y-4 font-serif text-[17px] leading-[1.8] text-light-on-surface">
                    {pageContent.body.map((p, i) => (
                      <p key={i}>{renderHighlightText(p, searchQuery)}</p>
                    ))}
                  </div>
                </article>
              )
            ) : (isImage || isAudio || isVideo) && blobBytes ? (
              /* ---- DEDICATED IMAGE / AUDIO / VIDEO VIEWER ---- */
              <div className="relative">
                <RealMediaView doc={doc} bytes={blobBytes} />
                {isImage && annotations.length > 0 && (
                  <svg
                    viewBox="0 0 358 520"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 w-full h-full z-10"
                  >
                    {annotations.map((ann) => (
                      <AnnotationSvgElement key={ann.id} ann={ann} />
                    ))}
                  </svg>
                )}
              </div>
            ) : isZip && blobBytes ? (
              /* ---- DEDICATED ZIP ARCHIVE EXPLORER ---- */
              <section className="bg-light-surface rounded-xl border border-light-outline-variant p-6 shadow-[0_2px_12px_rgba(23,25,31,0.05)]">
                <RealArchiveView doc={doc} bytes={blobBytes} onToast={onToast} />
              </section>
            ) : isTextOrCode ? (
              /* ---- DEDICATED TEXT / MARKDOWN / JSON / HTML / CODE VIEWER ---- */
              <RealTextCodeView
                ext={doc.ext}
                text={doc.editedText ?? doc.rawText ?? getDocPlainText(doc)}
                searchQuery={searchQuery}
              />
            ) : (
              /* ---- FALLBACK FOR PRELOADED MEDIA / OTHER BINARY ---- */
              <section className="bg-light-surface rounded-xl border border-light-outline-variant p-10 text-center flex flex-col items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-light-surface-container text-light-on-surface-variant flex items-center justify-center">
                  <Icon name={isAudio ? 'headphones' : isVideo ? 'videocam' : isZip ? 'folder_zip' : 'draft'} size={28} />
                </div>
                <h2 className="font-title text-title-md text-light-on-surface">{doc.name}</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant max-w-sm">
                  {doc.ext} · {doc.sizeLabel} · {doc.author}
                </p>
                {doc.rawText && (
                  <pre className="w-full text-left mt-4 p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                    {doc.rawText}
                  </pre>
                )}
              </section>
            )}
          </PinchZoomCanvas>
        </div>
      </main>

      {/* Clean Floating Bottom Bar — NO +/- zoom buttons! */}
      {((showPageNav && showPageNumbers) || isZoomed) && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 bg-light-surface/95 backdrop-blur-md border border-light-outline-variant rounded-full px-3 py-1.5 shadow-[0_6px_24px_rgba(23,25,31,0.14)] flex items-center gap-1.5">
          {showPageNav && showPageNumbers && (
            <>
              <button
                type="button"
                onClick={() => goToNavPage(navCurrent - 1)}
                disabled={navCurrent <= 1}
                aria-label="Previous page"
                className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface hover:bg-light-surface-container disabled:opacity-35"
              >
                <Icon name="chevron_left" size={20} />
              </button>

              <button
                type="button"
                onClick={() => setThumbsOpen(true)}
                className="px-2.5 py-1 rounded-full hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap"
              >
                <Icon name="grid_view" size={16} className="text-light-on-surface-variant" />
                <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                  {navCurrent} / {navTotal}
                </span>
              </button>

              <button
                type="button"
                onClick={() => goToNavPage(navCurrent + 1)}
                disabled={navCurrent >= navTotal}
                aria-label="Next page"
                className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface hover:bg-light-surface-container disabled:opacity-35"
              >
                <Icon name="chevron_right" size={20} />
              </button>
            </>
          )}

          {showPageNav && showPageNumbers && isZoomed && <div className="w-px h-5 bg-light-outline-variant mx-1" />}

          {isZoomed && (
            <button
              type="button"
              onClick={() => setScale(1)}
              className="px-3 py-1 rounded-full bg-light-primary-container text-light-primary font-mono text-xs font-medium hover:opacity-90 whitespace-nowrap"
              title="Tap to reset zoom"
            >
              {Math.round(scale * 100)}% · Reset
            </button>
          )}
        </div>
      )}

      {/* Overflow Options Sheet */}
      {overflowOpen && (
        <div
          className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
          onClick={() => setOverflowOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-[430px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm animate-sheet-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-light-surface-container-high mx-auto lg:hidden" />
            <div className="flex items-center justify-between pb-gutter-sm border-b border-light-outline-variant">
              <span className="font-title text-title-md text-light-on-surface">Reader Options</span>
              <button
                type="button"
                onClick={() => setOverflowOpen(false)}
                aria-label="Close options"
                className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <ul className="flex flex-col gap-gutter-xs">
              <li>
                <button
                  type="button"
                  onClick={() => handleExportToDownloads(false)}
                  className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
                >
                  <Icon name="download" size={20} className="text-light-primary" />
                  <span className="font-body text-body-md">Save / Export with Edits</span>
                </button>
              </li>
              {blobBytes && (
                <li>
                  <button
                    type="button"
                    onClick={() => handleExportToDownloads(true)}
                    className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
                  >
                    <Icon name="file_download" size={20} className="text-light-on-surface-variant" />
                    <span className="font-body text-body-md">Download Original File</span>
                  </button>
                </li>
              )}
              {showPageNav && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setOverflowOpen(false);
                      setThumbsOpen(true);
                    }}
                    className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
                  >
                    <Icon name="view_carousel" size={20} className="text-light-on-surface-variant" />
                    <span className="font-body text-body-md">Page Thumbnails</span>
                  </button>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setOverflowOpen(false);
                    onShowDetails(doc);
                  }}
                  className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
                >
                  <Icon name="info" size={20} className="text-light-on-surface-variant" />
                  <span className="font-body text-body-md">Document Information</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Real PDF Page Thumbnails Modal */}
      {thumbsOpen && (
        <div
          className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
          onClick={() => setThumbsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-[580px] max-h-[78vh] overflow-y-auto bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md animate-sheet-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
              <span className="font-title text-title-md text-light-on-surface">
                Jump to {isPresentation ? 'Slide' : isEpub ? 'Chapter' : 'Page'} ({navTotal})
              </span>
              <button
                type="button"
                onClick={() => setThumbsOpen(false)}
                aria-label="Close thumbnails"
                className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {Array.from({ length: Math.min(navTotal, 40) }, (_, idx) => {
                const p = idx + 1;
                const active = p === navCurrent;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      goToNavPage(p);
                      setThumbsOpen(false);
                    }}
                    className={`aspect-[3/4] rounded-md p-1.5 flex flex-col justify-between gap-1 overflow-hidden transition-all ${
                      active
                        ? 'bg-light-primary-container border-2 border-light-primary text-light-primary'
                        : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:border-light-primary/40'
                    }`}
                  >
                    <div className="flex-1 w-full overflow-hidden rounded-sm">
                      {isPdf && blobBytes ? (
                        <RealPdfThumbCanvas bytes={blobBytes} pageNumber={p} />
                      ) : (
                        <div className="w-full h-full flex flex-col gap-1 p-1.5">
                          <div className="h-1 w-3/4 rounded-full bg-current opacity-25" />
                          <div className="h-1 w-full rounded-full bg-current opacity-15" />
                          <div className="h-1 w-1/2 rounded-full bg-current opacity-15" />
                        </div>
                      )}
                    </div>
                    <span className="font-mono text-mono-sm tabular-nums text-center">{p}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
