import { useEffect, useState } from 'react';
import { CATEGORY_META, formatBytes } from '../data/seedData';
import type { BrowseFilter, DocCategory, DocItem, NavRoute } from '../types';
import { AnimatedGreeting } from '../components/AnimatedGreeting';
import { DocListBadge, DocPreviewThumbnail, Icon } from '../components/DocBadges';

const ORDERED_CATEGORIES: DocCategory[] = [
  'pdf',
  'word',
  'excel',
  'ppt',
  'epub',
  'images',
  'audio',
  'video',
  'archives',
  'other',
];

function mapCategoryToBrowseFilter(cat: DocCategory): BrowseFilter {
  switch (cat) {
    case 'pdf':
    case 'word':
      return 'documents';
    case 'excel':
      return 'spreadsheets';
    case 'ppt':
      return 'presentations';
    case 'epub':
      return 'ebooks';
    case 'images':
      return 'images';
    case 'audio':
      return 'audio';
    case 'video':
      return 'video';
    case 'archives':
      return 'archives';
    default:
      return 'all';
  }
}

export function HomeView({
  docs,
  userName,
  bookmarksCount,
  collectionsCount,
  onOpenDoc,
  onOpenMenu,
  onNavigate,
  onBrowseFilter,
  onImportFiles,
}: {
  docs: DocItem[];
  userName: string;
  bookmarksCount: number;
  collectionsCount: number;
  onOpenDoc: (docId: string) => void;
  onOpenMenu: (doc: DocItem) => void;
  onNavigate: (route: NavRoute) => void;
  onBrowseFilter: (filter: BrowseFilter) => void;
  onImportFiles: (files: FileList) => void;
}) {
  const activeDocs = docs.filter((d) => !d.trashed);
  const offlineDocs = activeDocs.filter((d) => d.downloaded);
  const totalBytes = offlineDocs.reduce((sum, d) => sum + d.sizeBytes, 0);
  const firstName = userName.trim().split(/\s+/)[0] || 'there';

  const continueDocs = [...activeDocs]
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, 4);

  const recentList = [...activeDocs]
    .filter((d) => !continueDocs.slice(0, 3).some((c) => c.id === d.id))
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, 5);

  const favoritesCount = activeDocs.filter((d) => d.favorite).length;

  const categoryCounts = ORDERED_CATEGORIES.reduce<Record<DocCategory, number>>(
    (acc, c) => {
      acc[c] = activeDocs.filter((d) => d.category === c).length;
      return acc;
    },
    {} as Record<DocCategory, number>
  );

  const [hour, setHour] = useState(() => new Date().getHours());

  useEffect(() => {
    const syncHour = () => {
      const next = new Date().getHours();
      setHour((prev) => (prev === next ? prev : next));
    };
    const timer = window.setInterval(syncHour, 60_000);
    window.addEventListener('focus', syncHour);
    document.addEventListener('visibilitychange', syncHour);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncHour);
      document.removeEventListener('visibilitychange', syncHour);
    };
  }, []);

  const period: 'morning' | 'afternoon' | 'evening' | 'night' =
    hour >= 5 && hour < 12
      ? 'morning'
      : hour >= 12 && hour < 17
      ? 'afternoon'
      : hour >= 17 && hour < 21
      ? 'evening'
      : 'night';

  const greeting =
    period === 'morning'
      ? 'Good morning'
      : period === 'afternoon'
      ? 'Good afternoon'
      : period === 'evening'
      ? 'Good evening'
      : 'Good night';

  return (
    <div className="flex flex-col gap-gutter-xl pt-gutter-lg pb-8">
      {/* Greeting */}
      <section className="px-page-margin lg:px-8">
        <AnimatedGreeting
          key={period}
          greeting={greeting}
          firstName={firstName}
          period={period}
          subtitle={`${offlineDocs.length} offline files · ${formatBytes(totalBytes)} stored on device`}
        />
      </section>

      {/* Empty Library Callout vs Continue Reading */}
      {activeDocs.length === 0 ? (
        <section className="px-page-margin lg:px-8">
          <div className="bg-light-surface rounded-2xl border border-light-outline-variant p-8 sm:p-10 text-center flex flex-col items-center gap-4 shadow-[0_2px_12px_rgba(23,25,31,0.04)]">
            <div className="w-16 h-16 rounded-2xl bg-light-primary-container text-light-primary flex items-center justify-center">
              <Icon name="upload_file" size={32} />
            </div>
            <div className="flex flex-col gap-1 max-w-md">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Your library is ready
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Import PDF, Word, Excel, PowerPoint, EPUB, ZIP, images, audio, video, or text files to read, edit, annotate, and export locally.
              </p>
            </div>
            <label className="cursor-pointer inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 active:scale-[0.98] transition-all shadow-[0_4px_14px_rgba(61,71,133,0.25)]">
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onImportFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <Icon name="add" size={20} />
              <span>Import Files</span>
            </label>
          </div>
        </section>
      ) : (
        <section className="flex flex-col gap-gutter-md" aria-labelledby="section-continue-reading">
          <div className="px-page-margin lg:px-8 flex items-center justify-between">
            <h2 id="section-continue-reading" className="font-headline text-headline-md text-light-on-surface">
              Continue Reading
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('recent')}
              className="font-label text-label-md text-light-primary hover:underline"
            >
              View all
            </button>
          </div>

          <div className="flex gap-gutter-md overflow-x-auto no-scrollbar px-page-margin lg:px-8 pb-gutter-xs lg:grid lg:grid-cols-4 lg:overflow-visible">
            {continueDocs.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => onOpenDoc(doc.id)}
                className="w-[168px] lg:w-auto shrink-0 text-left bg-light-surface rounded-lg border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm shadow-[0_2px_8px_rgba(23,25,31,0.04)] hover:border-light-primary/40 hover:shadow-[0_4px_14px_rgba(23,25,31,0.06)] transition-all active:scale-[0.99]"
              >
                <DocPreviewThumbnail doc={doc} showPercent />
                <div className="flex flex-col gap-0.5 min-w-0 w-full">
                  <h3 className="font-title text-title-sm text-light-on-surface truncate">
                    {doc.displayTitle}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
                    {doc.openedAgoLabel || `Opened ${doc.dateLabel}`}
                  </p>
                </div>
                <div
                  className="w-full h-1 rounded-full bg-light-surface-container overflow-hidden mt-auto"
                  role="progressbar"
                  aria-valuenow={doc.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Reading progress ${doc.progress}%`}
                >
                  <div
                    className="h-full bg-light-primary rounded-full transition-all"
                    style={{ width: `${doc.progress}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Quick Access */}
      <section className="px-page-margin lg:px-8 flex flex-col gap-gutter-md" aria-labelledby="section-quick-access">
        <h2 id="section-quick-access" className="font-headline text-headline-md text-light-on-surface">
          Quick Access
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          {[
            { route: 'recent' as NavRoute, icon: 'schedule', title: 'Recently Opened', meta: `${activeDocs.length} files` },
            { route: 'favorites' as NavRoute, icon: 'star', title: 'Favorites', meta: `${favoritesCount} files` },
            { route: 'bookmarks' as NavRoute, icon: 'bookmark', title: 'Bookmarks', meta: `${bookmarksCount} pages` },
            { route: 'collections' as NavRoute, icon: 'collections_bookmark', title: 'Collections', meta: `${collectionsCount} sets` },
          ].map((tile) => (
            <button
              key={tile.title}
              type="button"
              onClick={() => onNavigate(tile.route)}
              className="h-full text-left bg-light-surface rounded-md border border-light-outline-variant p-gutter-md flex items-center gap-gutter-md transition-colors hover:bg-light-surface-container-low hover:border-light-primary/30 active:scale-[0.98]"
            >
              <span className="w-9 h-9 rounded-DEFAULT bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
                <Icon name={tile.icon} size={20} />
              </span>
              <div className="flex flex-col min-w-0">
                <h3 className="font-title text-title-sm text-light-on-surface truncate">
                  {tile.title}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {tile.meta}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* File Categories */}
      <section className="flex flex-col gap-gutter-md" aria-labelledby="section-categories">
        <div className="px-page-margin lg:px-8 flex items-center justify-between">
          <h2 id="section-categories" className="font-headline text-headline-md text-light-on-surface">
            File Categories
          </h2>
          <button
            type="button"
            onClick={() => onBrowseFilter('all')}
            className="font-label text-label-md text-light-primary hover:underline"
          >
            Browse all
          </button>
        </div>

        <div className="flex gap-gutter-sm overflow-x-auto no-scrollbar px-page-margin lg:px-8 pb-gutter-xs lg:grid lg:grid-cols-5 xl:grid-cols-10 lg:overflow-visible">
          {ORDERED_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onBrowseFilter(mapCategoryToBrowseFilter(cat))}
                className="w-[88px] lg:w-auto shrink-0 bg-light-surface rounded-md border border-light-outline-variant py-gutter-md px-gutter-sm flex flex-col items-center gap-gutter-xs hover:bg-light-surface-container-low hover:border-light-primary/30 transition-colors active:scale-[0.98]"
              >
                <span className={`w-9 h-9 rounded-DEFAULT ${meta.bgClass} ${meta.fgClass} flex items-center justify-center`}>
                  <Icon name={meta.icon} size={20} />
                </span>
                <span className="font-title text-title-sm text-light-on-surface truncate max-w-full">
                  {meta.label}
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {categoryCounts[cat]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Documents */}
      {recentList.length > 0 && (
        <section className="px-page-margin lg:px-8 flex flex-col gap-gutter-md" aria-labelledby="section-recent-docs">
          <div className="flex items-center justify-between">
            <h2 id="section-recent-docs" className="font-headline text-headline-md text-light-on-surface">
              Recent Documents
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('recent')}
              className="font-label text-label-md text-light-primary hover:underline"
            >
              See all
            </button>
          </div>

          <ul className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
            {recentList.map((doc) => (
              <li key={doc.id} className="flex items-center hover:bg-light-surface-container-low/60 transition-colors">
                <button
                  type="button"
                  onClick={() => onOpenDoc(doc.id)}
                  className="flex-1 min-w-0 px-gutter-md py-gutter-md flex items-center gap-gutter-md text-left"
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
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
