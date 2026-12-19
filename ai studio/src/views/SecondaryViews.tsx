import { useRef, useState } from 'react';
import type {
  BookmarkItem,
  DocCollection,
  DocItem,
  ReaderSettings,
} from '../types';
import { formatBytes } from '../data/seedData';
import { getFileBlob } from '../storage/fileBlobs';
import { getDocPlainText, triggerDownload } from '../utils/documentEngine';
import { AvatarImg, DocListBadge, Icon } from '../components/DocBadges';
import { CircularPhotoCropper } from '../components/CircularPhotoCropper';

export function BookmarksView({
  bookmarks,
  docs,
  onOpenDocAtPage,
  onRemoveBookmark,
}: {
  bookmarks: BookmarkItem[];
  docs: DocItem[];
  onOpenDocAtPage: (docId: string, page: number) => void;
  onRemoveBookmark: (docId: string, page: number, label: string) => void;
}) {
  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg px-page-margin lg:px-8 pb-8">
      <section className="flex flex-col gap-0.5">
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
          Bookmarks
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
          {bookmarks.length} saved pages across your library
        </p>
      </section>

      {bookmarks.length === 0 ? (
        <div className="bg-light-surface rounded-lg border border-light-outline-variant py-14 px-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-light-primary-container text-light-primary flex items-center justify-center">
            <Icon name="bookmark" size={24} />
          </div>
          <h2 className="font-title text-title-md text-light-on-surface">No bookmarks yet</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
            Tap the bookmark icon while reading any document to jump straight back to key pages.
          </p>
        </div>
      ) : (
        <ul className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
          {bookmarks.map((bm) => {
            const doc = docs.find((d) => d.id === bm.docId && !d.trashed);
            if (!doc) return null;
            return (
              <li key={bm.id} className="flex items-center hover:bg-light-surface-container-low/60 transition-colors">
                <button
                  type="button"
                  onClick={() => onOpenDocAtPage(doc.id, bm.page)}
                  className="flex-1 min-w-0 px-gutter-md py-gutter-md flex items-center gap-gutter-md text-left"
                >
                  <DocListBadge doc={doc} />
                  <div className="min-w-0 flex-1">
                    <div className="font-title text-title-sm text-light-on-surface truncate">
                      {bm.label}
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
                      {doc.name} · Page {bm.page}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveBookmark(bm.docId, bm.page, bm.label)}
                  aria-label="Remove bookmark"
                  className="w-11 h-11 mr-1 rounded-full flex items-center justify-center text-light-primary hover:bg-light-primary-container shrink-0"
                >
                  <Icon name="bookmark" size={20} filled />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function CollectionsView({
  collections,
  docs,
  onOpenDoc,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
  onToggleDocInCollection,
}: {
  collections: DocCollection[];
  docs: DocItem[];
  onOpenDoc: (docId: string) => void;
  onCreateCollection: (name: string, description: string, docIds: string[]) => void;
  onUpdateCollection: (colId: string, patch: { name?: string; description?: string }) => void;
  onDeleteCollection: (colId: string) => void;
  onToggleDocInCollection: (colId: string, docId: string) => void;
}) {
  const activeDocs = docs.filter((d) => !d.trashed);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDocIds, setNewDocIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(collections[0]?.id ?? null);
  const [editingCol, setEditingCol] = useState<DocCollection | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [managingColId, setManagingColId] = useState<string | null>(null);

  const managingCol = managingColId
    ? collections.find((c) => c.id === managingColId) || null
    : null;

  const openCreate = () => {
    setNewName('');
    setNewDesc('');
    setNewDocIds([]);
    setCreating(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateCollection(newName.trim(), newDesc.trim() || 'Custom offline document set.', newDocIds);
    setCreating(false);
  };

  const openEdit = (col: DocCollection) => {
    setEditingCol(col);
    setEditName(col.name);
    setEditDesc(col.description);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCol || !editName.trim()) return;
    onUpdateCollection(editingCol.id, { name: editName.trim(), description: editDesc.trim() });
    setEditingCol(null);
  };

  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg px-page-margin lg:px-8 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
            Collections
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {collections.length} curated offline {collections.length === 1 ? 'set' : 'sets'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-95 whitespace-nowrap"
        >
          New Set
        </button>
      </div>

      {collections.length === 0 ? (
        <div className="bg-light-surface rounded-lg border border-light-outline-variant py-14 px-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-light-primary-container text-light-primary flex items-center justify-center">
            <Icon name="collections_bookmark" size={24} />
          </div>
          <h2 className="font-title text-title-md text-light-on-surface">No collections yet</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
            Group related PDFs, slides, spreadsheets, and notes into custom sets for quick access.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-1 px-5 py-2 rounded-full bg-light-primary-container text-light-primary font-label text-label-md hover:opacity-90"
          >
            Create your first set
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
          {collections.map((col) => {
            const items = col.docIds
              .map((id) => docs.find((d) => d.id === id && !d.trashed))
              .filter((d): d is DocItem => Boolean(d));
            const expanded = expandedId === col.id;
            return (
              <div
                key={col.id}
                className="bg-light-surface rounded-lg border border-light-outline-variant overflow-hidden flex flex-col"
              >
                <div className="p-gutter-md flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : col.id)}
                    className="flex-1 min-w-0 flex items-start gap-3 text-left"
                  >
                    <span className="w-10 h-10 rounded-DEFAULT bg-light-primary-container text-light-primary flex items-center justify-center shrink-0">
                      <Icon name="collections_bookmark" size={20} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-title text-title-md text-light-on-surface truncate">
                        {col.name}
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {col.description}
                      </p>
                      <p className="font-mono text-mono-sm text-light-primary mt-1 tabular-nums">
                        {items.length} {items.length === 1 ? 'document' : 'documents'}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : col.id)}
                    aria-label={expanded ? 'Collapse collection' : 'Expand collection'}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-light-outline hover:bg-light-surface-container shrink-0"
                  >
                    <Icon name={expanded ? 'expand_less' : 'expand_more'} size={20} />
                  </button>
                </div>

                {/* Collection Action Row */}
                <div className="px-gutter-md pb-gutter-sm flex items-center gap-1.5 border-b border-light-outline-variant/60">
                  <button
                    type="button"
                    onClick={() => setManagingColId(col.id)}
                    className="px-3 py-1 rounded-full bg-light-surface-container-low hover:bg-light-primary-container hover:text-light-primary font-label text-label-sm text-light-on-surface-variant transition-colors"
                  >
                    Manage files
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(col)}
                    className="px-3 py-1 rounded-full bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm text-light-on-surface-variant transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCollection(col.id)}
                    aria-label={`Delete ${col.name}`}
                    className="ml-auto px-3 py-1 rounded-full hover:bg-light-error-container font-label text-label-sm text-light-error transition-colors"
                  >
                    Delete
                  </button>
                </div>

                {expanded && (
                  items.length > 0 ? (
                    <ul className="divide-y divide-light-outline-variant">
                      {items.map((doc) => (
                        <li key={doc.id} className="flex items-center hover:bg-light-surface-container-low/60">
                          <button
                            type="button"
                            onClick={() => onOpenDoc(doc.id)}
                            className="flex-1 min-w-0 px-gutter-md py-2.5 flex items-center gap-3 text-left"
                          >
                            <DocListBadge doc={doc} />
                            <div className="min-w-0 flex-1">
                              <div className="font-title text-title-sm text-light-on-surface truncate">
                                {doc.name}
                              </div>
                              <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                                {doc.ext} · {doc.sizeLabel}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleDocInCollection(col.id, doc.id)}
                            aria-label={`Remove ${doc.name} from ${col.name}`}
                            className="w-9 h-9 mr-2 rounded-full flex items-center justify-center text-light-outline hover:text-light-error hover:bg-light-error-container shrink-0"
                          >
                            <Icon name="close" size={16} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="px-gutter-md py-5 text-center font-body text-body-sm text-light-on-surface-variant">
                      No files in this set yet — tap Manage files to add some.
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Collection Modal */}
      {creating && (
        <div
          className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
          onClick={() => setCreating(false)}
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-3 animate-sheet-in max-h-[85vh]"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-light-on-surface">New Collection</h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Collection name (e.g., Client Proposals)"
              autoFocus
              className="h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
            />
            {activeDocs.length > 0 && (
              <div className="flex flex-col gap-1.5 min-h-0">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Add files ({newDocIds.length} selected)
                </span>
                <ul className="border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant max-h-48 overflow-y-auto">
                  {activeDocs.map((doc) => {
                    const checked = newDocIds.includes(doc.id);
                    return (
                      <li key={doc.id}>
                        <label className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-light-surface-container-low">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setNewDocIds((prev) =>
                                checked ? prev.filter((id) => id !== doc.id) : [...prev, doc.id]
                              )
                            }
                            className="w-4 h-4 rounded border-light-outline text-light-primary"
                          />
                          <DocListBadge doc={doc} />
                          <span className="font-title text-title-sm text-light-on-surface truncate flex-1">
                            {doc.name}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="px-4 py-2 rounded-full border border-light-outline-variant font-label text-label-md text-light-on-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md disabled:opacity-40"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Collection Modal */}
      {editingCol && (
        <div
          className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
          onClick={() => setEditingCol(null)}
        >
          <form
            onSubmit={handleEditSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-3 animate-sheet-in"
          >
            <h2 className="font-title text-title-md text-light-on-surface">Edit Collection</h2>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Collection name"
              autoFocus
              className="h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
            />
            <input
              type="text"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              placeholder="Short description"
              className="h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCol(null)}
                className="px-4 py-2 rounded-full border border-light-outline-variant font-label text-label-md text-light-on-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!editName.trim()}
                className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Collection Files Modal */}
      {managingCol && (
        <div
          className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
          onClick={() => setManagingColId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-3 animate-sheet-in max-h-[82vh]"
          >
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="font-title text-title-md text-light-on-surface truncate">
                  Manage {managingCol.name}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {managingCol.docIds.length} selected
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagingColId(null)}
                aria-label="Done"
                className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm"
              >
                Done
              </button>
            </div>
            {activeDocs.length === 0 ? (
              <p className="py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                Import some files first to add them to this collection.
              </p>
            ) : (
              <ul className="border border-light-outline-variant rounded-lg divide-y divide-light-outline-variant overflow-y-auto">
                {activeDocs.map((doc) => {
                  const included = managingCol.docIds.includes(doc.id);
                  return (
                    <li key={doc.id}>
                      <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-light-surface-container-low">
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={() => onToggleDocInCollection(managingCol.id, doc.id)}
                          className="w-4 h-4 rounded border-light-outline text-light-primary"
                        />
                        <DocListBadge doc={doc} />
                        <div className="min-w-0 flex-1">
                          <div className="font-title text-title-sm text-light-on-surface truncate">
                            {doc.name}
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {doc.ext} · {doc.sizeLabel}
                          </div>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function DownloadsView({
  docs,
  onOpenDoc,
  onOpenMenu,
  onToast,
}: {
  docs: DocItem[];
  onOpenDoc: (docId: string) => void;
  onOpenMenu: (doc: DocItem) => void;
  onToast: (msg: string) => void;
}) {
  const downloaded = docs.filter((d) => !d.trashed && d.downloaded);
  const totalBytes = downloaded.reduce((sum, d) => sum + d.sizeBytes, 0);

  const handleSave = async (doc: DocItem) => {
    try {
      const bytes = doc.hasBlob ? await getFileBlob(doc.id) : null;
      if (bytes) {
        triggerDownload(bytes, doc.name, doc.mimeType || 'application/octet-stream');
      } else {
        triggerDownload(getDocPlainText(doc), `${doc.name}.txt`, 'text/plain;charset=utf-8');
      }
      onToast(`Saved ${doc.name} to Downloads`);
    } catch {
      onToast('Could not download file');
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg px-page-margin lg:px-8 pb-8">
      <div>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
          Downloads
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
          {downloaded.length} {downloaded.length === 1 ? 'file' : 'files'} stored offline · {formatBytes(totalBytes)} total
        </p>
      </div>

      {downloaded.length === 0 ? (
        <div className="bg-light-surface rounded-lg border border-light-outline-variant py-14 px-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-light-primary-container text-light-primary flex items-center justify-center">
            <Icon name="download" size={24} />
          </div>
          <h2 className="font-title text-title-md text-light-on-surface">No local files yet</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
            Imported files and PDFs you create with DOCURA tools are stored locally here and ready to save back to your Downloads folder.
          </p>
        </div>
      ) : (
        <ul className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
          {downloaded.map((doc) => (
            <li key={doc.id} className="flex items-center hover:bg-light-surface-container-low/60 transition-colors">
              <button
                type="button"
                onClick={() => onOpenDoc(doc.id)}
                className="flex-1 min-w-0 px-gutter-md py-gutter-md flex items-center gap-gutter-md text-left"
              >
                <DocListBadge doc={doc} />
                <div className="min-w-0 flex-1">
                  <div className="font-title text-title-sm text-light-on-surface truncate">
                    {doc.name}
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {doc.ext} · {doc.sizeLabel} · Stored on device
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleSave(doc)}
                aria-label={`Download ${doc.name}`}
                title="Save to Downloads"
                className="w-10 h-10 rounded-full flex items-center justify-center text-light-primary hover:bg-light-primary-container shrink-0"
              >
                <Icon name="download" size={20} />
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
          ))}
        </ul>
      )}
    </div>
  );
}

export function TrashView({
  docs,
  onRestore,
  onDeletePermanent,
  onEmptyTrash,
}: {
  docs: DocItem[];
  onRestore: (docId: string) => void;
  onDeletePermanent: (docId: string) => void;
  onEmptyTrash: () => void;
}) {
  const trashed = docs.filter((d) => d.trashed);

  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg px-page-margin lg:px-8 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
            Trash
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            {trashed.length} {trashed.length === 1 ? 'item' : 'items'} pending permanent removal
          </p>
        </div>
        <button
          type="button"
          disabled={trashed.length === 0}
          onClick={onEmptyTrash}
          className="px-4 py-1.5 rounded-full bg-light-error-container text-light-error font-label text-label-md hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
        >
          Empty trash
        </button>
      </div>

      {trashed.length === 0 ? (
        <div className="bg-light-surface rounded-lg border border-light-outline-variant py-14 px-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-light-surface-container text-light-on-surface-variant flex items-center justify-center">
            <Icon name="delete_outline" size={24} />
          </div>
          <h2 className="font-title text-title-md text-light-on-surface">Trash is empty</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
            Deleted files stay here so you can restore them anytime before emptying trash.
          </p>
        </div>
      ) : (
        <ul className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
          {trashed.map((doc) => (
            <li key={doc.id} className="px-gutter-md py-gutter-md flex items-center gap-gutter-md">
              <DocListBadge doc={doc} />
              <div className="min-w-0 flex-1">
                <div className="font-title text-title-sm text-light-on-surface truncate">
                  {doc.name}
                </div>
                <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {doc.ext} · {doc.sizeLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRestore(doc.id)}
                className="px-3 py-1.5 rounded-full bg-light-primary-container text-light-primary font-label text-label-sm hover:opacity-90 whitespace-nowrap"
              >
                Restore
              </button>
              <button
                type="button"
                onClick={() => onDeletePermanent(doc.id)}
                aria-label={`Delete ${doc.name} permanently`}
                className="w-10 h-10 rounded-full flex items-center justify-center text-light-error hover:bg-light-error-container shrink-0"
              >
                <Icon name="delete_forever" size={20} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function SettingsView({
  settings,
  onUpdate,
  onOpenWelcome,
  onResetVault,
}: {
  settings: ReaderSettings;
  onUpdate: (patch: Partial<ReaderSettings>) => void;
  onOpenWelcome: () => void;
  onResetVault: () => void;
}) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);

  const closeCropper = () => {
    setCropSource((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) {
      e.target.value = '';
      return;
    }
    setCropSource((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    e.target.value = '';
  };

  const toggles: { key: keyof ReaderSettings; title: string; desc: string }[] = [
    {
      key: 'palmRejection',
      title: 'Palm rejection & stylus priority',
      desc: 'Filter accidental wrist touches while annotating pages.',
    },
    {
      key: 'autoSaveAnnotations',
      title: 'Auto-save vector overlays',
      desc: 'Persist ink strokes and geometric shapes immediately on device.',
    },
    {
      key: 'showPageNumbers',
      title: 'Show floating page counters',
      desc: 'Keep page progress visible while scrolling long documents.',
    },
    {
      key: 'compactLists',
      title: 'Compact list density',
      desc: 'Display tighter row spacing across Browse and Recent views.',
    },
  ];

  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg px-page-margin lg:px-8 pb-8 max-w-2xl">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoSelect}
      />

      <div>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
          Settings
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Profile and preferences are stored strictly on your device
        </p>
      </div>

      {/* Profile Identity Card */}
      <section className="bg-light-surface rounded-lg border border-light-outline-variant p-gutter-md flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            aria-label="Change profile photo"
            className="relative group rounded-full shrink-0"
          >
            <AvatarImg
              name={settings.userName || 'Reader'}
              src={settings.userAvatarUrl}
              sizeClass="w-16 h-16"
              textClass="text-lg"
            />
            <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-light-primary text-light-on-primary border-2 border-light-surface flex items-center justify-center shadow">
              <Icon name="photo_camera" size={13} />
            </span>
          </button>

          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <div className="font-title text-title-sm text-light-on-surface truncate">
              {settings.userName || 'Set your name'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="px-3 py-1 rounded-full bg-light-primary-container text-light-primary font-label text-label-sm hover:opacity-90"
              >
                {settings.userAvatarUrl ? 'Change photo' : 'Upload photo'}
              </button>
              {settings.userAvatarUrl && (
                <button
                  type="button"
                  onClick={() => onUpdate({ userAvatarUrl: undefined })}
                  className="px-3 py-1 rounded-full border border-light-outline-variant text-light-on-surface-variant hover:text-light-error font-label text-label-sm"
                >
                  Remove photo
                </button>
              )}
            </div>
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="font-title text-title-sm text-light-on-surface">Display name</span>
          <input
            type="text"
            value={settings.userName}
            onChange={(e) => onUpdate({ userName: e.target.value })}
            placeholder="Enter your name"
            className="h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
          />
        </label>

        <div className="flex items-center justify-between pt-1 border-t border-light-outline-variant">
          <span className="font-body text-body-sm text-light-on-surface-variant">
            Want to set up your profile again?
          </span>
          <button
            type="button"
            onClick={onOpenWelcome}
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Open welcome screen
          </button>
        </div>
      </section>

      <section className="bg-light-surface rounded-lg border border-light-outline-variant p-gutter-md flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="font-title text-title-sm text-light-on-surface tabular-nums">
            Default reader zoom ({settings.defaultZoom}%)
          </span>
          <input
            type="range"
            min={60}
            max={160}
            step={10}
            value={settings.defaultZoom}
            onChange={(e) => onUpdate({ defaultZoom: Number(e.target.value) })}
            className="accent-light-primary"
          />
        </label>
      </section>

      <section className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant">
        {toggles.map((t) => {
          const checked = Boolean(settings[t.key]);
          return (
            <div key={t.key} className="p-gutter-md flex items-center justify-between gap-4">
              <div>
                <div className="font-title text-title-sm text-light-on-surface">{t.title}</div>
                <div className="font-body text-body-sm text-light-on-surface-variant">{t.desc}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => onUpdate({ [t.key]: !checked })}
                className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
                  checked ? 'bg-light-primary' : 'bg-light-surface-container-high'
                }`}
              >
                <span
                  className={`block w-6 h-6 rounded-full bg-light-surface shadow transition-transform ${
                    checked ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </section>

      <section className="bg-light-surface rounded-lg border border-light-outline-variant p-gutter-md flex items-center justify-between gap-4">
        <div>
          <div className="font-title text-title-sm text-light-on-surface">Clear all local data</div>
          <div className="font-body text-body-sm text-light-on-surface-variant">
            Permanently remove all imported files, folders, bookmarks, annotations, and profile settings.
          </div>
        </div>
        <button
          type="button"
          onClick={onResetVault}
          className="px-4 py-2 rounded-full bg-light-error-container text-light-error font-label text-label-md hover:opacity-90 whitespace-nowrap"
        >
          Clear All
        </button>
      </section>

      {cropSource && (
        <CircularPhotoCropper
          imageSrc={cropSource}
          onCancel={closeCropper}
          onApply={(cropped) => {
            onUpdate({ userAvatarUrl: cropped });
            closeCropper();
          }}
        />
      )}
    </div>
  );
}

export function HelpView() {
  const items = [
    {
      q: 'Where are my imported documents stored?',
      a: 'DOCURA runs completely locally on your device. Imported files are saved inside your browser IndexedDB storage and never uploaded to any external server.',
    },
    {
      q: 'How do I zoom in and out while reading?',
      a: 'Use two fingers to pinch-zoom on touch screens, Ctrl/Cmd + scroll or trackpad pinch on desktop, or double-tap to toggle zoom. Drag to pan when zoomed in.',
    },
    {
      q: 'How do I edit and save changes to Downloads?',
      a: 'Open any document and tap Edit to draw ink strokes, shapes, highlights, notes, or edit plain text inline. Spreadsheets support double-clicking any cell to edit. Tap Export to save the updated file straight to your Downloads folder.',
    },
    {
      q: 'Which formats have dedicated readers?',
      a: 'PDF, Word (DOCX), Excel (XLSX/XLS/CSV), PowerPoint (PPTX), EPUB, Images, Audio, Video, ZIP archives, Markdown, JSON, HTML, and source code/text files.',
    },
  ];

  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg px-page-margin lg:px-8 pb-8 max-w-2xl">
      <div>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
          Help & Support
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Quick answers for reading, editing, annotating, and managing local files
        </p>
      </div>
      <div className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant">
        {items.map((item) => (
          <div key={item.q} className="p-gutter-md flex flex-col gap-1">
            <h2 className="font-title text-title-sm text-light-on-surface">{item.q}</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
              {item.a}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AboutView() {
  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg px-page-margin lg:px-8 pb-8 max-w-2xl">
      <div className="bg-light-surface rounded-lg border border-light-outline-variant p-gutter-xl flex flex-col gap-4">
        <h1 className="font-headline text-headline-lg text-light-on-surface">About DOCURA</h1>
        <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
          DOCURA is a private, offline-first document workspace with dedicated native readers for every major format, smooth pinch-to-zoom, vector annotation and editing tools, real local file processing, and direct export to Downloads.
        </p>
        <div className="grid grid-cols-2 gap-4 pt-3 border-t border-light-outline-variant text-body-sm">
          <div>
            <div className="text-light-on-surface-variant">Storage model</div>
            <div className="font-title text-title-sm text-light-on-surface">On-device IndexedDB</div>
          </div>
          <div>
            <div className="text-light-on-surface-variant">Export engine</div>
            <div className="font-title text-title-sm text-light-on-surface">PDF, XLSX, PNG, ZIP, TXT</div>
          </div>
          <div>
            <div className="text-light-on-surface-variant">Supported formats</div>
            <div className="font-title text-title-sm text-light-on-surface">PDF, DOCX, XLSX, PPTX, EPUB, Media</div>
          </div>
          <div>
            <div className="text-light-on-surface-variant">Privacy</div>
            <div className="font-title text-title-sm text-light-on-surface">100% local & offline</div>
          </div>
        </div>
      </div>
    </div>
  );
}
