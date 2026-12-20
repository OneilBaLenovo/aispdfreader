import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import {
  ContextMenuSheet,
  FileDetailsModal,
  GlobalSearchModal,
  MoveToFolderModal,
  ProfileModal,
  RenameModal,
} from './components/Overlays';
import { WelcomeScreen } from './components/WelcomeScreen';
import { getFileBlob } from './storage/fileBlobs';
import { useDocuraStore } from './store/useDocuraStore';
import { subscribeIncomingFiles } from './utils/androidIntentBridge';
import type { BrowseFilter, DocItem, NavRoute } from './types';
import { BrowseView } from './views/BrowseView';
import { EditorView } from './views/EditorView';
import { FavoritesView } from './views/FavoritesView';
import { HomeView } from './views/HomeView';
import { ReaderView } from './views/ReaderView';
import { RecentView } from './views/RecentView';
import {
  AboutView,
  BookmarksView,
  CollectionsView,
  DownloadsView,
  HelpView,
  SettingsView,
  TrashView,
} from './views/SecondaryViews';
import { ToolsView } from './views/ToolsView';

const ROUTE_ORDER: Record<NavRoute, number> = {
  home: 0,
  browse: 1,
  favorites: 2,
  recent: 3,
  tools: 4,
  bookmarks: 5,
  collections: 6,
  downloads: 7,
  trash: 8,
  settings: 9,
  help: 10,
  about: 11,
  reader: 12,
  editor: 13,
};

type TransitionKind = 'right' | 'left' | 'up';

