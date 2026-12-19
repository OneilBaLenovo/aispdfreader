import type { LucideIcon } from 'lucide-react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  AudioLines,
  Bookmark,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  Clock,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  File,
  FileArchive,
  Files,
  FileText,
  FileUp,
  Folder,
  FolderInput,
  FolderOpen,
  FolderX,
  GalleryHorizontal,
  Hand,
  HardDrive,
  Headphones,
  Highlighter,
  Home,
  Image,
  ImagePlus,
  Info,
  Lasso,
  LayoutGrid,
  Library,
  List,
  ListChecks,
  Menu,
  Merge,
  MessageSquareText,
  Minimize2,
  Moon,
  MoreVertical,
  Pause,
  Pencil,
  PencilLine,
  PenTool,
  Play,
  Plus,
  Presentation,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Settings,
  Share2,
  Sheet,
  Split,
  Stamp,
  Star,
  Sun,
  Trash2,
  Type,
  Undo2,
  Video,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  add: Plus,
  add_a_photo: Camera,
  add_photo_alternate: ImagePlus,
  arrow_back: ArrowLeft,
  arrow_downward: ArrowDown,
  arrow_forward: ArrowRight,
  arrow_upward: ArrowUp,
  bookmark: Bookmark,
  bookmark_border: Bookmark,
  branding_watermark: Stamp,
  call_merge: Merge,
  call_split: Split,
  check: Check,
  check_circle: CheckCircle2,
  checklist: ListChecks,
  chevron_left: ChevronLeft,
  chevron_right: ChevronRight,
  close: X,
  collections_bookmark: Library,
  compress: Minimize2,
  content_copy: Copy,
  dark_mode: Moon,
  delete: Trash2,
  delete_forever: Trash2,
  delete_outline: Trash2,
  description: FileText,
  download: Download,
  draft: File,
  drive_file_move: FolderInput,
  drive_file_rename_outline: PencilLine,
  edit: Pencil,
  expand_less: ChevronUp,
  expand_more: ChevronDown,
  file_copy: Files,
  file_download: Download,
  folder: Folder,
  folder_off: FolderX,
  folder_open: FolderOpen,
  folder_zip: FileArchive,
  graphic_eq: AudioLines,
  grid_view: LayoutGrid,
  handyman: Wrench,
  hard_drive: HardDrive,
  headphones: Headphones,
  help: CircleHelp,
  home: Home,
  image: Image,
  info: Info,
  ink_eraser: Eraser,
  ink_highlighter: Highlighter,
  lasso_select: Lasso,
  light_mode: Sun,
  menu: Menu,
  menu_book: BookOpen,
  more_vert: MoreVertical,
  open_in_new: ExternalLink,
  pan_tool: Hand,
  pause: Pause,
  photo_camera: Camera,
  photo_size_select_large: ZoomIn,
  photo_size_select_small: ZoomOut,
  picture_as_pdf: FileText,
  play_arrow: Play,
  redo: Redo2,
  reorder: ArrowUpDown,
  restart_alt: RotateCcw,
  rotate_right: RotateCw,
  schedule: Clock,
  search: Search,
  settings: Settings,
  share: Share2,
  slideshow: Presentation,
  sort: ArrowUpDown,
  speaker_notes: MessageSquareText,
  star: Star,
  stylus_note: PenTool,
  sync_alt: ArrowLeftRight,
  table_chart: Sheet,
  text_snippet: FileText,
  title: Type,
  undo: Undo2,
  upload_file: FileUp,
  videocam: Video,
  view_carousel: GalleryHorizontal,
  view_list: List,
};

const SOLID_FILL_ICONS = new Set(['star', 'bookmark', 'folder', 'play_arrow', 'pause']);

function SkipTenIcon({
  direction,
  size,
  className,
}: {
  direction: 'back' | 'forward';
  size: number;
  className: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
      aria-hidden="true"
    >
      {direction === 'back' ? (
        <>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </>
      ) : (
        <>
          <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
          <path d="M21 3v5h-5" />
        </>
      )}
      <text
        x="12"
        y="15.2"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        fontSize="7.5"
        fontWeight="700"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        10
      </text>
    </svg>
  );
}

/**
 * Fully offline-bundled vector icon component backed by inline SVGs (lucide-react).
 * Works with zero network access and never depends on external icon font CDNs.
 */
export function Icon({
  name,
  className = '',
  filled = false,
  size = 20,
}: {
  name: string;
  className?: string;
  filled?: boolean;
  size?: number;
}) {
  if (name === 'replay_10') {
    return <SkipTenIcon direction="back" size={size} className={className} />;
  }
  if (name === 'forward_10') {
    return <SkipTenIcon direction="forward" size={size} className={className} />;
  }

  const LucideComponent = ICON_MAP[name] || File;
  const useSolidFill = filled && SOLID_FILL_ICONS.has(name);

  return (
    <LucideComponent
      size={size}
      strokeWidth={filled && !useSolidFill ? 2.25 : 1.85}
      fill={useSolidFill ? 'currentColor' : 'none'}
      className={`inline-block shrink-0 ${className}`}
      aria-hidden="true"
    />
  );
}
