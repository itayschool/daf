import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Calculator,
  ChevronDown,
  Columns2,
  EyeOff,
  FileText,
  Highlighter,
  Keyboard,
  MessageSquarePlus,
  Minimize2,
  MoreHorizontal,
  RotateCw,
  Ruler,
  ScrollText,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BUILTIN_BUTTON_CATALOG, getCustomButtonsForZone, resolveBuiltinButton } from '../../data/buttonCatalog';
import {
  BUILTIN_REFERENCES,
  deleteAnnotation,
  getPresetToc,
  libraryDb,
  saveAnnotation,
  updateAnnotation,
  updateBookMeta,
} from '../../db/libraryDb';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useContainerLayout } from '../../hooks/useContainerLayout';
import { buildAnnotationsMarkdown, triggerTextDownload } from '../../services/markdownExport';
import {
  disposePdfDocument,
  extractPdfOutline,
  loadPdfFromBuffer,
  renderPdfPageToPngBlob,
  type PdfSearchMatch,
} from '../../services/pdfService';
import {
  computeReadingPercent,
  stepRotation,
} from '../../services/readerUtils';
import {
  getExplicitlyAssociatedReferenceBooks,
  resolveTiktekUrl,
} from '../../services/referenceIsolation';
import type {
  AnnotationRecord,
  BookBinary,
  BookMeta,
  ButtonShape,
  ButtonSize,
  HighlightColor,
  NormalizedRect,
  PdfLayoutMode,
  PdfRotation,
  ReaderPaperFilter,
  TocItem,
} from '../../types/library';
import { ButtonIconGlyph, CustomButtonView } from '../common/CustomButtonRenderer';
import { DocxReaderView } from './DocxReaderView';
import { PdfVirtualCanvas, type ZoomMode } from './PdfVirtualCanvas';
import { ReaderInspectorDrawer } from './ReaderInspectorDrawer';
import { ReaderLeftDrawer, type LeftDrawerTab } from './ReaderLeftDrawer';
import { ReadingRulerOverlay } from './ReadingRulerOverlay';
import { SplitReferencePane, type ReferenceSource } from './SplitReferencePane';
import { StudyTimerPopover } from './StudyTimerPopover';

interface ReaderWorkspaceProps {
  bookId: number;
  initialBuiltinRef?: ReferenceSource | null;
}

const HIGHLIGHT_OPTIONS: Array<{ color: HighlightColor; hex: string }> = [
  { color: 'amber', hex: '#FACC15' },
  { color: 'mint', hex: '#34D399' },
  { color: 'sky', hex: '#38BDF8' },
  { color: 'rose', hex: '#FB7185' },
];

const BTN_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[32px] min-w-[32px] px-2 text-[11px]',
  md: 'min-h-[36px] min-w-[36px] px-2 text-xs',
  lg: 'min-h-[42px] min-w-[42px] px-3 text-sm',
};

const BTN_SHAPE_CLASSES: Record<ButtonShape, string> = {
  rounded: 'rounded-xl',
  square: 'rounded-md',
  compact: 'rounded-lg px-1.5',
};

