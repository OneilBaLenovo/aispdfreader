import type {
  DocCategory,
  DocuraState,
  ToolDefinition,
} from '../types';

/** Known legacy seed IDs from older builds so they can be stripped cleanly without touching user files */
export const LEGACY_DEMO_DOC_IDS = new Set([
  'doc-q4-brief',
  'doc-grid-systems',
  'doc-fy27-budget',
  'doc-roadmap-2027',
  'doc-series-b',
  'doc-annual-report',
  'doc-design-audio',
  'doc-contract-signed',
  'doc-brand-assets',
  'doc-employment',
  'doc-tax-2026',
  'doc-contract-dup',
]);

export const LEGACY_DEMO_FOLDER_IDS = new Set(['folder-work', 'folder-finance']);
export const LEGACY_DEMO_COLLECTION_IDS = new Set([
  'col-q4-review',
  'col-reading-list',
  'col-legal-records',
  'col-tax-prep',
]);

export const CATEGORY_META: Record<
  DocCategory,
  {
    label: string;
    shortBadge: string;
    icon: string;
    bgClass: string;
    fgClass: string;
  }
> = {
  pdf: {
    label: 'PDF',
    shortBadge: 'PDF',
    icon: 'picture_as_pdf',
    bgClass: 'bg-doc-pdf-bg',
    fgClass: 'text-doc-pdf-fg',
  },
  word: {
    label: 'Word',
    shortBadge: 'DOC',
    icon: 'description',
    bgClass: 'bg-doc-word-bg',
    fgClass: 'text-doc-word-fg',
  },
  excel: {
    label: 'Excel',
    shortBadge: 'XLS',
    icon: 'table_chart',
    bgClass: 'bg-doc-excel-bg',
    fgClass: 'text-doc-excel-fg',
  },
  ppt: {
    label: 'PowerPoint',
    shortBadge: 'PPT',
    icon: 'slideshow',
    bgClass: 'bg-doc-ppt-bg',
    fgClass: 'text-doc-ppt-fg',
  },
  epub: {
    label: 'EPUB',
    shortBadge: 'EPUB',
    icon: 'menu_book',
    bgClass: 'bg-doc-epub-bg',
    fgClass: 'text-doc-epub-fg',
  },
  images: {
    label: 'Images',
    shortBadge: 'IMG',
    icon: 'image',
    bgClass: 'bg-doc-media-bg',
    fgClass: 'text-doc-media-fg',
  },
  audio: {
    label: 'Audio',
    shortBadge: 'AUD',
    icon: 'headphones',
    bgClass: 'bg-doc-media-bg',
    fgClass: 'text-doc-media-fg',
  },
  video: {
    label: 'Video',
    shortBadge: 'VID',
    icon: 'videocam',
    bgClass: 'bg-doc-media-bg',
    fgClass: 'text-doc-media-fg',
  },
  archives: {
    label: 'Archives',
    shortBadge: 'ZIP',
    icon: 'folder_zip',
    bgClass: 'bg-light-surface-container',
    fgClass: 'text-light-on-surface-variant',
  },
  other: {
    label: 'Other Files',
    shortBadge: 'FILE',
    icon: 'draft',
    bgClass: 'bg-light-surface-container',
    fgClass: 'text-light-on-surface-variant',
  },
};

