import { useMemo, useState } from 'react';
import type { BrowseFilter, DocFolder, DocItem, SortOption } from '../types';
import { DocListBadge, DocPreviewThumbnail, Icon } from '../components/DocBadges';
import { MoveToFolderModal, SortSheet, TextPromptModal } from '../components/Overlays';

const FILTER_TABS: { id: BrowseFilter; label: string }[] = [
  { id: 'all', label: 'All Files' },
  { id: 'documents', label: 'Documents' },
  { id: 'spreadsheets', label: 'Spreadsheets' },
  { id: 'presentations', label: 'Presentations' },
  { id: 'ebooks', label: 'Ebooks' },
  { id: 'images', label: 'Images' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
  { id: 'archives', label: 'Archives' },
];

function matchesFilter(doc: DocItem, filter: BrowseFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'documents':
      return doc.category === 'pdf' || doc.category === 'word' || doc.category === 'other';
    case 'spreadsheets':
      return doc.category === 'excel';
    case 'presentations':
      return doc.category === 'ppt';
    case 'ebooks':
      return doc.category === 'epub';
    case 'images':
      return doc.category === 'images';
    case 'audio':
      return doc.category === 'audio';
    case 'video':
      return doc.category === 'video';
    case 'archives':
      return doc.category === 'archives';
  }
}

