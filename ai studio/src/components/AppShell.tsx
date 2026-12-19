import { useRef } from 'react';
import type { NavRoute } from '../types';
import { AvatarImg, DocuraLogo, Icon } from './DocBadges';

const DRAWER_PRIMARY: { route: NavRoute; label: string; icon: string }[] = [
  { route: 'home', label: 'Home', icon: 'home' },
  { route: 'browse', label: 'All Documents', icon: 'description' },
  { route: 'recent', label: 'Recent Files', icon: 'schedule' },
  { route: 'favorites', label: 'Favorites', icon: 'star' },
  { route: 'bookmarks', label: 'Bookmarks', icon: 'bookmark' },
  { route: 'collections', label: 'Collections', icon: 'collections_bookmark' },
  { route: 'downloads', label: 'Downloads', icon: 'download' },
  { route: 'tools', label: 'Tools', icon: 'handyman' },
  { route: 'trash', label: 'Trash', icon: 'delete' },
];

const DRAWER_SECONDARY: { route: NavRoute; label: string; icon: string }[] = [
  { route: 'settings', label: 'Settings', icon: 'settings' },
  { route: 'help', label: 'Help & Support', icon: 'help' },
  { route: 'about', label: 'About Docura', icon: 'info' },
];

const BOTTOM_TABS: { route: NavRoute; label: string; icon: string }[] = [
  { route: 'home', label: 'Home', icon: 'home' },
  { route: 'browse', label: 'Browse', icon: 'folder_open' },
  { route: 'favorites', label: 'Favorites', icon: 'star' },
  { route: 'recent', label: 'Recent', icon: 'schedule' },
  { route: 'tools', label: 'Tools', icon: 'handyman' },
];

