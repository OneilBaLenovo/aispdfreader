import { useEffect, useState } from 'react';
import type { DocFolder, DocItem, SortOption } from '../types';
import { AvatarImg, DocListBadge, Icon } from './DocBadges';
import { CATEGORY_META, formatBytes } from '../data/seedData';

function useEscapeClose(onClose: () => void, open: boolean) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, open]);
}

export function ContextMenuSheet({
  doc,
  onClose,
  onOpenDoc,
  onToggleFavorite,
  onStartRename,
  onShare,
  onShowDetails,
  onMoveToTrash,
  onStartMove,
}: {
  doc: DocItem | null;
  onClose: () => void;
  onOpenDoc: (docId: string) => void;
  onToggleFavorite: (docId: string) => void;
  onStartRename: (doc: DocItem) => void;
  onShare: (doc: DocItem) => void;
  onShowDetails: (doc: DocItem) => void;
  onMoveToTrash: (docId: string) => void;
  onStartMove: (doc: DocItem) => void;
}) {
  useEscapeClose(onClose, Boolean(doc));
  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Options for ${doc.name}`}
        className="w-full max-w-[430px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-[0_-4px_24px_rgba(23,25,31,0.12)] animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-light-surface-container-high mx-auto lg:hidden" />
        <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <DocListBadge doc={doc} />
            <div className="min-w-0">
              <div className="font-title text-title-md text-light-on-surface truncate">{doc.name}</div>
              <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {doc.ext} · {doc.sizeLabel} · {doc.dateLabel}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container shrink-0"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <ul role="menu" className="flex flex-col gap-gutter-xs">
          <li role="none">
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                onOpenDoc(doc.id);
                onClose();
              }}
              className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
            >
              <Icon name="open_in_new" size={20} className="text-light-on-surface-variant" />
              <span className="font-body text-body-md">Open in Reader</span>
            </button>
          </li>
          <li role="none">
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                onToggleFavorite(doc.id);
                onClose();
              }}
              className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
            >
              <Icon
                name="star"
                size={20}
                filled={doc.favorite}
                className={doc.favorite ? 'text-light-primary' : 'text-light-on-surface-variant'}
              />
              <span className="font-body text-body-md">
                {doc.favorite ? 'Remove from Favorites' : 'Add to Favorites'}
              </span>
            </button>
          </li>
          <li role="none">
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                onStartRename(doc);
                onClose();
              }}
              className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
            >
              <Icon name="drive_file_rename_outline" size={20} className="text-light-on-surface-variant" />
              <span className="font-body text-body-md">Rename</span>
            </button>
          </li>
          <li role="none">
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                onStartMove(doc);
                onClose();
              }}
              className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
            >
              <Icon name="drive_file_move" size={20} className="text-light-on-surface-variant" />
              <span className="font-body text-body-md">Move to Folder</span>
            </button>
          </li>
          <li role="none">
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                onShare(doc);
                onClose();
              }}
              className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
            >
              <Icon name="share" size={20} className="text-light-on-surface-variant" />
              <span className="font-body text-body-md">Share</span>
            </button>
          </li>
          <li role="none">
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                onShowDetails(doc);
                onClose();
              }}
              className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-on-surface hover:bg-light-surface-container-low text-left min-h-[44px]"
            >
              <Icon name="info" size={20} className="text-light-on-surface-variant" />
              <span className="font-body text-body-md">File Details</span>
            </button>
          </li>
          <li role="none">
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                onMoveToTrash(doc.id);
                onClose();
              }}
              className="w-full flex items-center gap-gutter-md px-gutter-md py-2.5 rounded-md text-light-error hover:bg-light-error-container text-left min-h-[44px]"
            >
              <Icon name="delete" size={20} />
              <span className="font-body text-body-md">Move to Trash</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}

export function SortSheet({
  open,
  current,
  onSelect,
  onClose,
}: {
  open: boolean;
  current: SortOption;
  onSelect: (opt: SortOption) => void;
  onClose: () => void;
}) {
  useEscapeClose(onClose, open);
  if (!open) return null;

  const options: SortOption[] = [
    'Name',
    'Date modified',
    'Date created',
    'File size',
    'File type',
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sort files"
        className="w-full max-w-[430px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-light-surface-container-high mx-auto lg:hidden" />
        <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
          <span className="font-title text-title-md text-light-on-surface">Sort by</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sort menu"
            className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <ul className="flex flex-col gap-gutter-xs">
          {options.map((opt) => {
            const active = opt === current;
            return (
              <li key={opt}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(opt);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-gutter-md py-2.5 rounded-md min-h-[44px] transition-colors ${
                    active
                      ? 'bg-light-primary-container text-light-on-primary-container font-label font-medium'
                      : 'text-light-on-surface hover:bg-light-surface-container-low font-body'
                  }`}
                >
                  <span className="text-body-md">{opt}</span>
                  {active && <Icon name="check" size={20} />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function RenameModal({
  doc,
  onSave,
  onClose,
}: {
  doc: DocItem | null;
  onSave: (docId: string, name: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(doc?.name ?? '');
  useEffect(() => {
    setValue(doc?.name ?? '');
  }, [doc]);
  useEscapeClose(onClose, Boolean(doc));

  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) {
            onSave(doc.id, value.trim());
            onClose();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] bg-light-surface rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-xl animate-sheet-in"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-light-on-surface">Rename File</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
          aria-label="New file name"
          className="w-full h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}

export function TextPromptModal({
  open,
  title,
  placeholder,
  submitLabel,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  placeholder: string;
  submitLabel: string;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState('');
  useEffect(() => {
    if (open) setValue('');
  }, [open]);
  useEscapeClose(onClose, open);
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) {
            onSubmit(value.trim());
            onClose();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[400px] bg-light-surface rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md shadow-xl animate-sheet-in"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-light-on-surface">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          autoFocus
          className="w-full h-11 px-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

export function MoveToFolderModal({
  open,
  folders,
  docLabel,
  onMove,
  onClose,
}: {
  open: boolean;
  folders: DocFolder[];
  docLabel: string;
  onMove: (folderId: string | null) => void;
  onClose: () => void;
}) {
  useEscapeClose(onClose, open);
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[420px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-sm">
          <div className="min-w-0">
            <h2 className="font-title text-title-md text-light-on-surface">Move to Folder</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant truncate">{docLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => {
              onMove(null);
              onClose();
            }}
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-light-surface-container-low text-left min-h-[44px]"
          >
            <Icon name="folder_open" size={20} className="text-light-on-surface-variant" />
            <span className="font-body text-body-md text-light-on-surface">All Files (Root)</span>
          </button>
          {folders.map((folder) => (
            <button
              key={folder.id}
              type="button"
              onClick={() => {
                onMove(folder.id);
                onClose();
              }}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-light-surface-container-low text-left min-h-[44px]"
            >
              <Icon name="folder" size={20} className="text-light-primary" />
              <span className="font-body text-body-md text-light-on-surface">{folder.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FileDetailsModal({
  doc,
  folders,
  annotationCount,
  onClose,
}: {
  doc: DocItem | null;
  folders: DocFolder[];
  annotationCount: number;
  onClose: () => void;
}) {
  useEscapeClose(onClose, Boolean(doc));
  if (!doc) return null;

  const folderName = doc.folderId
    ? folders.find((f) => f.id === doc.folderId)?.name || 'On Device'
    : 'All Files (Root)';
  const meta = CATEGORY_META[doc.category];

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[440px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-light-outline-variant pb-gutter-md">
          <div className="flex items-center gap-3 min-w-0">
            <DocListBadge doc={doc} />
            <div className="min-w-0">
              <h2 className="font-title text-title-md text-light-on-surface truncate">{doc.name}</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">{meta.label} Document</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container shrink-0"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <dl className="divide-y divide-light-outline-variant text-body-sm">
          {[
            ['Format', `${doc.ext} (${doc.mimeType})`],
            ['File size', `${doc.sizeLabel} (${doc.sizeBytes.toLocaleString()} bytes)`],
            ['Location', folderName],
            ['Author', doc.author],
            ['Pages / Slides', String(doc.totalPages)],
            ['Last modified', `${doc.dateLabel}${doc.timeLabel ? ` at ${doc.timeLabel}` : ''}`],
            ['Annotations', `${annotationCount} vector overlays`],
            ['Storage status', doc.downloaded ? 'Available offline' : 'Metadata indexed'],
            ['Checksum', doc.checksum],
          ].map(([label, val]) => (
            <div key={label} className="py-2.5 flex items-start justify-between gap-4">
              <dt className="text-light-on-surface-variant shrink-0">{label}</dt>
              <dd className="text-light-on-surface font-mono text-mono-sm text-right break-all tabular-nums">
                {val}
              </dd>
            </div>
          ))}
        </dl>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-90"
        >
          Done
        </button>
      </div>
    </div>
  );
}

export function GlobalSearchModal({
  open,
  docs,
  onSelectDoc,
  onClose,
}: {
  open: boolean;
  docs: DocItem[];
  onSelectDoc: (docId: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (open) setQuery('');
  }, [open]);
  useEscapeClose(onClose, open);
  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matches = docs
    .filter((d) => !d.trashed)
    .filter((d) => {
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.ext.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.author.toLowerCase().includes(q) ||
        (d.rawText && d.rawText.toLowerCase().includes(q)) ||
        (d.pages && d.pages.some((p) => p.heading.toLowerCase().includes(q) || p.body.join(' ').toLowerCase().includes(q)))
      );
    })
    .slice(0, 10);

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-start justify-center pt-10 lg:pt-20 p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search documents"
        className="w-full max-w-[540px] bg-light-surface rounded-2xl border border-light-outline-variant shadow-2xl overflow-hidden animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-light-outline-variant">
          <Icon name="search" size={20} className="text-light-on-surface-variant" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search files, authors, formats, or text..."
            autoFocus
            className="flex-1 bg-transparent font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-light-outline-variant">
          {matches.length === 0 ? (
            <div className="py-10 text-center text-light-on-surface-variant font-body text-body-md">
              No local documents match “{query}”
            </div>
          ) : (
            matches.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => {
                  onSelectDoc(doc.id);
                  onClose();
                }}
                className="w-full px-4 py-3 flex items-center gap-3 hover:bg-light-surface-container-low text-left transition-colors"
              >
                <DocListBadge doc={doc} />
                <div className="min-w-0 flex-1">
                  <div className="font-title text-title-sm text-light-on-surface truncate">
                    {doc.name}
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                    {doc.ext} · {doc.sizeLabel} · {doc.author}
                  </div>
                </div>
                <Icon name="chevron_right" size={18} className="text-light-outline shrink-0" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function ProfileModal({
  open,
  userName,
  userAvatarUrl,
  totalBytes,
  fileCount,
  onOpenSettings,
  onResetVault,
  onClose,
}: {
  open: boolean;
  userName: string;
  userAvatarUrl?: string;
  totalBytes: number;
  fileCount: number;
  onOpenSettings: () => void;
  onResetVault: () => void;
  onClose: () => void;
}) {
  useEscapeClose(onClose, open);
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-light-on-surface/35 flex items-end lg:items-center justify-center animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[400px] bg-light-surface rounded-t-2xl lg:rounded-2xl border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md animate-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AvatarImg name={userName} src={userAvatarUrl} sizeClass="w-12 h-12" textClass="text-base" />
            <div>
              <h2 className="font-title text-title-md text-light-on-surface">{userName}</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant">Local Vault Active</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="w-9 h-9 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="rounded-xl bg-light-surface-container-low border border-light-outline-variant p-3.5 flex items-center justify-between">
          <div>
            <div className="font-body text-body-sm text-light-on-surface-variant">Local storage</div>
            <div className="font-title text-title-md text-light-on-surface tabular-nums">
              {formatBytes(totalBytes)} indexed
            </div>
          </div>
          <div className="text-right">
            <div className="font-body text-body-sm text-light-on-surface-variant">Documents</div>
            <div className="font-title text-title-md text-light-on-surface tabular-nums">{fileCount}</div>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onClose();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-light-surface-container-low text-left min-h-[44px]"
          >
            <Icon name="settings" size={20} className="text-light-on-surface-variant" />
            <span className="font-body text-body-md text-light-on-surface">Reader & Vault Settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onResetVault();
              onClose();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-light-error-container text-left min-h-[44px] text-light-error"
          >
            <Icon name="restart_alt" size={20} />
            <span className="font-body text-body-md">Clear All Local Data</span>
          </button>
        </div>
      </div>
    </div>
  );
}
