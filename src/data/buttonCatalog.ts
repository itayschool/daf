import type {
  BuiltinButtonOverride,
  ButtonIconSpec,
  ButtonShape,
  ButtonSize,
  ButtonZone,
  CustomButtonDef,
} from '../types/library';

export interface BuiltinButtonSpec {
  id: string;
  zone: ButtonZone;
  defaultLabelHe: string;
  defaultLabelEn: string;
  defaultIcon: ButtonIconSpec;
  defaultSize: ButtonSize;
  defaultShape: ButtonShape;
  defaultOrder: number;
  defaultShortcut?: string;
}

export const BUTTON_ZONE_LABELS: Record<ButtonZone, { he: string; en: string }> = {
  library_toolbar: { he: 'סרגל הספרייה', en: 'Library Toolbar' },
  book_card_menu: { he: 'תפריט כרטיס ספר', en: 'Book Card Menu' },
  reader_toolbar: { he: 'סרגל הקורא', en: 'Reader Toolbar' },
  reader_tools_menu: { he: 'תפריט כלים בקורא', en: 'Reader Tools Menu' },
};

export const LUCIDE_ICON_NAMES = [
  'BookOpen',
  'Calculator',
  'Download',
  'ExternalLink',
  'FileText',
  'FolderPlus',
  'Bookmark',
  'Highlighter',
  'Search',
  'ListTree',
  'Maximize2',
  'Minimize2',
  'Sparkles',
  'Compass',
  'Globe',
  'Sigma',
  'FunctionSquare',
  'Ruler',
  'Layers',
  'SunMoon',
  'Keyboard',
  'Star',
  'Pencil',
  'FolderInput',
  'Tag',
  'Trash2',
  'Upload',
  'ZoomIn',
  'ZoomOut',
  'Settings',
  'Palette',
  'Link2',
] as const;