export function AppShell({
  route,
  userName,
  userAvatarUrl,
  drawerOpen,
  trashCount,
  showFab,
  onNavigate,
  onOpenDrawer,
  onCloseDrawer,
  onOpenSearch,
  onOpenProfile,
  onImportFiles,
  children,
}: {
  route: NavRoute;
  userName: string;
  userAvatarUrl?: string;
  drawerOpen: boolean;
  trashCount: number;
  showFab: boolean;
  onNavigate: (route: NavRoute) => void;
  onOpenDrawer: () => void;
  onCloseDrawer: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onImportFiles: (files: FileList) => void;
  children: React.ReactNode;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const triggerImport = () => fileInputRef.current?.click();

  const renderDrawerLinks = (closeOnClick: boolean) => (
    <div className="flex flex-col justify-between h-full">
      <div className="flex flex-col gap-gutter-lg">
        {/* Profile Header */}
        <div className="flex items-center justify-between pb-gutter-md border-b border-light-outline-variant">
          <button
            type="button"
            onClick={() => {
              onOpenProfile();
              if (closeOnClick) onCloseDrawer();
            }}
            className="flex items-center gap-gutter-md text-left hover:opacity-85 transition-opacity min-w-0"
          >
            <AvatarImg name={userName} src={userAvatarUrl} sizeClass="w-11 h-11" textClass="text-sm" />
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-sm text-light-on-surface truncate">
                {userName}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                Local Vault Active
              </span>
            </div>
          </button>
          {closeOnClick && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Close navigation drawer"
              className="w-10 h-10 rounded-full flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container shrink-0"
            >
              <Icon name="close" size={20} />
            </button>
          )}
        </div>

        {/* Desktop Import CTA */}
        {!closeOnClick && (
          <button
            type="button"
            onClick={triggerImport}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-95 active:scale-[0.98] transition-all shadow-[0_2px_8px_rgba(61,71,133,0.22)]"
          >
            <Icon name="add" size={20} />
            <span>Import Files</span>
          </button>
        )}

        {/* Primary Links */}
        <nav aria-label="Drawer navigation">
          <ul className="flex flex-col gap-1">
            {DRAWER_PRIMARY.map((item) => {
              const active = route === item.route;
              return (
                <li key={item.route}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      onNavigate(item.route);
                      if (closeOnClick) onCloseDrawer();
                    }}
                    className={`w-full flex items-center justify-between gap-gutter-md px-gutter-md py-2.5 rounded-md min-h-[42px] transition-colors ${
                      active
                        ? 'bg-light-primary-container text-light-on-primary-container font-label font-medium'
                        : 'text-light-on-surface hover:bg-light-surface-container-low font-body'
                    }`}
                  >
                    <span className="flex items-center gap-gutter-md">
                      <Icon
                        name={item.icon}
                        size={20}
                        filled={active}
                        className={active ? 'text-light-primary' : 'text-light-on-surface-variant'}
                      />
                      <span className="text-body-md whitespace-nowrap">{item.label}</span>
                    </span>
                    {item.route === 'trash' && trashCount > 0 && (
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                        {trashCount}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Secondary Footer Links */}
      <div className="pt-gutter-md mt-gutter-lg border-t border-light-outline-variant flex flex-col gap-1">
        {DRAWER_SECONDARY.map((item) => {
          const active = route === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => {
                onNavigate(item.route);
                if (closeOnClick) onCloseDrawer();
              }}
              className={`w-full flex items-center gap-gutter-md px-gutter-md py-2 rounded-md min-h-[40px] transition-colors ${
                active
                  ? 'bg-light-primary-container text-light-on-primary-container font-label'
                  : 'text-light-on-surface hover:bg-light-surface-container-low font-body'
              }`}
            >
              <Icon
                name={item.icon}
                size={20}
                className={active ? 'text-light-primary' : 'text-light-on-surface-variant'}
              />
              <span className="text-body-md whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-light-background flex">
      {/* Hidden Global File Importer */}
      <input
        ref={fileInputRef}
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

      {/* Desktop Persistent Sidebar Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[272px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-light-surface border-r border-light-outline-variant p-gutter-lg overflow-y-auto">
        <div className="mb-gutter-lg pb-gutter-sm">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center hover:opacity-85 transition-opacity"
            aria-label="DOCURA Home"
          >
            <DocuraLogo />
          </button>
        </div>
        <div className="flex-1">{renderDrawerLinks(false)}</div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen safe-main-bottom lg:pb-12">
        {/* Top App Bar */}
        <header className="fixed top-0 left-0 right-0 lg:left-[272px] z-30 shrink-0 bg-light-surface/95 backdrop-blur-sm border-b border-light-outline-variant px-gutter-lg safe-top-bar flex items-center justify-between gap-4">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={onOpenDrawer}
              aria-label="Open navigation drawer"
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 -ml-2 rounded-full text-light-on-surface hover:bg-light-surface-container active:bg-light-surface-container-high transition-colors shrink-0"
            >
              <Icon name="menu" size={22} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              aria-label="DOCURA Home"
              className="lg:hidden flex items-center shrink-0"
            >
              <DocuraLogo />
            </button>

            {/* Desktop subtle search bar inside header */}
            <button
              type="button"
              onClick={onOpenSearch}
              className="hidden lg:flex items-center gap-2.5 h-10 px-4 w-[360px] rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:border-light-outline transition-colors text-left"
            >
              <Icon name="search" size={18} />
              <span className="font-body text-body-md truncate">Search documents, authors, formats...</span>
            </button>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search documents"
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-full text-light-on-surface hover:bg-light-surface-container active:bg-light-surface-container-high transition-colors"
            >
              <Icon name="search" size={22} />
            </button>
            <button
              type="button"
              onClick={triggerImport}
              className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap"
            >
              <Icon name="upload_file" size={18} className="text-light-primary" />
              <span>Import</span>
            </button>
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open profile and account"
              className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-light-surface-container transition-colors"
            >
              <AvatarImg name={userName} src={userAvatarUrl} sizeClass="w-8 h-8" />
            </button>
          </div>
        </header>

        {/* View Content */}
        <main className="flex-1 w-full max-w-[1120px] mx-auto safe-header-offset overflow-x-clip">{children}</main>
      </div>

      {/* Mobile Floating Action Button (Import Files) */}
      {showFab && (
        <div className="lg:hidden fixed safe-fab-offset right-4 z-20">
          <button
            type="button"
            onClick={triggerImport}
            aria-label="Import files"
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary font-label text-label-lg shadow-[0_4px_16px_rgba(23,25,31,0.16)] transition-transform hover:opacity-95 active:scale-[0.97]"
          >
            <Icon name="add" size={20} />
            <span>Import</span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-20 bg-light-surface/95 backdrop-blur-sm border-t border-light-outline-variant pt-gutter-sm safe-bottom-bar px-gutter-xs grid grid-cols-5"
      >
        {BOTTOM_TABS.map((tab) => {
          const active = route === tab.route;
          return (
            <button
              key={tab.route}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(tab.route)}
              className={`flex flex-col items-center gap-gutter-xs font-label transition-all active:scale-95 ${
                active ? 'text-light-primary' : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span
                className={`px-gutter-md py-0.5 rounded-full flex items-center justify-center transition-colors ${
                  active ? 'bg-light-primary-container animate-nav-pill' : ''
                }`}
              >
                <Icon name={tab.icon} size={20} filled={active} />
              </span>
              <span className="text-label-sm whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Out Navigation Drawer */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-light-on-surface/35 flex justify-start animate-fade-in"
          onClick={onCloseDrawer}
        >
          <aside
            className="w-[300px] max-w-[85vw] h-full bg-light-surface border-r border-light-outline-variant p-gutter-lg overflow-y-auto animate-drawer-in"
            onClick={(e) => e.stopPropagation()}
          >
            {renderDrawerLinks(true)}
          </aside>
        </div>
      )}
    </div>
  );
}
