import type { DocItem } from '../types';
import { DocListBadge, Icon } from '../components/DocBadges';

const BUCKETS: DocItem['groupBucket'][] = [
  'Today',
  'Yesterday',
  'Previous 7 Days',
  'Earlier',
];

export function RecentView({
  docs,
  recentHistoryIds,
  compactLists = false,
  onOpenDoc,
  onOpenMenu,
  onClearHistory,
}: {
  docs: DocItem[];
  recentHistoryIds: string[];
  compactLists?: boolean;
  onOpenDoc: (docId: string) => void;
  onOpenMenu: (doc: DocItem) => void;
  onClearHistory: () => void;
}) {
  const recentDocs = recentHistoryIds
    .map((id) => docs.find((d) => d.id === id && !d.trashed))
    .filter((d): d is DocItem => Boolean(d));

  return (
    <div className="flex flex-col gap-gutter-xl pt-gutter-lg px-page-margin lg:px-8 pb-8">
      {/* Page Header */}
      <section className="flex items-center justify-between gap-gutter-sm">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
            Recent
          </h1>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Chronological reading & file history
          </p>
        </div>
        <button
          type="button"
          disabled={recentDocs.length === 0}
          onClick={onClearHistory}
          className="px-gutter-md py-1.5 rounded-full bg-light-surface border border-light-outline-variant font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-40 whitespace-nowrap"
        >
          Clear history
        </button>
      </section>

      {recentDocs.length === 0 ? (
        <div className="bg-light-surface rounded-lg border border-light-outline-variant py-14 px-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-light-primary-container text-light-primary flex items-center justify-center">
            <Icon name="schedule" size={24} />
          </div>
          <h2 className="font-title text-title-md text-light-on-surface">No recent files yet</h2>
          <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
            Documents you import or open will appear here in chronological order.
          </p>
        </div>
      ) : (
        BUCKETS.map((bucket) => {
          const items = recentDocs.filter((d) => d.groupBucket === bucket);
          if (items.length === 0) return null;
          return (
            <section key={bucket} className="flex flex-col gap-gutter-sm" aria-labelledby={`group-${bucket}`}>
              <h2 id={`group-${bucket}`} className="font-title text-title-sm text-light-on-surface-variant">
                {bucket}
              </h2>
              <ul className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
                {items.map((doc) => {
                  const detail =
                    doc.category === 'pdf'
                      ? `Page ${doc.currentPage} of ${doc.totalPages}`
                      : doc.category === 'epub'
                      ? `Chapter ${doc.currentPage}`
                      : doc.category === 'ppt'
                      ? `${doc.totalPages} slides`
                      : doc.ext;
                  return (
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
                          <span className="font-title text-title-sm text-light-on-surface truncate">
                            {doc.name}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums truncate">
                            {detail} · {doc.sizeLabel} · {doc.timeLabel || doc.dateLabel}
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
            </section>
          );
        })
      )}
    </div>
  );
}