export const ReaderWorkspace: React.FC<ReaderWorkspaceProps> = ({
  bookId,
  initialBuiltinRef = null,
}) => {
  const {
    books,
    preferences,
    updatePreferences,
    copy,
    setRoute,
    refreshLibrary,
    pushToast,
    calculatorWindow,
    toggleCalculator,
    setShortcutsModalOpen,
    executeSafeAction,
    registerReaderActionHandler,
  } = useWorkspace();

  const workspaceRef = useRef<HTMLDivElement>(null);
  const canvasStageRef = useRef<HTMLDivElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);
  const hydratedBookIdRef = useRef<number | null>(null);
  const layout = useContainerLayout(workspaceRef);

  const bookMeta: BookMeta | undefined = useMemo(
    () => books.find((b) => b.id === bookId),
    [books, bookId]
  );

  const [binary, setBinary] = useState<BookBinary | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [extractedOutline, setExtractedOutline] = useState<TocItem[]>([]);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [docError, setDocError] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-width');
  const [customScale, setCustomScale] = useState(preferences.defaultZoom || 1);
  const [effectiveScale, setEffectiveScale] = useState(1);
  const [rotationOffset, setRotationOffset] = useState<PdfRotation>(0);
  const [focusMode, setFocusMode] = useState(false);
  const [jumpRequest, setJumpRequest] = useState<{ page: number; nonce: number } | null>(null);
  const [docxHeadingJump, setDocxHeadingJump] = useState<{ id: string; nonce: number } | null>(
    null
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Left drawer & Right tool pane
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [leftTab, setLeftTab] = useState<LeftDrawerTab>('toc');
  const [rightTool, setRightTool] = useState<'none' | 'inspector' | 'reference'>(
    initialBuiltinRef ? 'reference' : 'none'
  );
  const [referenceSource, setReferenceSource] = useState<ReferenceSource>(
    initialBuiltinRef ?? {
      kind: 'builtin',
      catalogId: BUILTIN_REFERENCES[0].catalogId,
      url: BUILTIN_REFERENCES[0].url,
      title:
        preferences.language === 'he'
          ? BUILTIN_REFERENCES[0].titleHe
          : BUILTIN_REFERENCES[0].titleEn,
    }
  );
  const [overflowOpen, setOverflowOpen] = useState(false);

  // Annotations & Dual Selection/Area modes
  const [annotations, setAnnotations] = useState<AnnotationRecord[]>([]);
  const [annotationMode, setAnnotationMode] = useState<'select' | 'area'>('select');
  const [activeAreaColor, setActiveAreaColor] = useState<HighlightColor>('amber');
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<number | null>(null);

  const [pendingSelection, setPendingSelection] = useState<{
    page: number;
    text: string;
    rects: NormalizedRect[];
    anchorClientX: number;
    anchorClientY: number;
  } | null>(null);
  const [pendingNoteMode, setPendingNoteMode] = useState(false);
  const [pendingNoteDraft, setPendingNoteDraft] = useState('');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchTarget, setActiveSearchTarget] = useState<{
    page: number;
    matchIndexInPage: number;
  } | null>(null);

  // Resizable split handle state
  const [isResizingSplit, setIsResizingSplit] = useState(false);

  // Sync fullscreen document state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Close overflow menu on outside pointerdown
  useEffect(() => {
    if (!overflowOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [overflowOpen]);

  // Reset book-scoped reference source when switching books
  useEffect(() => {
    if (referenceSource.kind === 'book') {
      const associated = getExplicitlyAssociatedReferenceBooks(bookMeta, books);
      if (!associated.some((b) => b.id === referenceSource.bookId)) {
        setReferenceSource({
          kind: 'builtin',
          catalogId: BUILTIN_REFERENCES[0].catalogId,
          url: BUILTIN_REFERENCES[0].url,
          title:
            preferences.language === 'he'
              ? BUILTIN_REFERENCES[0].titleHe
              : BUILTIN_REFERENCES[0].titleEn,
        });
      }
    } else if (referenceSource.kind === 'tiktek') {
      setReferenceSource({
        kind: 'tiktek',
        url: resolveTiktekUrl(bookMeta),
        title: copy.tiktek,
      });
    }
  }, [bookId, bookMeta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load binary, PDF proxy, outline, and annotations for bookId
  useEffect(() => {
    let cancelled = false;
    let activePdf: PDFDocumentProxy | null = null;
    hydratedBookIdRef.current = null;
    setLoadingDoc(true);
    setDocError('');
    setPdf(null);
    setBinary(null);
    setExtractedOutline([]);
    setRotationOffset(0);

    (async () => {
      try {
        const [bin, annRows, meta] = await Promise.all([
          libraryDb.books.get(bookId),
          libraryDb.annotations.where('bookId').equals(bookId).toArray(),
          libraryDb.bookMeta.get(bookId),
        ]);
        if (cancelled) return;
        if (!bin || !meta) {
          setDocError(copy.importError);
          setLoadingDoc(false);
          return;
        }
        setBinary(bin);
        setAnnotations(annRows);
        const startPage = Math.max(1, meta.progressPage || 1);
        setCurrentPage(startPage);
        setPageInput(String(startPage));
        hydratedBookIdRef.current = bookId;

        if (meta.contentType === 'pdf' && bin.data) {
          const loadedPdf = await loadPdfFromBuffer(bin.data);
          if (cancelled) {
            await disposePdfDocument(loadedPdf);
            return;
          }
          activePdf = loadedPdf;
          setPdf(loadedPdf);
          if (meta.pageCount !== loadedPdf.numPages) {
            void updateBookMeta(bookId, { pageCount: loadedPdf.numPages });
          }
          const outline = await extractPdfOutline(loadedPdf);
          if (!cancelled) {
            setExtractedOutline(outline);
          }
        }
      } catch {
        if (!cancelled) setDocError(copy.importError);
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    })();

    return () => {
      cancelled = true;
      if (activePdf) {
        void disposePdfDocument(activePdf);
      }
    };
  }, [bookId, copy.importError]);

  // Debounced reading progress persistence (guarded against pre-hydration initial page=1 overwrite!)
  useEffect(() => {
    if (loadingDoc || hydratedBookIdRef.current !== bookId) return;
    setPageInput(String(currentPage));
    const timer = setTimeout(() => {
      void updateBookMeta(bookId, { progressPage: currentPage });
    }, 450);
    return () => clearTimeout(timer);
  }, [bookId, currentPage, loadingDoc]);

  // Sync split-pane drag resizing
  useEffect(() => {
    if (!isResizingSplit) return;
    const onMove = (e: PointerEvent) => {
      const container = workspaceRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const isRtl = preferences.language === 'he';
      const rel = isRtl
        ? (rect.right - e.clientX) / rect.width
        : (e.clientX - rect.left) / rect.width;
      const clamped = Math.min(0.72, Math.max(0.36, rel));
      updatePreferences({ splitRatio: Number(clamped.toFixed(3)) });
    };
    const onUp = () => setIsResizingSplit(false);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isResizingSplit, preferences.language, updatePreferences]);

  const jumpToPage = useCallback(
    (page: number) => {
      const maxP = pdf?.numPages ?? bookMeta?.pageCount ?? 1;
      const clamped = Math.min(Math.max(1, page), Math.max(1, maxP));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      setJumpRequest({ page: clamped, nonce: Date.now() });
    },
    [pdf, bookMeta]
  );

  // Context-aware reader shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (target?.closest('[data-casio-capture="true"]')) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setLeftTab('search');
        setLeftDrawerOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        if (focusMode) {
          setFocusMode(false);
          return;
        }
        if (pendingSelection) {
          setPendingSelection(null);
          return;
        }
        if (overflowOpen) {
          setOverflowOpen(false);
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 'f' && !e.shiftKey) {
        e.preventDefault();
        setFocusMode((v) => !v);
        return;
      }
      if (lower === 'r' && e.shiftKey && pdf) {
        e.preventDefault();
        setRotationOffset((cur) => stepRotation(cur, 90));
        return;
      }
      if (lower === 'r' && !e.shiftKey) {
        e.preventDefault();
        updatePreferences({ readingRulerEnabled: !preferences.readingRulerEnabled });
        return;
      }
      if (e.key === '0' && pdf) {
        e.preventDefault();
        setZoomMode('fit-width');
        return;
      }
      if (e.key === '[') {
        if (pdf) {
          e.preventDefault();
          jumpToPage(currentPage - 1);
        }
        return;
      }
      if (e.key === ']') {
        if (pdf) {
          e.preventDefault();
          jumpToPage(currentPage + 1);
        }
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (pdf) {
          e.preventDefault();
          const delta = e.key === 'ArrowRight' && preferences.language === 'he' ? -1 : 1;
          jumpToPage(currentPage + delta);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (pdf) {
          e.preventDefault();
          const delta = e.key === 'ArrowLeft' && preferences.language === 'he' ? 1 : -1;
          jumpToPage(currentPage + delta);
        }
      } else if (e.key === '=' || e.key === '+') {
        setZoomMode('custom');
        setCustomScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))));
      } else if (e.key === '-') {
        setZoomMode('custom');
        setCustomScale((s) => Math.max(0.45, Number((s - 0.15).toFixed(2))));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pdf,
    currentPage,
    focusMode,
    preferences.language,
    preferences.readingRulerEnabled,
    updatePreferences,
    jumpToPage,
    pendingSelection,
    overflowOpen,
  ]);

  const mergedToc = useMemo(() => {
    const custom = (bookMeta?.customToc ?? []).map((item, customIdx) => ({
      ...item,
      isCustom: true,
      customIdx,
    }));
    const preset = getPresetToc(bookMeta?.catalogId ?? null);
    return [...custom, ...extractedOutline, ...preset];
  }, [bookMeta, extractedOutline]);

  const currentPageBookmark = useMemo(
    () => annotations.find((a) => a.type === 'bookmark' && a.page === currentPage),
    [annotations, currentPage]
  );

  const handleToggleBookmark = useCallback(async () => {
    if (currentPageBookmark && typeof currentPageBookmark.id === 'number') {
      await deleteAnnotation(currentPageBookmark.id);
      setAnnotations((prev) => prev.filter((a) => a.id !== currentPageBookmark.id));
    } else {
      const now = Date.now();
      const record: Omit<AnnotationRecord, 'id'> = {
        bookId,
        type: 'bookmark',
        page: currentPage,
        rects: [],
        text: '',
        color: 'sky',
        note: '',
        createdAt: now,
        updatedAt: now,
      };
      const id = await saveAnnotation(record);
      setAnnotations((prev) => [...prev, { ...record, id }]);
    }
  }, [bookId, currentPage, currentPageBookmark]);

  const handleCommitHighlight = async (color: HighlightColor, note = '') => {
    if (!pendingSelection) return;
    const now = Date.now();
    const record: Omit<AnnotationRecord, 'id'> = {
      bookId,
      type: 'highlight',
      page: pendingSelection.page,
      rects: pendingSelection.rects,
      text: pendingSelection.text,
      color,
      note: note.trim(),
      createdAt: now,
      updatedAt: now,
    };
    const id = await saveAnnotation(record);
    setAnnotations((prev) => [...prev, { ...record, id }]);
    setPendingSelection(null);
    setPendingNoteMode(false);
    setPendingNoteDraft('');
    window.getSelection()?.removeAllRanges();
  };

  const handleCreateAreaHighlight = async (
    page: number,
    rect: NormalizedRect,
    color: HighlightColor
  ) => {
    const now = Date.now();
    const record: Omit<AnnotationRecord, 'id'> = {
      bookId,
      type: 'area-highlight',
      page,
      rects: [rect],
      text: '',
      color,
      note: '',
      createdAt: now,
      updatedAt: now,
    };
    const id = await saveAnnotation(record);
    setAnnotations((prev) => [...prev, { ...record, id }]);
    setSelectedAnnotationId(id);
    setRightTool('inspector');
  };

  const cyclePaperFilter = useCallback(() => {
    const order: ReaderPaperFilter[] = ['original', 'warm', 'dark-invert'];
    const next = order[(order.indexOf(preferences.paperFilter) + 1) % order.length];
    updatePreferences({ paperFilter: next });
  }, [preferences.paperFilter, updatePreferences]);

  const handleDownloadCurrentPage = useCallback(async () => {
    if (!pdf) return;
    try {
      const blob = await renderPdfPageToPngBlob(pdf, currentPage, 2, rotationOffset);
      if (!blob) throw new Error('PNG export failed');
      const safeTitle = (bookMeta?.displayName || bookMeta?.title || 'document').replace(
        /[^\w\u0590-\u05FF-]+/g,
        '_'
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeTitle}-page-${currentPage}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      pushToast(copy.downloadPageSuccess(currentPage), 'success');
    } catch {
      pushToast(copy.importError, 'error');
    }
  }, [pdf, currentPage, rotationOffset, bookMeta, pushToast, copy]);

  const handleOpenTiktek = useCallback(
    (explicitUrl?: string) => {
      const targetUrl = explicitUrl?.trim() || resolveTiktekUrl(bookMeta);
      setReferenceSource({
        kind: 'tiktek',
        url: targetUrl,
        title: copy.tiktek,
      });
      setRightTool('reference');
    },
    [bookMeta, copy.tiktek]
  );

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  }, []);

  // Register reader action handler for custom buttons & global shortcuts
  useEffect(() => {
    registerReaderActionHandler((act) => {
      if (act.type === 'open_tiktek') {
        handleOpenTiktek(act.url);
        return;
      }
      if (act.type === 'open_reference') {
        const ref = BUILTIN_REFERENCES.find((r) => r.catalogId === act.catalogId);
        if (ref) {
          setReferenceSource({
            kind: 'builtin',
            catalogId: ref.catalogId,
            url: ref.url,
            title: preferences.language === 'he' ? ref.titleHe : ref.titleEn,
          });
          setRightTool('reference');
        }
        return;
      }
      if (act.type === 'open_url') {
        setReferenceSource({ kind: 'web', url: act.url, title: act.url });
        setRightTool('reference');
        return;
      }
      switch (act.command) {
        case 'download-page':
          void handleDownloadCurrentPage();
          break;
        case 'toggle-bookmark':
          void handleToggleBookmark();
          break;
        case 'toggle-inspector':
          setRightTool((t) => (t === 'inspector' ? 'none' : 'inspector'));
          break;
        case 'toggle-search':
          setLeftTab('search');
          setLeftDrawerOpen((v) => !v);
          break;
        case 'toggle-toc':
          setLeftTab('toc');
          setLeftDrawerOpen((v) => !v);
          break;
        case 'toggle-thumbnails':
          setLeftTab('thumbnails');
          setLeftDrawerOpen(true);
          break;
        case 'toggle-fullscreen':
          void handleToggleFullscreen();
          break;
        case 'toggle-focus-mode':
          setFocusMode((v) => !v);
          break;
        case 'toggle-reading-ruler':
          updatePreferences({ readingRulerEnabled: !preferences.readingRulerEnabled });
          break;
        case 'rotate-cw':
          setRotationOffset((cur) => stepRotation(cur, 90));
          break;
        case 'cycle-layout-mode': {
          const order: PdfLayoutMode[] = ['continuous', 'single', 'spread'];
          const next = order[(order.indexOf(preferences.pdfLayoutMode) + 1) % order.length];
          updatePreferences({ pdfLayoutMode: next });
          break;
        }
        case 'fit-width':
          setZoomMode('fit-width');
          break;
        case 'fit-page':
          setZoomMode('fit-page');
          break;
        case 'zoom-in':
          setZoomMode('custom');
          setCustomScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))));
          break;
        case 'zoom-out':
          setZoomMode('custom');
          setCustomScale((s) => Math.max(0.45, Number((s - 0.15).toFixed(2))));
          break;
        case 'cycle-paper-filter':
          cyclePaperFilter();
          break;
        case 'export-markdown':
          if (bookMeta) {
            const md = buildAnnotationsMarkdown(bookMeta, annotations);
            const safeName = (bookMeta.displayName || bookMeta.title).replace(
              /[^\w\u0590-\u05FF-]+/g,
              '_'
            );
            triggerTextDownload(`${safeName}-notes.md`, md);
          }
          break;
        case 'toggle-area-highlight':
          setAnnotationMode((m) => (m === 'select' ? 'area' : 'select'));
          break;
        case 'toggle-references':
          setRightTool((t) => (t === 'reference' ? 'none' : 'reference'));
          break;
      }
    });
    return () => registerReaderActionHandler(null);
  }, [
    annotations,
    bookMeta,
    cyclePaperFilter,
    handleDownloadCurrentPage,
    handleOpenTiktek,
    handleToggleBookmark,
    handleToggleFullscreen,
    preferences.language,
    preferences.pdfLayoutMode,
    preferences.readingRulerEnabled,
    registerReaderActionHandler,
    updatePreferences,
  ]);

  const handleBackToLibrary = () => {
    void refreshLibrary();
    setRoute({ view: 'library' });
  };

  const totalPages = pdf?.numPages ?? bookMeta?.pageCount ?? 1;
  const isPdf = bookMeta?.contentType === 'pdf';
  const showSplitPane = rightTool !== 'none' && layout.canSplitView;
  const showSheetPane = rightTool !== 'none' && !layout.canSplitView;

  const customToolbarButtons = useMemo(
    () => getCustomButtonsForZone(preferences.customButtons, 'reader_toolbar'),
    [preferences.customButtons]
  );
  const customMenuButtons = useMemo(
    () => getCustomButtonsForZone(preferences.customButtons, 'reader_tools_menu'),
    [preferences.customButtons]
  );

  // Resolve customizable built-in buttons cleanly
  const resolvedToolbarButtons = useMemo(() => {
    const specs = BUILTIN_BUTTON_CATALOG.filter((b) => b.zone === 'reader_toolbar');
    return specs
      .map((s) => resolveBuiltinButton(s, preferences.buttonOverrides))
      .sort((a, b) => a.order - b.order);
  }, [preferences.buttonOverrides]);

  const resolvedMenuButtons = useMemo(() => {
    const specs = BUILTIN_BUTTON_CATALOG.filter((b) => b.zone === 'reader_tools_menu');
    return specs
      .map((s) => resolveBuiltinButton(s, preferences.buttonOverrides))
      .sort((a, b) => a.order - b.order);
  }, [preferences.buttonOverrides]);

  const renderBuiltinToolbarButton = (btn: ReturnType<typeof resolveBuiltinButton>) => {
    if (btn.hidden) return null;
    if (
      (btn.id === 'rdr_search' ||
        btn.id === 'rdr_area_highlight' ||
        btn.id === 'rdr_download_page') &&
      !isPdf
    ) {
      return null;
    }

    const label = preferences.language === 'he' ? btn.labelHe : btn.labelEn;
    const isCalcActive =
      btn.id === 'rdr_calculator' && calculatorWindow.open && !calculatorWindow.minimized;
    const isTiktekActive =
      btn.id === 'rdr_tiktek' && rightTool === 'reference' && referenceSource.kind === 'tiktek';
    const isActive =
      (btn.id === 'rdr_toc' && leftDrawerOpen) ||
      (btn.id === 'rdr_area_highlight' && annotationMode === 'area') ||
      (btn.id === 'rdr_bookmark' && Boolean(currentPageBookmark)) ||
      (btn.id === 'rdr_inspector' && rightTool === 'inspector') ||
      (btn.id === 'rdr_references' && rightTool === 'reference' && !isTiktekActive) ||
      (btn.id === 'rdr_fullscreen' && isFullscreen) ||
      isCalcActive ||
      isTiktekActive;

    const handleClick = () => {
      switch (btn.id) {
        case 'rdr_toc':
          setLeftDrawerOpen((v) => !v);
          break;
        case 'rdr_search':
          setLeftTab('search');
          setLeftDrawerOpen(true);
          break;
        case 'rdr_area_highlight':
          setAnnotationMode((m) => (m === 'select' ? 'area' : 'select'));
          break;
        case 'rdr_bookmark':
          void handleToggleBookmark();
          break;
        case 'rdr_inspector':
          setRightTool((t) => (t === 'inspector' ? 'none' : 'inspector'));
          break;
        case 'rdr_calculator':
          toggleCalculator();
          break;
        case 'rdr_tiktek':
          if (isTiktekActive) setRightTool('none');
          else handleOpenTiktek();
          break;
        case 'rdr_download_page':
          void handleDownloadCurrentPage();
          break;
        case 'rdr_references':
          if (rightTool === 'reference' && referenceSource.kind !== 'tiktek') {
            setRightTool('none');
          } else {
            if (referenceSource.kind === 'tiktek') {
              setReferenceSource({
                kind: 'builtin',
                catalogId: BUILTIN_REFERENCES[0].catalogId,
                url: BUILTIN_REFERENCES[0].url,
                title:
                  preferences.language === 'he'
                    ? BUILTIN_REFERENCES[0].titleHe
                    : BUILTIN_REFERENCES[0].titleEn,
              });
            }
            setRightTool('reference');
          }
          break;
        case 'rdr_fullscreen':
          void handleToggleFullscreen();
          break;
      }
    };

    const showTextPill = btn.id === 'rdr_references' || btn.id === 'rdr_tiktek';
    const hiddenResponsiveClass =
      btn.id === 'rdr_search' ||
      btn.id === 'rdr_inspector' ||
      btn.id === 'rdr_calculator' ||
      btn.id === 'rdr_download_page' ||
      btn.id === 'rdr_fullscreen'
        ? 'hidden sm:inline-flex'
        : btn.id === 'rdr_references'
        ? 'hidden md:inline-flex'
        : 'inline-flex';

    return (
      <button
        key={btn.id}
        type="button"
        onClick={handleClick}
        title={btn.shortcut ? `${label} (${btn.shortcut})` : label}
        aria-label={label}
        aria-pressed={isActive}
        className={`${hiddenResponsiveClass} items-center justify-center gap-1.5 font-medium cursor-pointer transition-all hover:opacity-85 ${
          BTN_SIZE_CLASSES[btn.size]
        } ${BTN_SHAPE_CLASSES[btn.shape]} ${
          showTextPill || btn.borderColor ? 'border px-2.5' : ''
        }`}
        style={{
          backgroundColor: isActive
            ? 'var(--accent-soft)'
            : btn.bgColor || (btn.id === 'rdr_references' ? 'var(--bg-canvas)' : 'transparent'),
          borderColor: isActive
            ? 'var(--accent-primary)'
            : btn.borderColor || 'var(--border-hairline)',
          color: isActive
            ? 'var(--accent-primary)'
            : btn.textColor || (showTextPill ? 'var(--text-primary)' : 'var(--text-secondary)'),
        }}
      >
        {btn.id === 'rdr_bookmark' && currentPageBookmark ? (
          <Bookmark className="w-4 h-4 shrink-0" fill="currentColor" />
        ) : btn.id === 'rdr_fullscreen' && isFullscreen ? (
          <Minimize2 className="w-4 h-4 shrink-0" />
        ) : (
          <ButtonIconGlyph icon={btn.icon} />
        )}
        {showTextPill && (
          <span className="hidden lg:inline whitespace-nowrap">{label}</span>
        )}
        {btn.id === 'rdr_references' && <ChevronDown className="w-3 h-3 opacity-75" />}
      </button>
    );
  };

  const readingPercent = computeReadingPercent(currentPage, totalPages);

  return (
    <div
      ref={workspaceRef}
      className="relative flex flex-col h-full min-h-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {/* Floating Focus-Mode Exit Button */}
      {focusMode && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          className="glass-sheet glass-tile fixed top-3 end-4 z-50 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer daf-anim-pop"
          style={{ color: 'var(--text-primary)' }}
        >
          <EyeOff className="w-3.5 h-3.5" />
          <span>{copy.exitFocusMode}</span>
        </button>
      )}

      {/* Frosted Liquid Glass Reader Top Toolbar */}
      {!focusMode && (
      <header
        className="relative z-30 glass-bar h-13 shrink-0 border-x-0 border-t-0 px-2.5 sm:px-4 flex items-center justify-between gap-2 safe-pt"
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleBackToLibrary}
            aria-label={copy.backToLibrary}
            className="glass-tile inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold min-h-[38px] min-w-[38px] cursor-pointer shrink-0 whitespace-nowrap"
          >
            {preferences.language === 'he' ? (
              <ArrowRight className="w-4 h-4 shrink-0" />
            ) : (
              <ArrowLeft className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">{copy.backToLibrary}</span>
          </button>

          {resolvedToolbarButtons
            .filter((b) => b.id === 'rdr_toc')
            .map(renderBuiltinToolbarButton)}

          <h1 className="text-xs sm:text-sm font-semibold truncate max-w-[130px] sm:max-w-xs">
            {bookMeta ? bookMeta.displayName || bookMeta.title : '...'}
          </h1>
        </div>

        {/* Center Page Navigator (PDF) */}
        {isPdf && pdf && (
          <form
            dir="ltr"
            onSubmit={(e) => {
              e.preventDefault();
              jumpToPage(Number(pageInput) || currentPage);
            }}
            className="flex items-center gap-1 text-xs font-mono-num shrink-0"
          >
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => jumpToPage(Number(pageInput) || currentPage)}
              aria-label="Page number"
              className="glass-input w-12 text-center py-1 text-xs font-semibold min-h-[34px]"
            />
            <span style={{ color: 'var(--text-muted)' }}>/ {totalPages}</span>
          </form>
        )}

        {/* Right Controls + Custom Reader Toolbar Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          {isPdf && (
            <div className="hidden lg:flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  setZoomMode('custom');
                  setCustomScale(Math.max(0.45, Number((effectiveScale - 0.15).toFixed(2))));
                }}
                aria-label={copy.zoomOut}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl cursor-pointer hover:opacity-80"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoomMode((m) => (m === 'fit-width' ? 'fit-page' : 'fit-width'))}
                title={zoomMode === 'fit-width' ? copy.fitPage : copy.fitWidth}
                aria-label={zoomMode === 'fit-width' ? copy.fitPage : copy.fitWidth}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl cursor-pointer text-xs font-mono-num px-1.5"
                style={{
                  backgroundColor: zoomMode !== 'custom' ? 'var(--accent-soft)' : 'transparent',
                  color: zoomMode !== 'custom' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                {Math.round(effectiveScale * 100)}%
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomMode('custom');
                  setCustomScale(Math.min(2.5, Number((effectiveScale + 0.15).toFixed(2))));
                }}
                aria-label={copy.zoomIn}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl cursor-pointer hover:opacity-80"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          )}

          {resolvedToolbarButtons
            .filter((b) => b.id !== 'rdr_toc')
            .map(renderBuiltinToolbarButton)}

          <StudyTimerPopover />

          {customToolbarButtons.map((btn) => (
            <div key={btn.id} className="hidden sm:inline-flex">
              <CustomButtonView
                label={preferences.language === 'he' ? btn.labelHe : btn.labelEn}
                icon={btn.icon}
                bgColor={btn.bgColor}
                textColor={btn.textColor}
                borderColor={btn.borderColor}
                size={btn.size}
                shape={btn.shape}
                shortcut={btn.shortcut}
                showLabel={btn.icon.kind === 'glyph' || btn.labelEn.length <= 14}
                onClick={() => executeSafeAction(btn.action, bookMeta)}
              />
            </div>
          ))}

          {/* Overflow Menu */}
          <div className="relative" ref={overflowRef}>
            <button
              type="button"
              onClick={() => setOverflowOpen((v) => !v)}
              aria-label={copy.moreActions}
              aria-expanded={overflowOpen}
              className={`glass-tile min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer ${
                overflowOpen ? 'glass-tile-active' : ''
              }`}
              style={!overflowOpen ? { color: 'var(--text-secondary)' } : undefined}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {overflowOpen && (
              <div
                className="glass-sheet folio-radius-tile absolute end-0 top-full mt-2 z-40 w-66 p-2 text-sm daf-anim-pop space-y-0.5"
                style={{ color: 'var(--text-primary)' }}
              >
                {/* Modern Reader View Controls (PDF Layout + Rotation + Ruler + Focus) */}
                {isPdf && (
                  <div className="px-2 py-1.5 space-y-2 border-b mb-1" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      {copy.layoutModeLabel}
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-[11px]">
                      {(
                        [
                          { id: 'continuous', icon: ScrollText, label: copy.layoutContinuous },
                          { id: 'single', icon: FileText, label: copy.layoutSingle },
                          { id: 'spread', icon: Columns2, label: copy.layoutSpread },
                        ] as const
                      ).map((item) => {
                        const Icon = item.icon;
                        const active = preferences.pdfLayoutMode === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => updatePreferences({ pdfLayoutMode: item.id })}
                            title={item.label}
                            aria-pressed={active}
                            className="flex flex-col items-center gap-1 rounded-lg border py-1.5 px-1 cursor-pointer"
                            style={{
                              backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                              borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
                              color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span className="truncate max-w-full">
                              {item.id === 'continuous'
                                ? preferences.language === 'he' ? 'רציף' : 'Scroll'
                                : item.id === 'single'
                                ? preferences.language === 'he' ? 'בודד' : 'Single'
                                : preferences.language === 'he' ? 'כפול' : 'Spread'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {preferences.pdfLayoutMode === 'spread' && (
                      <label className="flex items-center justify-between gap-2 text-xs cursor-pointer pt-0.5">
                        <span style={{ color: 'var(--text-secondary)' }}>{copy.spreadCoverSeparate}</span>
                        <input
                          type="checkbox"
                          checked={preferences.spreadShowCover}
                          onChange={(e) => updatePreferences({ spreadShowCover: e.target.checked })}
                          className="accent-[var(--accent-primary)] w-3.5 h-3.5"
                        />
                      </label>
                    )}

                    <div className="flex items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setRotationOffset((cur) => stepRotation(cur, 90))}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs cursor-pointer hover:opacity-80"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          color: rotationOffset !== 0 ? 'var(--accent-primary)' : 'var(--text-primary)',
                        }}
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>{rotationOffset === 0 ? '90°' : `${rotationOffset}°`}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updatePreferences({ readingRulerEnabled: !preferences.readingRulerEnabled })
                        }
                        aria-pressed={preferences.readingRulerEnabled}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs cursor-pointer hover:opacity-80"
                        style={{
                          backgroundColor: preferences.readingRulerEnabled ? 'var(--accent-soft)' : 'transparent',
                          borderColor: preferences.readingRulerEnabled
                            ? 'var(--accent-primary)'
                            : 'var(--border-hairline)',
                          color: preferences.readingRulerEnabled
                            ? 'var(--accent-primary)'
                            : 'var(--text-primary)',
                        }}
                      >
                        <Ruler className="w-3.5 h-3.5" />
                        <span>{copy.readingRuler}</span>
                      </button>
                    </div>

                    {preferences.readingRulerEnabled && (
                      <label className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span className="shrink-0">{copy.rulerHeight}</span>
                        <input
                          type="range"
                          min={36}
                          max={160}
                          value={preferences.readingRulerHeight}
                          onChange={(e) =>
                            updatePreferences({ readingRulerHeight: Number(e.target.value) })
                          }
                          className="flex-1 accent-[var(--accent-primary)]"
                        />
                      </label>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOverflowOpen(false);
                    setFocusMode(true);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start min-h-[36px] rounded-lg hover:opacity-80 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <EyeOff className="w-4 h-4" />
                    <span>{copy.focusMode}</span>
                  </span>
                  <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>F</span>
                </button>

                {resolvedMenuButtons.map((btn) => {
                  if (btn.hidden) return null;
                  if (
                    (btn.id === 'menu_fit_width' ||
                      btn.id === 'menu_fit_page' ||
                      btn.id === 'menu_download_page') &&
                    !isPdf
                  ) {
                    return null;
                  }
                  const label = preferences.language === 'he' ? btn.labelHe : btn.labelEn;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => {
                        setOverflowOpen(false);
                        if (btn.id === 'menu_paper_filter') cyclePaperFilter();
                        else if (btn.id === 'menu_fit_width') setZoomMode('fit-width');
                        else if (btn.id === 'menu_fit_page') setZoomMode('fit-page');
                        else if (btn.id === 'menu_download_page') void handleDownloadCurrentPage();
                        else if (btn.id === 'menu_tiktek') handleOpenTiktek();
                        else if (btn.id === 'menu_shortcuts') setShortcutsModalOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                      style={{
                        backgroundColor: btn.bgColor || 'transparent',
                        color: btn.textColor || 'var(--text-primary)',
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <ButtonIconGlyph icon={btn.icon} />
                        <span className="truncate">{label}</span>
                      </span>
                      {btn.id === 'menu_paper_filter' && (
                        <span className="text-xs shrink-0" style={{ color: 'var(--accent-primary)' }}>
                          {preferences.paperFilter === 'original'
                            ? copy.paperOriginal
                            : preferences.paperFilter === 'warm'
                            ? copy.paperWarm
                            : copy.paperDark}
                        </span>
                      )}
                    </button>
                  );
                })}

                <div
                  className="my-1 border-t"
                  style={{ borderColor: 'var(--border-hairline)' }}
                />

                <button
                  type="button"
                  onClick={() => {
                    setRightTool('reference');
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{copy.references}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleCalculator();
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <Calculator className="w-4 h-4" />
                  <span>{copy.calculator}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRightTool('inspector');
                    setOverflowOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-start min-h-[38px] rounded-xl hover:opacity-80 cursor-pointer"
                >
                  <Highlighter className="w-4 h-4" />
                  <span>{copy.inspector}</span>
                </button>

                {customMenuButtons.length > 0 && (
                  <>
                    <div
                      className="my-1 border-t"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    />
                    <div className="space-y-1 p-0.5">
                      {customMenuButtons.map((btn) => (
                        <CustomButtonView
                          key={btn.id}
                          fullWidth
                          label={preferences.language === 'he' ? btn.labelHe : btn.labelEn}
                          icon={btn.icon}
                          bgColor={btn.bgColor}
                          textColor={btn.textColor}
                          borderColor={btn.borderColor}
                          size={btn.size}
                          shape={btn.shape}
                          shortcut={btn.shortcut}
                          onClick={() => {
                            setOverflowOpen(false);
                            executeSafeAction(btn.action, bookMeta);
                          }}
                        />
                      ))}
                    </div>
                  </>
                )}

                {!isPdf && (
                  <button
                    type="button"
                    onClick={() => {
                      setOverflowOpen(false);
                      setShortcutsModalOpen(true);
                    }}
                    className="hidden"
                    aria-hidden="true"
                  >
                    <Keyboard className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      )}

      {/* Slim Readwise-style Reading Progress Hairline */}
      {totalPages > 0 && (
        <div
          aria-hidden="true"
          className="h-[2px] w-full shrink-0 overflow-hidden"
          style={{ backgroundColor: 'var(--border-hairline)' }}
        >
          <div
            className="h-full transition-[width] duration-300 ease-out"
            style={{
              width: `${readingPercent}%`,
              backgroundColor: 'var(--accent-primary)',
            }}
          />
        </div>
      )}

      {/* Manual Area Highlight Mode Helper Strip */}
      {annotationMode === 'area' && isPdf && (
        <div
          className="shrink-0 border-b px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs daf-anim-fade"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <span>{copy.areaHighlightHint}</span>
          <div className="flex items-center gap-2">
            {HIGHLIGHT_OPTIONS.map((opt) => (
              <button
                key={opt.color}
                type="button"
                onClick={() => setActiveAreaColor(opt.color)}
                aria-label={opt.color}
                className="w-5 h-5 rounded-full border-2 cursor-pointer"
                style={{
                  backgroundColor: opt.hex,
                  borderColor:
                    activeAreaColor === opt.color ? 'var(--text-primary)' : 'transparent',
                }}
              />
            ))}
            <button
              type="button"
              onClick={() => setAnnotationMode('select')}
              className="rounded-lg px-2 py-1 text-xs font-medium border ms-2 cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              {copy.close}
            </button>
          </div>
        </div>
      )}

      {/* Main Reader Split Area */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* Left Navigation Drawer */}
        {leftDrawerOpen && (
          <div
            className={
              layout.isCompactRail
                ? 'absolute inset-y-0 start-0 z-30 w-80 max-w-[90vw] shadow-xl daf-anim-slide-inline'
                : 'w-72 shrink-0 h-full daf-anim-slide-inline'
            }
          >
            <ReaderLeftDrawer
              activeTab={leftTab}
              onTabChange={setLeftTab}
              onClose={() => setLeftDrawerOpen(false)}
              isPdf={Boolean(isPdf)}
              pdf={pdf}
              currentPage={currentPage}
              tocItems={mergedToc}
              docxHeadings={binary?.headings ?? []}
              onJumpToPage={(page) => {
                jumpToPage(page);
                if (layout.isNarrowViewport) setLeftDrawerOpen(false);
              }}
              onJumpToHeading={(id) => {
                setDocxHeadingJump({ id, nonce: Date.now() });
                if (layout.isNarrowViewport) setLeftDrawerOpen(false);
              }}
              onAddCustomToc={async (title, page) => {
                if (!bookMeta) return;
                const nextToc = [...(bookMeta.customToc ?? []), { title, page }];
                await updateBookMeta(bookId, { customToc: nextToc });
                await refreshLibrary();
              }}
              onDeleteCustomToc={async (idx) => {
                if (!bookMeta) return;
                const custom = bookMeta.customToc ?? [];
                if (idx < 0 || idx >= custom.length) return;
                const nextToc = custom.filter((_, i) => i !== idx);
                await updateBookMeta(bookId, { customToc: nextToc });
                await refreshLibrary();
              }}
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              onSelectSearchMatch={(m: PdfSearchMatch) => {
                setActiveSearchTarget({ page: m.page, matchIndexInPage: m.matchIndexInPage });
                jumpToPage(m.page);
                if (layout.isNarrowViewport) setLeftDrawerOpen(false);
              }}
            />
          </div>
        )}

        {/* Primary Document Canvas */}
        <div
          ref={canvasStageRef}
          className="relative min-w-0 min-h-0 flex flex-col flex-1"
          style={
            showSplitPane
              ? { flexBasis: `${Math.round(preferences.splitRatio * 100)}%`, flexGrow: 0, flexShrink: 0 }
              : undefined
          }
        >
          <ReadingRulerOverlay
            enabled={preferences.readingRulerEnabled}
            bandHeight={preferences.readingRulerHeight}
            containerRef={canvasStageRef}
          />
          {loadingDoc ? (
            <div className="flex-1 flex items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
              ...
            </div>
          ) : docError ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {docError}
              </p>
              <button
                type="button"
                onClick={handleBackToLibrary}
                className="rounded-lg px-4 py-2 text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                {copy.backToLibrary}
              </button>
            </div>
          ) : isPdf && pdf ? (
            <PdfVirtualCanvas
              pdf={pdf}
              initialPage={currentPage}
              zoomMode={zoomMode}
              customScale={customScale}
              paperFilter={preferences.paperFilter}
              layoutMode={preferences.pdfLayoutMode}
              spreadShowCover={preferences.spreadShowCover}
              rotationOffset={rotationOffset}
              annotations={annotations}
              annotationMode={annotationMode}
              activeAreaColor={activeAreaColor}
              searchQuery={searchQuery}
              activeSearchTarget={activeSearchTarget}
              jumpRequest={jumpRequest}
              onCurrentPageChange={setCurrentPage}
              onScaleComputed={setEffectiveScale}
              onTextSelection={(sel) => {
                setPendingSelection(sel);
                setPendingNoteMode(false);
              }}
              onAreaHighlightCreate={(page, rect, color) => {
                void handleCreateAreaHighlight(page, rect, color);
              }}
              onSelectAnnotation={(ann) => {
                setSelectedAnnotationId(ann.id ?? null);
                setRightTool('inspector');
              }}
              onPinchZoom={(nextScale) => {
                setZoomMode('custom');
                setCustomScale(nextScale);
              }}
            />
          ) : binary?.html ? (
            <DocxReaderView
              html={binary.html}
              headings={binary.headings ?? []}
              jumpToHeadingId={docxHeadingJump}
              paperFilter={preferences.paperFilter}
              zoomScale={customScale}
            />
          ) : null}
        </div>

        {/* Draggable Split Divider */}
        {showSplitPane && (
          <div
            role="separator"
            aria-orientation="vertical"
            tabIndex={0}
            onPointerDown={() => setIsResizingSplit(true)}
            className="w-1.5 shrink-0 cursor-col-resize hover:opacity-100 opacity-60 transition-opacity"
            style={{ backgroundColor: 'var(--border-hairline)' }}
          />
        )}

        {/* Right Split Pane (Desktop/Wide Tablet) */}
        {showSplitPane && (
          <div className="flex-1 min-w-[320px] min-h-0 flex flex-col">
            {rightTool === 'inspector' && bookMeta && (
              <ReaderInspectorDrawer
                book={bookMeta}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onJumpToPage={jumpToPage}
                onUpdateAnnotation={async (id, patch) => {
                  await updateAnnotation(id, patch);
                  setAnnotations((prev) =>
                    prev.map((a) => (a.id === id ? { ...a, ...patch } : a))
                  );
                }}
                onDeleteAnnotation={async (id) => {
                  await deleteAnnotation(id);
                  setAnnotations((prev) => prev.filter((a) => a.id !== id));
                }}
                onClose={() => setRightTool('none')}
              />
            )}

            {rightTool === 'reference' && (
              <SplitReferencePane
                currentBook={bookMeta}
                source={referenceSource}
                paperFilter={preferences.paperFilter}
                onChangeSource={setReferenceSource}
                onClose={() => setRightTool('none')}
              />
            )}
          </div>
        )}

        {/* Dedicated Full-Height Mobile/Narrow Sheet Overlay */}
        {showSheetPane && (
          <div
            className="absolute inset-0 z-30 flex flex-col daf-anim-sheet"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            {rightTool === 'inspector' && bookMeta && (
              <ReaderInspectorDrawer
                book={bookMeta}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onJumpToPage={(page) => {
                  jumpToPage(page);
                  setRightTool('none');
                }}
                onUpdateAnnotation={async (id, patch) => {
                  await updateAnnotation(id, patch);
                  setAnnotations((prev) =>
                    prev.map((a) => (a.id === id ? { ...a, ...patch } : a))
                  );
                }}
                onDeleteAnnotation={async (id) => {
                  await deleteAnnotation(id);
                  setAnnotations((prev) => prev.filter((a) => a.id !== id));
                }}
                onClose={() => setRightTool('none')}
              />
            )}

            {rightTool === 'reference' && (
              <SplitReferencePane
                currentBook={bookMeta}
                source={referenceSource}
                paperFilter={preferences.paperFilter}
                onChangeSource={setReferenceSource}
                onClose={() => setRightTool('none')}
              />
            )}
          </div>
        )}
      </div>

      {/* Compact Mobile Thumb-Zone Reader Footer */}
      {layout.isNarrowViewport && isPdf && (
        <div
          className="shrink-0 border-t h-12 px-2 flex items-center justify-around safe-pb backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              setLeftTab('search');
              setLeftDrawerOpen(true);
            }}
            aria-label={copy.searchInBook}
            className="min-w-[44px] min-h-[40px] flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRightTool('inspector')}
            aria-label={copy.inspector}
            className="min-w-[44px] min-h-[40px] flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Highlighter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleCalculator}
            aria-label={copy.calculator}
            className="min-w-[44px] min-h-[40px] flex items-center justify-center cursor-pointer"
            style={{
              color:
                calculatorWindow.open && !calculatorWindow.minimized
                  ? 'var(--accent-primary)'
                  : 'var(--text-secondary)',
            }}
          >
            <Calculator className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleOpenTiktek()}
            aria-label={copy.tiktek}
            className="min-w-[44px] min-h-[40px] flex items-center justify-center font-bold text-sm cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            T
          </button>
          <button
            type="button"
            onClick={() => setRightTool('reference')}
            aria-label={copy.references}
            className="min-w-[44px] min-h-[40px] flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <BookOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Floating Text Selection Highlight & Note Popover */}
      {pendingSelection && (
        <div
          className="fixed z-50 rounded-2xl border p-2 shadow-xl backdrop-blur-xl daf-anim-pop"
          style={{
            left: `${Math.min(window.innerWidth - 280, Math.max(12, pendingSelection.anchorClientX - 130))}px`,
            top: `${Math.max(56, pendingSelection.anchorClientY - (pendingNoteMode ? 140 : 56))}px`,
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 96%, transparent)',
            borderColor: 'var(--border-hairline)',
            width: pendingNoteMode ? '268px' : 'auto',
          }}
        >
          {!pendingNoteMode ? (
            <div className="flex items-center gap-2">
              {HIGHLIGHT_OPTIONS.map((opt) => (
                <button
                  key={opt.color}
                  type="button"
                  onClick={() => void handleCommitHighlight(opt.color)}
                  aria-label={`${copy.highlight} ${opt.color}`}
                  className="w-7 h-7 rounded-full border cursor-pointer hover:scale-105 transition-transform"
                  style={{
                    backgroundColor: opt.hex,
                    borderColor: 'rgba(0,0,0,0.15)',
                  }}
                />
              ))}
              <div className="w-px h-5" style={{ backgroundColor: 'var(--border-hairline)' }} />
              <button
                type="button"
                onClick={() => setPendingNoteMode(true)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-lg min-h-[34px] cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>{copy.addNote}</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingSelection(null)}
                aria-label={copy.close}
                className="px-1.5 py-1 text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                ✕
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleCommitHighlight('amber', pendingNoteDraft);
                pushToast(copy.saveNote, 'success');
              }}
              className="space-y-2"
            >
              <textarea
                value={pendingNoteDraft}
                onChange={(e) => setPendingNoteDraft(e.target.value)}
                placeholder={copy.addNote}
                rows={3}
                autoFocus
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPendingNoteMode(false);
                    setPendingSelection(null);
                  }}
                  className="rounded-lg border px-2.5 py-1 text-xs cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  {copy.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-lg px-3 py-1 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {copy.saveNote}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