export const BUILTIN_BUTTON_CATALOG: BuiltinButtonSpec[] = [
  // Library Toolbar
  {
    id: 'lib_new_shelf',
    zone: 'library_toolbar',
    defaultLabelHe: 'מדף חדש',
    defaultLabelEn: 'New Shelf',
    defaultIcon: { kind: 'lucide', name: 'FolderPlus' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 10,
  },
  {
    id: 'lib_calc',
    zone: 'library_toolbar',
    defaultLabelHe: 'מחשבון מדעי',
    defaultLabelEn: 'Scientific Calculator',
    defaultIcon: { kind: 'lucide', name: 'Calculator' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 20,
    defaultShortcut: 'Alt+C',
  },
  {
    id: 'lib_import',
    zone: 'library_toolbar',
    defaultLabelHe: 'הוספת מסמך',
    defaultLabelEn: 'Add Document',
    defaultIcon: { kind: 'lucide', name: 'Upload' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 30,
  },

  // Book Card Menu
  {
    id: 'card_rename',
    zone: 'book_card_menu',
    defaultLabelHe: 'שינוי שם',
    defaultLabelEn: 'Rename',
    defaultIcon: { kind: 'lucide', name: 'Pencil' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 10,
  },
  {
    id: 'card_shelf',
    zone: 'book_card_menu',
    defaultLabelHe: 'שיוך למדף',
    defaultLabelEn: 'Move to Shelf',
    defaultIcon: { kind: 'lucide', name: 'FolderInput' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 20,
  },
  {
    id: 'card_tags',
    zone: 'book_card_menu',
    defaultLabelHe: 'עריכת תגיות',
    defaultLabelEn: 'Edit Tags',
    defaultIcon: { kind: 'lucide', name: 'Tag' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 30,
  },
  {
    id: 'card_trash',
    zone: 'book_card_menu',
    defaultLabelHe: 'העברה לאשפה',
    defaultLabelEn: 'Move to Trash',
    defaultIcon: { kind: 'lucide', name: 'Trash2' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 40,
  },

  // Reader Toolbar
  {
    id: 'rdr_toc',
    zone: 'reader_toolbar',
    defaultLabelHe: 'תוכן עניינים',
    defaultLabelEn: 'Contents',
    defaultIcon: { kind: 'lucide', name: 'ListTree' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 10,
  },
  {
    id: 'rdr_search',
    zone: 'reader_toolbar',
    defaultLabelHe: 'חיפוש במסמך',
    defaultLabelEn: 'Search PDF',
    defaultIcon: { kind: 'lucide', name: 'Search' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 20,
  },
  {
    id: 'rdr_area_highlight',
    zone: 'reader_toolbar',
    defaultLabelHe: 'הדגשת אזור',
    defaultLabelEn: 'Area Highlight',
    defaultIcon: { kind: 'lucide', name: 'Layers' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 30,
  },
  {
    id: 'rdr_bookmark',
    zone: 'reader_toolbar',
    defaultLabelHe: 'סימניה',
    defaultLabelEn: 'Bookmark',
    defaultIcon: { kind: 'lucide', name: 'Bookmark' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 40,
  },
  {
    id: 'rdr_inspector',
    zone: 'reader_toolbar',
    defaultLabelHe: 'הערות וסימניות',
    defaultLabelEn: 'Notes & Marks',
    defaultIcon: { kind: 'lucide', name: 'Highlighter' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 50,
  },
  {
    id: 'rdr_calculator',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מחשבון',
    defaultLabelEn: 'Calculator',
    defaultIcon: { kind: 'lucide', name: 'Calculator' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 60,
    defaultShortcut: 'Alt+C',
  },
  {
    id: 'rdr_tiktek',
    zone: 'reader_toolbar',
    defaultLabelHe: 'טיק-טק (Tiktek)',
    defaultLabelEn: 'Tiktek',
    defaultIcon: { kind: 'glyph', text: 'T' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 70,
    defaultShortcut: 'Alt+T',
  },
  {
    id: 'rdr_download_page',
    zone: 'reader_toolbar',
    defaultLabelHe: 'הורדת עמוד כתמונה',
    defaultLabelEn: 'Download Page PNG',
    defaultIcon: { kind: 'lucide', name: 'Download' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 80,
  },
  {
    id: 'rdr_references',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מסמכי עזר',
    defaultLabelEn: 'References',
    defaultIcon: { kind: 'lucide', name: 'BookOpen' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 90,
  },
  {
    id: 'rdr_fullscreen',
    zone: 'reader_toolbar',
    defaultLabelHe: 'מסך מלא',
    defaultLabelEn: 'Fullscreen',
    defaultIcon: { kind: 'lucide', name: 'Maximize2' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 100,
  },

  // Reader Tools Overflow Menu
  {
    id: 'menu_paper_filter',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'מצב דף',
    defaultLabelEn: 'Paper Filter',
    defaultIcon: { kind: 'lucide', name: 'SunMoon' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 10,
  },
  {
    id: 'menu_fit_width',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'התאמה לרוחב',
    defaultLabelEn: 'Fit Width',
    defaultIcon: { kind: 'lucide', name: 'Maximize2' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 20,
  },
  {
    id: 'menu_fit_page',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'עמוד מלא',
    defaultLabelEn: 'Fit Page',
    defaultIcon: { kind: 'lucide', name: 'Minimize2' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 30,
  },
  {
    id: 'menu_download_page',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'הורדת עמוד נוכחי',
    defaultLabelEn: 'Download Current Page',
    defaultIcon: { kind: 'lucide', name: 'Download' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 40,
  },
  {
    id: 'menu_tiktek',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'פתיחת Tiktek',
    defaultLabelEn: 'Open Tiktek',
    defaultIcon: { kind: 'glyph', text: 'T' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 50,
  },
  {
    id: 'menu_shortcuts',
    zone: 'reader_tools_menu',
    defaultLabelHe: 'קיצורי מקלדת',
    defaultLabelEn: 'Keyboard Shortcuts',
    defaultIcon: { kind: 'lucide', name: 'Keyboard' },
    defaultSize: 'md',
    defaultShape: 'rounded',
    defaultOrder: 60,
  },
];

export interface ResolvedBuiltinButton {
  id: string;
  zone: ButtonZone;
  labelHe: string;
  labelEn: string;
  icon: ButtonIconSpec;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
  size: ButtonSize;
  shape: ButtonShape;
  order: number;
  hidden: boolean;
  group?: string;
  shortcut?: string;
}

export function resolveBuiltinButton(
  spec: BuiltinButtonSpec,
  overrides: Record<string, BuiltinButtonOverride> | undefined
): ResolvedBuiltinButton {
  const ov = overrides?.[spec.id];
  return {
    id: spec.id,
    zone: ov?.zone ?? spec.zone,
    labelHe: ov?.labelHe?.trim() || spec.defaultLabelHe,
    labelEn: ov?.labelEn?.trim() || spec.defaultLabelEn,
    icon: ov?.icon ?? spec.defaultIcon,
    bgColor: ov?.bgColor || undefined,
    textColor: ov?.textColor || undefined,
    borderColor: ov?.borderColor || undefined,
    size: ov?.size ?? spec.defaultSize,
    shape: ov?.shape ?? spec.defaultShape,
    order: typeof ov?.order === 'number' ? ov.order : spec.defaultOrder,
    hidden: Boolean(ov?.hidden),
    group: ov?.group,
    shortcut: ov?.shortcut !== undefined ? ov.shortcut : spec.defaultShortcut,
  };
}

export function getCustomButtonsForZone(
  customButtons: CustomButtonDef[] | undefined,
  zone: ButtonZone
): CustomButtonDef[] {
  return (customButtons ?? [])
    .filter((b) => b.zone === zone && !b.hidden)
    .sort((a, b) => a.order - b.order);
}
