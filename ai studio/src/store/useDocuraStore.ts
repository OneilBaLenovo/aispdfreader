import { useCallback, useEffect, useState } from 'react';
import {
  INITIAL_STATE,
  LEGACY_DEMO_COLLECTION_IDS,
  LEGACY_DEMO_DOC_IDS,
  LEGACY_DEMO_FOLDER_IDS,
  formatBytes,
  inferCategoryFromName,
} from '../data/seedData';
import {
  clearAllFileBlobs,
  computeSha256Short,
  deleteFileBlob,
  putFileBlob,
} from '../storage/fileBlobs';
import {
  extractPdfText,
  listZipEntries,
  parseDocxFile,
  parseEpubFile,
  parsePptxFile,
  parseSpreadsheetFile,
} from '../utils/documentEngine';
import type {
  DocItem,
  DocuraState,
  ReaderSettings,
  VectorAnnotation,
} from '../types';

const STORAGE_KEY = 'docura_vault_v1';

function loadState(): DocuraState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<DocuraState>;
    if (!parsed || !Array.isArray(parsed.docs)) {
      return INITIAL_STATE;
    }

    // Strip any legacy demo/sample items while preserving every real imported/generated file
    const removedIds = new Set<string>();
    const cleanDocs = parsed.docs
      .filter((d) => {
        if (LEGACY_DEMO_DOC_IDS.has(d.id) && !d.hasBlob) {
          removedIds.add(d.id);
          return false;
        }
        return true;
      })
      .map((d) =>
        d.hasBlob && d.mediaDataUrl && d.mediaDataUrl.length > 40_000
          ? { ...d, mediaDataUrl: undefined }
          : d
      );

    const cleanFolders = (parsed.folders || []).filter(
      (f) => !LEGACY_DEMO_FOLDER_IDS.has(f.id)
    );
    const cleanCollections = (parsed.collections || [])
      .filter((c) => !LEGACY_DEMO_COLLECTION_IDS.has(c.id))
      .map((c) => ({
        ...c,
        docIds: (c.docIds || []).filter((id) => !removedIds.has(id)),
      }));
    const cleanBookmarks = (parsed.bookmarks || []).filter(
      (b) => !removedIds.has(b.docId)
    );
    const cleanRecent = (parsed.recentHistoryIds || []).filter(
      (id) => !removedIds.has(id)
    );
    const cleanAnnotations: Record<string, VectorAnnotation[]> = {};
    for (const [k, v] of Object.entries(parsed.annotations || {})) {
      const docId = k.split(':')[0];
      if (!removedIds.has(docId)) cleanAnnotations[k] = v;
    }

    return {
      ...INITIAL_STATE,
      docs: cleanDocs,
      folders: cleanFolders,
      collections: cleanCollections,
      bookmarks: cleanBookmarks,
      recentHistoryIds: cleanRecent,
      annotations: cleanAnnotations,
      settings: {
        ...INITIAL_STATE.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function useDocuraStore() {
  const [state, setState] = useState<DocuraState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors (raw binaries live in IndexedDB)
    }
  }, [state]);

  const toggleFavorite = useCallback((docId: string) => {
    setState((prev) => ({
      ...prev,
      docs: prev.docs.map((d) =>
        d.id === docId
          ? {
              ...d,
              favorite: !d.favorite,
              starredDateLabel: !d.favorite ? 'Starred Today' : undefined,
            }
          : d
      ),
    }));
  }, []);

  const renameDoc = useCallback((docId: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const stripped = trimmed.replace(/\.[^.]+$/, '') || trimmed;
    setState((prev) => ({
      ...prev,
      docs: prev.docs.map((d) =>
        d.id === docId
          ? { ...d, name: trimmed, displayTitle: stripped, modifiedAt: Date.now() }
          : d
      ),
    }));
  }, []);

  const moveToTrash = useCallback((docIds: string[]) => {
    const idSet = new Set(docIds);
    setState((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (idSet.has(d.id) ? { ...d, trashed: true } : d)),
      recentHistoryIds: prev.recentHistoryIds.filter((id) => !idSet.has(id)),
    }));
  }, []);

  const restoreFromTrash = useCallback((docId: string) => {
    setState((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (d.id === docId ? { ...d, trashed: false } : d)),
    }));
  }, []);

  const deletePermanently = useCallback((docId: string) => {
    deleteFileBlob(docId).catch(() => {});
    setState((prev) => {
      const nextAnnotations: Record<string, VectorAnnotation[]> = {};
      for (const [k, v] of Object.entries(prev.annotations)) {
        if (!k.startsWith(`${docId}:`)) nextAnnotations[k] = v;
      }
      return {
        ...prev,
        docs: prev.docs.filter((d) => d.id !== docId),
        bookmarks: prev.bookmarks.filter((b) => b.docId !== docId),
        recentHistoryIds: prev.recentHistoryIds.filter((id) => id !== docId),
        collections: prev.collections.map((c) => ({
          ...c,
          docIds: c.docIds.filter((id) => id !== docId),
        })),
        annotations: nextAnnotations,
      };
    });
  }, []);

  const emptyTrash = useCallback(() => {
    setState((prev) => {
      const trashIds = new Set(prev.docs.filter((d) => d.trashed).map((d) => d.id));
      trashIds.forEach((id) => {
        deleteFileBlob(id).catch(() => {});
      });
      const nextAnnotations: Record<string, VectorAnnotation[]> = {};
      for (const [k, v] of Object.entries(prev.annotations)) {
        const ownerId = k.split(':')[0];
        if (!trashIds.has(ownerId)) nextAnnotations[k] = v;
      }
      return {
        ...prev,
        docs: prev.docs.filter((d) => !d.trashed),
        bookmarks: prev.bookmarks.filter((b) => !trashIds.has(b.docId)),
        recentHistoryIds: prev.recentHistoryIds.filter((id) => !trashIds.has(id)),
        collections: prev.collections.map((c) => ({
          ...c,
          docIds: c.docIds.filter((id) => !trashIds.has(id)),
        })),
        annotations: nextAnnotations,
      };
    });
  }, []);

  const moveDocsToFolder = useCallback((docIds: string[], folderId: string | null) => {
    const idSet = new Set(docIds);
    setState((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => (idSet.has(d.id) ? { ...d, folderId } : d)),
    }));
  }, []);

  const createFolder = useCallback((name: string, parentId: string | null = null) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      folders: [
        ...prev.folders,
        {
          id: `folder-${Date.now()}`,
          name: trimmed,
          parentId,
          createdAt: 'Today',
        },
      ],
    }));
  }, []);

  const renameFolder = useCallback((folderId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => (f.id === folderId ? { ...f, name: trimmed } : f)),
    }));
  }, []);

  const deleteFolder = useCallback((folderId: string) => {
    setState((prev) => ({
      ...prev,
      folders: prev.folders.filter((f) => f.id !== folderId),
      docs: prev.docs.map((d) => (d.folderId === folderId ? { ...d, folderId: null } : d)),
    }));
  }, []);

  const createCollection = useCallback((name: string, description: string, docIds: string[]) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      collections: [
        {
          id: `col-${Date.now()}`,
          name: trimmed,
          description: description.trim() || 'Custom offline document set.',
          docIds,
        },
        ...prev.collections,
      ],
    }));
  }, []);

  const updateCollection = useCallback(
    (colId: string, patch: { name?: string; description?: string }) => {
      setState((prev) => ({
        ...prev,
        collections: prev.collections.map((c) => {
          if (c.id !== colId) return c;
          const nextName = patch.name !== undefined ? patch.name.trim() || c.name : c.name;
          const nextDesc =
            patch.description !== undefined
              ? patch.description.trim() || 'Custom offline document set.'
              : c.description;
          return { ...c, name: nextName, description: nextDesc };
        }),
      }));
    },
    []
  );

  const deleteCollection = useCallback((colId: string) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.filter((c) => c.id !== colId),
    }));
  }, []);

  const toggleDocInCollection = useCallback((colId: string, docId: string) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.map((c) => {
        if (c.id !== colId) return c;
        const exists = c.docIds.includes(docId);
        return {
          ...c,
          docIds: exists ? c.docIds.filter((id) => id !== docId) : [...c.docIds, docId],
        };
      }),
    }));
  }, []);

  const recordOpened = useCallback((docId: string) => {
    setState((prev) => ({
      ...prev,
      recentHistoryIds: [docId, ...prev.recentHistoryIds.filter((id) => id !== docId)],
      docs: prev.docs.map((d) =>
        d.id === docId
          ? {
              ...d,
              openedAt: Date.now(),
              openedAgoLabel: 'Opened just now',
              groupBucket: 'Today',
              timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
            }
          : d
      ),
    }));
  }, []);

  const updateDocProgress = useCallback((docId: string, page: number) => {
    setState((prev) => ({
      ...prev,
      docs: prev.docs.map((d) => {
        if (d.id !== docId) return d;
        const clamped = Math.max(1, Math.min(d.totalPages, page));
        return {
          ...d,
          currentPage: clamped,
          progress: Math.round((clamped / Math.max(1, d.totalPages)) * 100),
        };
      }),
    }));
  }, []);

  const clearHistory = useCallback(() => {
    setState((prev) => ({
      ...prev,
      recentHistoryIds: [],
    }));
  }, []);

  const toggleBookmark = useCallback((docId: string, page: number, label: string) => {
    setState((prev) => {
      const exists = prev.bookmarks.find((b) => b.docId === docId && b.page === page);
      if (exists) {
        return {
          ...prev,
          bookmarks: prev.bookmarks.filter((b) => b.id !== exists.id),
        };
      }
      return {
        ...prev,
        bookmarks: [
          {
            id: `bm-${Date.now()}`,
            docId,
            page,
            label,
            createdAt: Date.now(),
          },
          ...prev.bookmarks,
        ],
      };
    });
  }, []);

  const setPageAnnotations = useCallback(
    (docId: string, page: number, items: VectorAnnotation[]) => {
      const key = `${docId}:${page}`;
      setState((prev) => ({
        ...prev,
        annotations: {
          ...prev.annotations,
          [key]: items,
        },
      }));
    },
    []
  );

  const importFiles = useCallback(async (files: FileList | File[], folderId: string | null = null) => {
    const fileArray = Array.from(files);
    const created: DocItem[] = [];

    for (const file of fileArray) {
      const { category, ext } = inferCategoryFromName(file.name);
      const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const buffer = await file.arrayBuffer();
      const checksum = await computeSha256Short(buffer);

      // Persist raw binary bytes inside IndexedDB so files survive page refreshes
      let hasBlob = false;
      try {
        await putFileBlob(id, buffer);
        hasBlob = true;
      } catch {
        hasBlob = false;
      }

      let rawText: string | undefined;
      let mediaDataUrl: string | undefined;
      let pages: DocItem['pages'] = undefined;
      let spreadsheet: DocItem['spreadsheet'] = undefined;
      let slides: DocItem['slides'] = undefined;
      let archiveEntries: DocItem['archiveEntries'] = undefined;
      let totalPages = 1;

      try {
        if (category === 'pdf') {
          const parsed = await extractPdfText(buffer, 30);
          totalPages = Math.max(1, parsed.pageCount);
          rawText = parsed.fullText;
          pages = parsed.pages.map((p) => ({
            sectionLabel: `PAGE ${p.page}`,
            heading: file.name,
            body: p.text ? p.text.split(/(?<=\.)\s+(?=[A-Z])/).slice(0, 18) : ['(Rendered from PDF page canvas)'],
            footerNote: `Page ${p.page} of ${parsed.pageCount}`,
          }));
        } else if (ext === 'DOCX') {
          const parsed = await parseDocxFile(buffer);
          rawText = parsed.text;
          const paragraphs = parsed.text
            .split(/\n+/)
            .map((p) => p.trim())
            .filter(Boolean);
          pages = [
            {
              sectionLabel: 'DOCX',
              heading: file.name.replace(/\.docx$/i, ''),
              body: paragraphs.length > 0 ? paragraphs : ['(Word document imported)'],
              footerNote: file.name,
            },
          ];
          totalPages = Math.max(1, Math.ceil(paragraphs.length / 18));
        } else if (category === 'excel' || ext === 'CSV') {
          const parsed = parseSpreadsheetFile(buffer);
          spreadsheet = parsed.spreadsheet;
          rawText = parsed.plainText;
          totalPages = Math.max(1, parsed.totalSheets);
        } else if (ext === 'PPTX') {
          const parsed = await parsePptxFile(buffer);
          slides = parsed.slides;
          rawText = parsed.plainText;
          totalPages = Math.max(1, parsed.slides.length);
        } else if (ext === 'EPUB') {
          const parsed = await parseEpubFile(buffer);
          pages = parsed.pages;
          rawText = parsed.plainText;
          totalPages = Math.max(1, parsed.pages.length);
        } else if (ext === 'ZIP') {
          archiveEntries = await listZipEntries(buffer);
          rawText = archiveEntries
            .map((e) => `${e.isDir ? '[DIR] ' : ''}${e.path} (${formatBytes(e.size)})`)
            .join('\n');
        } else if (category === 'images') {
          // Store only a tiny compressed thumbnail in metadata so localStorage never overflows
          const thumbUrl = URL.createObjectURL(file);
          try {
            mediaDataUrl = await new Promise<string | undefined>((resolve) => {
              const img = new Image();
              img.onload = () => {
                try {
                  const maxDim = 180;
                  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
                  const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
                  const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
                  const canvas = document.createElement('canvas');
                  canvas.width = w;
                  canvas.height = h;
                  const ctx = canvas.getContext('2d');
                  if (!ctx) {
                    resolve(undefined);
                    return;
                  }
                  ctx.drawImage(img, 0, 0, w, h);
                  resolve(canvas.toDataURL('image/jpeg', 0.65));
                } catch {
                  resolve(undefined);
                }
              };
              img.onerror = () => resolve(undefined);
              img.src = thumbUrl;
            });
          } finally {
            URL.revokeObjectURL(thumbUrl);
          }
        } else if (
          file.type.startsWith('text/') ||
          /\.(txt|md|csv|json|html|htm|xml|log|js|ts|tsx|jsx|css|py|java|c|cpp|yml|yaml|ini|sql)$/i.test(
            file.name
          )
        ) {
          rawText = new TextDecoder('utf-8').decode(buffer);
          const blocks = rawText.split(/\n{2,}/).filter((b) => b.trim().length > 0);
          pages = [
            {
              sectionLabel: ext,
              heading: file.name,
              body: blocks.length > 0 ? blocks : [rawText],
              footerNote: 'UTF-8 Local File',
            },
          ];
        }
      } catch {
        // File binary is still stored in IndexedDB and downloadable/viewable as fallback
      }

      created.push({
        id,
        name: file.name,
        displayTitle: file.name.replace(/\.[^.]+$/, ''),
        ext,
        category,
        sizeBytes: file.size || buffer.byteLength,
        sizeLabel: formatBytes(file.size || buffer.byteLength),
        dateLabel: 'Today',
        timeLabel: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        groupBucket: 'Today',
        createdAt: Date.now(),
        modifiedAt: file.lastModified || Date.now(),
        openedAt: Date.now(),
        openedAgoLabel: 'Imported just now',
        progress: 0,
        currentPage: 1,
        totalPages,
        favorite: false,
        downloaded: true,
        trashed: false,
        folderId,
        author: 'Imported Locally',
        mimeType: file.type || 'application/octet-stream',
        checksum,
        rawText,
        hasBlob,
        archiveEntries,
        mediaDataUrl,
        pages,
        spreadsheet,
        slides,
      });
    }

    if (created.length > 0) {
      setState((prev) => ({
        ...prev,
        docs: [...created, ...prev.docs],
        recentHistoryIds: [...created.map((c) => c.id), ...prev.recentHistoryIds],
      }));
    }
    return created;
  }, []);

  const addGeneratedDoc = useCallback(async (doc: DocItem, bytes?: Uint8Array | ArrayBuffer) => {
    let hasBlob = doc.hasBlob;
    if (bytes) {
      try {
        const ab =
          bytes instanceof Uint8Array
            ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
            : bytes;
        await putFileBlob(doc.id, ab as ArrayBuffer);
        hasBlob = true;
      } catch {
        hasBlob = false;
      }
    }
    const finalDoc: DocItem = { ...doc, hasBlob };
    setState((prev) => ({
      ...prev,
      docs: [finalDoc, ...prev.docs],
      recentHistoryIds: [finalDoc.id, ...prev.recentHistoryIds],
    }));
  }, []);

  const updateDocFields = useCallback((docId: string, patch: Partial<DocItem>) => {
    setState((prev) => ({
      ...prev,
      docs: prev.docs.map((d) =>
        d.id === docId ? { ...d, ...patch, modifiedAt: Date.now() } : d
      ),
    }));
  }, []);

  const updateSpreadsheetCell = useCallback(
    (docId: string, sheetIdx: number, rowIdx: number, colIdx: number, value: string) => {
      setState((prev) => ({
        ...prev,
        docs: prev.docs.map((d) => {
          if (d.id !== docId || !d.spreadsheet) return d;
          const sheets = d.spreadsheet.sheets.map((s, si) => {
            if (si !== sheetIdx) return s;
            const rows = s.rows.map((r, ri) => {
              if (ri !== rowIdx) return r;
              return r.map((cell, ci) => (ci === colIdx ? value : cell));
            });
            return { ...s, rows };
          });
          return { ...d, modifiedAt: Date.now(), spreadsheet: { sheets } };
        }),
      }));
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  const resetVault = useCallback(() => {
    clearAllFileBlobs().catch(() => {});
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_STATE);
  }, []);

  return {
    state,
    toggleFavorite,
    renameDoc,
    moveToTrash,
    restoreFromTrash,
    deletePermanently,
    emptyTrash,
    moveDocsToFolder,
    createFolder,
    renameFolder,
    deleteFolder,
    createCollection,
    updateCollection,
    deleteCollection,
    toggleDocInCollection,
    recordOpened,
    updateDocProgress,
    clearHistory,
    toggleBookmark,
    setPageAnnotations,
    importFiles,
    addGeneratedDoc,
    updateDocFields,
    updateSpreadsheetCell,
    updateSettings,
    resetVault,
  };
}