export const INITIAL_STATE: DocuraState = {
  docs: [],
  folders: [],
  collections: [],
  bookmarks: [],
  annotations: {},
  recentHistoryIds: [],
  settings: {
    palmRejection: true,
    defaultZoom: 100,
    showPageNumbers: true,
    compactLists: false,
    autoSaveAnnotations: true,
    darkMode: false,
    userName: '',
    userAvatarUrl: undefined,
    onboarded: false,
  },
};

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  // PDF Tools
  {
    id: 'merge-pdf',
    section: 'pdf',
    title: 'Merge PDFs',
    description: 'Combine multiple documents into one PDF',
    icon: 'call_merge',
  },
  {
    id: 'split-pdf',
    section: 'pdf',
    title: 'Split PDF',
    description: 'Separate a document into page ranges',
    icon: 'call_split',
  },
  {
    id: 'compress-pdf',
    section: 'pdf',
    title: 'Compress PDF',
    description: 'Optimize PDF structure and strip extra metadata',
    icon: 'compress',
  },
  {
    id: 'rotate-pages',
    section: 'pdf',
    title: 'Rotate Pages',
    description: 'Rotate document pages and export updated PDF',
    icon: 'rotate_right',
  },
  {
    id: 'extract-pages',
    section: 'pdf',
    title: 'Extract Pages',
    description: 'Save selected pages as a new PDF',
    icon: 'file_copy',
  },
  {
    id: 'reorder-pages',
    section: 'pdf',
    title: 'Reorder Pages',
    description: 'Rearrange page sequence and export PDF',
    icon: 'reorder',
  },
  {
    id: 'add-watermark',
    section: 'pdf',
    title: 'Add Watermark',
    description: 'Stamp subtle text labels across all pages',
    icon: 'branding_watermark',
  },
  {
    id: 'convert-to-pdf',
    section: 'pdf',
    title: 'Convert to PDF',
    description: 'Turn Word, Excel, images, or text into PDF',
    icon: 'picture_as_pdf',
  },
  // Document Tools
  {
    id: 'file-converter',
    section: 'document',
    title: 'File Converter',
    description: 'Export files as PDF, TXT, HTML, MD, or XLSX',
    icon: 'sync_alt',
  },
  {
    id: 'image-to-pdf',
    section: 'document',
    title: 'Image to PDF',
    description: 'Assemble PNG, JPG, or WebP images into a PDF',
    icon: 'add_photo_alternate',
  },
  {
    id: 'text-export',
    section: 'document',
    title: 'Text Export',
    description: 'Extract plain UTF-8 text from documents',
    icon: 'text_snippet',
  },
  {
    id: 'doc-info',
    section: 'document',
    title: 'Document Information',
    description: 'Inspect metadata, checksum, and local storage status',
    icon: 'info',
  },
  // Utilities
  {
    id: 'storage-manager',
    section: 'utilities',
    title: 'Storage Manager',
    description: 'Inspect storage by type and clean up large files',
    icon: 'hard_drive',
  },
  {
    id: 'duplicate-finder',
    section: 'utilities',
    title: 'Duplicate File Finder',
    description: 'Detect identical SHA-256 files to reclaim space',
    icon: 'content_copy',
  },
  {
    id: 'archive-manager',
    section: 'utilities',
    title: 'Archive Manager',
    description: 'Create compressed ZIP archives from local files',
    icon: 'folder_zip',
  },
];

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function inferCategoryFromName(name: string): { category: DocCategory; ext: string } {
  const lower = name.toLowerCase();
  const extMatch = lower.match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1].toUpperCase() : 'FILE';

  if (ext === 'PDF') return { category: 'pdf', ext };
  if (['DOC', 'DOCX', 'RTF', 'ODT'].includes(ext)) return { category: 'word', ext };
  if (['XLS', 'XLSX', 'CSV', 'ODS'].includes(ext)) return { category: 'excel', ext };
  if (['PPT', 'PPTX', 'KEY', 'ODP'].includes(ext)) return { category: 'ppt', ext };
  if (['EPUB', 'MOBI', 'AZW3'].includes(ext)) return { category: 'epub', ext };
  if (['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'SVG', 'BMP'].includes(ext)) return { category: 'images', ext };
  if (['MP3', 'M4A', 'WAV', 'FLAC', 'OGG', 'AAC'].includes(ext)) return { category: 'audio', ext };
  if (['MP4', 'MOV', 'WEBM', 'MKV', 'M4V'].includes(ext)) return { category: 'video', ext };
  if (['ZIP', 'RAR', '7Z', 'TAR', 'GZ'].includes(ext)) return { category: 'archives', ext };
  return { category: 'other', ext };
}
