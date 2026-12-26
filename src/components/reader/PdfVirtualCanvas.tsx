import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  buildPageSpreads,
  findSpreadIndexForPage,
  resolveEffectiveLayoutMode,
} from '../../services/readerUtils';
import type {
  AnnotationRecord,
  HighlightColor,
  NormalizedRect,
  PdfLayoutMode,
  PdfRotation,
  StrokePoint,
} from '../../types/library';
import { PdfPageView, type PdfAnnotationMode } from './PdfPageView';

export type ZoomMode = 'fit-width' | 'fit-page' | 'custom';

interface PdfVirtualCanvasProps {
  pdf: PDFDocumentProxy;
  initialPage: number;
  zoomMode: ZoomMode;
  customScale: number;
  paperFilter: 'original' | 'warm' | 'dark-invert';
  layoutMode?: PdfLayoutMode;
  spreadShowCover?: boolean;
  rotationOffset?: PdfRotation;
  annotations: AnnotationRecord[];
  annotationMode: PdfAnnotationMode;
  activeAreaColor: HighlightColor;
  drawColor?: string;
  drawWidth?: number;
  allowFingerDraw?: boolean;
  searchQuery: string;
  activeSearchTarget?: { page: number; matchIndexInPage: number } | null;
  jumpRequest?: { page: number; nonce: number } | null;
  onCurrentPageChange: (page: number) => void;
  onScaleComputed?: (effectiveScale: number) => void;
  onTextSelection: (payload: {
    page: number;
    text: string;
    rects: NormalizedRect[];
    anchorClientX: number;
    anchorClientY: number;
  }) => void;
  onAreaHighlightCreate: (page: number, rect: NormalizedRect, color: HighlightColor) => void;
  onStrokeCreate?: (payload: {
    page: number;
    kind: 'drawing' | 'free-highlight';
    points: StrokePoint[];
    color: string;
    strokeWidth: number;
  }) => void;
  onSelectAnnotation: (annotation: AnnotationRecord) => void;
  onPinchZoom?: (nextScale: number) => void;
}

interface PageBaseSize {
  width: number;
  height: number;
}

