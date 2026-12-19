import { useMemo, useState } from 'react';
import type { DocItem } from '../types';
import { DocListBadge, DocPreviewThumbnail, Icon } from '../components/DocBadges';

export function FavoritesView({
  docs,
  compactLists = false,
  onOpenDoc,
  onOpenMenu,
  onToggleFavorite,
}: {
  docs: DocItem[];
  compactLists?: boolean;
  onOpenDoc: (docId: string) => void;
  onOpenMenu: (doc: DocItem) => void;
  onToggleFavorite: (docId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [isGrid, setIsGrid] = useState(false);
  const [sortAsc, setSortAsc] = useState(false);

  const favorites = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = docs
      .filter((d) => !d.trashed && d.favorite)
      .filter((d) => !q || d.name.toLowerCase().includes(q) || d.ext.toLowerCase().includes(q));
    return [...list].sort((a, b) =>
      sortAsc ? a.name.localeCompare(b.name) : b.modifiedAt - a.modifiedAt
    );
  }, [docs, query, sortAsc]);

  return (
    <div className="flex flex-col gap-gutter-lg pt-gutter-lg px-page-margin lg:px-8 pb-8">
      {/* Header & Controls */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-0.5">
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
              Favorites
            </h1>
            <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
              {favorites.length} starred {favorites.length === 1 ? 'file' : 'files'}
            </p>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() => setSortAsc((s) => !s)}
              aria-label="Sort favorites"
              className="inline-flex items-center gap-1.5 h-10 px-gutter-md rounded-full bg-light-surface border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low transition-colors whitespace-nowrap"
            >
              <Icon name="sort" size={18} className="text-light-on-surface-variant" />
              <span className="font-label text-label-md">{sortAsc ? 'Name' : 'Date added'}</span>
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

        {/* Inline Search Filter */}
        <div className="relative max-w-md">
          <Icon
            name="search"
            size={20}
            className="text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter favorites..."
            aria-label="Filter favorite documents"
            className="w-full h-11 pl-10 pr-gutter-lg rounded-full bg-light-surface border border-light-outline-variant font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
          />
        </div>
      </section>

      {/* Favorites List / Grid */}
      {favorites.length > 0 ? (
        !isGrid ? (
          <ul className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
            {favorites.map((doc) => (
              <li key={doc.id} className="flex items-center hover:bg-light-surface-container-low/60 transition-colors">
                <button
                  type="button"
                  onClick={() => onOpenDoc(doc.id)}
                  className={`flex-1 min-w-0 px-gutter-md flex items-center gap-gutter-md text-left ${
                    compactLists ? 'py-2' : 'py-gutter-md'
                  }`}
                >
                  <DocListBadge doc={doc} />
                  <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-title text-title-sm text-light-on-surface truncate">
                        {doc.name}
                      </span>
                      <Icon name="star" size={16} filled className="text-light-primary shrink-0" />
                    </div>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
                      {doc.ext} · {doc.sizeLabel} · {doc.starredDateLabel || doc.dateLabel}
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(doc.id)}
                  aria-label={`Remove ${doc.name} from favorites`}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-light-primary hover:bg-light-primary-container shrink-0"
                >
                  <Icon name="star" size={19} filled />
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
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
            {favorites.map((doc) => (
              <article
                key={doc.id}
                className="h-full bg-light-surface rounded-lg border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm hover:border-light-primary/35 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenDoc(doc.id)}
                  className="w-full text-left flex flex-col gap-gutter-sm flex-1"
                >
                  <div className="relative">
                    <DocPreviewThumbnail doc={doc} />
                    <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-light-surface/90 border border-light-outline-variant flex items-center justify-center text-light-primary">
                      <Icon name="star" size={14} filled />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-title text-title-sm text-light-on-surface truncate">
                      {doc.name}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {doc.sizeLabel} · {doc.dateLabel}
                    </p>
                  </div>
                </button>
              </article>
            ))}
          </div>
        )
      ) : null}

      {/* Empty State */}
      {favorites.length === 0 && (
        <div className="flex flex-col items-center text-center gap-gutter-md py-gutter-xl px-gutter-lg bg-light-surface rounded-lg border border-light-outline-variant">
          <div className="w-12 h-12 rounded-full bg-light-primary-container text-light-primary flex items-center justify-center">
            <Icon name="star" size={24} />
          </div>
          <div className="flex flex-col gap-gutter-xs max-w-[280px]">
            <h2 className="font-title text-title-md text-light-on-surface">
              {query.trim() ? 'No matching favorites' : 'No favorites yet'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Star any document, book, or spreadsheet from its menu to access it here anytime.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
