import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { highlightTextLayerMatches, schedulePdfPageRender } from '../../services/pdfService';
import type { AnnotationRecord, HighlightColor, NormalizedRect, PdfRotation } from '../../types/library';

interface PdfPageViewProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  height: number;
  renderScale: number;
  rotationOffset?: PdfRotation;
  priority: number;
  annotations: AnnotationRecord[];
  annotationMode: 'select' | 'area';
  activeAreaColor: HighlightColor;
  searchQuery: string;
  activeMatchIndexInPage?: number;
  onTextSelection: (payload: {
    page: number;
    text: string;
    rects: NormalizedRect[];
    anchorClientX: number;
    anchorClientY: number;
  }) => void;
  onAreaHighlightCreate: (page: number, rect: NormalizedRect, color: HighlightColor) => void;
  onSelectAnnotation: (annotation: AnnotationRecord) => void;
}

const HIGHLIGHT_STYLES: Record<HighlightColor, string> = {
  amber: 'rgba(250, 204, 21, 0.36)',
  mint: 'rgba(52, 211, 153, 0.34)',
  sky: 'rgba(56, 189, 248, 0.34)',
  rose: 'rgba(251, 113, 133, 0.34)',
};

const HIGHLIGHT_BORDERS: Record<HighlightColor, string> = {
  amber: 'rgba(217, 119, 6, 0.65)',
  mint: 'rgba(5, 150, 105, 0.65)',
  sky: 'rgba(2, 132, 199, 0.65)',
  rose: 'rgba(225, 29, 72, 0.65)',
};

