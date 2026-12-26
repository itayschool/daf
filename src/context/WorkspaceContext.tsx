import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BUILTIN_REFERENCES,
  addBookWithBinary,
  computeContentHash,
  emptyTrashPermanently,
  ensureShelfExists,
  findDuplicateBook,
  isQuotaError,
  libraryDb,
  migrateLegacyJotItDB,
  permanentlyDeleteBook,
  updateBookMeta,
} from '../db/libraryDb';
import { BUILTIN_BUTTON_CATALOG, resolveBuiltinButton } from '../data/buttonCatalog';
import { THEME_PRESETS, resolveThemeId } from '../data/themes';
import { getCopy } from '../i18n/translations';
import { matchesShortcutEvent, validateSafeButtonAction } from '../services/buttonActions';
import type { CasioMode } from '../services/casio/casioEngine';
import {
  DEFAULT_CALCULATOR_COLOR,
  clampNumber,
  computeGlassVars,
  getUiFontStacks,
} from '../services/glassTheme';
import { inspectPdfMetadata } from '../services/pdfService';
import { computeNextAssociatedIds, isSafeHttpUrl } from '../services/referenceIsolation';
import {
  getWallpaperUrlForResolution,
  purgeOtherWallpaperResolutions,
} from '../services/wallpaperUtils';
import type {
  ActiveRoute,
  BookMeta,
  FloatingCalculatorWindowState,
  Language,
  LibraryFilter,
  ReaderCommandId,
  SafeButtonAction,
  ShelfRecord,
  ThemePreset,
  ToastMessage,
  WorkspacePreferences,
} from '../types/library';

const PREFS_STORAGE_KEY = 'daf_workspace_prefs_v1';
const CALC_WIN_STORAGE_KEY = 'daf_calc_window_v1';

const DEFAULT_PREFERENCES: WorkspacePreferences = {
  language: 'he',
  themeId: 'obsidian-glass',
  customThemes: [],
  glassIntensity: 'clear',
  surfaceOpacity: 60,
  cornerStyle: 'squircle',
  tileStyle: 'glass',
  accentOverride: '',
  wallpaperId: './wallpapers/Blue and Purple Dark.png',
  wallpaperAssetId: undefined,
  wallpaperResolution: '1080p',
  wallpaperBlur: 0,
  wallpaperDim: 0,
  buttonBlur: 18,
  buttonDim: 26,
  uiFont: 'default',
  calculatorColor: DEFAULT_CALCULATOR_COLOR,
  splashEnabled: true,
  splashDurationMs: 1000,
  fontScale: 'default',
  floatingChrome: true,
  paperFilter: 'original',
  viewMode: 'grid',
  density: 'comfortable',
  sortBy: 'recent',
  reduceMotion: false,
  splitRatio: 0.6,
  defaultZoom: 1,
  showContinueStrip: true,
  pdfLayoutMode: 'continuous',
  spreadShowCover: true,
  readingRulerEnabled: false,
  readingRulerHeight: 72,
  docxFontStyle: 'sans',
  docxFontSize: 16,
  docxWidth: 'medium',
  docxLineHeight: 'relaxed',
  docxBionicReading: false,
  buttonOverrides: {},
  customButtons: [],
};

const DEFAULT_CALC_WINDOW: FloatingCalculatorWindowState = {
  open: false,
  minimized: false,
  maximized: false,
  x: 32,
  y: 72,
  width: 392,
  height: 656,
};