export default function App() {
  const store = useDocuraStore();
  const { state } = store;

  const [route, setRoute] = useState<NavRoute>('home');
  const [previousRoute, setPreviousRoute] = useState<NavRoute>('home');
  const [navDirection, setNavDirection] = useState<TransitionKind>('up');
  const [browseFilter, setBrowseFilter] = useState<BrowseFilter>('all');
  const [activeDocId, setActiveDocId] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(
    () => !state.settings.onboarded
  );

  const [menuDoc, setMenuDoc] = useState<DocItem | null>(null);
  const [renameDocTarget, setRenameDocTarget] =
    useState<DocItem | null>(null);
  const [detailsDoc, setDetailsDoc] = useState<DocItem | null>(null);
  const [moveDocTarget, setMoveDocTarget] = useState<DocItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Android Open With integration.
  const incomingFilesRef = useRef<File[]>([]);
  const incomingProcessingRef = useRef(false);
  const incomingHandlerRef = useRef<(file: File) => void>(() => {});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const routeRef = useRef(route);
  const previousRouteRef = useRef(previousRoute);

  routeRef.current = route;
  previousRouteRef.current = previousRoute;

  const pushHistory = useCallback(
    (next: NavRoute, docId?: string | null) => {
      try {
        window.history.pushState(
          { route: next, docId: docId ?? null },
          ''
        );
      } catch {
        // Ignore WebView history restrictions.
      }
    },
    []
  );

  useEffect(() => {
    try {
      if (!window.history.state?.route) {
        window.history.replaceState(
          { route: 'home', docId: null },
          ''
        );
      }
    } catch {
      // Ignore.
    }

    const onPopState = (e: PopStateEvent) => {
      const target = e.state as {
        route?: NavRoute;
        docId?: string | null;
      } | null;

      if (target?.route) {
        const current = routeRef.current;

        if (current === 'reader' || current === 'editor') {
          setNavDirection('left');
        }

        if (target.docId) {
          setActiveDocId(target.docId);
        }

        setRoute(target.route);

        if (target.route !== 'reader' && target.route !== 'editor') {
          setPreviousRoute(target.route);
        }
      } else if (routeRef.current === 'editor') {
        setRoute('reader');
      } else if (routeRef.current === 'reader') {
        setNavDirection('left');
        setRoute(previousRouteRef.current);
      } else if (routeRef.current !== 'home') {
        setNavDirection('left');
        setRoute('home');
        setPreviousRoute('home');
      }
    };

    window.addEventListener('popstate', onPopState);

    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const navigate = useCallback(
    (next: NavRoute) => {
      if (next !== route) {
        if (route === 'reader' || route === 'editor') {
          setNavDirection('left');
        } else {
          const fromIdx = ROUTE_ORDER[route] ?? 0;
          const toIdx = ROUTE_ORDER[next] ?? 0;

          setNavDirection(
            toIdx > fromIdx
              ? 'right'
              : toIdx < fromIdx
              ? 'left'
              : 'up'
          );
        }

        pushHistory(next, null);
      }

      if (next !== 'reader' && next !== 'editor') {
        setPreviousRoute(next);
      }

      setRoute(next);

      window.scrollTo({
        top: 0,
        behavior: 'instant' as ScrollBehavior,
      });
    },
    [route, pushHistory]
  );

  const openDoc = useCallback(
    (docId: string, page?: number) => {
      if (route !== 'reader' && route !== 'editor') {
        setPreviousRoute(route);
      }

      store.recordOpened(docId);

      if (page !== undefined) {
        store.updateDocProgress(docId, page);
      }

      setActiveDocId(docId);
      setRoute('reader');
      pushHistory('reader', docId);

      window.scrollTo({
        top: 0,
        behavior: 'instant' as ScrollBehavior,
      });
    },
    [route, store, pushHistory]
  );

  const handleSyncTotalPages = useCallback(
    (id: string, total: number) => {
      store.updateDocFields(id, { totalPages: total });
    },
    [store]
  );

  const handleBrowseFilter = useCallback(
    (filter: BrowseFilter) => {
      setBrowseFilter(filter);
      navigate('browse');
    },
    [navigate]
  );

  const handleShareDoc = useCallback(
    async (doc: DocItem) => {
      const shareText = `${doc.name} (${doc.ext} · ${doc.sizeLabel})`;

      try {
        if (navigator.share) {
          if (doc.hasBlob && navigator.canShare) {
            const bytes = await getFileBlob(doc.id);

            if (bytes) {
              const file = new File([bytes], doc.name, {
                type: doc.mimeType || 'application/octet-stream',
              });

              if (navigator.canShare({ files: [file] })) {
                await navigator.share({
                  title: doc.name,
                  files: [file],
                });
                return;
              }
            }
          }

          await navigator.share({
            title: doc.name,
            text: shareText,
          });
          return;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareText).catch(() => {});
      }

      showToast(`Copied details for ${doc.name}`);
    },
    [showToast]
  );

  const handleShareMultiple = useCallback(
    async (docIds: string[]) => {
      const selected = state.docs.filter((d) => docIds.includes(d.id));

      if (selected.length === 0) return;

      const summary = selected
        .map((d) => `${d.name} (${d.ext} · ${d.sizeLabel})`)
        .join('\n');

      try {
        if (navigator.share) {
          if (navigator.canShare) {
            const files: File[] = [];

            for (const d of selected) {
              if (!d.hasBlob) continue;

              const bytes = await getFileBlob(d.id);

              if (bytes) {
                files.push(
                  new File([bytes], d.name, {
                    type: d.mimeType || 'application/octet-stream',
                  })
                );
              }
            }

            if (files.length > 0 && navigator.canShare({ files })) {
              await navigator.share({
                title: `${files.length} DOCURA files`,
                files,
              });
              return;
            }
          }

          await navigator.share({
            title: `${selected.length} DOCURA files`,
            text: summary,
          });
          return;
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summary).catch(() => {});
      }

      showToast(
        `Copied details for ${selected.length} ${
          selected.length === 1 ? 'file' : 'files'
        }`
      );
    },
    [state.docs, showToast]
  );

  const handleImport = useCallback(
    async (files: FileList) => {
      const imported = await store.importFiles(files);

      if (imported.length === 1) {
        openDoc(imported[0].id);
        showToast(`Opened ${imported[0].name}`);
      } else if (imported.length > 1) {
        openDoc(imported[0].id);
        showToast(
          `Imported ${imported.length} files · opened ${imported[0].name}`
        );
      }
    },
    [store, openDoc, showToast]
  );

  // Convert incoming Android files into the FileList expected by the store.
  // Wait until onboarding is complete before opening the document.
  incomingHandlerRef.current = (file: File) => {
    incomingFilesRef.current.push(file);

    if (showWelcome || incomingProcessingRef.current) {
      return;
    }

    incomingProcessingRef.current = true;

    void (async () => {
      try {
        while (incomingFilesRef.current.length > 0) {
          const incoming = incomingFilesRef.current.shift();

          if (!incoming) continue;

          try {
            const transfer = new DataTransfer();
            transfer.items.add(incoming);

            await handleImport(transfer.files);
          } catch (error) {
            console.error('[DOCURA] Open With failed:', error);
            showToast('Unable to open this file');
          }
        }
      } finally {
        incomingProcessingRef.current = false;
      }
    })();
  };

  // Subscribe only once, without re-registering on every store update.
  useEffect(() => {
    const unsubscribe = subscribeIncomingFiles((file) => {
      incomingHandlerRef.current(file);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // Process files received while the welcome screen was open.
  useEffect(() => {
    if (showWelcome || incomingProcessingRef.current) return;

    const pending = incomingFilesRef.current.shift();

    if (pending) {
      incomingHandlerRef.current(pending);
    }
  }, [showWelcome]);

  const activeDocs = state.docs.filter((d) => !d.trashed);

  const activeDoc = activeDocId
    ? state.docs.find((d) => d.id === activeDocId && !d.trashed) ||
      activeDocs[0]
    : activeDocs[0];

  const activeAnnotationKey = activeDoc
    ? `${activeDoc.id}:${activeDoc.currentPage}`
    : '';

  const activeAnnotations = activeAnnotationKey
    ? state.annotations[activeAnnotationKey] || []
    : [];

  const totalBytes = state.docs
    .filter((d) => !d.trashed)
    .reduce((sum, d) => sum + d.sizeBytes, 0);

  const trashCount = state.docs.filter((d) => d.trashed).length;

  const detailsAnnotationCount = detailsDoc
    ? Object.entries(state.annotations)
        .filter(([k]) => k.startsWith(`${detailsDoc.id}:`))
        .reduce((sum, [, arr]) => sum + arr.length, 0)
    : 0;

  if (showWelcome) {
    return (
      <WelcomeScreen
        initialName={state.settings.userName}
        initialAvatarUrl={state.settings.userAvatarUrl}
        onComplete={({ userName, userAvatarUrl }) => {
          store.updateSettings({
            userName,
            userAvatarUrl,
            onboarded: true,
          });

          setShowWelcome(false);
          showToast(`Welcome, ${userName.split(' ')[0]}!`);
        }}
      />
    );
  }

  const pageAnimClass =
    navDirection === 'right'
      ? 'animate-page-right'
      : navDirection === 'left'
      ? 'animate-page-left'
      : 'animate-page-up';

  return (
    <>
      {route === 'reader' && activeDoc ? (
        <div
          key={`reader-${activeDoc.id}`}
          className="animate-reader-open min-h-screen"
        >
          <ReaderView
            doc={activeDoc}
            allDocs={state.docs.filter((d) => !d.trashed)}
            bookmarks={state.bookmarks}
            annotations={activeAnnotations}
            allAnnotations={state.annotations}
            defaultZoom={state.settings.defaultZoom}
            showPageNumbers={state.settings.showPageNumbers}
            onBack={() => navigate(previousRoute)}
            onOpenEditor={() => {
              setRoute('editor');
              pushHistory('editor', activeDoc.id);
            }}
            onToggleBookmark={store.toggleBookmark}
            onChangePage={store.updateDocProgress}
            onUpdateCell={store.updateSpreadsheetCell}
            onSyncTotalPages={handleSyncTotalPages}
            onShowDetails={(d) => setDetailsDoc(d)}
            onToast={showToast}
          />
        </div>
      ) : route === 'editor' && activeDoc ? (
        <div
          key={`editor-${activeDoc.id}`}
          className="animate-editor-open min-h-screen"
        >
          <EditorView
            doc={activeDoc}
            annotations={activeAnnotations}
            allAnnotations={state.annotations}
            palmRejection={state.settings.palmRejection}
            autoSaveAnnotations={state.settings.autoSaveAnnotations}
            onTogglePalmRejection={() =>
              store.updateSettings({
                palmRejection: !state.settings.palmRejection,
              })
            }
            onSaveAnnotations={(items) =>
              store.setPageAnnotations(
                activeDoc.id,
                activeDoc.currentPage,
                items
              )
            }
            onSaveEditedText={(text) =>
              store.updateDocFields(activeDoc.id, { editedText: text })
            }
            onDone={() => setRoute('reader')}
            onToast={showToast}
          />
        </div>
      ) : (
        <AppShell
          route={route}
          userName={state.settings.userName || 'Reader'}
          userAvatarUrl={state.settings.userAvatarUrl}
          drawerOpen={drawerOpen}
          trashCount={trashCount}
          showFab={route === 'home' || route === 'browse'}
          onNavigate={navigate}
          onOpenDrawer={() => setDrawerOpen(true)}
          onCloseDrawer={() => setDrawerOpen(false)}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenProfile={() => setProfileOpen(true)}
          onImportFiles={handleImport}
        >
          <div key={route} className={pageAnimClass}>
            {route === 'home' && (
              <HomeView
                docs={state.docs}
                userName={state.settings.userName}
                bookmarksCount={state.bookmarks.length}
                collectionsCount={state.collections.length}
                onOpenDoc={(id) => openDoc(id)}
                onOpenMenu={(d) => setMenuDoc(d)}
                onNavigate={navigate}
                onBrowseFilter={handleBrowseFilter}
                onImportFiles={handleImport}
              />
            )}

            {route === 'browse' && (
              <BrowseView
                docs={state.docs}
                folders={state.folders}
                filter={browseFilter}
                compactLists={state.settings.compactLists}
                onChangeFilter={setBrowseFilter}
                onOpenDoc={(id) => openDoc(id)}
                onOpenMenu={(d) => setMenuDoc(d)}
                onCreateFolder={(name) => {
                  store.createFolder(name);
                  showToast(`Created folder “${name}”`);
                }}
                onRenameFolder={(folderId, name) => {
                  store.renameFolder(folderId, name);
                  showToast(`Renamed folder to “${name}”`);
                }}
                onDeleteFolder={(folderId) => {
                  store.deleteFolder(folderId);
                  showToast('Folder removed · files kept in library');
                }}
                onMoveDocsToFolder={(ids, folderId) => {
                  store.moveDocsToFolder(ids, folderId);
                  showToast(
                    `Moved ${ids.length} ${
                      ids.length === 1 ? 'file' : 'files'
                    }`
                  );
                }}
                onMoveToTrash={(ids) => {
                  store.moveToTrash(ids);
                  showToast(
                    `Moved ${ids.length} ${
                      ids.length === 1 ? 'file' : 'files'
                    } to Trash`
                  );
                }}
                onShareMultiple={handleShareMultiple}
              />
            )}

            {route === 'favorites' && (
              <FavoritesView
                docs={state.docs}
                compactLists={state.settings.compactLists}
                onOpenDoc={(id) => openDoc(id)}
                onOpenMenu={(d) => setMenuDoc(d)}
                onToggleFavorite={(id) => {
                  store.toggleFavorite(id);
                  showToast('Updated Favorites');
                }}
              />
            )}

            {route === 'recent' && (
              <RecentView
                docs={state.docs}
                recentHistoryIds={state.recentHistoryIds}
                compactLists={state.settings.compactLists}
                onOpenDoc={(id) => openDoc(id)}
                onOpenMenu={(d) => setMenuDoc(d)}
                onClearHistory={() => {
                  store.clearHistory();
                  showToast('Reading history cleared');
                }}
              />
            )}

            {route === 'tools' && (
              <ToolsView
                docs={state.docs}
                allAnnotations={state.annotations}
                onAddDoc={store.addGeneratedDoc}
                onUpdateDoc={store.updateDocFields}
                onMoveToTrash={(ids) => store.moveToTrash(ids)}
                onEmptyTrash={() => store.emptyTrash()}
                onOpenDoc={(id) => openDoc(id)}
                onToast={showToast}
              />
            )}

            {route === 'bookmarks' && (
              <BookmarksView
                bookmarks={state.bookmarks}
                docs={state.docs}
                onOpenDocAtPage={(id, page) => openDoc(id, page)}
                onRemoveBookmark={(docId, page, label) => {
                  store.toggleBookmark(docId, page, label);
                  showToast('Bookmark removed');
                }}
              />
            )}

            {route === 'collections' && (
              <CollectionsView
                collections={state.collections}
                docs={state.docs}
                onOpenDoc={(id) => openDoc(id)}
                onCreateCollection={(name, desc, ids) => {
                  store.createCollection(name, desc, ids);
                  showToast(`Created collection “${name}”`);
                }}
                onUpdateCollection={(colId, patch) => {
                  store.updateCollection(colId, patch);
                  showToast('Collection updated');
                }}
                onDeleteCollection={(colId) => {
                  store.deleteCollection(colId);
                  showToast('Collection deleted');
                }}
                onToggleDocInCollection={(colId, docId) => {
                  store.toggleDocInCollection(colId, docId);
                }}
              />
            )}

            {route === 'downloads' && (
              <DownloadsView
                docs={state.docs}
                onOpenDoc={(id) => openDoc(id)}
                onOpenMenu={(d) => setMenuDoc(d)}
                onToast={showToast}
              />
            )}

            {route === 'trash' && (
              <TrashView
                docs={state.docs}
                onRestore={(id) => {
                  store.restoreFromTrash(id);
                  showToast('File restored');
                }}
                onDeletePermanent={(id) => {
                  store.deletePermanently(id);
                  showToast('File deleted permanently');
                }}
                onEmptyTrash={() => {
                  store.emptyTrash();
                  showToast('Trash emptied');
                }}
              />
            )}

            {route === 'settings' && (
              <SettingsView
                settings={state.settings}
                onUpdate={store.updateSettings}
                onOpenWelcome={() => setShowWelcome(true)}
                onResetVault={() => {
                  store.resetVault();
                  setShowWelcome(true);
                  showToast('All local data cleared');
                }}
              />
            )}

            {route === 'help' && <HelpView />}
            {route === 'about' && <AboutView />}
          </div>
        </AppShell>
      )}

      {/* Shared Overlays */}
      <ContextMenuSheet
        doc={menuDoc}
        onClose={() => setMenuDoc(null)}
        onOpenDoc={(id) => openDoc(id)}
        onToggleFavorite={(id) => {
          const target = state.docs.find((d) => d.id === id);
          store.toggleFavorite(id);
          showToast(
            target?.favorite
              ? 'Removed from Favorites'
              : 'Added to Favorites'
          );
        }}
        onStartRename={(d) => setRenameDocTarget(d)}
        onShare={handleShareDoc}
        onShowDetails={(d) => setDetailsDoc(d)}
        onMoveToTrash={(id) => {
          store.moveToTrash([id]);
          showToast('Moved to Trash');
        }}
        onStartMove={(d) => setMoveDocTarget(d)}
      />

      <RenameModal
        doc={renameDocTarget}
        onSave={(id, name) => {
          store.renameDoc(id, name);
          showToast(`Renamed to ${name}`);
        }}
        onClose={() => setRenameDocTarget(null)}
      />

      <MoveToFolderModal
        open={Boolean(moveDocTarget)}
        folders={state.folders}
        docLabel={moveDocTarget?.name || ''}
        onMove={(folderId) => {
          if (!moveDocTarget) return;

          store.moveDocsToFolder([moveDocTarget.id], folderId);

          showToast(
            folderId
              ? `Moved to ${
                  state.folders.find((f) => f.id === folderId)?.name ||
                  'folder'
                }`
              : 'Moved to root library'
          );
        }}
        onClose={() => setMoveDocTarget(null)}
      />

      <FileDetailsModal
        doc={detailsDoc}
        folders={state.folders}
        annotationCount={detailsAnnotationCount}
        onClose={() => setDetailsDoc(null)}
      />

      <GlobalSearchModal
        open={searchOpen}
        docs={state.docs}
        onSelectDoc={(id) => openDoc(id)}
        onClose={() => setSearchOpen(false)}
      />

      <ProfileModal
        open={profileOpen}
        userName={state.settings.userName || 'Reader'}
        userAvatarUrl={state.settings.userAvatarUrl}
        totalBytes={totalBytes}
        fileCount={state.docs.filter((d) => !d.trashed).length}
        onOpenSettings={() => navigate('settings')}
        onResetVault={() => {
          store.resetVault();
          setShowWelcome(true);
          showToast('All local data cleared');
        }}
        onClose={() => setProfileOpen(false)}
      />

      {/* Non-blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full bg-light-on-surface text-light-surface font-label text-label-md shadow-lg animate-sheet-in whitespace-nowrap max-w-[90vw] truncate"
        >
          {toast}
        </div>
      )}
    </>
  );
}