export function BrowseView({
  docs,
  folders,
  filter,
  compactLists = false,
  onChangeFilter,
  onOpenDoc,
  onOpenMenu,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onMoveDocsToFolder,
  onMoveToTrash,
  onShareMultiple,
}: {
  docs: DocItem[];
  folders: DocFolder[];
  filter: BrowseFilter;
  compactLists?: boolean;
  onChangeFilter: (f: BrowseFilter) => void;
  onOpenDoc: (docId: string) => void;
  onOpenMenu: (doc: DocItem) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onMoveDocsToFolder: (docIds: string[], folderId: string | null) => void;
  onMoveToTrash: (docIds: string[]) => void;
  onShareMultiple: (docIds: string[]) => void;
}) {
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [isGrid, setIsGrid] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('Name');
  const [sortOpen, setSortOpen] = useState(false);
  const [multiMode, setMultiMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [renameFolderTarget, setRenameFolderTarget] = useState<DocFolder | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);

  const activeDocs = useMemo(
    () => docs.filter((d) => !d.trashed),
    [docs]
  );

  const filteredDocs = useMemo(() => {
    const base = activeDocs.filter((d) => {
      if (activeFolderId && d.folderId !== activeFolderId) return false;
      return matchesFilter(d, filter);
    });

    const sorted = [...base];
    switch (sortBy) {
      case 'Name':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'Date modified':
        sorted.sort((a, b) => b.modifiedAt - a.modifiedAt);
        break;
      case 'Date created':
        sorted.sort((a, b) => b.createdAt - a.createdAt);
        break;
      case 'File size':
        sorted.sort((a, b) => b.sizeBytes - a.sizeBytes);
        break;
      case 'File type':
        sorted.sort((a, b) => a.ext.localeCompare(b.ext));
        break;
    }
    return sorted;
  }, [activeDocs, activeFolderId, filter, sortBy]);

  const currentFolder = activeFolderId
    ? folders.find((f) => f.id === activeFolderId) || null
    : null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitMultiMode = () => {
    setMultiMode(false);
    setSelectedIds(new Set());
  };

  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg pb-8">
      {/* Header + Controls */}
      <section className="px-page-margin lg:px-8 flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-0.5 min-w-0">
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
              Browse
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {filteredDocs.length} files · {folders.length} folders
            </p>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => {
                if (multiMode) exitMultiMode();
                else setMultiMode(true);
              }}
              aria-label="Toggle multi-select mode"
              aria-pressed={multiMode}
              className={`inline-flex items-center justify-center w-11 h-11 rounded-full transition-colors ${
                multiMode
                  ? 'bg-light-primary-container text-light-primary'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container'
              }`}
            >
              <Icon name="checklist" size={20} />
            </button>
            <button
              type="button"
              onClick={() => setSortOpen(true)}
              aria-label="Sort files"
              className="inline-flex items-center gap-1.5 h-10 px-gutter-md rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors whitespace-nowrap"
            >
              <Icon name="sort" size={18} className="text-light-on-surface-variant" />
              <span className="font-label text-label-md">{sortBy}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsGrid((g) => !g)}
              aria-label={isGrid ? 'Switch to list view' : 'Switch to grid view'}
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors"
            >
              <Icon name={isGrid ? 'view_list' : 'grid_view'} size={20} />
            </button>
          </div>
        </div>

        {/* Folder Breadcrumb */}
        <nav aria-label="Folder path" className="flex items-center gap-gutter-xs overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => setActiveFolderId(null)}
            className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface shrink-0"
          >
            On Device
          </button>
          <Icon name="chevron_right" size={16} className="text-light-outline shrink-0" />
          <button
            type="button"
            onClick={() => {
              setActiveFolderId(null);
              onChangeFilter('all');
            }}
            className={`font-label text-label-md shrink-0 ${
              !currentFolder ? 'text-light-primary' : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            Documents
          </button>
          <Icon name="chevron_right" size={16} className="text-light-outline shrink-0" />
          <span className="font-label text-label-md text-light-primary shrink-0">
            {currentFolder ? currentFolder.name : FILTER_TABS.find((t) => t.id === filter)?.label || 'All Files'}
          </span>
        </nav>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter by file type"
          className="flex items-center gap-gutter-sm overflow-x-auto no-scrollbar -mx-page-margin px-page-margin lg:mx-0 lg:px-0 lg:flex-wrap pb-0.5"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeFilter(tab.id)}
                className={`shrink-0 px-gutter-md py-1.5 rounded-full font-label text-label-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Multi-select Action Bar */}
      {multiMode && (
        <div className="mx-page-margin lg:mx-8 px-gutter-md py-gutter-sm rounded-lg bg-light-primary-container border border-light-outline-variant flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="font-label text-label-md text-light-on-primary-container tabular-nums">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={() => {
                if (selectedIds.size === filteredDocs.length) setSelectedIds(new Set());
                else setSelectedIds(new Set(filteredDocs.map((d) => d.id)));
              }}
              className="font-label text-label-md text-light-primary hover:underline"
            >
              {selectedIds.size === filteredDocs.length && filteredDocs.length > 0 ? 'Clear' : 'Select all'}
            </button>
          </div>
          <div className="flex items-center gap-gutter-xs">
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => setMoveOpen(true)}
              aria-label="Move selected"
              className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-primary-container hover:bg-light-surface/60 disabled:opacity-40"
            >
              <Icon name="drive_file_move" size={20} />
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => {
                onShareMultiple(Array.from(selectedIds));
                exitMultiMode();
              }}
              aria-label="Share selected"
              className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-primary-container hover:bg-light-surface/60 disabled:opacity-40"
            >
              <Icon name="share" size={20} />
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => {
                onMoveToTrash(Array.from(selectedIds));
                exitMultiMode();
              }}
              aria-label="Delete selected"
              className="w-10 h-10 rounded-full flex items-center justify-center text-light-error hover:bg-light-error-container disabled:opacity-40"
            >
              <Icon name="delete" size={20} />
            </button>
          </div>
        </div>
      )}

      {/* Folders Section */}
      {!activeFolderId && (
        <section className="px-page-margin lg:px-8 flex flex-col gap-gutter-sm" aria-labelledby="section-folders">
          <div className="flex items-center justify-between">
            <h2 id="section-folders" className="font-title text-title-sm text-light-on-surface-variant">
              Folders
            </h2>
            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              className="font-label text-label-md text-light-primary hover:underline"
            >
              New Folder
            </button>
          </div>

          {folders.length === 0 ? (
            <div className="bg-light-surface rounded-md border border-dashed border-light-outline-variant px-gutter-md py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-light-on-surface-variant font-body text-body-sm">
                <Icon name="folder_open" size={18} />
                <span>No folders yet — organize imported files into custom folders.</span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
              {folders.map((folder) => {
                const count = activeDocs.filter((d) => d.folderId === folder.id).length;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => setActiveFolderId(folder.id)}
                    className="h-full text-left bg-light-surface rounded-md border border-light-outline-variant p-gutter-md flex items-center gap-gutter-md hover:bg-light-surface-container-low hover:border-light-primary/30 transition-colors"
                  >
                    <span className="w-9 h-9 rounded-DEFAULT bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
                      <Icon name="folder" size={20} filled />
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-title-sm text-light-on-surface truncate">
                        {folder.name}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {count} {count === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Files Section */}
      <section className="px-page-margin lg:px-8 flex flex-col gap-gutter-sm" aria-labelledby="section-files">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 id="section-files" className="font-title text-title-sm text-light-on-surface-variant">
            {currentFolder ? `Files in ${currentFolder.name}` : 'Files'}
          </h2>
          {currentFolder && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRenameFolderTarget(currentFolder)}
                className="font-label text-label-sm px-2.5 py-1 rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low"
              >
                Rename
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteFolder(currentFolder.id);
                  setActiveFolderId(null);
                }}
                className="font-label text-label-sm px-2.5 py-1 rounded-full bg-light-error-container text-light-error hover:opacity-90"
              >
                Delete folder
              </button>
              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                className="font-label text-label-md text-light-primary hover:underline ml-1"
              >
                All folders
              </button>
            </div>
          )}
        </div>

        {filteredDocs.length === 0 ? (
          <div className="bg-light-surface rounded-lg border border-light-outline-variant py-12 px-6 text-center flex flex-col items-center gap-2">
            <Icon name="folder_off" size={32} className="text-light-outline" />
            <p className="font-title text-title-md text-light-on-surface">No files in this view</p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Switch filters or import a document from your device.
            </p>
          </div>
        ) : !isGrid ? (
          <ul className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
            {filteredDocs.map((doc) => {
              const checked = selectedIds.has(doc.id);
              return (
                <li
                  key={doc.id}
                  className={`flex items-center transition-colors ${
                    checked ? 'bg-light-primary-container/40' : 'hover:bg-light-surface-container-low/60'
                  }`}
                >
                  {multiMode && (
                    <label className="pl-gutter-md flex items-center cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(doc.id)}
                        aria-label={`Select ${doc.name}`}
                        className="w-5 h-5 rounded border-light-outline text-light-primary focus:ring-light-primary shrink-0"
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => (multiMode ? toggleSelect(doc.id) : onOpenDoc(doc.id))}
                    className={`flex-1 min-w-0 px-gutter-md flex items-center gap-gutter-md text-left ${
                      compactLists ? 'py-2' : 'py-gutter-md'
                    }`}
                  >
                    <DocListBadge doc={doc} />
                    <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                      <span className="font-title text-title-sm text-light-on-surface truncate">
                        {doc.name}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
                        {doc.ext} · {doc.sizeLabel} · {doc.dateLabel}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMenu(doc)}
                    aria-label={`Options for ${doc.name}`}
                    className="w-11 h-11 mr-1 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container shrink-0"
                  >
                    <Icon name="more_vert" size={20} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
            {filteredDocs.map((doc) => {
              const checked = selectedIds.has(doc.id);
              return (
                <article
                  key={doc.id}
                  className={`h-full bg-light-surface rounded-lg border p-gutter-md flex flex-col gap-gutter-sm transition-all ${
                    checked
                      ? 'border-light-primary ring-1 ring-light-primary bg-light-primary-container/20'
                      : 'border-light-outline-variant hover:border-light-primary/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => (multiMode ? toggleSelect(doc.id) : onOpenDoc(doc.id))}
                    className="w-full text-left flex flex-col gap-gutter-sm flex-1"
                  >
                    <DocPreviewThumbnail doc={doc} />
                    <div className="min-w-0 w-full">
                      <h3 className="font-title text-title-sm text-light-on-surface truncate">
                        {doc.name}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {doc.sizeLabel} · {doc.dateLabel}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center justify-between pt-1 border-t border-light-outline-variant/60">
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      {doc.ext}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenMenu(doc)}
                      aria-label={`Options for ${doc.name}`}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
                    >
                      <Icon name="more_vert" size={18} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <SortSheet
        open={sortOpen}
        current={sortBy}
        onSelect={setSortBy}
        onClose={() => setSortOpen(false)}
      />

      <TextPromptModal
        open={newFolderOpen}
        title="New Folder"
        placeholder="Folder name (e.g., Projects)"
        submitLabel="Create"
        onSubmit={onCreateFolder}
        onClose={() => setNewFolderOpen(false)}
      />

      <TextPromptModal
        open={Boolean(renameFolderTarget)}
        title="Rename Folder"
        placeholder="New folder name"
        submitLabel="Save"
        onSubmit={(name) => {
          if (renameFolderTarget) onRenameFolder(renameFolderTarget.id, name);
        }}
        onClose={() => setRenameFolderTarget(null)}
      />

      <MoveToFolderModal
        open={moveOpen}
        folders={folders}
        docLabel={`${selectedIds.size} selected ${selectedIds.size === 1 ? 'file' : 'files'}`}
        onMove={(folderId) => {
          onMoveDocsToFolder(Array.from(selectedIds), folderId);
          exitMultiMode();
        }}
        onClose={() => setMoveOpen(false)}
      />
    </div>
  );
}
