import { useEffect, useMemo, useState } from 'react';
import { CATEGORY_META, formatBytes } from '../data/seedData';
import { computeSha256Short, getFileBlob } from '../storage/fileBlobs';
import type { DocItem, ToolDefinition, VectorAnnotation } from '../types';
import {
  buildExportedAnnotatedPdf,
  buildPdfDocumentForItem,
  buildPdfFromImageFiles,
  compressPdfDocument,
  createZipFromEntries,
  exportSpreadsheetToXlsx,
  extractPdfPages,
  extractPdfText,
  getDocPlainText,
  mergePdfDocuments,
  reorderPdfBytes,
  triggerDownload,
} from '../utils/documentEngine';
import { DocListBadge, Icon } from './DocBadges';

export function ToolWorkspaceModal({
  tool,
  docs,
  allAnnotations,
  onClose,
  onAddDoc,
  onUpdateDoc,
  onMoveToTrash,
  onEmptyTrash,
  onOpenDoc,
  onToast,
}: {
  tool: ToolDefinition | null;
  docs: DocItem[];
  allAnnotations: Record<string, VectorAnnotation[]>;
  onClose: () => void;
  onAddDoc: (doc: DocItem, bytes?: Uint8Array | ArrayBuffer) => void | Promise<void>;
  onUpdateDoc: (docId: string, patch: Partial<DocItem>) => void | Promise<void>;
  onMoveToTrash: (docIds: string[]) => void;
  onEmptyTrash?: () => void;
  onOpenDoc: (docId: string) => void;
  onToast: (msg: string) => void;
}) {
  const activeDocs = useMemo(() => docs.filter((d) => !d.trashed), [docs]);
  const pdfDocs = useMemo(() => activeDocs.filter((d) => d.category === 'pdf'), [activeDocs]);

  const [selectedDocId, setSelectedDocId] = useState<string>(activeDocs[0]?.id ?? '');
  const [mergeIds, setMergeIds] = useState<string[]>([]);
  const [zipIds, setZipIds] = useState<string[]>([]);
  const [rangeInput, setRangeInput] = useState('1-2');
  const [quality, setQuality] = useState<'balanced' | 'compact' | 'print'>('balanced');
  const [rotation, setRotation] = useState(90);
  const [watermark, setWatermark] = useState('CONFIDENTIAL');
  const [targetFormat, setTargetFormat] = useState<'TXT' | 'HTML' | 'MD' | 'XLSX' | 'PDF'>('PDF');
  const [pageOrder, setPageOrder] = useState<number[]>([1, 2, 3, 4]);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [running, setRunning] = useState(false);

  const toolId = tool?.id ?? null;

  useEffect(() => {
    if (!toolId) return;
    const defaultPdf = pdfDocs[0]?.id || activeDocs[0]?.id || '';
    setSelectedDocId(defaultPdf);
    setMergeIds(pdfDocs.slice(0, 2).map((d) => d.id));
    setZipIds(activeDocs.slice(0, 2).map((d) => d.id));
    setImageFiles([]);
    setRunning(false);
    // Only reset inputs when switching to a different tool, not on parent re-renders
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolId]);

  useEffect(() => {
    if (!toolId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toolId, onClose]);

  const selectedDoc = useMemo(
    () => activeDocs.find((d) => d.id === selectedDocId) || activeDocs[0],
    [activeDocs, selectedDocId]
  );

  // Sync reorder sequence dynamically to selected document's real page count
  useEffect(() => {
    if (!tool || tool.id !== 'reorder-pages' || !selectedDoc) return;
    const count = Math.max(1, Math.min(selectedDoc.totalPages || 1, 16));
    setPageOrder(Array.from({ length: count }, (_, i) => i + 1));
  }, [tool, selectedDoc]);

  const duplicates = useMemo(() => {
    const map = new Map<string, DocItem[]>();
    for (const d of activeDocs) {
      const list = map.get(d.checksum) || [];
      list.push(d);
      map.set(d.checksum, list);
    }
    return Array.from(map.values()).filter((g) => g.length > 1);
  }, [activeDocs]);

  const storageByCategory = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    let blobCount = 0;
    for (const d of activeDocs) {
      total += d.sizeBytes;
      if (d.hasBlob) blobCount += 1;
      map.set(d.category, (map.get(d.category) || 0) + d.sizeBytes);
    }
    return {
      total,
      blobCount,
      entries: Array.from(map.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [activeDocs]);

  const largestDocs = useMemo(
    () => [...activeDocs].sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 5),
    [activeDocs]
  );

  const trashedBytes = useMemo(
    () => docs.filter((d) => d.trashed).reduce((sum, d) => sum + d.sizeBytes, 0),
    [docs]
  );
  const trashedCount = useMemo(() => docs.filter((d) => d.trashed).length, [docs]);

  if (!tool) return null;

  const makeDocId = () => `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const toExactArrayBuffer = (bytes: Uint8Array): ArrayBuffer =>
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

  const handleRun = async () => {
    if (running) return;
    if (!selectedDoc && tool.id !== 'merge-pdf' && tool.id !== 'image-to-pdf' && tool.id !== 'archive-manager') {
      return;
    }

    setRunning(true);
    try {
      switch (tool.id) {
        case 'merge-pdf': {
          const picked = activeDocs.filter((d) => mergeIds.includes(d.id));
          if (picked.length < 2) {
            onToast('Select at least 2 files to merge.');
            return;
          }
          const loaded = await Promise.all(
            picked.map(async (d) => ({
              doc: d,
              bytes: d.hasBlob ? await getFileBlob(d.id) : null,
            }))
          );
          const { bytes, pageCount } = await mergePdfDocuments(loaded);
          const ab = toExactArrayBuffer(bytes);
          const checksum = await computeSha256Short(ab);
          const name = `Merged_${picked.length}_Files.pdf`;
          const extracted = await extractPdfText(ab, 20).catch(() => null);

          const newDoc: DocItem = {
            id: makeDocId(),
            name,
            displayTitle: `Merged_${picked.length}_Files`,
            ext: 'PDF',
            category: 'pdf',
            sizeBytes: bytes.byteLength,
            sizeLabel: formatBytes(bytes.byteLength),
            dateLabel: 'Today',
            timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
            groupBucket: 'Today',
            createdAt: Date.now(),
            modifiedAt: Date.now(),
            openedAt: Date.now(),
            openedAgoLabel: 'Created just now',
            progress: 0,
            currentPage: 1,
            totalPages: pageCount,
            favorite: false,
            downloaded: true,
            trashed: false,
            folderId: null,
            author: 'DOCURA Local Merger',
            mimeType: 'application/pdf',
            checksum,
            rawText: extracted?.fullText,
            hasBlob: true,
          };
          await onAddDoc(newDoc, bytes);
          triggerDownload(bytes, name, 'application/pdf');
          onToast(`Merged ${pageCount} pages into ${name} & downloaded`);
          onClose();
          onOpenDoc(newDoc.id);
          return;
        }

        case 'split-pdf':
        case 'extract-pages': {
          if (!selectedDoc) return;
          const sourceBytes = selectedDoc.hasBlob ? await getFileBlob(selectedDoc.id) : null;
          const { bytes, pageCount } = await extractPdfPages(selectedDoc, sourceBytes, rangeInput);
          const ab = toExactArrayBuffer(bytes);
          const checksum = await computeSha256Short(ab);
          const suffix = tool.id === 'split-pdf' ? 'Split' : 'Extracted';
          const baseName = selectedDoc.name.replace(/\.[^.]+$/, '');
          const cleanRange = rangeInput.replace(/[^\d,-]+/g, '').replace(/,/g, '_') || '1';
          const name = `${baseName}_${suffix}_${cleanRange}.pdf`;
          const extracted = await extractPdfText(ab, 20).catch(() => null);

          const newDoc: DocItem = {
            id: makeDocId(),
            name,
            displayTitle: `${baseName}_${suffix}`,
            ext: 'PDF',
            category: 'pdf',
            sizeBytes: bytes.byteLength,
            sizeLabel: formatBytes(bytes.byteLength),
            dateLabel: 'Today',
            timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
            groupBucket: 'Today',
            createdAt: Date.now(),
            modifiedAt: Date.now(),
            openedAt: Date.now(),
            openedAgoLabel: 'Created just now',
            progress: 0,
            currentPage: 1,
            totalPages: pageCount,
            favorite: false,
            downloaded: true,
            trashed: false,
            folderId: selectedDoc.folderId,
            author: selectedDoc.author,
            mimeType: 'application/pdf',
            checksum,
            rawText: extracted?.fullText,
            hasBlob: true,
          };
          await onAddDoc(newDoc, bytes);
          triggerDownload(bytes, name, 'application/pdf');
          onToast(`Saved ${name} (${pageCount} page${pageCount === 1 ? '' : 's'}) & downloaded`);
          onClose();
          onOpenDoc(newDoc.id);
          return;
        }

        case 'compress-pdf': {
          if (!selectedDoc) return;
          const sourceBytes = selectedDoc.hasBlob ? await getFileBlob(selectedDoc.id) : null;
          const { bytes, pageCount } = await compressPdfDocument(selectedDoc, sourceBytes, quality);
          const ab = toExactArrayBuffer(bytes);
          const checksum = await computeSha256Short(ab);
          const baseName = selectedDoc.name.replace(/\.[^.]+$/, '');
          const name = `${baseName}_Optimized.pdf`;
          const newDoc: DocItem = {
            id: makeDocId(),
            name,
            displayTitle: `${baseName}_Optimized`,
            ext: 'PDF',
            category: 'pdf',
            sizeBytes: bytes.byteLength,
            sizeLabel: formatBytes(bytes.byteLength),
            dateLabel: 'Today',
            timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
            groupBucket: 'Today',
            createdAt: Date.now(),
            modifiedAt: Date.now(),
            openedAt: Date.now(),
            openedAgoLabel: 'Optimized just now',
            progress: 0,
            currentPage: 1,
            totalPages: pageCount,
            favorite: false,
            downloaded: true,
            trashed: false,
            folderId: selectedDoc.folderId,
            author: selectedDoc.author,
            mimeType: 'application/pdf',
            checksum,
            rawText: selectedDoc.rawText,
            hasBlob: true,
          };
          await onAddDoc(newDoc, bytes);
          triggerDownload(bytes, name, 'application/pdf');
          onToast(`Optimized to ${newDoc.sizeLabel} (was ${selectedDoc.sizeLabel})`);
          onClose();
          onOpenDoc(newDoc.id);
          return;
        }

        case 'rotate-pages': {
          if (!selectedDoc) return;
          const nextRotation = ((selectedDoc.rotationDeg || 0) + rotation) % 360;
          await onUpdateDoc(selectedDoc.id, { rotationDeg: nextRotation });
          const sourceBytes = selectedDoc.hasBlob ? await getFileBlob(selectedDoc.id) : null;
          const updatedDoc = { ...selectedDoc, rotationDeg: nextRotation };
          const pdfBytes = await buildExportedAnnotatedPdf(updatedDoc, allAnnotations, sourceBytes);
          const outName = `${selectedDoc.name.replace(/\.[^.]+$/, '')}_rotated_${nextRotation}.pdf`;
          triggerDownload(pdfBytes, outName, 'application/pdf');
          onToast(`Rotated ${selectedDoc.name} to ${nextRotation}° & downloaded PDF`);
          onClose();
          onOpenDoc(selectedDoc.id);
          return;
        }

        case 'add-watermark': {
          if (!selectedDoc) return;
          const nextWm = watermark.trim() || undefined;
          await onUpdateDoc(selectedDoc.id, { watermarkText: nextWm });
          if (nextWm) {
            const sourceBytes = selectedDoc.hasBlob ? await getFileBlob(selectedDoc.id) : null;
            const updatedDoc = { ...selectedDoc, watermarkText: nextWm };
            const pdfBytes = await buildExportedAnnotatedPdf(updatedDoc, allAnnotations, sourceBytes);
            const outName = `${selectedDoc.name.replace(/\.[^.]+$/, '')}_watermarked.pdf`;
            triggerDownload(pdfBytes, outName, 'application/pdf');
            onToast(`Applied “${nextWm}” watermark & downloaded PDF`);
          } else {
            onToast('Watermark cleared');
          }
          onClose();
          onOpenDoc(selectedDoc.id);
          return;
        }

        case 'reorder-pages': {
          if (!selectedDoc) return;
          const sourceBytes = selectedDoc.hasBlob ? await getFileBlob(selectedDoc.id) : null;
          const { bytes, pageCount } = await reorderPdfBytes(selectedDoc, sourceBytes, pageOrder);
          const ab = toExactArrayBuffer(bytes);
          const checksum = await computeSha256Short(ab);
          const baseName = selectedDoc.name.replace(/\.[^.]+$/, '');
          const name = `${baseName}_Reordered.pdf`;
          const newDoc: DocItem = {
            id: makeDocId(),
            name,
            displayTitle: `${baseName}_Reordered`,
            ext: 'PDF',
            category: 'pdf',
            sizeBytes: bytes.byteLength,
            sizeLabel: formatBytes(bytes.byteLength),
            dateLabel: 'Today',
            timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
            groupBucket: 'Today',
            createdAt: Date.now(),
            modifiedAt: Date.now(),
            openedAt: Date.now(),
            openedAgoLabel: 'Reordered just now',
            progress: 0,
            currentPage: 1,
            totalPages: pageCount,
            favorite: false,
            downloaded: true,
            trashed: false,
            folderId: selectedDoc.folderId,
            author: selectedDoc.author,
            mimeType: 'application/pdf',
            checksum,
            rawText: selectedDoc.rawText,
            hasBlob: true,
          };
          await onAddDoc(newDoc, bytes);
          triggerDownload(bytes, name, 'application/pdf');
          onToast(`Saved reordered PDF ${name} & downloaded`);
          onClose();
          onOpenDoc(newDoc.id);
          return;
        }

        case 'text-export': {
          if (!selectedDoc) return;
          let text = getDocPlainText(selectedDoc);
          if (selectedDoc.category === 'pdf' && selectedDoc.hasBlob && !selectedDoc.rawText) {
            const bytes = await getFileBlob(selectedDoc.id);
            if (bytes) {
              const extracted = await extractPdfText(bytes, 60);
              if (extracted.fullText.trim()) text = extracted.fullText;
            }
          }
          const filename = `${selectedDoc.name.replace(/\.[^.]+$/, '')}.txt`;
          triggerDownload(text, filename, 'text/plain;charset=utf-8');
          onToast(`Downloaded ${filename}`);
          onClose();
          return;
        }

        case 'file-converter':
        case 'convert-to-pdf': {
          if (!selectedDoc) return;
          const ext = tool.id === 'convert-to-pdf' ? 'PDF' : targetFormat;
          const baseName = selectedDoc.name.replace(/\.[^.]+$/, '');
          if (ext === 'TXT' || ext === 'MD') {
            triggerDownload(
              getDocPlainText(selectedDoc),
              `${baseName}.${ext.toLowerCase()}`,
              'text/plain;charset=utf-8'
            );
            onToast(`Downloaded ${baseName}.${ext.toLowerCase()}`);
          } else if (ext === 'HTML') {
            const escHtml = (s: string) =>
              s
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
            const escapedTitle = escHtml(baseName);
            const escaped = escHtml(getDocPlainText(selectedDoc));
            const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapedTitle}</title></head><body style="font-family:sans-serif;max-width:740px;margin:40px auto;padding:0 20px;line-height:1.65;color:#17191F;"><h1>${escapedTitle}</h1><pre style="white-space:pre-wrap;font-family:inherit;">${escaped}</pre></body></html>`;
            triggerDownload(html, `${baseName}.html`, 'text/html;charset=utf-8');
            onToast(`Downloaded ${baseName}.html`);
          } else if (ext === 'XLSX') {
            const xlsxBytes = exportSpreadsheetToXlsx(selectedDoc);
            triggerDownload(
              xlsxBytes,
              `${baseName}.xlsx`,
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
            onToast(`Downloaded ${baseName}.xlsx`);
          } else {
            const sourceBytes = selectedDoc.hasBlob ? await getFileBlob(selectedDoc.id) : null;
            const pdfDoc = await buildPdfDocumentForItem(selectedDoc, sourceBytes);
            const bytes = await pdfDoc.save();
            const ab = toExactArrayBuffer(bytes);
            const checksum = await computeSha256Short(ab);
            const newDoc: DocItem = {
              id: makeDocId(),
              name: `${baseName}.pdf`,
              displayTitle: baseName,
              ext: 'PDF',
              category: 'pdf',
              sizeBytes: bytes.byteLength,
              sizeLabel: formatBytes(bytes.byteLength),
              dateLabel: 'Today',
              timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
              groupBucket: 'Today',
              createdAt: Date.now(),
              modifiedAt: Date.now(),
              openedAt: Date.now(),
              openedAgoLabel: 'Converted just now',
              progress: 0,
              currentPage: 1,
              totalPages: pdfDoc.getPageCount(),
              favorite: false,
              downloaded: true,
              trashed: false,
              folderId: selectedDoc.folderId,
              author: selectedDoc.author,
              mimeType: 'application/pdf',
              checksum,
              rawText: getDocPlainText(selectedDoc),
              hasBlob: true,
            };
            await onAddDoc(newDoc, bytes);
            triggerDownload(bytes, `${baseName}.pdf`, 'application/pdf');
            onToast(`Converted to ${baseName}.pdf & downloaded`);
            onClose();
            onOpenDoc(newDoc.id);
            return;
          }
          onClose();
          return;
        }

        case 'image-to-pdf': {
          if (imageFiles.length === 0) {
            onToast('Please choose at least one image file first.');
            return;
          }
          const { bytes, pageCount } = await buildPdfFromImageFiles(imageFiles);
          const ab = toExactArrayBuffer(bytes);
          const checksum = await computeSha256Short(ab);
          const name = `Scanned_Images_${pageCount}.pdf`;
          const newDoc: DocItem = {
            id: makeDocId(),
            name,
            displayTitle: `Scanned_Images_${pageCount}`,
            ext: 'PDF',
            category: 'pdf',
            sizeBytes: bytes.byteLength,
            sizeLabel: formatBytes(bytes.byteLength),
            dateLabel: 'Today',
            timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
            groupBucket: 'Today',
            createdAt: Date.now(),
            modifiedAt: Date.now(),
            openedAt: Date.now(),
            openedAgoLabel: 'Created just now',
            progress: 0,
            currentPage: 1,
            totalPages: pageCount,
            favorite: false,
            downloaded: true,
            trashed: false,
            folderId: null,
            author: 'DOCURA Scan Studio',
            mimeType: 'application/pdf',
            checksum,
            hasBlob: true,
          };
          await onAddDoc(newDoc, bytes);
          triggerDownload(bytes, name, 'application/pdf');
          onToast(`Built ${name} from ${pageCount} image${pageCount === 1 ? '' : 's'} & downloaded`);
          onClose();
          onOpenDoc(newDoc.id);
          return;
        }

        case 'archive-manager': {
          const picked = activeDocs.filter((d) => zipIds.includes(d.id));
          if (picked.length === 0) {
            onToast('Select at least one file to bundle into a ZIP archive.');
            return;
          }
          const entries: { name: string; data: Uint8Array | string }[] = [];
          const usedNames = new Set<string>();
          for (const d of picked) {
            let entryName = d.name;
            if (usedNames.has(entryName)) {
              entryName = `${d.id.slice(-4)}_${d.name}`;
            }
            usedNames.add(entryName);
            const raw = d.hasBlob ? await getFileBlob(d.id) : null;
            if (raw) {
              entries.push({ name: entryName, data: new Uint8Array(raw) });
            } else {
              entries.push({ name: `${entryName}.txt`, data: getDocPlainText(d) });
            }
          }
          const zipBytes = await createZipFromEntries(entries);
          const zipName =
            picked.length === 1
              ? `${picked[0].name.replace(/\.[^.]+$/, '')}.zip`
              : `DOCURA_Archive_${picked.length}_Files.zip`;
          triggerDownload(zipBytes, zipName, 'application/zip');
          onToast(`Downloaded ${zipName} (${formatBytes(zipBytes.byteLength)})`);
          onClose();
          return;
        }

        default:
          onClose();
      }
    } catch (err) {
      onToast(err instanceof Error ? `Tool failed: ${err.message}` : 'Processing failed locally.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tool.title}
        className="w-full max-w-[520px] max-h-[88vh] overflow-y-auto bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-2xl animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-light-outline-variant pb-gutter-md">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-10 h-10 rounded-DEFAULT flex items-center justify-center shrink-0 ${
                tool.section === 'pdf'
                  ? 'bg-doc-pdf-bg text-doc-pdf-fg'
                  : tool.section === 'document'
                  ? 'bg-light-primary-container text-light-on-primary-container'
                  : 'bg-light-surface-container text-light-on-surface-variant'
              }`}
            >
              <Icon name={tool.icon} size={20} />
            </span>
            <div className="min-w-0">
              <h2 className="font-title text-title-md text-light-on-surface">{tool.title}</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">{tool.description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tool"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container shrink-0"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {/* Dynamic Tool Body */}
        {tool.id === 'merge-pdf' ? (
          <div className="flex flex-col gap-2">
            <span className="font-title text-title-sm text-light-on-surface">
              Select documents to combine into one PDF ({mergeIds.length} selected)
            </span>
            {activeDocs.length === 0 ? (
              <p className="rounded-lg border border-dashed border-light-outline-variant p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                No files in your library yet. Import at least 2 files first to merge them into one PDF.
              </p>
            ) : (
              <ul className="border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant max-h-60 overflow-y-auto">
                {activeDocs.map((d) => {
                  const checked = mergeIds.includes(d.id);
                  return (
                    <li key={d.id}>
                      <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-light-surface-container-low">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setMergeIds((prev) =>
                              checked ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                            )
                          }
                          className="w-4 h-4 rounded border-light-outline text-light-primary focus:ring-light-primary"
                        />
                        <DocListBadge doc={d} />
                        <div className="min-w-0 flex-1">
                          <div className="font-title text-title-sm text-light-on-surface truncate">{d.name}</div>
                          <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {d.ext} · {d.totalPages} pages · {d.sizeLabel}
                          </div>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : tool.id === 'archive-manager' ? (
          <div className="flex flex-col gap-2">
            <span className="font-title text-title-sm text-light-on-surface">
              Select files to compress into a .ZIP ({zipIds.length} selected)
            </span>
            {activeDocs.length === 0 ? (
              <p className="rounded-lg border border-dashed border-light-outline-variant p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                No files in your library yet. Import one or more files first to create a ZIP archive.
              </p>
            ) : (
              <ul className="border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant max-h-60 overflow-y-auto">
                {activeDocs.map((d) => {
                  const checked = zipIds.includes(d.id);
                  return (
                    <li key={d.id}>
                      <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-light-surface-container-low">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setZipIds((prev) =>
                              checked ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                            )
                          }
                          className="w-4 h-4 rounded border-light-outline text-light-primary focus:ring-light-primary"
                        />
                        <DocListBadge doc={d} />
                        <div className="min-w-0 flex-1">
                          <div className="font-title text-title-sm text-light-on-surface truncate">{d.name}</div>
                          <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {d.ext} · {d.sizeLabel}
                          </div>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Tip: Open any imported .ZIP file in the Reader to browse and extract individual files inside it.
            </p>
          </div>
        ) : tool.id === 'storage-manager' ? (
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between">
              <div>
                <div className="font-body text-body-sm text-light-on-surface-variant">Local vault usage</div>
                <div className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                  {formatBytes(storageByCategory.total)}
                </div>
              </div>
              <div className="text-right font-body text-body-sm text-light-on-surface-variant tabular-nums">
                <div>{activeDocs.length} active {activeDocs.length === 1 ? 'file' : 'files'}</div>
                <div className="text-[11px]">{storageByCategory.blobCount} binary in IndexedDB</div>
              </div>
            </div>

            {trashedCount > 0 && onEmptyTrash && (
              <div className="p-3 rounded-lg bg-light-error-container/50 border border-light-error/25 flex items-center justify-between gap-3">
                <div className="text-body-sm text-light-on-surface">
                  <span className="font-semibold tabular-nums">{trashedCount}</span> trashed ({formatBytes(trashedBytes)})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onEmptyTrash();
                    onToast(`Reclaimed ${formatBytes(trashedBytes)} from Trash`);
                  }}
                  className="px-3 py-1.5 rounded-full bg-light-error text-white font-label text-label-sm hover:opacity-90 whitespace-nowrap"
                >
                  Empty Trash
                </button>
              </div>
            )}

            {storageByCategory.entries.length === 0 ? (
              <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant">
                No files stored locally yet.
              </p>
            ) : (
              <>
                <div className="flex flex-col gap-2.5">
                  {storageByCategory.entries.map(([cat, bytes]) => {
                    const meta = CATEGORY_META[cat as keyof typeof CATEGORY_META] || CATEGORY_META.other;
                    const pct = storageByCategory.total
                      ? Math.max(4, Math.round((bytes / storageByCategory.total) * 100))
                      : 0;
                    return (
                      <div key={cat} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-body-sm">
                          <span className="font-title text-title-sm text-light-on-surface">{meta.label}</span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                            {formatBytes(bytes)} · {pct}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden">
                          <div className="h-full bg-light-primary rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant">
                  <span className="font-title text-title-sm text-light-on-surface">Largest files</span>
                  <ul className="border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant">
                    {largestDocs.map((d) => (
                      <li key={d.id} className="px-3 py-2 flex items-center gap-2.5">
                        <DocListBadge doc={d} />
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenDoc(d.id);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="font-title text-title-sm text-light-on-surface truncate">
                            {d.name}
                          </div>
                          <div className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                            {d.ext} · {d.sizeLabel}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onMoveToTrash([d.id]);
                            onToast(`Moved ${d.name} to Trash`);
                          }}
                          aria-label={`Move ${d.name} to Trash`}
                          className="px-2.5 py-1 rounded-full bg-light-error-container text-light-error font-label text-label-sm hover:opacity-90 shrink-0"
                        >
                          Trash
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>
        ) : tool.id === 'duplicate-finder' ? (
          <div className="flex flex-col gap-3">
            {duplicates.length === 0 ? (
              <div className="py-8 text-center flex flex-col items-center gap-2">
                <Icon name="check_circle" size={32} className="text-light-success" />
                <p className="font-title text-title-md text-light-on-surface">No duplicates found</p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Every file checksum in your local vault is unique.
                </p>
              </div>
            ) : (
              duplicates.map((group) => (
                <div
                  key={group[0].checksum}
                  className="rounded-lg border border-light-outline-variant overflow-hidden"
                >
                  <div className="px-3 py-2 bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between text-body-sm">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      {group[0].checksum}
                    </span>
                    <span className="font-label text-label-sm text-light-warning">
                      {group.length} identical copies
                    </span>
                  </div>
                  <div className="divide-y divide-light-outline-variant">
                    {group.map((d, idx) => (
                      <div key={d.id} className="px-3 py-2.5 flex items-center gap-3">
                        <DocListBadge doc={d} />
                        <div className="min-w-0 flex-1">
                          <div className="font-title text-title-sm text-light-on-surface truncate">
                            {d.name}
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {d.sizeLabel} · {idx === 0 ? 'Original' : 'Duplicate copy'}
                          </div>
                        </div>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              onMoveToTrash([d.id]);
                              onToast(`Moved duplicate ${d.name} to Trash`);
                            }}
                            className="px-3 py-1.5 rounded-full bg-light-error-container text-light-error font-label text-label-sm hover:opacity-90 whitespace-nowrap"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : tool.id === 'image-to-pdf' ? (
          <div className="flex flex-col gap-3">
            <label className="border-2 border-dashed border-light-outline-variant rounded-xl p-6 text-center cursor-pointer hover:border-light-primary/50 hover:bg-light-surface-container-low transition-colors">
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  setImageFiles(Array.from(e.target.files || []));
                  e.target.value = '';
                }}
              />
              <Icon name="add_photo_alternate" size={32} className="text-light-primary mx-auto mb-2" />
              <div className="font-title text-title-sm text-light-on-surface">
                {imageFiles.length > 0
                  ? `${imageFiles.length} image${imageFiles.length === 1 ? '' : 's'} ready to convert`
                  : 'Select images or scans'}
              </div>
              <div className="font-body text-body-sm text-light-on-surface-variant mt-1">
                PNG, JPG, and WebP assembled into a real multi-page PDF
              </div>
            </label>
            {imageFiles.length > 0 && (
              <ul className="border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant max-h-36 overflow-y-auto">
                {imageFiles.map((f, idx) => (
                  <li key={`${f.name}-${idx}`} className="px-3 py-2 flex items-center justify-between text-body-sm">
                    <span className="truncate text-light-on-surface">{f.name}</span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0 ml-2">
                      {formatBytes(f.size)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {activeDocs.length === 0 ? (
              <p className="rounded-lg border border-dashed border-light-outline-variant p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                No files in your library yet. Import a file first to use this tool.
              </p>
            ) : (
              <label className="flex flex-col gap-1.5">
                <span className="font-title text-title-sm text-light-on-surface">Target document</span>
                <select
                  value={selectedDoc?.id || ''}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                >
                  {activeDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.ext} · {d.sizeLabel})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {(tool.id === 'split-pdf' || tool.id === 'extract-pages') && (
              <label className="flex flex-col gap-1.5">
                <span className="font-title text-title-sm text-light-on-surface">
                  Page range {selectedDoc ? `(1–${selectedDoc.totalPages})` : ''}
                </span>
                <input
                  type="text"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="e.g., 1-2, 4"
                  className="h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </label>
            )}

            {tool.id === 'compress-pdf' && (
              <div className="flex flex-col gap-2">
                <span className="font-title text-title-sm text-light-on-surface">Optimization preset</span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'compact' as const, label: 'Compact', note: 'Strip metadata + streams' },
                    { id: 'balanced' as const, label: 'Balanced', note: 'Object streams' },
                    { id: 'print' as const, label: 'Print quality', note: 'Lossless repack' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setQuality(opt.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        quality === opt.id
                          ? 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                          : 'bg-light-surface border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      <div className="font-label text-label-md">{opt.label}</div>
                      <div className="font-body text-body-sm opacity-75">{opt.note}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tool.id === 'rotate-pages' && (
              <div className="flex flex-col gap-2">
                <span className="font-title text-title-sm text-light-on-surface">Rotation angle</span>
                <div className="grid grid-cols-3 gap-2">
                  {[90, 180, 270].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => setRotation(deg)}
                      className={`py-2.5 rounded-lg border font-mono text-mono-sm ${
                        rotation === deg
                          ? 'bg-light-primary-container border-light-primary text-light-primary'
                          : 'bg-light-surface border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      {deg}°
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tool.id === 'add-watermark' && (
              <label className="flex flex-col gap-1.5">
                <span className="font-title text-title-sm text-light-on-surface">Watermark text</span>
                <input
                  type="text"
                  value={watermark}
                  onChange={(e) => setWatermark(e.target.value)}
                  placeholder="Leave blank to clear watermark"
                  className="h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </label>
            )}

            {tool.id === 'reorder-pages' && (
              <div className="flex flex-col gap-2">
                <span className="font-title text-title-sm text-light-on-surface">
                  Page sequence ({pageOrder.length} pages)
                </span>
                <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                  {pageOrder.map((p, idx) => (
                    <div
                      key={p}
                      className="p-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between"
                    >
                      <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        Page {p}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setPageOrder((prev) => {
                              const next = [...prev];
                              [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                              return next;
                            })
                          }
                          aria-label={`Move page ${p} up`}
                          className="w-7 h-7 rounded flex items-center justify-center hover:bg-light-surface disabled:opacity-30"
                        >
                          <Icon name="arrow_upward" size={16} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pageOrder.length - 1}
                          onClick={() =>
                            setPageOrder((prev) => {
                              const next = [...prev];
                              [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                              return next;
                            })
                          }
                          aria-label={`Move page ${p} down`}
                          className="w-7 h-7 rounded flex items-center justify-center hover:bg-light-surface disabled:opacity-30"
                        >
                          <Icon name="arrow_downward" size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tool.id === 'file-converter' && (
              <div className="flex flex-col gap-2">
                <span className="font-title text-title-sm text-light-on-surface">Output format</span>
                <div className="grid grid-cols-5 gap-2">
                  {(['PDF', 'TXT', 'HTML', 'MD', 'XLSX'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setTargetFormat(fmt)}
                      className={`py-2 rounded-lg border font-mono text-mono-sm ${
                        targetFormat === fmt
                          ? 'bg-light-primary-container border-light-primary text-light-primary'
                          : 'bg-light-surface border-light-outline-variant text-light-on-surface'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tool.id === 'doc-info' && selectedDoc && (
              <dl className="rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant text-body-sm">
                {[
                  ['Format', selectedDoc.ext],
                  ['MIME type', selectedDoc.mimeType],
                  ['Size', selectedDoc.sizeLabel],
                  ['Author', selectedDoc.author],
                  ['Pages', String(selectedDoc.totalPages)],
                  ['Binary stored', selectedDoc.hasBlob ? 'Yes (IndexedDB)' : 'Metadata only'],
                  ['Checksum', selectedDoc.checksum],
                ].map(([k, v]) => (
                  <div key={k} className="px-3 py-2 flex items-center justify-between gap-4">
                    <dt className="text-light-on-surface-variant">{k}</dt>
                    <dd className="font-mono text-mono-sm text-light-on-surface truncate">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            className="px-4 py-2 rounded-full font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container disabled:opacity-40"
          >
            Close
          </button>
          {tool.id !== 'storage-manager' && tool.id !== 'duplicate-finder' && tool.id !== 'doc-info' && (
            <button
              type="button"
              disabled={running || (tool.id !== 'image-to-pdf' && activeDocs.length === 0)}
              onClick={handleRun}
              className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-50"
            >
              {running
                ? 'Processing...'
                : tool.id === 'text-export' || tool.id === 'archive-manager'
                ? 'Download'
                : tool.id === 'rotate-pages' || tool.id === 'add-watermark'
                ? 'Apply & Download'
                : 'Run & Download'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