export const PdfVirtualCanvas: React.FC<PdfVirtualCanvasProps> = ({
  pdf,
  initialPage,
  zoomMode,
  customScale,
  paperFilter,
  layoutMode = 'continuous',
  spreadShowCover = true,
  rotationOffset = 0,
  annotations,
  annotationMode,
  activeAreaColor,
  drawColor,
  drawWidth,
  allowFingerDraw,
  searchQuery,
  activeSearchTarget,
  jumpRequest,
  onCurrentPageChange,
  onScaleComputed,
  onTextSelection,
  onAreaHighlightCreate,
  onStrokeCreate,
  onSelectAnnotation,
  onPinchZoom,
}) => {
  const { preferences, copy } = useWorkspace();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ width: 800, height: 900 });
  const [baseSize, setBaseSize] = useState<PageBaseSize>({ width: 595, height: 842 });
  const [pageSizes, setPageSizes] = useState<Record<number, PageBaseSize>>({});
  const [pagedCurrentPage, setPagedCurrentPage] = useState(Math.max(1, initialPage));
  const initializedRef = useRef(false);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(customScale);

  // Smooth focal-point-anchored animated zoom state
  const focalRatioRef = useRef<{ x: number; y: number } | null>(null);
  const prevVisualScaleRef = useRef<number | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const [showZoomBadge, setShowZoomBadge] = useState(false);
  const zoomBadgeTimerRef = useRef<number | null>(null);

  const effectiveLayoutMode = useMemo(
    () => resolveEffectiveLayoutMode(layoutMode, containerSize.width),
    [layoutMode, containerSize.width]
  );
  const isPaginated = effectiveLayoutMode !== 'continuous';
  const spreads = useMemo(
    () => buildPageSpreads(pdf.numPages, effectiveLayoutMode, spreadShowCover),
    [pdf.numPages, effectiveLayoutMode, spreadShowCover]
  );

  // Observe scroll viewport dimensions without forcing remounts
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure first page dimensions honoring active rotation
  useEffect(() => {
    let active = true;
    initializedRef.current = false;
    setPageSizes({});

    pdf
      .getPage(1)
      .then((page1) => {
        if (!active) return;
        const rotation = (page1.rotate + rotationOffset + 360) % 360;
        const vp = page1.getViewport({ scale: 1, rotation });
        const size1 = { width: vp.width, height: vp.height };
        setBaseSize(size1);
        setPageSizes({ 1: size1 });
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [pdf, rotationOffset]);

  // Keep pagedCurrentPage in sync when switching layout modes or documents
  useEffect(() => {
    setPagedCurrentPage(Math.min(pdf.numPages, Math.max(1, initialPage)));
  }, [pdf, effectiveLayoutMode]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeSpreadIdx = useMemo(
    () => findSpreadIndexForPage(spreads, pagedCurrentPage),
    [spreads, pagedCurrentPage]
  );
  const activeSpread = activeSpreadIdx >= 0 ? spreads[activeSpreadIdx] : null;
  const isTwoPageVisible = effectiveLayoutMode === 'spread' && (activeSpread?.pages.length ?? 1) === 2;

  const effectiveScale = useMemo(() => {
    const padX = containerSize.width < 600 ? 16 : 48;
    const padY = 36;
    const availW = Math.max(240, containerSize.width - padX);
    const availH = Math.max(240, containerSize.height - padY);
    const spreadGap = isTwoPageVisible ? 16 : 0;
    const referenceWidth = isTwoPageVisible ? baseSize.width * 2 + spreadGap : baseSize.width;

    if (zoomMode === 'fit-width') {
      return Math.min(2.4, Math.max(0.35, availW / Math.max(1, referenceWidth)));
    }
    if (zoomMode === 'fit-page') {
      const sW = availW / Math.max(1, referenceWidth);
      const sH = availH / Math.max(1, baseSize.height);
      return Math.min(2.4, Math.max(0.35, Math.min(sW, sH)));
    }
    return Math.min(2.5, Math.max(0.45, customScale));
  }, [containerSize, baseSize, zoomMode, customScale, isTwoPageVisible]);

  const [visualScale, setVisualScale] = useState(effectiveScale);
  const [settledRenderScale, setSettledRenderScale] = useState(effectiveScale);
  const visualScaleRef = useRef(visualScale);
  visualScaleRef.current = visualScale;

  useEffect(() => {
    onScaleComputed?.(effectiveScale);
  }, [effectiveScale, onScaleComputed]);

  // Smooth eased scale interpolation toward target effectiveScale
  useEffect(() => {
    const prefersReduced =
      preferences.reduceMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const from = visualScaleRef.current;
    const to = effectiveScale;

    if (Math.abs(to - from) < 0.002) {
      setVisualScale(to);
      setSettledRenderScale(to);
      return;
    }

    if (prefersReduced) {
      setVisualScale(to);
      setSettledRenderScale(to);
      return;
    }

    setShowZoomBadge(true);
    if (zoomBadgeTimerRef.current !== null) {
      window.clearTimeout(zoomBadgeTimerRef.current);
    }
    zoomBadgeTimerRef.current = window.setTimeout(() => setShowZoomBadge(false), 750);

    const startTime = performance.now();
    const duration = 175;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (to - from) * eased;
      setVisualScale(current);

      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(tick);
      } else {
        animFrameRef.current = null;
        focalRatioRef.current = null;
        setVisualScale(to);
        setSettledRenderScale(to);
      }
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [effectiveScale, preferences.reduceMotion]);

  // Debounce crisp PDF re-render when live gestures stream scale changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettledRenderScale(visualScale);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [visualScale]);

  // Maintain focal point scroll anchor seamlessly across scale frames
  useLayoutEffect(() => {
    const scroller = scrollContainerRef.current;
    const prev = prevVisualScaleRef.current;
    prevVisualScaleRef.current = visualScale;
    if (!scroller || prev === null || Math.abs(prev - visualScale) < 0.0001) return;

    const ratio = visualScale / prev;
    const focal = focalRatioRef.current ?? { x: 0.5, y: 0.35 };
    const anchorX = scroller.clientWidth * focal.x;
    const anchorY = scroller.clientHeight * focal.y;

    const targetLeft = (scroller.scrollLeft + anchorX) * ratio - anchorX;
    const targetTop = (scroller.scrollTop + anchorY) * ratio - anchorY;
    scroller.scrollLeft = Math.max(0, targetLeft);
    scroller.scrollTop = Math.max(0, targetTop);
  }, [visualScale]);

  // Ctrl/Cmd + Wheel smooth focal-point zoom
  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller || !onPinchZoom) return;

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = scroller.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        focalRatioRef.current = {
          x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
          y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
        };
      }
      const factor = Math.exp(-e.deltaY * 0.0018);
      const next = Math.min(2.5, Math.max(0.45, Number((effectiveScale * factor).toFixed(3))));
      onPinchZoom(next);
    };

    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [effectiveScale, onPinchZoom]);

  const getPageDimensions = useCallback(
    (index: number) => {
      const pageNum = index + 1;
      const raw = pageSizes[pageNum] ?? baseSize;
      return {
        width: Math.max(120, Math.floor(raw.width * visualScale)),
        height: Math.max(160, Math.floor(raw.height * visualScale)),
      };
    },
    [pageSizes, baseSize, visualScale]
  );

  const rowVirtualizer = useVirtualizer({
    count: isPaginated ? 0 : pdf.numPages,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: (index) => getPageDimensions(index).height + 16,
    overscan: 2,
  });

  // Re-measure virtualizer smoothly when visualScale changes
  useEffect(() => {
    if (!isPaginated) {
      rowVirtualizer.measure();
    }
  }, [visualScale, isPaginated, rowVirtualizer]);

  // Jump to initial saved reading page once ready (continuous mode)
  useEffect(() => {
    if (isPaginated || initializedRef.current || pdf.numPages === 0) return;
    initializedRef.current = true;
    const targetIdx = Math.min(pdf.numPages - 1, Math.max(0, initialPage - 1));
    if (targetIdx > 0) {
      requestAnimationFrame(() => {
        rowVirtualizer.scrollToIndex(targetIdx, { align: 'start' });
      });
    }
  }, [pdf, initialPage, isPaginated, rowVirtualizer]);

  // Jump on explicit TOC / Page Input / Search selection
  useEffect(() => {
    if (!jumpRequest) return;
    const clamped = Math.min(pdf.numPages, Math.max(1, jumpRequest.page));
    if (isPaginated) {
      setPagedCurrentPage(clamped);
      scrollContainerRef.current?.scrollTo({ top: 0 });
    } else {
      rowVirtualizer.scrollToIndex(clamped - 1, { align: 'start' });
    }
  }, [jumpRequest, pdf.numPages, isPaginated, rowVirtualizer]);

  const virtualItems = rowVirtualizer.getVirtualItems();

  // Compute current centered page cleanly from virtual items (continuous mode)
  useEffect(() => {
    if (isPaginated) return;
    const scroller = scrollContainerRef.current;
    if (!scroller) return;

    const handleScroll = () => {
      const items = rowVirtualizer.getVirtualItems();
      if (items.length === 0) return;
      const center = scroller.scrollTop + scroller.clientHeight * 0.35;
      let best = items[0];
      let bestDist = Infinity;
      for (const item of items) {
        const mid = (item.start + item.end) / 2;
        const dist = Math.abs(mid - center);
        if (dist < bestDist) {
          bestDist = dist;
          best = item;
        }
      }
      onCurrentPageChange(best.index + 1);
    };

    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', handleScroll);
  }, [isPaginated, rowVirtualizer, onCurrentPageChange]);

  const goToSpreadStep = useCallback(
    (delta: -1 | 1) => {
      if (spreads.length === 0 || activeSpreadIdx < 0) return;
      const nextIdx = Math.min(spreads.length - 1, Math.max(0, activeSpreadIdx + delta));
      const target = spreads[nextIdx];
      if (!target) return;
      setPagedCurrentPage(target.anchorPage);
      onCurrentPageChange(target.anchorPage);
      scrollContainerRef.current?.scrollTo({ top: 0 });
    },
    [spreads, activeSpreadIdx, onCurrentPageChange]
  );

  const filterClass =
    paperFilter === 'warm'
      ? 'paper-filter-warm'
      : paperFilter === 'dark-invert'
      ? 'paper-filter-dark-invert'
      : '';

  const centerPage =
    virtualItems.length > 0
      ? virtualItems[Math.floor(virtualItems.length / 2)].index + 1
      : initialPage;

  const isRtl = preferences.language === 'he';

  return (
    <div
      ref={scrollContainerRef}
      dir="ltr"
      onTouchStart={(e) => {
        if (e.touches.length === 2) {
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          pinchStartDistRef.current = Math.hypot(dx, dy);
          pinchStartScaleRef.current = effectiveScale;
          const rect = scrollContainerRef.current?.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0) {
            const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
            const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
            focalRatioRef.current = {
              x: Math.max(0, Math.min(1, (midX - rect.left) / rect.width)),
              y: Math.max(0, Math.min(1, (midY - rect.top) / rect.height)),
            };
          }
        }
      }}
      onTouchMove={(e) => {
        if (e.touches.length === 2 && pinchStartDistRef.current && onPinchZoom) {
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          const ratio = dist / pinchStartDistRef.current;
          const next = Math.min(2.5, Math.max(0.45, pinchStartScaleRef.current * ratio));
          onPinchZoom(next);
        }
      }}
      onTouchEnd={() => {
        pinchStartDistRef.current = null;
      }}
      className={`relative flex-1 h-full overflow-y-auto overflow-x-auto px-2 sm:px-6 py-5 ${filterClass}`}
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {showZoomBadge && (
        <div
          className="sticky top-2 z-20 mx-auto w-fit px-3 py-1 rounded-md border text-xs font-mono-num shadow-sm pointer-events-none daf-anim-pop tabular-nums"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          {Math.round(visualScale * 100)}%
        </div>
      )}

      {isPaginated && activeSpread ? (
        <div className="relative min-h-full flex flex-col items-center justify-start gap-4 py-1">
          <div
            className={`my-auto flex items-start justify-center gap-4 ${
              isRtl && activeSpread.pages.length === 2 ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            {activeSpread.pages.map((pageNum) => {
              const dims = getPageDimensions(pageNum - 1);
              const activeMatchIndexInPage =
                activeSearchTarget && activeSearchTarget.page === pageNum
                  ? activeSearchTarget.matchIndexInPage
                  : undefined;

              return (
                <div key={`spread-${pageNum}-r${rotationOffset}`} className="shrink-0">
                  <PdfPageView
                    pdf={pdf}
                    pageNumber={pageNum}
                    width={dims.width}
                    height={dims.height}
                    renderScale={settledRenderScale}
                    rotationOffset={rotationOffset}
                    priority={0}
                    annotations={annotations}
                    annotationMode={annotationMode}
                    activeAreaColor={activeAreaColor}
                    drawColor={drawColor}
                    drawWidth={drawWidth}
                    allowFingerDraw={allowFingerDraw}
                    searchQuery={searchQuery}
                    activeMatchIndexInPage={activeMatchIndexInPage}
                    onTextSelection={onTextSelection}
                    onAreaHighlightCreate={onAreaHighlightCreate}
                    onStrokeCreate={onStrokeCreate}
                    onSelectAnnotation={onSelectAnnotation}
                  />
                </div>
              );
            })}
          </div>

          {/* Quiet Apple Books / Zotero-style paginated controls */}
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className="flex items-center gap-3 pt-1 text-xs font-mono-num tabular-nums"
            style={{ color: 'var(--text-secondary)' }}
          >
            <button
              type="button"
              onClick={() => goToSpreadStep(-1)}
              disabled={activeSpreadIdx <= 0}
              aria-label={copy.prevPage}
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <span dir="ltr">
              {activeSpread.pages.length === 2
                ? `${activeSpread.pages[0]}–${activeSpread.pages[1]} / ${pdf.numPages}`
                : `${activeSpread.pages[0]} / ${pdf.numPages}`}
            </span>
            <button
              type="button"
              onClick={() => goToSpreadStep(1)}
              disabled={activeSpreadIdx >= spreads.length - 1}
              aria-label={copy.nextPage}
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      ) : (
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {virtualItems.map((virtualRow) => {
            const pageNum = virtualRow.index + 1;
            const dims = getPageDimensions(virtualRow.index);
            const priority = Math.abs(pageNum - centerPage);
            const activeMatchIndexInPage =
              activeSearchTarget && activeSearchTarget.page === pageNum
                ? activeSearchTarget.matchIndexInPage
                : undefined;

            return (
              <div
                key={virtualRow.key}
                data-index={virtualRow.index}
                ref={rowVirtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                  paddingBottom: '16px',
                }}
              >
                <PdfPageView
                  pdf={pdf}
                  pageNumber={pageNum}
                  width={dims.width}
                  height={dims.height}
                  renderScale={settledRenderScale}
                  rotationOffset={rotationOffset}
                  priority={priority}
                  annotations={annotations}
                  annotationMode={annotationMode}
                  activeAreaColor={activeAreaColor}
                  drawColor={drawColor}
                  drawWidth={drawWidth}
                  allowFingerDraw={allowFingerDraw}
                  searchQuery={searchQuery}
                  activeMatchIndexInPage={activeMatchIndexInPage}
                  onTextSelection={onTextSelection}
                  onAreaHighlightCreate={onAreaHighlightCreate}
                  onStrokeCreate={onStrokeCreate}
                  onSelectAnnotation={onSelectAnnotation}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