function loadPreferences(): WorkspacePreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<WorkspacePreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      themeId: resolveThemeId(parsed.themeId || DEFAULT_PREFERENCES.themeId),
      customThemes: Array.isArray(parsed.customThemes) ? parsed.customThemes : [],
      glassIntensity:
        parsed.glassIntensity === 'clear' ||
        parsed.glassIntensity === 'subtle' ||
        parsed.glassIntensity === 'balanced' ||
        parsed.glassIntensity === 'frosted'
          ? parsed.glassIntensity
          : 'clear',
      surfaceOpacity: clampNumber(parsed.surfaceOpacity, 45, 96, 60),
      cornerStyle:
        parsed.cornerStyle === 'sharp' ||
        parsed.cornerStyle === 'rounded' ||
        parsed.cornerStyle === 'squircle'
          ? parsed.cornerStyle
          : 'squircle',
      tileStyle:
        parsed.tileStyle === 'glass' ||
        parsed.tileStyle === 'soft' ||
        parsed.tileStyle === 'outlined'
          ? parsed.tileStyle
          : 'glass',
      accentOverride: typeof parsed.accentOverride === 'string' ? parsed.accentOverride : '',
      wallpaperId: typeof parsed.wallpaperId === 'string' ? parsed.wallpaperId : '',
      wallpaperAssetId: typeof parsed.wallpaperAssetId === 'string' ? parsed.wallpaperAssetId : undefined,
      wallpaperResolution:
        parsed.wallpaperResolution === '720p' ||
        parsed.wallpaperResolution === '1080p' ||
        parsed.wallpaperResolution === '1440p' ||
        parsed.wallpaperResolution === '4k'
          ? parsed.wallpaperResolution
          : '1080p',
      wallpaperBlur: clampNumber(parsed.wallpaperBlur, 0, 24, 0),
      wallpaperDim: clampNumber(parsed.wallpaperDim, 0, 85, 0),
      buttonBlur: clampNumber(
        typeof parsed.buttonBlur === 'number' ? parsed.buttonBlur : parsed.wallpaperBlur,
        0,
        40,
        18
      ),
      buttonDim: clampNumber(
        typeof parsed.buttonDim === 'number' ? parsed.buttonDim : parsed.wallpaperDim,
        0,
        85,
        26
      ),
      uiFont:
        parsed.uiFont === 'default' ||
        parsed.uiFont === 'inter' ||
        parsed.uiFont === 'heebo' ||
        parsed.uiFont === 'assistant' ||
        parsed.uiFont === 'rubik' ||
        parsed.uiFont === 'ibm-plex' ||
        parsed.uiFont === 'serif' ||
        parsed.uiFont === 'mono'
          ? parsed.uiFont
          : 'default',
      calculatorColor:
        typeof parsed.calculatorColor === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(parsed.calculatorColor.trim())
          ? parsed.calculatorColor.trim()
          : DEFAULT_CALCULATOR_COLOR,
      splashEnabled: typeof parsed.splashEnabled === 'boolean' ? parsed.splashEnabled : true,
      splashDurationMs: clampNumber(parsed.splashDurationMs, 400, 4000, 1000),
      fontScale:
        parsed.fontScale === 'compact' ||
        parsed.fontScale === 'default' ||
        parsed.fontScale === 'comfortable'
          ? parsed.fontScale
          : 'default',
      floatingChrome: typeof parsed.floatingChrome === 'boolean' ? parsed.floatingChrome : true,
      pdfLayoutMode:
        parsed.pdfLayoutMode === 'single' ||
        parsed.pdfLayoutMode === 'spread' ||
        parsed.pdfLayoutMode === 'continuous'
          ? parsed.pdfLayoutMode
          : 'continuous',
      spreadShowCover: typeof parsed.spreadShowCover === 'boolean' ? parsed.spreadShowCover : true,
      readingRulerEnabled: Boolean(parsed.readingRulerEnabled),
      readingRulerHeight:
        typeof parsed.readingRulerHeight === 'number' && Number.isFinite(parsed.readingRulerHeight)
          ? Math.max(36, Math.min(180, parsed.readingRulerHeight))
          : 72,
      docxFontStyle: parsed.docxFontStyle === 'serif' ? 'serif' : 'sans',
      docxFontSize:
        typeof parsed.docxFontSize === 'number' && Number.isFinite(parsed.docxFontSize)
          ? Math.max(13, Math.min(24, parsed.docxFontSize))
          : 16,
      docxWidth:
        parsed.docxWidth === 'narrow' || parsed.docxWidth === 'wide' ? parsed.docxWidth : 'medium',
      docxLineHeight:
        parsed.docxLineHeight === 'compact' || parsed.docxLineHeight === 'normal'
          ? parsed.docxLineHeight
          : 'relaxed',
      docxBionicReading: Boolean(parsed.docxBionicReading),
      buttonOverrides:
        parsed.buttonOverrides && typeof parsed.buttonOverrides === 'object'
          ? parsed.buttonOverrides
          : {},
      customButtons: Array.isArray(parsed.customButtons) ? parsed.customButtons : [],
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function loadCalculatorWindow(): FloatingCalculatorWindowState {
  try {
    const raw = localStorage.getItem(CALC_WIN_STORAGE_KEY);
    if (!raw) return DEFAULT_CALC_WINDOW;
    const parsed = JSON.parse(raw) as Partial<FloatingCalculatorWindowState>;
    return {
      open: Boolean(parsed.open),
      minimized: Boolean(parsed.minimized),
      maximized: Boolean(parsed.maximized),
      x: typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : 32,
      y: typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : 72,
      width:
        typeof parsed.width === 'number' && Number.isFinite(parsed.width)
          ? Math.max(320, Math.min(720, parsed.width))
          : 392,
      height:
        typeof parsed.height === 'number' && Number.isFinite(parsed.height)
          ? Math.max(470, Math.min(860, parsed.height))
          : 656,
    };
  } catch {
    return DEFAULT_CALC_WINDOW;
  }
}