export const PdfPageView: React.FC<PdfPageViewProps> = ({
  pdf,
  pageNumber,
  width,
  height,
  renderScale,
  rotationOffset = 0,
  priority,
  annotations,
  annotationMode,
  activeAreaColor,
  searchQuery,
  activeMatchIndexInPage,
  onTextSelection,
  onAreaHighlightCreate,
  onSelectAnnotation,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [hasPaintedOnce, setHasPaintedOnce] = useState(false);

  // Manual area drag state (for scanned PDFs / diagrams)
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  // Reset paint state & clear buffers only when document or page identity changes
  useEffect(() => {
    setHasPaintedOnce(false);
    const canvas = canvasRef.current;
    const textLayer = textLayerRef.current;
    return () => {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
      if (textLayer) {
        textLayer.innerHTML = '';
      }
    };
  }, [pdf, pageNumber, rotationOffset]);

  const priorityRef = useRef(priority);
  priorityRef.current = priority;

  // Schedule crisp HiDPI render whenever settled renderScale or rotation changes
  useEffect(() => {
    const canvas = canvasRef.current;
    const textLayer = textLayerRef.current;
    if (!canvas) return;

    let disposed = false;
    let cancelRender: (() => void) | null = null;

    pdf
      .getPage(pageNumber)
      .then((page) => {
        if (disposed) return;
        const handle = schedulePdfPageRender({
          renderKey: `${pdf.fingerprints?.[0] ?? 'doc'}-p${pageNumber}-r${rotationOffset}-s${renderScale.toFixed(3)}`,
          priority: priorityRef.current,
          page,
          scale: renderScale,
          rotationOffset,
          canvas,
          textLayerContainer: textLayer,
          searchQuery,
          activeMatchIndexInPage,
          onComplete: () => {
            if (!disposed) setHasPaintedOnce(true);
          },
        });
        cancelRender = () => {
          handle.cancel();
        };
      })
      .catch((err) => {
        console.error('Failed to get PDF page', pageNumber, err);
      });

    return () => {
      disposed = true;
      cancelRender?.();
    };
  }, [pdf, pageNumber, renderScale, rotationOffset]);

  // Re-apply search highlights cleanly without re-rendering the whole canvas
  useEffect(() => {
    if (!hasPaintedOnce || !textLayerRef.current) return;
    highlightTextLayerMatches(textLayerRef.current, searchQuery, activeMatchIndexInPage);
  }, [hasPaintedOnce, searchQuery, activeMatchIndexInPage]);

  const captureTextSelection = () => {
    if (annotationMode !== 'select') return;
    const selection = window.getSelection();
    const container = containerRef.current;
    if (!selection || selection.isCollapsed || !container) return;

    const text = selection.toString().trim();
    if (!text) return;

    const range = selection.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) return;

    const containerRect = container.getBoundingClientRect();
    if (containerRect.width <= 0 || containerRect.height <= 0) return;

    const clientRects = Array.from(range.getClientRects()).filter(
      (r) => r.width > 1 && r.height > 1
    );
    if (clientRects.length === 0) return;

    const normalized: NormalizedRect[] = clientRects.map((r) => ({
      xPct: Math.max(0, Math.min(100, ((r.left - containerRect.left) / containerRect.width) * 100)),
      yPct: Math.max(0, Math.min(100, ((r.top - containerRect.top) / containerRect.height) * 100)),
      wPct: Math.max(0.5, Math.min(100, (r.width / containerRect.width) * 100)),
      hPct: Math.max(0.5, Math.min(100, (r.height / containerRect.height) * 100)),
    }));

    const firstRect = clientRects[0];
    onTextSelection({
      page: pageNumber,
      text,
      rects: normalized,
      anchorClientX: firstRect.left + firstRect.width / 2,
      anchorClientY: firstRect.top,
    });
  };

  const toPctPoint = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
    };
  };

  const pageHighlights = annotations.filter(
    (a) => a.page === pageNumber && a.type !== 'bookmark'
  );

  const previewAreaRect =
    dragStart && dragCurrent
      ? {
          xPct: Math.min(dragStart.x, dragCurrent.x),
          yPct: Math.min(dragStart.y, dragCurrent.y),
          wPct: Math.abs(dragCurrent.x - dragStart.x),
          hPct: Math.abs(dragCurrent.y - dragStart.y),
        }
      : null;

  return (
    <div
      ref={containerRef}
      data-page-number={pageNumber}
      onMouseUp={captureTextSelection}
      onTouchEnd={() => {
        setTimeout(captureTextSelection, 60);
      }}
      className="relative mx-auto bg-white shadow-sm border select-none rounded-[4px]"
      style={{
        width: `${width}px`,
        height: `${height}px`,
        borderColor: 'var(--border-hairline)',
      }}
    >
      <canvas ref={canvasRef} className="block w-full h-full rounded-[3px]" />

      {!hasPaintedOnce && (
        <div
          className="absolute inset-0 flex items-center justify-center text-xs font-mono-num"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          {pageNumber}
        </div>
      )}

      {/* Normalized Highlights Overlay */}
      <div className="absolute inset-0 pointer-events-none z-[1]">
        {pageHighlights.map((ann) =>
          ann.rects.map((r, idx) => (
            <button
              key={`${ann.id ?? ann.createdAt}-${idx}`}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectAnnotation(ann);
              }}
              aria-label={ann.note || ann.text || `Highlight page ${pageNumber}`}
              className="absolute pointer-events-auto cursor-pointer rounded-[2px] transition-opacity hover:opacity-90"
              style={{
                left: `${r.xPct}%`,
                top: `${r.yPct}%`,
                width: `${r.wPct}%`,
                height: `${r.hPct}%`,
                backgroundColor: HIGHLIGHT_STYLES[ann.color],
                border:
                  ann.type === 'area-highlight'
                    ? `1.5px solid ${HIGHLIGHT_BORDERS[ann.color]}`
                    : 'none',
              }}
            />
          ))
        )}
      </div>

      {/* Selectable PDF.js TextLayer */}
      <div
        ref={textLayerRef}
        className={`daf-text-layer ${annotationMode === 'area' ? 'pointer-events-none' : ''}`}
      />

      {/* Manual Area Highlight Interaction Surface (for scanned PDFs / diagrams) */}
      {annotationMode === 'area' && (
        <div
          className="absolute inset-0 z-[3] cursor-crosshair touch-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = toPctPoint(e.clientX, e.clientY);
            setDragStart(pt);
            setDragCurrent(pt);
          }}
          onPointerMove={(e) => {
            if (!dragStart) return;
            setDragCurrent(toPctPoint(e.clientX, e.clientY));
          }}
          onPointerUp={(e) => {
            if (!dragStart) return;
            const end = toPctPoint(e.clientX, e.clientY);
            const wPct = Math.abs(end.x - dragStart.x);
            const hPct = Math.abs(end.y - dragStart.y);

            const finalRect: NormalizedRect =
              wPct < 1.5 && hPct < 1.5
                ? {
                    xPct: Math.max(2, Math.min(82, end.x - 9)),
                    yPct: Math.max(1, Math.min(95, end.y - 1.5)),
                    wPct: 18,
                    hPct: 3.2,
                  }
                : {
                    xPct: Math.min(dragStart.x, end.x),
                    yPct: Math.min(dragStart.y, end.y),
                    wPct,
                    hPct,
                  };

            setDragStart(null);
            setDragCurrent(null);
            onAreaHighlightCreate(pageNumber, finalRect, activeAreaColor);
          }}
          onPointerCancel={() => {
            setDragStart(null);
            setDragCurrent(null);
          }}
        >
          {previewAreaRect && (
            <div
              className="absolute rounded-[2px]"
              style={{
                left: `${previewAreaRect.xPct}%`,
                top: `${previewAreaRect.yPct}%`,
                width: `${previewAreaRect.wPct}%`,
                height: `${previewAreaRect.hPct}%`,
                backgroundColor: HIGHLIGHT_STYLES[activeAreaColor],
                border: `1.5px dashed ${HIGHLIGHT_BORDERS[activeAreaColor]}`,
              }}
            />
          )}
        </div>
      )}
    </div>
  );
};
