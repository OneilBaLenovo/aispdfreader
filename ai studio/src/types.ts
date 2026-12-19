export type DocCategory =
  | 'pdf'
  | 'word'
  | 'excel'
  | 'ppt'
  | 'epub'
  | 'images'
  | 'audio'
  | 'video'
  | 'archives'
  | 'other';

export type NavRoute =
  | 'home'
  | 'browse'
  | 'favorites'
  | 'recent'
  | 'tools'
  | 'bookmarks'
  | 'collections'
  | 'downloads'
  | 'trash'
  | 'settings'
  | 'help'
  | 'about'
  | 'reader'
  | 'editor';

export type BrowseFilter =
  | 'all'
  | 'documents'
  | 'spreadsheets'
  | 'presentations'
  | 'ebooks'
  | 'images'
  | 'audio'
  | 'video'
  | 'archives';

export type SortOption =
  | 'Name'
  | 'Date modified'
  | 'Date created'
  | 'File size'
  | 'File type';

export interface DocFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
}

export interface DocCollection {
  id: string;
  name: string;
  description: string;
  docIds: string[];
}

export interface SpreadsheetData {
  sheets: {
    name: string;
    formulaPreview: string;
    formulaCell: string;
    headers: string[];
    rows: string[][];
    totalRow?: boolean;
  }[];
}

export interface SlideData {
  number: number;
  title: string;
  subtitle: string;
  metric?: string;
  metricLabel?: string;
  footer: string;
}

export interface DocPageContent {
  sectionLabel: string;
  heading: string;
  body: string[];
  highlightedPhrase?: string;
  targets?: { value: string; label: string }[];
  bullets?: string[];
  footerNote?: string;
}

export interface DocItem {
  id: string;
  name: string;
  displayTitle: string;
  ext: string;
  category: DocCategory;
  sizeBytes: number;
  sizeLabel: string;
  dateLabel: string;
  timeLabel?: string;
  groupBucket: 'Today' | 'Yesterday' | 'Previous 7 Days' | 'Earlier';
  createdAt: number;
  modifiedAt: number;
  openedAt: number;
  openedAgoLabel?: string;
  progress: number; // 0-100
  currentPage: number;
  totalPages: number;
  favorite: boolean;
  starredDateLabel?: string;
  downloaded: boolean;
  trashed: boolean;
  folderId: string | null;
  coverUrl?: string;
  author: string;
  mimeType: string;
  watermarkText?: string;
  rotationDeg?: number;
  checksum: string;
  /** Optional raw text content if user imported a text/md/csv/html file */
  rawText?: string;
  /** Optional user-edited plain text overrides for TXT/MD/CSV/code documents */
  editedText?: string;
  /** True when the original binary bytes are stored in IndexedDB */
  hasBlob?: boolean;
  /** Cached ZIP archive entry list */
  archiveEntries?: { path: string; size: number; isDir: boolean }[];
  /** Optional data URL for imported images/audio/video */
  mediaDataUrl?: string;
  pages?: DocPageContent[];
  spreadsheet?: SpreadsheetData;
  slides?: SlideData[];
}

export interface BookmarkItem {
  id: string;
  docId: string;
  page: number;
  label: string;
  createdAt: number;
}

export type AnnotationTool =
  | 'Fountain Pen'
  | 'Ballpoint Pen'
  | 'Calligraphy Pen'
  | 'Pencil'
  | 'Highlighter'
  | 'Eraser'
  | 'Circle Shape'
  | 'Square Shape'
  | 'Direct Line'
  | 'Text Box'
  | 'Lasso Select';

export type InkColorKey =
  | 'indigo'
  | 'charcoal'
  | 'crimson'
  | 'forest'
  | 'amber'
  | 'highlight';

export interface VectorAnnotation {
  id: string;
  kind: 'path' | 'ellipse' | 'rect' | 'line' | 'text';
  tool: AnnotationTool;
  color: InkColorKey;
  strokeWidth: number;
  opacity?: number;
  // For path
  d?: string;
  // For ellipse
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
  // For rect
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  // For line
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  // For text
  text?: string;
}

export interface ReaderSettings {
  palmRejection: boolean;
  defaultZoom: number;
  showPageNumbers: boolean;
  compactLists: boolean;
  autoSaveAnnotations: boolean;
  darkMode: boolean;
  userName: string;
  userAvatarUrl?: string;
  onboarded?: boolean;
}

export interface DocuraState {
  docs: DocItem[];
  folders: DocFolder[];
  collections: DocCollection[];
  bookmarks: BookmarkItem[];
  /** Keyed by `${docId}:${page}` */
  annotations: Record<string, VectorAnnotation[]>;
  recentHistoryIds: string[];
  settings: ReaderSettings;
}

export interface ToolDefinition {
  id: string;
  section: 'pdf' | 'document' | 'utilities';
  title: string;
  description: string;
  icon: string;
}