export interface CalcLaunchCommand {
  nonce: number;
  mode?: CasioMode;
  expression?: string;
}

export type ReaderActionHandler = (
  action:
    | { type: 'reader_command'; command: ReaderCommandId }
    | { type: 'open_tiktek'; url?: string }
    | { type: 'open_reference'; catalogId: string }
    | { type: 'open_url'; url: string; target: 'panel' | 'tab' }
) => void;

interface WorkspaceContextValue {
  preferences: WorkspacePreferences;
  updatePreferences: (patch: Partial<WorkspacePreferences>) => void;
  toggleLanguage: () => void;
  allThemes: ThemePreset[];
  activeTheme: ThemePreset;
  resolvedWallpaperUrl: string | undefined;
  copy: ReturnType<typeof getCopy>;
  route: ActiveRoute;
  setRoute: (route: ActiveRoute) => void;
  openBookReader: (bookId: number) => void;
  filter: LibraryFilter;
  setFilter: (filter: LibraryFilter) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  books: BookMeta[];
  shelves: ShelfRecord[];
  isLoadingLibrary: boolean;
  refreshLibrary: () => Promise<void>;
  patchBookInState: (bookId: number, patch: Partial<BookMeta>) => void;
  importFiles: (files: FileList | File[]) => Promise<void>;
  isImporting: boolean;
  toggleFavorite: (book: BookMeta) => Promise<void>;
  renameBook: (bookId: number, newName: string) => Promise<void>;
  assignShelf: (bookId: number, shelf: string) => Promise<void>;
  updateTags: (bookId: number, tags: string[]) => Promise<void>;
  associateReferenceBook: (bookId: number, refBookId: number) => Promise<void>;
  dissociateReferenceBook: (bookId: number, refBookId: number) => Promise<void>;
  saveBookTiktekUrl: (bookId: number, url: string | undefined) => Promise<void>;
  createShelf: (name: string) => Promise<void>;
  trashBook: (bookId: number) => Promise<void>;
  restoreBook: (bookId: number) => Promise<void>;
  deleteBookForever: (bookId: number) => Promise<void>;
  emptyTrash: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  shortcutsModalOpen: boolean;
  setShortcutsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  builtinRefModal: { url: string; title: string; isExternalWeb?: boolean } | null;
  setBuiltinRefModal: React.Dispatch<
    React.SetStateAction<{ url: string; title: string; isExternalWeb?: boolean } | null>
  >;
  calculatorWindow: FloatingCalculatorWindowState;
  updateCalculatorWindow: (patch: Partial<FloatingCalculatorWindowState>) => void;
  openCalculator: (opts?: { mode?: CasioMode; expression?: string }) => void;
  closeCalculator: () => void;
  toggleCalculator: () => void;
  calcLaunchCommand: CalcLaunchCommand | null;
  clearCalcLaunchCommand: () => void;
  executeSafeAction: (action: SafeButtonAction, contextBook?: BookMeta) => void;
  registerReaderActionHandler: (handler: ReaderActionHandler | null) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preferences, setPreferences] = useState<WorkspacePreferences>(() => loadPreferences());
  const [route, setRoute] = useState<ActiveRoute>({ view: 'library' });
  const [filter, setFilter] = useState<LibraryFilter>({ kind: 'all' });
  const [searchQuery, setSearchQuery] = useState('');
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [shelves, setShelves] = useState<ShelfRecord[]>([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [builtinRefModal, setBuiltinRefModal] = useState<{
    url: string;
    title: string;
    isExternalWeb?: boolean;
  } | null>(null);
  const [calculatorWindow, setCalculatorWindow] = useState<FloatingCalculatorWindowState>(() =>
    loadCalculatorWindow()
  );
  const [calcLaunchCommand, setCalcLaunchCommand] = useState<CalcLaunchCommand | null>(null);
  const [resolvedAssetWallpaperUrl, setResolvedAssetWallpaperUrl] = useState<string | undefined>(
    undefined
  );

  const readerHandlerRef = useRef<ReaderActionHandler | null>(null);

  const copy = useMemo(() => getCopy(preferences.language), [preferences.language]);

  const allThemes = useMemo(
    () => [...THEME_PRESETS, ...preferences.customThemes],
    [preferences.customThemes]
  );

  const activeTheme = useMemo(() => {
    const resolvedId = resolveThemeId(preferences.themeId);
    return allThemes.find((t) => t.id === resolvedId) ?? THEME_PRESETS[0];
  }, [allThemes, preferences.themeId]);

  const effectiveWallpaperAssetId = preferences.wallpaperAssetId ?? (preferences.wallpaperId ? undefined : activeTheme.wallpaperAssetId);

  // Resolve custom IndexedDB wallpaper blob URLs cleanly without keeping base64 in localStorage
  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;

    if (!effectiveWallpaperAssetId) {
      setResolvedAssetWallpaperUrl(undefined);
      return;
    }

    libraryDb.assets
      .get(effectiveWallpaperAssetId)
      .then((asset) => {
        if (!active || !asset?.blob) return;
        objectUrl = URL.createObjectURL(asset.blob);
        setResolvedAssetWallpaperUrl(objectUrl);
      })
      .catch(() => undefined);

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [effectiveWallpaperAssetId]);

  const rawBundledWallpaper = preferences.wallpaperId || activeTheme.wallpaper || '';
  const resolvedWallpaperUrl =
    resolvedAssetWallpaperUrl ??
    (rawBundledWallpaper
      ? rawBundledWallpaper.startsWith('data:') ||
        rawBundledWallpaper.startsWith('blob:') ||
        rawBundledWallpaper.startsWith('http')
        ? rawBundledWallpaper
        : getWallpaperUrlForResolution(rawBundledWallpaper, preferences.wallpaperResolution)
      : undefined);

  // Purge stale resolution entries from Cache Storage whenever resolution tier changes
  useEffect(() => {
    void purgeOtherWallpaperResolutions(preferences.wallpaperResolution);
  }, [preferences.wallpaperResolution]);

  const pushToast = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updatePreferences = useCallback((patch: Partial<WorkspacePreferences>) => {
    setPreferences((prev) => {
      const next: WorkspacePreferences = {
        ...prev,
        ...patch,
        themeId: resolveThemeId(patch.themeId ?? prev.themeId),
      };
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore private browsing storage restrictions
      }
      return next;
    });
  }, []);

  const toggleLanguage = useCallback(() => {
    setPreferences((prev) => {
      const nextLang: Language = prev.language === 'he' ? 'en' : 'he';
      const next = { ...prev, language: nextLang };
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const updateCalculatorWindow = useCallback(
    (patch: Partial<FloatingCalculatorWindowState>) => {
      setCalculatorWindow((prev) => {
        const next = { ...prev, ...patch };
        try {
          localStorage.setItem(CALC_WIN_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
    },
    []
  );

  const openCalculator = useCallback(
    (opts?: { mode?: CasioMode; expression?: string }) => {
      updateCalculatorWindow({ open: true, minimized: false });
      if (opts?.mode || opts?.expression) {
        setCalcLaunchCommand({
          nonce: Date.now(),
          mode: opts.mode,
          expression: opts.expression,
        });
      }
    },
    [updateCalculatorWindow]
  );

  const closeCalculator = useCallback(() => {
    updateCalculatorWindow({ open: false, minimized: false });
  }, [updateCalculatorWindow]);

  const toggleCalculator = useCallback(() => {
    setCalculatorWindow((prev) => {
      const next =
        prev.open && !prev.minimized
          ? { ...prev, open: false }
          : { ...prev, open: true, minimized: false };
      try {
        localStorage.setItem(CALC_WIN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const clearCalcLaunchCommand = useCallback(() => setCalcLaunchCommand(null), []);

  // Apply RTL/LTR, theme CSS custom properties, Liquid Glass optical variables, dark class, and reduce-motion
  useEffect(() => {
    const html = document.documentElement;
    html.lang = preferences.language;
    html.dir = preferences.language === 'he' ? 'rtl' : 'ltr';
    html.classList.toggle('dark', activeTheme.tokens.isDark);
    html.classList.toggle('reduce-motion', preferences.reduceMotion);
    html.classList.toggle('tile-style-soft', preferences.tileStyle === 'soft');
    html.classList.toggle('tile-style-outlined', preferences.tileStyle === 'outlined');
    html.style.colorScheme = activeTheme.tokens.isDark ? 'dark' : 'light';

    const t = activeTheme.tokens;
    const g = computeGlassVars(activeTheme, preferences);

    html.style.setProperty('--bg-canvas', t.bgCanvas);
    html.style.setProperty('--bg-surface', t.bgSurface);
    html.style.setProperty('--bg-subtle', t.bgSubtle);
    html.style.setProperty('--border-hairline', t.borderHairline);
    html.style.setProperty('--text-primary', t.textPrimary);
    html.style.setProperty('--text-secondary', t.textSecondary);
    html.style.setProperty('--text-muted', t.textMuted);

    html.style.setProperty('--accent-primary', g.accentPrimary);
    html.style.setProperty('--accent-text', g.accentText);
    html.style.setProperty('--accent-soft', g.accentSoft);
    html.style.setProperty('--accent-glow', g.accentGlow);

    html.style.setProperty('--glass-blur', g.glassBlur);
    html.style.setProperty('--glass-saturate', g.glassSaturate);
    html.style.setProperty('--btn-dim-bg', g.btnDimBg);
    html.style.setProperty('--surface-alpha', g.surfaceAlpha);
    html.style.setProperty('--surface-strong-alpha', g.surfaceStrongAlpha);
    html.style.setProperty('--tile-alpha', g.tileAlpha);
    html.style.setProperty('--border-alpha', g.borderAlpha);
    html.style.setProperty('--specular-alpha', g.specularAlpha);

    const fontStacks = getUiFontStacks(preferences.uiFont);
    html.style.setProperty('--font-sans', fontStacks.sans);
    html.style.setProperty('--font-display', fontStacks.display);

    html.style.setProperty('--radius-panel', g.radiusPanel);
    html.style.setProperty('--radius-tile', g.radiusTile);
    html.style.setProperty('--radius-card', g.radiusCard);
    html.style.setProperty('--radius-input', g.radiusInput);
    html.style.setProperty('--radius-inner', g.radiusInner);

    html.style.setProperty('--ui-font-size', g.fontScale);
    html.style.setProperty('--mesh-a', g.meshA);
    html.style.setProperty('--mesh-b', g.meshB);
    html.style.setProperty('--mesh-c', g.meshC);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', t.bgCanvas);
    }
  }, [
    preferences.language,
    preferences.reduceMotion,
    preferences.glassIntensity,
    preferences.surfaceOpacity,
    preferences.buttonBlur,
    preferences.buttonDim,
    preferences.uiFont,
    preferences.cornerStyle,
    preferences.tileStyle,
    preferences.accentOverride,
    preferences.fontScale,
    activeTheme,
  ]);

  const refreshLibrary = useCallback(async () => {
    try {
      const [metaRows, shelfRows] = await Promise.all([
        libraryDb.bookMeta.toArray(),
        libraryDb.shelves.orderBy('name').toArray(),
      ]);
      setBooks(metaRows);
      setShelves(shelfRows);
    } finally {
      setIsLoadingLibrary(false);
    }
  }, []);

  const patchBookInState = useCallback((bookId: number, patch: Partial<BookMeta>) => {
    setBooks((prev) => prev.map((b) => (b.id === bookId ? { ...b, ...patch } : b)));
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await migrateLegacyJotItDB();
      if (active) {
        await refreshLibrary();
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshLibrary]);

  const openBookReader = useCallback((bookId: number) => {
    const now = Date.now();
    setRoute({ view: 'reader', bookId });
    void updateBookMeta(bookId, { lastOpenedAtMs: now }).then(() => {
      setBooks((prev) =>
        prev.map((b) => (b.id === bookId ? { ...b, lastOpenedAtMs: now } : b))
      );
    });
  }, []);

  const importFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setIsImporting(true);
      try {
        for (const file of files) {
          const lowerName = file.name.toLowerCase();
          const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
          const isDocx =
            file.type ===
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
            lowerName.endsWith('.docx');

          if (!isPdf && !isDocx) {
            pushToast(copy.importError, 'error');
            continue;
          }

          const baseTitle = file.name.replace(/\.(pdf|docx)$/i, '').trim() || file.name;

          try {
            const buffer = await file.arrayBuffer();
            const hash = await computeContentHash(buffer);
            const existing = await findDuplicateBook(hash);
            if (existing) {
              pushToast(copy.duplicateWarning(existing.displayName || existing.title), 'warning');
              continue;
            }

            if (isPdf) {
              const { pageCount, thumbBlob } = await inspectPdfMetadata(buffer);
              await addBookWithBinary({
                title: baseTitle,
                contentType: 'pdf',
                data: buffer,
                pageCount,
                byteSize: buffer.byteLength,
                contentHash: hash,
                thumbBlob,
                shelf: filter.kind === 'shelf' ? filter.shelf : '',
              });
            } else {
              const { parseDocxBuffer } = await import('../services/docxService');
              const parsed = await parseDocxBuffer(buffer);
              await addBookWithBinary({
                title: baseTitle,
                contentType: 'docx',
                data: null,
                html: parsed.html,
                headings: parsed.headings,
                pageCount: parsed.estimatedPages,
                byteSize: new Blob([parsed.html]).size,
                contentHash: hash,
                shelf: filter.kind === 'shelf' ? filter.shelf : '',
              });
            }

            pushToast(copy.importSuccess(baseTitle), 'success');
          } catch (err) {
            if (isQuotaError(err)) {
              pushToast(copy.storageWarningHigh, 'error');
            } else {
              pushToast(copy.importError, 'error');
            }
          }
        }
        await refreshLibrary();
      } finally {
        setIsImporting(false);
      }
    },
    [copy, filter, pushToast, refreshLibrary]
  );

  const toggleFavorite = useCallback(
    async (book: BookMeta) => {
      if (typeof book.id !== 'number') return;
      await updateBookMeta(book.id, { favorite: !book.favorite });
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const renameBook = useCallback(
    async (bookId: number, newName: string) => {
      const clean = newName.trim();
      if (!clean) return;
      await updateBookMeta(bookId, { displayName: clean });
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const assignShelf = useCallback(
    async (bookId: number, shelf: string) => {
      const clean = shelf.trim();
      if (clean) {
        await ensureShelfExists(clean);
      }
      await updateBookMeta(bookId, { shelf: clean });
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const updateTags = useCallback(
    async (bookId: number, tags: string[]) => {
      const cleaned = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)));
      await updateBookMeta(bookId, { tags: cleaned });
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const associateReferenceBook = useCallback(
    async (bookId: number, refBookId: number) => {
      const current = books.find((b) => b.id === bookId);
      const nextIds = computeNextAssociatedIds(
        current?.associatedReferenceIds,
        refBookId,
        bookId,
        'link'
      );
      await updateBookMeta(bookId, { associatedReferenceIds: nextIds });
      patchBookInState(bookId, { associatedReferenceIds: nextIds });
    },
    [books, patchBookInState]
  );

  const dissociateReferenceBook = useCallback(
    async (bookId: number, refBookId: number) => {
      const current = books.find((b) => b.id === bookId);
      const nextIds = computeNextAssociatedIds(
        current?.associatedReferenceIds,
        refBookId,
        bookId,
        'unlink'
      );
      await updateBookMeta(bookId, { associatedReferenceIds: nextIds });
      patchBookInState(bookId, { associatedReferenceIds: nextIds });
    },
    [books, patchBookInState]
  );

  const saveBookTiktekUrl = useCallback(
    async (bookId: number, url: string | undefined) => {
      const clean = url?.trim();
      const nextVal = clean && isSafeHttpUrl(clean) ? clean : undefined;
      await updateBookMeta(bookId, { tiktekUrl: nextVal });
      patchBookInState(bookId, { tiktekUrl: nextVal });
    },
    [patchBookInState]
  );

  const createShelf = useCallback(
    async (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      await ensureShelfExists(clean);
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const trashBook = useCallback(
    async (bookId: number) => {
      await updateBookMeta(bookId, { deletedAt: Date.now() });
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const restoreBook = useCallback(
    async (bookId: number) => {
      await updateBookMeta(bookId, { deletedAt: null });
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const deleteBookForever = useCallback(
    async (bookId: number) => {
      await permanentlyDeleteBook(bookId);
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const emptyTrash = useCallback(async () => {
    await emptyTrashPermanently();
    await refreshLibrary();
  }, [refreshLibrary]);

  const registerReaderActionHandler = useCallback((handler: ReaderActionHandler | null) => {
    readerHandlerRef.current = handler;
  }, []);

  const executeSafeAction = useCallback(
    (action: SafeButtonAction, _contextBook?: BookMeta) => {
      const check = validateSafeButtonAction(action);
      if (!check.valid) {
        if (check.error) pushToast(check.error, 'error');
        return;
      }

      switch (action.type) {
        case 'navigate_view':
          setRoute(
            action.view === 'settings'
              ? { view: 'settings', tab: action.tab ?? 'appearance' }
              : { view: 'library' }
          );
          break;
        case 'open_calculator':
          openCalculator({ mode: action.mode, expression: action.expression });
          break;
        case 'open_book':
          openBookReader(action.bookId);
          break;
        case 'open_reference':
          if (route.view === 'reader' && readerHandlerRef.current) {
            readerHandlerRef.current({ type: 'open_reference', catalogId: action.catalogId });
          } else {
            const ref = BUILTIN_REFERENCES.find((r) => r.catalogId === action.catalogId);
            if (ref) {
              setBuiltinRefModal({
                url: ref.url,
                title: preferences.language === 'he' ? ref.titleHe : ref.titleEn,
              });
            }
          }
          break;
        case 'open_tiktek':
          if (route.view === 'reader' && readerHandlerRef.current) {
            readerHandlerRef.current({ type: 'open_tiktek', url: action.url });
          } else {
            setBuiltinRefModal({
              url: action.url || 'https://tiktek.com/il/heb-index.htm',
              title: copy.tiktek,
              isExternalWeb: true,
            });
          }
          break;
        case 'open_url':
          if (route.view === 'reader' && action.target === 'panel' && readerHandlerRef.current) {
            readerHandlerRef.current({
              type: 'open_url',
              url: action.url,
              target: action.target,
            });
          } else if (action.target === 'tab') {
            const link = document.createElement('a');
            link.href = action.url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            document.body.appendChild(link);
            link.click();
            link.remove();
          } else {
            setBuiltinRefModal({
              url: action.url,
              title: action.url,
              isExternalWeb: true,
            });
          }
          break;
        case 'reader_command':
          if (route.view === 'reader' && readerHandlerRef.current) {
            readerHandlerRef.current({ type: 'reader_command', command: action.command });
          }
          break;
        case 'app_command':
          if (action.command === 'toggle-language') toggleLanguage();
          else if (action.command === 'command-palette') setCommandPaletteOpen(true);
          else if (action.command === 'shortcuts') setShortcutsModalOpen(true);
          else if (action.command === 'cycle-theme') {
            const idx = allThemes.findIndex((t) => t.id === activeTheme.id);
            const next = allThemes[(idx + 1) % allThemes.length];
            if (next) updatePreferences({ themeId: next.id });
          }
          break;
      }
    },
    [
      activeTheme.id,
      allThemes,
      copy.tiktek,
      openBookReader,
      openCalculator,
      preferences.language,
      pushToast,
      route.view,
      toggleLanguage,
      updatePreferences,
    ]
  );

  // Global custom & builtin configurable keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (target?.closest('[data-casio-capture="true"]')) return;

      for (const btn of preferences.customButtons) {
        if (!btn.hidden && btn.shortcut && matchesShortcutEvent(e, btn.shortcut)) {
          e.preventDefault();
          executeSafeAction(btn.action);
          return;
        }
      }

      // Built-in button shortcuts (calculator, tiktek)
      const calcSpec = BUILTIN_BUTTON_CATALOG.find(
        (b) => b.id === (route.view === 'reader' ? 'rdr_calculator' : 'lib_calc')
      );
      if (calcSpec) {
        const resolvedCalc = resolveBuiltinButton(calcSpec, preferences.buttonOverrides);
        if (!resolvedCalc.hidden && matchesShortcutEvent(e, resolvedCalc.shortcut)) {
          e.preventDefault();
          toggleCalculator();
          return;
        }
      }

      if (route.view === 'reader') {
        const tiktekSpec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'rdr_tiktek');
        if (tiktekSpec) {
          const resolvedTiktek = resolveBuiltinButton(tiktekSpec, preferences.buttonOverrides);
          if (!resolvedTiktek.hidden && matchesShortcutEvent(e, resolvedTiktek.shortcut)) {
            e.preventDefault();
            executeSafeAction({ type: 'open_tiktek' });
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    executeSafeAction,
    preferences.buttonOverrides,
    preferences.customButtons,
    route.view,
    toggleCalculator,
  ]);

  const value: WorkspaceContextValue = {
    preferences,
    updatePreferences,
    toggleLanguage,
    allThemes,
    activeTheme,
    resolvedWallpaperUrl,
    copy,
    route,
    setRoute,
    openBookReader,
    filter,
    setFilter,
    searchQuery,
    setSearchQuery,
    books,
    shelves,
    isLoadingLibrary,
    refreshLibrary,
    patchBookInState,
    importFiles,
    isImporting,
    toggleFavorite,
    renameBook,
    assignShelf,
    updateTags,
    associateReferenceBook,
    dissociateReferenceBook,
    saveBookTiktekUrl,
    createShelf,
    trashBook,
    restoreBook,
    deleteBookForever,
    emptyTrash,
    toasts,
    pushToast,
    dismissToast,
    commandPaletteOpen,
    setCommandPaletteOpen,
    shortcutsModalOpen,
    setShortcutsModalOpen,
    builtinRefModal,
    setBuiltinRefModal,
    calculatorWindow,
    updateCalculatorWindow,
    openCalculator,
    closeCalculator,
    toggleCalculator,
    calcLaunchCommand,
    clearCalcLaunchCommand,
    executeSafeAction,
    registerReaderActionHandler,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
